/**
 * Spielbrett: die laufende Runde (ein Objekt je Browser-Tab, unabhängig von der Ansicht und vom Helden).
 *
 * Der Host führt das Brett: Alle anderen schicken ihm Aktionen, er prüft die Rechte (brett.ts, `darf`) und schickt den
 * neuen Stand an alle. Eigene Züge zeigt der Browser sofort und gleicht sie mit dem nächsten Stand des Hosts ab.
 * Jeder Stand enthält das ganze Brett; eine verlorene Nachricht holt deshalb die nächste nach.
 *
 * Die Rechte schützen vor Versehen, nicht vor einem umgebauten Programm: Wer den Code hat, gehört zur Runde.
 *
 * Für später (Kampf & Magie, Spielen): `runde.fuehreAus({ art: 'vor', id, ticks })` rückt eine Figur um Ticks weiter.
 */
import { useSyncExternalStore } from 'react';
import { LEERES_BRETT, aktionLesen, anwenden, brettLesen, istKoordinate, istOrt, kurz, meter, type Aktion, type Brett, type Ort, type Spieler } from './brett';
import { VERMITTLER, codeAnzeige, neueKennung, neuerCode, raumAus, verbinden, verschluesselungMoeglich, type Kanal, type Leitung, type LeitungOptionen, type Raum } from './vermittlung';

export interface Mitspieler extends Spieler { da: boolean }
/** Wohin eine Figur gerade gezogen wird: ein Punkt auf dem Spielfeld (Meter) oder ein Ort auf dem Rad */
export type Zugziel = { x: number; y: number } | { ort: Ort; /** auf dem eigenen Feld: neue Stelle in der Reihenfolge */ stelle?: number };
/** Figur, die gerade jemand anderes zieht */
export type Gezogen = Zugziel & { von: string; zeit: number };
export interface RundeStand {
  /** `getrennt`: Verbindung oder Host weg, es wird von selbst weiter versucht */
  phase: 'aus' | 'verbindet' | 'laeuft' | 'getrennt';
  rolle: 'host' | 'gast' | null;
  code: string;
  ich: Spieler | null;
  brett: Brett;
  spieler: Mitspieler[];
  gezogen: Record<string, Gezogen>;
  hinweis: string | null;
}
const AUS: RundeStand = { phase: 'aus', rolle: null, code: '', ich: null, brett: LEERES_BRETT, spieler: [], gezogen: {}, hinweis: null };

/** Zeiten in Millisekunden; ein Tab im Hintergrund meldet sich im ungünstigsten Fall nur einmal je Minute */
export const ZEITEN = { suche: 20_000, antwort: 5_000, vorsprung: 8_000, nachschlag: 900, takt: 1_000, standAlle: 10_000, halloAlle: 15_000, stille: 100_000, nochmal: 3_000, aufgeben: 15_000, pause: [1_000, 2_000, 4_000, 8_000, 15_000] };

// ---------------------------------------------------------------- Speicher (nur dieser Browser)
interface Merkzettel { code: string; id: string; name: string; brett?: Brett }
interface Ablage { name?: string; host?: Merkzettel; gast?: Merkzettel }
const ABLAGE = 'fokus_spielbrett';
const TAB = 'fokus_spielbrett_tab';
const istZettel = (x: unknown): x is Merkzettel => !!x && typeof (x as Merkzettel).code === 'string' && typeof (x as Merkzettel).id === 'string' && typeof (x as Merkzettel).name === 'string';
export function ablageLesen(): Ablage {
  try {
    const x = JSON.parse(localStorage.getItem(ABLAGE) ?? '{}') as Ablage;
    return { name: typeof x.name === 'string' ? kurz(x.name) : undefined, host: istZettel(x.host) ? x.host : undefined, gast: istZettel(x.gast) ? x.gast : undefined };
  } catch { return {}; }
}
const ablageSchreiben = (teil: Ablage): void => { try { localStorage.setItem(ABLAGE, JSON.stringify({ ...ablageLesen(), ...teil })); } catch { /* voll oder gesperrt: dann ohne Fortsetzen */ } };
const tabLesen = (): { rolle: 'host' | 'gast'; zettel: Merkzettel } | null => {
  try { const x = JSON.parse(sessionStorage.getItem(TAB) ?? 'null'); return x && (x.rolle === 'host' || x.rolle === 'gast') && istZettel(x.zettel) ? x : null; } catch { return null; }
};
const tabSchreiben = (x: { rolle: 'host' | 'gast'; zettel: Merkzettel } | null): void => { try { if (x) sessionStorage.setItem(TAB, JSON.stringify(x)); else sessionStorage.removeItem(TAB); } catch { /* egal */ } };

/** Eine Kennung gehört höchstens einem Tab (auch nach „Tab duplizieren“). Ohne Web Locks gilt sie als frei. */
async function belegen(id: string): Promise<(() => void) | null> {
  if (typeof navigator === 'undefined' || !navigator.locks) return () => {};
  for (let versuch = 0; versuch < 3; versuch++) {
    const frei = await new Promise<(() => void) | null>((r) => {
      navigator.locks.request(`fokus-spielbrett-${id}`, { ifAvailable: true }, (schloss) => (schloss ? new Promise<void>((los) => r(() => los())) : void r(null))).catch(() => r(() => {}));
    });
    if (frei) return frei;
    // beim Neuladen gibt die alte Seite ihr Schloss erst einen Augenblick später frei
    await warte(250);
  }
  return null;
}
const warte = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });

type Lose = Record<string, unknown>;

export class Runde {
  private stand: RundeStand = AUS;
  private hoerer = new Set<() => void>();
  private raum: Raum | null = null;
  private leitung: Leitung | null = null;
  private freigeben: (() => void) | null = null;
  private takt: ReturnType<typeof setInterval> | undefined;
  /** zählt mit jedem Start und Ende hoch: Rückmeldungen früherer Verbindungen gelten nicht mehr */
  private lauf = 0;
  private suchlauf = 0;
  /** beim erneuten Verbinden zuerst derselbe Dienst: dort warten die anderen */
  private letzteAdresse: string | undefined;
  // Host
  private gesehen = new Map<string, number>();
  private bis: Record<string, number> = {};
  private zuletztGesendet = 0;
  private standGeplant = false;
  private nachschlag: ReturnType<typeof setTimeout> | undefined;
  // Gast
  private vomHost: Brett = LEERES_BRETT;
  private offen: { nr: number; aktion: Aktion; seit: number; gesendet: number }[] = [];
  private nr = 0;
  private hostId: string | null = null;
  private hostGehoert = 0;

  constructor(private adressen: string[] = VERMITTLER) {}

  abonniere = (h: () => void): (() => void) => { this.hoerer.add(h); return () => { this.hoerer.delete(h); }; };
  lies = (): RundeStand => this.stand;
  private setze(teil: Partial<RundeStand>): void { this.stand = { ...this.stand, ...teil }; this.hoerer.forEach((h) => h()); }

  // -------------------------------------------------------------- Beginnen und Beenden
  async hoste(name: string): Promise<void> {
    await this.starte('host', { code: neuerCode(), id: neueKennung(), name: kurz(name) || 'Spielleitung', brett: LEERES_BRETT }, false);
  }

  async trittBei(code: string, name: string): Promise<void> {
    const c = codeAnzeige(code);
    const alt = ablageLesen().gast;
    await this.starte('gast', { code: c, id: alt?.code === c ? alt.id : neueKennung(), name: kurz(name) || 'Gast' }, false);
  }

  /** Runde vom letzten Mal fortsetzen (Knopf auf der Startseite) */
  async setzeFort(rolle: 'host' | 'gast'): Promise<void> {
    const z = ablageLesen()[rolle];
    if (z) await this.starte(rolle, z, false);
  }

  /** Nach dem Neuladen der Seite von selbst zurück in die Runde dieses Tabs */
  async nimmWiederAuf(): Promise<void> {
    const t = tabLesen();
    if (!t || this.stand.phase !== 'aus') return;
    const brett = t.rolle === 'host' ? ablageLesen().host : undefined;
    await this.starte(t.rolle, brett?.id === t.zettel.id ? brett : t.zettel, true);
  }

  private async starte(rolle: 'host' | 'gast', zettel: Merkzettel, still: boolean): Promise<void> {
    if (this.stand.phase !== 'aus') return;
    if (!verschluesselungMoeglich()) { this.setze({ hinweis: 'Das Spielbrett braucht eine sichere Verbindung (https). Unter dieser Adresse kann der Browser nicht verschlüsseln.' }); return; }
    const lauf = ++this.lauf;
    const { code } = zettel;
    let { id } = zettel;
    this.setze({ ...AUS, phase: 'verbindet', rolle, code });
    let frei = await belegen(id);
    if (!frei) {
      if (lauf !== this.lauf) return;
      if (still || rolle === 'host') { this.raeumeAuf(still ? null : 'Diese Runde läuft schon in einem anderen Tab.', still); return; }
      // zweiter Tab im selben Browser: eigene Person
      id = neueKennung();
      frei = await belegen(id);
    }
    const raum = await raumAus(code);
    if (lauf !== this.lauf) { frei?.(); return; }
    this.freigeben = frei;
    this.raum = raum;
    const ich: Spieler = { id, name: zettel.name, host: rolle === 'host' };
    this.gesehen.clear(); this.bis = {}; this.offen = []; this.hostId = null; this.vomHost = LEERES_BRETT;
    // auch nach dem Neuladen größer als alles, was der Host von uns kennt
    this.nr = Date.now();
    this.letzteAdresse = undefined;
    this.setze({ ich, brett: (rolle === 'host' ? brettLesen(zettel.brett) : null) ?? LEERES_BRETT, spieler: rolle === 'host' ? [{ ...ich, da: true }] : [] });
    this.takt = setInterval(() => this.beiTakt(), ZEITEN.takt);
    document.addEventListener('visibilitychange', this.beiSichtbar);

    const klappt = rolle === 'host' ? await this.hostVerbinden() : await this.hostSuchen();
    if (lauf !== this.lauf) return;
    if (!klappt && !still) {
      this.raeumeAuf(rolle === 'host'
        ? 'Der Vermittlungsdienst ist gerade nicht erreichbar. Prüfe deine Internetverbindung und versuche es noch einmal.'
        : `Keine offene Runde mit dem Code ${code} gefunden. Stimmt der Code, und hat der Host das Spielbrett offen?`, false);
      return;
    }
    const merken: Merkzettel = { code, id, name: ich.name };
    tabSchreiben({ rolle, zettel: merken });
    ablageSchreiben({ name: ich.name, [rolle]: rolle === 'host' ? { ...merken, brett: this.stand.brett } : merken });
    if (klappt) this.setze({ phase: 'laeuft' }); else void this.verbindeErneut();
  }

  /** Runde verlassen; als Host für alle beenden (das Brett wird gelöscht) */
  verlasse(): void {
    const { rolle, ich } = this.stand;
    if (!rolle || !ich) { this.raeumeAuf(null, true); return; }
    if (rolle === 'host') this.leitung?.sende('alle', { t: 'ende', von: ich.id });
    else this.leitung?.sende('host', { t: 'tschuess', von: ich.id });
    ablageSchreiben({ [rolle]: undefined });
    this.raeumeAuf(null, true);
  }

  /** Nur die Verbindung lösen (Experiment ausgeschaltet); die Runde lässt sich fortsetzen */
  trenne(): void { if (this.stand.phase !== 'aus' || this.stand.hinweis) this.raeumeAuf(null, true); }

  hinweisWeg(): void { if (this.stand.hinweis) this.setze({ hinweis: null }); }

  private raeumeAuf(hinweis: string | null, tabVergessen: boolean): void {
    this.lauf++; this.suchlauf++;
    clearInterval(this.takt); clearTimeout(this.nachschlag);
    document.removeEventListener('visibilitychange', this.beiSichtbar);
    this.leitung?.schliesse();
    this.leitung = null; this.raum = null;
    this.freigeben?.(); this.freigeben = null;
    if (tabVergessen) tabSchreiben(null);
    this.setze({ ...AUS, hinweis });
  }

  // -------------------------------------------------------------- Verbinden
  private optionen(rolle: 'host' | 'gast', nachricht: LeitungOptionen['nachricht'], getrennt: () => void): LeitungOptionen {
    const von = this.stand.ich!.id;
    return {
      raum: this.raum!, nachricht, getrennt,
      empfange: rolle === 'host' ? ['host', 'alle'] : ['alle'],
      abschied: rolle === 'host' ? { kanal: 'alle', inhalt: { t: 'hostweg', von } } : { kanal: 'host', inhalt: { t: 'tschuess', von } },
    };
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
      const l = await verbinden(adresse, this.optionen('host', (k, x) => { if (meine && meine === this.leitung) this.hostEmpfaengt(k, x); }, () => { if (meine && meine === this.leitung) this.abgerissen(); }));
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
          if (!this.leitung && !entschieden && (x as Lose)?.t === 'stand') { this.leitung = meine; this.gastEmpfaengt(x); ende(meine); } else if (meine === this.leitung) this.gastEmpfaengt(x);
        }, () => { if (gilt() && meine && meine === this.leitung) this.abgerissen(); })).then((l) => {
          if (entschieden || !gilt()) { l.schliesse(); return; }
          meine = l;
          leitungen.push(l);
          l.sende('host', this.hallo());
          einerMehr();
        }, einerMehr);
      }
    });
  }

  private abgerissen(): void {
    this.leitung = null;
    if (this.stand.phase === 'laeuft') void this.verbindeErneut();
  }

  private async verbindeErneut(): Promise<void> {
    const lauf = this.lauf;
    this.setze({ phase: 'getrennt', gezogen: {} });
    for (let i = 0; lauf === this.lauf; i++) {
      const klappt = this.stand.rolle === 'host' ? await this.hostVerbinden(i === 0 ? this.letzteAdresse : undefined) : await this.hostSuchen();
      if (lauf !== this.lauf) return;
      if (klappt) { this.setze({ phase: 'laeuft' }); return; }
      await warte(ZEITEN.pause[Math.min(i, ZEITEN.pause.length - 1)]);
    }
  }

  // -------------------------------------------------------------- Takt
  private beiTakt(): void {
    const jetzt = Date.now();
    const alt = Object.entries(this.stand.gezogen).filter(([, g]) => jetzt - g.zeit > 6_000);
    if (alt.length) this.setze({ gezogen: Object.fromEntries(Object.entries(this.stand.gezogen).filter(([, g]) => jetzt - g.zeit <= 6_000)) });
    if (this.stand.phase !== 'laeuft') return;
    if (this.stand.rolle === 'host') {
      const spieler = this.stand.spieler.map((s) => (s.da && !s.host && jetzt - (this.gesehen.get(s.id) ?? 0) > ZEITEN.stille ? { ...s, da: false } : s));
      if (spieler.some((s, i) => s !== this.stand.spieler[i])) { this.setze({ spieler: this.ohneFremde(spieler) }); this.planeStand(); } else if (jetzt - this.zuletztGesendet >= ZEITEN.standAlle) this.sendeStand();
      return;
    }
    if (jetzt - this.hostGehoert > ZEITEN.stille) { void this.verbindeErneut(); return; }
    if (jetzt - this.zuletztGesendet >= ZEITEN.halloAlle) this.sendeAnHost(this.hallo());
    // unbestätigte Züge noch einmal schicken, irgendwann aufgeben
    const verloren = this.offen.filter((o) => jetzt - o.seit > ZEITEN.aufgeben);
    if (verloren.length) { this.offen = this.offen.filter((o) => !verloren.includes(o)); this.setze({ brett: this.vorschau(), hinweis: 'Ein Zug ist beim Host nicht angekommen und wurde zurückgenommen.' }); }
    for (const o of this.offen) if (jetzt - o.gesendet > ZEITEN.nochmal) { o.gesendet = jetzt; this.sendeAnHost({ t: 'aktion', von: this.stand.ich!.id, nr: o.nr, aktion: o.aktion }); }
  }

  /** Handy wieder entsperrt oder Tab wieder vorn: gleich nachfragen statt auf den nächsten Takt zu warten */
  private beiSichtbar = (): void => {
    if (document.visibilityState !== 'visible' || this.stand.phase !== 'laeuft') return;
    if (this.stand.rolle === 'host') this.sendeStand(); else this.sendeAnHost(this.hallo());
  };

  // -------------------------------------------------------------- Host
  private hostEmpfaengt(kanal: Kanal, x: unknown): void {
    const n = x as Lose;
    const ich = this.stand.ich;
    if (!ich || typeof n?.von !== 'string' || !/^[a-z0-9]{6,32}$/.test(n.von) || n.von === ich.id) return;
    const von = n.von;
    if (kanal === 'alle') { if (n.t === 'zieh') this.fremdesZiehen(n); return; }
    this.gesehen.set(von, Date.now());
    const kennt = this.stand.spieler.find((s) => s.id === von);
    if (n.t === 'hallo') {
      const name = (typeof n.name === 'string' && kurz(n.name)) || 'Gast';
      if (!kennt || !kennt.da || kennt.name !== name) this.setze({ spieler: [...this.stand.spieler.filter((s) => s.id !== von), { id: von, name, host: false, da: true }] });
      this.planeStand();
    } else if (n.t === 'tschuess') {
      if (kennt) { this.setze({ spieler: this.ohneFremde(this.stand.spieler.map((s) => (s.id === von ? { ...s, da: false } : s))) }); this.planeStand(); }
    } else if (n.t === 'aktion' && kennt && typeof n.nr === 'number') {
      const aktion = aktionLesen(n.aktion);
      if (n.nr > (this.bis[von] ?? 0)) { this.bis[von] = n.nr; if (aktion) this.brettNeu(anwenden(this.stand.brett, aktion, kennt)); }
      this.planeStand();
    }
  }
  /** Wer weg ist, bleibt nur in der Liste, solange ihm Figuren gehören */
  private ohneFremde = (liste: Mitspieler[]): Mitspieler[] => liste.filter((s) => s.da || this.stand.brett.figuren.some((f) => f.besitzer === s.id));

  private brettNeu(brett: Brett): void {
    if (brett === this.stand.brett) return;
    this.setze({ brett, gezogen: this.nurUnbewegte(this.stand.brett, brett) });
    const h = ablageLesen().host;
    if (h && h.id === this.stand.ich?.id) ablageSchreiben({ host: { ...h, brett } });
  }
  private planeStand(): void {
    if (this.standGeplant) return;
    this.standGeplant = true;
    setTimeout(() => { this.standGeplant = false; this.sendeStand(); }, 25);
    // die Dienste sichern die Zustellung nicht zu: jede Änderung geht kurz darauf noch einmal hinaus
    clearTimeout(this.nachschlag);
    this.nachschlag = setTimeout(() => this.sendeStand(), ZEITEN.nachschlag);
  }
  private sendeStand(): void {
    if (this.stand.rolle !== 'host' || !this.leitung) return;
    this.zuletztGesendet = Date.now();
    this.leitung.sende('alle', { t: 'stand', von: this.stand.ich!.id, brett: this.stand.brett, spieler: this.stand.spieler, bis: this.bis });
  }

  // -------------------------------------------------------------- Gast
  private hallo = () => ({ t: 'hallo', von: this.stand.ich!.id, name: this.stand.ich!.name });
  private sendeAnHost(x: unknown): void { this.zuletztGesendet = Date.now(); this.leitung?.sende('host', x); }
  /** Brett des Hosts mit den eigenen, noch unbestätigten Zügen */
  private vorschau = (): Brett => this.offen.reduce((b, o) => anwenden(b, o.aktion, this.stand.ich!), this.vomHost);

  private gastEmpfaengt(x: unknown): void {
    const n = x as Lose;
    const ich = this.stand.ich;
    if (!ich || typeof n?.von !== 'string' || n.von === ich.id) return;
    if (n.t === 'zieh') { this.fremdesZiehen(n); return; }
    if (n.t === 'stand') {
      const brett = brettLesen(n.brett);
      if (!brett || !Array.isArray(n.spieler) || (this.hostId && this.hostId !== n.von)) return;
      this.hostId = n.von;
      this.hostGehoert = Date.now();
      const bis = Number((n.bis as Lose | undefined)?.[ich.id] ?? 0);
      this.offen = this.offen.filter((o) => o.nr > bis);
      const vorher = this.stand.brett;
      this.vomHost = brett;
      const spieler = (n.spieler as Lose[]).slice(0, 60).flatMap((s): Mitspieler[] => (typeof s?.id === 'string' && typeof s.name === 'string' ? [{ id: s.id, name: kurz(s.name), host: s.id === n.von, da: s.da === true }] : []));
      const neu = this.vorschau();
      this.setze({ brett: neu, spieler, gezogen: this.nurUnbewegte(vorher, neu) });
      // der Host kennt uns nicht (mehr): neu vorstellen
      if (!spieler.some((s) => s.id === ich.id && s.da)) this.sendeAnHost(this.hallo());
      return;
    }
    if (n.von !== this.hostId) return;
    if (n.t === 'ende') { ablageSchreiben({ gast: undefined }); this.raeumeAuf('Der Host hat die Runde beendet.', true); }
    if (n.t === 'hostweg' && this.stand.phase === 'laeuft') {
      this.setze({ spieler: this.stand.spieler.map((s) => (s.host ? { ...s, da: false } : s)) });
      void this.verbindeErneut();
    }
  }

  // -------------------------------------------------------------- Züge
  /** Darf ich gerade ziehen? Der Host immer, alle anderen nur, solange der Host da ist. */
  bereit = (): boolean => !!this.stand.ich && (this.stand.rolle === 'host' || this.stand.phase === 'laeuft');

  fuehreAus(aktion: Aktion): boolean {
    const { ich, rolle, brett } = this.stand;
    if (!ich || !this.bereit()) return false;
    const neu = anwenden(brett, aktion, ich);
    if (neu === brett) return false;
    if (rolle === 'host') { this.brettNeu(neu); this.planeStand(); return true; }
    const o = { nr: ++this.nr, aktion, seit: Date.now(), gesendet: Date.now() };
    this.offen.push(o);
    this.setze({ brett: neu });
    this.sendeAnHost({ t: 'aktion', von: ich.id, nr: o.nr, aktion });
    return true;
  }

  /** Zwischenstand beim Ziehen, damit alle die Bewegung sehen; ohne Ziel: abgebrochen */
  zeigeZiehen(id: string, ziel?: Zugziel): void {
    if (!this.stand.ich || this.stand.phase !== 'laeuft') return;
    this.leitung?.sende('alle', { t: 'zieh', von: this.stand.ich.id, id, ...(!ziel ? {} : 'ort' in ziel ? ziel : { x: meter(ziel.x), y: meter(ziel.y) }) });
  }
  private fremdesZiehen(n: Lose): void {
    const figur = this.stand.brett.figuren.find((f) => f.id === n.id);
    const wer = this.stand.spieler.find((s) => s.id === n.von);
    if (!figur || !wer || !(wer.host || figur.besitzer === wer.id)) return;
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
export const useRunde = (): RundeStand => useSyncExternalStore(runde.abonniere, runde.lies, runde.lies);
