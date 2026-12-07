/**
 * Handel: Preise bei Händlern mit Meisterschaften wie Feilscher (GRW S. 110, Feld `haendlerpreis_prozent`), kaufmännisch gerundet
 * (GRW S. 11).
 */
import type { Katalog } from './katalog';
import { aktiverKatalog } from './bruecke';

/** Preis bei Händlern in Telaren nach den Meisterschaften des Helden; null ohne passende Meisterschaft */
export function haendlerpreis(telare: number, meisterschaftsIds: string[], k: Katalog | null = aktiverKatalog()): { telare: number; prozent: number; name: string } | null {
  for (const id of meisterschaftsIds) {
    const e = k?.get(id);
    const p = (e?.daten.strukturiert as { haendlerpreis_prozent?: number } | undefined)?.haendlerpreis_prozent;
    if (e && typeof p === 'number') return { telare: Math.trunc(telare * (100 + p) / 100 + 0.5), prozent: p, name: e.name };
  }
  return null;
}
