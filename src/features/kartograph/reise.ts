/** Kartograph: Reiseoptionen einer Strecke (wer unterwegs ist, durch welche Zone, unter welchen Umständen) und wie lange sie damit dauert. Werte: regelwerk/reisen.ts */
import { reiseregeln, tagesleistung, zone as zoneNach } from '../../regelwerk/reisen';
import { reisedauer } from './geometrie';
import type { Reise } from './karte';

/** zuletzt gewählte Reiseart und Zone, gemerkt für diesen Browser */
const SCHLUESSEL = 'fokus_kartograph_reise';
const hoerer = new Set<() => void>();
let wahl: Reise | null = null;
export function letzteReise(): Reise {
  if (!wahl) {
    let x: Partial<Reise> | null = null;
    try { x = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? 'null') as Partial<Reise> | null; } catch { /* Vorgabe */ }
    wahl = { reisender: typeof x?.reisender === 'string' ? x.reisender : '', zone: typeof x?.zone === 'string' ? x.zone : '' };
  }
  return wahl;
}
export function merkeReise(teil: Partial<Pick<Reise, 'reisender' | 'zone'>>): void {
  const { reisender, zone } = { ...letzteReise(), ...teil };
  wahl = { reisender, zone };
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify(wahl)); } catch { /* gilt dann bis zum Neuladen */ }
  hoerer.forEach((h) => h());
}
export const beiReisewechsel = (h: () => void) => { hoerer.add(h); return () => { hoerer.delete(h); }; };

export const EIGENE = 'Eigene Angabe';
const zahl = (n: number) => n.toLocaleString('de-DE');

/**
 * Tagesleistung und Dauer. Mit `reise.km` gilt die eigene Tagesleistung, sonst die der Reiseart aus dem Regelpaket; Unbekanntes (anderes
 * Regelpaket) fällt auf die erste Reiseart ohne Zone zurück. null: weder Reiseregeln noch eigene Angabe
 */
export function reiseErgebnis(km: number, reise: Reise) {
  const r = reiseregeln();
  const art = reise.km ? { reisender: reise.reisender || EIGENE, km: reise.km } : r?.tagesleistung.find((t) => t.reisender === reise.reisender) ?? r?.tagesleistung[0];
  if (!art) return null;
  const see = !reise.km && !!r?.tagesleistung.find((t) => t.reisender === art.reisender)?.see;
  const zone = see ? null : zoneNach(reise.zone), marsch = !see && !!r?.gewaltmarsch && !!reise.gewaltmarsch;
  const amTag = tagesleistung({ ...art, see }, zone, { gewaltmarsch: marsch, abzugKm: reise.abzug });
  /** womit gerechnet wurde, zum Danebenschreiben */
  const text = [art.reisender, zone?.name, marsch && 'Gewaltmarsch', reise.abzug && `schlechte Umstände −${zahl(reise.abzug)} km`].filter(Boolean).join(', ');
  return { regeln: r, art, see, zone, amTag, dauer: reisedauer(km, amTag), text };
}
export const ergebnisText = (e: NonNullable<ReturnType<typeof reiseErgebnis>>): string => (e.dauer ? `${e.dauer} (${zahl(e.amTag)} km am Tag)` : 'so nicht zu schaffen');
