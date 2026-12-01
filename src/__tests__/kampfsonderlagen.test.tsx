/**
 * Kampfsonderlagen ohne Tickleiste (GRW S. 164–171, 198–199): Umklammerung lösen, falsche Hand und zweite Waffe,
 * zweihändige Waffen, Kolosse (Überzahl), Licht, Wasser, Unterbrechen, Zauber verzögern. Alle Zahlen aus dem GRW-Paket.
 */
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { falscheHandAufschlag, istZweihaendig, sonderlagen, unterbrechenSchwierigkeit, wassermalus, wirksameLichtstufe } from '../regelwerk/kampflage';
import { CharacterContext } from '../context/CharacterContext';
import { useCharacterState } from '../hooks/useCharacterState';
import { useCalculations } from '../hooks/useCalculations';
import { useSituativeBoni } from '../components/play/SituativeBoni';
import { Umgebung } from '../components/play/Umgebung';
import { RollModal } from '../components/play/RollModal';
import type { CharacterState } from '../types';

describe('Sonderlagen aus dem Paket', () => {
  const s = sonderlagen();
  it('Umklammerung, falsche Hand, Zweihändig, Wasser, Unterbrechen, Koloss, Zauber verzögern', () => {
    expect(s.umklammerung).toEqual({ fertigkeiten: ['Athletik', 'Akrobatik'], zustand: 'Ringend' });
    expect(s.falscheHand!.wgs).toBe(2);
    expect(s.wasser).toMatchObject({ huefthoch: 3, unterWasser: 6, attribute: ['STA', 'KON', 'BEW'], ausser: 'Schwimmen' });
    expect(unterbrechenSchwierigkeit(7)).toEqual({ fertigkeit: 'Entschlossenheit', schwierigkeit: 17 });
    expect(s.koloss?.ueberzahlWieStufe).toBe(true);
    expect(s.verzoegern?.hoechstensTicks).toBe(15);
  });
  it('falsche Hand: +2 WGS, mit Kampf mit zwei Waffen in der Fertigkeit kein Aufschlag', () => {
    expect(falscheHandAufschlag({}, 'Klingenwaffen')).toEqual({ wgs: 2, aufgehobenDurch: null });
    expect(falscheHandAufschlag({ Klingenwaffen: [{ name: 'Kampf mit zwei Waffen' }] }, 'Klingenwaffen')!.wgs).toBe(0);
    expect(falscheHandAufschlag({ Hiebwaffen: [{ name: 'Kampf mit zwei Waffen' }] }, 'Klingenwaffen')!.wgs).toBe(2);
    expect(istZweihaendig('Wuchtig, Zweihändig')).toBe(true);
    expect(istZweihaendig('Scharf 2')).toBe(false);
  });
  it('Licht: Stufen −3 je Stufe; Fackel −3 Stufen, Nebel +1; nicht unter Tageslicht', () => {
    expect(s.licht!.stufen.map((x) => x.modifikator)).toEqual([0, -3, -6, -9, -12]);
    expect(wirksameLichtstufe({ licht: 4 })).toMatchObject({ name: 'Starke Dunkelheit', modifikator: -9 });
    expect(wirksameLichtstufe({ licht: 4, lichtquelle: 'Fackel' })!.modifikator).toBe(0);
    expect(wirksameLichtstufe({ licht: 1, hindernis: 1 })!.modifikator).toBe(-3); // Beispiel: Tageslicht mit leichtem Nebel
  });
  it('Wasser: STÄ/KON/BEW-Fertigkeiten, nicht Schwimmen', () => {
    expect(wassermalus({ wasser: 'huefthoch' }, 'Athletik', ['BEW', 'STA'])).toBe(-3);
    expect(wassermalus({ wasser: 'unter_wasser' }, 'Athletik', ['BEW', 'STA'])).toBe(-6);
    expect(wassermalus({ wasser: 'unter_wasser' }, 'Schwimmen', ['STA', 'KON'])).toBe(0);
    expect(wassermalus({ wasser: 'unter_wasser' }, 'Wahrnehmung', ['INT', 'WIL'])).toBe(0);
  });
});

let stand: CharacterState | null = null;
const Huelle: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { state, dispatch } = useCharacterState();
  const calc = useCalculations(state);
  stand = state;
  return <CharacterContext.Provider value={{ state, dispatch, calc }}>{children}</CharacterContext.Provider>;
};

describe('Umgebung im Spiel', () => {
  it('Licht und Wasser wählen: Malus bei Angriffen vorausgewählt, bei Proben Licht nur angeboten', () => {
    const Sonde: React.FC<{ art: 'angriff' | 'probe'; f: string; attr?: string[] }> = ({ art, f, attr }) => {
      const s = useSituativeBoni(art, f, false, attr);
      return <div data-testid={`sonde-${art}`}>{s.boni.map((b) => `${b.id}:${b.wert}:${s.gewaehlt.has(b.id) ? 'an' : 'aus'}`).join('|')}</div>;
    };
    render(<Huelle><Umgebung /><Sonde art="angriff" f="Klingenwaffen" attr={['BEW', 'STA']} /><Sonde art="probe" f="Athletik" /></Huelle>);
    fireEvent.click(screen.getByTestId('lichtstufe-3'));
    fireEvent.click(screen.getByTestId('wasser-huefthoch'));
    expect(stand!.playState.umgebung).toEqual({ licht: 3, wasser: 'huefthoch' });
    expect(screen.getByTestId('sonde-angriff').textContent).toContain('umgebung:licht:-6:an');
    expect(screen.getByTestId('sonde-angriff').textContent).toContain('umgebung:wasser:-3:an');
    expect(screen.getByTestId('sonde-probe').textContent).toContain('umgebung:licht:-6:aus');
    expect(screen.getByTestId('sicht-wirksam').textContent).toContain('Leichte Dunkelheit');
  });
  it('Befreien aus der Umklammerung: gewonnene vergleichende Probe zeigt den Knopf', () => {
    const aktion = vi.fn();
    render(<Huelle><RollModal wuerfelnder="held" skillName="Athletik" baseValue={10} initialProbenArt="vergleichend" beiSieg={{ label: 'Befreit', aktion }} onClose={() => {}} /></Huelle>);
    fireEvent.change(screen.getByPlaceholderText('—'), { target: { value: '18' } });
    vi.useFakeTimers();
    const z = vi.spyOn(Math, 'random').mockReturnValue(0.55); // 10 + 12 = 22 gegen 18
    fireEvent.click(screen.getByRole('button', { name: /Würfeln!/ }));
    act(() => { vi.advanceTimersByTime(1000); });
    z.mockRestore();
    vi.useRealTimers();
    fireEvent.click(screen.getByTestId('bei-sieg'));
    expect(aktion).toHaveBeenCalled();
  });
});

describe('Hook ohne Umgebung', () => {
  it('keine Umgebungsmodifikatoren', () => {
    localStorage.clear();
    const { result } = renderHook(() => useSituativeBoni('angriff', 'Klingenwaffen'), { wrapper: ({ children }) => <Huelle>{children}</Huelle> });
    expect(result.current.boni.some((b) => b.id.startsWith('umgebung:'))).toBe(false);
  });
});
