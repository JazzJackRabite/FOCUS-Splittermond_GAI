/**
 * Zaubermechanik aus Meisterschaften (Gruppe B): Kosten und Zauberdauer im Zauber-Dialog, Filter nach Magieschule.
 */
import React from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { setzeAktivenKatalog } from '../bruecke';
import { CharacterContext } from '../../context/CharacterContext';
import { CastSpellModal } from '../../components/play/CastSpellModal';
import { DEFAULT_STATE } from '../../hooks/useCharacterState';
import { Katalog } from '../katalog';
import { basisAusDateien } from './hilfen';
import { dauerMal } from '../meisterschaftswerte';
import { zeitText } from '../tickText';
import { zauberTicks } from '../tickkosten';
import { giltFuerSchule, kostenAnwenden, kostenDelta, situativeBoni, wirkungenDesCharakters, zauberAnpassungen, zauberdauerAnpassen } from '../wirkungen';
import { parseFocusCost } from '../../utils/magicRules';

const b = basisAusDateien();
const K = new Katalog(b.manifest, [b.basis]);
const SPARSAM = 'grw:meisterschaft:allgemeine-magiemeisterschaften:sparsamer-zauberer';
const EILIG = 'grw:meisterschaft:schutzmagie:eiliger-schutz';
const STREITER = 'grw:meisterschaft:lichtmagie:streiter-des-lichtes';
const AUGE = 'grw:meisterschaft:allgemeine-magiemeisterschaften:auge-des-zauberers';

describe('Fokuskosten nach GRW (V ist Teil der Gesamtkosten)', () => {
  it('4V1, K4V1, K1', () => {
    expect(parseFocusCost('4V1')).toMatchObject({ exhausted: 3, consumed: 1, total: 4 });
    expect(parseFocusCost('K4V1')).toMatchObject({ channeled: 3, consumed: 1, total: 4, isChanneled: true });
    expect(parseFocusCost('K1')).toMatchObject({ channeled: 1, consumed: 0, total: 1 });
  });
});

describe('Kostenänderungen', () => {
  it('Zahl und (K)-Schreibweise je nach Zauber', () => {
    expect(kostenDelta('kosten_gesenkt', 1, false)).toEqual({ erschoepft: -1, kanalisiert: 0, verzehrt: 0 });
    expect(kostenDelta('kosten_gesenkt', 1, true)).toEqual({ erschoepft: 0, kanalisiert: -1, verzehrt: 0 });
    expect(kostenDelta('kosten_gesenkt', '(K)2V1', true)).toEqual({ erschoepft: 0, kanalisiert: -1, verzehrt: -1 });
    expect(kostenDelta('kosten_gesenkt', '(K)2V1', false)).toEqual({ erschoepft: -1, kanalisiert: 0, verzehrt: -1 });
    expect(kostenDelta('kosten_gesenkt', '4V1 oder K3V1', true)).toEqual({ erschoepft: 0, kanalisiert: -2, verzehrt: -1 });
    expect(kostenDelta('kosten_erhoeht', 'K3V3', false)).toEqual({ erschoepft: 0, kanalisiert: 0, verzehrt: 3 });
    expect(kostenDelta('kosten_gesenkt', 'halbe Kosten', false)).toBeNull();
  });
  it('Mindestkosten 1 und fehlender verzehrter Anteil geht auf den Rest', () => {
    const z = kostenAnwenden(parseFocusCost('2'), [{ erschoepft: -1, kanalisiert: 0, verzehrt: -1 }]);
    expect(z).toMatchObject({ exhausted: 1, consumed: 0, total: 1 });
    const k = kostenAnwenden(parseFocusCost('K4V1'), [{ erschoepft: 0, kanalisiert: -1, verzehrt: -1 }]);
    expect(k).toMatchObject({ channeled: 2, consumed: 0, total: 2 });
    const e = kostenAnwenden(parseFocusCost('1'), [{ erschoepft: -1, kanalisiert: 0, verzehrt: 0 }]);
    expect(e.total).toBe(1);
  });
  it('Zauberdauer gleicher Einheit, mindestens 1', () => {
    expect(zauberdauerAnpassen('3 Ticks', [{ wert: -2, einheit: 'ticks' }])).toBe('1 Tick');
    expect(zauberdauerAnpassen('9 Ticks', [{ wert: 5, einheit: 'ticks' }])).toBe('14 Ticks');
    expect(zauberdauerAnpassen('5 Minuten', [{ wert: 5, einheit: 'ticks' }])).toBe('5 Minuten');
  });
  it('Minuten zu einem Zauber in Ticks (S. 215: „um 2 Minuten“): beide Angaben, auch mal zwei und in der Gesamtdauer', () => {
    const d = zauberdauerAnpassen('6 Ticks', [{ wert: 2, einheit: 'minuten' }, { wert: -1, einheit: 'ticks' }]);
    expect(d).toBe('2 Minuten und 5 Ticks');
    expect(dauerMal(d, 2)).toBe('4 Minuten und 10 Ticks');
    expect(zauberTicks(d, 0, undefined, K)).toMatchObject({ gesamt: null, sonst: '2 Minuten und 5 Ticks' });
    expect(zauberdauerAnpassen('1 Tick', [{ wert: 1, einheit: 'minuten' }])).toBe('1 Minute und 1 Tick');
  });
  it('Zeitangaben aus den Paketen in richtiger Zahl', () => {
    expect(['1 Ticks', '4 Tick', '12 Ticks', '1 Minute', undefined].map((t) => zeitText(t))).toEqual(['1 Tick', '4 Ticks', '12 Ticks', '1 Minute', undefined]);
  });
});

describe('Magieschule', () => {
  const liste = wirkungenDesCharakters(K, [SPARSAM, EILIG, STREITER, AUGE], { [SPARSAM]: ['Feuermagie'], [AUGE]: ['Feuermagie'] });
  it('Meisterschaften einer Schule gelten nur für deren Zauber, allgemeine nur für die gewählte Schule', () => {
    const f = zauberAnpassungen(K, liste, 'Feuermagie', false).map(a => `${a.quelle}:${a.art}`);
    expect(f).toContain('Sparsamer Zauberer:kosten');
    expect(f).toContain('Auge des Zauberers:dauer');
    expect(f.some(x => x.startsWith('Eiliger Schutz'))).toBe(false);
    const s = zauberAnpassungen(K, liste, 'Schutzmagie', false).map(a => `${a.quelle}:${a.art}`);
    expect(s).toEqual(['Eiliger Schutz:ausloesung', 'Eiliger Schutz:kosten']); // Auslösezeit −2 Ticks für einen verzehrten Fokuspunkt (Stand 158)
  });
  it('Sparsamer Zauberer gilt laut Paket immer und ist vorausgewählt, Auge des Zauberers nicht (GRW S. 201)', () => {
    const a = zauberAnpassungen(K, liste, 'Feuermagie', false);
    expect(a.find(x => x.quelle === 'Sparsamer Zauberer')?.immer).toBe(true);
    expect(a.find(x => x.quelle === 'Auge des Zauberers')?.immer).toBeUndefined();
  });
  it('Schnelle Reaktion senkt die Auslösezeit von Bannzaubern, Effektive Bewegung gilt immer für den Typus Bewegung stärken (GRW S. 202, 204)', () => {
    const REAKTION = 'grw:meisterschaft:bannmagie:schnelle-reaktion';
    const BEWEGUNG = 'grw:meisterschaft:bewegungsmagie:effektive-bewegung';
    const l = wirkungenDesCharakters(K, [REAKTION, BEWEGUNG], {});
    const bann = zauberAnpassungen(K, l, 'Bannmagie', false);
    expect(bann).toEqual([expect.objectContaining({ quelle: 'Schnelle Reaktion', art: 'ausloesung', ausloesung: -2, immer: true })]);
    const mitTypus = zauberAnpassungen(K, l, 'Bewegungsmagie', true, ['Bewegung stärken']);
    expect(mitTypus).toEqual([expect.objectContaining({ quelle: 'Effektive Bewegung', art: 'kosten', immer: true })]);
    // Typus unbekannt: angeboten, aber nicht vorausgewählt; anderer Typus: nicht angeboten
    expect(zauberAnpassungen(K, l, 'Bewegungsmagie', true)[0].immer).toBeUndefined();
    expect(zauberAnpassungen(K, l, 'Bewegungsmagie', true, ['Bewegung'])).toEqual([]);
  });
  it('Wirkung mit zauber_typus nur für Zauber dieses Typus (erfundenes Beispiel)', () => {
    const cw = { ...liste.find(x => x.quelle === SPARSAM)!, quelle: 'test:meisterschaft:x', quelleName: 'Testmeisterschaft', quelleTyp: 'staerke' as const };
    const w = { ...cw, wirkung: { ...cw.wirkung, art: 'kosten_erhoeht', wert: '3V3', bezug: 'zauberkosten', zauber_typus: 'Animierung' } };
    const n = (typen?: string[]) => zauberAnpassungen(K, [w], 'Feuermagie', false, typen).length;
    expect(n(['Animierung', 'Objekt'])).toBe(1);
    expect(n(['Feuer'])).toBe(0);
    expect(n(undefined)).toBe(1);
  });
  it('Würfelbonus auf Zauber nur in der eigenen Schule', () => {
    expect(situativeBoni(K, liste, 'zauber', 'Lichtmagie').map(x => x.quelle)).toEqual(['Streiter des Lichtes']);
    expect(situativeBoni(K, liste, 'zauber', 'Feuermagie').map(x => x.quelle)).toEqual([]);
    const cw = liste.find(x => x.quelle === STREITER)!;
    expect(giltFuerSchule(K, cw, 'Feuermagie')).toBe(false);
  });
});

describe('Zauber-Dialog', () => {
  beforeAll(() => setzeAktivenKatalog(K, false));
  afterAll(() => setzeAktivenKatalog(null, false));
  const liste = wirkungenDesCharakters(K, [SPARSAM, AUGE], { [SPARSAM]: ['Feuermagie'], [AUGE]: ['Feuermagie'] });
  const spell = { name: 'Testzauber', school: 'Feuermagie', grade: 1, cost: '4V1', castTime: '9 Ticks', range: '5 m', duration: 'sofort', description: '' } as never;
  const leer = () => {};

  it('Schnelle Reaktion: Auslösezeit eines Bannzaubers 3 → 1 Tick, vorausgewählt', () => {
    const l = wirkungenDesCharakters(K, ['grw:meisterschaft:bannmagie:schnelle-reaktion'], {});
    const bann = { ...(spell as object), name: 'Bann-Testzauber', school: 'Bannmagie' } as never;
    render(
      <CharacterContext.Provider value={{ state: DEFAULT_STATE, dispatch: leer, calc: { wirkungen: { liste: l, fertigkeitsBoni: {} } } as never }}>
        <CastSpellModal spell={bann} schoolSkillTotal={10} schoolSkillName="Bannmagie" availableFocus={20} maxFO={20}
          focusState={{ exhausted: 0, channeled: 0, consumed: 0 } as never} splitterpunkte={3}
          onClose={leer} onCastSuccess={leer} onCastFailure={leer} onSpendSplitterpunkt={leer} />
      </CharacterContext.Provider>,
    );
    expect(screen.getByText(/^1 Tick\b/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Schnelle Reaktion/ }));
    expect(screen.queryByText(/^1 Tick\b/)).toBeNull();
  });

  it('Sparsamer Zauberer senkt die Grundkosten, Auge des Zauberers verlängert die Zauberdauer', () => {
    render(
      <CharacterContext.Provider value={{ state: DEFAULT_STATE, dispatch: leer, calc: { wirkungen: { liste, fertigkeitsBoni: {} } } as never }}>
        <CastSpellModal spell={spell} schoolSkillTotal={10} schoolSkillName="Feuermagie" availableFocus={20} maxFO={20}
          focusState={{ exhausted: 0, channeled: 0, consumed: 0 } as never} splitterpunkte={3}
          onClose={leer} onCastSuccess={leer} onCastFailure={leer} onSpendSplitterpunkt={leer} />
      </CharacterContext.Provider>,
    );
    expect(screen.getByTestId('zauber-anpassungen')).toBeTruthy();
    // Sparsamer Zauberer gilt immer: vorausgewählt, abwählbar
    expect(screen.getByText('3V1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Sparsamer Zauberer/ }));
    expect(screen.queryByText('3V1')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Sparsamer Zauberer/ }));
    expect(screen.getByText('3V1')).toBeTruthy();
    // Auge des Zauberers: Zauberdauer und Kosten gemeinsam
    fireEvent.click(screen.getByRole('button', { name: /Auge des Zauberers/ }));
    expect(screen.getByText('14 Ticks')).toBeTruthy();
    expect(screen.getByText('7V3')).toBeTruthy();
  });

  it('zu wenig Fokus nach dem Wurf: der Grund steht über dem gesperrten Knopf', () => {
    const dialog = (frei: number) => (
      <CharacterContext.Provider value={{ state: DEFAULT_STATE, dispatch: leer, calc: { wirkungen: { liste: [], fertigkeitsBoni: {} } } as never }}>
        <CastSpellModal spell={{ ...(spell as object), difficulty: '15', difficultyType: 'fest', difficultyValue: 15 } as never} schoolSkillTotal={30} schoolSkillName="Feuermagie" availableFocus={frei} maxFO={20}
          focusState={{ exhausted: 0, channeled: 0, consumed: 0 } as never} splitterpunkte={3}
          onClose={leer} onCastSuccess={leer} onCastFailure={leer} onSpendSplitterpunkt={leer} />
      </CharacterContext.Provider>);
    const zufall = vi.spyOn(Math, 'random').mockReturnValue(0.6); vi.useFakeTimers();
    const { rerender } = render(dialog(4));
    fireEvent.click(screen.getByRole('button', { name: 'Jetzt würfeln' })); act(() => { vi.advanceTimersByTime(3000); }); vi.useRealTimers(); zufall.mockRestore();
    expect(screen.queryByTestId('fokus-fehlt')).toBeNull();
    rerender(dialog(1));
    expect(screen.getByTestId('fokus-fehlt').textContent).toContain('kostet 4 FO, frei ist 1 FO');
  });
});
