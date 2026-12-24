/**
 * Verbindung zwischen den Browsern einer Runde – für Spielbrett und Kartograph. Beide haben eigene Codes: Der `Bereich`
 * geht in Raum und Schlüssel ein, ein Code des einen öffnet nie eine Runde des anderen.
 *
 * FOCUS hat keinen eigenen Server. Die Nachrichten laufen deshalb – wie bei Excalidraw – über einen Vermittlungsdienst,
 * der sie nur weiterreicht: Aus dem Code der Runde entstehen im Browser der Name des Raums und der Schlüssel (PBKDF2);
 * übertragen wird nur Verschlüsseltes (AES-GCM). Der Dienst sieht weder Code noch Namen noch Figuren noch Karten.
 * Voreingestellt sind zwei öffentliche MQTT-Dienste ohne Anmeldung und ohne Zusage zur Verfügbarkeit – gut genug für ein
 * Experiment. Ein eigener Dienst lässt sich über VITE_SPIELBRETT_VERMITTLER eintragen (wss-Adressen, durch Komma getrennt).
 *
 * Von MQTT 3.1.1 ist nur das Nötige umgesetzt: verbinden (mit Abschiedsnachricht), abonnieren und abbestellen, senden (QoS 0),
 * Lebenszeichen.
 */

export const VERMITTLER: string[] = (import.meta.env.VITE_SPIELBRETT_VERMITTLER as string | undefined)?.split(',').map((x) => x.trim()).filter(Boolean)
  // Reihenfolge nach Messung am 23.12.2026: HiveMQ stellt in rund 10 ms zu und verliert nichts; EMQX braucht rund 185 ms und
  // verwirft Nachrichten, wenn sie dichter als etwa alle 100 ms kommen – dort nur als Ersatz
  ?? ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'];

// ---------------------------------------------------------------- Code
/** ohne verwechselbare Zeichen (I, L, O, U, 0, 1) */
const ZEICHEN = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
const CODE_LAENGE = 8;

const zufall = (n: number): Uint8Array => crypto.getRandomValues(new Uint8Array(n));

export function neuerCode(): string {
  let out = '';
  // gleichmäßig: Werte oberhalb des letzten vollen Vielfachen verwerfen
  while (out.length < CODE_LAENGE) for (const b of zufall(16)) if (b < 256 - (256 % ZEICHEN.length) && out.length < CODE_LAENGE) out += ZEICHEN[b % ZEICHEN.length];
  return codeAnzeige(out);
}
export const neueKennung = (): string => [...zufall(8)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Eingabe vereinheitlichen: groß, ohne Trennzeichen, nur erlaubte Zeichen */
const codeKern = (eingabe: string): string => [...eingabe.toUpperCase()].filter((z) => ZEICHEN.includes(z)).join('');
export const codeAnzeige = (eingabe: string): string => { const k = codeKern(eingabe).slice(0, CODE_LAENGE); return k.length > 4 ? `${k.slice(0, 4)}-${k.slice(4)}` : k; };
export const codeVollstaendig = (eingabe: string): boolean => codeKern(eingabe).length === CODE_LAENGE;

// ---------------------------------------------------------------- Verschlüsselung
export type Bereich = 'spielbrett' | 'karte';
export interface Raum { bereich: Bereich; name: string; schluessel: CryptoKey }

export const verschluesselungMoeglich = (): boolean => typeof crypto !== 'undefined' && !!crypto.subtle;

export async function raumAus(code: string, bereich: Bereich = 'spielbrett'): Promise<Raum> {
  const roh = new TextEncoder();
  const basis = await crypto.subtle.importKey('raw', roh.encode(codeKern(code)), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: roh.encode(`focus-${bereich}-1`), iterations: 250_000 }, basis, 384));
  return {
    bereich,
    name: [...bits.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join(''),
    schluessel: await crypto.subtle.importKey('raw', bits.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']),
  };
}

const zuBytes = (s: string) => new TextEncoder().encode(s);

/** Der Kanal geht in die Prüfsumme ein: Eine Nachricht gilt nur dort, wo sie hingeschickt wurde. */
export async function bytesVerschluesseln(raum: Raum, kanal: string, klar: Uint8Array): Promise<Uint8Array> {
  const iv = zufall(12);
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource, additionalData: zuBytes(kanal) as BufferSource }, raum.schluessel, klar as BufferSource);
  return verkettet(iv, new Uint8Array(c));
}
/** null, wenn die Nachricht nicht aus dieser Runde stammt oder beschädigt ist */
export async function bytesEntschluesseln(raum: Raum, kanal: string, bytes: Uint8Array): Promise<Uint8Array | null> {
  if (bytes.length < 29) return null;
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) as BufferSource, additionalData: zuBytes(kanal) as BufferSource }, raum.schluessel, bytes.slice(12) as BufferSource));
  } catch { return null; }
}
export const verschluesseln = (raum: Raum, kanal: string, inhalt: unknown): Promise<Uint8Array> => bytesVerschluesseln(raum, kanal, zuBytes(JSON.stringify(inhalt)));
export async function entschluesseln(raum: Raum, kanal: string, bytes: Uint8Array): Promise<unknown> {
  const klar = await bytesEntschluesseln(raum, kanal, bytes);
  try { return klar && JSON.parse(new TextDecoder().decode(klar)); } catch { return null; }
}

// ---------------------------------------------------------------- MQTT-Pakete
export function verkettet(...teile: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(teile.reduce((n, t) => n + t.length, 0));
  let i = 0;
  for (const t of teile) { out.set(t, i); i += t.length; }
  return out;
}
const mitLaenge = (b: Uint8Array): Uint8Array => verkettet(new Uint8Array([b.length >> 8, b.length & 255]), b);
const text = (s: string): Uint8Array => mitLaenge(zuBytes(s));

export function paket(kopf: number, ...teile: Uint8Array[]): Uint8Array {
  const rumpf = verkettet(...teile);
  const laenge: number[] = [];
  let n = rumpf.length;
  do { const b = n % 128; n = Math.floor(n / 128); laenge.push(n > 0 ? b | 128 : b); } while (n > 0);
  return verkettet(new Uint8Array([kopf, ...laenge]), rumpf);
}

export interface Paket { kopf: number; rumpf: Uint8Array }
/** Zerlegt den Datenstrom; ein WebSocket-Rahmen kann mehrere Pakete oder nur ein Stück davon enthalten */
export function paketleser(): (stueck: Uint8Array) => Paket[] {
  let rest: Uint8Array = new Uint8Array(0);
  return (stueck) => {
    rest = verkettet(rest, stueck);
    const out: Paket[] = [];
    for (;;) {
      let laenge = 0, i = 1;
      for (; ; i++) {
        if (i >= rest.length) return out;
        if (i > 4) throw new Error('Paketlänge ungültig');
        laenge += (rest[i] & 127) * 128 ** (i - 1);
        if (!(rest[i] & 128)) break;
      }
      const ende = i + 1 + laenge;
      if (rest.length < ende) return out;
      out.push({ kopf: rest[0], rumpf: rest.slice(i + 1, ende) });
      rest = rest.slice(ende);
    }
  };
}

export const themaUndInhalt = (rumpf: Uint8Array): { thema: string; inhalt: Uint8Array } => {
  const n = (rumpf[0] << 8) | rumpf[1];
  return { thema: new TextDecoder().decode(rumpf.slice(2, 2 + n)), inhalt: rumpf.slice(2 + n) };
};
export const senden = (thema: string, inhalt: Uint8Array): Uint8Array => paket(0x30, text(thema), inhalt);

// ---------------------------------------------------------------- Leitung
/** `host`: an den Host · `alle`: an die ganze Runde · `bild`: Kartenbild in Blöcken, hört nur mit, wer es gerade braucht */
export type Kanal = 'host' | 'alle' | 'bild';
export interface Leitung {
  adresse: string;
  /** Kennung dieser Verbindung; steht als `_l` in jeder Nachricht. Spätere sind größer */
  kennung: string;
  sende(kanal: Kanal, inhalt: unknown): void;
  sendeBytes(kanal: Kanal, bytes: Uint8Array): void;
  /** einen Kanal nachträglich abonnieren oder abbestellen */
  hoere(kanal: Kanal, an: boolean): void;
  /** Der Browser kommt mit dem Hochladen nicht nach: mit Großem warten */
  voll(): boolean;
  /** `leise`: ohne Abschiedsnachricht */
  schliesse(leise?: boolean): void;
}
export interface LeitungOptionen {
  raum: Raum;
  empfange: Kanal[];
  /** sendet der Dienst, wenn die Verbindung abreißt */
  abschied: { kanal: Kanal; inhalt: unknown };
  nachricht: (kanal: Kanal, inhalt: unknown) => void;
  /** Blöcke im Kanal `bild` */
  bytes?: (bytes: Uint8Array) => void;
  getrennt: () => void;
}

/** Zahl erhöhen, wenn ältere Fassungen die Nachrichten nicht mehr verstehen (Spielbrett 2: Spielfeld in Metern, Rad mit 50 Feldern) */
const FASSUNG: Record<Bereich, number> = { spielbrett: 2, karte: 1 };
const LEBENSZEICHEN_S = 150;
const PUFFER_VOLL = 256 * 1024;
/**
 * Wer den Dienst mithört, kennt weder Code noch Inhalt, kann aber Mitgeschnittenes noch einmal schicken oder den Raum mit Müll fluten.
 * Deshalb trägt jede Nachricht die Kennung ihrer Verbindung (`_l`) und eine laufende Nummer (`_n`): Was schon da war, gilt nicht noch
 * einmal. Übergroßes und was bei einer Flut nicht mehr hinterherkommt, fällt weg; der nächste Stand gleicht das aus.
 */
const NACHRICHT_HOECHSTENS = 2 * 1024 * 1024, RUECKSTAND_HOECHSTENS = 300, LEITUNGEN_GEMERKT = 400;
const neueLeitung = (): string => `${Date.now().toString(36).padStart(9, '0')}${neueKennung()}`;
/** merkt sich je Verbindung und Kanal die höchste Nummer; true: gab es schon */
export function wiederholungen(): (kanal: string, x: unknown) => boolean {
  const zuletzt = new Map<string, number>();
  return (kanal, x) => {
    const { _l: l, _n: n } = (x ?? {}) as { _l?: unknown; _n?: unknown };
    // ältere Stände senden beides nicht, der hinterlegte Abschied keine Nummer
    if (typeof l !== 'string' || l.length > 40 || !Number.isSafeInteger(n)) return false;
    const k = `${kanal} ${l}`, bisher = zuletzt.get(k);
    if (bisher !== undefined && (n as number) <= bisher) return true;
    if (bisher === undefined && zuletzt.size >= LEITUNGEN_GEMERKT) zuletzt.delete(zuletzt.keys().next().value!);
    zuletzt.set(k, n as number);
    return false;
  };
}

/** Verbindet mit einem Vermittlungsdienst; erfüllt, sobald die Kanäle abonniert sind */
export async function verbinden(adresse: string, o: LeitungOptionen, fristMs = 15_000): Promise<Leitung> {
  const thema = (k: Kanal) => `focus-${o.raum.bereich}/${FASSUNG[o.raum.bereich]}/${o.raum.name}/${k}`;
  const kennung = neueLeitung(), gabEsSchon = wiederholungen();
  const abschied = await verschluesseln(o.raum, o.abschied.kanal, { ...(o.abschied.inhalt as object), _l: kennung });
  return new Promise<Leitung>((fertig, fehler) => {
    const ws = new WebSocket(adresse, 'mqtt');
    ws.binaryType = 'arraybuffer';
    const lies = paketleser();
    let offen = false, zu = false;
    let schlange: Promise<void> = Promise.resolve();
    let eingang: Promise<void> = Promise.resolve();
    let puls: ReturnType<typeof setInterval> | undefined;
    const gehoert = new Set<Kanal>(o.empfange);
    let nummer = 1, gesendet = 0, rueckstand = 0;
    const beenden = () => {
      if (zu) return;
      zu = true;
      clearTimeout(frist); clearInterval(puls);
      try { ws.close(); } catch { /* schon zu */ }
      if (offen) o.getrennt(); else fehler(new Error(`Keine Verbindung zu ${adresse}`));
    };
    const frist = setTimeout(beenden, fristMs);
    const roh = (b: Uint8Array) => { if (ws.readyState === 1) ws.send(b as BufferSource); };
    ws.onerror = beenden;
    ws.onclose = beenden;
    ws.onopen = () => roh(paket(0x10, text('MQTT'), new Uint8Array([4, 0b00000110, LEBENSZEICHEN_S >> 8, LEBENSZEICHEN_S & 255]),
      text(`focus${neueKennung()}`), text(thema(o.abschied.kanal)), mitLaenge(abschied)));
    const leitung: Leitung = {
      adresse, kennung,
      // Verschlüsseln ist asynchron: über die Schlange bleibt die Reihenfolge erhalten
      sende(kanal, inhalt) {
        const mit = { ...(inhalt as object), _l: kennung, _n: ++gesendet };
        schlange = schlange.then(async () => roh(senden(thema(kanal), await verschluesseln(o.raum, kanal, mit)))).catch(() => {});
      },
      sendeBytes(kanal, bytes) { schlange = schlange.then(async () => roh(senden(thema(kanal), await bytesVerschluesseln(o.raum, kanal, bytes)))).catch(() => {}); },
      hoere(kanal, an) {
        if (an === gehoert.has(kanal)) return;
        if (an) gehoert.add(kanal); else gehoert.delete(kanal);
        nummer = (nummer % 65_535) + 1;
        const n = new Uint8Array([nummer >> 8, nummer & 255]);
        roh(an ? paket(0x82, n, text(thema(kanal)), new Uint8Array([0])) : paket(0xa2, n, text(thema(kanal))));
      },
      voll: () => ws.bufferedAmount > PUFFER_VOLL,
      schliesse(leise = true) {
        void schlange.then(() => { if (leise) roh(paket(0xe0)); offen = false; if (!zu) { zu = true; clearTimeout(frist); clearInterval(puls); try { ws.close(); } catch { /* schon zu */ } } });
      },
    };
    ws.onmessage = (e: MessageEvent) => {
      let pakete: Paket[];
      try { pakete = lies(new Uint8Array(e.data as ArrayBuffer)); } catch { beenden(); return; }
      for (const p of pakete) {
        const art = p.kopf >> 4;
        if (art === 2) {
          if (p.rumpf[1] !== 0) { beenden(); return; }
          roh(paket(0x82, new Uint8Array([0, 1]), ...o.empfange.map((k) => verkettet(text(thema(k)), new Uint8Array([0])))));
        } else if (art === 9 && !offen) {
          if (p.rumpf.slice(2).includes(0x80)) { beenden(); return; }
          offen = true;
          clearTimeout(frist);
          puls = setInterval(() => roh(paket(0xc0)), 25_000);
          fertig(leitung);
        } else if (art === 3) {
          // Bit 0: aufgehobene Nachricht, die der Dienst jedem Neuen gibt. FOCUS lässt nie etwas aufheben.
          if (p.kopf & 1 || p.rumpf.length > NACHRICHT_HOECHSTENS || rueckstand >= RUECKSTAND_HOECHSTENS) continue;
          const { thema: t, inhalt } = themaUndInhalt(p.rumpf);
          const kanal = [...gehoert].find((k) => thema(k) === t);
          if (!kanal) continue;
          rueckstand++;
          eingang = eingang.then(async () => {
            if (kanal === 'bild') { const b = await bytesEntschluesseln(o.raum, kanal, inhalt); if (b && !zu) o.bytes?.(b); return; }
            const x = await entschluesseln(o.raum, kanal, inhalt);
            if (x !== null && !zu && !gabEsSchon(kanal, x)) o.nachricht(kanal, x);
          }).catch(() => {}).finally(() => { rueckstand--; });
        }
      }
    };
  });
}
