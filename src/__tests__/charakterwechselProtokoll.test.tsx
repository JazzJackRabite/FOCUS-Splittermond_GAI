/**
 * Charakterwechsel: Protokoll, „Rückgängig“ und offene Würfeldialoge gehören zum geladenen Charakter.
 * Ohne Leeren hätte „Rückgängig“ den Spielstand des vorigen Charakters in den neuen geschrieben.
 */
import React from 'react';
import { describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { CharacterContext } from '../context/CharacterContext';
import { PlaySessionProvider, usePlaySession } from '../context/PlaySessionContext';
import { useCharacterState } from '../hooks/useCharacterState';
import { useCalculations } from '../hooks/useCalculations';
import { setActiveProfileId } from '../hooks/useLocalStorage';

let api: ReturnType<typeof usePlaySession> | null = null;
const Sonde: React.FC = () => {
  api = usePlaySession();
  return <span data-testid="stand">{api.protocolHistory.length}/{api.playHistory.length}/{api.rollConfig ? 'offen' : 'zu'}</span>;
};
const Huelle: React.FC<{ nr: number }> = () => {
  const { state, dispatch } = useCharacterState();
  const calc = useCalculations(state);
  return (
    <CharacterContext.Provider value={{ state, dispatch, calc }}>
      <PlaySessionProvider><Sonde /></PlaySessionProvider>
    </CharacterContext.Provider>
  );
};

describe('Charakterwechsel', () => {
  it('leert Protokoll, Rückgängig-Verlauf und offene Probe', () => {
    setActiveProfileId('char_test_a');
    const { rerender } = render(<Huelle nr={1} />);
    act(() => {
      api!.logEintrag({ category: 'info' as never, title: 'Test' });
      api!.pushPlayHistory();
      api!.setRollConfig({ skillName: 'Athletik', baseValue: 10 });
    });
    expect(screen.getByTestId('stand').textContent).not.toBe('0/0/zu');
    setActiveProfileId('char_test_b');
    rerender(<Huelle nr={2} />);
    expect(screen.getByTestId('stand').textContent).toBe('0/0/zu');
  });
});
