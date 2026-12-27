/**
 * Spielwerte der Waffenmerkmale aus den Paketen (merkmal_wirkung, gelesen in utils/combatRules.ts; GRW S. 186 und Grimoires).
 * Der Editor kennt keine Merkmalsnamen: Er sucht in der Merkmalsliste einer Waffe nach den
 * Merkmalen des Katalogs, die eine Wirkung tragen, und liest deren Stufe.
 */
import type { Katalog } from './katalog';
import type { Eintrag } from './typen';
import { aktiverKatalog, meisterschaftId } from './bruecke';
import type { GelernteMeisterschaft } from './kampflage';
import { quelleText } from './relikte';
import { nTicks } from './tickText';
import { merkmaleMitSpielwerten } from '../utils/combatRules';

export interface MerkmalWirkung {
  wuerfel_mindestens?: 'stufe';
  je_hoechstwurf?: 'stufe';
  zusatzwuerfel?: 'stufe';
  sr_ignorieren?: 'stufe';
  schadensart?: 'betaeubung';
  mit_manoevern?: boolean;
  schaden?: number;
  schaden_je_stufe?: number;
  wgs?: number;
  vtd?: number;
  bedingung?: 'zweihaendig' | 'ziel_ruestung_ohne_primitiv' | 'meisterschaft' | 'beritten' | 'gefuehrt' | 'positionswechsel' | 'nebenhand' | 'zwei_waffen';
  /** Standfestigkeit: Bonus auf KW gegen positionsverändernde Angriffe */
  kw?: number;
  /** Wattiert: Bonusschaden aus Wuchtangriff halbiert */
  wuchtangriff_halbiert?: boolean;
  /** Parierwaffe: Behinderung in Höhe der Stufe, wenn in der Nebenhand geführt */
  behinderung_aus_stufe?: boolean;
  meisterschaften?: string[];
  aktive_abwehr_eg_je_stufe?: number;
  aktive_abwehr_schwierigkeit_je_stufe?: number;
  /** Ticks mehr beim Auslösen der Waffe */
  ausloesen_ticks?: 'stufe';
  /** Benommen für den Angreifer nach dem Angriff */
  benommen_selbst?: 'stufe';
  /** Schaden weniger je Reichweitenkategorie über der Grundreichweite */
  schaden_weniger_je_reichweite?: 'stufe';
  /** Fertigkeitspunkte + Schaden über dem KW des Ziels: Ziel liegt; Ticks verliert es in jedem Fall */
  umwerfen?: boolean;
  ziel_verliert_ticks?: number;
  /** die erste Erhöhung der Grundreichweite kostet keinen Erfolgsgrad */
  reichweite_erste_frei?: boolean;
  /** so viele Erfolgsgrade kostet die größte Entfernung höchstens (statt der Regel im GRW) */
  reichweite_hoechstens_eg?: number;
  /** Bonus auf die Probe, wenn abwechselnd mit zwei solchen Waffen angegriffen wird */
  fertigkeit?: number;
  /** Schadensreduktion nach gelungener Aktiver Abwehr mit diesem Schild */
  abwehr_sr?: number;
  /** im Sattel (`bedingung` „beritten“): Behinderung weniger, Bonus auf Proben, um oben zu bleiben */
  behinderung_weniger?: number;
  sattel?: number;
}

export interface WaffenMerkmal {
  name: string;
  stufe: number;
  wirkung: MerkmalWirkung;
  quelle: string;
  /** steht in der Klammerliste eines anderen Merkmals („Name 3W6 (…, …)“) und gilt nur für dieses, nicht für den Angriff */
  inKlammer?: boolean;
}

const MERKMAL_CACHE = new WeakMap<Katalog, Eintrag[]>();

function merkmaleMitWirkung(k: Katalog): Eintrag[] {
  let l = MERKMAL_CACHE.get(k);
  if (!l) {
    const gesehen = new Set<string>();
    l = [];
    // je Name ein Eintrag: Grundregelwerk zuerst, dann die Bände
    const alle = merkmaleMitSpielwerten(k).map((x) => x.eintrag);
    alle.sort((a, b) => Number(!a.id.startsWith('grw:')) - Number(!b.id.startsWith('grw:')));
    for (const e of alle) {
      const n = e.name.toLowerCase();
      if (gesehen.has(n)) continue;
      gesehen.add(n); l.push(e);
    }
    MERKMAL_CACHE.set(k, l);
  }
  return l;
}


/** Merkmale einer Waffe mit Wirkung und Stufe (Merkmale ohne Stufe: Stufe 1) */
export function waffenMerkmale(merkmalText: string | undefined, k: Katalog | null = aktiverKatalog()): WaffenMerkmal[] {
  if (!k || !merkmalText) return [];
  const text = merkmalText.toLowerCase();
  const raus: WaffenMerkmal[] = [];
  const klammern = [...text.matchAll(/\([^()]*,[^()]*\)/g)].map((x) => [x.index!, x.index! + x[0].length] as const);
  const wirkungVon = new Map(merkmaleMitSpielwerten(k).map((x) => [x.eintrag.id, x.wirkung]));
  for (const e of merkmaleMitWirkung(k)) {
    const funde = [...text.matchAll(new RegExp(`(^|[^\\p{L}])${e.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s*(\\d+))?(?=[^\\p{L}]|$)`, 'gu'))];
    const innen = (x: RegExpMatchArray) => klammern.some(([von, bis]) => x.index! + x[1].length > von && x.index! < bis);
    // steht es auch außerhalb einer Klammerliste, zählt diese Stelle
    const m = funde.find((x) => !innen(x)) ?? funde[0];
    if (!m) continue;
    const inKlammer = innen(m);
    raus.push({ ...(inKlammer ? { inKlammer } : {}), name: e.name, stufe: m[2] ? Number(m[2]) : 1, wirkung: wirkungVon.get(e.id) as MerkmalWirkung, quelle: quelleText(k, e) });
  }
  return raus;
}

/** Ticks, die das Auslösen der Waffe durch ihre Merkmale länger dauert */
export function ausloeserTicks(l: WaffenMerkmal[]): { name: string; ticks: number } | null {
  const m = l.find((x) => x.wirkung.ausloesen_ticks === 'stufe');
  return m ? { name: `${m.name} ${m.stufe}`, ticks: m.stufe } : null;
}

const imAngriff = (l: WaffenMerkmal[]) => l.filter((m) => !m.inKlammer);

/** Reichweite: erste Erhöhung ohne Erfolgsgrad (Name des Merkmals), höchste Zahl an Erfolgsgraden */
export function reichweiteDurchMerkmale(l: WaffenMerkmal[]): { ersteFrei: string | null; hoechstensEg: number | null } {
  return { ersteFrei: imAngriff(l).find((m) => m.wirkung.reichweite_erste_frei)?.name ?? null,
    hoechstensEg: imAngriff(l).reduce<number | null>((n, m) => (m.wirkung.reichweite_hoechstens_eg ? Math.max(n ?? 0, m.wirkung.reichweite_hoechstens_eg) : n), null) };
}

/** Umwerfen nach einem Treffer: Summe, die das KW des Ziels übersteigen muss, und die Ticks, die es immer verliert */
export function umwerfen(l: WaffenMerkmal[], fertigkeitspunkte: number | undefined, schaden: number): { name: string; summe: number | null; ticks: number; quelle: string } | null {
  const m = imAngriff(l).find((x) => x.wirkung.umwerfen);
  return m ? { name: m.name, summe: fertigkeitspunkte === undefined ? null : fertigkeitspunkte + schaden, ticks: m.wirkung.ziel_verliert_ticks ?? 0, quelle: m.quelle } : null;
}

/** Bonus für abwechselnde Angriffe: diese und eine andere angelegte Waffe haben das Merkmal */
export function paarBonus(waffe: { id?: string; attributes?: string }, inventar: Array<{ id: string; type?: string; equipped?: boolean; attributes?: string }>, k: Katalog | null = aktiverKatalog()): { name: string; bonus: number; quelle: string } | null {
  const paar = (t: string | undefined) => imAngriff(waffenMerkmale(t, k)).find((m) => m.wirkung.bedingung === 'zwei_waffen' && m.wirkung.fertigkeit);
  const m = paar(waffe.attributes);
  if (!m || !waffe.id || !inventar.some((i) => i.type === 'weapon' && i.equipped && i.id !== waffe.id && paar(i.attributes))) return null;
  return { name: m.name, bonus: m.wirkung.fertigkeit!, quelle: m.quelle };
}

/** Schadensreduktion nach gelungener Aktiver Abwehr mit einem Schild */
export function abwehrSr(merkmale: string | undefined, k: Katalog | null = aktiverKatalog()): { name: string; wert: number; quelle: string } | null {
  const m = waffenMerkmale(merkmale, k).find((x) => x.wirkung.abwehr_sr);
  return m ? { name: m.name, wert: m.wirkung.abwehr_sr!, quelle: m.quelle } : null;
}

/** Stufe Benommen, die der Angreifer durch die Waffe erleidet */
export function rueckstossStufe(l: WaffenMerkmal[]): { name: string; stufe: number } | null {
  const m = l.find((x) => x.wirkung.benommen_selbst === 'stufe');
  return m ? { name: `${m.name} ${m.stufe}`, stufe: m.stufe } : null;
}

export interface MerkmalLage {
  zweihaendig?: boolean;
  beritten?: boolean;
  zielRuestungOhnePrimitiv?: boolean;
  /** Reichweitenkategorien über der Grundreichweite (Entfernung zum Ziel) */
  reichweitenStufen?: number;
  /** Katalog-IDs der Meisterschaften des Angreifers */
  meisterschaftIds?: Set<string>;
}

export interface MerkmalSchaden {
  /** Schadenswürfel der Waffe zählen mindestens so viel */
  wuerfelMindestens: number;
  /** je Würfel mit Höchstzahl so viel mehr Schaden */
  jeHoechstwurf: number;
  /** so viele Würfel zusätzlich, die besten zählen */
  zusatzwuerfel: number;
  /** so viel Schadensreduktion wird ignoriert */
  srIgnorieren: number;
  /** Schaden zählt als Betäubungsschaden (auch aus Manövern) */
  betaeubung: boolean;
  /** fester Zusatzschaden vor der Schadensreduktion */
  schaden: number;
  /** Abzug vom Schaden nach der Schadensreduktion (Ziel in Rüstung ohne dieses Merkmal) */
  schadenNachSR: number;
  /** Änderung der Waffengeschwindigkeit (negativ = schneller) */
  wgs: number;
  /** angewandte Merkmale in Worten (für Anzeige und Würfelprotokoll) */
  posten: string[];
  /** Bedingungen, die der Spieler angeben muss (nur die, die bei dieser Waffe vorkommen) */
  schalter: Array<'zweihaendig' | 'beritten' | 'ziel_ruestung_ohne_primitiv'>;
  /** Merkmale ohne Wirkung auf den Schadenswurf, aber mit Hinweis zur Aktiven Abwehr */
  hinweise: string[];
}

const plus = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

/** Wirkung der Merkmale auf einen Angriff mit dieser Waffe */
export function merkmalSchaden(merkmale: WaffenMerkmal[], lage: MerkmalLage = {}): MerkmalSchaden {
  const r: MerkmalSchaden = { wuerfelMindestens: 0, jeHoechstwurf: 0, zusatzwuerfel: 0, srIgnorieren: 0, betaeubung: false, schaden: 0, schadenNachSR: 0, wgs: 0, posten: [], schalter: [], hinweise: [] };
  for (const m of merkmale) {
    const w = m.wirkung; const t = `${m.name}${m.stufe > 1 || w.wuerfel_mindestens || w.je_hoechstwurf || w.zusatzwuerfel || w.sr_ignorieren || w.schaden_je_stufe ? ` ${m.stufe}` : ''}`;
    if (w.wuerfel_mindestens) { r.wuerfelMindestens = Math.max(r.wuerfelMindestens, m.stufe); r.posten.push(`${t}: Würfel mindestens ${m.stufe}`); }
    if (w.je_hoechstwurf) { r.jeHoechstwurf += m.stufe; r.posten.push(`${t}: +${m.stufe} je Höchstwurf`); }
    if (w.zusatzwuerfel) { r.zusatzwuerfel += m.stufe; r.posten.push(`${t}: ${m.stufe} Würfel mehr, die besten zählen`); }
    if (w.sr_ignorieren) { r.srIgnorieren += m.stufe; r.posten.push(`${t}: ${m.stufe} SR ignoriert`); }
    if (w.schadensart === 'betaeubung') { r.betaeubung = true; r.posten.push(`${t}: Betäubungsschaden`); }
    if (w.aktive_abwehr_schwierigkeit_je_stufe) r.hinweise.push(`${t}: Aktive Abwehr dagegen um ${w.aktive_abwehr_schwierigkeit_je_stufe * m.stufe} erschwert (${m.quelle})`);
    if (w.aktive_abwehr_eg_je_stufe) r.hinweise.push(`${t}: +${w.aktive_abwehr_eg_je_stufe * m.stufe} EG bei erfolgreicher Aktiver Abwehr mit dieser Waffe (${m.quelle})`);
    const bed = w.bedingung;
    if (bed === 'zweihaendig' || bed === 'beritten' || bed === 'ziel_ruestung_ohne_primitiv') if (!r.schalter.includes(bed)) r.schalter.push(bed);
    const erfuellt =
      bed === 'zweihaendig' ? !!lage.zweihaendig
      : bed === 'beritten' ? !!lage.beritten && (!w.meisterschaften || w.meisterschaften.some((id) => lage.meisterschaftIds?.has(id)))
      : bed === 'ziel_ruestung_ohne_primitiv' ? !!lage.zielRuestungOhnePrimitiv
      : bed === 'meisterschaft' ? !!w.meisterschaften?.some((id) => lage.meisterschaftIds?.has(id))
      : bed === 'gefuehrt' ? false
      : true;
    if (!erfuellt) continue;
    const s = (w.schaden ?? 0) + (w.schaden_je_stufe ?? 0) * m.stufe;
    if (s && bed === 'ziel_ruestung_ohne_primitiv') { r.schadenNachSR += s; r.posten.push(`${t}: ${plus(s)} Schaden`); }
    else if (s) { r.schaden += s; r.posten.push(`${t}: ${plus(s)} Schaden`); }
    if (w.schaden_weniger_je_reichweite && !m.inKlammer) {
      const n = lage.reichweitenStufen ?? 0;
      if (n > 0) { r.schaden -= m.stufe * n; r.posten.push(`${m.name} ${m.stufe}: −${m.stufe * n} Schaden durch die Entfernung`); }
      else r.hinweise.push(`${m.name} ${m.stufe}: −${m.stufe} Schaden je Reichweitenkategorie über der Grundreichweite`);
    }
    if (w.ausloesen_ticks) r.hinweise.push(`${m.name} ${m.stufe}: Auslösen dauert ${nTicks(m.stufe)} länger`);
    if (w.benommen_selbst) r.hinweise.push(`${m.name} ${m.stufe}: Der Angriff macht dich selbst benommen`);
    if (w.wgs) { r.wgs += w.wgs; r.posten.push(`${t}: WGS ${plus(w.wgs)}`); }
  }
  return r;
}

/** Katalog-IDs der Meisterschaften (Liste mit Name und Fertigkeit) */
export function meisterschaftsIdsVon(masteries: GelernteMeisterschaft[] | Record<string, GelernteMeisterschaft[]> | undefined, k: Katalog | null = aktiverKatalog()): Set<string> {
  const ids = new Set<string>();
  if (!k || !masteries) return ids;
  const liste = Array.isArray(masteries) ? masteries : Object.entries(masteries).flatMap(([s, l]) => l.map((m) => ({ ...m, skill: m.skill || s })));
  for (const m of liste) { const id = meisterschaftId(k, m.name, m.skill, m.regelId); if (id) ids.add(id); }
  return ids;
}

/** Verteidigung durch geführte Waffen (Merkmal mit Bedingung „geführt“, GRW S. 186) – zählt einmal, auch bei mehreren Waffen */
export function verteidigungDurchWaffen(waffen: Array<{ attributes?: string; equipped?: boolean }>, k: Katalog | null = aktiverKatalog()): { wert: number; quelle: string } {
  let wert = 0; let quelle = '';
  for (const w of waffen) {
    if (!w.equipped) continue;
    for (const m of waffenMerkmale(w.attributes, k)) {
      if (m.wirkung.bedingung === 'gefuehrt' && m.wirkung.vtd && m.wirkung.vtd < wert) { wert = m.wirkung.vtd; quelle = `${m.name} (${m.quelle})`; }
    }
  }
  return { wert, quelle };
}
