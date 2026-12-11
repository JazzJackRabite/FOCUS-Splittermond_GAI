/**
 * Stand 93: Befunde der zweiten Testrunde mit fünf Charakteren.
 * - „Magie ist überall!“: die kostenlosen Punkte der Magieschule zählen für freie Meisterschaft und freie Zauber der Erschaffung
 * - Wundschock: keine Probe, wenn derselbe Treffer schon bewusstlos macht
 * - Werkstatt: reicht das Geld nicht, bleibt die Auswahl stehen; Zähler sind für Vorlesehilfen benannt
 */
import React from 'react';
import { describe, expect, it } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { Katalog } from '../katalog';
import { basisAusDateien } from './hilfen';
import { modulWerte, pruefeErschaffungImEditor } from '../erschaffungEditor';
import { mitAnpassungen } from '../systemanpassungen';
import { baseCharacterReducer, DEFAULT_STATE, useCharacterState } from '../../hooks/useCharacterState';
import { useCalculations } from '../../hooks/useCalculations';
import { CharacterContext } from '../../context/CharacterContext';
import { PlaySessionProvider } from '../../context/PlaySessionContext';
import { Werkstatt } from '../../features/inventory/Werkstatt';
import type { CharacterAction, CharacterState, Mastery, Spell } from '../../types';

const basis = basisAusDateien();
const K = new Katalog(basis.manifest, [basis.basis]);
const FI = (n: string) => K.nachTyp('fertigkeit').find(e => e.name === n)!.id;
const m1 = (fert: string, nr = 0) => K.nachTyp('meisterschaft').filter(e => e.daten.fertigkeit === FI(fert) && Number(e.daten.schwelle) === 1).sort((a, b) => a.id.localeCompare(b.id))[nr];
const zb = (schule: string, grad: number) => K.nachTyp('zauber').sort((a, b) => a.id.localeCompare(b.id))
  .find(e => (e.daten.schulen ?? []).some((s: { id: string; grad: number }) => s.id === FI(schule) && s.grad === grad))!;
const lauf = (s: CharacterState, ...a: CharacterAction[]) => a.reduce((x, y) => baseCharacterReducer(x, y), s);

/** Erschaffung mit „Magie ist überall!“: Feuermagie nur aus den kostenlosen Punkten, dazu freie Meisterschaft und freier Zauber */
function magierMitKostenloserSchule(): CharacterState {
  let s: CharacterState = {
    ...DEFAULT_STATE, mode: 'creation', race: 'Mensch', raceBonusAttrs: ['VER', 'WIL'], systemanpassungen: ['magie_ueberall'],
    attrBase: { AUS: 2, BEW: 2, INT: 3, KON: 2, MYS: 3, STA: 2, VER: 3, WIL: 3 },
    strengthsList: [], resourcesList: [], languagesList: [], masteries: {}, spellsList: [], skillsBase: {}, skillsXp: {},
  };
  s = lauf(s, { type: 'ERSCHAFFUNG_MODUL_SETZEN', payload: { art: 'kultur', modul: { modul: 'grw:kultur:ioria', wahl: { fertigkeiten: { '8': FI('Bannmagie') }, meisterschaft: 1 } } } });
  const w = modulWerte(K, 'grw:kultur:ioria', s.erschaffung!.kultur!.wahl).werte;
  s = lauf(s, { type: 'ERSCHAFFUNG_MODUL_EINTRAGEN', payload: { art: 'kultur', werte: w } });
  const m = m1('Feuermagie'); const z = zb('Feuermagie', 0);
  return lauf(s,
    { type: 'MOD_SKILL', payload: { key: 'Feuermagie', delta: 6 } },
    { type: 'ADD_MASTERY', payload: { skill: 'Feuermagie', mastery: { id: m.id, name: `${m.name} (S1)`, tier: 1, cost: 0, isFree: true, isCreationBonus: false, source: 'GRW', skill: 'Feuermagie' } as Mastery } },
    { type: 'ADD_SPELL', payload: { name: z.name, school: 'Feuermagie', grade: 0, cost: 0, isFree: true, sourceMode: 'creation' } as Spell },
  );
}

describe('Magie ist überall!: kostenlose Magieschule in der Erschaffung', () => {
  it('freie Meisterschaft und freier Zauber der Schule sind zulässig', () => {
    const M = mitAnpassungen(K, ['magie_ueberall']);
    const r = pruefeErschaffungImEditor(magierMitKostenloserSchule(), M)!;
    const t = r.befunde.map(b => b[1]).join(' | ');
    expect(t).not.toMatch(/freie Meisterschaft in Feuermagie/);
    expect(t).not.toMatch(/keine passende Magieschule/);
    expect(r.hinweise.join(' ')).not.toMatch(/kostenlose Punkte/);
  });
  it('ohne die Systemanpassung bleiben die 6 Punkte eigene Punkte', () => {
    const r = pruefeErschaffungImEditor({ ...magierMitKostenloserSchule(), systemanpassungen: [] }, K)!;
    expect(r.befunde.map(b => b[1]).join(' | ')).not.toMatch(/freie Meisterschaft in Feuermagie/);
  });
});

describe('Wundschock', () => {
  it('keine Probe, wenn der Treffer schon bewusstlos macht', () => {
    const { result } = renderHook(() => useCharacterState());
    act(() => {
      result.current.dispatch({ type: 'PLAY_RESET', payload: { maxLP: 4, maxFocus: 8, maxSplitter: 3 } });
      result.current.dispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', maxLP: 4, amount: 20 } });
    });
    expect(result.current.state.playState.conditions.some((c) => c.key === 'Bewusstlos')).toBe(true);
    expect(result.current.state.playState.wundschock).toBeUndefined();
  });
});

let stand: CharacterState | null = null;
const Huelle: React.FC = () => {
  const { state, dispatch } = useCharacterState();
  const calc = useCalculations(state);
  stand = state;
  React.useEffect(() => {
    dispatch({ type: 'SET_MONEY', payload: { solare: 0, lunare: 1, telare: 0 } });
    dispatch({ type: 'ADD_MASTERY', payload: { skill: 'Handwerk', mastery: { id: 'Geselle', name: 'Geselle', tier: 1, cost: 0, isFree: true, isCreationBonus: false, source: 'GRW' } } });
  }, []);
  return <CharacterContext.Provider value={{ state, dispatch, calc }}><PlaySessionProvider><Werkstatt onClose={() => {}} /></PlaySessionProvider></CharacterContext.Provider>;
};

describe('Werkstatt', () => {
  it('zu wenig Geld: Projekt startet nicht, Auswahl und Verbesserungen bleiben', () => {
    localStorage.clear();
    render(<Huelle />);
    fireEvent.change(screen.getByTestId('werkstatt-suche'), { target: { value: 'Breitschw' } });
    fireEvent.click(screen.getAllByTestId('werkstatt-treffer')[0]);
    const schaden = screen.getAllByRole('button', { name: / erhöhen$/ })[3];
    expect(schaden.getAttribute('aria-label')).toMatch(/^Waffenschaden/);
    fireEvent.click(schaden);
    expect(screen.getByRole('button', { name: 'Negative Qualität verringern' })).toBeTruthy();
    fireEvent.click(screen.getByTestId('herstellen-start'));
    expect(stand!.playState.erweiterteProben).toBeUndefined();
    expect(stand!.money).toEqual({ solare: 0, lunare: 1, telare: 0 });
    expect(screen.getByTestId('herstellen-werte').textContent).toContain('gegen 22');
  });
});
