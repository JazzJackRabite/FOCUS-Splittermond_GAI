/** Kartograph: Wie lange dauert diese Strecke? Mit Auswahl der Reiseart oder nur als Ergebnis */
import React, { useSyncExternalStore } from 'react';
import { Auswahl } from '../../fundament';
import { useRegelwerk } from '../../regelwerk/RegelwerkContext';
import type { Reise } from './karte';
import { beiReisewechsel, letzteReise, merkeReise, reiseErgebnis } from './reise';

const zahl = (n: number) => n.toLocaleString('de-DE');
const gross = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const Reisezeit: React.FC<{
  km: number;
  /** nur das Ergebnis, ohne Auswahl */
  knapp?: boolean;
  /** Reiseart einer Linie im Reisemodus; ohne: die zuletzt gewählte */
  reise?: Reise;
  onReise?: (r: Reise) => void;
}> = ({ km, knapp, reise, onReise }) => {
  const letzte = useSyncExternalStore(beiReisewechsel, letzteReise, letzteReise);
  useRegelwerk(); // neu rechnen, sobald das Regelpaket da ist
  const w = reise ?? letzte;
  const e = reiseErgebnis(km, w);
  if (!e) return null;
  const { regeln: r, art, zone: z } = e;
  const setze = (teil: Partial<Reise>) => { merkeReise(teil); onReise?.({ reisender: art.reisender, zone: w.zone, ...teil }); };
  const ergebnis = e.dauer ? `${e.dauer} (${zahl(e.amTag)} km am Tag)` : 'so nicht zu schaffen';
  if (knapp) return <p className="m-0 text-xs text-leise" title={r.quelle}>Reisezeit: <span className="text-schrift">{ergebnis}</span>, {art.reisender}{z ? `, ${z.name}` : ''}</p>;
  return (
    <div className="flex flex-col gap-2" data-testid="reisezeit">
      <div className={`grid gap-2 ${reise ? 'grid-cols-2' : 'sm:grid-cols-2'}`}>
        <Auswahl beschriftung="Unterwegs als" value={art.reisender} onChange={(x) => setze({ reisender: x.target.value })}>
          {r.tagesleistung.map((t) => <option key={t.reisender} value={t.reisender}>{gross(t.reisender)}</option>)}
        </Auswahl>
        <Auswahl beschriftung="Zone" value={z?.name ?? ''} disabled={!!art.see} onChange={(x) => setze({ zone: x.target.value })}>
          <option value="">Ohne Zone</option>
          {r.zonen.map((x) => <option key={x.name} value={x.name}>{x.name}</option>)}
        </Auswahl>
      </div>
      <p className="m-0 text-xs text-schrift">Reisezeit: <strong>{ergebnis}</strong> <span className="text-leise">({r.quelle})</span></p>
    </div>
  );
};
