/**
 * Stand 84: Kreaturmerkmale mit Wirkung (GRW S. 263–265).
 */
import React, { useEffect } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RollModal } from '../components/play/RollModal';
import { CharacterContext } from '../context/CharacterContext';
import { KreaturContext } from '../context/KreaturContext';
import { PlaySessionProvider } from '../context/PlaySessionContext';
import { DEFAULT_STATE, useCharacterState } from '../hooks/useCharacterState';
import { useCalculations } from '../hooks/useCalculations';
import { feiglingSchwierigkeit, kreaturWerte, kreaturWundabzug, kreaturZustaende, merkmalLesen } from '../regelwerk/kreaturmerkmale';

describe('Merkmale lesen', () => {
  it('mit Parameter und Stufe', () => {
    const r = merkmalLesen('Resistenz gegen Feuerschaden 2')!;
    expect([r.eintrag.name, r.parameter, r.stufe]).toEqual(['Resistenz gegen', 'Feuerschaden', 2]);
    const v = merkmalLesen('Verwundbarkeit gegen Lichtschaden')!;
    expect([v.eintrag.name, v.parameter, v.stufe]).toEqual(['Verwundbarkeit gegen', 'Lichtschaden', undefined]);
    expect(merkmalLesen('Furchterregend (15)')!.stufe).toBe(15);
    expect(merkmalLesen('Erschöpfungsresistenz 4')!.stufe).toBe(4);
    expect(merkmalLesen('Unbekannt')).toBeNull();
  });
  it('Wirkungen', () => {
    const w = kreaturWerte(['Dämmersicht', 'Schmerzresistenz', 'Feigling', 'Erschöpfungsresistenz 2', 'Resistenz gegen Feuerschaden 2', 'Verwundbarkeit gegen Lichtschaden', 'Konzentrationsstärke']);
    expect(w.nurStandardwurf).toMatch(/Kreatur/);
    expect(w.licht).toMatchObject({ stufen: 2, nichtAbStufe: 5 });
    expect(kreaturWundabzug(-2, w)).toBe(-1);
    expect([1, 2, 3, 4].map((n) => feiglingSchwierigkeit(w, n))).toEqual([15, 20, 25, 25]);
    expect(kreaturZustaende([{ key: 'Erschöpft', level: 3 }, { key: 'Blutend', level: 1 }], w)).toEqual([{ key: 'Erschöpft', level: 1 }, { key: 'Blutend', level: 1 }]);
    expect(w.resistenzen).toEqual([{ schadensart: 'Feuerschaden', wert: 2, quelle: 'Resistenz gegen Feuerschaden 2' }, { schadensart: 'Lichtschaden', wert: 0, faktor: 2, quelle: 'Verwundbarkeit gegen Lichtschaden' }]);
    expect(w.konzentration).toMatchObject({ wert: 3, fertigkeit: 'Entschlossenheit' });
    expect(kreaturWerte(['Taktiker']).nurStandardwurf).toBeNull();
    expect(kreaturWundabzug(-4, kreaturWerte(['Schmerzimmunität']))).toBe(0);
    expect(kreaturWerte(['Dunkelsicht']).keineLichtabzuege).toBe('Dunkelsicht');
  });
});

const Rahmen: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { state, dispatch } = useCharacterState();
  const calc = useCalculations(state);
  useEffect(() => { dispatch({ type: 'LOAD_STATE', payload: { ...DEFAULT_STATE, playState: { ...DEFAULT_STATE.playState, healthSlots: Array.from({ length: 20 }, () => ({ type: 'empty' as const })) } } }); }, []);
  return <CharacterContext.Provider value={{ state, dispatch, calc }}><PlaySessionProvider>{children}</PlaySessionProvider></CharacterContext.Provider>;
};

describe('Würfeldialog einer Kreatur', () => {
  it('ohne Taktiker nur Standardwurf; Konzentrationsstärke als Bonus', () => {
    render(<Rahmen><KreaturContext.Provider value={kreaturWerte(['Konzentrationsstärke'])}>
      <RollModal wuerfelnder="begleiter" skillName="Wolf: Entschlossenheit" baseValue={8} onClose={() => {}} />
    </KreaturContext.Provider></Rahmen>);
    expect(screen.getByTestId('wurfart-zwang').textContent).toMatch(/nur Standardwurf erlaubt/);
    expect((screen.getByRole('button', { name: 'Sicherheit' }) as HTMLButtonElement).disabled).toBe(true);
    expect(document.body.textContent).toMatch(/Konzentrationsstärke/);
  });
  it('mit Taktiker alle Wurfarten', () => {
    render(<Rahmen><KreaturContext.Provider value={kreaturWerte(['Taktiker'])}>
      <RollModal wuerfelnder="begleiter" skillName="Jaguar: Wahrnehmung" baseValue={8} onClose={() => {}} />
    </KreaturContext.Provider></Rahmen>);
    expect(screen.queryByTestId('wurfart-zwang')).toBeNull();
  });
});
