/**
 * Verbindung zwischen den Browsern einer Runde – für Spielbrett und Kartograph. Beide haben eigene Codes: Der `Bereich`
 * geht in Raum und Schlüssel ein, ein Code des einen öffnet nie eine Runde des anderen.
 *
 * FOCUS hat keinen eigenen Server. Die Nachrichten laufen deshalb – wie bei Excalidraw – über einen Vermittlungsdienst,
 * der sie nur weiterreicht: Aus dem Code der Runde entstehen im Browser der Name des Raums und der Schlüssel (PBKDF2);
 * übertragen wird nur Verschlüsseltes (AES-GCM). Der Dienst sieht weder Code noch Namen noch Figuren noch Karten.
 * Unterschrieben ist außerdem alles, was jemand schickt (Schluesselpaar): Alle am Tisch kennen den Schlüssel der Runde, trotzdem kann
 * sich niemand als Host oder als jemand anderes ausgeben, und eine mitgeschnittene Nachricht gilt kein zweites Mal.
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

// ---------------------------------------------------------------- Schlüsselpaar
/**
 * Schlüsselpaar eines Browsers. Die Kennung ist der Fingerabdruck des öffentlichen Schlüssels und damit nicht nachzumachen:
 * Wer unter ihr sprechen will, braucht den geheimen, und der verlässt den Browser nicht.
 */
export interface Schluesselpaar { id: string; oeffentlich: Uint8Array; geheim: CryptoKey; /** zum Aufheben in diesem Browser */ text: string }
const KURVE = { name: 'ECDSA', namedCurve: 'P-256' }, UNTERSCHRIFT = { name: 'ECDSA', hash: 'SHA-256' };
const OEFFENTLICH = 65, UNTERSCHRIEBEN = 64, NUMMER = 12, KOPF = OEFFENTLICH + UNTERSCHRIEBEN + NUMMER;
const hex = (b: Uint8Array): string => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const kennungAus = async (oeffentlich: Uint8Array): Promise<string> => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', oeffentlich as BufferSource)).slice(0, 16));
const ausBase64url = (s: string): Uint8Array => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (z) => z.charCodeAt(0));

/** aus dem Speicher; null: keiner da oder beschädigt */
export async function schluesselpaarLesen(text: string | undefined): Promise<Schluesselpaar | null> {
  const [x, y, d] = (text ?? '').split('.');
  if (!text || !x || !y || !d) return null;
  try {
    const geheim = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y, d }, KURVE, false, ['sign']);
    const oeffentlich = verkettet(new Uint8Array([4]), ausBase64url(x), ausBase64url(y));
    return oeffentlich.length === OEFFENTLICH ? { id: await kennungAus(oeffentlich), oeffentlich, geheim, text } : null;
  } catch { return null; }
}
export async function neuesSchluesselpaar(): Promise<Schluesselpaar> {
  const paar = await crypto.subtle.generateKey(KURVE, true, ['sign', 'verify']);
  const { x, y, d } = await crypto.subtle.exportKey('jwk', paar.privateKey);
  return (await schluesselpaarLesen(`${x}.${y}.${d}`))!;
}

/** Schon bekannte Absender: spart bei jeder Nachricht das Einlesen des Schlüssels */
const bekannte = new Map<string, { id: string; schluessel: CryptoKey }>();
const BEKANNTE_HOECHSTENS = 500;
function begrenzt<K, V>(m: Map<K, V>, hoechstens: number): void { while (m.size > hoechstens) m.delete(m.keys().next().value!); }
async function absender(oeffentlich: Uint8Array, neueDuerfen: () => boolean): Promise<{ id: string; schluessel: CryptoKey }> {
  const k = hex(oeffentlich), da = bekannte.get(k);
  if (da) { bekannte.delete(k); bekannte.set(k, da); return da; }
  if (!neueDuerfen()) throw new Error('zu viele neue Absender');
  const neu = { id: await kennungAus(oeffentlich), schluessel: await crypto.subtle.importKey('raw', oeffentlich as BufferSource, KURVE, false, ['verify']) };
  bekannte.set(k, neu);
  begrenzt(bekannte, BEKANNTE_HOECHSTENS);
  return neu;
}

/** Verbindung (Zeit ihres Beginns) und laufende Nummer darin: Spätere Nachrichten haben immer eine höhere */
export type Nummer = [verbindung: number, lfd: number];
/** höchste Nummer je Absender und Kanal; gilt über Verbindungen hinweg, solange die Runde läuft */
export type Gehoert = Map<string, Nummer>;
const GEHOERT_HOECHSTENS = 500;
const LETZTE = 0xffffffff;
const nummerBytes = ([v, k]: Nummer): Uint8Array => { const b = new Uint8Array(NUMMER), d = new DataView(b.buffer); d.setFloat64(0, v); d.setUint32(8, k); return b; };

/** Unterschrieben wird mit Thema (Raum und Kanal): Aus einer Runde lässt sich nichts in eine andere tragen */
export async function versiegeln(raum: Raum, thema: string, kanal: string, schluesselpaar: Schluesselpaar, nr: Nummer, inhalt: Uint8Array): Promise<Uint8Array> {
  const n = nummerBytes(nr);
  const u = await crypto.subtle.sign(UNTERSCHRIFT, schluesselpaar.geheim, verkettet(zuBytes(thema), n, inhalt) as BufferSource);
  return bytesVerschluesseln(raum, kanal, verkettet(schluesselpaar.oeffentlich, new Uint8Array(u), n, inhalt));
}
/** null: nicht aus dieser Runde, falsch unterschrieben oder schon einmal da gewesen */
export async function entsiegeln(raum: Raum, thema: string, kanal: string, bytes: Uint8Array, gehoert: Gehoert, neueDuerfen: () => boolean = () => true): Promise<{ von: string; inhalt: Uint8Array } | null> {
  const klar = await bytesEntschluesseln(raum, kanal, bytes);
  if (!klar || klar.length < KOPF) return null;
  try {
    const { id: von, schluessel } = await absender(klar.slice(0, OEFFENTLICH), neueDuerfen);
    const n = klar.slice(OEFFENTLICH + UNTERSCHRIEBEN, KOPF), inhalt = klar.slice(KOPF), d = new DataView(n.buffer);
    const [v, k] = [d.getFloat64(0), d.getUint32(8)], platz = `${von} ${kanal}`, alt = gehoert.get(platz);
    if (!Number.isSafeInteger(v) || (alt && (v < alt[0] || (v === alt[0] && k <= alt[1])))) return null;
    if (!(await crypto.subtle.verify(UNTERSCHRIFT, schluessel, klar.slice(OEFFENTLICH, OEFFENTLICH + UNTERSCHRIEBEN) as BufferSource, verkettet(zuBytes(thema), n, inhalt) as BufferSource))) return null;
    // ans Ende: Weggeworfen wird, wer am längsten nichts gesagt hat
    gehoert.delete(platz);
    gehoert.set(platz, [v, k]);
    begrenzt(gehoert, GEHOERT_HOECHSTENS);
    return { von, inhalt };
  } catch { return null; }
}

/** So viel nimmt der Browser an, mehr schickt FOCUS nie: Nachricht in Bytes, wartende Nachrichten, je Absender und Sekunde, neue Absender */
export const ANNAHME = { bytes: 400 * 1024, wartend: 300, jeSekunde: 60, aufEinmal: 150, neueJeSekunde: 2, neueAufEinmal: 60 };
/** Wer zu viel auf einmal schickt, wird überhört, bis wieder Platz ist */
export function eimer(jeSekunde = ANNAHME.jeSekunde, aufEinmal = ANNAHME.aufEinmal): (wer: string, jetzt?: number) => boolean {
  const stand = new Map<string, { rest: number; zeit: number }>();
  return (wer, jetzt = Date.now()) => {
    const e = stand.get(wer) ?? { rest: aufEinmal, zeit: jetzt };
    const rest = Math.min(aufEinmal, e.rest + (Math.max(0, jetzt - e.zeit) / 1000) * jeSekunde), gut = rest >= 1;
    stand.delete(wer);
    stand.set(wer, { rest: gut ? rest - 1 : rest, zeit: jetzt });
    begrenzt(stand, GEHOERT_HOECHSTENS);
    return gut;
  };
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
/**
 * Zerlegt den Datenstrom; ein WebSocket-Rahmen kann mehrere Pakete oder nur ein Stück davon enthalten. Was größer als `hoechstens`
 * ist, wird weggelassen, ohne es zu sammeln.
 */
export function paketleser(hoechstens = Infinity): (stueck: Uint8Array) => Paket[] {
  let rest: Uint8Array = new Uint8Array(0), weglassen = 0;
  return (stueck) => {
    if (weglassen) { const n = Math.min(weglassen, stueck.length); weglassen -= n; stueck = stueck.subarray(n); }
    rest = rest.length ? verkettet(rest, stueck) : stueck;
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
      if (laenge > hoechstens) { weglassen = Math.max(0, ende - rest.length); rest = rest.slice(ende); continue; }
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
  sende(kanal: Kanal, inhalt: unknown): void;
  sendeBytes(kanal: Kanal, bytes: Uint8Array): void;
  /** einen Kanal nachträglich abonnieren oder abbestellen */
  hoere(kanal: Kanal, an: boolean): void;
  /** Die Bilder kommen beim Hochladen nicht nach: mit dem nächsten Block warten */
  voll(): boolean;
  /** `leise`: ohne Abschiedsnachricht */
  schliesse(leise?: boolean): void;
}
export interface LeitungOptionen {
  raum: Raum;
  schluesselpaar: Schluesselpaar;
  /** höher als bei jeder früheren Verbindung dieses Schlüsselpaars */
  verbindung: number;
  gehoert: Gehoert;
  empfange: Kanal[];
  /** sendet der Dienst, wenn die Verbindung abreißt */
  abschied: { kanal: Kanal; inhalt: unknown };
  /** `von` ist geprüft: Das hat dieser Absender geschrieben, und zwar gerade eben */
  nachricht: (kanal: Kanal, inhalt: Record<string, unknown>, von: string) => void;
  /** Blöcke im Kanal `bild` */
  bytes?: (bytes: Uint8Array, von: string) => void;
  getrennt: () => void;
}

/** Zahl erhöhen, wenn ältere Fassungen die Nachrichten nicht mehr verstehen (Spielbrett 2: Spielfeld in Metern, Rad mit 50 Feldern; 3 und Karte 2: Unterschriften) */
const FASSUNG: Record<Bereich, number> = { spielbrett: 3, karte: 2 };
const LEBENSZEICHEN_S = 150;
const PUFFER_VOLL = 256 * 1024;

/** Bilder: so lange auf die eigene Verbindung warten, und so lange bleibt sie danach unbenutzt offen */
export const BILDVERBINDUNG = { fristMs: 5_000, ruheMs: 30_000 };

interface Sendeverbindung { bereit: Promise<boolean>; /** false: schon zu */ schicke(b: Uint8Array): boolean; voll(): boolean; schliesse(): void }
/**
 * Zweite Verbindung zum selben Dienst, nur zum Senden der Bilder. Auf einer gemeinsamen stünde jeder Zug hinter den schon abgeschickten
 * Blöcken an (gemessen über HiveMQ: bis zu 8 Sekunden statt 0,1). `bufferedAmount` hilft dagegen nicht, der Stau liegt hinter dem Browser.
 */
function sendeverbindung(adresse: string): Sendeverbindung {
  const ws = new WebSocket(adresse, 'mqtt');
  ws.binaryType = 'arraybuffer';
  let offen = false, zu = false, melde: (geht: boolean) => void = () => {};
  const bereit = new Promise<boolean>((f) => { melde = f; });
  const lies = paketleser(ANNAHME.bytes);
  const beenden = () => { if (zu) return; zu = true; clearTimeout(frist); melde(false); try { ws.close(); } catch { /* schon zu */ } };
  const frist = setTimeout(beenden, BILDVERBINDUNG.fristMs);
  ws.onerror = beenden;
  ws.onclose = beenden;
  ws.onopen = () => ws.send(paket(0x10, text('MQTT'), new Uint8Array([4, 0b00000010, LEBENSZEICHEN_S >> 8, LEBENSZEICHEN_S & 255]), text(`focus${neueKennung()}`)) as BufferSource);
  ws.onmessage = (e: MessageEvent) => {
    try {
      for (const p of lies(new Uint8Array(e.data as ArrayBuffer))) {
        if (p.kopf >> 4 !== 2 || offen) continue;
        if (p.rumpf[1] !== 0) { beenden(); return; }
        offen = true;
        clearTimeout(frist);
        melde(true);
      }
    } catch { beenden(); }
  };
  return {
    bereit,
    schicke(b) { if (zu || !offen || ws.readyState !== 1) return false; ws.send(b as BufferSource); return true; },
    voll: () => !zu && (!offen || ws.bufferedAmount > PUFFER_VOLL),
    schliesse() { if (offen && ws.readyState === 1) ws.send(paket(0xe0) as BufferSource); beenden(); },
  };
}

/** Verbindet mit einem Vermittlungsdienst; erfüllt, sobald die Kanäle abonniert sind */
export async function verbinden(adresse: string, o: LeitungOptionen, fristMs = 15_000): Promise<Leitung> {
  const thema = (k: Kanal) => `focus-${o.raum.bereich}/${FASSUNG[o.raum.bereich]}/${o.raum.name}/${k}`;
  let lfd = 0;
  const schreibe = (kanal: Kanal, inhalt: Uint8Array, nr = ++lfd) => versiegeln(o.raum, thema(kanal), kanal, o.schluesselpaar, [o.verbindung, nr], inhalt);
  const alsText = (x: unknown) => zuBytes(JSON.stringify(x));
  // der Abschied kommt nach allem anderen aus dieser Verbindung und vor allem aus der nächsten
  const abschied = await schreibe(o.abschied.kanal, alsText(o.abschied.inhalt), LETZTE);
  const nichtZuViel = eimer(), neue = eimer(ANNAHME.neueJeSekunde, ANNAHME.neueAufEinmal);
  return new Promise<Leitung>((fertig, fehler) => {
    const ws = new WebSocket(adresse, 'mqtt');
    ws.binaryType = 'arraybuffer';
    const lies = paketleser(ANNAHME.bytes);
    let offen = false, zu = false, wartend = 0;
    let schlange: Promise<void> = Promise.resolve();
    let eingang: Promise<void> = Promise.resolve();
    let puls: ReturnType<typeof setInterval> | undefined;
    const hoert = new Set<Kanal>(o.empfange);
    let nummer = 1;
    // Bilder laufen über eine eigene Verbindung; geht keine zweite auf, wie alles andere über diese
    let bildweg: Sendeverbindung | null = null, zweiteGeht = true;
    let bildschlange: Promise<void> = Promise.resolve();
    let ruhe: ReturnType<typeof setTimeout> | undefined;
    const bildwegZu = () => { clearTimeout(ruhe); bildweg?.schliesse(); bildweg = null; };
    const sendeBild = (bytes: Uint8Array) => {
      if (zu) return;
      if (zweiteGeht) bildweg ??= sendeverbindung(adresse);
      clearTimeout(ruhe);
      bildschlange = bildschlange.then(async () => {
        const b = senden(thema('bild'), await schreibe('bild', bytes)), weg = bildweg;
        if (weg) {
          const geht = await weg.bereit;
          if (geht && weg.schicke(b)) return;
          // nie aufgegangen: nicht bei jedem Block neu versuchen. Abgerissen: der nächste Block öffnet eine neue.
          if (!geht) zweiteGeht = false;
          if (weg === bildweg) bildwegZu();
        }
        roh(b);
      }).catch(() => {}).then(() => { clearTimeout(ruhe); if (bildweg) ruhe = setTimeout(bildwegZu, BILDVERBINDUNG.ruheMs); });
    };
    const beenden = () => {
      if (zu) return;
      zu = true;
      clearTimeout(frist); clearInterval(puls); bildwegZu();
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
      adresse,
      // Verschlüsseln ist asynchron: über die Schlange bleibt die Reihenfolge erhalten
      sende(kanal, inhalt) { schlange = schlange.then(async () => roh(senden(thema(kanal), await schreibe(kanal, alsText(inhalt))))).catch(() => {}); },
      sendeBytes(kanal, bytes) { if (kanal === 'bild') { sendeBild(bytes); return; } schlange = schlange.then(async () => roh(senden(thema(kanal), await schreibe(kanal, bytes)))).catch(() => {}); },
      hoere(kanal, an) {
        if (an === hoert.has(kanal)) return;
        if (an) hoert.add(kanal); else hoert.delete(kanal);
        nummer = (nummer % 65_535) + 1;
        const n = new Uint8Array([nummer >> 8, nummer & 255]);
        roh(an ? paket(0x82, n, text(thema(kanal)), new Uint8Array([0])) : paket(0xa2, n, text(thema(kanal))));
      },
      voll: () => (bildweg ? bildweg.voll() : ws.bufferedAmount > PUFFER_VOLL),
      schliesse(leise = true) {
        bildwegZu();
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
          if (p.kopf & 1) continue;
          const { thema: t, inhalt } = themaUndInhalt(p.rumpf);
          const kanal = [...hoert].find((k) => thema(k) === t);
          // kommt mehr, als sich prüfen lässt, fällt es weg: Der nächste Stand holt alles nach
          if (!kanal || wartend >= ANNAHME.wartend) continue;
          wartend++;
          eingang = eingang.then(async () => {
            const x = await entsiegeln(o.raum, t, kanal, inhalt, o.gehoert, () => neue(''));
            if (!x || zu) return;
            if (kanal === 'bild') { o.bytes?.(x.inhalt, x.von); return; }
            if (!nichtZuViel(x.von)) return;
            const n = JSON.parse(new TextDecoder().decode(x.inhalt)) as Record<string, unknown> | null;
            // was als Absender dabeisteht, muss zur Unterschrift passen
            if (n && n.von === x.von) o.nachricht(kanal, n, x.von);
          }).catch(() => {}).then(() => { wartend--; });
        }
      }
    };
  });
}
