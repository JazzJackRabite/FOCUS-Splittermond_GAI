/**
 * Modifikatoren für Angriffe je nach Lage, aus dem GRW-Paket (GRW S. 161–162, 170–171):
 * Kampfpositionen (Tabelle S. 170), Taktischer Vorteil, Überzahl, Lücke suchen, Zielen, Deckung, Kampfgetümmel.
 * Ohne Paket gibt es keine Situationsmodifikatoren (keine Zahlen im Code).
 */
import type { Katalog } from './katalog';
import { aktiverKatalog, meisterschaftId } from './bruecke';

export type Angriffsart = 'nahkampf' | 'fernkampf';

export interface Kampfposition { position: string; angriff: 'nahkampf' | 'fernkampf' | 'armbrust' | 'beide'; eigene: number; gegnerisch: number }

export interface Kampfsituationen {
  taktischerVorteil?: { bonus: number };
  ueberzahl?: { bonusJeKaempfer: number; hoechstens: number };
  lueckeSuchen?: { ticks: number; bonus: number; hoechstens: number };
  zielen?: { ticks: number; bonus: number; hoechstens: number };
  deckung?: { leicht: number; schwer: number };
  reichweite?: { egJeGrundreichweite: number; hoechstensEg: number };
  kampfgetuemmel?: { malus: number };
  positionen: Kampfposition[];
  quellen: Record<string, string>;
}

const IDS = {
  positionen: 'grw:regel:kampf-regeln:kampfpositionen',
  vorteil: 'grw:regel:kampf-regeln:taktischer-vorteil',
  ueberzahl: 'grw:regel:kampf-regeln:ueberzahl',
  fern: 'grw:regel:kampf-regeln:fernkampfhandlungen',
  nah: 'grw:regel:kampf-regeln:nahkampfhandlungen',
};

const CACHE = new WeakMap<Katalog, Kampfsituationen>();
const seite = (k: Katalog, id: string) => { const s = k.get(id)?.quelle.buch_seiten ?? []; return s.length ? `GRW S. ${s.length > 1 ? `${s[0]}–${s[s.length - 1]}` : s[0]}` : ''; };

export function kampfsituationen(k: Katalog | null = aktiverKatalog()): Kampfsituationen {
  if (!k) return { positionen: [], quellen: {} };
  if (CACHE.has(k)) return CACHE.get(k)!;
  const ks = (id: string) => k.get(id)?.daten.kampfsituationen ?? {};
  const v = ks(IDS.vorteil).taktischer_vorteil, u = ks(IDS.ueberzahl).ueberzahl;
  const f = ks(IDS.fern), n = ks(IDS.nah);
  const r: Kampfsituationen = {
    taktischerVorteil: v ? { bonus: v.bonus } : undefined,
    ueberzahl: u ? { bonusJeKaempfer: u.bonus_je_kaempfer, hoechstens: u.hoechstens } : undefined,
    lueckeSuchen: n.luecke_suchen ? { ticks: n.luecke_suchen.ticks, bonus: n.luecke_suchen.bonus, hoechstens: n.luecke_suchen.hoechstens } : undefined,
    zielen: f.zielen ? { ticks: f.zielen.ticks, bonus: f.zielen.bonus, hoechstens: f.zielen.hoechstens } : undefined,
    deckung: f.deckung ? { leicht: f.deckung.leicht.zusaetzliche_eg, schwer: f.deckung.schwer.zusaetzliche_eg } : undefined,
    reichweite: f.reichweite ? { egJeGrundreichweite: f.reichweite.eg_je_grundreichweite, hoechstensEg: f.reichweite.hoechstens_eg } : undefined,
    kampfgetuemmel: f.kampfgetuemmel ? { malus: f.kampfgetuemmel.malus } : undefined,
    positionen: (k.get(IDS.positionen)?.daten.kampfpositionen ?? []) as Kampfposition[],
    quellen: { positionen: seite(k, IDS.positionen), vorteil: seite(k, IDS.vorteil), ueberzahl: seite(k, IDS.ueberzahl), fern: seite(k, IDS.fern), nah: seite(k, IDS.nah) },
  };
  CACHE.set(k, r);
  return r;
}

/**
 * Fernkampf über die Reichweite hinaus (GRW S. 162): je angefangene Erhöhung um die Grundreichweite
 * kostet der Treffer EG; weiter als bis zur Höchstzahl EG reicht die Waffe nicht.
 * Ohne Paketregel oder ohne lesbare Reichweite: 0 EG.
 */
export function reichweitenEg(entfernung: number, grundreichweite: number, regel: Kampfsituationen['reichweite']): { eg: number; zuWeit: boolean } {
  if (!regel || !(grundreichweite > 0) || !(entfernung > grundreichweite)) return { eg: 0, zuWeit: false };
  const eg = reichweitenStufen(entfernung, grundreichweite) * regel.egJeGrundreichweite;
  return { eg, zuWeit: eg > regel.hoechstensEg };
}

/** Reichweitenkategorien über der Grundreichweite (0 innerhalb) */
export function reichweitenStufen(entfernung: number, grundreichweite: number): number {
  return grundreichweite > 0 && entfernung > grundreichweite ? Math.ceil(entfernung / grundreichweite) - 1 : 0;
}

/** Grundreichweite einer Waffe in Metern aus der Angabe („35“, „35 m“) */
export function grundreichweiteVon(range: string | number | undefined): number {
  const m = String(range ?? '').match(/\d+(?:[.,]\d+)?/);
  return m ? Number(m[0].replace(',', '.')) : 0;
}

/** Namen der Positionen in der Reihenfolge der Tabelle */
export function positionsNamen(k: Katalog | null = aktiverKatalog()): string[] {
  return [...new Set(kampfsituationen(k).positionen.map((p) => p.position))];
}

/**
 * Modifikator aus einer Position. `rolle` „eigene“: Position des Angreifers; „gegnerisch“: Position des Ziels.
 * Eine Zeile für eine bestimmte Waffe (Tabelle: „Armbrust“) gilt, wenn der Waffenname dieses Wort enthält.
 */
export function positionsModifikator(position: string, art: Angriffsart, rolle: 'eigene' | 'gegnerisch', waffenName = '', k: Katalog | null = aktiverKatalog()): number {
  const zeilen = kampfsituationen(k).positionen.filter((p) => p.position === position);
  const waffe = waffenName.toLowerCase();
  const spezifisch = zeilen.find((p) => p.angriff !== 'nahkampf' && p.angriff !== 'fernkampf' && p.angriff !== 'beide' && waffe.includes(p.angriff));
  const z = (art === 'fernkampf' ? spezifisch : undefined) ?? zeilen.find((p) => p.angriff === art) ?? zeilen.find((p) => p.angriff === 'beide');
  return z ? z[rolle] : 0;
}

/**
 * Modifikatoren einer Kampfposition als Text aus der Tabelle des Pakets (GRW S. 170), z. B. für Liegend:
 * „eigene Angriffe: Nahkampf −6, Fernkampf −6 (Armbrust ±0); Angriffe gegen ihn: Nahkampf +6, Fernkampf −6“.
 */
export function positionsText(position: string, k: Katalog | null = aktiverKatalog()): string {
  const zeilen = kampfsituationen(k).positionen.filter((p) => p.position === position);
  if (!zeilen.length) return '';
  const zahl = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');
  const name = (a: string) => (a === 'nahkampf' ? 'Nahkampf' : a === 'fernkampf' ? 'Fernkampf' : a === 'beide' ? 'alle Angriffe' : a.charAt(0).toUpperCase() + a.slice(1));
  const teil = (rolle: 'eigene' | 'gegnerisch') => {
    const reihe = ['nahkampf', 'fernkampf', 'beide'];
    const allg = zeilen.filter((z) => reihe.includes(z.angriff)).sort((x, y) => reihe.indexOf(x.angriff) - reihe.indexOf(y.angriff));
    const sonder = zeilen.filter((z) => !['nahkampf', 'fernkampf', 'beide'].includes(z.angriff) && z[rolle] !== (allg.find((x) => x.angriff === 'fernkampf')?.[rolle] ?? 0));
    const t = allg.map((z) => `${name(z.angriff)} ${zahl(z[rolle])}`).join(', ');
    return t + (sonder.length ? ` (${sonder.map((z) => `${name(z.angriff)} ${zahl(z[rolle])}`).join(', ')})` : '');
  };
  return `eigene Angriffe: ${teil('eigene')}; Angriffe gegen ihn: ${teil('gegnerisch')}`;
}

/** Bonus aus Lücke suchen bzw. Zielen für aufgewendete Ticks */
export function vorbereitungsBonus(ticks: number, art: Angriffsart, k: Katalog | null = aktiverKatalog()): number {
  const s = kampfsituationen(k); const r = art === 'fernkampf' ? s.zielen : s.lueckeSuchen;
  if (!r || ticks <= 0) return 0;
  return Math.min(r.hoechstens, Math.floor(ticks / r.ticks) * r.bonus);
}

export type GelernteMeisterschaft = { name: string; skill?: string; regelId?: string };
/**
 * Hat der Charakter in der Waffenfertigkeit eine Meisterschaft, die den Modifikator einer Situation entfallen lässt
 * (z. B. Scharfschütze: Kampfgetümmel)? Meisterschaften als Liste (mit `skill`) oder nach Fertigkeit gruppiert.
 */
export function ignoriertSituation(situation: string, masteries: GelernteMeisterschaft[] | Record<string, GelernteMeisterschaft[]> | undefined, waffenFertigkeit: string, k: Katalog | null = aktiverKatalog()): string | null {
  if (!k || !masteries) return null;
  const liste = Array.isArray(masteries) ? masteries.filter((m) => !m.skill || m.skill === waffenFertigkeit) : (masteries[waffenFertigkeit] ?? []);
  for (const m of liste) {
    const id = meisterschaftId(k, m.name, waffenFertigkeit, m.regelId);
    const e = id ? k.get(id) : undefined;
    if (e?.daten.ignoriert_situation?.situation === situation) return e.name;
  }
  return null;
}


const zeichen = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');
const artName = (a: string) => (a === 'nahkampf' ? 'Nahkampf' : a === 'fernkampf' ? 'Fernkampf' : a === 'beide' ? 'Nah- und Fernkampf' : a.charAt(0).toUpperCase() + a.slice(1));

/**
 * Wirkung einer Position in Worten, aus der Tabelle im Paket (GRW S. 170):
 * `eigene` – Modifikatoren der eigenen Angriffe, `gegnerisch` – Modifikatoren für Angriffe gegen die Person.
 * Leere Zeichenkette, wenn die Position nicht im Paket steht.
 */
export function positionsBeschreibung(position: string, rolle: 'eigene' | 'gegnerisch', k: Katalog | null = aktiverKatalog()): string {
  const zeilen = kampfsituationen(k).positionen.filter((p) => p.position === position);
  if (!zeilen.length) return '';
  // allgemeine Zeilen zuerst, Zeilen für eine bestimmte Waffe (Armbrust) danach in Klammern
  const RANG = ['nahkampf', 'fernkampf', 'beide'];
  const allg = zeilen.filter((p) => RANG.includes(p.angriff)).sort((a, b) => RANG.indexOf(a.angriff) - RANG.indexOf(b.angriff));
  const bes = zeilen.filter((p) => !['nahkampf', 'fernkampf', 'beide'].includes(p.angriff));
  const teile = allg.map((p) => `${artName(p.angriff)} ${zeichen(p[rolle])}`);
  for (const p of bes) teile.push(`mit ${artName(p.angriff)} ${zeichen(p[rolle])}`);
  return teile.join(', ');
}

/** Quelle der Tabelle der Kampfpositionen, z. B. „GRW S. 170“ */
export function positionsQuelle(k: Katalog | null = aktiverKatalog()): string {
  return kampfsituationen(k).quellen.positionen ?? '';
}

// ---------------------------------------------------------------- Sonderlagen ohne Tickleiste (GRW S. 164–171, 199)
const SONDER = {
  abwehr: 'grw:regel:kampf-regeln:verteidigungshandlungen',
  falscheHand: 'grw:regel:kampf-regeln:kampf-mit-der-falschen-hand-zwei-haenden',
  zweihaendig: 'grw:regel:kampf-regeln:kampf-mit-zweihaendigen-waffen',
  wasser: 'grw:regel:kampf-regeln:kampf-und-handlungen-im-wasser',
  unterbrechen: 'grw:regel:kampf-regeln:kontinuierliche-aktionen-abbrechen-unterbrechen',
  koloss: 'grw:regel:kampf-regeln:kampf-gegen-kolosse',
  verzoegern: 'grw:regel:magie-regeln:zauber-verzoegern',
  licht: 'grw:regel:kampf-regeln:lichtverhaeltnisse',
} as const;

export interface Sonderlagen {
  umklammerung?: { fertigkeiten: string[]; zustand: string };
  falscheHand?: { wgs: number; aufgehobenDurch?: string };
  zweihaendig?: { merkmal: string; keinSchild: boolean };
  wasser?: { huefthoch: number; unterWasser: number; attribute: string[]; ausser: string };
  unterbrechen?: { fertigkeit: string; grund: number };
  koloss?: { ueberzahlWieStufe: boolean };
  verzoegern?: { hoechstensTicks: number; meisterschaft?: string };
  licht?: { stufen: { name: string; stufe: number; modifikator: number }[]; quellen: { name: string; stufe_aenderung?: number; reichweite_m?: number; nach_zauber?: boolean }[]; hindernis: number[] };
  quellen: Record<string, string>;
}

export function sonderlagen(k: Katalog | null = aktiverKatalog()): Sonderlagen {
  if (!k) return { quellen: {} };
  const ks = (id: string) => k.get(id)?.daten.kampfsituationen ?? {};
  const u = ks(SONDER.abwehr).umklammerung_befreien, f = ks(SONDER.falscheHand).falsche_hand, z = ks(SONDER.zweihaendig).zweihaendig;
  const w = ks(SONDER.wasser).wasser, un = ks(SONDER.unterbrechen).unterbrechen, ko = ks(SONDER.koloss).koloss, v = ks(SONDER.verzoegern).zauber_verzoegern;
  const l = k.get(SONDER.licht)?.daten.strukturiert;
  return {
    umklammerung: u ? { fertigkeiten: u.fertigkeiten, zustand: u.zustand } : undefined,
    falscheHand: f ? { wgs: f.wgs, aufgehobenDurch: f.aufgehoben_durch } : undefined,
    zweihaendig: z ? { merkmal: z.merkmal, keinSchild: !!z.kein_schild } : undefined,
    wasser: w ? { huefthoch: w.huefthoch.malus, unterWasser: w.unter_wasser.malus, attribute: (w.attribute as string[]).map((a) => a.replace('Ä', 'A')), ausser: w.ausser } : undefined,
    unterbrechen: un ? { fertigkeit: un.fertigkeit, grund: un.schwierigkeit_grund } : undefined,
    koloss: ko ? { ueberzahlWieStufe: !!ko.ueberzahl_wie_stufe } : undefined,
    verzoegern: v ? { hoechstensTicks: v.hoechstens_ticks, meisterschaft: v.meisterschaft } : undefined,
    licht: Array.isArray(l?.stufen) ? { stufen: l.stufen, quellen: l.lichtquellen ?? [], hindernis: l.sichthindernis_stufen ?? [] } : undefined,
    quellen: Object.fromEntries(Object.entries(SONDER).map(([n, id]) => [n, seite(k, id)])),
  };
}

/** Umgebung im Spielzustand: Lichtstufe (1 = Tageslicht), Lichtquelle, Sichthindernis, Wasser */
export interface Umgebung { licht?: number; lichtquelle?: string; hindernis?: number; wasser?: 'huefthoch' | 'unter_wasser'; gelaende?: 'schwierig' | 'sehr_schwierig'; /** Zone einer Überlandreise (GRW S. 154) */ zone?: string }

/** wirksame Lichtstufe: Grundstufe + Sichthindernis, die stärkste Lichtquelle senkt sie (nicht unter Stufe 1) */
export function wirksameLichtstufe(u: Umgebung, k: Katalog | null = aktiverKatalog(),
  verbesserung?: { stufen: number; nichtAbStufe: number; /** Stufen besser auch in Finsternis (Nachtsicht) */ immer?: number } | null): { stufe: number; name: string; modifikator: number } | null {
  const l = sonderlagen(k).licht;
  if (!l || !u.licht) return null;
  const q = l.quellen.find((x) => x.name === u.lichtquelle);
  const min = Math.min(...l.stufen.map((s) => s.stufe)), max = Math.max(...l.stufen.map((s) => s.stufe));
  let n = Math.max(min, Math.min(max, u.licht + (u.hindernis ?? 0) + (q?.stufe_aenderung ?? 0)));
  // Dämmersicht u. ä.: Stufen besser, nicht in Finsternis (Feld der Stärke, GRW S. 72)
  if (verbesserung && n < verbesserung.nichtAbStufe) n -= verbesserung.stufen;
  n = Math.max(min, n - (verbesserung?.immer ?? 0));
  const s = l.stufen.find((x) => x.stufe === n);
  return s ? { stufe: s.stufe, name: s.name, modifikator: s.modifikator } : null;
}

/** Malus im Wasser für eine Fertigkeit mit diesen Attributen (Schwimmen ausgenommen) */
export function wassermalus(u: Umgebung, fertigkeit: string, attribute: string[] | null | undefined, k: Katalog | null = aktiverKatalog()): number {
  const w = sonderlagen(k).wasser;
  if (!w || !u.wasser || fertigkeit === w.ausser || !attribute?.some((a) => w.attribute.includes(a))) return 0;
  return -(u.wasser === 'huefthoch' ? w.huefthoch : w.unterWasser);
}

/** Schwierigkeit, eine kontinuierliche Aktion nach erlittenem Schaden fortzusetzen (GRW S. 167) */
export function unterbrechenSchwierigkeit(schaden: number, k: Katalog | null = aktiverKatalog()): { fertigkeit: string; schwierigkeit: number } | null {
  const u = sonderlagen(k).unterbrechen;
  return u ? { fertigkeit: u.fertigkeit, schwierigkeit: u.grund + schaden } : null;
}

/**
 * WGS-Aufschlag mit der falschen Hand oder als zweite Waffe (GRW S. 171); entfällt mit der Meisterschaft aus dem Paket
 * (Kampf mit zwei Waffen) in der Kampffertigkeit der Waffe.
 */
export function falscheHandAufschlag(masteries: Record<string, GelernteMeisterschaft[]> | undefined, waffenFertigkeit: string, k: Katalog | null = aktiverKatalog()):
  { wgs: number; aufgehobenDurch: string | null } | null {
  const f = sonderlagen(k).falscheHand;
  if (!f || !k) return null;
  const m = f.aufgehobenDurch ? (masteries?.[waffenFertigkeit] ?? []).find((x) => meisterschaftId(k, x.name, waffenFertigkeit, x.regelId) === f.aufgehobenDurch) : undefined;
  return { wgs: m ? 0 : f.wgs, aufgehobenDurch: m ? (k.get(f.aufgehobenDurch!)?.name ?? m.name) : null };
}

/** Hat die Waffe das Merkmal Zweihändig (Name des Merkmals aus dem Paket)? Dann kein Schild und nicht einhändig (GRW S. 171). */
export function istZweihaendig(merkmale: string | undefined, k: Katalog | null = aktiverKatalog()): boolean {
  const z = sonderlagen(k).zweihaendig;
  const name = z ? k?.get(z.merkmal)?.name : undefined;
  return !!name && !!merkmale && new RegExp(`(^|[,;\\s])${name}($|[,;\\s])`, 'i').test(merkmale);
}

/**
 * Grund, warum der Held diese Waffe nicht ziehen kann; null: geht. Höchstens zwei Hände: gezogene Waffen (zweihändige zählen
 * doppelt) und Schild; eine zweihändige Waffe und ein Schild schließen sich aus (GRW S. 171).
 */
export function ziehenGesperrt(waffe: { name: string; attributes?: string }, inventar: { type: string; equipped?: boolean; attributes?: string }[] = [], k: Katalog | null = aktiverKatalog()): string | null {
  const beide = istZweihaendig(waffe.attributes, k), an = inventar.filter((i) => i.equipped), quelle = sonderlagen(k).quellen.zweihaendig;
  if (beide && an.some((i) => i.type === 'shield')) return `${waffe.name} ist zweihändig: erst den Schild ablegen (${quelle}).`;
  const belegt = an.reduce((n, i) => n + (i.type === 'shield' ? 1 : i.type === 'weapon' ? (istZweihaendig(i.attributes, k) ? 2 : 1) : 0), 0);
  return belegt + (beide ? 2 : 1) > 2 ? `Beide Hände sind belegt: erst eine Waffe wegstecken oder den Schild ablegen (${quelle}).` : null;
}
