/**
 * Handlungen im Kampf, die der Editor ausführt (Stand 159): Bewegung mit Strecke und Teilstrecken, Haltung, Lösen aus dem Kampf,
 * Atemholen und Handgriffe (GRW S. 158–166). Angriff, Abwehr und Zauber haben eigene Module.
 * Datenseite: Werkzeuge/regelpakete/kernregeln.py (Block „Stand 159“, jeweils mit Belegsätzen). Ohne Paket: keine Handlungen.
 */
import { fertigkeitZuPferd } from './beritten';
import type { Katalog } from './katalog';
import { aktiverKatalog } from './bruecke';
import { quelleText } from './relikte';
import { KAMPFPOSITION_LIEGEND, zustand } from './zustaende';
import { liegtLautZustaenden } from './zustandswerte';
import type { Gelernt } from './meisterschaftswerte';
import { handlungFuer, handlungen, tickregeln, type Handlung, type TickKontext } from './tickkosten';
import type { InventoryItem, StatusCondition } from '../types';

const ID = {
  moeglichkeiten: 'grw:regel:kampf-regeln:handlungsmoeglichkeiten',
  bewegung: 'grw:regel:kampf-regeln:bewegungshandlungen',
  weitere: 'grw:regel:kampf-regeln:weitere-handlungen',
  langeWaffe: 'grw:merkmal:lange-waffe',
} as const;
const st = (id: string, k: Katalog | null) => k?.get(id)?.daten.strukturiert;
const q = (id: string, k: Katalog | null) => { const e = k?.get(id); return k && e ? quelleText(k, e) : 'GRW'; };
/** Kaufmännisch gerundet (GRW S. 11) */
const rund = (x: number) => Math.floor(x + 0.5);

/** Handlung nach ihrer Kennung im Paket („laufen“, „atemholen“ …) */
export const handlungMit = (schluessel: string, k: Katalog | null = aktiverKatalog()): Handlung | null => handlungen(k).find((h) => h.schluessel === schluessel) ?? null;
/** Dauer für diesen Helden (Tick-Zuschlag, Benommen, Meisterschaften); null: steht nicht fest */
export function dauerVon(schluessel: string, kx: TickKontext, k: Katalog | null = aktiverKatalog()): number | null {
  const h = handlungMit(schluessel, k);
  return h ? handlungFuer(h, kx, tickregeln(k)).ticks : null;
}
/** Wirkt sie erst am Ende ihrer Dauer? (GRW S. 158; Stehaufmännchen macht das Aufstehen zur sofortigen Aktion) */
export function istKontinuierlich(schluessel: string, kx: TickKontext, k: Katalog | null = aktiverKatalog()): boolean {
  const h = handlungMit(schluessel, k);
  return !!h && /kontinuierlich/i.test(handlungFuer(h, kx, tickregeln(k)).art);
}

// ---------------------------------------------------------------- Bewegung
/** Bricht die Bewegung nach so vielen Ticks ab, ist dieser Anteil der Strecke zurückgelegt (GRW S. 166) */
export interface Teilstrecke { ticks: number; anteil: number }
export interface Bewegungsart {
  /** „laufen“, „sprinten“, „kriechen“, „freie_bewegung“ oder die ID einer Meisterschaft */
  id: string;
  name: string;
  meter: number;
  ticks: number;
  teilstrecken: Teilstrecke[];
  /** während der Bewegung keine Reaktionen (Sprinten) */
  keineReaktionen: boolean;
  /** Bewegungshandlung; die freie Bewegung gehört zu einer anderen Aktion */
  handlung: boolean;
  /** was der Spieler dabei wissen muss */
  hinweise: string[];
  quelle: string;
}
const FREI = 'freie_bewegung';

/** Name eines Merkmals in der Merkmalsliste einer Waffe */
function hatMerkmal(merkmale: string | undefined, id: string, k: Katalog | null): boolean {
  const name = k?.get(id)?.name;
  return !!name && !!merkmale && new RegExp(`(^|[,;\\s])${name}($|[,;\\s])`, 'i').test(merkmale);
}
export type Waffe = Pick<InventoryItem, 'name' | 'attributes' | 'weaponSkill'>;
const gezogen = (inventar: InventoryItem[] | undefined): Waffe[] => (inventar ?? []).filter((i) => i.equipped && i.type === 'weapon');

/** Meisterschaft, die mit einer gezogenen Waffe ihrer Fertigkeit und einem bestimmten Merkmal gilt */
const mitWaffe = (g: Gelernt, waffen: Waffe[], k: Katalog | null) => {
  const m = g.e.daten.strukturiert?.mit_merkmal as string | undefined;
  return waffen.some((w) => (w.weaponSkill === g.fertigkeit || w.weaponSkill === g.e.daten.fertigkeit_name) && (!m || hatMerkmal(w.attributes, m, k)));
};

/**
 * Bewegungen des Helden mit Strecke und Dauer. `gsw`: Geschwindigkeit mit Zaubern, Wunden, Zuständen und Gelände.
 * Hinweise nennen, was am Tisch zählt: Gelegenheitsangriffe, keine Reaktionen, Taktischer Vorteil für Angreifer.
 */
export function bewegungsarten(gsw: number, kx: TickKontext, ms: Gelernt[] = [], inventar: InventoryItem[] = [], k: Katalog | null = aktiverKatalog()): Bewegungsart[] {
  const b = st(ID.moeglichkeiten, k)?.bewegung as Record<string, { gsw_faktor?: number; meter?: number; keine_reaktionen?: boolean; angreifer_taktischer_vorteil?: boolean; position?: string; mindestens_ticks?: number }> | undefined;
  if (!b) return [];
  const teile = st(ID.weitere, k)?.teilstrecken as Record<string, Teilstrecke[]> | undefined;
  const waffen = gezogen(inventar);
  const quelle = q(ID.moeglichkeiten, k), gelegenheit = q(ID.bewegung, k);
  const ohne = (id: string) => ms.find((g) => (g.e.daten.strukturiert?.ohne_gelegenheitsangriff as string[] | undefined)?.includes(id) && mitWaffe(g, waffen, k));
  const raus: Bewegungsart[] = [];
  for (const [id, x] of Object.entries(b)) {
    const h = id === FREI ? null : handlungMit(id, k);
    if (id !== FREI && !h) continue;
    const frei = ohne(id);
    const teil = (faktor: number, sicher: string | null): Omit<Bewegungsart, 'id' | 'name' | 'quelle'> => ({
      meter: x.meter ?? rund(gsw * faktor) * (x.gsw_faktor ?? 1),
      ticks: h ? dauerVon(id, kx, k) ?? 0 : 0,
      teilstrecken: teile?.[id] ?? [], keineReaktionen: !!x.keine_reaktionen, handlung: !!h,
      hinweise: [
        sicher ?? `Weg von einem Gegner oder an ihm vorbei: Er bekommt einen Gelegenheitsangriff (${gelegenheit}).`,
        ...(x.keine_reaktionen ? ['Keine Reaktionen, solange sie läuft.'] : []),
        ...(x.angreifer_taktischer_vorteil ? ['Taktischer Vorteil für Nahkämpfer gegen dich.'] : []),
        ...(x.position ? [`Dabei gilt die Kampfposition ${x.position}.`] : []),
        ...(x.mindestens_ticks ? [`Gehört zu einer anderen Aktion und kommt vor ihr. Dauert die unter ${x.mindestens_ticks} Ticks, kostet sie ${x.mindestens_ticks}.`] : []),
      ],
    });
    raus.push({ id, name: h?.name ?? 'Freie Bewegung', quelle, ...teil(1, frei ? `${frei.e.name}: kein Gelegenheitsangriff, außer der Gegner führt selbst eine ${k?.get(ID.langeWaffe)?.name ?? 'solche Waffe'}.` : null) });
    // Meisterschaften mit eigener Bewegung (Ausweichbewegungen: wie Sprinten mit einem Teil der Geschwindigkeit)
    for (const g of ms) {
      const e = g.e.daten.strukturiert?.eigene_bewegung as { wie: string; gsw_anteil: number; ohne_gelegenheitsangriff?: boolean } | undefined;
      if (e?.wie === id && !raus.some((r) => r.id === g.e.id)) raus.push({ id: g.e.id, name: g.e.name, quelle: k ? quelleText(k, g.e) : quelle, ...teil(e.gsw_anteil, e.ohne_gelegenheitsangriff ? 'Kein Gelegenheitsangriff gegen dich.' : null) });
    }
  }
  return raus;
}
export const istFreieBewegung = (id: string): boolean => id === FREI;

/** Zustand, der jede Bewegungshandlung und die freie Bewegung verhindert (Ringend); null: keiner */
export function bewegungGesperrt(conditions: StatusCondition[] = [], k: Katalog | null = aktiverKatalog()): string | null {
  const c = conditions.find((x) => { const z = zustand(x.key, k); return !!z?.id && k?.get(z.id)?.daten.strukturiert?.keine_bewegungshandlungen === true; });
  return c?.key ?? null;
}

// ---------------------------------------------------------------- Haltung
/** Kampfpositionen aus dem Paket, die man selbst einnimmt und durch Aufstehen verlässt */
export const KNIEND = 'Kniend';
/** Haltung laut Spielzustand: liegend (Zustand), kniend oder null = stehend */
export const haltungVon = (ps: { conditions?: StatusCondition[]; haltung?: string } | undefined, k: Katalog | null = aktiverKatalog()): string | null =>
  liegtLautZustaenden(ps?.conditions ?? [], k) ? KAMPFPOSITION_LIEGEND : ps?.haltung ?? null;
/** Kennung der Handlung, mit der man aus dieser Haltung aufsteht; null: steht schon */
export const aufstehenAus = (haltung: string | null, k: Katalog | null = aktiverKatalog()): string | null =>
  (haltung ? (st(ID.bewegung, k)?.aufstehen as Record<string, string> | undefined)?.[haltung] ?? null : null);

// ---------------------------------------------------------------- Aus dem Kampf lösen
export interface Loeseweg {
  /** Fertigkeit der Probe; bei einer Waffe deren Name dazu */
  fertigkeit: string;
  waffe?: string;
  quelle: string;
}
export interface Loesen {
  gegen: string;
  meter: number;
  wege: Loeseweg[];
  /** Bonus der eigenen Waffe, ohne und mit Gegner, der auch ein solches Merkmal führt */
  bonus: { wert: number; gegenGleiche: number; quelle: string } | null;
  /** Malus, wenn der Gegner das Merkmal führt */
  gegnerMalus: { wert: number; merkmal: string } | null;
  /** gelingt ohne Probe, solange der Gegner das Merkmal nicht führt */
  gelingt: string | null;
  quelle: string;
}
export function loesen(ms: Gelernt[] = [], inventar: InventoryItem[] = [], k: Katalog | null = aktiverKatalog(), imSattel = false): Loesen | null {
  const r = st(ID.bewegung, k)?.loesen as { fertigkeit: string; gegen: string; meter: number } | undefined;
  const fert = r && k?.get(r.fertigkeit)?.name;
  if (!r || !fert || !k) return null;
  const waffen = gezogen(inventar), wege: Loeseweg[] = [{ fertigkeit: fert, quelle: q(ID.bewegung, k) }];
  for (const g of ms) {
    const f = g.e.daten.strukturiert?.loesen_fertigkeit as string | undefined;
    if (f === 'waffe') for (const w of waffen.filter((x) => x.weaponSkill === g.fertigkeit)) wege.push({ fertigkeit: g.fertigkeit, waffe: w.name, quelle: g.e.name });
    else if (f) { const n = k.get(f)?.name; if (n) wege.push({ fertigkeit: n, quelle: g.e.name }); }
  }
  const reiter = imSattel ? fertigkeitZuPferd(ms, 'loesen_mit', k) : null;
  if (reiter) wege.push(reiter);
  const m = k.get(ID.langeWaffe), w = m?.daten.strukturiert?.loesen as { eigenes: number; gegnerisches: number } | undefined;
  const lang = waffen.some((x) => hatMerkmal(x.attributes, ID.langeWaffe, k));
  const abstand = ms.find((g) => g.e.daten.strukturiert?.loesen_gelingt === true && mitWaffe(g, waffen, k));
  return {
    gegen: r.gegen, meter: r.meter, wege, quelle: q(ID.bewegung, k),
    bonus: m && w && lang ? { wert: w.eigenes, gegenGleiche: (abstand?.e.daten.strukturiert?.loesen_bonus_gegen_merkmal as number | undefined) ?? w.eigenes, quelle: abstand ? `${m.name}, ${abstand.e.name}` : m.name } : null,
    gegnerMalus: m && w ? { wert: w.gegnerisches, merkmal: m.name } : null,
    gelingt: abstand?.e.name ?? null,
  };
}

// ---------------------------------------------------------------- Atemholen, Gegenstand verwenden
/** Betäubungsschaden, den das Atemholen heilt; danach erst wieder nach einer Pause */
export function atemholen(attribute: Record<string, number> | undefined, k: Katalog | null = aktiverKatalog()): { menge: number; formel: string; quelle: string } | null {
  const a = st(ID.weitere, k)?.atemholen as { heilt: number; attribut: string } | undefined;
  return a ? { menge: Math.max(0, a.heilt + (attribute?.[a.attribut] ?? 0)), formel: `${a.heilt} + ${a.attribut}`, quelle: q(ID.weitere, k) } : null;
}

/** Beispiele für „Gegenstand verwenden“: so oft wird die Handlung benutzt */
export interface Handgriff { text: string; anzahl: number; bis?: number; /** eine Waffe ziehen: nennt die Waffen des Helden */ waffe?: boolean }
export const handgriffe = (k: Katalog | null = aktiverKatalog()): Handgriff[] => (st(ID.weitere, k)?.handgriffe as Handgriff[] | undefined) ?? [];
export const handgriffQuelle = (k: Katalog | null = aktiverKatalog()): string => q(ID.weitere, k);
