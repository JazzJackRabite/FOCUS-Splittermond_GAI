/**
 * Keine Knöpfe mit erfundenen Standardwerten in den Dialogen (Stand 153), kein Standardwert im Feld (Stand 155): Ein Wert ist vorgegeben (Regel, Zauber, Anwendung)
 * oder man trägt ihn selbst ein. Knöpfe, die einen Wert schrittweise ändern (−, +), sind nicht gemeint.
 */
import React from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AttackModal } from '../components/play/AttackModal';
import { CastSpellModal } from '../components/play/CastSpellModal';
import { FocusCostModal } from '../components/play/FocusCostModal';
import { RollModal } from '../components/play/RollModal';
import { XpAddModal } from '../components/modals/XpAddModal';
import { CharacterContext } from '../context/CharacterContext';
import { PlaySessionProvider } from '../context/PlaySessionContext';
import { useCharacterState } from '../hooks/useCharacterState';
import { useCalculations } from '../hooks/useCalculations';
import { CombatMagicTab } from '../components/combat/CombatMagicTab';
import type { Spell } from '../types';

const Huelle: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { state, dispatch } = useCharacterState();
  const calc = useCalculations(state);
  return <CharacterContext.Provider value={{ state, dispatch, calc }}><PlaySessionProvider>{children}</PlaySessionProvider></CharacterContext.Provider>;
};
const nichts = () => {};
const knoepfe = (muster: RegExp) => screen.queryAllByRole('button').map((k) => (k.textContent ?? '').trim()).filter((t) => muster.test(t));
const eintragen = (feld: HTMLElement, wert: string) => { fireEvent.change(feld, { target: { value: wert } }); return (feld as HTMLInputElement).value; };
beforeEach(() => localStorage.clear());

describe('Dialoge ohne Knöpfe für Standardwerte', () => {
  it('Angriff: Verteidigung und Schadensreduktion des Ziels', () => {
    render(<Huelle><AttackModal target={{ weapon: { name: 'Axt', wgs: 11, damage: '1W10+4', range: 'Nahkampf', category: '' }, skillName: 'Hiebwaffen', skillTotal: 12, fertigkeitspunkte: 6 }}
      characterMasteries={[]} splitterpunkte={0} onClose={nichts} onSpendSplitterpunkt={nichts} onAttackSuccess={nichts} onAttackFailure={nichts} /></Huelle>);
    expect(knoepfe(/^\d+$/)).toEqual([]);
    expect(eintragen(screen.getByLabelText('Verteidigung des Ziels'), '22')).toBe('22');
    expect(eintragen(screen.getByLabelText('Schadensreduktion des Ziels'), '3')).toBe('3');
  });
  it('Zaubern: Schwierigkeit gegen den Widerstand des Ziels', () => {
    render(<Huelle><CastSpellModal spell={{ name: 'Eigener Zauber', school: 'Kampfmagie', grade: 1, cost: '4', source: '', difficultyType: 'VTD' } as Spell} schoolSkillTotal={10} schoolSkillName="Kampfmagie"
      availableFocus={20} maxFO={20} focusState={{ exhausted: 0, channeled: 0, consumed: 0 }} splitterpunkte={0} onSpendSplitterpunkt={nichts} onClose={nichts} onCastSuccess={nichts} onCastFailure={nichts} /></Huelle>);
    expect(knoepfe(/^\d+$/)).toEqual([]);
    expect(eintragen(screen.getByRole('spinbutton', { name: /Schwierigkeit des Zaubers/ }), '23')).toBe('23');
  });
  it('Probe: Orientierungswerte nur als Hinweis am Feld, nicht bei der vergleichenden Probe', () => {
    render(<Huelle><RollModal wuerfelnder="held" skillName="Handwerk" baseValue={8} onClose={nichts} /></Huelle>);
    expect(knoepfe(/^\d+( |$)/)).toEqual([]);
    const feld = screen.getByPlaceholderText('—');
    expect(feld.closest('label')!.title).toContain('20 durchschnittlich');
    expect(eintragen(feld, '22')).toBe('22');
    fireEvent.click(screen.getByTestId('probenart-vergleichend'));
    expect(feld.closest('label')!.title).toBe('');
  });
  it('Fokuskosten: Notation selbst eintragen', () => {
    render(<FocusCostModal onClose={nichts} maxFO={12} focusAvailable={12} focus={{ exhausted: 0, channeled: 0, consumed: 0 }} onApplyCost={nichts} />);
    expect(knoepfe(/^K?\d+(V\d+)?$/)).toEqual([]);
  });
  it('Erfahrungspunkte hinzufügen: Menge selbst eintragen', () => {
    render(<XpAddModal onClose={nichts} onAdd={nichts} />);
    expect(knoepfe(/^\+\d+$/)).toEqual([]);
    expect(eintragen(screen.getByLabelText('EP-Menge'), '12')).toBe('12');
  });
});

describe('Zielwert: leer, bis er eingetragen ist', () => {
  const angriff = (targetVTD?: number) => render(<Huelle><AttackModal target={{ weapon: { name: 'Axt', wgs: 11, damage: '1W10+4', range: 'Nahkampf', category: '' }, skillName: 'Hiebwaffen', skillTotal: 12, fertigkeitspunkte: 6, targetVTD }}
    characterMasteries={[]} splitterpunkte={0} onClose={nichts} onSpendSplitterpunkt={nichts} onAttackSuccess={nichts} onAttackFailure={nichts} /></Huelle>);
  const gesperrt = (name: RegExp) => screen.getAllByRole('button', { name }).map((k) => (k as HTMLButtonElement).disabled);
  const vtd = () => screen.getByLabelText('Verteidigung des Ziels') as HTMLInputElement;

  it('Angriff: ohne Verteidigung sind Würfeln und Tisch-Wurf gesperrt, mit Grund', () => {
    angriff();
    expect(vtd().value).toBe('');
    expect(gesperrt(/würfeln$/)).toEqual([true, true]);
    expect(gesperrt(/^Verteidigung des Ziels [−+]1$/)).toEqual([true, true]);
    expect(screen.getByTestId('zielwert-fehlt').textContent).toContain('die Verteidigung (VTD) des Ziels eintragen');
    fireEvent.click(screen.getByText('Tisch-Wurf'));
    expect(gesperrt(/Übernehmen/)).toEqual([true]);
    eintragen(vtd(), '19');
    expect(gesperrt(/würfeln$/)).toEqual([false, false]);
    expect(screen.queryByTestId('zielwert-fehlt')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Verteidigung des Ziels +1' }));
    expect(vtd().value).toBe('20');
  });
  it('Angriff aus „Kampf & Magie“ öffnet mit leerem Feld', () => {
    render(<Huelle><CombatMagicTab /></Huelle>);
    fireEvent.click(screen.getAllByRole('button', { name: /Angriff \(Handgemenge\)/ })[0]);
    expect(vtd().value).toBe('');
  });
  it('Angriff: gelöscht bleibt das Feld leer und springt nicht auf einen Standardwert', () => {
    angriff(22);
    expect(vtd().value).toBe('22');
    expect(eintragen(vtd(), '')).toBe('');
    fireEvent.blur(vtd());
    expect(vtd().value).toBe('');
    expect(gesperrt(/würfeln$/)).toEqual([true, true]);
    expect(eintragen(vtd(), '0')).toBe('0');
    expect(gesperrt(/würfeln$/)).toEqual([true, true]);
  });
  it('Angriff: nach dem Wurf bleibt das Ergebnis stehen, bis ein anderer Wert eingetragen ist', () => {
    angriff(20);
    fireEvent.click(screen.getByText('Tisch-Wurf'));
    eintragen(screen.getByPlaceholderText('z.B. 14'), '14'); // 14 + 12 = 26
    fireEvent.click(screen.getByText('Übernehmen'));
    const ergebnis = () => screen.getByTestId('angriff-ergebnis').textContent;
    expect(ergebnis()).toContain('Diff: +6 vs. VTD 20');
    eintragen(vtd(), '');
    expect(ergebnis()).toContain('Diff: +6 vs. VTD 20');
    fireEvent.blur(vtd());
    expect(vtd().value).toBe('20');
    eintragen(vtd(), '24');
    expect(ergebnis()).toContain('Diff: +2 vs. VTD 24');
  });
  it('Zaubern: gegen den Widerstand des Ziels gesperrt, bis er eingetragen ist; fester Wert würfelt sofort', () => {
    const zauber = (mehr: Partial<Spell>) => render(<Huelle><CastSpellModal spell={{ name: 'Eigener Zauber', school: 'Kampfmagie', grade: 1, cost: '4', source: '', ...mehr } as Spell} schoolSkillTotal={10} schoolSkillName="Kampfmagie"
      availableFocus={20} maxFO={20} focusState={{ exhausted: 0, channeled: 0, consumed: 0 }} splitterpunkte={0} onSpendSplitterpunkt={nichts} onClose={nichts} onCastSuccess={nichts} onCastFailure={nichts} /></Huelle>);
    const a = zauber({ difficultyType: 'GW' });
    const feld = screen.getByRole('spinbutton', { name: /Schwierigkeit des Zaubers/ });
    expect((feld as HTMLInputElement).value).toBe('');
    expect(gesperrt(/^(Würfeln!|Jetzt würfeln)$/)).toEqual([true, true]);
    expect(screen.getByTestId('zielwert-fehlt')).toBeDefined();
    eintragen(feld, '23');
    expect(gesperrt(/^(Würfeln!|Jetzt würfeln)$/)).toEqual([false, false]);
    a.unmount();
    zauber({ difficulty: '18', difficultyType: 'fest', difficultyValue: 18 });
    expect(gesperrt(/^(Würfeln!|Jetzt würfeln)$/)).toEqual([false, false]);
    expect(screen.queryByTestId('zielwert-fehlt')).toBeNull();
  });
});
