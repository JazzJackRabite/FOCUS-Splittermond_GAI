/**
 * Wahl bei einer Meisterschaft (Typus aus einer Liste oder freie Art, z. B. Tierkenner, Feind; GRW S. 103–137).
 * Die Wahl steht in der Notiz der Meisterschaft; Regeln aus dem Paket (regelwerk/meisterschaftseinsatz.ts).
 */
import React, { useContext } from 'react';
import { CharacterContext } from '../../context/CharacterContext';
import { aktiverKatalog, meisterschaftId } from '../../regelwerk/bruecke';
import { meisterschaftsWahl } from '../../regelwerk/meisterschaftseinsatz';
import type { Mastery } from '../../types';

export const MeisterschaftsWahl: React.FC<{ m: Mastery; skill: string; vergeben: string[] }> = ({ m, skill, vergeben }) => {
  const ctx = useContext(CharacterContext);
  const k = aktiverKatalog();
  const w = k ? meisterschaftsWahl(meisterschaftId(k, m.name, skill)) : null;
  if (!ctx || !w) return null;
  const setze = (note: string) => ctx.dispatch({ type: 'SET_MASTERY_NOTE', payload: { skill, id: m.id, note } });
  const feld = 'bg-erhoeht border border-rahmen rounded-knopf px-2 py-1 text-xs text-schrift min-h-9';
  return w.art === 'typus' ? (
    <select className={feld} aria-label={`${m.name}: Typus`} data-testid="meisterschaft-wahl" value={m.userNote ?? ''} onChange={(e) => setze(e.target.value)}>
      <option value="">– Typus wählen –</option>
      {w.optionen.map((o) => <option key={o} value={o} disabled={w.mehrfachNeu && vergeben.includes(o) && m.userNote !== o}>{o}</option>)}
    </select>
  ) : (
    <input className={feld} aria-label={`${m.name}: gewählte Art`} placeholder="Art wählen" data-testid="meisterschaft-wahl"
      value={m.userNote ?? ''} onChange={(e) => setze(e.target.value)} />
  );
};
