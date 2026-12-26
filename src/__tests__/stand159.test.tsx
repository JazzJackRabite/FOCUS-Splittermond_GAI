/**
 * Alle Handlungen im Kampf ausführen (Stand 159, GRW S. 158–167): Regeln aus dem Paket, Handlungsliste, Fenster ohne Spielbrett.
 * Mit einer Figur auf dem Rad: features/spielbrett/__tests__/bewegen.test.tsx.
 */
import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HandlungenKarte } from '../components/play/Handlungsliste';
import { PlaySharedVitals } from '../components/play/PlaySharedVitals';
import { CharacterContext } from '../context/CharacterContext';
import { PlaySessionProvider, usePlaySession } from '../context/PlaySessionContext';
import { setzeHausregeln } from '../fundament/hausregeln';
import { useCalculations } from '../hooks/useCalculations';
import { useCharacterState } from '../hooks/useCharacterState';
import { aktiverKatalog } from '../regelwerk/bruecke';
import { atemholen, bewegungGesperrt, bewegungsarten, dauerVon, handgriffe, haltungVon, istKontinuierlich, loesen } from '../regelwerk/kampfhandlungen';
import { gelernteMeisterschaften } from '../regelwerk/meisterschaftswerte';
import { handlungen, tickAenderungen } from '../regelwerk/tickkosten';
import { ziehenGesperrt } from '../regelwerk/kampflage';
import { validateCharacterImport } from '../utils/importValidation';
import type { CharacterAction, CharacterState, InventoryItem } from '../types';

const OHNE = { zuschlag: 0, benommen: 0, aenderungen: [] };
const mit = (...l: [string, string][]) => ({ masteries: l.reduce<Record<string, { id: string; name: string; tier: number }[]>>((o, [n, f]) => ({ ...o, [f]: [...(o[f] ?? []), { id: n, name: n, tier: 1 }] }), {}) }) as unknown as CharacterState;
const ms = (...l: [string, string][]) => gelernteMeisterschaften(mit(...l));
const waffe = (name: string, weaponSkill: string, attributes = ''): InventoryItem => ({ id: name, name, type: 'weapon', weaponSkill, attributes, equipped: true, quantity: 1, weight: 1 }) as InventoryItem;

describe('Regeln aus dem Paket', () => {
  it('jede Handlung der Tabellen hat eine Kennung, keine doppelt', () => {
    const l = handlungen();
    expect(l).toHaveLength(24); // die 23 der Übersicht und „Meisterschafts-Manöver“
    expect(l.every((h) => /^[a-z_]+$/.test(h.schluessel))).toBe(true);
    expect(new Set(l.map((h) => h.schluessel)).size).toBe(l.length);
  });
  it('Strecken: Laufen GSW, Sprinten dreifach, Kriechen 1 m, frei 2 m (GRW S. 159)', () => {
    const b = bewegungsarten(7, OHNE);
    expect(b.map((x) => [x.id, x.meter, x.ticks])).toEqual([['laufen', 7, 5], ['sprinten', 21, 10], ['kriechen', 1, 5], ['freie_bewegung', 2, 0]]);
    expect(b[1].keineReaktionen).toBe(true);
    expect(b[1].teilstrecken).toEqual([{ ticks: 0, anteil: 0 }, { ticks: 3, anteil: 0.25 }, { ticks: 5, anteil: 0.5 }, { ticks: 7, anteil: 0.75 }]);
    expect(bewegungsarten(7, { ...OHNE, benommen: 2 })[0].ticks).toBe(7);
  });
  it('Meisterschaften: Ausweichbewegungen mit drei Vierteln der GSW, Auf Abstand halten ohne Gelegenheitsangriff', () => {
    const b = bewegungsarten(7, OHNE, ms(['Ausweichbewegungen', 'Akrobatik']));
    const a = b.find((x) => x.name === 'Ausweichbewegungen')!;
    expect([a.meter, a.ticks]).toEqual([15, 10]); // 5,25 → 5, dreifach
    expect(a.hinweise[0]).toContain('Kein Gelegenheitsangriff');
    const lang = [waffe('Speer', 'Stangenwaffen', 'Lange Waffe')], halten = ms(['Auf Abstand halten', 'Stangenwaffen']);
    expect(bewegungsarten(7, OHNE, halten, lang)[0].hinweise[0]).toContain('Auf Abstand halten');
    expect(bewegungsarten(7, OHNE, halten, [])[0].hinweise[0]).toContain('bekommt einen Gelegenheitsangriff');
  });
  it('Lösen aus dem Kampf: Wege, Lange Waffe ±3, Auf Abstand halten', () => {
    expect(loesen()).toMatchObject({ gegen: 'GW', meter: 2, wege: [{ fertigkeit: 'Akrobatik' }], bonus: null, gelingt: null, gegnerMalus: { wert: -3 } });
    const speer = [waffe('Speer', 'Stangenwaffen', 'Lange Waffe')];
    expect(loesen(ms(['Rückzugsgefecht', 'Stangenwaffen'], ['Ablenken', 'Redegewandtheit']), speer)!.wege.map((w) => [w.fertigkeit, w.waffe])).toEqual([['Akrobatik', undefined], ['Stangenwaffen', 'Speer'], ['Redegewandtheit', undefined]]);
    expect(loesen([], speer)!.bonus).toMatchObject({ wert: 3, gegenGleiche: 3 });
    expect(loesen(ms(['Auf Abstand halten', 'Stangenwaffen']), speer)).toMatchObject({ gelingt: 'Auf Abstand halten', bonus: { wert: 3, gegenGleiche: 5 } });
  });
  it('Atemholen, Handgriffe, Haltung, Ringend, volle Hände', () => {
    expect(atemholen({ KON: 3 })).toMatchObject({ menge: 13, formel: '10 + KON' });
    expect(handgriffe().find((g) => g.waffe)).toMatchObject({ anzahl: 1 });
    expect(handgriffe().find((g) => g.text.includes('Leuchtmittel'))).toMatchObject({ anzahl: 2, bis: 3 });
    expect(haltungVon({})).toBeNull();
    expect(haltungVon({ haltung: 'Kniend' })).toBe('Kniend');
    expect(haltungVon({ haltung: 'Kniend', conditions: [{ id: 'a', key: 'Bewusstlos' }] })).toBe('Liegend');
    expect(bewegungGesperrt([{ id: 'a', key: 'Ringend' }])).toBe('Ringend');
    expect(bewegungGesperrt([{ id: 'a', key: 'Benommen', level: 1 }])).toBeNull();
    const zwei = [waffe('A', 'Klingenwaffen'), waffe('B', 'Klingenwaffen')];
    expect(ziehenGesperrt({ name: 'C' }, zwei)).toContain('Beide Hände');
    expect(ziehenGesperrt({ name: 'C' }, zwei.slice(1))).toBeNull();
  });
  it('Stehaufmännchen: Aufstehen in 3 Ticks und sofort', () => {
    const kx = { ...OHNE, aenderungen: tickAenderungen(mit(['Stehaufmännchen', 'Akrobatik']), aktiverKatalog()) };
    expect([dauerVon('aufstehen_liegend', OHNE), istKontinuierlich('aufstehen_liegend', OHNE)]).toEqual([6, true]);
    expect([dauerVon('aufstehen_liegend', kx), istKontinuierlich('aufstehen_liegend', kx)]).toEqual([3, false]);
  });
});

let api: ReturnType<typeof usePlaySession>, sende: (a: CharacterAction) => void, held: CharacterState;
const Sonde: React.FC = () => { api = usePlaySession(); return null; };
const Huelle: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const { state, dispatch } = useCharacterState();
  const calc = useCalculations(state);
  held = state; sende = dispatch;
  return <CharacterContext.Provider value={{ state, dispatch, calc }}><PlaySessionProvider><Sonde />{children}</PlaySessionProvider></CharacterContext.Provider>;
};
const knopf = (name: string) => within(screen.getByTestId(`handlung-${name}`)).queryByRole('button') as HTMLButtonElement | null;
const tun = () => fireEvent.click(screen.getByTestId('handlung-ausfuehren'));
const betaeubt = () => held.playState.healthSlots.filter((s) => s.type === 'exhausted').length;

beforeEach(() => { localStorage.clear(); setzeHausregeln(false); });
afterEach(() => { cleanup(); setzeHausregeln(false); });

describe('Handlungsliste und Fenster ohne Spielbrett', () => {
  it('jede Handlung ist ein Knopf; Laufen, Sprinten und Kriechen nennen die Strecke zum Ansagen', () => {
    render(<Huelle><HandlungenKarte /></Huelle>);
    const ohneKnopf = handlungen().filter((h) => !knopf(h.name)).map((h) => h.schluessel);
    expect(ohneKnopf).toEqual(['kriechen', 'laufen', 'sprinten']);
    expect(screen.getByTestId('handlung-Laufen').textContent).toMatch(/bis \d+ m/);
    expect(knopf('Schildstoß')!.disabled).toBe(true);
    expect(screen.getByTestId('handlung-Schildstoß').textContent).toContain('kein Schild angelegt');
    expect(knopf('Aufstehen (liegend)')!.disabled).toBe(true);
  });
  it('kein Knopf läuft ins Leere: Jede freie Handlung öffnet ein Fenster', () => {
    render(<Huelle><HandlungenKarte /></Huelle>);
    for (const h of handlungen()) {
      const k = knopf(h.name);
      if (!k || k.disabled) continue;
      fireEvent.click(k);
      expect(screen.queryAllByRole('dialog').length, h.name).toBeGreaterThan(0);
      act(() => { api.oeffneHandlung(null); api.setRollConfig(null); api.setAttackTarget(null); });
    }
  });
  it('Fallenlassen und Aufstehen ändern die Haltung, der Angriff kennt sie; Rückgängig nimmt sie zurück', () => {
    render(<Huelle><HandlungenKarte /></Huelle>);
    fireEvent.click(knopf('Fallenlassen')!);
    tun();
    expect(haltungVon(held.playState)).toBe('Liegend');
    expect(knopf('Fallenlassen')!.disabled).toBe(true);
    act(() => api.openRollForWeapon('Testklinge', 'Klingenwaffen', 0, { damage: '1W6', wgs: 8, range: 'Nahkampf' }));
    expect((screen.getByTestId('position-eigene') as HTMLSelectElement).value).toBe('Liegend');
    act(() => api.setAttackTarget(null));
    fireEvent.click(knopf('Aufstehen (liegend)')!);
    tun();
    expect(haltungVon(held.playState)).toBeNull();
    act(() => api.handleUndoPlay());
    expect(haltungVon(held.playState)).toBe('Liegend');
  });
  it('Hinknien gilt im Angriff; wer hinfällt, kniet nicht mehr', () => {
    render(<Huelle><PlaySharedVitals /></Huelle>);
    fireEvent.click(within(screen.getByTestId('haltung')).getByRole('button'));
    fireEvent.click(within(screen.getByRole('group', { name: 'Haltung' })).getByRole('button', { name: 'Kniend' }));
    tun();
    expect(screen.getByTestId('haltung').textContent).toContain('Kniend');
    act(() => api.openRollForWeapon('Testklinge', 'Klingenwaffen', 0, { damage: '1W6', wgs: 8, range: 'Nahkampf' }));
    expect((screen.getByTestId('position-eigene') as HTMLSelectElement).value).toBe('Kniend');
    act(() => api.setAttackTarget(null));
    act(() => sende({ type: 'PLAY_ADD_CONDITION', payload: { id: 'x', key: 'Liegend' } }));
    act(() => sende({ type: 'PLAY_REMOVE_CONDITION', payload: { id: 'x' } }));
    expect(haltungVon(held.playState)).toBeNull();
  });
  it('Atemholen heilt nur Betäubungsschaden und geht erst nach einer Pause wieder', () => {
    render(<Huelle><HandlungenKarte /></Huelle>);
    act(() => sende({ type: 'PLAY_RESET', payload: { maxLP: 8, maxFocus: 10, maxSplitter: 3 } }));
    act(() => sende({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', amount: 3, maxLP: 8 } }));
    act(() => sende({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'exhausted', amount: 14, maxLP: 8 } }));
    fireEvent.click(knopf('Atemholen')!);
    tun();
    expect(betaeubt()).toBe(3); // 10 + KON 1
    expect(held.playState.healthSlots.filter((s) => s.type === 'consumed')).toHaveLength(3);
    expect(knopf('Atemholen')!.disabled).toBe(true);
    act(() => setzeHausregeln(true));
    expect(knopf('Atemholen')!.disabled).toBe(false);
    act(() => setzeHausregeln(false));
    act(() => sende({ type: 'PLAY_HEAL_EXHAUSTED', payload: { healAllStun: false, stunAmount: 0 } } as CharacterAction));
    expect(knopf('Atemholen')!.disabled).toBe(false);
  });
  it('Waffe ziehen und fallen lassen', () => {
    render(<Huelle><HandlungenKarte /></Huelle>);
    act(() => sende({ type: 'ADD_INVENTORY_ITEM', payload: { ...waffe('Dolch', 'Klingenwaffen'), equipped: false } }));
    const hand = () => !!held.inventory!.find((i) => i.name === 'Dolch')!.equipped;
    expect(knopf('Gegenstand fallen lassen')!.disabled).toBe(true);
    fireEvent.click(knopf('Gegenstand verwenden')!);
    fireEvent.click(screen.getByRole('button', { name: 'Dolch ziehen' }));
    tun();
    expect(hand()).toBe(true);
    act(() => api.handleUndoPlay());
    expect(hand()).toBe(false);
    act(() => sende({ type: 'UPDATE_INVENTORY_ITEM', payload: { id: 'Dolch', updates: { equipped: true } } }));
    fireEvent.click(knopf('Gegenstand fallen lassen')!);
    tun();
    expect(hand()).toBe(false);
  });
  it('Lücke suchen und Gelegenheitsangriff sind im Angriffsfenster schon gewählt', () => {
    render(<Huelle><HandlungenKarte /></Huelle>);
    fireEvent.click(knopf('Lücke suchen')!);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Waffenlos/ }));
    expect(screen.getByTestId('lage-ticks').textContent).toContain('2');
    act(() => api.setAttackTarget(null));
    fireEvent.click(knopf('Gelegenheitsangriff')!);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Waffenlos/ }));
    expect(screen.getByTestId('gelegenheitsangriff').getAttribute('aria-pressed')).toBe('true');
  });
  it('Lösen: Probe gegen den eingetragenen GW mit 5 Ticks', () => {
    render(<Huelle><HandlungenKarte /></Huelle>);
    fireEvent.click(knopf('Aus dem Kampf lösen')!);
    fireEvent.change(screen.getByLabelText('GW des Gegners'), { target: { value: '19' } });
    tun();
    expect(api.rollConfig).toMatchObject({ skillName: 'Aus dem Kampf lösen', fertigkeit: 'Akrobatik', initialSchwierigkeit: 19, ticks: 5 });
  });
  it('Ringend sperrt Bewegungshandlungen, Befreien geht dann', () => {
    render(<Huelle><HandlungenKarte /></Huelle>);
    expect(knopf('Aus Umklammerung befreien')!.disabled).toBe(true);
    act(() => sende({ type: 'PLAY_ADD_CONDITION', payload: { id: 'r', key: 'Ringend' } }));
    expect(knopf('Aus Umklammerung befreien')!.disabled).toBe(false);
    expect(knopf('Fallenlassen')!.disabled).toBe(true);
    expect(screen.getByTestId('handlung-Laufen').textContent).toContain('Ringend');
  });
  it('Aktionen aus Meisterschaften lassen sich ausführen, mit ihrem Regeltext', () => {
    render(<Huelle><HandlungenKarte /></Huelle>);
    act(() => sende({ type: 'ADD_MASTERY', payload: { skill: 'Anführen', mastery: { id: 'h', name: 'Herausforderung', tier: 1, cost: 0, isFree: true, isCreationBonus: false, source: 'GRW' } } }));
    fireEvent.click(within(screen.getByTestId('meisterschaft-aktion-Herausforderung')).getByRole('button'));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('10 Ticks');
    expect(dialog.textContent).toContain('Zweikampf');
    tun();
    expect(api.protocolHistory[0]).toMatchObject({ title: 'Herausforderung' });
  });
  it('Haltung und Atemholen überstehen Export und Import', () => {
    render(<Huelle />);
    act(() => sende({ type: 'PLAY_HALTUNG', payload: { haltung: 'Kniend', id: 'x' } }));
    act(() => sende({ type: 'PLAY_ATEMHOLEN', payload: { menge: 5 } }));
    const neu = validateCharacterImport(JSON.parse(JSON.stringify(held))) as unknown as { state?: CharacterState; playState?: CharacterState['playState'] };
    expect((neu.state ?? neu).playState).toMatchObject({ haltung: 'Kniend', atemGeholt: true });
  });
});
