/**
 * Kampf zu Pferd (GRW S. 133, Bestienmeister S. 26–28): was sich ändert, solange der Held im Sattel sitzt (`playState.beritten`).
 * Alle Zahlen stehen im Paket: Merkmale mit `merkmal_wirkung` und `bedingung` „beritten“, Meisterschaften, Abrichtungen und Regeln mit
 * `strukturiert.beritten` (Datenseite: Werkzeuge/regelpakete/meisterschaften_werte.py und merkmal_werte.json, mit Belegsätzen).
 */
import type { Beritten, InventoryItem } from '../types';
import type { Katalog } from './katalog';
import type { Gelernt } from './meisterschaftswerte';
import { aktiverKatalog } from './bruecke';
import { istZweihaendig, kampfsituationen } from './kampflage';
import { waffenMerkmale } from './merkmale';
import { quelleText } from './relikte';

type Bei<T> = { manoever: string[] } & T;
interface MeisterschaftZuPferd {
  taktischer_vorteil?: boolean; behinderung_ruestung_faktor?: number; fernkampf_ohne_malus?: boolean; schaden_bei?: Bei<{ wert: number }>; hinweis_bei?: Bei<{ text: string }>;
  abwehr_mit?: string; loesen_mit?: string; ausweichen_ohne_absitzen?: boolean; aufsitzen_ticks?: number; nahkampf_gegen_malus?: number; haende_frei?: boolean; reiterwaffe_einhaendig?: boolean;
}
type Ausruestung = Pick<InventoryItem, 'type' | 'equipped' | 'attributes'> & { name?: string };
const REGEL = 'bestien:regel:regeln:';
const regel = <T,>(name: string, feld: string, k: Katalog | null): { wert: T; quelle: string } | null => {
  const e = k?.get(REGEL + name), w = e?.daten.strukturiert?.beritten?.[feld];
  return k && e && w !== undefined ? { wert: w as T, quelle: quelleText(k, e) } : null;
};
const von = (g: Gelernt): MeisterschaftZuPferd => (g.e.daten.strukturiert?.beritten ?? {}) as MeisterschaftZuPferd;
const mit = (ms: Gelernt[], feld: keyof MeisterschaftZuPferd): Gelernt | undefined => ms.find((g) => von(g)[feld] !== undefined);
const fertigkeitName = (id: string | undefined, k: Katalog | null) => (id ? k?.get(id)?.name ?? null : null);
const merkmaleVon = (i: Ausruestung, k: Katalog | null) => waffenMerkmale(i.attributes, k).filter((m) => m.wirkung.bedingung === 'beritten');

// ---------------------------------------------------------------- Rüstung und Schild
/** Behinderung eines Stücks weniger, solange der Träger im Sattel sitzt */
export const behinderungWeniger = (i: Ausruestung, k: Katalog | null = aktiverKatalog()): number => merkmaleVon(i, k).reduce((n, m) => n + (m.wirkung.behinderung_weniger ?? 0), 0);
/** VTD-Bonus eines Schilds mehr */
export const vtdZuPferd = (i: Ausruestung, k: Katalog | null = aktiverKatalog()): number => (i.type === 'shield' ? merkmaleVon(i, k).reduce((n, m) => n + (m.wirkung.vtd ?? 0), 0) : 0);
/** Anteil der Behinderung der Rüstung, der bleibt (kaufmännisch gerundet, GRW S. 11) */
export function ruestungsbehinderung(wert: number, ms: Gelernt[]): number {
  const g = mit(ms, 'behinderung_ruestung_faktor');
  return g ? Math.trunc(wert * von(g).behinderung_ruestung_faktor! + 0.5) : wert;
}

// ---------------------------------------------------------------- Angriff
export interface LageBonus { id: string; quelle: string; wert: number; bedingung: string; beleg: string; /** gilt ohne Zutun */ auto: boolean }

/** Taktischer Vorteil des Reiters; im Fernkampf der Umstand je nachdem, ob das Reittier steht */
export function angriffZuPferd(b: Beritten, fertigkeit: string, nahkampf: boolean, ms: Gelernt[], k: Katalog | null = aktiverKatalog()): LageBonus[] {
  const raus: LageBonus[] = []; const v = mit(ms, 'taktischer_vorteil'), tv = kampfsituationen(k).taktischerVorteil;
  if (v && tv && k) raus.push({ id: 'beritten:vorteil', quelle: v.e.name, wert: tv.bonus, bedingung: 'im Sattel: Taktischer Vorteil', beleg: quelleText(k, v.e), auto: true });
  const f = nahkampf ? null : regel<{ steht: number; bewegt: number }>('waffeneinsatz-auf-dem-pferderuecken', 'fernkampf', k);
  if (f && !ms.some((g) => von(g).fernkampf_ohne_malus && (g.fertigkeit === fertigkeit || g.e.daten.fertigkeit_name === fertigkeit)))
    raus.push({ id: 'beritten:fernkampf', quelle: 'Vom Reittier', wert: b.bewegt ? f.wert.bewegt : f.wert.steht, bedingung: b.bewegt ? 'das Reittier bewegt sich' : 'das Reittier steht', beleg: f.quelle, auto: true });
  return raus;
}

/** Proben auf Tierführung im Sattel: Boni, um oben zu bleiben (vorausgewählt, wenn die Probe gerade offen ist), Malus mit belegten Händen */
export function tierfuehrungZuPferd(b: Beritten, fertigkeit: string, ms: Gelernt[], inventar: Ausruestung[], reittier: { name: string; abrichtungen?: string[] } | null, k: Katalog | null = aktiverKatalog()): LageBonus[] {
  const h = regel<{ fertigkeit: string; wert: number }>('waffeneinsatz-auf-dem-pferderuecken', 'haende_belegt', k), p = sattelprobe(0, k);
  if (!k || (fertigkeit !== p?.fertigkeit && fertigkeit !== fertigkeitName(h?.wert.fertigkeit, k))) return [];
  const raus: LageBonus[] = [], auto = b.sattelprobe !== undefined;
  for (const i of inventar.filter((x) => x.equipped)) for (const m of merkmaleVon(i, k)) if (m.wirkung.sattel)
    raus.push({ id: `beritten:sattel:${m.name}`, quelle: m.name, wert: m.wirkung.sattel, bedingung: 'um im Sattel zu bleiben', beleg: m.quelle, auto });
  for (const id of new Set(reittier?.abrichtungen ?? [])) { const e = k.get(id), n = e?.daten.strukturiert?.beritten?.sattel as number | undefined;
    if (e && n) raus.push({ id: `beritten:sattel:${id}`, quelle: `${e.name} (${reittier!.name})`, wert: n, bedingung: 'um im Sattel zu bleiben', beleg: quelleText(k, e), auto }); }
  if (h && !mit(ms, 'haende_frei')) raus.push({ id: 'beritten:haende', quelle: 'Beide Hände belegt', wert: h.wert.wert, bedingung: `zweihändige Waffe, Waffe mit Schild oder Ähnliches${mit(ms, 'reiterwaffe_einhaendig') ? `; nicht bei einer Reiterwaffe (${mit(ms, 'reiterwaffe_einhaendig')!.e.name})` : ''}`, beleg: h.quelle, auto: false });
  return raus;
}

/** Zusatzschaden eines Manövers im Sattel und Hinweise dazu; beim Vorstürmen die Probe davor */
export function manoeverZuPferd(ms: Gelernt[], manoeverIds: string[], k: Katalog | null = aktiverKatalog()): { wert: number; quellen: string[]; hinweise: string[] } {
  const r = { wert: 0, quellen: [] as string[], hinweise: [] as string[] };
  if (!manoeverIds.length) return r;
  for (const g of ms) {
    const s = von(g).schaden_bei, h = von(g).hinweis_bei;
    if (s?.manoever.some((m) => manoeverIds.includes(m))) { r.wert += s.wert; r.quellen.push(`${g.e.name} +${s.wert}`); }
    if (h?.manoever.some((m) => manoeverIds.includes(m))) r.hinweise.push(`${g.e.name}: ${h.text}`);
  }
  const v = regel<{ manoever: string[]; fertigkeit: string; schwierigkeit: number; anlauf_m: number }>('angriffe-von-reiter-und-reittier-vorstuermen-zu-pferd', 'vorstuermen', k);
  if (v?.wert.manoever.some((m) => manoeverIds.includes(m)))
    r.hinweise.push(`Vorher eine Probe auf ${fertigkeitName(v.wert.fertigkeit, k)} gegen ${v.wert.schwierigkeit}, Anlauf mindestens ${v.wert.anlauf_m} m. Misslingt sie, geht der Angriff trotzdem, ihr reitet aber die volle Geschwindigkeit weit (${v.quelle}).`);
  return r;
}
/** Beim Vorstürmen zählt die Geschwindigkeit des Reittiers; null: die eigene */
export const gswBeimVorstuermen = (b: Beritten | undefined, k: Katalog | null = aktiverKatalog()): number | null =>
  (b?.gsw && regel('angriffe-von-reiter-und-reittier-vorstuermen-zu-pferd', 'vorstuermen', k) ? b.gsw : null);

/** Grund, warum die Waffe im Sattel nicht geht (Zweihändig ohne Reiterwaffe); null: geht */
export function waffeGesperrt(merkmale: string | undefined, ms: Gelernt[], k: Katalog | null = aktiverKatalog()): string | null {
  const z = k?.get('grw:merkmal:zweihaendig'), nur = k?.get(z?.daten.strukturiert?.beritten?.nur_mit)?.name;
  if (!k || !z || !nur || !istZweihaendig(merkmale, k) || waffenMerkmale(merkmale, k).some((m) => m.name === nur) || mit(ms, 'haende_frei')) return null;
  return `${z.name} ohne ${nur}: im Sattel nicht einsetzbar (${quelleText(k, z)})`;
}

// ---------------------------------------------------------------- Abwehr, Lösen, Bewegung
/** Fertigkeit, mit der der Reiter zusätzlich abwehren bzw. sich lösen kann */
export function fertigkeitZuPferd(ms: Gelernt[], feld: 'abwehr_mit' | 'loesen_mit', k: Katalog | null = aktiverKatalog()): { fertigkeit: string; quelle: string } | null {
  const g = mit(ms, feld), n = g && fertigkeitName(von(g)[feld], k);
  return g && n ? { fertigkeit: n, quelle: g.e.name } : null;
}
/** Ausweichen im Sattel: springt ab (Regel) oder bleibt oben (Meisterschaft); null: keine Regel geladen */
export function ausweichenZuPferd(ms: Gelernt[], k: Katalog | null = aktiverKatalog()): { springtAb: boolean; quelle: string } | null {
  const r = regel<boolean>('angriffe-von-reiter-und-reittier-aktive-abwehr-auf-dem-pferderuecken', 'ausweichen_springt_ab', k), g = mit(ms, 'ausweichen_ohne_absitzen');
  return g ? { springtAb: false, quelle: g.e.name } : r ? { springtAb: true, quelle: r.quelle } : null;
}
interface Bewegung { aufsitzen_ticks: number; sprinten: { fertigkeit: string; schwierigkeit: number } }
const bewegung = (k: Katalog | null) => regel<Bewegung>('bewegungen-zu-pferd', 'bewegung', k);
/** Auf- oder Absteigen */
export function aufsitzen(ms: Gelernt[], k: Katalog | null = aktiverKatalog()): { ticks: number; quelle: string } | null {
  const r = bewegung(k), g = mit(ms, 'aufsitzen_ticks');
  return g ? { ticks: von(g).aufsitzen_ticks!, quelle: g.e.name } : r ? { ticks: r.wert.aufsitzen_ticks, quelle: r.quelle } : null;
}
/** Geschwindigkeit des Reittiers für Laufen und Sprinten, mit der Probe beim Sprinten; null: zu Fuß oder unbekannt */
export function bewegungZuPferd(b: Beritten | undefined, k: Katalog | null = aktiverKatalog()): { gsw: number; sprinten: string } | null {
  const r = b?.gsw ? bewegung(k) : null;
  return r ? { gsw: b!.gsw!, sprinten: `Probe auf ${fertigkeitName(r.wert.sprinten.fertigkeit, k)} gegen ${r.wert.sprinten.schwierigkeit}; misslungen nur ${b!.gsw} m (${r.quelle}).` } : null;
}

// ---------------------------------------------------------------- Im Sattel bleiben
/** Probe, wenn Reiter oder Reittier eine Gesundheitsstufe verliert */
export function sattelprobe(schaden: number, k: Katalog | null = aktiverKatalog()): { fertigkeit: string; schwierigkeit: number; quelle: string } | null {
  const r = regel<{ fertigkeit: string; schwierigkeit: number }>('angriffe-von-reiter-und-reittier-schaden', 'sattelprobe', k), n = fertigkeitName(r?.wert.fertigkeit, k);
  return r && n ? { fertigkeit: n, schwierigkeit: r.wert.schwierigkeit + schaden, quelle: r.quelle } : null;
}
/** Stufe des Fallschadens beim Sturz vom Reittier */
export const sturz = (k: Katalog | null = aktiverKatalog()): { stufe: number; quelle: string } | null => { const r = regel<number>('bewegungen-zu-pferd-stuerze', 'sturz_stufe', k); return r && { stufe: r.wert, quelle: r.quelle }; };
/** Malus der Fußkämpfer im Nahkampf gegen den Reiter */
export const malusGegenReiter = (ms: Gelernt[]): { wert: number; quelle: string } | null => { const g = mit(ms, 'nahkampf_gegen_malus'); return g ? { wert: von(g).nahkampf_gegen_malus!, quelle: g.e.name } : null; };
