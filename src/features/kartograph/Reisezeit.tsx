/** Kartograph: Wie lange dauert diese Strecke? Tagesleistungen und Zonen aus dem Regelpaket (regelwerk/reisen.ts) */
import React, { useMemo, useSyncExternalStore } from 'react';
import { Auswahl } from '../../fundament';
import { reiseregeln, tagesleistung, zone as zoneNach } from '../../regelwerk/reisen';
import { reisedauer } from './geometrie';

/** gewählte Reiseart, gemerkt für diesen Browser */
interface Reiseart { reisender: string; zone: string }
const SCHLUESSEL = 'fokus_kartograph_reise';
const hoerer = new Set<() => void>();
let wahl: Reiseart | null = null;
function lesen(): Reiseart {
  if (!wahl) {
    let x: Partial<Reiseart> | null = null;
    try { x = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? 'null') as Partial<Reiseart> | null; } catch { /* Vorgabe */ }
    wahl = { reisender: typeof x?.reisender === 'string' ? x.reisender : '', zone: typeof x?.zone === 'string' ? x.zone : '' };
  }
  return wahl;
}
function setze(teil: Partial<Reiseart>): void {
  wahl = { ...lesen(), ...teil };
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify(wahl)); } catch { /* gilt dann bis zum Neuladen */ }
  hoerer.forEach((h) => h());
}
const anmelden = (h: () => void) => { hoerer.add(h); return () => { hoerer.delete(h); }; };

const zahl = (n: number) => n.toLocaleString('de-DE');
const gross = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const Reisezeit: React.FC<{ km: number; /** nur das Ergebnis, ohne Auswahl */ knapp?: boolean }> = ({ km, knapp }) => {
  const r = useMemo(() => reiseregeln(), []);
  const w = useSyncExternalStore(anmelden, lesen, lesen);
  if (!r?.tagesleistung.length) return null;
  const g = r.tagesleistung.find((t) => t.reisender === w.reisender) ?? r.tagesleistung[0];
  const z = g.see ? null : zoneNach(w.zone);
  const amTag = tagesleistung(g, z);
  const dauer = reisedauer(km, amTag);
  const ergebnis = dauer ? `${dauer} (${zahl(amTag)} km am Tag)` : 'so nicht zu schaffen';
  if (knapp) return <p className="m-0 text-xs text-leise" title={r.quelle}>Reisezeit: <span className="text-schrift">{ergebnis}</span>, {g.reisender}{z ? `, ${z.name}` : ''}</p>;
  return (
    <div className="flex flex-col gap-2" data-testid="reisezeit">
      <div className="grid sm:grid-cols-2 gap-2">
        <Auswahl beschriftung="Unterwegs als" value={g.reisender} onChange={(e) => setze({ reisender: e.target.value })}>
          {r.tagesleistung.map((t) => <option key={t.reisender} value={t.reisender}>{gross(t.reisender)}</option>)}
        </Auswahl>
        <Auswahl beschriftung="Zone" value={z?.name ?? ''} disabled={!!g.see} onChange={(e) => setze({ zone: e.target.value })}>
          <option value="">Ohne Zone</option>
          {r.zonen.map((x) => <option key={x.name} value={x.name}>{x.name}</option>)}
        </Auswahl>
      </div>
      <p className="m-0 text-xs text-schrift">Reisezeit: <strong>{ergebnis}</strong> <span className="text-leise">({r.quelle})</span></p>
    </div>
  );
};
