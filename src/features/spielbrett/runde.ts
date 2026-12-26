/**
 * Spielbrett: die laufende Runde. Eröffnen, Beitreten und Wiederfinden stehen im gemeinsamen Kern (features/runde/kern.ts).
 * Hier: Jeder Stand enthält das ganze Brett; eine verlorene Nachricht holt deshalb die nächste nach. Dazu die Bewegung beim
 * Ziehen, die alle live sehen.
 *
 * Die Zeichnung (zeichnung.ts) wäre dafür zu groß: Der Host schickt jede Änderung einzeln und nennt im Stand nur die Fassung.
 * Wer eine andere hat, holt sich das Ganze. Ändern kann sie nur der Host; was Gäste schicken, wird gar nicht erst gelesen.
 * Stifte zeigen allen live, was gerade gezeichnet wird; der Geiststift hinterlässt sonst nichts.
 *
 * Die Figur des eigenen Charakters bewegen seine Handlungen (eigener.ts) mit denselben Aktionen, die auch das Brett benutzt.
 */
import { useSyncExternalStore } from 'react';
import { LEERES_BRETT, aktionLesen, anwenden, brettLesen, istKoordinate, istOrt, meter, type Aktion, type Brett, type Ort } from './brett';
import { Bremse, weichen } from '../runde/grenzen';
import { eimer } from '../runde/vermittlung';
import { Kern, ZEITEN, istId, warte, type KernStand, type Lose, type Merkzettel, type Mitspieler, type Rolle } from '../runde/kern';
import { PUNKTE_HOECHSTENS, cm, istStaerke, istStrichart, istStrichfarbe, istDing, istStrich, passtNoch, punkteLesen, strichLesen, zeichnungLesen, type Feldelement, type Staerke, type Strich, type Strichart, type Strichfarbe } from './zeichnung';
import { dingLesen, winkel, type Ding } from './bilder';
import { ZEICHNUNG_SPEICHER as SPEICHER, aufraeumen, bildHolen, bildSpeichern } from './bildlager';
import { bildPruefen } from './bildaufnahme';
import { Bildweg, type Bildquelle } from './bildweg';
export { ZEITEN };
export type { Mitspieler } from '../runde/kern';
/** Wohin eine Figur gerade gezogen wird: ein Punkt auf dem Spielfeld (Meter) oder ein Ort auf dem Rad */
export type Zugziel = { x: number; y: number } | { ort: Ort; /** auf dem eigenen Feld: neue Stelle in der Reihenfolge */ stelle?: number };
/** Figur, die gerade jemand anderes zieht */
export type Gezogen = Zugziel & { von: string; zeit: number };
/** Lage eines Bilds, das der Host gerade verschiebt, vergrößert oder dreht */
export type Lage = Pick<Ding, 'x' | 'y' | 'b' | 'w'> & { zeit: number };
/** Was gerade jemand zeichnet; `ende`: abgesetzt, der Geiststift blendet dann aus */
export interface Stift { von: string; art: Strichart | 'geist'; farbe: Strichfarbe; staerke: Staerke; voll?: true; p: number[]; zeit: number; ende?: true }
export interface RundeStand extends KernStand {
  brett: Brett; gezogen: Record<string, Gezogen>;
  zeichnung: Feldelement[]; stifte: Record<string, Stift>;
  geschoben: Record<string, Lage>;
  /** Bilder, die noch unterwegs sind: Anteil 0 bis 1, −1: kommt nicht */
  laden: Record<string, number>;
  /** zählt hoch, wenn der Host ein gespeichertes Brett geladen hat: Dann zeigt jeder wieder alles */
  szene: number;
  /** Host: so viele Schritte an der Zeichnung lassen sich zurücknehmen */
  zurueck: number;
}
const LEER: Feldelement[] = [];
const AUS: RundeStand = { phase: 'aus', rolle: null, code: '', ich: null, brett: LEERES_BRETT, spieler: [], gezogen: {}, zeichnung: LEER, stifte: {}, geschoben: {}, laden: {}, szene: 0, zurueck: 0, hinweis: null };

const BEWEGT: (keyof RundeStand)[] = ['gezogen', 'stifte', 'geschoben', 'laden'];

/** Geiststift: so lange bleibt ein Strich nach dem Absetzen stehen, dann blendet er aus (Millisekunden) */
export const GEIST = { bleibt: 2_500, ausblenden: 1_200 };
/** Meldet sich jemand mitten im Strich nicht mehr, gilt er nach dieser Zeit als abgesetzt */
const STIFT_VERLOREN = 7_000;
/** Stifte und Ziehen: so viele Nachrichten je Person und Sekunde (gesendet werden höchstens neun), so viele neue Punkte je Nachricht */
const STIFT_NACHRICHTEN = 20, STIFT_PUNKTE = 200;
/** … und so viele von allen Mitspielern zusammen */
const STIFT_NACHRICHTEN_ALLER = 150;
/** Zeichnung am Stück: Zeichen je Nachricht, Pause dazwischen, kurz warten (oft fragen mehrere), nicht öfter fragen als */
export const ZEICHNUNG_SENDEN = { stueck: 48_000, abstand: 120, nach: 150, nochmal: 2_500 };
const SCHRITTE_HOECHSTENS = 60;

export class Runde extends Kern<Brett, Aktion, RundeStand> {
  /** Fassung der Zeichnung; 0: leer */
  private fassung = 0;
  /** Host: frühere Zeichnungen zum Zurücknehmen */
  private frueher: Feldelement[][] = [];
  private gruppe: string | null = null;
  private sendetGanz = false;
  /** wer die jetzige Fassung schon wie oft angefordert hat */
  private angefordert = new Map<string, { fassung: number; oft: number; zuletzt: number }>();
  private stuecke: { fassung: number; teile: (string | undefined)[] } | null = null;
  private gefragt = 0;
  /** Gast: Szene des Hosts, solange die Zeichnung dazu noch unterwegs ist */
  private neueSzene = 0;
  private stiftTakt = eimer(STIFT_NACHRICHTEN, STIFT_NACHRICHTEN * 2);
  private stiftTaktAller = eimer(STIFT_NACHRICHTEN_ALLER, STIFT_NACHRICHTEN_ALLER * 2);
  /** wie viele neue Geiststriche: die eigenen und die der anderen */
  private eigene = new Bremse(false);
  private fremde = new Bremse(true);
  private laufend: string | null = null;
  private bildweg: Bildweg;

  constructor(adressen?: string[], bilder: Bildquelle = { holen: bildHolen, speichern: bildSpeichern, pruefen: bildPruefen, aufraeumen }) {
    super({
      bereich: 'spielbrett', ablage: 'fokus_spielbrett', leer: LEERES_BRETT, aktionLesen, anwenden,
      gehoertEtwas: (b, id) => b.figuren.some((f) => f.besitzer === id),
      texte: {
        unsicher: 'Das Spielbrett braucht eine sichere Verbindung (https). Unter dieser Adresse kann der Browser nicht verschlüsseln.',
        nichtGefunden: (code) => `Keine offene Runde mit dem Code ${code} gefunden. Stimmt der Code, und hat der Host das Spielbrett offen? Hat einer von euch die Seite schon länger offen, ladet sie beide neu.`,
        verloren: 'Ein Zug ist beim Host nicht angekommen und wurde zurückgenommen.',
      },
    }, AUS, adressen);
    this.bildweg = new Bildweg({
      leitung: () => this.leitung,
      gebraucht: () => [...new Map(this.stand.zeichnung.filter(istDing).map((d) => [d.bild.hash, d.bild])).values()],
      anHost: (x) => this.sendeAnHost({ ...x, von: this.stand.ich?.id }),
      anAlle: (x) => this.leitung?.sende('alle', { ...x, von: this.stand.ich?.id }),
      zeige: (laden) => { const alt = this.stand.laden, k = Object.keys(laden); if (k.length !== Object.keys(alt).length || k.some((h) => alt[h] !== laden[h])) this.setze({ laden }); },
    }, bilder);
  }

  private ruhig: RundeStand = AUS;
  /** der Stand ohne das, was sich beim Ziehen und Zeichnen laufend ändert: bleibt derselbe, solange sich sonst nichts tut */
  liesRuhig = (): RundeStand => {
    const { ruhig, stand } = this;
    if (ruhig !== stand && (Object.keys(stand) as (keyof RundeStand)[]).some((k) => !BEWEGT.includes(k) && stand[k] !== ruhig[k])) this.ruhig = stand;
    return this.ruhig;
  };
  protected inhalt = (): Brett => this.stand.brett;
  protected zeige(brett: Brett): void { this.setze({ brett, gezogen: this.nurUnbewegte(this.stand.brett, brett) }); }
  protected hostNeu(): void { /* der Kern merkt sich den Inhalt */ }
  protected zettelInhalt = (): Partial<Merkzettel> => ({ brett: this.stand.brett });
  protected anfang = (rolle: Rolle, zettel: Merkzettel, ich: string): Brett => {
    this.frueher = []; this.gruppe = null; this.stuecke = null; this.angefordert.clear(); this.stiftTakt = eimer(STIFT_NACHRICHTEN, STIFT_NACHRICHTEN * 2); this.gefragt = 0; this.fassung = 0; this.neueSzene = 0;
    this.bildweg.neu(true);
    if (rolle !== 'host') return LEERES_BRETT;
    const zeichnung = this.gespeicherte(zettel.code);
    // auch nach dem Neuladen eine andere Fassung als jede, die die anderen schon haben
    if (zeichnung.length) { this.fassung = Date.now(); this.setze({ zeichnung }); }
    const brett = brettLesen(zettel.brett) ?? LEERES_BRETT;
    // Runden aus der Zeit vor den Schlüsselpaaren: Die Figuren des Hosts gehören ihm weiter
    return zettel.id && zettel.id !== ich ? { ...brett, figuren: brett.figuren.map((f) => (f.besitzer === zettel.id ? { ...f, besitzer: ich } : f)) } : brett;
  };

  protected sendeStand(): void {
    if (this.stand.rolle !== 'host' || !this.leitung) return;
    this.zuletztGesendet = Date.now();
    this.leitung.sende('alle', { t: 'stand', von: this.stand.ich!.id, brett: this.stand.brett, spieler: this.stand.spieler, bis: this.bis, z: this.fassung, szene: this.stand.szene });
  }
  protected gastStand(n: Lose): void {
    const brett = brettLesen(n.brett);
    if (!brett) return;
    this.bestaetigt(n);
    this.vomHost = brett;
    this.zeige(this.vorschau());
    const fassung = Number.isSafeInteger(n.z) ? (n.z as number) : 0;
    if (Number.isSafeInteger(n.szene)) this.neueSzene = n.szene as number;
    if (fassung !== this.fassung) {
      if (fassung) { this.frageZeichnung(); return; }
      this.fassung = 0; this.stuecke = null; this.setze({ zeichnung: LEER, geschoben: {}, laden: {} });
    }
    this.zeigeSzene();
  }
  private zeigeSzene(): void { if (this.neueSzene && this.neueSzene !== this.stand.szene) this.setze({ szene: this.neueSzene }); }

  protected beiJedemTakt(jetzt: number): void {
    const frisch = Object.entries(this.stand.gezogen).filter(([, g]) => jetzt - g.zeit <= 6_000);
    if (frisch.length < Object.keys(this.stand.gezogen).length) this.setze({ gezogen: Object.fromEntries(frisch) });
    const lagen = Object.entries(this.stand.geschoben).filter(([, l]) => jetzt - l.zeit <= STIFT_VERLOREN);
    if (lagen.length < Object.keys(this.stand.geschoben).length) this.setze({ geschoben: Object.fromEntries(lagen) });
    if (this.stand.rolle === 'gast' && this.stand.phase === 'laeuft') this.bildweg.takt(jetzt);
    const alle = Object.entries(this.stand.stifte);
    const da = alle.flatMap(([id, s]): [string, Stift][] => (s.ende ? (jetzt - s.zeit > GEIST.bleibt + GEIST.ausblenden + 500 ? [] : [[id, s]]) : jetzt - s.zeit <= STIFT_VERLOREN ? [[id, s]] : s.art === 'geist' ? [[id, { ...s, ende: true, zeit: jetzt }]] : []));
    if (da.length < alle.length || da.some(([, s], i) => s !== alle[i][1])) this.setze({ stifte: Object.fromEntries(da) });
  }
  protected beiGetrennt(): void { this.setze({ gezogen: {}, stifte: {}, geschoben: {} }); }
  protected beiVerbunden(): void { this.bildweg.neu(false); if (this.stand.rolle === 'gast') void this.bildweg.pruefe(); }
  protected beiEnde(): void { this.bildweg.neu(true); }
  protected bytes(b: Uint8Array): void { if (this.stand.rolle === 'gast') this.bildweg.bytes(b); }

  // -------------------------------------------------------------- Zeichnung: Host
  private gespeicherte(code: string): Feldelement[] {
    try {
      const x = JSON.parse(localStorage.getItem(SPEICHER) ?? 'null') as { code?: unknown; striche?: unknown } | null;
      if (x?.code === code) return zeichnungLesen(x.striche);
      // gehört zu einer Runde, die es nicht mehr gibt
      localStorage.removeItem(SPEICHER);
    } catch { /* gesperrt oder beschädigt: leer beginnen */ }
    return LEER;
  }
  /** `gruppe`: mehrere Änderungen in einem Zug (Radierer) lassen sich zusammen zurücknehmen */
  private aendereZeichnung(neu: Feldelement[], gruppe: string | null = null, zurueck = false): void {
    const { ich, code, zeichnung: alt } = this.stand;
    if (!ich) return;
    if (!zurueck && (!gruppe || gruppe !== this.gruppe)) this.frueher = [...this.frueher, alt].slice(-SCHRITTE_HOECHSTENS);
    this.gruppe = gruppe;
    const vor = this.fassung, da = new Map(alt.map((s) => [s.id, s])), bleibt = new Set(neu.map((s) => s.id));
    this.fassung = Math.max(vor + 1, Date.now());
    this.setze({ zeichnung: neu, zurueck: this.frueher.length });
    try { if (neu.length) localStorage.setItem(SPEICHER, JSON.stringify({ code, striche: neu })); else localStorage.removeItem(SPEICHER); } catch { /* voll oder gesperrt: dann nur bis zum Neuladen */ }
    // Geändertes geht wie Neues hinaus und ersetzt, was dieselbe Kennung hat
    const plus = neu.filter((s) => da.get(s.id) !== s), weg = alt.filter((s) => !bleibt.has(s.id)).map((s) => s.id);
    // zu viel auf einmal (alles Gelöschte zurückgeholt): Dann holen es sich die anderen in Stücken
    if (plus.reduce((n, s) => n + (istDing(s) ? 50 : s.p.length), 0) < 5_000) this.leitung?.sende('alle', { t: 'strich', von: ich.id, vor, fassung: this.fassung, plus, weg });
    this.planeStand();
  }
  private istHost = (): boolean => this.stand.rolle === 'host' && !!this.stand.ich;
  /** false: kein Platz mehr oder nicht erlaubt */
  zeichne(s: Omit<Strich, 'nr'>): boolean {
    return this.dazu(strichLesen({ ...s, nr: this.naechste() }));
  }
  private naechste = (): number => (this.stand.zeichnung.at(-1)?.nr ?? 0) + 1;
  private dazu(neu: Feldelement | null): boolean {
    const z = this.stand.zeichnung;
    if (!this.istHost() || !neu || !passtNoch(z, neu)) return false;
    this.aendereZeichnung([...z, neu]);
    return true;
  }
  radiere(ids: string[], gruppe: string): void {
    const z = this.stand.zeichnung, neu = z.filter((s) => !ids.includes(s.id));
    if (this.istHost() && neu.length < z.length) this.aendereZeichnung(neu, gruppe);
  }
  /** alle Striche; Bilder bleiben liegen */
  zeichnungLeeren(): void { if (this.istHost() && this.stand.zeichnung.some(istStrich)) this.aendereZeichnung(this.stand.zeichnung.filter(istDing)); }

  // -------------------------------------------------------------- Bilder: Host
  legeBild(d: Omit<Ding, 'nr' | 'art'>): boolean { return this.dazu(dingLesen({ ...d, art: 'bild', nr: this.naechste() })); }
  /** `gruppe`: gleiche Folge kleiner Schritte (Pfeiltasten) lässt sich zusammen zurücknehmen */
  setzeBild(d: Ding, gruppe?: string): void {
    const neu = dingLesen(d), alt = this.stand.zeichnung.find((e) => e.id === d.id);
    if (!this.istHost() || !neu || !alt || JSON.stringify(neu) === JSON.stringify(alt)) return;
    this.aendereZeichnung(this.stand.zeichnung.map((e) => (e.id === d.id ? neu : e)).sort((a, b) => a.nr - b.nr), gruppe ?? null);
  }
  loescheBild(id: string): void { const z = this.stand.zeichnung; if (this.istHost() && z.some((e) => e.id === id && istDing(e))) this.aendereZeichnung(z.filter((e) => e.id !== id)); }
  /** ganz nach oben oder unten in der eigenen Ebene */
  ordneBild(id: string, oben: boolean): void {
    const z = this.stand.zeichnung, d = z.find((e) => e.id === id);
    if (d && istDing(d)) this.setzeBild({ ...d, nr: oben ? this.naechste() : (z[0]?.nr ?? 0) - 1 });
  }
  /** Zwischenstand beim Verschieben, Vergrößern und Drehen */
  zeigeBild(d: Ding): void {
    if (this.istHost() && this.stand.phase === 'laeuft') this.leitung?.sende('alle', { t: 'lage', von: this.stand.ich!.id, id: d.id, x: cm(d.x), y: cm(d.y), b: cm(d.b), w: d.w });
  }
  zeichnungZurueck(): void {
    const alt = this.frueher.at(-1);
    if (!this.istHost() || !alt) return;
    this.frueher = this.frueher.slice(0, -1);
    this.aendereZeichnung(alt, null, true);
  }
  verlasse(): void {
    if (this.istHost()) try { localStorage.removeItem(SPEICHER); } catch { /* egal */ }
    super.verlasse();
  }
  /** Host: gespeichertes Brett (datei.ts) an die Stelle des jetzigen setzen, für alle. `personen`: Besitzer, die noch nicht da sind */
  ladeBrett(brett: Brett, zeichnung: Feldelement[], personen: { id: string; name: string }[]): boolean {
    if (!this.istHost()) return false;
    const { spieler } = this.stand;
    this.zeige(brett);
    this.setze({
      spieler: this.ohneFremde([...spieler, ...personen.filter((p) => !spieler.some((s) => s.id === p.id)).map((p) => ({ ...p, host: false, da: false }))]),
      szene: Math.max(Date.now(), this.stand.szene + 1), stifte: {}, gezogen: {},
    });
    this.hostMerken();
    // Zurücknehmen beginnt neu: Es brächte die alte Zeichnung zurück, aber nicht die alten Figuren
    this.frueher = [];
    this.aendereZeichnung(zeichnung, null, true);
    return true;
  }
  protected hostMehr(n: Lose, von: Mitspieler): void {
    if (n.t === 'zeichnung?') { if (this.darfFragen(von.id)) void this.sendeZeichnung(); } else if (n.t === 'bild?') this.bildweg.gewuenscht(n.hash, n.fehlt, von.id);
  }
  /** Dieselbe Fassung noch einmal gibt es sofort, dann in immer größeren Abständen: Eine kleine Frage löst sonst beliebig viel Antwort aus */
  private darfFragen(wer: string): boolean {
    const jetzt = Date.now(), a = this.angefordert.get(wer);
    const { oft, zuletzt } = a?.fassung === this.fassung ? a : { oft: 0, zuletzt: 0 };
    if (oft > 1 && jetzt - zuletzt < Math.min(60_000, ZEICHNUNG_SENDEN.nochmal * 2 ** (oft - 2))) return false;
    this.angefordert.set(wer, { fassung: this.fassung, oft: oft + 1, zuletzt: jetzt });
    return true;
  }
  private async sendeZeichnung(): Promise<void> {
    if (this.sendetGanz) return;
    this.sendetGanz = true;
    const { lauf } = this;
    await warte(ZEICHNUNG_SENDEN.nach);
    const { fassung } = this, text = JSON.stringify(this.stand.zeichnung), n = Math.max(1, Math.ceil(text.length / ZEICHNUNG_SENDEN.stueck));
    // ändert sich inzwischen etwas, ist diese Fassung überholt: Wer sie bekäme, müsste gleich noch einmal fragen
    for (let i = 0; i < n && lauf === this.lauf && this.leitung && fassung === this.fassung; i++) {
      if (i) await warte(ZEICHNUNG_SENDEN.abstand);
      this.leitung?.sende('alle', { t: 'zeichnung', von: this.stand.ich?.id, fassung, i, n, s: text.slice(i * ZEICHNUNG_SENDEN.stueck, (i + 1) * ZEICHNUNG_SENDEN.stueck) });
    }
    this.sendetGanz = false;
  }

  // -------------------------------------------------------------- Zeichnung: Gast
  private frageZeichnung(): void {
    if (Date.now() - this.gefragt < ZEICHNUNG_SENDEN.nochmal) return;
    this.gefragt = Date.now();
    this.sendeAnHost({ t: 'zeichnung?', von: this.stand.ich!.id });
  }
  /** kommt nur an, wenn der Host der Absender ist */
  protected gastMehr(n: Lose): void {
    if (n.t === 'bildfehlt') { this.bildweg.fehlt(n.hash); return; }
    if (n.t === 'lage') {
      const alt = this.stand.zeichnung.find((e) => e.id === n.id);
      const neu = alt && istDing(alt) && dingLesen({ ...alt, x: n.x, y: n.y, b: n.b, w: n.w });
      if (neu) this.setze({ geschoben: { ...this.stand.geschoben, [neu.id]: { x: neu.x, y: neu.y, b: neu.b, w: winkel(neu.w), zeit: Date.now() } } });
      return;
    }
    if (!Number.isSafeInteger(n.fassung)) return;
    const fassung = n.fassung as number;
    if (n.t === 'strich') {
      if (n.vor !== this.fassung || !Array.isArray(n.plus) || !Array.isArray(n.weg)) return;
      const weg = new Set<unknown>(n.weg);
      this.uebernimm(fassung, zeichnungLesen([...n.plus, ...this.stand.zeichnung.filter((s) => !weg.has(s.id))]));
    } else if (n.t === 'zeichnung') {
      const { i, n: anzahl, s } = n as { i: number; n: number; s: unknown };
      if (typeof s !== 'string' || !Number.isInteger(i) || !Number.isInteger(anzahl) || anzahl < 1 || anzahl > 40 || i < 0 || i >= anzahl || fassung === this.fassung) return;
      if (this.stuecke?.fassung !== fassung || this.stuecke.teile.length !== anzahl) this.stuecke = { fassung, teile: Array.from({ length: anzahl }) };
      this.stuecke.teile[i] = s;
      if (this.stuecke.teile.some((t) => t === undefined)) return;
      try { this.uebernimm(fassung, zeichnungLesen(JSON.parse(this.stuecke.teile.join('')))); } catch { /* beschädigt: der nächste Stand fragt neu */ }
      this.stuecke = null;
    }
  }
  private uebernimm(fassung: number, zeichnung: Feldelement[]): void {
    this.fassung = fassung; this.gefragt = 0;
    // was fertig ist, wird nicht mehr als laufender Stift gezeigt
    const fertig = new Set(zeichnung.map((s) => s.id));
    this.setze({ zeichnung, stifte: Object.fromEntries(Object.entries(this.stand.stifte).filter(([id]) => !fertig.has(id))), geschoben: {} });
    this.zeigeSzene();
    void this.bildweg.pruefe();
  }

  // -------------------------------------------------------------- Stifte: live für alle
  /** Zwischenstand senden: bei Freihand nur die Punkte ab `ab`, sonst die ganze Form. `null`: abgebrochen. false: gerade zu viele Geiststriche, niemand sieht ihn */
  zeigeStift(id: string, s: Omit<Stift, 'von' | 'zeit'> | null, ab = 0): boolean {
    const { ich, phase } = this.stand;
    if (!ich) return true;
    if (s?.art === 'geist' && phase === 'laeuft' && this.laufend !== id) { if (!this.eigene.darf('strich', ich)) return false; this.laufend = id; }
    // der eigene Geiststift bleibt nach dem Absetzen auch hier noch stehen
    if (s?.art === 'geist' && s.ende) this.setze({ stifte: { ...this.stand.stifte, [id]: { ...s, von: ich.id, zeit: Date.now() } } });
    if (phase !== 'laeuft') return true;
    this.leitung?.sende('alle', { t: 'stift', von: ich.id, id, ...(s ? { ...s, ab, p: s.p.slice(ab).map(cm) } : { weg: true }) });
    return true;
  }
  private stiftVon(n: Lose, wer: Mitspieler): void {
    if (!istId(n.id)) return;
    const { [n.id]: alt, ...rest } = this.stand.stifte;
    if (alt && alt.von !== wer.id) return;
    if (n.weg === true) { if (alt) this.setze({ stifte: rest }); return; }
    if (alt?.ende && n.ende === true) return;
    const neu = Array.isArray(n.p) && n.p.length > STIFT_PUNKTE * 2 ? null : punkteLesen(n.p);
    // etwas Bleibendes kündigt nur der Host an
    if (!neu || !istStrichfarbe(n.farbe) || !istStaerke(n.staerke) || !(n.art === 'geist' || (istStrichart(n.art) && wer.host))) return;
    if (n.art === 'geist' && !alt && !this.fremde.darf('strich', wer)) return;
    const frei = n.art === 'geist' || n.art === 'frei', ab = frei && Number.isSafeInteger(n.ab) ? Math.max(0, n.ab as number) : 0;
    const p = [...(alt?.p ?? []).slice(0, ab), ...neu].slice(0, PUNKTE_HOECHSTENS * 2);
    const andere = Object.entries(rest).sort(([, x], [, y]) => x.zeit - y.zeit);
    const zuViel = weichen(andere.map(([id, s]) => ({ id, von: s.von, zahlen: s.p.length })), { von: wer.id, zahlen: p.length }, this.hostKennung());
    this.setze({
      stifte: {
        ...Object.fromEntries(andere.filter(([id]) => !zuViel.has(id))),
        [n.id]: { von: wer.id, art: n.art, farbe: n.farbe, staerke: n.staerke, ...(n.voll === true ? { voll: true as const } : {}), p, zeit: Date.now(), ...(n.ende === true ? { ende: true as const } : {}) },
      },
    });
  }

  /** Zwischenstand beim Ziehen, damit alle die Bewegung sehen; ohne Ziel: abgebrochen */
  zeigeZiehen(id: string, ziel?: Zugziel): void {
    if (!this.stand.ich || this.stand.phase !== 'laeuft') return;
    this.leitung?.sende('alle', { t: 'zieh', von: this.stand.ich.id, id, ...(!ziel ? {} : 'ort' in ziel ? ziel : { x: meter(ziel.x), y: meter(ziel.y) }) });
  }
  protected anAlle(n: Lose): void {
    const wer = this.stand.spieler.find((s) => s.id === n.von);
    if (!wer || (n.t !== 'stift' && n.t !== 'zieh')) return;
    // das Absetzen eines Strichs, der zu sehen ist, kommt immer an, sonst bliebe er stehen
    const zuSehen = typeof n.id === 'string' && Object.hasOwn(this.stand.stifte, n.id) ? this.stand.stifte[n.id] : undefined;
    const setztAb = n.t === 'stift' && (n.ende === true || n.weg === true) && zuSehen?.von === wer.id && !zuSehen.ende;
    if (!setztAb && (!this.stiftTakt(wer.id) || (!wer.host && !this.stiftTaktAller('')))) return;
    if (n.t === 'stift') { this.stiftVon(n, wer); return; }
    const figur = this.stand.brett.figuren.find((f) => f.id === n.id);
    if (!figur || !(wer.host || figur.besitzer === wer.id)) return;
    const { [figur.id]: _weg, ...rest } = this.stand.gezogen;
    const ziel: Zugziel | null = istOrt(n.ort) ? { ort: n.ort, ...(Number.isSafeInteger(n.stelle) ? { stelle: n.stelle as number } : {}) } : istKoordinate(n.x) && istKoordinate(n.y) ? { x: n.x, y: n.y } : null;
    this.setze({ gezogen: ziel ? { ...rest, [figur.id]: { ...ziel, von: wer.id, zeit: Date.now() } } : rest });
  }
  /** Wer abgesetzt ist, wird nicht mehr gezogen */
  private nurUnbewegte(vorher: Brett, nachher: Brett): Record<string, Gezogen> {
    if (!Object.keys(this.stand.gezogen).length) return this.stand.gezogen;
    const alt = new Map(vorher.figuren.map((f) => [f.id, f]));
    const gleich = new Set(nachher.figuren.filter((f) => { const a = alt.get(f.id); return a && a.folge === f.folge && a.x === f.x && a.y === f.y; }).map((f) => f.id));
    return Object.fromEntries(Object.entries(this.stand.gezogen).filter(([id]) => gleich.has(id)));
  }
}

/** Die Runde dieses Tabs; läuft weiter, wenn man in FOCUS den Reiter wechselt */
export const runde = new Runde();
export const ablageLesen = runde.ablageLesen;
/** für alles außer dem Brett selbst: `gezogen`, `stifte`, `geschoben` und `laden` können darin veraltet sein */
export const useRunde = (): RundeStand => useSyncExternalStore(runde.abonniere, runde.liesRuhig, runde.liesRuhig);
/** was sich laufend bewegt, und das Brett dazu */
export const useBewegt = (): RundeStand => useSyncExternalStore(runde.abonniere, runde.lies, runde.lies);
