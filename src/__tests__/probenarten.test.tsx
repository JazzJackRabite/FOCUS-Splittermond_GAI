/**
 * Probenarten (GRW S. 17–21): Orientierungswerte der Schwierigkeit, erweiterte Probe mit Fortschrittspunkten und
 * Höchstzahl, vergleichende (erweiterte) Probe, Zusammenarbeit. Alle Zahlen aus dem GRW-Paket.
 */
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  erfolgsgrade, erweiterteProbeEintragen, erweiterteRegeln, fortschritt, helferBeitrag, schwierigkeitsstufen,
  vergleich, vergleichsRegeln, zusammenarbeitRegeln,
} from '../regelwerk/proben';
import { RollModal } from '../components/play/RollModal';
import { CharacterContext } from '../context/CharacterContext';
import { useCharacterState } from '../hooks/useCharacterState';
import { useCalculations } from '../hooks/useCalculations';
import type { CharacterState } from '../types';

describe('Schwierigkeit (GRW S. 17)', () => {
  it('Orientierungswerte 15 bis 35 aus dem Paket', () => {
    expect(schwierigkeitsstufen().map((s) => s.wert)).toEqual([15, 20, 25, 30, 35]);
    expect(schwierigkeitsstufen()[1].name).toBe('durchschnittlich');
  });
});

describe('Erweiterte Probe (GRW S. 19)', () => {
  it('gelungen: 1 FP + 1 je EG; misslungen: negative EG; verheerend: alles verloren', () => {
    expect(erweiterteRegeln()).toMatchObject({ fpBeiGelingen: 1, fpJeEg: 1, verheerendAllesVerloren: true, verheerendAbEg: -5, hoechstzahlAusAttributen: true });
    expect(fortschritt(erfolgsgrade(31, 25))).toEqual({ delta: 3, allesVerloren: false }); // 2 EG
    expect(fortschritt(erfolgsgrade(24, 25))).toEqual({ delta: 0, allesVerloren: false }); // knapp misslungen
    expect(fortschritt(erfolgsgrade(18, 25))).toEqual({ delta: -2, allesVerloren: false });
    expect(fortschritt(erfolgsgrade(10, 25))).toEqual({ delta: 0, allesVerloren: true });
    const p = { fp: 4, proben: 2 };
    expect(erweiterteProbeEintragen(p, erfolgsgrade(31, 25))).toEqual({ fp: 7, proben: 3 });
    expect(erweiterteProbeEintragen(p, erfolgsgrade(10, 25))).toEqual({ fp: 0, proben: 3, gescheitert: true });
  });
});

describe('Vergleichende Probe (GRW S. 20)', () => {
  it('Triumph/Patzer ±9 statt EG; Ergebnis des Unterlegenen ist die Schwierigkeit', () => {
    expect(vergleichsRegeln()).toMatchObject({ triumphBonus: 9, patzerMalus: 9 });
    expect(vergleich(20, 23, false, false)).toEqual({ wert: 20, ausgang: 'niederlage', eg: 1 });
    expect(vergleich(20, 23, false, true)).toEqual({ wert: 29, ausgang: 'sieg', eg: 2 });
    expect(vergleich(23, 23, false, false)!.ausgang).toBe('gleichstand');
    expect(vergleichsRegeln()!.gleichstand).toHaveLength(2);
  });
});

describe('Zusammenarbeiten (GRW S. 21)', () => {
  it('Helfende gegen Schwierigkeit −5; Beitrag +1 (+1 je EG) bzw. −1 (−1 je negativem EG)', () => {
    expect(zusammenarbeitRegeln()).toEqual({ helferSchwierigkeit: -5, bonus: 1, jeEg: 1 });
    expect(helferBeitrag(erfolgsgrade(21, 15))).toBe(3);
    expect(helferBeitrag(erfolgsgrade(14, 15))).toBe(-1);
    expect(helferBeitrag(erfolgsgrade(9, 15))).toBe(-3);
  });
});

let stand: CharacterState | null = null;
const Huelle: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { state, dispatch } = useCharacterState();
  const calc = useCalculations(state);
  stand = state;
  return <CharacterContext.Provider value={{ state, dispatch, calc }}>{children}</CharacterContext.Provider>;
};

const wuerfle = (zufall: number) => {
  vi.useFakeTimers();
  const z = vi.spyOn(Math, 'random').mockReturnValue(zufall);
  fireEvent.click(screen.getByRole('button', { name: /Würfeln!/ }));
  act(() => { vi.advanceTimersByTime(1000); });
  z.mockRestore();
  vi.useRealTimers();
};

describe('Würfeldialog: Probenarten', () => {
  it('Schwierigkeit eintragen und Hilfsprobe (−5, Beitrag)', () => {
    render(<Huelle><RollModal wuerfelnder="held" skillName="Handwerk" baseValue={8} onClose={() => {}} /></Huelle>);
    fireEvent.change(screen.getByPlaceholderText('—'), { target: { value: '20' } });
    fireEvent.click(screen.getByTestId('probenart-helfend'));
    wuerfle(0.55); // 8 + 12 = 20 gegen 15: 1 EG → +2
    expect(screen.getByTestId('hilfe-ergebnis').textContent).toContain('+2');
  });
  it('vergleichende Probe: Ergebnis des Kontrahenten, Triumph +9', () => {
    render(<Huelle><RollModal wuerfelnder="held" skillName="Heimlichkeit" baseValue={8} onClose={() => {}} /></Huelle>);
    fireEvent.click(screen.getByTestId('probenart-vergleichend'));
    fireEvent.change(screen.getByPlaceholderText('—'), { target: { value: '23' } });
    wuerfle(0.95); // zwei Zehnen: Triumph, 8 + 20 + 9 = 37
    expect(screen.getByTestId('vergleich-ergebnis').textContent).toContain('Gewonnen');
    expect(screen.getByTestId('vergleich-ergebnis').textContent).toContain('37 gegen 23');
  });
  it('erweiterte Probe: anlegen, Höchstzahl aus Attributen, Fortschritt eintragen', () => {
    render(<Huelle><RollModal wuerfelnder="held" skillName="Handwerk" baseValue={8} attributsumme={5} onClose={() => {}} /></Huelle>);
    fireEvent.change(screen.getByPlaceholderText('—'), { target: { value: '15' } });
    fireEvent.click(screen.getByTestId('probenart-erweitert'));
    fireEvent.change(screen.getByTestId('erweitert-ziel'), { target: { value: '5' } });
    fireEvent.click(screen.getByTestId('erweitert-anlegen'));
    expect(stand!.playState.erweiterteProben).toMatchObject([{ fertigkeit: 'Handwerk', schwierigkeit: 15, zielFp: 5, fp: 0, hoechstzahl: 5 }]);
    wuerfle(0.55); // 20 gegen 15: 1 EG → 2 FP
    fireEvent.click(screen.getByTestId('erweitert-eintragen'));
    expect(stand!.playState.erweiterteProben![0]).toMatchObject({ fp: 2, proben: 1 });
    expect(screen.queryByTestId('erweitert-eintragen')).toBeNull();
    expect(screen.getByTestId('erweitert-stand').textContent).toContain('2/5 FP · Probe 1/5');
  });
});
