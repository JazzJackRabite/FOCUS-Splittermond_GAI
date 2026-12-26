/**
 * Gruppierte Fertigkeiten (GRW S. 93): höchstens erreichbare Erfolgsgrade nach der passenden Meisterschaft (Geselle, Fachmann,
 * Meister) im jeweiligen Schwerpunkt; die Bonus-EG eines Triumphs zählen immer voll.
 * Werte aus der Regel „Gruppierte Fertigkeiten“ (`strukturiert.hoechstens_ohne`, `strukturiert.meisterschaften`, `strukturiert.triumph_voll`).
 */
import type { Katalog } from './katalog';
import { aktiverKatalog, meisterschaftId, norm } from './bruecke';
import { quelleText } from './relikte';

const REGEL = 'grw:regel:fertigkeiten-regeln:gruppierte-fertigkeiten';

interface Struktur { hoechstens_ohne?: number; meisterschaften?: Record<string, Record<string, number | null>>; triumph_voll?: boolean }

function struktur(k: Katalog | null): Struktur | null {
  return (k?.get(REGEL)?.daten.strukturiert as Struktur | undefined) ?? null;
}

/** Regeln für eine Fertigkeit; null, wenn sie keine Gruppierte Fertigkeit ist */
export function gruppierteFertigkeit(fertigkeit: string, k: Katalog | null = aktiverKatalog()):
  { ohne: number; meisterschaften: { id: string; name: string; maxEg: number | null }[]; triumphVoll: boolean; quelle: string } | null {
  const s = struktur(k);
  if (!k || !s?.meisterschaften) return null;
  const e = k.nachTyp('fertigkeit').find((x) => norm(x.name) === norm(fertigkeit));
  const m = e ? s.meisterschaften[e.id] : undefined;
  if (!e || !m) return null;
  return {
    ohne: s.hoechstens_ohne ?? 1,
    meisterschaften: Object.entries(m).map(([id, maxEg]) => ({ id, name: k.get(id)?.name ?? id, maxEg })),
    triumphVoll: !!s.triumph_voll, quelle: quelleText(k, k.get(REGEL)!),
  };
}

export interface GruppierteOption { schluessel: string; text: string; maxEg: number | null; schwerpunkt?: string }

/** Meisterschaften des Helden, die bei einer Gruppierten Fertigkeit mehr Erfolgsgrade erlauben; leer bei anderen Fertigkeiten */
export function gruppierteOptionen(fertigkeit: string, eigene: { id: string; name: string; regelId?: string; schwerpunkt?: string; userNote?: string }[], k: Katalog | null = aktiverKatalog()): GruppierteOption[] {
  const g = gruppierteFertigkeit(fertigkeit, k);
  if (!g || !k) return [];
  return eigene.flatMap((m) => {
    const id = meisterschaftId(k, m.name, fertigkeit, m.regelId);
    const s = g.meisterschaften.find((x) => x.id === id); const sp = m.schwerpunkt || m.userNote;
    return s ? [{ schluessel: m.id, text: `${s.name}${sp ? ` (${sp})` : ''}`, maxEg: s.maxEg, ...(m.schwerpunkt ? { schwerpunkt: m.schwerpunkt } : {}) }] : [];
  });
}

/** beste Meisterschaft für den Schwerpunkt einer Probe; ohne Angabe die beste überhaupt (Meisterschaften ohne Schwerpunkt gelten immer) */
export function gruppierteVorwahl(optionen: GruppierteOption[], schwerpunkt?: string): GruppierteOption | undefined {
  const wert = (o: GruppierteOption) => o.maxEg ?? Infinity;
  return optionen.filter((o) => !schwerpunkt || !o.schwerpunkt || o.schwerpunkt === schwerpunkt).sort((a, b) => wert(b) - wert(a))[0];
}
