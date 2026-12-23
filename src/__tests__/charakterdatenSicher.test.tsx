/**
 * Charakterdaten gehen beim Speichern, Laden, Importieren, Rückgängigmachen und Löschen nicht verloren.
 */
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { DEFAULT_STATE, useCharacterState } from '../hooks/useCharacterState';
import { getProfilesList, loadFromLocalStorage, saveToLocalStorage, setActiveProfileId } from '../hooks/useLocalStorage';
import { ProfileModal } from '../components/modals/ProfileModal';
import { validateCharacterImport } from '../utils/importValidation';
import { mitRegelIds } from '../regelwerk/bruecke';
import type { Begleiter, CharacterAction, CharacterState, Mastery, Relikt, Spell } from '../types';

const AKTIV = 'splittermond_active_profile_id';
const SCHLUESSEL = 'splittermond_char_v95';

const geselle: Mastery = { id: 'm1', name: 'Geselle (S1)', tier: 1, cost: 5, isFree: false, isCreationBonus: false, source: 'GRW', schwerpunkt: 'Schmied', userNote: 'Notiz' };
const eigeneMeisterschaft: Mastery = { id: 'm2', name: 'Erfundener Kniff', tier: 3, cost: 15, isFree: false, isCreationBonus: false, source: 'Eigen', page: 7, desc: 'Text' };
const eigenerZauber: Spell = { name: 'Erfundener Zauber', school: 'Feuermagie', grade: 3, cost: 'K8V2', xpCost: 9, castTime: '6 Ticks', range: '10 m', duration: 'kanalisiert',
  sourceMode: 'xp', description: 'Text', difficulty: '24', difficultyType: 'fest', difficultyValue: 24, isFree: false, source: 'Eigen' };
const relikt: Relikt = { id: 'r1', name: 'Klinge', punkte: 3, art: 'waffe', inventarId: 'i1', bausteine: [],
  chronik: [{ id: 'c1', art: 'belohnung', punkte: 1, text: 'Tat', heldengrad: 2, datum: '2026-12-22' }],
  beseelung: { domaene: 'd1', heiliger: 'H', gebote: 'G', kraefte: [{ id: 'k1', queste: 'Q', erfuellt: true }], ruht: 1 } };
const held = (): CharacterState => ({ ...DEFAULT_STATE, name: 'Testheld', mode: 'xp', creationFinalized: true, xpTotal: 100,
  masteries: { Handwerk: [geselle, eigeneMeisterschaft] }, spellsList: [eigenerZauber], relikte: [relikt],
  inventory: [{ id: 'i1', name: 'Klinge', type: 'weapon', quantity: 1 }], money: { solare: 0, lunare: 10, telare: 0 } });

const pruefeAngaben = (s: Partial<CharacterState>) => {
  const [g, e] = s.masteries!.Handwerk;
  expect(g).toMatchObject({ schwerpunkt: 'Schmied', userNote: 'Notiz', cost: 5 });
  expect(e).toMatchObject({ tier: 3, cost: 15, page: 7, desc: 'Text' });
  const { source: _s, ...zauber } = eigenerZauber;
  expect(s.spellsList![0]).toMatchObject(zauber);
  expect(s.relikte).toEqual([relikt]);
};

const starten = (h: CharacterState, id = 'default') => {
  setActiveProfileId(id);
  saveToLocalStorage(h as unknown as Record<string, unknown>, id);
  const { result } = renderHook(() => useCharacterState());
  return { result, tun: (...a: CharacterAction[]) => a.forEach((x) => act(() => result.current.dispatch(x))) };
};

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); setActiveProfileId('default'); });

describe('Speichern, Laden, Exportieren, Importieren', () => {
  it('behält Schwerpunkt, eigene Meisterschaften, eigene Zauber und Relikte beim Neuladen', () => {
    const { result } = starten(held());
    pruefeAngaben(result.current.state);
    pruefeAngaben(loadFromLocalStorage() as Partial<CharacterState>);
  });

  it('behält sie auch über Export und Import', () => {
    const { result, tun } = starten(held());
    const datei = JSON.stringify(mitRegelIds(result.current.state));
    tun({ type: 'LOAD_STATE', payload: validateCharacterImport(JSON.parse(datei)) });
    pruefeAngaben(result.current.state);
  });
});

describe('Rückgängig für eine Steigerung', () => {
  it('nimmt nur die Steigerung zurück, nicht den Spielstand danach', () => {
    const { result, tun } = starten(held());
    tun({ type: 'MOD_SKILL', payload: { key: 'Akrobatik', delta: 1 } }, { type: 'SET_MODE', payload: 'play' },
      { type: 'PLAY_RESET', payload: { maxLP: 8, maxFocus: 10, maxSplitter: 3 } },
      { type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', amount: 6, maxLP: 8 } },
      { type: 'ADD_INVENTORY_ITEM', payload: { id: 'beute', name: 'Beute', type: 'gear', quantity: 1 } },
      { type: 'SET_MONEY', payload: { lunare: 99 } }, { type: 'SET_MODE', payload: 'inventory' }, { type: 'UNDO_LAST_ADVANCEMENT' });
    const s = result.current.state;
    expect(s.skillsXp.Akrobatik ?? 0).toBe(0);
    expect(s.advancementLog?.some((e) => e.title.includes('Akrobatik'))).toBe(false);
    expect(s.playState.healthSlots.filter((x) => x.type === 'consumed')).toHaveLength(6);
    expect(s.inventory?.some((i) => i.id === 'beute')).toBe(true);
    expect(s.money?.lunare).toBe(99);
    expect(s.mode).toBe('inventory');
  });

  it('nimmt mehrere Schritte in umgekehrter Reihenfolge zurück', () => {
    const { result, tun } = starten(held());
    tun({ type: 'ADD_XP_WITH_NOTE', payload: { amount: 5 } }, { type: 'EDIT_XP_TOTAL_WITH_NOTE', payload: { newTotal: 200 } }, { type: 'MOD_ATTR_XP', payload: { key: 'KON', delta: 1 } });
    tun({ type: 'UNDO_LAST_ADVANCEMENT' });
    expect([result.current.state.attrIncrements.KON, result.current.state.xpTotal]).toEqual([0, 200]);
    tun({ type: 'UNDO_LAST_ADVANCEMENT' });
    expect(result.current.state.xpTotal).toBe(105);
    tun({ type: 'UNDO_LAST_ADVANCEMENT' });
    expect(result.current.state.xpTotal).toBe(100);
  });

  it('senkt die Stufe des Tiergefährten wieder, behält aber seinen Schaden und neue Begleiter', () => {
    const tier: Begleiter = { id: 't1', art: 'tier', name: 'Hund', kreatur: 2 };
    const { result, tun } = starten({ ...held(), resourcesList: [{ name: 'Kreatur', level: 2, source: 'creation', pointCost: 1 }], begleiter: [tier] });
    tun({ type: 'RESOURCE_STEIGERN', payload: { index: 0, stufen: 1 } });
    expect(result.current.state.begleiter![0].kreatur).toBe(3);
    tun({ type: 'BEGLEITER_AENDERN', payload: { index: 0, aenderung: { zustand: { schaden: 4 } } } },
      { type: 'BEGLEITER_HINZU', payload: { id: 't2', art: 'tier', name: 'Pferd' } }, { type: 'UNDO_LAST_ADVANCEMENT' });
    expect(result.current.state.resourcesList[0].level).toBe(2);
    expect(result.current.state.begleiter).toMatchObject([{ kreatur: 2, zustand: { schaden: 4 } }, { name: 'Pferd' }]);
  });
});

describe('Mehrere Tabs', () => {
  it('speichert weiter in den eigenen Charakter, wenn ein anderer Tab wechselt', () => {
    saveToLocalStorage({ ...held(), name: 'Held B' } as unknown as Record<string, unknown>, 'b');
    const { tun } = starten({ ...held(), name: 'Held A' }, 'a');
    localStorage.setItem(AKTIV, 'b'); // so sieht dieser Tab den Wechsel im anderen Tab
    tun({ type: 'SET_MONEY', payload: { lunare: 1 } });
    expect(loadFromLocalStorage('b')!.name).toBe('Held B');
    expect((loadFromLocalStorage('a')!.money as { lunare: number }).lunare).toBe(1);
  });

  it('bleibt nach dem Neuladen des Tabs beim eigenen Charakter, außer er wurde gelöscht', async () => {
    saveToLocalStorage(held() as unknown as Record<string, unknown>, 'a');
    setActiveProfileId('a');
    localStorage.setItem(AKTIV, 'b');
    vi.resetModules();
    expect((await import('../hooks/useLocalStorage')).getActiveProfileId()).toBe('a');
    localStorage.setItem(AKTIV, 'b');
    localStorage.removeItem(`${SCHLUESSEL}_a`);
    vi.resetModules();
    expect((await import('../hooks/useLocalStorage')).getActiveProfileId()).toBe('b');
  });
});

describe('Charakter löschen', () => {
  const zeigen = () => {
    for (const [id, name] of [['a', 'Alrik'], ['b', 'Berta']]) saveToLocalStorage({ ...held(), name } as unknown as Record<string, unknown>, id);
    setActiveProfileId('a');
    const zu = vi.fn();
    render(<ProfileModal onClose={zu} onSelectProfile={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Berta löschen' }));
    return zu;
  };

  it('fragt nach und löscht erst nach der Bestätigung', () => {
    zeigen();
    expect(getProfilesList()).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Löschen' }));
    expect(getProfilesList().map((p) => p.name)).toEqual(['Alrik']);
  });

  it('bricht ab, ohne zu löschen; Escape schließt nur die Rückfrage', () => {
    const zu = zeigen();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByText('Charakter löschen?')).toBeNull();
    expect(zu).not.toHaveBeenCalled();
    expect(getProfilesList()).toHaveLength(2);
  });
});
