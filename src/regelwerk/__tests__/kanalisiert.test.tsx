/** Kanalisierte Zauber (GRW S. 195–196) und Immunitäten der Kreaturen (GRW S. 264). */
import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { erreichteProbenstufen, kanalRegeln, wirkungsweiteM } from '../kanalisiert';
import { kreaturWerte, kreaturZustaende } from '../kreaturmerkmale';
import { standardGesundheitsstufen } from '../schadenUndHeilung';
import { baseCharacterReducer, DEFAULT_STATE } from '../../hooks/useCharacterState';
import { CharacterContext } from '../../context/CharacterContext';
import { KanalHinweis } from '../../components/play/KanalHinweis';
import type { CharacterState } from '../../types';

const stufen = () => standardGesundheitsstufen().map((s) => s.name);

describe('Kanalisierte Zauber aus dem Paket', () => {
  it('Wirkungsweite MYS + 10 m, Probe auf Entschlossenheit gegen 15, keine Stapelung, Ende bei Schlaf und Bewusstlosigkeit', () => {
    const r = kanalRegeln()!;
    expect(r.wirkungsweite).toEqual({ attribut: 'Mystik', plusM: 10 });
    expect(wirkungsweiteM(4)).toBe(14);
    expect(r.probe).toEqual({ fertigkeit: 'Entschlossenheit', schwierigkeit: 15, stufen: ['Verletzt', 'Schwer verletzt', 'Todgeweiht'], gelungen: 1, jeEg: 1 });
    expect(r.keineStapelung).toBe(true);
    expect(r.endenBei).toEqual(['Schlafend', 'Bewusstlos']);
  });

  it('Probe nur beim Erreichen von Verletzt, Schwer verletzt, Todgeweiht; übersprungene Stufen zählen mit', () => {
    expect(erreichteProbenstufen('Unverletzt', 'Angeschlagen', stufen())).toEqual([]);
    expect(erreichteProbenstufen('Angeschlagen', 'Verletzt', stufen())).toEqual(['Verletzt']);
    expect(erreichteProbenstufen('Angeschlagen', 'Schwer verletzt', stufen())).toEqual(['Verletzt', 'Schwer verletzt']);
    expect(erreichteProbenstufen('Verletzt', 'Angeschlagen', stufen())).toEqual([]); // Heilung
  });

  it('offene Probe wird gesetzt und zurückgesetzt', () => {
    let s = baseCharacterReducer(DEFAULT_STATE, { type: 'PLAY_KANAL_PROBE', payload: ['Verletzt'] });
    expect(s.playState.kanalProbe).toEqual(['Verletzt']);
    s = baseCharacterReducer(s, { type: 'PLAY_KANAL_PROBE', payload: null });
    expect(s.playState.kanalProbe).toBeUndefined();
  });

  it('Hinweis im Spielmodus: Wirkungsweite, offene Probe, Ende bei Bewusstlos', () => {
    const c: CharacterState = { ...DEFAULT_STATE, playState: { ...DEFAULT_STATE.playState, kanalProbe: ['Verletzt'],
      channeledSpells: [{ id: 'z1', name: 'Testzauber', channeledFocus: 2 } as never],
      conditions: [{ id: 'c1', key: 'Bewusstlos' }] } };
    render(
      <CharacterContext.Provider value={{ state: c, dispatch: () => {}, calc: { currentAttributes: { MYS: 3 } } as never }}>
        <KanalHinweis />
      </CharacterContext.Provider>);
    expect(screen.getByTestId('kanal-hinweis').textContent).toContain('MYS + 10 m = 13 m');
    expect(screen.getByTestId('kanal-probe').textContent).toContain('Verletzt erreicht: Probe auf Entschlossenheit gegen 15');
    expect(screen.getByTestId('kanal-ende').textContent).toContain('Bewusstlos');
  });
});

describe('Immunitäten der Kreaturen', () => {
  it('Körperlos: immun gegen Blutend und Fallschaden; Betäubungsimmunität: Bewusstlos und Schlafend; Giftimmunität', () => {
    const w = kreaturWerte(['Körperlos', 'Betäubungsimmunität', 'Giftimmunität']);
    expect(w.immunZustaende.map((i) => i.zustand)).toEqual(['Blutend', 'Bewusstlos', 'Schlafend']);
    expect([w.immunFallschaden, w.immunGift]).toEqual(['Körperlos', 'Giftimmunität']);
    const z = [{ key: 'Blutend', level: 2 }, { key: 'Liegend' }, { key: 'Schlafend' }];
    expect(kreaturZustaende(z, w).map((x) => x.key)).toEqual(['Liegend']);
    expect(kreaturZustaende(z, kreaturWerte([])).map((x) => x.key)).toEqual(['Blutend', 'Liegend', 'Schlafend']);
  });
});
