/**
 * Rückgängig im Spiel: jede Änderung am Spielzustand ist ein Schritt, auch ohne eigenen Protokolleintrag; Geld und Gegenstände desselben
 * Ereignisses gehen mit zurück; der Pfeil in der Kopfzeile nimmt nie eine Steigerung zurück, während man im Spiel oder Inventar ist.
 */
import React from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { act, render } from '@testing-library/react';
import { CharacterContext, useCharacter } from '../context/CharacterContext';
import { PlaySessionProvider, usePlaySession } from '../context/PlaySessionContext';
import { DEFAULT_STATE, useCharacterState } from '../hooks/useCharacterState';
import { useCalculations } from '../hooks/useCalculations';
import type { CharacterAction, InventoryItem } from '../types';

let ctx: ReturnType<typeof useCharacterState>; let spiel: ReturnType<typeof usePlaySession>; let tue: (a: CharacterAction) => void;
const Sonde: React.FC = () => { spiel = usePlaySession(); tue = useCharacter().dispatch; return null; };
const App: React.FC = () => {
  ctx = useCharacterState(); const calc = useCalculations(ctx.state);
  return <CharacterContext.Provider value={{ state: ctx.state, dispatch: ctx.dispatch, calc } as never}><PlaySessionProvider><Sonde /></PlaySessionProvider></CharacterContext.Provider>;
};
const seil: InventoryItem = { id: 'seil', name: 'Seil', type: 'gear', quantity: 3, weight: 1 } as InventoryItem;
const zurueck = () => act(() => spiel.handleUndoPlay());
beforeEach(() => {
  localStorage.clear(); render(<App />);
  act(() => ctx.dispatch({ type: 'LOAD_STATE', payload: { ...DEFAULT_STATE, name: 'X', mode: 'play', creationFinalized: true, inventory: [seil], money: { solare: 0, lunare: 5, telare: 0 } } } as never));
});

describe('Verlauf im Spiel', () => {
  it('„Neuer Tag“ und Umgebung lassen sich zurücknehmen', () => {
    act(() => ctx.dispatch({ type: 'PLAY_FELDER', payload: { alchemikaSeitRuhe: 2 } }));
    act(() => tue({ type: 'PLAY_REST_HEAL', payload: { konAmount: 0, wilAmount: 0 } })); expect(ctx.state.playState.ruhephasenTag).toBe(1);
    act(() => tue({ type: 'PLAY_NEUER_TAG' })); expect(ctx.state.playState.ruhephasenTag).toBe(0);
    zurueck(); expect(ctx.state.playState.ruhephasenTag).toBe(1);
    zurueck(); expect(ctx.state.playState.alchemikaSeitRuhe).toBe(2); expect(spiel.playHistory).toHaveLength(0);
  });
  it('mehrere Teile im selben Augenblick sind ein Schritt; Geld, neue und verbrauchte Gegenstände gehen mit zurück, egal in welcher Reihenfolge', () => {
    act(() => {
      tue({ type: 'SET_MONEY', payload: { lunare: 1 } });
      tue({ type: 'PLAY_FELDER', payload: { reservenGepluendert: true } });
      tue({ type: 'UPDATE_INVENTORY_ITEM', payload: { id: 'seil', updates: { quantity: 1, desc: 'geflickt' } } });
      tue({ type: 'ADD_INVENTORY_ITEM', payload: { ...seil, id: 'neu', name: 'Netz', quantity: 1 } });
      tue({ type: 'SET_MONEY', payload: { lunare: 0, telare: 50 } });
    });
    expect(spiel.playHistory).toHaveLength(1); expect(ctx.state.inventory).toHaveLength(2);
    zurueck();
    expect(ctx.state.playState.reservenGepluendert).toBeUndefined(); expect(ctx.state.money).toEqual({ solare: 0, lunare: 5, telare: 0 });
    expect(ctx.state.inventory).toHaveLength(1); expect(ctx.state.inventory![0]).toMatchObject({ id: 'seil', quantity: 3 }); expect(ctx.state.inventory![0].desc).toBeUndefined();
  });
  it('Späteres bleibt: nur der Betrag und die Menge des Ereignisses gehen zurück', async () => {
    act(() => { tue({ type: 'PLAY_FELDER', payload: { reservenGepluendert: true } }); tue({ type: 'SET_MONEY', payload: { lunare: 15 } }); tue({ type: 'UPDATE_INVENTORY_ITEM', payload: { id: 'seil', updates: { quantity: 2 } } }); });
    await Promise.resolve();
    act(() => { tue({ type: 'SET_MONEY', payload: { lunare: 12 } }); tue({ type: 'UPDATE_INVENTORY_ITEM', payload: { id: 'seil', updates: { quantity: 7 } } }); });
    expect(spiel.playHistory).toHaveLength(1); zurueck();
    expect(ctx.state.money!.lunare).toBe(2); expect(ctx.state.inventory![0].quantity).toBe(8);
  });
  it('Kaufen allein ist kein Spielschritt', () => {
    act(() => { tue({ type: 'SET_MONEY', payload: { lunare: 1 } }); tue({ type: 'ADD_INVENTORY_ITEM', payload: { ...seil, id: 'x' } }); });
    expect(spiel.playHistory).toHaveLength(0);
  });
  it('„Rückgängig“ in einer Meldung trifft nur den eigenen Eintrag, nicht einen späteren Schritt ohne Eintrag', () => {
    act(() => spiel.logAndDispatch({ type: 'PLAY_FELDER', payload: { alchemikaSeitRuhe: 1 } }, { category: 'misc', title: 'Trank getrunken' }));
    act(() => tue({ type: 'PLAY_FELDER', payload: { umgebung: { licht: 1 } as never } }));
    act(() => spiel.nimmZurueck('Trank getrunken')); expect(ctx.state.playState.alchemikaSeitRuhe).toBe(1);
    zurueck(); act(() => spiel.nimmZurueck('Trank getrunken')); expect(ctx.state.playState.alchemikaSeitRuhe).toBeUndefined();
  });
  it('Zauber, der einen Zustand um eine Stufe senkt, kostet trotzdem Fokus', () => {
    act(() => { ctx.dispatch({ type: 'PLAY_ADD_CONDITION', payload: { id: 'e', key: 'Erschöpft', level: 3 } }); spiel.setCastSpellTarget({ name: 'Probezauber', school: 'Heilungsmagie', grade: 1 } as never); });
    act(() => spiel.handleCastSpellSuccess({ spell: { name: 'Probezauber' }, exhaustedFocus: 4, channeledFocus: 0, consumedFocus: 1, modificationsSummary: [], eg: 1, effectiveCastTicks: 3, healSelf: { removeCondition: 'Erschöpft', label: '' } } as never));
    expect(ctx.state.playState.conditions).toEqual([{ id: 'e', key: 'Erschöpft', level: 2 }]);
    expect(ctx.state.playState.focus).toEqual({ exhausted: 4, channeled: 0, consumed: 1 });
    zurueck(); expect(ctx.state.playState.focus.exhausted).toBe(0); expect(ctx.state.playState.conditions![0].level).toBe(3);
  });
});
