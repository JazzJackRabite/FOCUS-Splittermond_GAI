/**
 * Meisterschaften mit Einsatz oder Wahl (GRW S. 103–137): Splitterpunkt nachträglich für einen Bonus in Höhe eines Attributs
 * („Begabter …“), Weissagung (Bonus für einen späteren Wurf), halbierte Dauer von Zuständen, gewählte Art oder gewählter Typus.
 * Datenseite: Werkzeuge/regelpakete/kernregeln.py (Wirkung mit `einsatz` aus `splitterpunkte`, `nachtraeglich`;
 * Meisterschaften: `strukturiert.weissagung` mit `schwierigkeit`, `bonus`, `je_eg`, `dauer`, `einmalig`, `fuer_gefaehrten`;
 * `strukturiert.zustand_dauer_halbiert`; `strukturiert.wahl` mit `art`, `optionen`, `mehrfach_neu`; `strukturiert.einsatz` mit
 * `splitterpunkte`, `bonus`, `attribut`, `dauer_ticks`, `danach_zustand` für einen Einsatz im Spielmodus wie Willensanstrengung).
 */
import type { Katalog } from './katalog';
import { aktiverKatalog, fertigkeitId, meisterschaftId } from './bruecke';

const ATTR: Record<string, string> = { STÄ: 'STA' };

/** Splitterpunkt nachträglich: Bonus in Höhe eines Attributs auf die aktuelle Probe dieser Fertigkeit */
export function begabtFuer(fertigkeit: string, meisterschaftIds: Iterable<string>, attribute: Record<string, number>, k: Katalog | null = aktiverKatalog()):
  { quelle: string; attribut: string; wert: number; splitterpunkte: number }[] {
  const fid = k ? fertigkeitId(k, fertigkeit) : undefined;
  if (!k || !fid) return [];
  const out: { quelle: string; attribut: string; wert: number; splitterpunkte: number }[] = [];
  for (const id of meisterschaftIds) {
    const e = k.get(id);
    for (const w of (e?.daten.wirkungen_strukturiert ?? []) as { wert: unknown; einsatz?: { splitterpunkte: number; nachtraeglich?: boolean }; fertigkeit_refs?: { id: string }[] }[]) {
      if (!w.einsatz?.nachtraeglich || typeof w.wert !== 'string' || !(w.fertigkeit_refs ?? []).some((r) => r.id === fid)) continue;
      const kz = ATTR[w.wert] ?? w.wert;
      out.push({ quelle: e!.name, attribut: kz, wert: attribute[kz] ?? 0, splitterpunkte: w.einsatz.splitterpunkte });
    }
  }
  return out;
}

export interface Weissagung { quelle: string; schwierigkeit: number; bonus: number; jeEg: number; dauer: string; einmalig: boolean; fuerGefaehrten: boolean }

/** Weissagung nach gelungener Probe dieser Fertigkeit gegen die Schwierigkeit aus dem Paket */
export function weissagungFuer(fertigkeit: string, meisterschaftIds: Iterable<string>, k: Katalog | null = aktiverKatalog()): Weissagung | null {
  const fid = k ? fertigkeitId(k, fertigkeit) : undefined;
  if (!k || !fid) return null;
  for (const id of meisterschaftIds) {
    const e = k.get(id); const w = e?.daten.strukturiert?.weissagung;
    if (!e || !w || e.daten.fertigkeit !== fid) continue;
    return { quelle: e.name, schwierigkeit: Number(w.schwierigkeit) || 0, bonus: Number(w.bonus) || 0, jeEg: Number(w.je_eg) || 0, dauer: String(w.dauer ?? ''),
      einmalig: !!w.einmalig, fuerGefaehrten: !!w.fuer_gefaehrten };
  }
  return null;
}

/** Zustände (Namen) mit halbierter Dauer und die Meisterschaft dazu */
export function dauerHalbiert(meisterschaftIds: Iterable<string>, k: Katalog | null = aktiverKatalog()): { zustand: string; quelle: string }[] {
  if (!k) return [];
  const out: { zustand: string; quelle: string }[] = [];
  for (const id of meisterschaftIds) {
    const e = k.get(id);
    for (const z of (e?.daten.strukturiert?.zustand_dauer_halbiert ?? []) as string[]) { const n = k.get(z)?.name; if (n) out.push({ zustand: n, quelle: e!.name }); }
  }
  return out;
}

/** Wahl bei der Meisterschaft (Typus aus einer Liste oder freie Art); null ohne Wahl */
export function meisterschaftsWahl(id: string | undefined, k: Katalog | null = aktiverKatalog()): { art: 'typus' | 'frei'; optionen: string[]; mehrfachNeu: boolean } | null {
  const w = id ? k?.get(id)?.daten.strukturiert?.wahl : null;
  if (!w) return null;
  return { art: w.art === 'typus' ? 'typus' : 'frei', optionen: Array.isArray(w.optionen) ? w.optionen : [], mehrfachNeu: !!w.mehrfach_neu };
}

/** Meisterschaft, deren Bonus diese für die gewählte Art erhöht (Tierexperte → Tierkenner); undefined ohne */
export const erhoehteMeisterschaft = (id: string | undefined, k: Katalog | null = aktiverKatalog()): string | undefined => {
  const b = id ? k?.get(id)?.daten.strukturiert?.erhoeht : undefined;
  return typeof b === 'string' ? b : undefined;
};

/** Gewählte Arten bzw. Typen einer Meisterschaft (Notizen), gleich unter welcher Fertigkeit sie gelernt ist */
export function gewaehlteArten(id: string, masteries: Record<string, { name: string; regelId?: string; userNote?: string }[]> | undefined, k: Katalog | null = aktiverKatalog()): string[] {
  if (!k) return [];
  return Object.entries(masteries ?? {}).flatMap(([f, l]) => l.filter((m) => m.userNote && meisterschaftId(k, m.name, f, m.regelId) === id).map((m) => m.userNote!));
}

/** Einsatz im Spielmodus (Willensanstrengung, GRW S. 115): Splitterpunkt für einen Bonus auf alle Fertigkeiten mit einem Attribut */
export interface MeisterschaftsEinsatz { quelle: string; splitterpunkte: number; bonus: number; attribut: string; dauerTicks: number;
  danach: { zustand: string; stufe: number; dauer: string } | null }
export function einsaetzeImSpiel(meisterschaftIds: Iterable<string>, k: Katalog | null = aktiverKatalog()): MeisterschaftsEinsatz[] {
  if (!k) return [];
  const out: MeisterschaftsEinsatz[] = [];
  for (const id of meisterschaftIds) {
    const e = k.get(id); const x = e?.daten.strukturiert?.einsatz;
    if (!e || !x || typeof x.bonus !== 'number') continue;
    const dz = x.danach_zustand;
    out.push({ quelle: e.name, splitterpunkte: Number(x.splitterpunkte) || 0, bonus: x.bonus, attribut: String(x.attribut ?? ''), dauerTicks: Number(x.dauer_ticks) || 0,
      danach: dz ? { zustand: k.get(dz.zustand)?.name ?? dz.zustand, stufe: Number(dz.stufe) || 1, dauer: String(dz.dauer ?? '') } : null });
  }
  return out;
}
