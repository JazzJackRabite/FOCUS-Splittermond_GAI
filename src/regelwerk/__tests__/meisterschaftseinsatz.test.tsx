/** Meisterschaften mit Einsatz oder Wahl (GRW S. 103–137). */
import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { aktiverKatalog } from '../bruecke';
import { situativeBoni, wirkungenDesCharakters } from '../wirkungen';
import { begabtFuer, dauerHalbiert, meisterschaftsWahl, weissagungFuer } from '../meisterschaftseinsatz';
import { baseCharacterReducer, DEFAULT_STATE } from '../../hooks/useCharacterState';
import { CharacterContext } from '../../context/CharacterContext';
import { MeisterschaftsWahl } from '../../components/skills/MeisterschaftsWahl';
import { useSituativeBoni } from '../../components/play/SituativeBoni';
import type { CharacterState, Mastery } from '../../types';

describe('Meisterschaften mit Einsatz', () => {
  it('Begabter …: Splitterpunkt nachträglich, Bonus in Höhe des Attributs, nur für die eigene Fertigkeit', () => {
    expect(begabtFuer('Alchemie', ['grw:meisterschaft:alchemie:begabter-alchemist'], { VER: 4 })).toEqual([{ quelle: 'Begabter Alchemist', attribut: 'VER', wert: 4, splitterpunkte: 1 }]);
    expect(begabtFuer('Seefahrt', ['grw:meisterschaft:seefahrt:begabter-seemann'], { KON: 2 })[0]).toMatchObject({ attribut: 'KON', wert: 2 });
    expect(begabtFuer('Heilkunde', ['grw:meisterschaft:alchemie:begabter-alchemist'], { VER: 4 })).toEqual([]);
  });

  it('Wahrsager: Weissagung nach gelungener Probe gegen 20, Bonus 1 + 1 je EG, 24 Stunden, einmal', () => {
    expect(weissagungFuer('Arkane Kunde', ['grw:meisterschaft:arkane-kunde:wahrsager'])).toEqual(
      { quelle: 'Wahrsager', schwierigkeit: 20, bonus: 1, jeEg: 1, dauer: '24h', einmalig: true, fuerGefaehrten: true });
    expect(weissagungFuer('Schicksalsmagie', ['grw:meisterschaft:arkane-kunde:wahrsager'])).toBeNull();
    // kein situativer Bonus mehr (der Bonus kommt über die Weissagung)
    const k = aktiverKatalog()!;
    expect(situativeBoni(k, wirkungenDesCharakters(k, ['grw:meisterschaft:arkane-kunde:wahrsager']), 'probe', 'Wahrnehmung', {})).toEqual([]);
  });

  it('Dickschädel: Dauer von Benommen und Bewusstlos halbiert', () => {
    expect(dauerHalbiert(['grw:meisterschaft:zaehigkeit:dickschaedel']).map((x) => x.zustand)).toEqual(['Benommen', 'Bewusstlos']);
  });

  it('Wahl: Typus aus der Liste (Tierkenner) oder freie Art (Feind)', () => {
    const t = meisterschaftsWahl('grw:meisterschaft:jagdkunst:tierkenner')!;
    expect(t.art).toBe('typus');
    expect(t.optionen).toContain('Katzenartiger');
    expect(meisterschaftsWahl('grw:meisterschaft:naturkunde:feind')).toEqual({ art: 'frei', optionen: [], mehrfachNeu: true });
    expect(meisterschaftsWahl('grw:meisterschaft:alchemie:begabter-alchemist')).toBeNull();
  });

  it('Wahl wird in der Notiz der Meisterschaft gespeichert; schon gewählte Typen sind gesperrt', () => {
    const m: Mastery = { id: 'm1', name: 'Tierkenner', tier: 1, cost: 0, isFree: false, isCreationBonus: false, source: 'GRW' };
    let s: CharacterState = { ...DEFAULT_STATE, masteries: { Jagdkunst: [m] } };
    s = baseCharacterReducer(s, { type: 'SET_MASTERY_NOTE', payload: { skill: 'Jagdkunst', id: 'm1', note: 'Vogel' } });
    expect(s.masteries.Jagdkunst[0].userNote).toBe('Vogel');
    const aktionen: unknown[] = [];
    render(
      <CharacterContext.Provider value={{ state: s, dispatch: (a) => aktionen.push(a), calc: {} as never }}>
        <MeisterschaftsWahl m={{ ...m, id: 'm2' }} skill="Jagdkunst" vergeben={['Vogel']} />
      </CharacterContext.Provider>);
    const sel = screen.getByTestId('meisterschaft-wahl') as HTMLSelectElement;
    expect((sel.querySelector('option[value="Vogel"]') as HTMLOptionElement).disabled).toBe(true);
    fireEvent.change(sel, { target: { value: 'Fisch' } });
    expect(aktionen).toEqual([{ type: 'SET_MASTERY_NOTE', payload: { skill: 'Jagdkunst', id: 'm2', note: 'Fisch' } }]);
  });
});

describe('Gewählte Art im situativen Bonus', () => {
  it('Name mit Schwelle („Tierkenner (S1)“): Wahl wird über die ID gefunden', () => {
    const k = aktiverKatalog()!;
    const m: Mastery = { id: 'm1', name: 'Tierkenner (S1)', tier: 1, cost: 0, isFree: false, isCreationBonus: false, source: 'GRW', userNote: 'Vogel' };
    const state: CharacterState = { ...DEFAULT_STATE, masteries: { Jagdkunst: [m] } };
    const liste = wirkungenDesCharakters(k, ['grw:meisterschaft:jagdkunst:tierkenner']);
    const Zeige = () => { const b = useSituativeBoni('angriff', 'Klingenwaffen'); return <div data-testid="b">{b.boni.map((x) => x.bedingung).join('|')}</div>; };
    render(
      <CharacterContext.Provider value={{ state, dispatch: () => {}, calc: { wirkungen: { liste } } as never }}>
        <Zeige />
      </CharacterContext.Provider>);
    expect(screen.getByTestId('b').textContent).toContain('gewählt: Vogel');
  });
});
