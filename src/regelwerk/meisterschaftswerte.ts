/**
 * Meisterschaften, die eine Rechengröße des Werkzeugs ändern (GRW S. 95–137, 201–216): Zauberschaden, Grundreichweite, Kampfgetümmel
 * bei Zaubern, voller Schaden bei einem Manöver, Erfolgsgrade der Aktiven Abwehr, Heilkunde, Wasser, Reise, Suche nach Kräutern und Zutaten.
 * Alle Zahlen stehen im Paket (`strukturiert`, Datenseite Werkzeuge/regelpakete/meisterschaften_werte.py mit Belegsätzen).
 */
import type { Katalog } from './katalog';
import type { Eintrag } from './typen';
import { aktiverKatalog, fertigkeitId, idNachName } from './bruecke';
import { regelIdsErmitteln } from './ids';

const ALLGEMEIN = 'grw:meisterschaftsgruppe:allgemeine-magiemeisterschaften';

/** Meisterschaft des Helden mit der Fertigkeit, unter der sie gelernt ist */
export interface Gelernt { fertigkeit: string; e: Eintrag }
type MitMeisterschaften = Parameters<typeof regelIdsErmitteln>[1];

export function gelernteMeisterschaften(state: MitMeisterschaften | null | undefined, k: Katalog | null = aktiverKatalog()): Gelernt[] {
  if (!k || !state) return [];
  const raus: Gelernt[] = []; const da = new Set<string>();
  for (const [key, id] of Object.entries(regelIdsErmitteln(k, state).meisterschaften)) {
    const e = k.get(id); const fertigkeit = key.split('|')[0];
    if (e && !da.has(`${fertigkeit}|${id}`)) { da.add(`${fertigkeit}|${id}`); raus.push({ fertigkeit, e }); }
  }
  return raus;
}

/** Regeltext einer gelernten Meisterschaft, zum Nachlesen beim Ausführen */
export const meisterschaftstext = (ms: Gelernt[], name: string): string | null => { const t = ms.find((g) => g.e.name === name)?.e.daten.beschreibung; return typeof t === 'string' && t ? t : null; };

const feld = <T,>(e: Eintrag, name: string): T | undefined => (e.daten.strukturiert as Record<string, T> | undefined)?.[name];
/** gilt für Zauber dieser Schule: Meisterschaft der Schule selbst oder allgemeine Magiemeisterschaft, die in ihr gelernt ist */
const fuerSchule = (g: Gelernt, schule: string, k: Katalog) =>
  g.e.daten.fertigkeit === ALLGEMEIN ? g.fertigkeit === schule : g.e.daten.fertigkeit === fertigkeitId(k, schule);

/** Ist diese Meisterschaft für Zauber der Schule gelernt? */
export const hatFuerSchule = (ms: Gelernt[], id: string, schule: string, k: Katalog | null = aktiverKatalog()): boolean => !!k && ms.some((g) => g.e.id === id && fuerSchule(g, schule, k));

/** Texte von Meisterschaften, die ein Manöver mit Waffen dieser Fertigkeit ändern (Sturmlauf, Kettenfesseln …) */
export function manoeverZusaetze(ms: Gelernt[], manoeverId: string | undefined, fertigkeit: string): { name: string; text: string }[] {
  if (!manoeverId) return [];
  return ms.filter((g) => g.fertigkeit === fertigkeit || g.e.daten.fertigkeit_name === fertigkeit).flatMap((g) => {
    const z = feld<{ manoever?: string[]; text?: string }>(g.e, 'zu_manoever');
    return z?.text && z.manoever?.includes(manoeverId) ? [{ name: g.e.name, text: z.text }] : [];
  });
}

/** Meisterschaft, mit der die erste Erhöhung der Grundreichweite keinen Erfolgsgrad kostet (Waffen dieser Fertigkeit) */
export const ersteReichweiteFrei = (ms: Gelernt[], fertigkeit: string): string | null =>
  ms.find((g) => (g.fertigkeit === fertigkeit || g.e.daten.fertigkeit_name === fertigkeit) && feld<boolean>(g.e, 'reichweite_erste_frei'))?.e.name ?? null;

/** Fallschaden: Stufen weniger */
export const fallschadenWeniger = (ms: Gelernt[]): MitQuellen => summe(ms.flatMap((g) => {
  const n = feld<number>(g.e, 'fallschaden_stufen_weniger'); return typeof n === 'number' ? [{ wert: n, quelle: g.e.name }] : [];
}));

/** Lichtverhältnisse: Stufen besser (Nachtsicht), ohne Grenze */
export const lichtBesser = (ms: Gelernt[]): MitQuellen => summe(ms.flatMap((g) => {
  const n = feld<number>(g.e, 'licht_stufen_besser'); return typeof n === 'number' ? [{ wert: n, quelle: g.e.name }] : [];
}));

export interface MitQuellen { wert: number; quellen: string[] }
const summe = (l: { wert: number; quelle: string }[]): MitQuellen => ({ wert: l.reduce((s, x) => s + x.wert, 0), quellen: l.map((x) => x.quelle) });

/** Zusätzlicher Schaden der Zauber einer Schule, auf den Typus des Zaubers beschränkt (Flammenherz, Herz des Zerstörers) */
export function zauberschadenPlus(ms: Gelernt[], schule: string, typen: string[] | undefined, k: Katalog | null = aktiverKatalog()): MitQuellen {
  if (!k) return { wert: 0, quellen: [] };
  return summe(ms.filter((g) => fuerSchule(g, schule, k)).flatMap((g) => {
    const z = feld<{ wert: number; typus?: string }>(g.e, 'zauberschaden_plus');
    return z && typeof z.wert === 'number' && (!z.typus || typen?.includes(z.typus)) ? [{ wert: z.wert, quelle: g.e.name }] : [];
  }));
}

/** höchster Faktor eines Feldes unter den Meisterschaften, die für Zauber dieser Schule gelten */
function schulFaktor(name: string, ms: Gelernt[], schule: string, k: Katalog | null): { faktor: number; quelle: string | null } {
  let faktor = 1; let quelle: string | null = null;
  if (k) for (const g of ms.filter((x) => fuerSchule(x, schule, k))) {
    const f = feld<number>(g.e, name);
    if (typeof f === 'number' && f > faktor) { faktor = f; quelle = g.e.name; }
  }
  return { faktor, quelle };
}
/** Faktor auf die Grundreichweite der Zauber einer Schule (Fernzauberer) */
export const reichweiteFaktor = (ms: Gelernt[], schule: string, k: Katalog | null = aktiverKatalog()) => schulFaktor('reichweite_faktor', ms, schule, k);
/** Faktor auf die Grund-Wirkungsdauer der Zauber einer Schule */
export const wirkungsdauerFaktor = (ms: Gelernt[], schule: string, k: Katalog | null = aktiverKatalog()) => schulFaktor('wirkungsdauer_faktor', ms, schule, k);
/** Faktor auf die Wirkungsweite kanalisierter Zauber einer Schule */
export const wirkungsweiteFaktor = (ms: Gelernt[], schule: string, k: Katalog | null = aktiverKatalog()) => schulFaktor('wirkungsweite_faktor', ms, schule, k);

const EINZAHL: Record<string, string> = { Stunden: 'Stunde', Minuten: 'Minute', Sekunden: 'Sekunde', Wochen: 'Woche', Tage: 'Tag', Monate: 'Monat', Jahre: 'Jahr', Ticks: 'Tick' };
const MEHRZAHL: Record<string, string> = { Stunde: 'Stunden', Minute: 'Minuten', Sekunde: 'Sekunden', Woche: 'Wochen', Tag: 'Tage', Monat: 'Monate', Jahr: 'Jahre', Tick: 'Ticks' };
/**
 * „60 Ticks“ × 2 → „120 Ticks“, „1 Stunde“ × 2 → „2 Stunden“; Angaben ohne Zahl („kanalisiert“) bleiben. Halbiert: Ticks kaufmännisch
 * gerundet (GRW S. 11) und mindestens 1, größere Einheiten genau („2,5 Minuten“, „30 Sekunden“).
 */
export function dauerMal(dauer: string | undefined, faktor: number): string | undefined {
  // „2 Minuten und 6 Ticks“ (zauberdauerAnpassen): beide Teile
  const [vorn, hinten] = (dauer ?? '').split(' und ');
  if (hinten && /^\d+ Ticks?$/.test(hinten)) return `${dauerMal(vorn, faktor)} und ${dauerMal(hinten, faktor)}`;
  const m = (dauer ?? '').match(/^(\d+)(\s*)([A-Za-zÄÖÜäöüß]+)(.*)$/);
  if (!m || faktor === 1) return dauer;
  const roh = Number(m[1]) * faktor;
  if (/^Minuten?$/.test(m[3]) && roh < 1) return `${Math.round(roh * 60)} Sekunden`;
  const n = /^Ticks?$/.test(m[3]) ? Math.max(1, Math.trunc(roh + 0.5)) : roh;
  return `${String(n).replace('.', ',')}${m[2]}${(n === 1 ? EINZAHL : MEHRZAHL)[m[3]] ?? m[3]}${m[4]}`;
}

/** Verzehrte Fokuspunkte weniger bei den Zusatzkosten der Verstärkung (Zauber der Schule) */
export function verstaerkungVerzehrtWeniger(ms: Gelernt[], schule: string, k: Katalog | null = aktiverKatalog()): MitQuellen {
  return summe(ms.filter((g) => k && fuerSchule(g, schule, k)).flatMap((g) => { const n = feld<number>(g.e, 'verstaerkung_verzehrt_weniger'); return typeof n === 'number' ? [{ wert: n, quelle: g.e.name }] : []; }));
}

/** Längere Zauberdauer gegen zusätzliche Erfolgsgrade bei gelungener Probe, nach Wahl vor dem Wurf */
export function zeitLassen(ms: Gelernt[], schule: string, k: Katalog | null = aktiverKatalog()): { faktor: number; eg: number; quelle: string } | null {
  for (const g of ms) {
    const z = feld<{ zauberdauer_faktor: number; eg: number }>(g.e, 'zeit_lassen');
    if (z && k && fuerSchule(g, schule, k)) return { faktor: z.zauberdauer_faktor, eg: z.eg, quelle: g.e.name };
  }
  return null;
}

export interface Zauberdauerregel {
  /** Faktor auf die Zauberdauer (Zauber eines Typus) */
  faktor: number; faktorQuelle: string | null;
  /** nach Wahl statt der Zauberdauer: Ticks je Zaubergrad (nur Zauber der genannten Art) */
  jeGrad: { ticks: number; quelle: string } | null;
}
/** Meisterschaften, die die Zauberdauer von Zaubern eines Typus halbieren oder nach dem Grad bemessen */
export function zauberdauerRegel(ms: Gelernt[], schule: string, zauber: { name: string; regelId?: string }, k: Katalog | null = aktiverKatalog()): Zauberdauerregel {
  const r: Zauberdauerregel = { faktor: 1, faktorQuelle: null, jeGrad: null };
  const z = k?.get(idNachName(k, 'zauber', zauber.name, zauber.regelId) ?? '')?.daten as { typus?: string[]; art?: string } | undefined;
  if (!k || !z) return r;
  for (const g of ms.filter((x) => fuerSchule(x, schule, k))) {
    const f = feld<{ faktor: number; typus?: string }>(g.e, 'zauberdauer_faktor');
    if (f && (!f.typus || z.typus?.includes(f.typus)) && f.faktor < r.faktor) { r.faktor = f.faktor; r.faktorQuelle = g.e.name; }
    const j = feld<{ ticks: number; typus?: string; nur_art?: string }>(g.e, 'zauberdauer_je_grad');
    if (j && (!j.typus || z.typus?.includes(j.typus)) && (!j.nur_art || z.art === j.nur_art)) r.jeGrad = { ticks: j.ticks, quelle: g.e.name };
  }
  return r;
}

/** Meisterschaft, mit der das Auslösen von Zaubern der Schule weder durch Tick-Zuschlag noch durch Zustände länger dauert */
export const ausloesenUnverlangsamt = (ms: Gelernt[], schule: string, k: Katalog | null = aktiverKatalog()): string | null =>
  ms.find((g) => k && fuerSchule(g, schule, k) && feld<boolean>(g.e, 'ausloesen_ohne_verlangsamung'))?.e.name ?? null;

/** Zusätzlicher Schaden einer Aufladung je Mal: Würfel (nur bei einem Ziel) und Punkte je Zaubergrad */
export function aufladungSchaden(id: string, grad: number, k: Katalog | null = aktiverKatalog()): { wuerfel: number; seiten: number; fest: number } | null {
  const s = (k?.get(id)?.daten.strukturiert?.aufladung as { schaden?: { wuerfel: string; je_grad: number } } | undefined)?.schaden;
  const w = s && /^(\d+)W(\d+)$/.exec(s.wuerfel);
  return s && w ? { wuerfel: Number(w[1]), seiten: Number(w[2]), fest: s.je_grad * grad } : null;
}

/** Meisterschaft, mit der eine Reaktion die Vorbereitung nicht abbricht: für vorbereitete Zauber bzw. bei einer bestimmten Aktiven Abwehr */
export function vorbereitungBleibt(ms: Gelernt[], art: 'zauber' | 'waffe' | 'handlung', abwehr?: string): string | null {
  return ms.find((g) => {
    const b = feld<{ art: string; abwehr?: string }>(g.e, 'vorbereitung_bleibt');
    return !!b && (b.art === 'alle' || b.art === art) && (!b.abwehr || b.abwehr === abwehr);
  })?.e.name ?? null;
}

/** Zusätzlicher erschöpfter Fokus für mehr Heilung je Zaubergrad, nach Wahl (nur Zauber des genannten Typus) */
export function heilungJeGrad(ms: Gelernt[], schule: string, grad: number, typen: string[] | undefined, k: Katalog | null = aktiverKatalog()): { erschoepft: number; lp: number; quelle: string } | null {
  for (const g of ms) {
    const h = feld<{ erschoepft: number; lp_je_grad: number; grad_weniger: number; typus?: string }>(g.e, 'heilung_je_grad');
    if (!h || !k || !fuerSchule(g, schule, k) || (h.typus && !typen?.includes(h.typus))) continue;
    const lp = h.lp_je_grad * Math.max(0, grad - h.grad_weniger);
    if (lp > 0) return { erschoepft: h.erschoepft, lp, quelle: g.e.name };
  }
  return null;
}

/** Faktor auf die Grundreichweite von Fernkampfangriffen (alle Fernkampfwaffen) */
export function fernkampfReichweiteFaktor(ms: Gelernt[]): { faktor: number; quelle: string | null } {
  let faktor = 1; let quelle: string | null = null;
  for (const g of ms) { const f = feld<number>(g.e, 'fernkampf_reichweite_faktor'); if (typeof f === 'number' && f > faktor) { faktor = f; quelle = g.e.name; } }
  return { faktor, quelle };
}

/** „10 m“ × 2 → „20 m“; Angaben ohne Meterzahl (Berührung, Zauberer) bleiben */
export function reichweiteMal(reichweite: string | undefined, faktor: number): string | undefined {
  const m = (reichweite ?? '').match(/^(\d+)(\s*(?:m|Meter|km)\b.*)$/i);
  return m && faktor !== 1 ? `${Number(m[1]) * faktor}${m[2]}` : reichweite;
}

/** Meisterschaft, mit der ein Zauber dieser Schule den Malus fürs Kampfgetümmel nicht hat (Feld `ignoriert_situation` mit `bei`: „zauber“) */
export function getuemmelBeiZauber(ms: Gelernt[], schule: string, k: Katalog | null = aktiverKatalog()): string | null {
  for (const g of ms) {
    const i = g.e.daten.ignoriert_situation as { situation?: string; bei?: string; nur_schule?: boolean } | undefined;
    if (i?.situation === 'kampfgetuemmel' && i.bei === 'zauber' && (!i.nur_schule || (k && fuerSchule(g, schule, k)))) return g.e.name;
  }
  return null;
}

/** ohne Formel zaubern: Malus halbiert (Zauber der Schule) */
export function ohneFormelHalb(ms: Gelernt[], schule: string, k: Katalog | null = aktiverKatalog()): string | null {
  return (k && ms.find((g) => feld<boolean>(g.e, 'ohne_formel_halb') && fuerSchule(g, schule, k))?.e.name) || null;
}

/** Zauberproben: Wundabzug nur wie so viele Gesundheitsstufen darüber (Stählerne Konzentration) */
export function zauberWundabzugStufen(ms: Gelernt[]): { stufen: number; quelle: string | null } {
  const g = ms.find((x) => typeof feld<number>(x.e, 'zauber_wundabzug_stufen_weniger') === 'number');
  return { stufen: g ? feld<number>(g.e, 'zauber_wundabzug_stufen_weniger')! : 0, quelle: g?.e.name ?? null };
}

/** Heilzauber, die einmalig Lebenspunkte zurückgeben: zusätzliche Punkte (Zauber der Schule) */
export function heilzauberPlus(ms: Gelernt[], schule: string, k: Katalog | null = aktiverKatalog()): MitQuellen {
  if (!k) return { wert: 0, quellen: [] };
  return summe(ms.filter((g) => fuerSchule(g, schule, k)).flatMap((g) => { const w = feld<number>(g.e, 'heilzauber_plus'); return typeof w === 'number' ? [{ wert: w, quelle: g.e.name }] : []; }));
}

/** Waffenlos nach Wahl echter Schaden (Tödlicher Schaden) – neben der Stärke mit demselben Feld */
export function waffenlosEchterSchaden(ms: Gelernt[]): string[] {
  return ms.filter((g) => feld<boolean>(g.e, 'waffenlos_echter_schaden')).map((g) => g.e.name);
}

/** Manöver, die mit einer Meisterschaft der Waffenfertigkeit vollen statt halben Schaden machen (Verbessertes Umreißen) */
export function vollerSchadenBei(ms: Gelernt[], fertigkeit: string): Map<string, string> {
  const raus = new Map<string, string>();
  for (const g of ms) if (g.fertigkeit === fertigkeit) for (const id of feld<string[]>(g.e, 'voller_schaden_bei') ?? []) raus.set(id, g.e.name);
  return raus;
}

/**
 * Zusätzliche Erfolgsgrade bei gelungener Aktiver Abwehr (Antäuschen I–III): es gilt die höchste Stufe, deren Grenze die
 * angelegte Ausrüstung einhält. Gerechnet wird mit den Werten der Ausrüstung selbst, ohne Senkungen durch Meisterschaften.
 */
export function abwehrErfolgsgrade(ms: Gelernt[], weg: 'ausweichen', ausruestung: { behinderung: number; ticks: number; angelegt: boolean }): { eg: number; quelle: string | null } {
  let eg = 0; let quelle: string | null = null;
  for (const g of ms) {
    const a = feld<{ weg: string; eg: number; behinderung_hoechstens?: number; tick_hoechstens?: number; ohne_ausruestung?: boolean }>(g.e, 'abwehr_eg');
    if (!a || a.weg !== weg || a.eg <= eg) continue;
    if (a.ohne_ausruestung && ausruestung.angelegt) continue;
    if (a.behinderung_hoechstens !== undefined && ausruestung.behinderung > a.behinderung_hoechstens) continue;
    if (a.tick_hoechstens !== undefined && ausruestung.ticks > a.tick_hoechstens) continue;
    eg = a.eg; quelle = g.e.name;
  }
  return { eg, quelle };
}

/** Werte des Heilers: weniger Schaden bei Misslingen, mehr Heilung in der nächsten Ruhephase, Zuschlag für andere Wesen entfällt */
export interface HeilerWerte { schadenWeniger: MitQuellen; ruhephasePlus: MitQuellen; andereWesen: { typus: string; quelle: string }[] }
export function heilerWerte(ms: Gelernt[]): HeilerWerte {
  const l = (f: string) => ms.flatMap((g) => { const w = feld<number>(g.e, f); return typeof w === 'number' ? [{ wert: w, quelle: `${g.e.name} (${g.fertigkeit})` }] : []; });
  return { schadenWeniger: summe(l('heilkunde_schaden_weniger')), ruhephasePlus: summe(l('heilung_ruhephase_plus')),
    andereWesen: ms.flatMap((g) => { const t = feld<string>(g.e, 'andere_wesen_ignorieren'); return typeof t === 'string' ? [{ typus: t, quelle: g.e.name }] : []; }) };
}
/** entfällt der Zuschlag für dieses Wesen? (Typen des Wesens; mit „alle“ für jedes) */
export function andereWesenEntfaellt(h: HeilerWerte, typen: string[]): string | null {
  return h.andereWesen.find((a) => a.typus === 'alle' || typen.some((t) => t.toLowerCase() === a.typus.toLowerCase()))?.quelle ?? null;
}

/** Malus im Wasser nach den Schwimmen-Meisterschaften (Angriff oder andere Handlung) */
export function wassermalusGesenkt(malus: number, lage: string | undefined, bei: 'probe' | 'angriff', ms: Gelernt[]): { malus: number; quelle: string | null } {
  for (const g of ms) {
    const w = feld<{ bei: string; unter_wasser_teiler: number; huefthoch: number }>(g.e, 'wasser_malus');
    if (!w || w.bei !== bei || !malus) continue;
    return { malus: lage === 'huefthoch' ? -Math.abs(w.huefthoch) || 0 : -Math.trunc(Math.abs(malus) / w.unter_wasser_teiler + 0.5), quelle: g.e.name };
  }
  return { malus, quelle: null };
}

/** Reisegeschwindigkeit in Prozent dazu, abseits ausgebauter Straßen (Wildnisläufer) */
export function reiseProzent(ms: Gelernt[]): MitQuellen {
  return summe(ms.flatMap((g) => { const w = feld<number>(g.e, 'reise_prozent'); return typeof w === 'number' ? [{ wert: w, quelle: g.e.name }] : []; }));
}

/** Suche nach Kräutern, Zutaten, Nahrung: Dauer je Probe, Haltbarkeit, Wirkung, Qualität der Zutaten */
export interface SammelWerte { stunden: number | null; haltbarFaktor: number; wirkungProzent: number; qualitaetTeiler: number; quellen: string[] }
export function sammelWerte(ms: Gelernt[], fertigkeit: string): SammelWerte {
  const r: SammelWerte = { stunden: null, haltbarFaktor: 1, wirkungProzent: 0, qualitaetTeiler: 1, quellen: [] };
  for (const g of ms) {
    const s = g.fertigkeit === fertigkeit ? feld<{ stunden?: number; haltbar_faktor?: number; wirkung_prozent?: number; zutaten_qualitaet_teiler?: number }>(g.e, 'sammelwerte') : undefined;
    if (!s) continue;
    if (s.stunden !== undefined) r.stunden = s.stunden;
    if (s.haltbar_faktor !== undefined) r.haltbarFaktor = s.haltbar_faktor;
    if (s.wirkung_prozent !== undefined) r.wirkungProzent = s.wirkung_prozent;
    if (s.zutaten_qualitaet_teiler !== undefined) r.qualitaetTeiler = s.zutaten_qualitaet_teiler;
    r.quellen.push(g.e.name);
  }
  return r;
}

/** Aktive Abwehr mit Handgemenge auch gegen bewaffnete Angriffe (Block, GRW S. 96) */
export function abwehrBewaffnet(ms: Gelernt[]): string | null {
  return ms.find((g) => feld<boolean>(g.e, 'abwehr_bewaffnet'))?.e.name ?? null;
}
