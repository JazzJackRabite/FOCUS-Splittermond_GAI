/**
 * Stand 115, Kundentest: Traglast ohne Grundausstattung und getragene Rüstung (GRW S. 181), Rückgängig gibt verbrauchte
 * Gegenstände zurück und nimmt ein Ereignis in einem Schritt zurück, Texte ohne Klammerformen, Schriften aus der App.
 */
import React from 'react';
import fs from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { act, render } from '@testing-library/react';
import { CharacterContext } from '../context/CharacterContext';
import { PlaySessionProvider, usePlaySession } from '../context/PlaySessionContext';
import { useCharacterState } from '../hooks/useCharacterState';
import { useCalculations } from '../hooks/useCalculations';
import { useGepaeckTraenke } from '../components/play/useGepaeckTraenke';
import { freieLast, startausruestung } from '../regelwerk/startausruestung';
import { heiltraenke } from '../regelwerk/schadenUndHeilung';
import { pruefTextLesbar } from '../regelwerk/erschaffungEditor';
import { ohneWiederholung } from '../features/inventory/InventoryView';
import { anzahl, attributKuerzel } from '../utils/worte';
import type { CharacterState, InventoryItem } from '../types';

const ding = (x: Partial<InventoryItem>): InventoryItem => ({ id: x.name ?? 'x', name: 'Ding', type: 'gear', quantity: 1, weight: 1, ...x } as InventoryItem);

describe('Traglast: was nicht mitzählt (GRW S. 181)', () => {
  it('Grundausstattung in der Anzahl aus dem Paket, der Rest zählt', () => {
    const s = startausruestung()!;
    const teil = s.fest.find((t) => t.anzahl > 1)!;
    expect(freieLast([ding({ name: teil.name, quantity: teil.anzahl })])).toBe(teil.anzahl);
    expect(freieLast([ding({ name: teil.name, quantity: teil.anzahl + 5 })])).toBe(teil.anzahl);
  });
  it('von den Wahlmöglichkeiten nur eine', () => {
    const [a, b] = startausruestung()!.wahl;
    const alle = [...a, ...b].map((t) => ding({ name: t.name, quantity: t.anzahl }));
    expect(freieLast(alle)).toBe(a.reduce((n, t) => n + t.anzahl, 0));
  });
  it('getragene Rüstung ja, abgelegte Rüstung und Schild nein; Handwerkszeug und freie Waffe ja', () => {
    expect(freieLast([ding({ type: 'armor', equipped: true, weight: 4 })])).toBe(4);
    expect(freieLast([ding({ type: 'armor', equipped: false, weight: 4 }), ding({ type: 'shield', equipped: true, weight: 3 })])).toBe(0);
    expect(freieLast([ding({ startausruestung: 'waffe', weight: 2 }), ding({ startausruestung: 'handwerkszeug', weight: 3, quantity: 2 })])).toBe(8);
  });
});

let stand: CharacterState; let sende: (a: never) => void; let spiel: ReturnType<typeof usePlaySession>; let trinke: (id: string) => unknown;
const Sonde: React.FC = () => { spiel = usePlaySession(); trinke = useGepaeckTraenke().benutze; return null; };
const Huelle: React.FC = () => {
  const { state, dispatch } = useCharacterState();
  const calc = useCalculations(state);
  stand = state; sende = dispatch as never;
  return <CharacterContext.Provider value={{ state, dispatch, calc }}><PlaySessionProvider><Sonde /></PlaySessionProvider></CharacterContext.Provider>;
};
const eintrag = (title: string) => ({ category: 'heal' as const, title });

describe('Rückgängig im Spiel', () => {
  beforeEach(() => localStorage.clear());
  it('legt den getrunkenen Trank zurück ins Gepäck, auch wenn es der letzte war', async () => {
    render(<Huelle />);
    const trank = heiltraenke()[0];
    for (const menge of [2, 1]) {
      act(() => sende({ type: 'ADD_INVENTORY_ITEM', payload: ding({ id: `t${menge}`, name: trank.name, type: 'alchemika', quantity: menge }) } as never));
      await act(async () => { trinke(trank.id); spiel.logAndDispatch({ type: 'PLAY_SET_SPLITTER', payload: 1 }, eintrag('geheilt')); });
      expect(stand.inventory!.find((i) => i.id === `t${menge}`)?.quantity ?? 0).toBe(menge - 1);
      act(() => spiel.handleUndoPlay());
      expect(stand.inventory!.find((i) => i.id === `t${menge}`)?.quantity).toBe(menge);
      act(() => sende({ type: 'REMOVE_INVENTORY_ITEM', payload: { id: `t${menge}` } } as never));
    }
  });
  it('ein Ereignis aus zwei Teilen ist ein Schritt', () => {
    render(<Huelle />);
    act(() => {
      spiel.logAndDispatch({ type: 'PLAY_SET_SPLITTER', payload: 2 }, eintrag('Teil 1'));
      spiel.logAndDispatch({ type: 'PLAY_ADD_CONDITION', payload: { id: 'c', key: 'Blutend', level: 1 } }, eintrag('Teil 2'));
    });
    expect(spiel.protocolHistory).toHaveLength(2);
    expect(spiel.playHistory).toHaveLength(1);
    act(() => spiel.handleUndoPlay());
    expect(stand.playState.conditions ?? []).toEqual([]);
    expect(spiel.protocolHistory).toHaveLength(0);
    expect(spiel.playHistory).toHaveLength(0);
  });
  it('was später im Gepäck dazukommt, bleibt beim Rückgängig', async () => {
    render(<Huelle />);
    const trank = heiltraenke()[0];
    act(() => sende({ type: 'ADD_INVENTORY_ITEM', payload: ding({ id: 't', name: trank.name, type: 'alchemika', quantity: 2 }) } as never));
    await act(async () => { trinke(trank.id); spiel.logAndDispatch({ type: 'PLAY_SET_SPLITTER', payload: 1 }, eintrag('geheilt')); });
    act(() => sende({ type: 'UPDATE_INVENTORY_ITEM', payload: { id: 't', updates: { quantity: 5 } } } as never));
    act(() => spiel.handleUndoPlay());
    expect(stand.inventory!.find((i) => i.id === 't')?.quantity).toBe(6);
  });
});

describe('Texte und Schriften', () => {
  it('Einzahl, Mehrzahl, Kürzel', () => {
    expect([anzahl(1, 'Zustand', 'Zustände'), anzahl(2, 'Zustand', 'Zustände'), anzahl(0, 'Punkt', 'Punkte')]).toEqual(['1 Zustand', '2 Zustände', '0 Punkte']);
    expect([attributKuerzel('STA'), attributKuerzel('BEW')]).toEqual(['STÄ', 'BEW']);
  });
  it('Karte im Inventar wiederholt die Marken nicht', () => {
    expect(ohneWiederholung('Last: 1 | Härte: 0 | Preis: 10 T | Verfügbarkeit: Dorf')).toBe('Verfügbarkeit: Dorf');
    expect(ohneWiederholung('Schaden: 1W6 | Verfügbarkeit: Dorf | Merkmale: Scharf 2 Ein Text.', 'Scharf 2')).toBe('Verfügbarkeit: Dorf | Ein Text.');
  });
  it('keine Verbindung zu fremden Schriftservern; jede genannte Schriftdatei liegt bei', () => {
    const css = ['src/index.css', 'src/fundament/schriften.css', 'src/fundament/fundament.css', 'src/fundament/klassen.css', 'index.html', 'public/sw.js'].map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    expect(css).not.toMatch(/googleapis|gstatic/);
    const dateien = [...css.matchAll(/url\('\/(fonts\/[^']+)'\)/g)].map((m) => m[1]);
    expect(dateien.length).toBeGreaterThan(5);
    for (const d of dateien) expect(fs.existsSync(`public/${d}`)).toBe(true);
  });
});

describe('Regelprüfung der Erschaffung: Sätze für Spieler', () => {
  it('ohne Feldnamen und Listenklammern', () => {
    expect(pruefTextLesbar('Modul: fertigkeiten[5] („Handwerk oder eine Magieschule 1“) braucht eine gültige Wahl')).toBe('Modul: „Handwerk oder eine Magieschule 1“ noch wählen');
    expect(pruefTextLesbar("Modul: Stärke aus ['Eins', 'Zwei'] wählen")).toBe('Modul: Stärke noch wählen (Eins oder Zwei)');
    expect(pruefTextLesbar('Ausbildung (frei): 2 Meisterschaften wählen', 1)).toBe('Ausbildung (frei): 1 statt 2 Meisterschaften gewählt');
    expect(pruefTextLesbar('freie Rassenmodifikatoren: 0 statt 1 gewählt')).toBe('Freie Rassenmodifikatoren: 0 statt 1 gewählt');
  });
});
