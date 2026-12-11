/**
 * Stand 95: Befunde der vierten Testrunde.
 * - „Nur gewöhnliche Sterbliche“: keine Splittergaben und kein Einsetzen von Splitterpunkten im Spielmodus
 * - Schadensdialog: „Betäubungsschaden anwenden“ statt „Betäubungs- Schaden“
 */
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { useCharacterState } from '../../hooks/useCharacterState';
import { useCalculations } from '../../hooks/useCalculations';
import { CharacterContext } from '../../context/CharacterContext';
import { PlaySessionProvider } from '../../context/PlaySessionContext';
import { PlaySharedVitals } from '../../components/play/PlaySharedVitals';
import { setzeSystemanpassungen } from '../bruecke';

const Huelle: React.FC = () => {
  const { state, dispatch } = useCharacterState();
  const calc = useCalculations(state);
  return <CharacterContext.Provider value={{ state, dispatch, calc }}><PlaySessionProvider><PlaySharedVitals /></PlaySessionProvider></CharacterContext.Provider>;
};

afterEach(() => setzeSystemanpassungen([], false));

describe('Splitterpunkte mit „Nur gewöhnliche Sterbliche“', () => {
  it('ohne Systemanpassungen: Splittergaben und neue Spielsitzung da', () => {
    localStorage.clear();
    render(<Huelle />);
    expect(screen.getByTestId('sp-neue-sitzung')).toBeTruthy();
    expect(screen.queryByTestId('sp-entfaellt')).toBeNull();
  });
  it('mit „Nur gewöhnliche Sterbliche“: Hinweis statt Knöpfen', () => {
    localStorage.clear();
    setzeSystemanpassungen(['nur_sterbliche'], false);
    render(<Huelle />);
    expect(screen.getByTestId('sp-entfaellt').textContent).toMatch(/Nur gewöhnliche Sterbliche/);
    expect(screen.queryByTestId('sp-neue-sitzung')).toBeNull();
  });
});
