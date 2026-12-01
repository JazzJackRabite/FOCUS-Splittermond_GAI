/**
 * Schaden von außen (GRW S. 174–178, 191): Tabellen Brand/Fall/Hitze/Kälte, weitere Schadensquellen, Gifte und
 * Gegengift, Krankheiten mit Phasen und Auskurieren, Ausdauertrunk. Alle Zahlen aus dem GRW-Paket.
 */
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  auskurieren, fallStufe, gegengifte, gifte, giftProbe, infektion, krankheitsRegeln, probenMinderung, quellenStufe, schadensquellen,
  startphase, zustaendeEntfernen, zustaendeHinzu, zustandsHeilmittel,
} from '../regelwerk/aussenschaden';
import { erfolgsgrade } from '../regelwerk/proben';
import { AussenSchaden } from '../components/play/AussenSchaden';
import { CharacterContext } from '../context/CharacterContext';
import { PlaySessionProvider } from '../context/PlaySessionContext';
import { useCharacterState } from '../hooks/useCharacterState';
import { useCalculations } from '../hooks/useCalculations';
import type { CharacterState } from '../types';

describe('Sonstige Schadensquellen (GRW S. 174–175)', () => {
  const q = schadensquellen()!;
  it('Fall: Stufe aus der Höhe, freiwilliger Sprung eine Stufe weniger, Akrobatik gegen 20 mindert', () => {
    expect(fallStufe(q.fall, 0.5)).toBe(0);
    expect(fallStufe(q.fall, 6)).toBe(3);
    expect(quellenStufe(q.fall, 3)).toMatchObject({ schaden: '4W6+12', zustaende: [{ name: 'Verwundet', stufe: 2 }, { name: 'Blutend', stufe: 1 }] });
    expect(quellenStufe(q.fall, 1, q.fall.freiwillig_stufe)).toBeNull();
    expect(q.fall).toMatchObject({ freiwillig_bis_m: 15, probe: { schwierigkeit: 20, minderung: 1, je_eg: 1 } });
    expect(probenMinderung(q.fall.probe!, erfolgsgrade(26, 20))).toBe(3);
    expect(probenMinderung(q.fall.probe!, erfolgsgrade(19, 20))).toBe(0);
  });
  it('Brand: Brennend für 30 Ticks; nasse Kleidung −1 Stufe; Hitze und Kälte mit Intervall und Kleidung', () => {
    expect(quellenStufe(q.brand, 2, q.brand.nasse_kleidung_stufe)).toMatchObject({ schaden: '1W6', zustaende: [{ name: 'Brennend', stufe: 1, dauer_ticks: 30 }] });
    expect(quellenStufe(q.hitze, 3)).toMatchObject({ schaden: '2W6', intervall: 'Stunde', zustaende: [{ name: 'Sterbend', stufe: 1, ursache: 'Hitze' }, { name: 'Erschöpft', stufe: 2 }] });
    expect(q.kaelte.kleidung!.map((k) => k.stufe)).toEqual([-1, -2]);
    expect(quellenStufe(q.kaelte, 5, 2)!.stufe).toBe(5);
  });
  it('Ersticken, Überanstrengung, Verhungern', () => {
    expect(q.ersticken).toMatchObject({ sekunden_je_kon: 30, schwierigkeit: 15, steigerung: 5, folge: { name: 'Sterbend', stufe: 3, ursache: 'Ersticken' } });
    expect(q.ueberanstrengung).toMatchObject({ stunden_je_kon: 2, schwierigkeit: 20, misslungen: { stufe: 1, je_negativem_eg: 1, betaeubung: 5 } });
    expect(q.verhungern.folge).toEqual({ name: 'Sterbend', stufe: 1, ursache: 'Verhungern' });
  });
});

describe('Gifte (GRW S. 175–176, 191)', () => {
  it('Beispiel Cederion: Blut 2, Wurf 17 → 25 gegen KW 21: wirkt mit 1 EG, Benommen 2', () => {
    const r = giftProbe(2, 17, 21, [{ name: 'Benommen', ursache: 'Gift' }])!;
    expect(r).toMatchObject({ wert: 25, wirkt: true, eg: 1 });
    expect(r.zustaende).toEqual([{ name: 'Benommen', ursache: 'Gift', stufe: 2 }]);
    expect(giftProbe(2, null, 20, [])!.wert).toBe(19);
  });
  it('Beispielgifte und Gegengifte bis Giftgrad 1–4; Ausdauertrunk heilt Erschöpft 1', () => {
    const k = gifte().find((g) => g.name === 'Königsblut')!;
    expect(k).toMatchObject({ art: 'Einnahme', grad: 5, dauerTicks: 120, zustaende: [{ name: 'Sterbend', stufe: 3, ursache: 'Gift' }] });
    expect(gegengifte().map((g) => g.bisGrad)).toEqual([1, 2, 3, 4]);
    expect(zustandsHeilmittel()).toEqual([expect.objectContaining({ zustand: 'Erschöpft', stufen: 1 })]);
  });
  it('Zustände addieren und wieder abziehen; einmalige Zustände nicht doppelt', () => {
    let n = 0;
    const id = () => `z${++n}`;
    const a = zustaendeHinzu([{ id: 'x', key: 'Erschöpft', level: 1 }], [{ name: 'Erschöpft', stufe: 2 }, { name: 'Schlafend' }], 'Gift', id);
    expect(a.conds).toEqual([{ id: 'x', key: 'Erschöpft', level: 3 }, { id: 'z1', key: 'Schlafend', note: 'Gift' }]);
    expect(zustaendeEntfernen(a.conds, a.anteile)).toEqual([{ id: 'x', key: 'Erschöpft', level: 1 }]);
    const b = zustaendeHinzu(a.conds, [{ name: 'Schlafend' }], 'Gift', id, true);
    expect(b.conds).toHaveLength(2);
  });
});

describe('Krankheiten (GRW S. 176–178)', () => {
  const r = krankheitsRegeln()!;
  it('vier Krankheiten mit Grad, Startphase und Auskurieren', () => {
    expect(r.krankheiten.map((k) => [k.name, k.grad, k.auskurieren.schwierigkeit, k.intervall_ruhephasen])).toEqual([
      ['Dschungelfieber', 2, 23, 6], ['Schlafkrankheit', 3, 27, 5], ['Blutfluss', 4, 31, 5], ['Grabfäule', 6, 39, 5]]);
    const d = r.krankheiten[0];
    expect(startphase(d)).toBe(2);
    expect(d.phasen[3]).toMatchObject({ lp_kanalisiert: 10, zustaende: [{ name: 'Erschöpft', stufe: 1, ursache: 'Krankheit' }, { name: 'Benommen', stufe: 1, ursache: 'Krankheit' }] });
    expect(r.krankheiten[2].phasen[3].kw_aenderung).toBe(-8);
    expect(infektion(2, 11, 19)).toEqual({ wert: 19, infiziert: true });
  });
  it('Auskurieren: verheerend +2, ab −3 EG +1, bis −2 EG 0, gelungen −1, herausragend −2; zweite Probe am Tag nicht schlimmer', () => {
    expect(auskurieren(erfolgsgrade(5, 23))).toBe(2);
    expect(auskurieren(erfolgsgrade(13, 23))).toBe(1);
    expect(auskurieren(erfolgsgrade(18, 23))).toBe(0);
    expect(auskurieren(erfolgsgrade(23, 23))).toBe(-1);
    expect(auskurieren(erfolgsgrade(38, 23))).toBe(-2);
    expect(auskurieren(erfolgsgrade(5, 23), true)).toBe(0);
  });
});

let stand: CharacterState | null = null;
const SpielHuelle: React.FC = () => {
  const { state, dispatch } = useCharacterState();
  const calc = useCalculations(state);
  React.useEffect(() => { dispatch({ type: 'PLAY_RESET', payload: { maxLP: 8, maxFocus: 16, maxSplitter: 3 } }); }, [dispatch]);
  stand = state;
  return <CharacterContext.Provider value={{ state, dispatch, calc }}><PlaySessionProvider><AussenSchaden kw={20} onClose={() => {}} /></PlaySessionProvider></CharacterContext.Provider>;
};

describe('Dialog Umwelt, Gift, Krankheit', () => {
  it('Sturz aus 6 m: Schaden und Zustände', () => {
    render(<SpielHuelle />);
    fireEvent.change(screen.getByTestId('fall-hoehe'), { target: { value: '6' } });
    expect(screen.getByTestId('umwelt-stufe').textContent).toContain('Stufe 3');
    const z = vi.spyOn(Math, 'random').mockReturnValue(0);
    fireEvent.click(screen.getByTestId('umwelt-anwenden'));
    z.mockRestore();
    expect(stand!.playState.healthSlots.filter((s) => s.type === 'consumed').length).toBe(16); // 4W6+12 mit lauter Einsen
    expect(stand!.playState.conditions.map((c) => [c.key, c.level])).toEqual(expect.arrayContaining([['Verwundet', 2], ['Blutend', 1]]));
  });
  it('Gift mit festem Ergebnis, dann Gegengift', () => {
    render(<SpielHuelle />);
    fireEvent.click(screen.getByTestId('aussen-gift'));
    fireEvent.click(screen.getByRole('button', { name: 'Echsentarr' }));
    fireEvent.change(screen.getByTestId('gift-kw'), { target: { value: '15' } });
    fireEvent.click(screen.getByTestId('gift-fest')); // 8 + 11 = 19 gegen 15: 1 EG → Benommen 2
    fireEvent.click(screen.getByTestId('gift-anwenden'));
    expect(stand!.playState.conditions.find((c) => c.key === 'Benommen')?.level).toBe(2);
    expect(stand!.playState.vergiftungen).toHaveLength(1);
    fireEvent.click(screen.getByTestId('gegengift'));
    expect(stand!.playState.conditions.find((c) => c.key === 'Benommen')).toBeUndefined();
    expect(stand!.playState.vergiftungen).toBeUndefined();
  });
  it('Krankheit: Infektion, Ausbruch in der Startphase, Auskurieren', () => {
    render(<SpielHuelle />);
    fireEvent.click(screen.getByTestId('aussen-krankheit'));
    const z = vi.spyOn(Math, 'random').mockReturnValue(0.99);
    fireEvent.click(screen.getByTestId('infektion-wurf')); // 8 + 20 gegen 20
    z.mockRestore();
    fireEvent.click(screen.getByTestId('infektion-eintragen'));
    fireEvent.click(screen.getByTestId('krankheit-ausbruch'));
    expect(stand!.playState.krankheiten![0]).toMatchObject({ name: 'Dschungelfieber', phase: 2, lpKanalisiert: 5 });
    expect(stand!.playState.healthSlots.filter((s) => s.type === 'channeled').length).toBe(5);
    expect(stand!.playState.conditions.map((c) => c.key)).toEqual(expect.arrayContaining(['Krank', 'Erschöpft']));
    for (let i = 0; i < 6; i++) fireEvent.click(screen.getByTestId('krankheit-ruhephase'));
    fireEvent.change(screen.getByTestId('auskurieren-wert'), { target: { value: '29' } }); // 2 EG: eine Phase besser
    fireEvent.click(screen.getByTestId('auskurieren-anwenden'));
    expect(stand!.playState.krankheiten![0].phase).toBe(1);
    expect(stand!.playState.healthSlots.filter((s) => s.type === 'channeled').length).toBe(0);
    expect(stand!.playState.conditions.find((c) => c.key === 'Erschöpft')).toBeUndefined();
    expect(stand!.playState.conditions.find((c) => c.key === 'Krank')?.note).toBe('Dschungelfieber, Phase 1');
  });
});
