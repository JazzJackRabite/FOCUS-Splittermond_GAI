/**
 * GRW-Lücken, zweiter Block: Folgen der Patzertabellen (S. 172, 199–200, Priester), alle verstärkten und geheimen
 * Mondgaben, Resonanz (S. 81–83), Splittergabe Widerstand als Wert.
 */
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { beschaedigungsMalus, kampfPatzertabelle, patzerFolgenText, patzerZeile, patzerZustaende, priesterPatzertabelle, wuerfelAusdruck, zauberPatzertabelle } from '../regelwerk/patzer';
import { PatzerWurf, type PatzerErgebnis } from '../components/play/PatzerWurf';
import { geheimeGaben, mondgabe } from '../regelwerk/grwListen';
import { resonanz, resonanzFuer } from '../regelwerk/resonanz';
import { splittergabe } from '../regelwerk/schadenUndHeilung';
import { gabeEinenWuerfelNeu, gabeSicherheitAlsStandard, risikoOhneWuerfel, wuerfeln, type WurfErgebnis } from '../utils/wuerfeln';
import { useCharacterState } from '../hooks/useCharacterState';
import { gabenWirkung } from '../components/play/Splittergaben';

const w = (dice: number[], result: number, extra: Partial<WurfErgebnis> = {}): WurfErgebnis => ({ dice, result, isCrit: false, isFumble: false, ...extra });

describe('Folgen der Patzertabellen (GRW S. 172, 199–200)', () => {
  it('Kampf: Benommen mit Ticks, liegend und Benommen 2 für 30 Ticks; beschädigte Waffe −3', () => {
    const t = kampfPatzertabelle()!;
    const z = patzerZeile(t, 2)!;
    expect(z.folgen).toEqual({ ticks: 10, liegend: true, zustaende: [{ name: 'Benommen', stufe: 2, dauer_ticks: 30 }] });
    const e: PatzerErgebnis = { wurf: 2, summe: 2, zeile: z };
    expect(patzerZustaende(e, 'Liegend').map((x) => x.name)).toEqual(['Benommen', 'Liegend']);
    expect(patzerFolgenText(e)).toBe('Benommen 2 für 30 Ticks, Liegend, 10 Ticks');
    expect(beschaedigungsMalus('angeschlagen')).toBe(3);
    expect(beschaedigungsMalus('demoliert')).toBeNull();
    expect(beschaedigungsMalus(undefined)).toBe(0);
  });
  it('Zauberer: LP-Verlust und Zustände; einäschernd mit Wahl', () => {
    const t = zauberPatzertabelle()!;
    expect(patzerZeile(t, 40)!.folgen).toEqual({ lp_verlust: '2W10', zustaende: [{ name: 'Erschöpft', stufe: 2 }, { name: 'Benommen', stufe: 1 }] });
    expect(patzerZeile(t, 300)!.folgen!.zustand_wahl!.map((z) => z.name)).toEqual(['Sterbend', 'Brennend', 'Blutend']);
    expect(wuerfelAusdruck('2W10', () => 0.55)).toBe(12);
    expect(wuerfelAusdruck('1W6', () => 0)).toBe(1);
  });
  it('Priester: eigene Tabelle mit der Stärke aus dem Paket, ohne Schaden, verderblich sperrt Zauber', () => {
    const t = priesterPatzertabelle()!;
    expect(t.staerke).toBe('Priester');
    expect(t.zeilen.every((z) => !z.folgen?.lp_verlust)).toBe(true);
    expect(patzerZeile(t, 25)!.folgen!.zustaende).toContainEqual({ name: 'Glaubenskrise', stufe: 1 });
    expect(patzerZeile(t, 140)!.folgen!.keine_zauber_bis).toBe('Ruhephase');
  });
  it('Wurf im Dialog: Zeile, LP-Verlust gewürfelt, Wahl und „Folgen nicht anwenden“', () => {
    const t = zauberPatzertabelle()!;
    let e: PatzerErgebnis | null = null;
    const { rerender } = render(<PatzerWurf tabelle={t} titel="Test" summe={() => 300} ergebnis={null} onErgebnis={(x) => { e = x; }} />);
    const zufall = vi.spyOn(Math, 'random').mockReturnValue(0.55);
    fireEvent.click(screen.getByTestId('patzer-wuerfeln'));
    zufall.mockRestore();
    expect(e!.zeile.name).toBe('einäschernd');
    expect(e!.lp).toBe(60);
    expect(e!.wahl?.name).toBe('Sterbend');
    rerender(<PatzerWurf tabelle={t} titel="Test" ergebnis={e} onErgebnis={(x) => { e = x; }} />);
    expect(screen.getByTestId('patzer-folgen').textContent).toContain('60 LP (10W10), Sterbend 3');
    fireEvent.click(screen.getByTestId('patzer-wahl-Brennend'));
    expect(e!.wahl).toEqual({ name: 'Brennend', stufe: 5 });
    fireEvent.click(screen.getByTestId('patzer-ohne-folgen'));
    expect(e!.ohneFolgen).toBe(true);
  });
  it('Spielzustand: Zaubersperre endet mit der Ruhephase; Segen verdoppelt die Regeneration', () => {
    const { result } = renderHook(() => useCharacterState());
    act(() => {
      result.current.dispatch({ type: 'PLAY_RESET', payload: { maxLP: 8, maxFocus: 16, maxSplitter: 3 } });
      result.current.dispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', maxLP: 8, amount: 10 } });
      result.current.dispatch({ type: 'PLAY_FELDER', payload: { zauberGesperrtBis: 'Ruhephase', segenRegenerationen: 2 } });
    });
    act(() => { result.current.dispatch({ type: 'PLAY_REST_HEAL', payload: { konAmount: 2, wilAmount: 3 } }); });
    expect(result.current.state.playState.healthSlots.filter((s) => s.type === 'consumed')).toHaveLength(2); // 10 − 2 × 4
    expect(result.current.state.playState.zauberGesperrtBis).toBeUndefined();
    expect(result.current.state.playState.segenRegenerationen).toBeUndefined();
  });
});

describe('Verstärkte und geheime Mondgaben (GRW S. 81–83)', () => {
  const zeichen = ['Blutiges Antlitz des Mondes', 'Das zweite Gesicht', 'Der Blitz', 'Der Fels', 'Der Spieler', 'Freundschaft der Trabanten',
    'Geist der Gedanken', 'Gunst des reichen Mannes', 'Omen des schwarzen Mondes', 'Segen der Mondkraft'];
  it('jedes Zeichen hat eine verstärkte Art und eine geheime Gabe (1 SP je Beteiligtem, ab Heldengrad 4)', () => {
    for (const n of zeichen) {
      const g = mondgabe(n)!;
      expect(g.verstaerkt?.art, n).toBeTruthy();
      expect(g.geheim, n).toMatchObject({ kosten: 1, abHeldengrad: 4 });
      expect(g.geheim?.art, n).toBeTruthy();
    }
    expect(geheimeGaben()).toHaveLength(10);
  });
  it('Werte aus dem Paket', () => {
    expect(mondgabe('Segen der Mondkraft')!.ruhephaseRegenerationen).toBe(2);
    expect(mondgabe('Segen der Mondkraft')!.verstaerkt?.ruhephaseRegenerationen).toBe(3);
    expect(mondgabe('Geist der Gedanken')!.verstaerkt).toMatchObject({ art: 'verzehrung_zu_erschoepfung', hoechstens: 3 });
    expect(mondgabe('Gunst des reichen Mannes')!.verstaerkt?.hoechstensBereit).toBe(2);
    expect(mondgabe('Omen des schwarzen Mondes')!.verstaerkt?.malus).toBe(3);
    expect(gabenWirkung('kampfhandlung_kuerzer', mondgabe('Der Blitz')!.verstaerkt!)).toBe('eine Kampfhandlung 6 Ticks kürzer (mindestens 2)');
    expect(gabenWirkung('ueberraschung_aufheben', mondgabe('Das zweite Gesicht')!.verstaerkt!)).toContain('Initiative +4');
  });
  it('Fels (geheim, vom Gefährten): Sicherheitswurf als Standardwurf', () => {
    expect(gabeSicherheitAlsStandard('safe', w([7, 6], 7))?.result).toBe(13);
    expect(gabeSicherheitAlsStandard('safe', w([1, 2], 2))?.isFumble).toBe(true);
    expect(gabeSicherheitAlsStandard('standard', w([7, 6], 13))).toBeNull();
  });
  it('Omen (geheim, vom Gefährten): niedrigsten gezählten Würfel neu, nicht bei Patzer', () => {
    expect(gabeEinenWuerfelNeu('standard', w([3, 8], 11), () => 0.95)?.result).toBe(18);
    expect(gabeEinenWuerfelNeu('standard', w([1, 1], 2, { isFumble: true }))).toBeNull();
  });
  it('Gunst: Würfel beiseitelegen und später als Vorgabe nutzen', () => {
    const r = risikoOhneWuerfel(w([4, 5, 8, 9], 17), 3, { patzer: 3, triumph: 19 });
    expect(r.result).toBe(13);
    const v = wuerfeln('standard', false, () => 0.25, { patzer: 3, triumph: 19, wuerfel: { standard: 2, safe: 2, risk: 4 } }, [9]);
    expect(v.dice).toEqual([9, 3]);
    expect(v.result).toBe(12);
  });
});

describe('Resonanz und Splittergaben (GRW S. 81–82)', () => {
  it('Werte aus dem Paket', () => {
    expect(resonanz()).toMatchObject({ abHeldengrad: 3, ueberlassenJePunkt: 2, verstaerkungKosten: 1, verstaerkung: { probenbonus: 5, widerstand: 5, schadensminderung: 8 } });
    expect(resonanzFuer(2)).toBeNull();
    expect(resonanzFuer(3)).not.toBeNull();
    expect(splittergabe('Probenbonus')?.punkte).toBe(3);
    expect(splittergabe('Widerstand')?.punkte).toBe(3);
    expect(splittergabe('Schadensminderung')?.punkte).toBe(5);
  });
  it('Widerstand als Feld im Spielzustand', () => {
    const { result } = renderHook(() => useCharacterState());
    act(() => { result.current.dispatch({ type: 'PLAY_FELDER', payload: { widerstandBonus: { wert: 'KW', punkte: 3 } } }); });
    expect(result.current.state.playState.widerstandBonus).toEqual({ wert: 'KW', punkte: 3 });
    act(() => { result.current.dispatch({ type: 'PLAY_FELDER', payload: { widerstandBonus: undefined } }); });
    expect(result.current.state.playState.widerstandBonus).toBeUndefined();
  });
});

import React from 'react';
import { CharacterContext } from '../context/CharacterContext';
import { PlaySessionProvider } from '../context/PlaySessionContext';
import { useCalculations } from '../hooks/useCalculations';
import { Splittergaben } from '../components/play/Splittergaben';
import type { CharacterState } from '../types';

let stand: CharacterState | null = null;
const Huelle: React.FC<{ zeichen: string; hg: number }> = ({ zeichen, hg }) => {
  const { state, dispatch } = useCharacterState();
  const calc = useCalculations(state);
  React.useEffect(() => { dispatch({ type: 'PLAY_RESET', payload: { maxLP: 8, maxFocus: 16, maxSplitter: 3 } }); }, [dispatch]);
  stand = state;
  const s = { ...state, moonSign: zeichen };
  const c = { ...calc, heldengrad: { ...calc.heldengrad, nr: hg } } as typeof calc;
  return (
    <CharacterContext.Provider value={{ state: s, dispatch, calc: c }}>
      <PlaySessionProvider><Splittergaben /></PlaySessionProvider>
    </CharacterContext.Provider>
  );
};

describe('Bereich Splittergaben', () => {
  it('Widerstand +3 auf KW gilt bis „Probe vorbei“; mit Resonanz +5', () => {
    render(<Huelle zeichen="Der Fels" hg={3} />);
    fireEvent.click(screen.getByTestId('sp-widerstand-KW'));
    expect(stand!.playState.widerstandBonus).toEqual({ wert: 'KW', punkte: 3 });
    expect(stand!.playState.splitterPoints).toBe(2);
    fireEvent.click(screen.getByTestId('widerstand-ende'));
    fireEvent.click(screen.getByTestId('widerstand-resonanz'));
    fireEvent.click(screen.getByTestId('sp-widerstand-VTD'));
    expect(stand!.playState.widerstandBonus).toEqual({ wert: 'VTD', punkte: 5 });
  });
  it('Blutiges Antlitz, geheime Gabe: Wundabzug eines Gefährten übernehmen (Heldengrad 4)', () => {
    render(<Huelle zeichen="Blutiges Antlitz des Mondes" hg={4} />);
    fireEvent.change(screen.getByTestId('fremder-wundabzug'), { target: { value: '-2' } });
    fireEvent.click(screen.getByText('(1 SP)'));
    expect(stand!.playState.wundabzugUebernommen).toBe(-2);
    expect(stand!.playState.splitterPoints).toBe(2);
  });
  it('Segen der Mondkraft verstärkt: nächste Ruhephase dreimal regenerieren', () => {
    render(<Huelle zeichen="Segen der Mondkraft" hg={2} />);
    fireEvent.click(screen.getByTestId('mondzeichen-verstaerkt'));
    expect(stand!.playState.segenRegenerationen).toBe(3);
    expect(stand!.playState.splitterPoints).toBe(1);
  });
  it('Resonanz: Splitterpunkt überlassen kostet 2; ohne Heldengrad 3 keine Resonanz', () => {
    const { unmount } = render(<Huelle zeichen="Der Blitz" hg={3} />);
    fireEvent.click(screen.getByTestId('resonanz-ueberlassen'));
    expect(stand!.playState.splitterPoints).toBe(1);
    unmount();
    render(<Huelle zeichen="Der Blitz" hg={2} />);
    expect(screen.queryByTestId('resonanz')).toBeNull();
  });
});

import { Mondgabe } from '../components/play/Mondgabe';
const MondHuelle: React.FC<{ zeichen: string; hg: number; children: React.ReactNode }> = ({ zeichen, hg, children }) => {
  const { state, dispatch } = useCharacterState();
  const calc = useCalculations(state);
  stand = state;
  return (
    <CharacterContext.Provider value={{ state: { ...state, moonSign: zeichen }, dispatch, calc: { ...calc, heldengrad: { ...calc.heldengrad, nr: hg } } as typeof calc }}>
      {children}
    </CharacterContext.Provider>
  );
};

describe('Würfeldialog: Gaben eines Gefährten und Gunst', () => {
  it('geheime Gabe Der Fels eines Gefährten (Resonanz): Sicherheitswurf als Standardwurf, 1 SP', () => {
    const einsatz = vi.fn();
    render(<MondHuelle zeichen="Der Blitz" hg={3}><Mondgabe art="safe" ergebnis={w([7, 6], 7)} splitterpunkte={3} genutzt={false} onEinsatz={einsatz} /></MondHuelle>);
    fireEvent.click(screen.getByTestId('mondgabe-gefaehrte-sicherheit_als_standard'));
    expect(einsatz.mock.calls[0][1]).toMatchObject({ kosten: 1, ergebnis: { result: 13 } });
  });
  it('ohne Resonanz (Heldengrad 2) keine Gaben eines Gefährten', () => {
    render(<MondHuelle zeichen="Der Blitz" hg={2}><Mondgabe art="safe" ergebnis={w([7, 6], 7)} splitterpunkte={3} genutzt={false} onEinsatz={() => {}} /></MondHuelle>);
    expect(screen.queryByTestId('mondgabe-gefaehrte-sicherheit_als_standard')).toBeNull();
  });
  it('Gunst des reichen Mannes: Würfel beiseitelegen; verstärkt die zwei ungenutzten', () => {
    const einsatz = vi.fn();
    render(<MondHuelle zeichen="Gunst des reichen Mannes" hg={2}><Mondgabe art="risk" ergebnis={w([4, 5, 8, 9], 17)} splitterpunkte={3} genutzt={false} onEinsatz={einsatz} /></MondHuelle>);
    fireEvent.click(screen.getByTestId('gunst-wuerfel-3'));
    expect(stand!.playState.beiseiteWuerfel).toEqual([9]);
    expect(einsatz.mock.calls[0][1]).toMatchObject({ kosten: 1, ergebnis: { result: 13 } });
    fireEvent.click(screen.getByTestId('mondgabe-verstaerkt'));
    expect(stand!.playState.beiseiteWuerfel).toEqual([4, 5]);
    expect(einsatz.mock.calls[1][1]).toEqual({ kosten: 2 });
  });
});

import { usePlaySession } from '../context/PlaySessionContext';
let sitzung: ReturnType<typeof usePlaySession> | null = null;
const Sonde: React.FC = () => { sitzung = usePlaySession(); return null; };
const SpielHuelle: React.FC = () => {
  const { state, dispatch } = useCharacterState();
  const calc = useCalculations(state);
  React.useEffect(() => { dispatch({ type: 'PLAY_RESET', payload: { maxLP: 8, maxFocus: 16, maxSplitter: 3 } }); }, [dispatch]);
  stand = state;
  return <CharacterContext.Provider value={{ state, dispatch, calc }}><PlaySessionProvider><Sonde /></PlaySessionProvider></CharacterContext.Provider>;
};

describe('Folgen werden beim Abschließen angewandt', () => {
  it('Zauberer „beunruhigend“: LP-Verlust, Erschöpft 2 und Benommen 1; Priester „verderblich“ sperrt Zauber', () => {
    render(<SpielHuelle />);
    const zeile = patzerZeile(zauberPatzertabelle()!, 40)!;
    const zauber = { name: 'Test', school: 'Feuermagie', grade: 1 } as never;
    act(() => { sitzung!.handleOpenCastSpell(zauber); });
    act(() => {
      sitzung!.handleCastSpellFailure({ spell: { name: 'Test' } as never, exhaustedFocusLost: 5, negativeEG: 5, difficulty: 20, totalRoll: 5, isFumble: false,
        patzer: { wurf: 10, summe: 40, zeile, lp: 7 } });
    });
    expect(stand!.playState.healthSlots.filter((s) => s.type === 'consumed')).toHaveLength(7);
    expect(stand!.playState.conditions.map((c) => `${c.key} ${c.level}`)).toEqual(['Erschöpft 2', 'Benommen 1']);
    const pz = patzerZeile(priesterPatzertabelle()!, 140)!;
    act(() => { sitzung!.handleOpenCastSpell(zauber); });
    act(() => {
      sitzung!.handleCastSpellFailure({ spell: { name: 'Test' } as never, exhaustedFocusLost: 1, negativeEG: 1, difficulty: 20, totalRoll: 5, isFumble: true,
        patzer: { wurf: 10, summe: 140, zeile: pz } });
    });
    expect(stand!.playState.zauberGesperrtBis).toBe('Ruhephase');
    // gesperrt: der Zauberdialog öffnet sich nicht
    act(() => { sitzung!.handleOpenCastSpell(zauber); });
    expect(sitzung!.castSpellTarget).toBeNull();
  });
  it('„Folgen nicht anwenden“ lässt den Spielstand unverändert', () => {
    render(<SpielHuelle />);
    const zeile = patzerZeile(zauberPatzertabelle()!, 40)!;
    act(() => { sitzung!.handleOpenCastSpell({ name: 'Test', school: 'Feuermagie', grade: 1 } as never); });
    act(() => {
      sitzung!.handleCastSpellFailure({ spell: { name: 'Test' } as never, exhaustedFocusLost: 1, negativeEG: 1, difficulty: 20, totalRoll: 5, isFumble: true,
        patzer: { wurf: 10, summe: 40, zeile, lp: 7, ohneFolgen: true } });
    });
    expect(stand!.playState.conditions).toEqual([]);
    expect(stand!.playState.healthSlots.filter((s) => s.type === 'consumed')).toHaveLength(0);
    expect(stand!.playState.focus.exhausted).toBe(1); // der normale Fokusverlust gilt trotzdem
  });
});
