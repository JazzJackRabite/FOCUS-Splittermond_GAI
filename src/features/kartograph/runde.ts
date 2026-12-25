/**
 * Kartograph: die laufende Runde. Eröffnen, Beitreten und Wiederfinden stehen im gemeinsamen Kern (features/runde/kern.ts).
 *
 * Karten sind größer als das Spielbrett, deshalb geht nicht jedes Mal alles hinaus:
 * - Jede Änderung zählt die Fassung (`rev`) hoch. Der Stand des Hosts nennt die Fassung und die letzten Änderungen; wer sie
 *   lückenlos hat, führt sie selbst aus. Fehlt etwas (gerade beigetreten, Nachricht verloren, Karte gewechselt), holt der
 *   Browser den ganzen Inhalt nach.
 * - Das Kartenbild geht in Blöcken über einen eigenen Kanal, den nur abonniert, wer es noch nicht hat. Fehlende Blöcke
 *   werden nachgefordert, am Ende muss der Fingerabdruck stimmen.
 */
import { useSyncExternalStore } from 'react';
import { Kern, istId, warte, type KernStand, type Lose, type Merkzettel, type Mitspieler, type Rolle, type Spieler } from '../runde/kern';
import { Bremse, ZU_SEHEN, weichen } from '../runde/grenzen';
import { neueKennung, verkettet } from '../runde/vermittlung';
import { GEIST } from '../spielbrett/runde';
import { istStrichfarbe, type Strichfarbe } from '../spielbrett/zeichnung';
import { bildPruefen, bildZuGross } from './bild';
import { LEERE_KARTE, aktionLesen, anwenden, karteLesen, type Aktion, type Karte, type Kartenbild } from './karte';
import { aufraeumen, bildHolen, bildSpeichern, fingerabdruck } from './lager';
import { werkstatt as eigene, type Werkstatt } from './werkstatt';

/** „Schaut mal hier“: ein Zeichen, das für einen Augenblick bei allen erscheint */
/** jemand zeigt auf eine Stelle oder pingt einen Ort (`ort`: dessen Kennung) */
export interface Zeig { id: string; x: number; y: number; name: string; ort?: string; ich?: boolean; /** Kennung, bei fremden */ von?: string }
/** Strich mit dem Geiststift: x, y, x, y … in Kartenkoordinaten. `ende`: abgesetzt, er geht von selbst wieder weg; `name` leer: der eigene */
export interface Geist { von: string; name: string; farbe: Strichfarbe; p: number[]; ende?: true }
export interface KartenStand extends KernStand {
  karte: Karte;
  zeigt: Zeig[];
  /** laufende Geiststriche der anderen und alle, die gerade verblassen */
  geister: Record<string, Geist>;
  /** Übertragung des Kartenbilds; null: nichts unterwegs */
  bildfortschritt: { geladen: number; von: number } | null;
}
const AUS: KartenStand = { phase: 'aus', rolle: null, code: '', ich: null, spieler: [], hinweis: null, karte: LEERE_KARTE, zeigt: [], geister: {}, bildfortschritt: null };

/**
 * Messung vom 23.12.2026, Rechner des Nutzers, 64 Blöcke zu 96 KB: HiveMQ alle 60 ms und EMQX alle 120 ms ohne Verlust.
 * Dichter als etwa 100 ms verwirft EMQX Nachrichten.
 */
export const UEBERTRAGUNG = { block: 96 * 1024, abstand: 120, nachfragen: 4_000, textstueck: 48_000, inhaltNach: 150, inhaltNochmal: 2_500, schritteLang: 4_000, zeigen: 4_500 };
/** Geiststift, wie auf dem Spielbrett: So lange darf nichts kommen, dann gilt der Strich als abgesetzt; so viele Zahlen je Strich. Wie viele Striche: runde/grenzen.ts */
const GEIST_VERLOREN = 7_000, GEIST_ZAHLEN = 1_200;
const KOPF = 16;
const SCHRITTE_ZEICHEN = 60_000;

interface Schritt { rev: number; aktion: Aktion; wer: Spieler }
const bloeckeVon = (bytes: number) => Math.ceil(bytes / UEBERTRAGUNG.block);
const zahl32 = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const alsZahl32 = (n: number) => new Uint8Array([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const hashAnfang = (hash: string) => new Uint8Array(Array.from({ length: 8 }, (_, i) => parseInt(hash.slice(i * 2, i * 2 + 2), 16)));

/** wo die Bilder dieses Browsers liegen */
export interface Bilderquelle { holen: typeof bildHolen; speichern: typeof bildSpeichern; /** Bilder früherer Runden wegwerfen */ aufraeumen?: () => Promise<void>; pruefen: (b: Kartenbild, daten: Uint8Array) => Promise<unknown> }

export class Kartenrunde extends Kern<Karte, Aktion, KartenStand> {
  /** Fassung des Inhalts: beim Host die eigene, sonst die letzte vom Host erhaltene */
  private rev = 0;
  // Host
  private schritte: (Schritt & { zeit: number; zeichen: number })[] = [];
  private inhaltLaeuft = false;
  private blockwunsch = new Set<number>();
  private blockLauf = false;
  // Gast
  private stuecke: { rev: number; teile: (string | undefined)[] } | null = null;
  private inhaltGefragt = 0;
  private abruf: { bild: Kartenbild; teile: (Uint8Array | undefined)[]; geladen: number; zuletzt: number; fehlversuche: number } | null = null;

  constructor(adressen?: string[], private werkstatt: Werkstatt = eigene, private bilder: Bilderquelle = { holen: bildHolen, speichern: bildSpeichern, aufraeumen, pruefen: bildPruefen }) {
    super({
      bereich: 'karte', ablage: 'fokus_kartograph', leer: LEERE_KARTE, aktionLesen, anwenden,
      gehoertEtwas: () => false,
      texte: {
        unsicher: 'Zum Teilen braucht der Kartograph eine sichere Verbindung (https). Unter dieser Adresse kann der Browser nicht verschlüsseln.',
        nichtGefunden: (code) => `Keine offene Kartenrunde mit dem Code ${code} gefunden. Stimmt der Code, und hat der Host den Kartographen offen? Codes vom Spielbrett gelten hier nicht. Hat einer von euch die Seite schon länger offen, ladet sie beide neu.`,
        verloren: 'Eine Änderung ist beim Host nicht angekommen und wurde zurückgenommen.',
      },
    }, AUS, adressen);
  }

  protected inhalt = (): Karte => this.stand.karte;
  protected zeige(karte: Karte): void { if (karte !== this.stand.karte) this.setze({ karte }); }
  protected zettelInhalt = (): Partial<Merkzettel> => ({ karte: this.stand.karte.id });
  protected beigabe(): Lose { return { karte: this.stand.karte.id }; }
  protected passt(n: Lose): boolean { return n.karte === this.stand.karte.id; }

  protected async anfang(rolle: Rolle, zettel: Merkzettel): Promise<Karte | null> {
    this.schritte = []; this.stuecke = null; this.inhaltGefragt = 0; this.abruf = null;
    if (rolle === 'gast') { this.rev = 0; return LEERE_KARTE; }
    // auch nach dem Neuladen höher als jede Fassung, die die anderen schon haben
    this.rev = Date.now();
    return typeof zettel.karte === 'string' ? this.werkstatt.holen(zettel.karte) : null;
  }

  // -------------------------------------------------------------- Host
  /** die geöffnete Karte teilen */
  async teile(karte: Karte, name: string): Promise<void> { await this.hoste(name, { karte: karte.id }); }

  /** andere Karte für alle zeigen */
  wechsle(karte: Karte): void {
    if (this.stand.rolle !== 'host' || karte.id === this.stand.karte.id) return;
    this.rev++; this.schritte = []; this.blockwunsch.clear();
    this.setze({ karte, zeigt: [], geister: {} });
    this.hostMerken();
    this.planeStand();
  }

  protected hostNeu(karte: Karte, aktion: Aktion, wer: Spieler): void {
    this.schritte.push({ rev: ++this.rev, aktion, wer: { id: wer.id, name: wer.name, host: wer.host }, zeit: Date.now(), zeichen: JSON.stringify(aktion).length });
    this.werkstatt.uebernimm(karte, wer.id !== this.stand.ich?.id);
  }

  protected sendeStand(): void {
    if (this.stand.rolle !== 'host' || !this.leitung) return;
    const jetzt = Date.now();
    this.zuletztGesendet = jetzt;
    this.schritte = this.schritte.filter((s) => jetzt - s.zeit < UEBERTRAGUNG.schritteLang);
    // zu viel auf einmal: Wer die älteren nicht mitbekommen hat, holt den ganzen Inhalt
    let platz = SCHRITTE_ZEICHEN, ab = this.schritte.length;
    while (ab > 0 && platz >= this.schritte[ab - 1].zeichen) platz -= this.schritte[--ab].zeichen;
    this.leitung.sende('alle', {
      t: 'stand', von: this.stand.ich!.id, karte: this.stand.karte.id, rev: this.rev, spieler: this.stand.spieler, bis: this.bis,
      schritte: this.schritte.slice(ab).map(({ rev, aktion, wer }) => ({ rev, aktion, wer })),
    });
  }

  /** Karte und Bild gehen über die Leitung des Hosts hinaus: Wer dauernd danach fragt, bekommt sie nicht dauernd. Das Programm fragt höchstens alle 2,5 und 4 Sekunden. */
  private anfragen = new Map<string, { beginn: number; zeit: number; menge: number }>();
  /** `menge`: was diese Anfrage kostet; in zehn Minuten sind `hoechstens` drin */
  private anfrageErlaubt(schluessel: string, menge: number, hoechstens: number): boolean {
    const jetzt = Date.now();
    let a = this.anfragen.get(schluessel);
    if (!a || jetzt - a.beginn > 600_000) a = { beginn: jetzt, zeit: 0, menge: 0 };
    if (jetzt - a.zeit < Math.min(UEBERTRAGUNG.inhaltNochmal, UEBERTRAGUNG.nachfragen) * 0.6 || a.menge + menge > hoechstens) return false;
    if (this.anfragen.size > 400) this.anfragen.clear();
    this.anfragen.set(schluessel, { ...a, zeit: jetzt, menge: a.menge + menge });
    return true;
  }
  protected hostMehr(n: Lose, von: Mitspieler): void {
    if (n.t === 'brauche') { if (this.anfrageErlaubt(`inhalt ${von.id}`, 1, 120)) void this.sendeInhalt(); return; }
    const { bild } = this.stand.karte;
    if (n.t !== 'bild' || !bild || n.hash !== bild.hash) return;
    const anzahl = bloeckeVon(bild.bytes);
    const fehlt = Array.isArray(n.fehlt) ? n.fehlt.filter((i): i is number => Number.isInteger(i) && i >= 0 && i < anzahl) : Array.from({ length: anzahl }, (_, i) => i);
    // das ganze Bild und reichlich Nachforderungen für eine schlechte Leitung
    if (!fehlt.length || !this.anfrageErlaubt(`${bild.hash} ${von.id}`, fehlt.length, anzahl * 5 + 20)) return;
    for (const i of fehlt) this.blockwunsch.add(i);
    void this.sendeBloecke();
  }

  private async sendeInhalt(): Promise<void> {
    if (this.inhaltLaeuft) return;
    this.inhaltLaeuft = true;
    const { lauf } = this;
    // kurz warten: Nach einem Kartenwechsel fragen alle zugleich
    await warte(UEBERTRAGUNG.inhaltNach);
    const text = JSON.stringify(this.stand.karte), { rev } = this;
    const n = Math.max(1, Math.ceil(text.length / UEBERTRAGUNG.textstueck));
    for (let i = 0; i < n && lauf === this.lauf && this.leitung && rev <= this.rev; i++) {
      if (i) await warte(UEBERTRAGUNG.abstand);
      this.leitung?.sende('alle', { t: 'inhalt', von: this.stand.ich?.id, rev, i, n, s: text.slice(i * UEBERTRAGUNG.textstueck, (i + 1) * UEBERTRAGUNG.textstueck) });
    }
    this.inhaltLaeuft = false;
  }

  private async sendeBloecke(): Promise<void> {
    if (this.blockLauf) return;
    this.blockLauf = true;
    const { lauf } = this;
    const { bild } = this.stand.karte;
    const roh = bild && (await this.bilder.holen(bild.hash))?.daten;
    const kopf = bild && hashAnfang(bild.hash);
    while (roh && bild && kopf && this.blockwunsch.size && lauf === this.lauf && this.leitung && this.stand.karte.bild?.hash === bild.hash) {
      // im Hintergrund weckt der Browser nur etwa einmal je Sekunde: dann mehrere auf einmal
      for (let k = document.visibilityState === 'hidden' ? 8 : 1; k > 0 && this.blockwunsch.size && !this.leitung.voll(); k--) {
        const i = Math.min(...this.blockwunsch);
        this.blockwunsch.delete(i);
        this.leitung.sendeBytes('bild', verkettet(alsZahl32(i), alsZahl32(bloeckeVon(bild.bytes)), kopf, roh.subarray(i * UEBERTRAGUNG.block, (i + 1) * UEBERTRAGUNG.block)));
      }
      await warte(UEBERTRAGUNG.abstand);
    }
    this.blockLauf = false;
    // während des Wartens kann sich die Karte geändert haben und schon jemand nach dem neuen Bild gefragt haben
    if (this.blockwunsch.size && this.leitung && lauf === this.lauf && roh && this.stand.karte.bild?.hash !== bild?.hash) void this.sendeBloecke();
  }

  // -------------------------------------------------------------- Gast
  protected gastStand(n: Lose): void {
    if (typeof n.rev !== 'number' || !Number.isSafeInteger(n.rev)) return;
    const vorher = this.vomHost;
    if (n.karte === this.vomHost.id && Array.isArray(n.schritte)) {
      for (const s of n.schritte as Lose[]) {
        const aktion = aktionLesen(s?.aktion), wer = s?.wer as Lose | undefined;
        if (s?.rev !== this.rev + 1 || !aktion || typeof wer?.id !== 'string' || typeof wer.name !== 'string') continue;
        this.vomHost = anwenden(this.vomHost, aktion, { id: wer.id, name: wer.name, host: wer.host === true }, true);
        this.rev++;
      }
    }
    if (n.karte === this.vomHost.id && n.rev === this.rev) { this.bestaetigt(n); this.zeige(this.vorschau()); } else {
      if (vorher !== this.vomHost) this.zeige(this.vorschau());
      this.frageInhalt();
    }
    this.bildSicherstellen();
  }

  private frageInhalt(): void {
    if (Date.now() - this.inhaltGefragt < UEBERTRAGUNG.inhaltNochmal) return;
    this.inhaltGefragt = Date.now();
    this.sendeAnHost({ t: 'brauche', von: this.stand.ich!.id });
  }

  protected gastMehr(n: Lose): void {
    if (n.t !== 'inhalt' || typeof n.rev !== 'number' || typeof n.s !== 'string' || !Number.isInteger(n.i) || !Number.isInteger(n.n)) return;
    const i = n.i as number, anzahl = n.n as number;
    if (anzahl < 1 || anzahl > 200 || i < 0 || i >= anzahl || (n.rev <= this.rev && this.vomHost.id)) return;
    if (this.stuecke?.rev !== n.rev || this.stuecke.teile.length !== anzahl) this.stuecke = { rev: n.rev, teile: Array.from({ length: anzahl }) };
    this.stuecke.teile[i] = n.s;
    if (this.stuecke.teile.some((t) => t === undefined)) return;
    let karte: Karte | null = null;
    try { karte = karteLesen(JSON.parse(this.stuecke.teile.join(''))); } catch { /* beschädigt: neu holen */ }
    this.stuecke = null;
    if (!karte) return;
    if (karte.id !== this.vomHost.id && this.vomHost.id) { this.offeneVerwerfen(); this.setze({ zeigt: [], geister: {} }); }
    this.vomHost = karte;
    this.rev = n.rev;
    this.inhaltGefragt = 0;
    this.zeige(this.vorschau());
    this.bildSicherstellen();
  }

  protected beiVerbunden(): void { if (this.stand.rolle === 'gast') { this.inhaltGefragt = 0; if (this.abruf && this.abruf.zuletzt !== Infinity) this.abruf.zuletzt = 0; this.bildSicherstellen(); } else this.blockwunsch.clear(); }
  protected beiEnde(): void { this.abruf = null; this.blockwunsch.clear(); }
  protected beiJedemTakt(jetzt: number): void {
    if (this.stand.rolle === 'gast' && this.stand.phase === 'laeuft' && this.abruf && jetzt - this.abruf.zuletzt > UEBERTRAGUNG.nachfragen) this.bildFragen();
  }

  /** Bild der gezeigten Karte beschaffen, falls es in diesem Browser noch fehlt */
  private bildSicherstellen(): void {
    const { bild } = this.stand.karte;
    if (!bild || this.stand.rolle !== 'gast' || this.abruf?.bild.hash === bild.hash) return;
    if (bildZuGross(bild)) {
      this.abruf = { bild, teile: [], geladen: 0, zuletzt: Infinity, fehlversuche: 0 };
      this.setze({ bildfortschritt: null, hinweis: 'Das Kartenbild dieser Runde ist zu groß und wird nicht geladen.' });
      return;
    }
    const abruf = { bild, teile: Array.from<Uint8Array | undefined>({ length: bloeckeVon(bild.bytes) }), geladen: 0, zuletzt: Date.now(), fehlversuche: 0 };
    this.abruf = abruf;
    void this.bilder.holen(bild.hash).then((da) => {
      if (this.abruf !== abruf) return;
      // `abruf` bleibt stehen: dieses Bild ist erledigt und wird nicht noch einmal gesucht
      if (da) { this.bildFertig(); return; }
      this.bildFragen();
    });
  }
  private bildFertig(): void {
    this.leitung?.hoere('bild', false);
    if (this.abruf) this.abruf.zuletzt = Infinity;
    this.setze({ bildfortschritt: null });
  }
  private bildFragen(): void {
    const a = this.abruf;
    if (!a || !this.leitung || !this.stand.ich) return;
    a.zuletzt = Date.now();
    this.leitung.hoere('bild', true);
    this.setze({ bildfortschritt: { geladen: a.geladen, von: a.bild.bytes } });
    const fehlt = a.teile.flatMap((t, i) => (t ? [] : [i]));
    this.sendeAnHost({ t: 'bild', von: this.stand.ich.id, hash: a.bild.hash, fehlt: fehlt.length === a.teile.length ? null : fehlt });
  }
  protected bytes(b: Uint8Array): void {
    const a = this.abruf;
    if (!a || a.zuletzt === Infinity || b.length <= KOPF) return;
    const i = zahl32(b, 0), anfang = hashAnfang(a.bild.hash);
    if (zahl32(b, 4) !== a.teile.length || i >= a.teile.length || a.teile[i] || anfang.some((x, k) => b[8 + k] !== x)) return;
    a.teile[i] = b.slice(KOPF);
    a.geladen += b.length - KOPF;
    a.zuletzt = Date.now();
    this.setze({ bildfortschritt: { geladen: Math.min(a.geladen, a.bild.bytes), von: a.bild.bytes } });
    if (a.teile.every(Boolean)) void this.bildZusammensetzen(a);
  }
  private async bildZusammensetzen(a: NonNullable<Kartenrunde['abruf']>): Promise<void> {
    const daten = verkettet(...(a.teile as Uint8Array[]));
    let gut = false;
    try { gut = (await fingerabdruck(daten)) === a.bild.hash && !!(await this.bilder.pruefen(a.bild, daten), true); } catch { /* unten */ }
    if (this.abruf !== a) return;
    if (gut) { await this.bilder.speichern({ hash: a.bild.hash, typ: a.bild.typ, daten }); if (this.abruf === a) this.bildFertig(); void this.bilder.aufraeumen?.(); return; }
    a.teile.fill(undefined); a.geladen = 0;
    if (++a.fehlversuche < 3) { this.bildFragen(); return; }
    this.bildFertig();
    this.setze({ hinweis: 'Das Kartenbild kam beschädigt an. Verlasse die Runde und tritt noch einmal bei.' });
  }

  // -------------------------------------------------------------- Zeigen
  /** Einen Ort bei allen kurz pulsieren lassen; das darf jeder bei jedem Ort */
  pinge(id: string): boolean { const o = this.stand.karte.orte.find((e) => e.id === id); return !o || this.zeigeAuf(o.x, o.y, id); }
  /** false: gerade zu viele, niemand hat ihn gesehen */
  zeigeAuf(x: number, y: number, ort?: string): boolean {
    const { ich, phase, karte } = this.stand;
    // ohne Runde sieht man es nur selbst
    if (phase === 'aus') { this.zeigen({ x, y, name: 'Du', ort, ich: true }); return true; }
    if (!ich || phase !== 'laeuft') return true;
    if (!this.eigene.darf('ping', ich)) return false;
    this.leitung?.sende('alle', { t: 'zeig', von: ich.id, karte: karte.id, x: Math.round(x), y: Math.round(y), ort });
    this.zeigen({ x, y, name: 'Du', ort, ich: true });
    return true;
  }
  /** wie viele Pings und neue Geiststriche: die eigenen und die der anderen */
  private eigene = new Bremse(false);
  private fremde = new Bremse(true);
  private laufend: string | null = null;
  /** Nachrichten dazu: Der Geiststift sendet höchstens 9 je Sekunde. Alles darüber fällt weg. */
  private eimer = new Map<string, { voll: number; zeit: number }>();
  private zuViel(von: string, jeSekunde: number): boolean {
    const jetzt = Date.now(), e = this.eimer.get(von) ?? { voll: 0, zeit: jetzt };
    e.voll = Math.max(0, e.voll - ((jetzt - e.zeit) / 1000) * jeSekunde) + 1; e.zeit = jetzt;
    if (this.eimer.size > 200) this.eimer.clear();
    this.eimer.set(von, e);
    if (e.voll > jeSekunde * 1.5) { e.voll = jeSekunde * 1.5; return true; }
    return false;
  }
  protected anAlle(n: Lose): void {
    const wer = this.stand.spieler.find((s) => s.id === n.von);
    if (!wer || (n.t !== 'geist' && n.t !== 'zeig') || this.zuViel(wer.id, 25) || (!wer.host && this.zuViel('alle', 150))) return;
    if (n.t === 'geist') { if (n.karte === this.stand.karte.id) this.geistVon(n, wer); return; }
    if (n.t === 'zeig' && n.karte === this.stand.karte.id && typeof n.x === 'number' && typeof n.y === 'number' && Math.abs(n.x) < 1e6 && Math.abs(n.y) < 1e6 && this.fremde.darf('ping', wer)) {
      const o = this.stand.karte.orte.find((e) => e.id === n.ort);
      this.zeigen({ x: o?.x ?? n.x, y: o?.y ?? n.y, name: wer.name, ort: o?.id, von: wer.id });
    }
  }
  // -------------------------------------------------------------- Geiststift: live für alle, hinterlässt nichts
  private geistUhr = new Map<string, ReturnType<typeof setTimeout>>();
  /** Zwischenstand des eigenen Strichs; gesendet werden nur die Zahlen ab `ab`. null: abgebrochen. false: gerade zu viele Striche, niemand sieht ihn */
  zeigeGeist(id: string, g: Pick<Geist, 'farbe' | 'p' | 'ende'> | null, ab = 0): boolean {
    const { ich, phase, karte } = this.stand;
    if (g && ich && phase === 'laeuft' && this.laufend !== id) { if (!this.eigene.darf('strich', ich)) return false; this.laufend = id; }
    // der eigene bleibt nach dem Absetzen auch hier noch stehen
    if (g?.ende) this.geistSetzen(id, { von: ich?.id ?? '', name: '', farbe: g.farbe, p: g.p, ende: true });
    if (!ich || phase !== 'laeuft') return true;
    this.leitung?.sende('alle', { t: 'geist', von: ich.id, karte: karte.id, id, ...(g ? { farbe: g.farbe, ab, p: g.p.slice(ab), ...(g.ende ? { ende: true } : {}) } : { weg: true }) });
    return true;
  }
  private geistVon(n: Lose, wer: Mitspieler): void {
    if (!istId(n.id)) return;
    const alt = this.stand.geister[n.id];
    if (alt && alt.von !== wer.id) return;
    if (n.weg === true) { if (alt) this.geistSetzen(n.id, null); return; }
    if (alt?.ende && n.ende === true) return;
    const neu = Array.isArray(n.p) && n.p.length % 2 === 0 && n.p.length <= GEIST_ZAHLEN && n.p.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e6) ? (n.p as number[]) : null;
    if (!neu || !istStrichfarbe(n.farbe) || (!alt && !this.fremde.darf('strich', wer))) return;
    const ab = Number.isSafeInteger(n.ab) ? Math.max(0, n.ab as number) : 0;
    const p = [...(alt?.p ?? []).slice(0, ab), ...neu].slice(0, GEIST_ZAHLEN);
    const andere = Object.entries(this.stand.geister).flatMap(([id, g]) => (id === n.id ? [] : [{ id, von: g.von, zahlen: g.p.length }]));
    for (const id of weichen(andere, { von: wer.id, zahlen: p.length }, this.hostKennung())) this.geistSetzen(id, null);
    this.geistSetzen(n.id, { von: wer.id, name: wer.name, farbe: n.farbe, p, ...(n.ende === true ? { ende: true as const } : {}) });
  }
  private geistSetzen(id: string, g: Geist | null): void {
    clearTimeout(this.geistUhr.get(id));
    this.geistUhr.delete(id);
    const { [id]: _alt, ...rest } = this.stand.geister;
    this.setze({ geister: g ? { ...rest, [id]: g } : rest });
    if (!g) return;
    this.geistUhr.set(id, setTimeout(() => {
      const da = this.stand.geister[id];
      if (da) this.geistSetzen(id, da.ende ? null : { ...da, ende: true });
      else this.geistUhr.delete(id);
    }, g.ende ? GEIST.bleibt + GEIST.ausblenden + 500 : GEIST_VERLOREN));
  }

  private zeigen(neu: Omit<Zeig, 'id'>): void {
    const z: Zeig = { id: neueKennung(), ...neu };
    // derselbe Ort noch einmal: von vorn statt doppelt; wer viel pingt, verdrängt zuerst seine eigenen
    const andere = this.stand.zeigt.filter((e) => !z.ort || e.ort !== z.ort), seine = andere.filter((e) => e.von === z.von);
    const zuViel = new Set(seine.slice(0, Math.max(0, seine.length - ZU_SEHEN.pingsPerson + 1)));
    this.setze({ zeigt: [...andere.filter((e) => !zuViel.has(e)).slice(1 - ZU_SEHEN.pings), z] });
    setTimeout(() => { if (this.stand.zeigt.includes(z)) this.setze({ zeigt: this.stand.zeigt.filter((e) => e !== z) }); }, UEBERTRAGUNG.zeigen);
  }
}

/** Die Runde dieses Tabs; läuft weiter, wenn man den Kartographen verlässt */
export const kartenrunde = new Kartenrunde();
export const useKartenrunde = (): KartenStand => useSyncExternalStore(kartenrunde.abonniere, kartenrunde.lies, kartenrunde.lies);
