/**
 * Kleine Regeln am Spieltisch aus dem Paket (Schritt 4, Datenseite: Werkzeuge/regelpakete/kernregeln.py, mit Belegsätzen):
 * Magieschule ohne Fertigkeitspunkte (GRW S. 193), Fokus muss reichen (S. 196), Größenklasse auf Heimlichkeit (S. 13),
 * Schwimmgeschwindigkeit (S. 129), Begrenzung hilfreicher Alchemika (S. 144), Umstände durch Zustände (S. 114, 93),
 * Gelände (S. 160), Gelegenheitsangriff und Schildstoß (S. 160–161), Kampf mit zwei Waffen (S. 96), Schildbrecher (S. 97),
 * Ergebnisse der Aktiven Abwehr (S. 138). Ohne Paket: keine Wirkung.
 */
import type { Katalog } from './katalog';
import { aktiverKatalog, norm } from './bruecke';
import { quelleText } from './relikte';
import { zustand } from './zustaende';
import { waffenMerkmale, abwehrSr } from './merkmale';
import type { CharakterWirkung } from './wirkungen';

const ID = {
  erlernen: 'grw:regel:magie-regeln:zauberei-erlernen',
  vorgang: 'grw:regel:magie-regeln:der-zaubervorgang',
  gk: 'grw:regel:abgeleitete-werte-regeln:groessenklasse-gk',
  schwimmen: 'grw:fertigkeit:schwimmen',
  alchemika: 'grw:regel:herstellung-regeln:alchemika-herstellen',
  bewegung: 'grw:regel:kampf-regeln:bewegungshandlungen',
  nahkampf: 'grw:regel:kampf-regeln:nahkampfhandlungen',
  falscheHand: 'grw:regel:kampf-regeln:kampf-mit-der-falschen-hand-zwei-haenden',
  schildbrecher: 'grw:meisterschaft:hiebwaffen:schildbrecher',
  abwehr: 'grw:regel:fertigkeiten-regeln:aktive-abwehr',
};

const st = (id: string, k: Katalog | null) => k?.get(id)?.daten.strukturiert;
const q = (id: string, k: Katalog | null) => { const e = k?.get(id); return k && e ? quelleText(k, e) : 'GRW'; };

// ---------------------------------------------------------------- Zaubern
/** Grund, warum der Zauber nicht gewirkt werden darf; null, wenn nichts dagegen spricht */
export function zauberSperre(schulPunkte: number | undefined, freierFokus: number, kosten: number, k: Katalog | null = aktiverKatalog()): string | null {
  const min = st(ID.erlernen, k)?.probe_mindestens_fertigkeitspunkte;
  if (typeof min === 'number' && schulPunkte !== undefined && schulPunkte < min)
    return `Ohne ${min} Fertigkeitspunkt in der Magieschule ist keine Probe erlaubt (${q(ID.erlernen, k)}).`;
  if (st(ID.vorgang, k)?.fokus_muss_reichen === true && freierFokus < kosten)
    return `Nicht genug Fokus: ${kosten} nötig, ${freierFokus} frei. Ohne genug Fokus kann der Zauber nicht gewirkt werden (${q(ID.vorgang, k)}).`;
  return null;
}

// ---------------------------------------------------------------- Werte
/** Modifikator der Größenklasse auf Heimlichkeit; null ohne Paket */
export function heimlichkeitGk(gk: number, k: Katalog | null = aktiverKatalog()): number | null {
  const t = st(ID.gk, k)?.heimlichkeit_je_gk as Record<string, number> | undefined;
  return t && typeof t[String(gk)] === 'number' ? t[String(gk)] : null;
}

/** Name der Fertigkeit, auf die die Größenklasse wirkt (aus dem Paket) */
export function heimlichkeitName(k: Katalog | null = aktiverKatalog()): string | null {
  return st(ID.gk, k)?.heimlichkeit_je_gk ? (k?.get('grw:fertigkeit:heimlichkeit')?.name ?? null) : null;
}

/** Schwimmgeschwindigkeit nach den Schwimmen-Punkten; null ohne Paket */
export function schwimmgeschwindigkeit(punkte: number, k: Katalog | null = aktiverKatalog()): { wert: number; quelle: string } | null {
  // Punkte: Fertigkeitspunkte in Schwimmen (Name über schwimmFertigkeit)
  const l = st(ID.schwimmen, k)?.schwimmgeschwindigkeit as { ab_punkte: number; wert: number }[] | undefined;
  if (!l?.length) return null;
  const z = [...l].sort((a, b) => b.ab_punkte - a.ab_punkte).find((x) => punkte >= x.ab_punkte);
  return z ? { wert: z.wert, quelle: q(ID.schwimmen, k) } : null;
}

/** Name der Fertigkeit Schwimmen aus dem Paket */
export function schwimmFertigkeit(k: Katalog | null = aktiverKatalog()): string | null {
  return st(ID.schwimmen, k)?.schwimmgeschwindigkeit ? (k?.get(ID.schwimmen)?.name ?? null) : null;
}

/** Höchstzahl hilfreicher Alchemika bis zur Ruhephase (KON + n); null ohne Paket */
export function alchemikaGrenze(kon: number, k: Katalog | null = aktiverKatalog()): { grenze: number; quelle: string } | null {
  const a = st(ID.alchemika, k)?.hilfreiche_alchemika;
  return typeof a?.kon_plus === 'number' ? { grenze: kon + a.kon_plus, quelle: q(ID.alchemika, k) } : null;
}

/** Umstände, die Zustände für eine Fertigkeit setzen (Angsterfüllt auf Entschlossenheit) */
export function zustandsUmstaende(zustaende: { key: string }[], fertigkeit: string, k: Katalog | null = aktiverKatalog()): { zustand: string; wert: number; text: string }[] {
  const raus: { zustand: string; wert: number; text: string }[] = [];
  for (const c of zustaende) {
    const z = zustand(c.key, k);
    const u = z?.id ? k?.get(z.id)?.daten.strukturiert?.fertigkeit_umstand : undefined;
    if (!u || typeof u.wert !== 'number') continue;
    if (norm(k?.get(u.fertigkeit)?.name) !== norm(fertigkeit)) continue;
    raus.push({ zustand: c.key, wert: u.wert, text: `${c.key} (${u.umstand} ${u.wert})` });
  }
  return raus;
}

// ---------------------------------------------------------------- Kampf
export type Gelaende = 'schwierig' | 'sehr_schwierig';
/** Teiler der Geschwindigkeit im Gelände; null ohne Paket */
export function gelaendeTeiler(g: Gelaende | undefined, k: Katalog | null = aktiverKatalog()): number | null {
  const t = st(ID.bewegung, k)?.gelaende;
  return g && typeof t?.[g] === 'number' ? t[g] : null;
}
export function gelaendeQuelle(k: Katalog | null = aktiverKatalog()): string { return q(ID.bewegung, k); }

/** Geschwindigkeit im Gelände (kaufmännisch gerundet, GRW S. 11) */
export function gswImGelaende(gsw: number, g: Gelaende | undefined, k: Katalog | null = aktiverKatalog()): number {
  const t = gelaendeTeiler(g, k);
  return t ? Math.floor(gsw / t + 0.5) : gsw;
}

/** Gelegenheitsangriff: nur freie Manöver */
export function gelegenheitsangriff(k: Katalog | null = aktiverKatalog()): { nurFreieManoever: boolean; quelle: string } | null {
  const g = st(ID.nahkampf, k)?.gelegenheitsangriff;
  return g ? { nurFreieManoever: !!g.nur_freie_manoever, quelle: q(ID.nahkampf, k) } : null;
}

export interface Schildstoss { attribute: string[]; schaden: string; ticks: number; nurFreieManoever: boolean; falscheHand: boolean; ohneFalscheHandMit: string[]; quelle: string }
export function schildstoss(k: Katalog | null = aktiverKatalog()): Schildstoss | null {
  const s = st(ID.nahkampf, k)?.schildstoss;
  if (!s || typeof s.schaden !== 'string') return null;
  return { attribute: s.attribute ?? [], schaden: s.schaden, ticks: s.ticks, nurFreieManoever: !!s.nur_freie_manoever, falscheHand: !!s.falsche_hand,
    ohneFalscheHandMit: s.ohne_falsche_hand_mit ?? [], quelle: q(ID.nahkampf, k) };
}

const hatMerkmalName = (text: string, name: string) =>
  new RegExp(`(^|[^\\p{L}])${name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\p{L}]|$)`, 'u').test(text.toLowerCase());

/** Darf die Waffe als zweite Waffe (Nebenhand) geführt werden? Grund, wenn nicht */
export function zweiteWaffeSperre(merkmalText: string | undefined, k: Katalog | null = aktiverKatalog()): string | null {
  const s = st(ID.falscheHand, k);
  if (!k || !s?.zweite_waffe_nicht || !merkmalText) return null;
  const ausser = s.zweite_waffe_ausser ? k.get(s.zweite_waffe_ausser)?.name : undefined;
  if (ausser && hatMerkmalName(merkmalText, ausser)) return null;
  const n = (s.zweite_waffe_nicht as string[]).map((id) => k.get(id)?.name).find((name) => name && hatMerkmalName(merkmalText, name));
  const beleg = (s.belege ?? []).find((b: { id: string }) => b.id !== ID.falscheHand);
  return n ? `${n}: nicht als zweite Waffe (${beleg ? q(beleg.id, k) : q(ID.falscheHand, k)})` : null;
}

/** Das erste der Manöver (Katalog-IDs), das einen Schild beschädigt (Feld `schild_beschaedigen`, z. B. Schildbrecher) */
export function schildManoever(regelIds: (string | undefined)[], k: Katalog | null = aktiverKatalog()): string | null {
  return regelIds.find((id): id is string => !!id && !!st(id, k)?.schild_beschaedigen) ?? null;
}

/** Schild beschädigen gegen einen Schild der Härte h: Ergebnis nach den übrigen Erfolgsgraden (GRW S. 97) */
export function schildSchadenFolge(haerte: number, eg: number, angeschlagen = false, k: Katalog | null = aktiverKatalog(), id = ID.schildbrecher):
  { noetig: number; folge: 'angeschlagen' | 'demoliert' | null; quelle: string } | null {
  const s = st(id, k)?.schild_beschaedigen;
  if (!s || typeof s.haerte_bis !== 'number') return null;
  const noetig = Math.max(0, haerte - s.haerte_bis) * (s.eg_je_haerte_darueber ?? 1);
  const folge = eg < noetig ? null : (angeschlagen || (noetig > 0 && eg >= 2 * noetig)) ? 'demoliert' : 'angeschlagen';
  return { noetig, folge, quelle: q(id, k) };
}

// ---------------------------------------------------------------- Aktive Abwehr (GRW S. 138)
export interface AbwehrFolgen {
  ticks: number;
  herausragendTicks: number;
  knappMisslungen: { bonus: number; betaeubung: string } | null;
  /** je Fertigkeit (Name) bzw. „nahkampf“ */
  verheerend: Record<string, { schaden?: string; zustand?: string; stufe?: number; malusAlleProben?: number; bis?: string; patzertabelle?: string }>;
  quelle: string;
}
export function abwehrFolgen(k: Katalog | null = aktiverKatalog()): AbwehrFolgen | null {
  const s = st(ID.abwehr, k);
  if (!k || !s) return null;
  const verheerend: AbwehrFolgen['verheerend'] = {};
  for (const [schl, v] of Object.entries((s.verheerend ?? {}) as Record<string, Record<string, unknown>>)) {
    const name = schl === 'nahkampf' ? 'nahkampf' : k.get(schl)?.name;
    if (!name) continue;
    const zustandId = typeof v.zustand === 'string' && v.zustand.includes(':') ? v.zustand : undefined;
    verheerend[name] = { schaden: v.schaden as string | undefined, zustand: zustandId ? k.get(zustandId)?.name : (v.zustand as string | undefined),
      stufe: v.stufe as number | undefined, malusAlleProben: v.malus_alle_proben as number | undefined, bis: v.bis as string | undefined, patzertabelle: v.patzertabelle as string | undefined };
  }
  return { ticks: s.ticks, herausragendTicks: s.herausragend_ticks, knappMisslungen: s.knapp_misslungen ?? null, verheerend, quelle: q(ID.abwehr, k) };
}

/** Ticks einer Aktiven Abwehr mit Meisterschaften (Schnelle Schildabwehr u. a.: Feld `aktive_abwehr_ticks`) */
export function abwehrTicksMeisterschaft(meisterschaftIds: string[], schild: boolean, k: Katalog | null = aktiverKatalog()): { ticks: number; quelle: string } | null {
  for (const id of meisterschaftIds) {
    const s = st(id, k);
    if (typeof s?.aktive_abwehr_ticks !== 'number') continue;
    if (s.nur === 'schild' && !schild) continue;
    return { ticks: s.aktive_abwehr_ticks, quelle: k?.get(id)?.name ?? id };
  }
  return null;
}

// ---------------------------------------------------------------- Rüstungsmerkmale (GRW S. 186)
/** Hinweise zu Merkmalen einer Rüstung mit Wirkung: Standfestigkeit (KW gegen Positionswechsel), Wattiert (Wuchtangriff halbiert) */
export function ruestungsHinweise(merkmalText: string | undefined, k: Katalog | null = aktiverKatalog()): { art: 'kw' | 'wucht'; text: string; quelle: string }[] {
  return waffenMerkmale(merkmalText, k).flatMap((m): { art: 'kw' | 'wucht'; text: string; quelle: string }[] => {
    const w = m.wirkung ?? {};
    if (typeof w.kw === 'number' && w.bedingung === 'positionswechsel') return [{ art: 'kw' as const, text: `${m.name}: KW +${w.kw} gegen Angriffe, die die Position verändern`, quelle: m.quelle }];
    if (w.wuchtangriff_halbiert) return [{ art: 'wucht' as const, text: `${m.name}: Bonusschaden aus Wuchtangriff halbiert`, quelle: m.quelle }];
    return [];
  });
}

/** Wattiert: um wie viel der Bonusschaden aus Wuchtangriff sinkt (Hälfte, kaufmännisch gerundet, GRW S. 11) */
export function wattiertMinderung(ruestungsMerkmale: (string | undefined)[], wuchtBonus: number, k: Katalog | null = aktiverKatalog()): { minderung: number; quelle: string } | null {
  const m = ruestungsMerkmale.flatMap((t) => waffenMerkmale(t, k)).find((x) => x.wirkung?.wuchtangriff_halbiert);
  if (!m || wuchtBonus <= 0) return null;
  return { minderung: wuchtBonus - Math.floor(wuchtBonus / 2 + 0.5), quelle: `${m.name}, ${m.quelle}` };
}

/** Parierwaffe: Behinderung in der Nebenhand (Stufe des Merkmals, GRW S. 186); 0 ohne Merkmal */
export function parierBehinderung(merkmalText: string | undefined, k: Katalog | null = aktiverKatalog()): number {
  return waffenMerkmale(merkmalText, k).filter((m) => m.wirkung?.behinderung_aus_stufe).reduce((n, m) => n + m.stufe, 0);
}

// ---------------------------------------------------------------- Schadensarten (GRW S. 175)
export interface Resistenz { schadensart: string; wert: number; quelle: string; /** Verwundbarkeit: Schaden dieser Art vervielfacht, vor der Schadensreduktion */ faktor?: number }
/** Senkungen des Schadens einer Art aus Stärken und Meisterschaften (Wirkung `schaden_gesenkt` mit `schadensart`) */
export function schadensResistenzen(wirkungen: CharakterWirkung[] | undefined): Resistenz[] {
  return (wirkungen ?? []).flatMap((w): Resistenz[] => {
    const { art, wert, schadensart, gilt } = w.wirkung;
    if (!schadensart) return [];
    // Immunität: Schaden dieser Art entfällt ganz (nur, wenn sie immer gilt)
    if (art === 'immunitaet') return gilt === 'immer' ? [{ schadensart, wert: 0, quelle: w.quelleName, faktor: 0 }] : [];
    return art === 'schaden_gesenkt' && typeof wert === 'number' ? [{ schadensart, wert, quelle: w.quelleName }] : [];
  });
}

/** Schilde, die nach gelungener Aktiver Abwehr zusätzlich schützen: im Schadensdialog anklickbar */
export function srNachAbwehr(inventar: { id: string; name: string; type?: string; equipped?: boolean; attributes?: string }[] | undefined): BedingteSr[] {
  return (inventar ?? []).flatMap((i) => { const s = i.type === 'shield' && i.equipped ? abwehrSr(i.attributes) : null; return s ? [{ id: `abwehr#${i.id}`, wert: s.wert, quelle: `${s.name} (${i.name})`, bedingung: 'nach gelungener Aktiver Abwehr damit', beleg: s.quelle }] : []; });
}

export interface BedingteSr { id: string; wert: number; quelle: string; bedingung: string | null; beleg: string }
/** Schadensreduktion, die nur in einer Lage gilt (Wirkung auf „SR“ mit `gilt` „bedingt“): im Schadensdialog anklickbar */
export function bedingteSchadensreduktion(wirkungen: CharakterWirkung[] | undefined): BedingteSr[] {
  return (wirkungen ?? []).flatMap((w, i) => (w.status === 'bedingt' && w.wirkung.bezug === 'SR' && typeof w.wirkung.wert === 'number' && (w.wirkung.art === 'bonus' || w.wirkung.art === 'wert_erhoeht')
    ? [{ id: `${w.quelle}#${i}`, wert: w.wirkung.wert, quelle: w.quelleName, bedingung: w.wirkung.bedingung ?? null, beleg: w.wirkung.beleg }] : []));
}
