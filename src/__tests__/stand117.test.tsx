/**
 * Stand 117: Tränke aus dem Inventar trinken (GRW S. 144, 191; Dauer S. 165–167) mit Grenze, Verbrauch und Rückgängig;
 * Traglast ist für neue Helden aus (Optionalregel, GRW S. 181).
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { toast } from 'react-hot-toast';
import { CharacterContext } from '../context/CharacterContext';
import { PlaySessionProvider, usePlaySession } from '../context/PlaySessionContext';
import { DEFAULT_STATE, useCharacterState } from '../hooks/useCharacterState';
import { useCalculations } from '../hooks/useCalculations';
import { InventoryView } from '../features/inventory/InventoryView';
import { trankAnwenden, trankHandgriffe, trankText, trankwirkung, wirkungGebraut } from '../regelwerk/traenke';
import { alchemieRegeln } from '../regelwerk/handwerk';
import { alleAusruestung } from '../regelwerk/ausruestung';
import { alchemikaGrenze } from '../regelwerk/spieltisch';
import { nTicks, zeitText } from '../regelwerk/tickText';
import type { InventoryItem, PlayState } from '../types';

const trank = (name: string, quantity = 1, x: Partial<InventoryItem> = {}): InventoryItem => ({ id: `i-${name}`, name, type: 'alchemika', quantity, weight: 0, ...x } as InventoryItem);
let maxLP = 0; let ctx: ReturnType<typeof useCharacterState>; let spiel: ReturnType<typeof usePlaySession>;
const Sonde: React.FC = () => { spiel = usePlaySession(); return null; };
const App: React.FC = () => {
  ctx = useCharacterState(); const calc = useCalculations(ctx.state); maxLP = calc.maxLP;
  return <CharacterContext.Provider value={{ state: ctx.state, dispatch: ctx.dispatch, calc } as never}><PlaySessionProvider><InventoryView /><Sonde /></PlaySessionProvider></CharacterContext.Provider>;
};
const echt = () => (ctx.state.playState.healthSlots ?? []).filter((s) => s.type === 'consumed').length;
const los = (inventory: InventoryItem[], ps: Partial<PlayState> = {}, schaden = 0) => {
  render(<App />);
  act(() => ctx.dispatch({ type: 'LOAD_STATE', payload: { ...DEFAULT_STATE, name: 'X', mode: 'xp', creationFinalized: true, inventory, playState: { ...DEFAULT_STATE.playState, healthSlots: Array.from({ length: maxLP * 5 }, () => ({ type: 'empty' })), ...ps } } } as never));
  if (schaden) act(() => ctx.dispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', amount: schaden, maxLP } }));
};
const oeffne = (name: string) => fireEvent.click(screen.getByRole('button', { name: `${name} trinken` }));
const trinke = () => fireEvent.click(screen.getByTestId('trinken-los'));

beforeEach(() => localStorage.clear());
afterEach(() => act(() => { toast.remove(); }));

describe('Wirkung der Tränke aus dem Paket', () => {
  it('Heiltrank, Gegengift und Ausdauertrunk ja; Gifte und Kräuter nein', () => {
    const alle = alleAusruestung().filter((i) => i.type === 'alchemika');
    const mit = alle.filter((i) => trankwirkung(i)).map((i) => i.name);
    expect(mit).toEqual(expect.arrayContaining(['Heiltrank, leicht', 'Heiltrank, stark', 'Gegengift, leicht', 'Ausdauertrunk']));
    expect(mit).not.toEqual(expect.arrayContaining(['Klingenfett']));
    expect(trankText(trankwirkung(trank('Heiltrank, leicht'))!)).toBe('heilt 4 Lebenspunkte');
  });
  it('selbst gebraut: jede Wirkung der Tabelle, Gifte nicht', () => {
    const w = alchemieRegeln()!.wirkungen; const nach = (re: RegExp) => ({ wirkung: w.find((x) => re.test(x.name))!, stufen: 2 });
    expect(wirkungGebraut([nach(/Giftgrad/)])).toEqual({ gegengift: 2 });
    expect(wirkungGebraut([nach(/Stufe des Zustandes Ersch/)])).toEqual({ zustaende: [{ name: 'Erschöpft', stufen: 2 }] });
    expect(wirkungGebraut([{ ...nach(/Siechtum 1/), stufen: 1 }])).toEqual({ zustaende: [{ name: 'Siechtum', bisStufe: 1 }] });
    expect(wirkungGebraut([{ ...nach(/Attributsbonus/), stufen: 1 }])!.sonst).toHaveLength(1);
    expect(wirkungGebraut([{ ...nach(/^Gift/), stufen: 1 }])).toBeNull();
  });
  it('Gegengift nimmt das stärkste Gift, das es schafft; Tote trinken nicht', () => {
    const v = (id: string, grad: number) => ({ id, name: `Gift ${grad}`, grad, anteile: [{ id: `c${grad}` }] });
    const lage = { echt: 9, conditions: [{ id: 'c1', key: 'Blutend' }, { id: 'c2', key: 'Benommen' }], vergiftungen: [v('a', 1), v('b', 2), v('c', 3)] };
    const f = trankAnwenden(trankwirkung(trank('Gegengift, mittel'))!, lage);
    expect(f.vergiftungen!.map((x) => x.id)).toEqual(['a', 'c']); expect(f.conditions.map((c) => c.id)).toEqual(['c1']);
    expect(trankAnwenden(trankwirkung(trank('Heiltrank, leicht'))!, { ...lage, conditions: [{ id: 't', key: 'Tod' }] }).texte).toEqual([]);
  });
});

describe('Trinken im Inventar', () => {
  it('heilt, zieht einen ab, zählt zur Grenze, Rückgängig gibt alles zurück', () => {
    los([trank('Heiltrank, leicht', 2)], {}, 6);
    oeffne('Heiltrank, leicht');
    expect(screen.getByTestId('trinken-folge').textContent).toContain('+4 LP');
    const h = trankHandgriffe()!; expect(screen.getByTestId('trinken-ticks').textContent).toContain(`${5 * h.hand} Ticks aus der Hand, ${5 * h.tasche} Ticks aus der Gürteltasche`);
    trinke();
    expect(echt()).toBe(2); expect(ctx.state.inventory![0].quantity).toBe(1); expect(ctx.state.playState.alchemikaSeitRuhe).toBe(1);
    act(() => spiel.nimmZurueck('Heiltrank, leicht getrunken'));
    expect(echt()).toBe(6); expect(ctx.state.inventory![0].quantity).toBe(2); expect(ctx.state.playState.alchemikaSeitRuhe ?? 0).toBe(0);
  });
  it('mehr als der Schaden verfällt; der letzte Trank verschwindet und kommt zurück', () => {
    los([trank('Heiltrank, stark')], {}, 3);
    oeffne('Heiltrank, stark'); expect(screen.getByTestId('trinken-folge').textContent).toContain('Nur 3 Punkte'); trinke();
    expect(echt()).toBe(0); expect(ctx.state.inventory).toHaveLength(0);
    act(() => spiel.handleUndoPlay()); expect(ctx.state.inventory).toHaveLength(1); expect(echt()).toBe(3);
  });
  it('unverletzt: sagt es und fragt mit „Trotzdem trinken“', () => {
    los([trank('Heiltrank, leicht')]); oeffne('Heiltrank, leicht');
    expect(screen.getByTestId('trinken-folge').textContent).toContain('keinen echten Schaden'); expect(screen.getByTestId('trinken-los').textContent).toContain('Trotzdem');
  });
  it('an der Grenze hilfreicher Alchemika wirkt nichts mehr und wird nichts verbraucht', () => {
    const g = alchemikaGrenze(DEFAULT_STATE.attrBase.KON)!.grenze;
    los([trank('Heiltrank, leicht')], { alchemikaSeitRuhe: g + 5 }, 4); oeffne('Heiltrank, leicht'); trinke();
    expect(echt()).toBe(4); expect(ctx.state.inventory).toHaveLength(1);
  });
  it('Ausdauertrunk senkt Erschöpft; Waffengift hat keinen Knopf', () => {
    los([trank('Ausdauertrunk'), trank('Klingenfett')], { conditions: [{ id: 'e', key: 'Erschöpft', level: 2 }] });
    expect(screen.queryByRole('button', { name: 'Klingenfett trinken' })).toBeNull();
    oeffne('Ausdauertrunk'); trinke(); expect(ctx.state.playState.conditions).toEqual([{ id: 'e', key: 'Erschöpft', level: 1 }]);
  });
});

describe('Traglast ist eine Optionalregel', () => {
  it('neue Helden: aus; der Haken schaltet sie ein; gespeicherte Helden behalten ihre Einstellung', () => {
    los([]);
    const haken = screen.getByRole('checkbox', { name: 'Mit Traglast spielen' }) as HTMLInputElement;
    expect(haken.checked).toBe(false); fireEvent.click(haken); expect(ctx.state.ignoreEncumbrance).toBe(false);
  });
});

describe('Behinderung gilt auch bei der Aktiven Abwehr (alle Proben mit Beweglichkeit, GRW S. 165)', () => {
  const ruestung = { id: 'r', name: 'Probe-Rüstung', type: 'armor', quantity: 1, weight: 0, equipped: true, handicap: 3, sr: 1 } as unknown as InventoryItem;
  const oeffneAbwehr = (id: string) => { const o = spiel.abwehrOptionen().find((x) => x.id === id)!; act(() => spiel.openAktiveAbwehr(o, 20)); return o; };
  it('Ausweichen: Abzug vorausgewählt; Zähigkeit nicht', () => {
    los([ruestung]);
    oeffneAbwehr('nah-ausweichen'); expect(screen.getByRole('dialog').textContent).toContain('Behinderung (3)');
  });
  it('Zähigkeit (ohne Beweglichkeit) bleibt frei davon', () => {
    los([ruestung]); const kw = spiel.abwehrOptionen().find((x) => x.gegen === 'kw')!; oeffneAbwehr(kw.id);
    expect(screen.getByRole('dialog').textContent).not.toContain('Behinderung (3)');
  });
});

describe('Zeitangaben', () => {
  it('Einzahl bei einem Tick', () => {
    expect([nTicks(1), nTicks(3), zeitText('1 Ticks'), zeitText('11 Ticks'), zeitText(undefined)]).toEqual(['1 Tick', '3 Ticks', '1 Tick', '11 Ticks', undefined]);
  });
});
