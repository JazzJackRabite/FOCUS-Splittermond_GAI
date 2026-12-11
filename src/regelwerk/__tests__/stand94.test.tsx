/**
 * Stand 94: Befunde der dritten Testrunde mit fünf Charakteren.
 * - Relikt: Wertänderungen ohne Grundgegenstand werden gemeldet
 * - Reserven plündern nur einmal im Jahr (GRW S. 77), übersteht das Zurücksetzen des Spielstands
 * - Schwächen entfallen in der Erschaffung mit „Nur gewöhnliche Sterbliche“
 * - Zähler im Zauberdialog und in der Profilliste sind benannt
 */
import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Katalog } from '../katalog';
import { basisAusDateien } from './hilfen';
import { pruefeRelikt, reliktBaukasten, reliktBausteine } from '../relikte';
import { baseCharacterReducer, DEFAULT_STATE, useCharacterState } from '../../hooks/useCharacterState';
import { useCalculations } from '../../hooks/useCalculations';
import { CharacterContext } from '../../context/CharacterContext';
import { Startausruestung } from '../../features/inventory/Startausruestung';
import type { CharacterState, Relikt } from '../../types';
import { listenSperre } from '../listenAuswahl';
import { getResolvedStrengths } from '../../utils/gameResourceManager';

const b = basisAusDateien(); const K = new Katalog(b.manifest, [b.basis]);
const relikt = (x: Partial<Relikt>): Relikt => ({ id: 'r1', name: 'Test', punkte: 2, art: 'nahkampfwaffe', bausteine: [], inventarId: 'i1', ...x });

describe('Relikt ohne Grundgegenstand', () => {
  const bk = reliktBaukasten(K)!; const bs = reliktBausteine(K, bk);
  const r = relikt({ bausteine: [{ id: 'grw:verbesserung:waffenschaden-1', anzahl: 2 }] });
  it('Waffenschaden ohne Katalog-Gegenstand: Warnung (sperrt das Speichern)', () => {
    expect(pruefeRelikt(r, bs, bk, null).warnungen.join()).toMatch(/ohne Grundgegenstand aus dem Katalog fehlt der Ausgangswert/);
  });
  it('nicht geprüfter Grundgegenstand (undefined): keine Warnung', () => {
    expect(pruefeRelikt(r, bs, bk).warnungen).toEqual([]);
  });
});

let stand: CharacterState | null = null;
const Huelle: React.FC = () => {
  const { state, dispatch } = useCharacterState();
  const calc = useCalculations(state);
  stand = state;
  React.useEffect(() => {
    dispatch({ type: 'SET_MONEY', payload: { solare: 0, lunare: 0, telare: 0 } });
    dispatch({ type: 'ADD_RESOURCE', payload: { name: 'Vermögen', level: 1, source: 'creation' } });
  }, []);
  return <CharacterContext.Provider value={{ state, dispatch, calc }}><Startausruestung /></CharacterContext.Provider>;
};

describe('Reserven plündern (GRW S. 77)', () => {
  it('einmal im Jahr; „Neues Jahr“ gibt es wieder frei', () => {
    localStorage.clear();
    render(<Huelle />);
    fireEvent.click(screen.getByTestId('reserven-pluendern'));
    const nachher = stand!.money!.lunare;
    expect(nachher).toBeGreaterThan(0);
    expect(screen.queryByTestId('reserven-pluendern')).toBeNull();
    expect(screen.getByTestId('reserven-genutzt')).toBeTruthy();
    fireEvent.click(screen.getByTestId('reserven-neues-jahr'));
    expect(screen.getByTestId('reserven-pluendern')).toBeTruthy();
    expect(stand!.money!.lunare).toBe(nachher);
  });
  it('das Zurücksetzen des Spielstands hebt die Sperre nicht auf', () => {
    let s: CharacterState = { ...DEFAULT_STATE, playState: { ...DEFAULT_STATE.playState, reservenGepluendert: true } };
    s = baseCharacterReducer(s, { type: 'PLAY_RESET', payload: { maxLP: 5, maxFocus: 5, maxSplitter: 3 } });
    expect(s.playState.reservenGepluendert).toBe(true);
  });
});

describe('einmal pro Heldengrad, gleich aus welcher Quelle (Entscheidung 11.12.2026)', () => {
  // Paketdaten: Stärke mit `mehrfach_waehlbar.je_heldengrad`, ohne Namen im Code
  const daten = getResolvedStrengths().find((s) => (s as { jeHeldengrad?: number }).jeHeldengrad === 1)!;
  const rasse = { name: daten.name, level: 1, source: 'creation', isRacial: true, isFree: true, pointCost: 0 };
  it('Rassenstärke zählt: in der Erschaffung kein zweites Mal', () => {
    expect(daten).toBeTruthy();
    expect(listenSperre('strength', daten as never, daten.name, 'creation', [rasse], 1).grund).toMatch(/Einmal pro Heldengrad/);
    expect(listenSperre('strength', daten as never, daten.name, 'creation', [], 1).restStufen).toBe(1);
  });
  it('ab Heldengrad 2 wieder eine Wahl', () => {
    expect(listenSperre('strength', daten as never, daten.name, 'xp', [rasse], 2)).toEqual({ grund: null, restStufen: 1, vorhanden: 1 });
    expect(listenSperre('strength', daten as never, daten.name, 'xp', [rasse, { ...rasse, isRacial: false, source: 'xp' }], 2).grund).toMatch(/Einmal pro Heldengrad/);
  });
});
