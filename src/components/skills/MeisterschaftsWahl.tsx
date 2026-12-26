/**
 * Wahl bei einer Meisterschaft (Typus aus einer Liste oder freie Art, z. B. Tierkenner, Feind; GRW S. 103–137).
 * Die Wahl steht in der Notiz der Meisterschaft; Regeln aus dem Paket (regelwerk/meisterschaftseinsatz.ts).
 */
import React, { useContext } from 'react';
import { CharacterContext } from '../../context/CharacterContext';
import { aktiverKatalog, meisterschaftId } from '../../regelwerk/bruecke';
import { erhoehteMeisterschaft, gewaehlteArten, meisterschaftsWahl } from '../../regelwerk/meisterschaftseinsatz';
import { jeSchwerpunkt } from '../../regelwerk/handwerk';
import { schwerpunktAuswahl } from '../../regelwerk/grwListen';
import type { Mastery } from '../../types';

export const MeisterschaftsWahl: React.FC<{ m: Mastery; skill: string; vergeben: string[] }> = ({ m, skill, vergeben }) => {
  const ctx = useContext(CharacterContext);
  const k = aktiverKatalog();
  const id = k ? meisterschaftId(k, m.name, skill, m.regelId) : undefined;
  const w = k ? meisterschaftsWahl(id) : null;
  const feldSp = 'bg-erhoeht border border-rahmen rounded-knopf px-2 py-1 text-xs text-schrift min-h-9';
  // Meisterschaft für einen bestimmten Schwerpunkt (Geselle, Fachmann, Meister …): Schwerpunkt nachtragen oder ändern
  if (ctx && !w && jeSchwerpunkt(id, k)) {
    const liste = schwerpunktAuswahl(skill, k)?.vorschlaege ?? [];
    const listId = `sp-${m.id}`;
    return (
      <>
        <input className={`${feldSp}${m.schwerpunkt ? '' : ' border-gold'}`} aria-label={`${m.name}: Schwerpunkt`} placeholder="Schwerpunkt wählen" list={listId}
          data-testid="meisterschaft-schwerpunkt-feld" value={m.schwerpunkt ?? ''}
          onChange={(e) => ctx.dispatch({ type: 'SET_MASTERY_SCHWERPUNKT', payload: { skill, id: m.id, schwerpunkt: e.target.value } })} />
        <datalist id={listId}>{liste.map((v) => <option key={v} value={v} />)}</datalist>
      </>
    );
  }
  if (!ctx || !w) return null;
  const setze = (note: string) => ctx.dispatch({ type: 'SET_MASTERY_NOTE', payload: { skill, id: m.id, note } });
  const feld = 'bg-erhoeht border border-rahmen rounded-knopf px-2 py-1 text-xs text-schrift min-h-9';
  // höhere Meisterschaft (Tierexperte): nur eine Art, für die die niedrigere (Tierkenner) gewählt ist
  const basis = erhoehteMeisterschaft(id, k); const nur = basis ? gewaehlteArten(basis, ctx.state.masteries, k) : null;
  const vorschlaege = `wahl-${m.id}`;
  return w.art === 'typus' ? (
    <select className={feld} aria-label={`${m.name}: Typus`} data-testid="meisterschaft-wahl" value={m.userNote ?? ''} onChange={(e) => setze(e.target.value)}>
      <option value="">– Typus wählen –</option>
      {w.optionen.map((o) => <option key={o} value={o} disabled={m.userNote !== o && ((w.mehrfachNeu && vergeben.includes(o)) || (!!nur && !nur.includes(o)))}>{o}</option>)}
    </select>
  ) : (
    <>
      <input className={feld} aria-label={`${m.name}: gewählte Art`} placeholder="Art wählen" data-testid="meisterschaft-wahl" list={nur?.length ? vorschlaege : undefined}
        value={m.userNote ?? ''} onChange={(e) => setze(e.target.value)} />
      {!!nur?.length && <datalist id={vorschlaege}>{nur.map((o) => <option key={o} value={o} />)}</datalist>}
    </>
  );
};
