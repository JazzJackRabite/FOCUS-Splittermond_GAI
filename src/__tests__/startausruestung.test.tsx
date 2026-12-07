/**
 * Stand 82: Startausrüstung (GRW S. 26), verfügbares Geld (S. 77), Gruppierte Fertigkeiten (S. 93).
 */
import React, { useEffect } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RollModal } from '../components/play/RollModal';
import { Startausruestung } from '../features/inventory/Startausruestung';
import { CharacterContext } from '../context/CharacterContext';
import { PlaySessionProvider } from '../context/PlaySessionContext';
import { DEFAULT_STATE, useCharacterState } from '../hooks/useCharacterState';
import { useCalculations } from '../hooks/useCalculations';
import { startausruestung, verfuegbaresGeld } from '../regelwerk/startausruestung';
import { gruppierteFertigkeit } from '../regelwerk/gruppiert';
import { egBegrenzen, erfolgsgrade } from '../regelwerk/proben';
import type { CharacterState } from '../types';

describe('Daten', () => {
  it('Startausrüstung', () => {
    const s = startausruestung()!;
    expect(s.fest.map((t) => [t.name, t.anzahl])).toEqual(expect.arrayContaining([['Decke', 1], ['Marschration (pro Tag)', 3], ['robuste Kleidung', 1]]));
    expect(s.wahl.map((w) => w.length)).toEqual([1, 2]);
    expect(s.wahl[0][0].anzahl).toBe(5);
    expect(s.wahl[1][1].name).toBe('Lampenöl');
    expect([s.handwerkszeugTelare, s.waffeTelare, s.weitereWaffe]).toEqual([3500, 1000, true]);
  });
  it('Verfügbares Geld', () => {
    const r = verfuegbaresGeld(1)!;
    expect([r.text, r.telare, r.monate, r.stufenTiefer, r.jeJahr]).toEqual(['10 Lunare', 1000, 3, 1, 1]);
    expect(verfuegbaresGeld(-2)!.telare).toBe(0);
  });
  it('Gruppierte Fertigkeiten', () => {
    expect(gruppierteFertigkeit('Handwerk')!.meisterschaften.map((m) => [m.name, m.maxEg])).toEqual([['Geselle', 2], ['Fachmann', 3], ['Meister', null]]);
    expect(gruppierteFertigkeit('Athletik')).toBeNull();
    expect(egBegrenzen(erfolgsgrade(30, 15), 1).eg).toBe(1);
    const t = erfolgsgrade(30, 15, false, true);
    expect(egBegrenzen(t, 1).eg).toBe(1 + (t.eg - 5));
    expect(egBegrenzen(erfolgsgrade(30, 15), null).eg).toBe(5);
  });
});

const Rahmen: React.FC<{ children: React.ReactNode; mehr?: Partial<CharacterState> }> = ({ children, mehr }) => {
  const { state, dispatch } = useCharacterState();
  const calc = useCalculations(state);
  useEffect(() => { dispatch({ type: 'LOAD_STATE', payload: { ...DEFAULT_STATE, playState: { ...DEFAULT_STATE.playState, healthSlots: Array.from({ length: 20 }, () => ({ type: 'empty' as const })) }, ...mehr } }); }, []);
  return <CharacterContext.Provider value={{ state, dispatch, calc }}><PlaySessionProvider>{children}<pre data-testid="inv">{JSON.stringify(state.inventory ?? [])}</pre></PlaySessionProvider></CharacterContext.Provider>;
};
const inv = () => JSON.parse(screen.getByTestId('inv').textContent!) as { name: string; quantity: number; startausruestung?: string }[];

describe('Inventar', () => {
  it('Grundausstattung eintragen, zweite Wahl', () => {
    render(<Rahmen><Startausruestung /></Rahmen>);
    fireEvent.click(screen.getAllByTestId('grund-wahl')[1]);
    fireEvent.click(screen.getByTestId('grund-eintragen'));
    const l = inv();
    expect(l.every((x) => x.startausruestung === 'grund')).toBe(true);
    expect(l.map((x) => x.name)).toEqual(expect.arrayContaining(['Decke', startausruestung()!.wahl[1][0].name, 'Lampenöl']));
    expect(l.find((x) => x.name === 'Marschration (pro Tag)')!.quantity).toBe(3);
    expect(screen.queryByTestId('grund-eintragen')).toBeNull();
  });
  it('Grundausstattung schon vorhanden (Archetyp): kein zweites Eintragen', () => {
    const inventory = startausruestung()!.fest.map((t, i) => ({ id: `g${i}`, name: t.name, type: 'gear' as const, quantity: 1 }));
    render(<Rahmen mehr={{ inventory }}><Startausruestung /></Rahmen>);
    expect(screen.queryByTestId('grund-eintragen')).toBeNull();
  });
  it('Freie Waffe über 10 Lunare gesperrt, Handwerkszeug gezählt', () => {
    const inventory = [{ id: 'w', name: 'Teure Klinge', type: 'weapon' as const, quantity: 1, price: '12 L' }, { id: 'h', name: 'Werkzeug', type: 'gear' as const, quantity: 1, price: '20 L' }];
    render(<Rahmen mehr={{ inventory }}><Startausruestung /></Rahmen>);
    fireEvent.change(screen.getByTestId('start-markieren'), { target: { value: 'w' } });
    fireEvent.click(screen.getByTestId('als-startwaffe'));
    expect(inv().find((x) => x.name === 'Teure Klinge')!.startausruestung).toBeUndefined();
    fireEvent.change(screen.getByTestId('start-markieren'), { target: { value: 'h' } });
    fireEvent.click(screen.getByTestId('als-handwerkszeug'));
    expect(screen.getByTestId('handwerkszeug-summe').textContent).toMatch(/^Handwerkszeug: 20 L von höchstens 35 L/);
  });
  it('Reserven angreifen', () => {
    const resourcesList = [{ name: 'Vermögen', level: 1, source: 'creation' }];
    render(<Rahmen mehr={{ resourcesList, money: { solare: 0, lunare: 2, telare: 0 } }}><Startausruestung /></Rahmen>);
    expect(screen.getByTestId('reserven').textContent).toMatch(/10 Lunare/);
  });
});

describe('Würfeldialog', () => {
  it('Gruppierte Fertigkeit: Meisterschaft im Schwerpunkt wählen', () => {
    const masteries = { Handwerk: [{ id: 'm1', name: 'Geselle', tier: 1, cost: 0, isFree: true, isCreationBonus: false, source: 'GRW', userNote: 'Schmiedekunst' }] };
    render(<Rahmen mehr={{ masteries } as Partial<CharacterState>}><RollModal wuerfelnder="held" skillName="Handwerk" baseValue={8} onClose={() => {}} /></Rahmen>);
    const sel = screen.getByTestId('gruppiert-wahl') as HTMLSelectElement;
    expect([...sel.options].map((o) => o.textContent)).toEqual(['keine passende (höchstens 1 EG)', 'Geselle (Schmiedekunst) (höchstens 2 EG)']);
  });
});
