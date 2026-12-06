/**
 * Stand 78: Auswirkungen der allgemeinen Fertigkeiten je Ergebnis (GRW S. 106–139), Text und feste Folgen aus dem Paket.
 */
import React, { useEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { RollModal } from '../components/play/RollModal';
import { auswirkung, ergebnisStufe, folgeBetrag, folgeSchwierigkeit } from '../regelwerk/auswirkungen';
import { AuswirkungAnzeige } from '../components/play/AuswirkungAnzeige';
import { CharacterContext } from '../context/CharacterContext';
import { PlaySessionProvider } from '../context/PlaySessionContext';
import { baseCharacterReducer, DEFAULT_STATE, useCharacterState } from '../hooks/useCharacterState';
import { useCalculations } from '../hooks/useCalculations';
import type { CharacterState } from '../types';

describe('Einstufung und Daten', () => {
  it('Ergebnisstufen', () => {
    expect(ergebnisStufe(-1, 0, false)).toBe('Knapp misslungen');
    expect(ergebnisStufe(-4, -1, false)).toBe('Misslungen');
    expect(ergebnisStufe(-20, -6, false)).toBe('Verheerend');
    expect(ergebnisStufe(16, 5, false)).toBe('Herausragend');
    expect(ergebnisStufe(0, 0, false)).toBe('Gelungen');
  });
  it('Akrobatik: Text und Folgen je Stufe', () => {
    const v = auswirkung('Akrobatik', 'Verheerend')!;
    expect(v.text).toMatch(/2W6 Schaden/);
    expect(v.folgen.map((f) => f.art)).toEqual(['schaden', 'zustand']);
    expect(v.folgen[1].zustandName).toBe('liegend');
    const m = auswirkung('Akrobatik', 'Misslungen')!.folgen[0];
    expect(m).toMatchObject({ art: 'folgeprobe', folgeFertigkeit: 'Akrobatik', schwierigkeit: 20 });
    expect(folgeSchwierigkeit(m, -2)).toBe(22);
    const k = auswirkung('Akrobatik', 'Knapp misslungen')!;
    expect(k.folgen.map((f) => f.art)).toEqual(['gilt_als_gelungen', 'schaden']);
    expect(auswirkung('Akrobatik', 'Herausragend')!.folgen[0]).toMatchObject({ art: 'bonus', wert: 3, dauer: '24h', bonusFertigkeiten: ['Akrobatik'] });
  });
  it('Namen in der Schreibweise des Editors, je negativem EG', () => {
    expect(auswirkung('Geschichte & Mythen', 'Knapp misslungen')!.folgen[0]).toMatchObject({ art: 'wiederholung', malus: -3, kumulativ: true, warten_ticks: 10 });
    const s = auswirkung('Schwimmen', 'Misslungen')!.folgen[0];
    expect(folgeBetrag(s, -2)).toBe(6);
    const d = auswirkung('Darbietung', 'Misslungen')!.folgen[0];
    expect(folgeBetrag(d, -3)).toBe(-3);
    expect(auswirkung('Jagdkunst', 'Knapp misslungen')!.folgen[0]).toMatchObject({ folgeFertigkeit: 'Naturkunde', bei_erfolg_gelungen: true });
    expect(auswirkung('Entschlossenheit', 'Verheerend')!.folgen[0]).toMatchObject({ zustandName: 'Erschöpft', stufe: 2 });
    expect(auswirkung('Alchemie', 'Gelungen')).toBeNull();
  });
});

describe('Anzeige im Würfeldialog', () => {
  const Huelle: React.FC<{ fertigkeit: string; differenz: number; eg: number; onState: (s: CharacterState) => void; onW?: (m: number, k: boolean) => void }> = ({ fertigkeit, differenz, eg, onState, onW }) => {
    const { state, dispatch } = useCharacterState();
    const calc = useCalculations(state);
    useEffect(() => { dispatch({ type: 'LOAD_STATE', payload: { ...DEFAULT_STATE, playState: { ...DEFAULT_STATE.playState, healthSlots: Array.from({ length: 20 }, () => ({ type: 'empty' as const })) } } }); }, []);
    onState(state);
    return (
      <CharacterContext.Provider value={{ state, dispatch, calc }}><PlaySessionProvider>
        <AuswirkungAnzeige fertigkeit={fertigkeit} differenz={differenz} eg={eg} patzer={false} onWiederholen={onW} />
      </PlaySessionProvider></CharacterContext.Provider>
    );
  };
  it('knapp misslungen bei Athletik: gelingt trotzdem, 1 Schaden', () => {
    let s: CharacterState = DEFAULT_STATE;
    render(<Huelle fertigkeit="Athletik" differenz={-1} eg={0} onState={(x) => { s = x; }} />);
    expect(screen.getByTestId('auswirkung-gelingt')).toBeTruthy();
    fireEvent.click(screen.getByTestId('auswirkung-schaden'));
    expect(s.playState.healthSlots.filter((x) => x.type === 'consumed').length).toBe(1);
  });
  it('herausragend bei Zähigkeit: Bonus merken', () => {
    let s: CharacterState = DEFAULT_STATE;
    render(<Huelle fertigkeit="Zähigkeit" differenz={16} eg={5} onState={(x) => { s = x; }} />);
    fireEvent.click(screen.getByTestId('auswirkung-bonus'));
    expect(s.playState.vorgemerkteBoni).toEqual([expect.objectContaining({ wert: 3, dauer: '24h', fertigkeiten: ['Zähigkeit'] })]);
  });
  it('knapp misslungen bei Wahrnehmung: erneuter Versuch −3 kumulativ', () => {
    const aufrufe: [number, boolean][] = [];
    render(<Huelle fertigkeit="Wahrnehmung" differenz={-2} eg={0} onState={() => {}} onW={(m, k) => aufrufe.push([m, k])} />);
    fireEvent.click(screen.getByTestId('auswirkung-wiederholen'));
    expect(aufrufe).toEqual([[-3, true]]);
  });
  it('Neuer Tag hebt zeitlich begrenzte gemerkte Boni auf', () => {
    const s0: CharacterState = { ...DEFAULT_STATE, playState: { ...DEFAULT_STATE.playState, vorgemerkteBoni: [
      { id: 'a', quelle: 'x', wert: 3, dauer: '24h', fertigkeiten: [] }, { id: 'b', quelle: 'y', wert: -2, dauer: 'bis_aufgehoben', fertigkeiten: [] }] } };
    expect(baseCharacterReducer(s0, { type: 'PLAY_NEUER_TAG' }).playState.vorgemerkteBoni!.map((b) => b.id)).toEqual(['b']);
  });
});

describe('Gemerkter Bonus im Würfeldialog', () => {
  it('angeboten, eingerechnet und erst beim Schließen verbraucht', () => {
    let s: CharacterState = DEFAULT_STATE;
    const Rahmen: React.FC<{ offen: boolean }> = ({ offen }) => {
      const { state, dispatch } = useCharacterState();
      const calc = useCalculations(state);
      useEffect(() => { dispatch({ type: 'LOAD_STATE', payload: { ...DEFAULT_STATE, playState: { ...DEFAULT_STATE.playState,
        vorgemerkteBoni: [{ id: 'g', quelle: 'Geschichte & Mythen herausragend', wert: 3, dauer: 'einmalig', fertigkeiten: [] }] } } }); }, []);
      s = state;
      return <CharacterContext.Provider value={{ state, dispatch, calc }}>{offen && <RollModal wuerfelnder="held" skillName="Darbietung" baseValue={8} onClose={() => {}} />}</CharacterContext.Provider>;
    };
    const { rerender } = render(<Rahmen offen />);
    fireEvent.click(screen.getByRole('button', { name: /Geschichte & Mythen herausragend/ }));
    vi.useFakeTimers();
    const z = vi.spyOn(Math, 'random').mockReturnValue(0.55);
    fireEvent.click(screen.getByRole('button', { name: /Würfeln!/ }));
    act(() => { vi.advanceTimersByTime(1000); });
    z.mockRestore(); vi.useRealTimers();
    expect(document.body.textContent).toMatch(/\+ 3 \(Mod\.\)/);
    expect(s.playState.vorgemerkteBoni).toHaveLength(1);
    rerender(<Rahmen offen={false} />);
    expect(s.playState.vorgemerkteBoni).toEqual([]);
  });
});
