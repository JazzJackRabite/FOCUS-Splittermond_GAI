/** Kartograph: Reiseart (wer unterwegs ist, durch welche Zone) und wie lange eine Strecke damit dauert. Werte: regelwerk/reisen.ts */
import { reiseregeln, tagesleistung, zone as zoneNach } from '../../regelwerk/reisen';
import { reisedauer } from './geometrie';
import type { Reise } from './karte';

/** zuletzt gewählte Reiseart, gemerkt für diesen Browser */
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
export function merkeReise(teil: Partial<Reise>): void {
  wahl = { ...letzteReise(), ...teil };
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify(wahl)); } catch { /* gilt dann bis zum Neuladen */ }
  hoerer.forEach((h) => h());
}
export const beiReisewechsel = (h: () => void) => { hoerer.add(h); return () => { hoerer.delete(h); }; };

/** Tagesleistung und Dauer; Unbekanntes (anderes Regelpaket) fällt auf die erste Reiseart ohne Zone zurück. null ohne Reiseregeln */
export function reiseErgebnis(km: number, reise: Reise) {
  const r = reiseregeln();
  if (!r?.tagesleistung.length) return null;
  const g = r.tagesleistung.find((t) => t.reisender === reise.reisender) ?? r.tagesleistung[0];
  const z = g.see ? null : zoneNach(reise.zone);
  const amTag = tagesleistung(g, z);
  return { regeln: r, art: g, zone: z, amTag, dauer: reisedauer(km, amTag) };
}
