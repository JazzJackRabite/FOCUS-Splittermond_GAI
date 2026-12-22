/**
 * Heilung mit Heilkunde (GRW S. 139–141), Sterbend-Intervall (S. 169), Wundabzug auf INI/GSW (S. 157, 172),
 * kanalisierte Zauber enden mit der Ruhephase (S. 14; Auslegung, bestätigt am 04.12.2026).
 */
import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  giftSchwierigkeit, heilkundeFolge, krankheitBehandelt, krankheitSchwierigkeit, schadenSchwierigkeit, schadenVersorgt, sterbeIntervall, zustandBehandelt,
  zustandSchwierigkeit,
} from '../regelwerk/heilkunde';
import { erfolgsgrade } from '../regelwerk/proben';
import { baseCharacterReducer, DEFAULT_STATE, useCharacterState } from '../hooks/useCharacterState';
import { useCalculations } from '../hooks/useCalculations';
import { CharacterContext } from '../context/CharacterContext';
import { PlaySessionProvider } from '../context/PlaySessionContext';
import { HealModal } from '../components/play/HealModal';
import type { HeilkundeAnwendung } from '../components/play/HeilkundeProbe';
import type { CharacterState } from '../types';

const WUNDARZT = 'grw:meisterschaft:heilkunde:wundarzt';

describe('Heilkunde: Schwierigkeiten und Folgen aus dem Paket', () => {
  it('Schwierigkeiten', () => {
    expect(schadenSchwierigkeit(0)).toBe(20);
    expect(schadenSchwierigkeit(-8)).toBe(28);
    expect(schadenSchwierigkeit(-1, 'verbreitet')).toBe(26);
    expect(schadenSchwierigkeit(0, 'selten')).toBe(30);
    // höchste Stufe der drei Zustände, gleich welcher behandelt wird
    expect(zustandSchwierigkeit([{ key: 'Blutend', level: 2 }, { key: 'Sterbend', level: 1 }, { key: 'Lahm' }])).toBe(22);
    expect(giftSchwierigkeit(3)).toBe(26);
    expect(krankheitSchwierigkeit(2)).toBe(24);
  });
  it('Folgen nach der Einstufung', () => {
    const misslungen = erfolgsgrade(14, 20); // −2 EG
    expect(heilkundeFolge(misslungen)).toMatchObject({ schaden: 2, zaehlt: true, gelungen: false });
    const knapp = erfolgsgrade(19, 20);
    expect(heilkundeFolge(knapp)).toMatchObject({ schaden: 0, zaehlt: false });
    const verheerend = erfolgsgrade(3, 20, true);
    const f = heilkundeFolge(verheerend)!;
    expect(f.schaden).toBe(5 + Math.max(0, -verheerend.eg));
    const gut = erfolgsgrade(29, 20); // 3 EG
    expect(schadenVersorgt(gut)).toEqual({ ruhephaseBonus: 4, lpSofort: 0 });
    expect(zustandBehandelt(gut, 'grw:zustand:blutend', [])!.stufen).toBe(2); // 1 + 1 je 2 EG
    expect(zustandBehandelt(gut, 'grw:zustand:blutend', [WUNDARZT])!.stufen).toBe(4); // 1 + 1 je EG
    expect(zustandBehandelt(gut, 'grw:zustand:sterbend', [WUNDARZT])!.stufen).toBe(2); // Wundarzt gilt nicht für Sterbend
    expect(krankheitBehandelt(gut)).toEqual({ auskurierenBonus: 4, phaseSenken: 0 });
  });
  it('Sterbend: Intervall je Stufe', () => {
    expect(sterbeIntervall(1)).toMatchObject({ tage: 1, text: '1 Tag' });
    expect(sterbeIntervall(2)).toMatchObject({ stunden: 1 });
    expect(sterbeIntervall(3)).toMatchObject({ ticks: 15, text: '15 Ticks' });
  });
});

describe('Ruhephase und neuer Tag', () => {
  const start = (): CharacterState => ({
    ...DEFAULT_STATE,
    playState: {
      ...DEFAULT_STATE.playState,
      healthSlots: Array.from({ length: 10 }, (_, i) => ({ type: i < 8 ? 'consumed' as const : 'empty' as const })),
      focus: { exhausted: 1, channeled: 3, consumed: 2 },
      channeledSpells: [{ id: 'z', name: 'Rüstung', channeledFocus: 3 } as never],
      heilkunde: { schaden: true, zustaende: ['Blutend'], ruhephaseBonus: 4 },
    },
  });
  it('kanalisierte Zauber enden, Heilkunde-Bonus wird angerechnet, Tagesgrenze zurückgesetzt', () => {
    const s = baseCharacterReducer(start(), { type: 'PLAY_REST_HEAL', payload: { konAmount: 2, wilAmount: 2, lpHealAmount: 2, foHealAmount: 2 } });
    expect(s.playState.channeledSpells).toEqual([]);
    expect(s.playState.focus).toMatchObject({ exhausted: 0, channeled: 0, consumed: 0 });
    expect(s.playState.healthSlots.filter((x) => x.type === 'consumed').length).toBe(2); // 8 − (2 + 4)
    expect(s.playState.heilkunde).toBeUndefined();
  });
  it('neuer Tag: Proben wieder erlaubt, Bonus bleibt', () => {
    const s = baseCharacterReducer(start(), { type: 'PLAY_NEUER_TAG' });
    expect(s.playState.heilkunde).toEqual({ ruhephaseBonus: 4 });
  });
});

describe('Heildialog mit Heilkunde-Probe', () => {
  const Huelle: React.FC<{ onA: (a: HeilkundeAnwendung) => void; verbraucht?: { schaden?: boolean } }> = ({ onA, verbraucht = {} }) => {
    const { state, dispatch } = useCharacterState();
    const calc = useCalculations(state);
    React.useEffect(() => { dispatch({ type: 'SET_SKILLS_BASE', payload: { Heilkunde: 1 } }); }, []);
    return (
      <CharacterContext.Provider value={{ state, dispatch, calc }}><PlaySessionProvider>
        <HealModal onClose={() => {}} maxLP={6} currentHealthSlots={Array.from({ length: 30 }, (_, i) => ({ type: i < 8 ? 'consumed' : 'empty' }))}
          activeConditions={[{ id: 'b', key: 'Blutend', level: 2 }, { id: 'g', key: 'Verwundet', level: 1 }]} onApplyHeal={() => {}}
          heilkunde={{ verbraucht, meisterschaften: [], mitUrsache: { g: 'Gift' }, onAnwenden: onA }} />
      </PlaySessionProvider></CharacterContext.Provider>
    );
  };
  it('Schaden versorgen: Schwierigkeit mit Wundabzug, Bonus für die Ruhephase', () => {
    localStorage.clear();
    let a: HeilkundeAnwendung | null = null;
    render(<Huelle onA={(x) => { a = x; }} />);
    // 8 Schaden bei 6 LP je Stufe: Angeschlagen, mit Verwundet 1 eine Stufe schwerer (Verletzt, −2) → gegen 22
    expect(screen.getByTestId('heilkunde-probe').textContent).toContain('gegen 22');
    fireEvent.change(screen.getByTestId('heilkunde-wert'), { target: { value: '28' } }); // 2 EG
    fireEvent.click(screen.getByTestId('heilkunde-anwenden'));
    expect(a).toMatchObject({ art: 'schaden', ruhephaseBonus: 3, schaden: 0, zaehlt: true });
  });
  it('Zustand behandeln; Zustand mit Ursache gesperrt; Tagesgrenze', () => {
    localStorage.clear();
    let a: HeilkundeAnwendung | null = null;
    render(<Huelle onA={(x) => { a = x; }} verbraucht={{ schaden: true }} />);
    expect(screen.getByTestId('heilkunde-gesperrt')).toBeTruthy();
    fireEvent.click(screen.getAllByTestId('heilkunde-ziel-zustand')[1]);
    expect(screen.getByTestId('heilkunde-ursache').textContent).toContain('Gift');
    fireEvent.click(screen.getAllByTestId('heilkunde-ziel-zustand')[0]);
    expect(screen.getByTestId('heilkunde-probe').textContent).toContain('gegen 22');
    fireEvent.change(screen.getByTestId('heilkunde-wert'), { target: { value: '25' } }); // 1 EG → 1 Stufe
    fireEvent.click(screen.getByTestId('heilkunde-anwenden'));
    expect(a).toMatchObject({ art: 'zustand', stufeNeu: 1 });
  });
});
