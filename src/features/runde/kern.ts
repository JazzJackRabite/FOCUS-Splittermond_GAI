/**
 * Gemeinsamer Kern einer Runde (ein Objekt je Browser-Tab, unabhängig von der Ansicht und vom Helden): eröffnen, mit Code
 * beitreten, wiederfinden, wer am Tisch sitzt, und die eigenen, noch unbestätigten Aktionen. Was gespielt wird und wie der
 * Inhalt übertragen wird, legen Spielbrett (spielbrett/runde.ts) und Kartograph (kartograph/runde.ts) fest.
 *
 * Der Host führt den Inhalt: Alle anderen schicken ihm Aktionen, er prüft die Rechte und verteilt das Ergebnis. Eigene
 * Aktionen zeigt der Browser sofort und gleicht sie mit dem nächsten Stand des Hosts ab.
 *
 * Die Rechte halten auch gegen ein umgebautes Programm: Wer spricht, belegt die Unterschrift (Schluesselpaar in vermittlung.ts), und
 * was er darf, entscheidet der Browser des Hosts. Wer den Code kennt, kann mitlesen, eigene Figuren aufstellen und stören, aber
 * nicht für andere handeln. Gegen Störer hilft eine neue Runde mit neuem Code.
 */
import { VERMITTLER, schluesselpaarLesen, codeAnzeige, eimer, neuesSchluesselpaar, neuerCode, raumAus, verbinden, verschluesselungMoeglich, type Schluesselpaar, type Bereich, type Gehoert, type Kanal, type Leitung, type LeitungOptionen, type Raum } from './vermittlung';

export const NAME_HOECHSTENS = 24;
/** so viele Leute an einem Tisch, den Host mitgezählt */
export const LEUTE_HOECHSTENS = 40;
/** Steuerzeichen, unsichtbare und solche, die die Schreibrichtung umkehren und damit fremde Beschriftungen verdrehen; Zeilenumbrüche bleiben */
export const ohneSteuerzeichen = (x: string): string => x.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '');
/**
 * Name, wie er angezeigt wird: einzeilig, höchstens drei Zeichen übereinander, nicht mitten in einem Zeichen abgeschnitten.
 * Leer, wenn nichts zu sehen wäre.
 */
export function kurz(x: string, laenge = NAME_HOECHSTENS): string {
  const s = ohneSteuerzeichen(x.slice(0, laenge * 20)).replace(/\s+/g, ' ').replace(/(\p{M}{3})\p{M}+/gu, '$1').trim().slice(0, laenge).replace(/[\ud800-\udbff]$/, '').trim();
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(s) ? s : '';
}
/** `in {}`: Namen, die jedes Objekt schon kennt („constructor“), wären als Schlüssel eine Falle */
export const istId = (x: unknown): x is string => typeof x === 'string' && /^[a-z0-9]{6,32}$/.test(x) && !(x in {});

export interface Spieler { id: string; name: string; host: boolean }
export interface Mitspieler extends Spieler { da: boolean }
export type Rolle = 'host' | 'gast';
export interface KernStand {
  /** `getrennt`: Verbindung oder Host weg, es wird von selbst weiter versucht */
  phase: 'aus' | 'verbindet' | 'laeuft' | 'getrennt';
  rolle: Rolle | null;
  code: string;
  ich: Spieler | null;
  spieler: Mitspieler[];
  hinweis: string | null;
}

/** Zeiten in Millisekunden; ein Tab im Hintergrund meldet sich im ungünstigsten Fall nur einmal je Minute */
export const ZEITEN = { suche: 20_000, antwort: 5_000, vorsprung: 8_000, nachschlag: 900, takt: 1_000, standAlle: 10_000, halloAlle: 15_000, stille: 100_000, nochmal: 3_000, aufgeben: 15_000, pause: [1_000, 2_000, 4_000, 8_000, 15_000] };
const FREMDER_HOST = 'Jemand in dieser Runde gibt sich als Host aus. Bei dir ändert das nichts. Beende die Runde und eröffne eine neue, dann gilt ein neuer Code.';
const ZWEI_HOSTS = 'In dieser Runde melden sich zwei Hosts, einer davon ist nicht echt. Bitte den Host, eine neue Runde zu eröffnen, dann gilt ein neuer Code.';
/** eine Meldung an die Ansicht höchstens so oft (Millisekunden) */
const SAMMELN_MS = 33;
const KEIN_DIENST = 'Der Vermittlungsdienst ist gerade nicht erreichbar. Prüfe deine Internetverbindung und versuche es noch einmal. Manche Firmen- und Schulnetze lassen die Verbindung nicht zu.';
const EIN_DIENST_FEHLT = ' Einer der Vermittlungsdienste ist von hier aus nicht erreichbar. Läuft die Runde dort, hilft ein anderes Netz, zum Beispiel der Hotspot deines Handys.';
export const warte = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });

// ---------------------------------------------------------------- Speicher (nur dieser Browser)
/**
 * was zum Fortsetzen nötig ist; `schluesselpaar`: das eigene Schlüsselpaar, `gastgeber`: Kennung des Hosts, zu dem man gehört;
 * `brett`, `karte` und `bis` (je Person die letzte bearbeitete Aktion) nur beim Host
 */
export interface Merkzettel { code: string; id: string; name: string; schluesselpaar?: string; gastgeber?: string; bis?: Record<string, number>; brett?: unknown; karte?: unknown }
/** `schluesselpaar`: das eigene als Gast, für alle Runden dasselbe; `verbindung`: Nummer der letzten */
export interface Ablage { name?: string; schluesselpaar?: string; verbindung?: number; host?: Merkzettel; gast?: Merkzettel }
const istZettel = (x: unknown): x is Merkzettel => !!x && typeof (x as Merkzettel).code === 'string' && typeof (x as Merkzettel).id === 'string' && typeof (x as Merkzettel).name === 'string';

/** Eine Kennung gehört höchstens einem Tab (auch nach „Tab duplizieren“). Ohne Web Locks gilt sie als frei. */
async function belegen(schloss: string): Promise<(() => void) | null> {
  if (typeof navigator === 'undefined' || !navigator.locks) return () => {};
  for (let versuch = 0; versuch < 3; versuch++) {
    const frei = await new Promise<(() => void) | null>((r) => {
      navigator.locks.request(schloss, { ifAvailable: true }, (s) => (s ? new Promise<void>((los) => r(() => los())) : void r(null))).catch(() => r(() => {}));
    });
    if (frei) return frei;
    // beim Neuladen gibt die alte Seite ihr Schloss erst einen Augenblick später frei
    await warte(250);
  }
  return null;
}

export type Lose = Record<string, unknown>;

export interface Spielart<Z, A> {
  bereich: Bereich;
  /** Schlüssel in localStorage; mit `_tab` in sessionStorage */
  ablage: string;
  leer: Z;
  aktionLesen: (x: unknown) => A | null;
  /** gibt denselben Inhalt zurück, wenn die Aktion unerlaubt oder unmöglich ist */
  anwenden: (z: Z, a: A, wer: Spieler) => Z;
  /** Gehört dieser Person noch etwas? Dann bleibt sie in der Liste, auch wenn sie weg ist. */
  gehoertEtwas: (z: Z, spieler: string) => boolean;
  texte: { unsicher: string; nichtGefunden: (code: string) => string; verloren: string };
}

export abstract class Kern<Z, A, S extends KernStand> {
  protected stand: S;
  private hoerer = new Set<() => void>();
  private raum: Raum | null = null;
  protected leitung: Leitung | null = null;
  private freigeben: (() => void) | null = null;
  private takt: ReturnType<typeof setInterval> | undefined;
  /** zählt mit jedem Start und Ende hoch: Rückmeldungen früherer Verbindungen gelten nicht mehr */
  protected lauf = 0;
  private suchlauf = 0;
  /** Hat bei der letzten Suche überhaupt ein Dienst geantwortet? */
  private dienstDa = false;
  /** … und hat einer nicht geantwortet? Dann kann die Runde dort laufen. */
  private dienstFehlt = false;
  /** beim erneuten Verbinden zuerst derselbe Dienst: dort warten die anderen */
  private letzteAdresse: string | undefined;
  // Host
  private gesehen = new Map<string, number>();
  /** je Person die letzte bearbeitete Aktion */
  protected bis: Record<string, number> = {};
  protected zuletztGesendet = 0;
  private standGeplant = false;
  private nachschlag: ReturnType<typeof setTimeout> | undefined;
  // Gast
  protected vomHost: Z;
  private offen: { nr: number; aktion: A; seit: number; gesendet: number; beigabe: Lose }[] = [];
  private nr = 0;
  protected hostId: string | null = null;
  private hostGehoert = 0;
  // Verbindung
  private schluesselpaar: Schluesselpaar | null = null;
  private gehoert: Gehoert = new Map();
  private gewarnt = false;
  /** so oft darf jemand Neues dazukommen */
  private neueGaeste = eimer(2, LEUTE_HOECHSTENS);

  protected constructor(protected art: Spielart<Z, A>, private aus: S, private adressen: string[] = VERMITTLER) { this.stand = aus; this.vomHost = art.leer; }

  // -------------------------------------------------------------- Was die Spielart festlegt
  protected abstract inhalt(): Z;
  /** Inhalt in den Stand der Ansicht übernehmen */
  protected abstract zeige(z: Z): void;
  /** Host: Inhalt hat sich geändert (merken, verteilen) */
  protected abstract hostNeu(z: Z, aktion: A, wer: Spieler): void;
  /** Host: Lebenszeichen an alle, Nachricht mit `t: 'stand'`; sagt immer, wer am Tisch sitzt */
  protected abstract sendeStand(): void;
  /** Gast: der Stand des Hosts ist da (Absender geprüft) */
  protected abstract gastStand(n: Lose): void;
  /** Inhalt, mit dem die Runde beginnt; null: nicht mehr vorhanden. `ich`: die eigene Kennung, bei Merkzetteln vor Stand 144 eine andere als dort */
  protected abstract anfang(rolle: Rolle, zettel: Merkzettel, ich: string): Promise<Z | null> | Z | null;
  /** was der Merkzettel des Hosts außer Code und Name enthält */
  protected abstract zettelInhalt(): Partial<Merkzettel>;
  /** übrige Nachrichten; Absender ist geprüft und nie man selbst */
  protected hostMehr(_n: Lose, _von: Mitspieler): void { /* keine */ }
  protected gastMehr(_n: Lose): void { /* keine */ }
  protected anAlle(_n: Lose): void { /* keine */ }
  protected bytes(_b: Uint8Array): void { /* keine */ }
  protected beiJedemTakt(_jetzt: number): void { /* nichts */ }
  protected beiVerbunden(): void { /* nichts */ }
  protected beiEnde(): void { /* nichts */ }
  /** Zusatzangaben zu einer Aktion, die der Host mit `passt` prüft (z. B. für welche Karte sie gilt) */
  protected beigabe(): Lose { return {}; }
  protected passt(_n: Lose): boolean { return true; }

  abonniere = (h: () => void): (() => void) => { this.hoerer.add(h); return () => { this.hoerer.delete(h); }; };
  lies = (): S => this.stand;
  /** Was aus dem Netz kommt, meldet sich gesammelt bei der Ansicht: Von acht Leuten in Bewegung kommen siebzig Nachrichten je Sekunde. */
  private ausNetz = false;
  private meldung: ReturnType<typeof setTimeout> | undefined;
  protected setze(teil: Partial<S> | Partial<KernStand>): void {
    this.stand = { ...this.stand, ...teil };
    if (this.ausNetz) { this.meldung ??= setTimeout(this.melde, SAMMELN_MS); return; }
    this.melde();
  }
  private melde = (): void => { clearTimeout(this.meldung); this.meldung = undefined; this.hoerer.forEach((h) => h()); };
  private empfange(f: () => void): void { const vorher = this.ausNetz; this.ausNetz = true; try { f(); } finally { this.ausNetz = vorher; } }

  // -------------------------------------------------------------- Speicher
  ablageLesen = (): Ablage => {
    try {
      const x = JSON.parse(localStorage.getItem(this.art.ablage) ?? '{}') as Ablage;
      return { name: typeof x.name === 'string' ? kurz(x.name) : undefined, schluesselpaar: typeof x.schluesselpaar === 'string' ? x.schluesselpaar : undefined, verbindung: Number.isSafeInteger(x.verbindung) ? x.verbindung : undefined, host: istZettel(x.host) ? x.host : undefined, gast: istZettel(x.gast) ? x.gast : undefined };
    } catch { return {}; }
  };
  protected ablageSchreiben(teil: Ablage): void { try { localStorage.setItem(this.art.ablage, JSON.stringify({ ...this.ablageLesen(), ...teil })); } catch { /* voll oder gesperrt: dann ohne Fortsetzen */ } }
  private tabLesen(): { rolle: Rolle; zettel: Merkzettel } | null {
    try { const x = JSON.parse(sessionStorage.getItem(`${this.art.ablage}_tab`) ?? 'null'); return x && (x.rolle === 'host' || x.rolle === 'gast') && istZettel(x.zettel) ? x : null; } catch { return null; }
  }
  private tabSchreiben(x: { rolle: Rolle; zettel: Merkzettel } | null): void {
    try { if (x) sessionStorage.setItem(`${this.art.ablage}_tab`, JSON.stringify(x)); else sessionStorage.removeItem(`${this.art.ablage}_tab`); } catch { /* egal */ }
  }
  /** Host: Inhalt zum Fortsetzen merken */
  protected hostMerken(): void {
    const h = this.ablageLesen().host;
    if (h && h.id === this.stand.ich?.id) this.ablageSchreiben({ host: { ...h, ...this.zettelInhalt(), bis: this.bis } });
  }

  // -------------------------------------------------------------- Beginnen und Beenden
  async hoste(name: string, mit: Partial<Merkzettel> = {}): Promise<void> {
    await this.starte('host', { code: neuerCode(), id: '', name: kurz(name) || 'Spielleitung', ...mit }, false);
  }

  async trittBei(code: string, name: string): Promise<void> {
    await this.starte('gast', { code: codeAnzeige(code), id: '', name: kurz(name) || 'Gast', schluesselpaar: this.ablageLesen().schluesselpaar }, false);
  }

  /** Runde vom letzten Mal fortsetzen (Knopf auf der Startseite) */
  async setzeFort(rolle: Rolle): Promise<void> {
    const { schluesselpaar, [rolle]: z } = this.ablageLesen();
    if (z) await this.starte(rolle, rolle === 'gast' ? { schluesselpaar, ...z } : z, false);
  }

  /** Nach dem Neuladen der Seite von selbst zurück in die Runde dieses Tabs */
  async nimmWiederAuf(): Promise<void> {
    const t = this.tabLesen();
    if (!t || this.stand.phase !== 'aus') return;
    const host = t.rolle === 'host' ? this.ablageLesen().host : undefined;
    await this.starte(t.rolle, host?.id === t.zettel.id ? host : t.zettel, true);
  }

  private async starte(rolle: Rolle, zettel: Merkzettel, still: boolean): Promise<void> {
    if (this.stand.phase !== 'aus') return;
    if (!verschluesselungMoeglich()) { this.setze({ hinweis: this.art.texte.unsicher }); return; }
    const lauf = ++this.lauf;
    const { code } = zettel;
    this.setze({ ...this.aus, phase: 'verbindet', rolle, code });
    const schloss = (k: string) => `fokus-${this.art.bereich}-${k}`;
    let schluesselpaar = await schluesselpaarLesen(zettel.schluesselpaar) ?? await neuesSchluesselpaar();
    let frei = await belegen(schloss(schluesselpaar.id));
    if (!frei) {
      if (lauf !== this.lauf) return;
      if (still || rolle === 'host') { this.raeumeAuf(still ? null : 'Diese Runde läuft schon in einem anderen Tab.', still); return; }
      // zweiter Tab im selben Browser: eigene Person
      schluesselpaar = await neuesSchluesselpaar();
      frei = await belegen(schloss(schluesselpaar.id));
    }
    const { id } = schluesselpaar;
    const raum = await raumAus(code, this.art.bereich);
    const beginn = await this.anfang(rolle, zettel, id);
    if (lauf !== this.lauf) { frei?.(); return; }
    this.freigeben = frei;
    if (beginn === null) { this.ablageSchreiben({ [rolle]: undefined }); this.raeumeAuf('Der Inhalt dieser Runde ist in diesem Browser nicht mehr vorhanden.', true); return; }
    this.raum = raum;
    const ich: Spieler = { id, name: zettel.name, host: rolle === 'host' };
    this.schluesselpaar = schluesselpaar;
    this.gesehen.clear(); this.gehoert.clear(); this.gewarnt = false; this.offen = []; this.vomHost = this.art.leer;
    // eine Aktion von vorhin gilt auch nach dem Neuladen kein zweites Mal
    this.bis = Object.fromEntries(Object.entries(zettel.bis ?? {}).filter(([k, n]) => istId(k) && Number.isSafeInteger(n)));
    // beim Fortsetzen derselbe Host wie zuvor; wer den Code neu eingibt, sucht neu
    this.hostId = rolle === 'gast' && istId(zettel.gastgeber) ? zettel.gastgeber : null;
    // auch nach dem Neuladen größer als alles, was der Host von uns kennt
    this.nr = Date.now();
    this.letzteAdresse = undefined;
    this.setze({ ich, spieler: rolle === 'host' ? [{ ...ich, da: true }] : [] });
    this.zeige(beginn);
    this.takt = setInterval(() => this.beiTakt(), ZEITEN.takt);
    document.addEventListener('visibilitychange', this.beiSichtbar);

    const klappt = rolle === 'host' ? await this.hostVerbinden() : await this.hostSuchen();
    if (lauf !== this.lauf) return;
    if (!klappt && !still) {
      this.raeumeAuf(rolle === 'gast' && this.dienstDa ? this.art.texte.nichtGefunden(code) + (this.dienstFehlt ? EIN_DIENST_FEHLT : '') : KEIN_DIENST, false);
      return;
    }
    const merken: Merkzettel = { code, id, name: ich.name, schluesselpaar: schluesselpaar.text, ...(this.hostId ? { gastgeber: this.hostId } : {}) };
    this.tabSchreiben({ rolle, zettel: merken });
    if (rolle === 'host') this.ablageSchreiben({ name: ich.name, host: { ...merken, ...this.zettelInhalt(), bis: this.bis } }); else {
      // ein zweiter Tab ist nur zu Besuch: Er überschreibt nicht, wer man in diesem Browser ist
      const eigener = this.ablageLesen().schluesselpaar ?? schluesselpaar.text;
      if (eigener === schluesselpaar.text) this.ablageSchreiben({ name: ich.name, schluesselpaar: eigener, gast: merken });
    }
    if (klappt) this.setze({ phase: 'laeuft' }); else void this.verbindeErneut();
    if (klappt) this.beiVerbunden();
  }

  /** Runde verlassen; als Host für alle beenden. Ein Gast behält seinen Merkzettel: Kommt er wieder, gehört ihm noch, was ihm gehörte. */
  verlasse(): void {
    const { rolle, ich } = this.stand;
    if (rolle === 'host' && ich) {
      this.leitung?.sende('alle', { t: 'ende', von: ich.id });
      this.ablageSchreiben({ host: undefined });
    } else this.abmelden();
    this.raeumeAuf(null, true);
  }

  /** Nur die Verbindung lösen (Experiment ausgeschaltet); die Runde lässt sich fortsetzen */
  trenne(): void {
    if (this.stand.phase === 'aus' && !this.stand.hinweis) return;
    this.abmelden();
    this.raeumeAuf(null, true);
  }

  /** Den anderen sagen, dass man weg ist: Bei einem geordneten Ende verschickt der Dienst den hinterlegten Abschied nicht */
  private abmelden(): void {
    const { rolle, ich } = this.stand;
    if (!rolle || !ich) return;
    if (rolle === 'host') this.leitung?.sende('alle', { t: 'hostweg', von: ich.id });
    else this.leitung?.sende('host', { t: 'tschuess', von: ich.id });
  }

  hinweisWeg(): void { if (this.stand.hinweis) this.setze({ hinweis: null }); }

  private raeumeAuf(hinweis: string | null, tabVergessen: boolean): void {
    this.lauf++; this.suchlauf++;
    clearInterval(this.takt); clearTimeout(this.nachschlag);
    document.removeEventListener('visibilitychange', this.beiSichtbar);
    this.leitung?.schliesse();
    this.leitung = null; this.raum = null;
    this.freigeben?.(); this.freigeben = null;
    if (tabVergessen) this.tabSchreiben(null);
    this.beiEnde();
    this.setze({ ...this.aus, hinweis });
  }

  // -------------------------------------------------------------- Verbinden
  private optionen(rolle: Rolle, nachricht: LeitungOptionen['nachricht'], getrennt: () => void): LeitungOptionen {
    const von = this.stand.ich!.id;
    return {
      raum: this.raum!, schluesselpaar: this.schluesselpaar!, verbindung: this.naechsteVerbindung(), gehoert: this.gehoert,
      nachricht, getrennt,
      // Bilddaten kommen immer vom Host
      bytes: (b, wer) => { if (wer === this.hostId) this.empfange(() => this.bytes(b)); },
      empfange: rolle === 'host' ? ['host', 'alle'] : ['alle'],
      abschied: rolle === 'host' ? { kanal: 'alle', inhalt: { t: 'hostweg', von } } : { kanal: 'host', inhalt: { t: 'tschuess', von } },
    };
  }

  /** auch dann höher als die letzte, wenn jemand die Uhr zurückgestellt hat */
  private naechsteVerbindung(): number {
    const verbindung = Math.max(Date.now(), (this.ablageLesen().verbindung ?? 0) + 1);
    this.ablageSchreiben({ verbindung });
    return verbindung;
  }

  /**
   * Host: der bevorzugte Dienst; der nächste kommt erst dazu, wenn dieser absagt oder zu lange braucht. Beim erneuten
   * Verbinden steht der bisherige vorn, weil die anderen dort warten.
   */
  private async hostVerbinden(zuerst?: string): Promise<boolean> {
    const lauf = this.lauf;
    const reihe = zuerst ? [zuerst, ...this.adressen.filter((a) => a !== zuerst)] : this.adressen;
    let gewonnen = false;
    const verbinde = async (adresse: string): Promise<Leitung> => {
      if (gewonnen || lauf !== this.lauf) throw new Error('nicht gebraucht');
      let meine: Leitung | null = null;
      const l = await verbinden(adresse, this.optionen('host', (k, x) => { if (meine && meine === this.leitung) this.empfange(() => this.hostEmpfaengt(k, x)); }, () => { if (meine && meine === this.leitung) this.abgerissen(); }));
      meine = l;
      if (gewonnen || lauf !== this.lauf) { l.schliesse(); throw new Error('nicht gebraucht'); }
      gewonnen = true;
      return l;
    };
    const versuche: Promise<Leitung>[] = [];
    for (const [i, a] of reihe.entries()) {
      const abwarten = i === 0 ? Promise.resolve() : Promise.race([versuche[i - 1].then(() => {}, () => {}), warte(ZEITEN.vorsprung * i)]);
      versuche.push(abwarten.then(() => verbinde(a)));
    }
    const l = await Promise.any(versuche).catch(() => null);
    if (!l) return false;
    if (lauf !== this.lauf) { l.schliesse(); return false; }
    this.leitung = l;
    this.letzteAdresse = l.adresse;
    this.sendeStand();
    return true;
  }

  /** Gast: bei allen Diensten anklopfen; wo der Host antwortet, bleibt die Verbindung */
  private hostSuchen(): Promise<boolean> {
    const lauf = this.lauf, suche = ++this.suchlauf;
    const alte = this.leitung;
    this.leitung = null;
    this.dienstDa = false; this.dienstFehlt = false;
    alte?.schliesse();
    const leitungen: Leitung[] = [];
    return new Promise<boolean>((fertig) => {
      let entschieden = false, erledigt = 0;
      let antwort: ReturnType<typeof setTimeout> | undefined;
      const gilt = () => lauf === this.lauf && suche === this.suchlauf;
      const ende = (treffer: Leitung | null) => {
        if (entschieden) return;
        entschieden = true;
        clearTimeout(frist); clearTimeout(antwort);
        for (const l of leitungen) if (l !== treffer) l.schliesse();
        fertig(!!treffer);
      };
      const frist = setTimeout(() => ende(null), ZEITEN.suche);
      // alle Dienste gefragt (oder unerreichbar): ein Host, der da ist, antwortet in wenigen Augenblicken
      const einerMehr = () => {
        if (++erledigt < this.adressen.length || entschieden) return;
        if (!leitungen.length) { ende(null); return; }
        antwort = setTimeout(() => ende(null), ZEITEN.antwort);
        setTimeout(() => { if (!entschieden) for (const l of leitungen) l.sende('host', this.hallo()); }, ZEITEN.antwort / 3);
      };
      for (const a of this.adressen) {
        let meine: Leitung | null = null;
        verbinden(a, this.optionen('gast', (_k, x) => {
          if (!gilt() || !meine) return;
          if (!this.leitung && !entschieden && x.t === 'stand' && (!this.hostId || x.von === this.hostId)) { this.leitung = meine; this.gastEmpfaengt(x); ende(meine); } else if (meine === this.leitung) this.empfange(() => this.gastEmpfaengt(x));
        }, () => { if (gilt() && meine && meine === this.leitung) this.abgerissen(); })).then((l) => {
          if (entschieden || !gilt()) { l.schliesse(); return; }
          meine = l;
          this.dienstDa = true;
          leitungen.push(l);
          l.sende('host', this.hallo());
          einerMehr();
        }, () => { if (gilt()) this.dienstFehlt = true; einerMehr(); });
      }
    });
  }

  private abgerissen(): void {
    this.leitung = null;
    if (this.stand.phase === 'laeuft') void this.verbindeErneut();
  }

  private async verbindeErneut(): Promise<void> {
    const lauf = this.lauf;
    this.setze({ phase: 'getrennt' });
    this.beiGetrennt();
    for (let i = 0; lauf === this.lauf; i++) {
      const klappt = this.stand.rolle === 'host' ? await this.hostVerbinden(i === 0 ? this.letzteAdresse : undefined) : await this.hostSuchen();
      if (lauf !== this.lauf) return;
      if (klappt) { this.setze({ phase: 'laeuft' }); this.beiVerbunden(); return; }
      await warte(ZEITEN.pause[Math.min(i, ZEITEN.pause.length - 1)]);
    }
  }
  protected beiGetrennt(): void { /* nichts */ }

  // -------------------------------------------------------------- Takt
  private beiTakt(): void {
    const jetzt = Date.now();
    this.beiJedemTakt(jetzt);
    if (this.stand.phase !== 'laeuft') return;
    if (this.stand.rolle === 'host') {
      const spieler = this.stand.spieler.map((s) => (s.da && !s.host && jetzt - (this.gesehen.get(s.id) ?? 0) > ZEITEN.stille ? { ...s, da: false } : s));
      if (spieler.some((s, i) => s !== this.stand.spieler[i])) { this.setze({ spieler: this.ohneFremde(spieler) }); this.planeStand(); } else if (jetzt - this.zuletztGesendet >= ZEITEN.standAlle) this.sendeStand();
      return;
    }
    if (jetzt - this.hostGehoert > ZEITEN.stille) { void this.verbindeErneut(); return; }
    if (jetzt - this.zuletztGesendet >= ZEITEN.halloAlle) this.sendeAnHost(this.hallo());
    // unbestätigte Aktionen noch einmal schicken, irgendwann aufgeben
    const verloren = this.offen.filter((o) => jetzt - o.seit > ZEITEN.aufgeben);
    if (verloren.length) { this.offen = this.offen.filter((o) => !verloren.includes(o)); this.zeige(this.vorschau()); this.setze({ hinweis: this.art.texte.verloren }); }
    for (const o of this.offen) if (jetzt - o.gesendet > ZEITEN.nochmal) { o.gesendet = jetzt; this.sendeAnHost({ ...o.beigabe, t: 'aktion', von: this.stand.ich!.id, nr: o.nr, aktion: o.aktion }); }
  }

  /** Handy wieder entsperrt oder Tab wieder vorn: gleich nachfragen statt auf den nächsten Takt zu warten */
  private beiSichtbar = (): void => {
    if (document.visibilityState !== 'visible' || this.stand.phase !== 'laeuft') return;
    if (this.stand.rolle === 'host') this.sendeStand(); else this.sendeAnHost(this.hallo());
  };

  // -------------------------------------------------------------- Host
  protected hostKennung = (): string | undefined => this.stand.spieler.find((s) => s.host)?.id;
  private hostEmpfaengt(kanal: Kanal, n: Lose): void {
    const ich = this.stand.ich;
    if (!ich || !istId(n.von) || n.von === ich.id) return;
    const von = n.von;
    if (kanal === 'alle') {
      if (n.t === 'stand' || n.t === 'ende' || n.t === 'hostweg') this.warne(FREMDER_HOST); else this.anAlle(n);
      return;
    }
    const kennt = this.stand.spieler.find((s) => s.id === von);
    if (kennt) this.gesehen.set(von, Date.now());
    if (n.t === 'hallo') {
      const name = (typeof n.name === 'string' && kurz(n.name)) || 'Gast';
      if (!kennt && (this.stand.spieler.length >= LEUTE_HOECHSTENS || !this.neueGaeste(''))) return;
      if (!kennt) this.gesehen.set(von, Date.now());
      if (!kennt || !kennt.da || kennt.name !== name) this.setze({ spieler: [...this.stand.spieler.filter((s) => s.id !== von), { id: von, name, host: false, da: true }] });
      this.planeStand();
    } else if (n.t === 'tschuess') {
      if (kennt) { this.setze({ spieler: this.ohneFremde(this.stand.spieler.map((s) => (s.id === von ? { ...s, da: false } : s))) }); this.planeStand(); }
    } else if (n.t === 'aktion' && kennt && Number.isSafeInteger(n.nr)) {
      const aktion = this.art.aktionLesen(n.aktion), nr = n.nr as number;
      if (nr > (this.bis[von] ?? 0)) { this.merkeBis(von, nr); if (aktion && this.passt(n)) this.hostAnwenden(aktion, kennt); }
      this.planeStand();
    } else if (kennt) this.hostMehr(n, kennt);
  }
  private merkeBis(von: string, nr: number): void {
    const { [von]: _alt, ...rest } = this.bis, viele = Object.entries(rest);
    this.bis = { ...(viele.length < LEUTE_HOECHSTENS * 3 ? rest : Object.fromEntries(viele.slice(1))), [von]: nr };
  }
  private warne(hinweis: string): void { if (!this.gewarnt) { this.gewarnt = true; this.setze({ hinweis }); } }
  /** Wer weg ist, bleibt nur in der Liste, solange ihm etwas gehört */
  protected ohneFremde = (liste: Mitspieler[]): Mitspieler[] => liste.filter((s) => {
    const bleibt = s.da || this.art.gehoertEtwas(this.inhalt(), s.id);
    if (!bleibt) this.gesehen.delete(s.id);
    return bleibt;
  });

  private hostAnwenden(aktion: A, wer: Spieler): boolean {
    const alt = this.inhalt();
    const neu = this.art.anwenden(alt, aktion, wer);
    if (neu === alt) return false;
    this.zeige(neu);
    this.hostNeu(neu, aktion, wer);
    this.hostMerken();
    return true;
  }
  protected planeStand(): void {
    if (this.standGeplant) return;
    this.standGeplant = true;
    // gleich, aber nicht dichter als alle 100 ms: Der Ersatzdienst verwirft sonst Nachrichten
    setTimeout(() => { this.standGeplant = false; this.sendeStand(); }, Math.max(25, this.zuletztGesendet + 100 - Date.now()));
    // die Dienste sichern die Zustellung nicht zu: jede Änderung geht kurz darauf noch einmal hinaus
    clearTimeout(this.nachschlag);
    this.nachschlag = setTimeout(() => this.beiNachschlag(), ZEITEN.nachschlag);
  }
  protected beiNachschlag(): void { this.sendeStand(); }

  // -------------------------------------------------------------- Gast
  private hallo = () => ({ t: 'hallo', von: this.stand.ich!.id, name: this.stand.ich!.name });
  protected sendeAnHost(x: unknown): void { this.zuletztGesendet = Date.now(); this.leitung?.sende('host', x); }
  /** Inhalt des Hosts mit den eigenen, noch unbestätigten Aktionen */
  protected vorschau = (): Z => this.offen.reduce((z, o) => this.art.anwenden(z, o.aktion, this.stand.ich!), this.vomHost);
  /** unbestätigte Aktionen fallen lassen: Der Inhalt, für den sie gedacht waren, ist weg */
  protected offeneVerwerfen(): void { this.offen = []; }
  /** Was der Host bis zu dieser Nummer bearbeitet hat, steckt in seinem Stand */
  protected bestaetigt(n: Lose): void {
    const nr = Number((n.bis as Lose | undefined)?.[this.stand.ich!.id] ?? 0);
    this.offen = this.offen.filter((o) => o.nr > nr);
  }

  private gastEmpfaengt(n: Lose): void {
    const ich = this.stand.ich;
    if (!ich || !istId(n.von) || n.von === ich.id) return;
    if (n.t === 'stand') {
      if (this.hostId && this.hostId !== n.von) { this.warne(ZWEI_HOSTS); return; }
      if (!Array.isArray(n.spieler)) return;
      const spieler = (n.spieler as Lose[]).slice(0, LEUTE_HOECHSTENS).flatMap((s): Mitspieler[] => (istId(s?.id) && typeof s.name === 'string' ? [{ id: s.id, name: kurz(s.name) || 'Gast', host: s.id === n.von, da: s.da === true }] : []));
      this.hostId = n.von;
      this.hostGehoert = Date.now();
      this.setze({ spieler });
      // der Host kennt uns nicht (mehr): zuerst neu vorstellen
      if (!spieler.some((s) => s.id === ich.id && s.da)) this.sendeAnHost(this.hallo());
      this.gastStand(n);
      return;
    }
    if (n.von !== this.hostId) { this.anAlle(n); return; }
    if (n.t === 'ende') { this.ablageSchreiben({ gast: undefined }); this.raeumeAuf('Der Host hat die Runde beendet.', true); return; }
    if (n.t === 'hostweg' && this.stand.phase === 'laeuft') {
      this.setze({ spieler: this.stand.spieler.map((s) => (s.host ? { ...s, da: false } : s)) });
      void this.verbindeErneut();
      return;
    }
    this.anAlle(n);
    this.gastMehr(n);
  }

  // -------------------------------------------------------------- Aktionen
  /** Darf ich gerade etwas ändern? Der Host immer, alle anderen nur, solange der Host da ist. */
  bereit = (): boolean => !!this.stand.ich && (this.stand.rolle === 'host' || this.stand.phase === 'laeuft');

  fuehreAus(aktion: A): boolean {
    const { ich, rolle } = this.stand;
    if (!ich || !this.bereit()) return false;
    if (rolle === 'host') { if (!this.hostAnwenden(aktion, ich)) return false; this.planeStand(); return true; }
    const alt = this.inhalt();
    const neu = this.art.anwenden(alt, aktion, ich);
    if (neu === alt) return false;
    const o = { nr: ++this.nr, aktion, seit: Date.now(), gesendet: Date.now(), beigabe: this.beigabe() };
    this.offen.push(o);
    this.zeige(neu);
    this.sendeAnHost({ ...o.beigabe, t: 'aktion', von: ich.id, nr: o.nr, aktion });
    return true;
  }
}
