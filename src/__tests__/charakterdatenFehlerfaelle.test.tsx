/**
 * Fehlerfälle beim Speichern und Laden: voller Speicher, unlesbare Daten, unvollständiger Import, Inhalt der Exportdatei.
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { toast, Toaster } from 'react-hot-toast';
import App from '../App';
import { ErrorBoundary } from '../app/ErrorBoundary';
import { ProfileModal } from '../components/modals/ProfileModal';
import { DEFAULT_STATE, useCharacterState } from '../hooks/useCharacterState';
import { getActiveProfileId, getProfilesList, loadFromLocalStorage, saveToLocalStorage, setActiveProfileId } from '../hooks/useLocalStorage';
import type { CharacterState } from '../types';

const dateien = vi.hoisted(() => [] as { name: string; text: string }[]);
vi.mock('../utils/herunterladen', () => ({ herunterladen: (name: string, text: string) => { dateien.push({ name, text }); } }));

const SCHLUESSEL = 'splittermond_char_v95';
const held = (name: string): Record<string, unknown> => ({ ...DEFAULT_STATE, name, creationFinalized: true, mode: 'xp' });
const setItem = Storage.prototype.setItem;
const speicherVoll = () => vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
  if (k.startsWith('splittermond_char') && this.getItem(k) === null) throw new DOMException('voll', 'QuotaExceededError');
  setItem.call(this, k, v);
});
const importieren = (container: HTMLElement, daten: unknown) =>
  fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [new File([JSON.stringify(daten)], 'held.json', { type: 'application/json' })] } });
const zeigen = (gewaehlt = vi.fn()) => ({ gewaehlt, ...render(<><Toaster /><ProfileModal onClose={() => {}} onSelectProfile={gewaehlt} /></>) });

// jsdom kennt matchMedia nicht (react-hot-toast fragt nach reduzierter Bewegung)
window.matchMedia ??= ((query: string) => ({ matches: false, media: query })) as unknown as typeof window.matchMedia;

beforeEach(() => { toast.remove(); localStorage.clear(); sessionStorage.clear(); dateien.length = 0; setActiveProfileId('default'); saveToLocalStorage(held('Alrik'), 'default'); });
afterEach(() => vi.restoreAllMocks());

describe('Voller Browserspeicher', () => {
  it('meldet beim Import keinen Erfolg und bleibt beim bisherigen Charakter', async () => {
    const { container, gewaehlt } = zeigen();
    speicherVoll();
    importieren(container, held('Berta'));
    expect(await screen.findByText(/konnte nicht im Browserspeicher gesichert werden/)).toBeTruthy();
    expect(screen.queryByText(/importiert/)).toBeNull();
    expect(gewaehlt).not.toHaveBeenCalled();
    expect(getActiveProfileId()).toBe('default');
    expect(getProfilesList().map((p) => p.name)).toEqual(['Alrik']);
  });

  it('wechselt auch bei „Neuer Charakter“ nicht', () => {
    const { gewaehlt } = zeigen();
    speicherVoll();
    fireEvent.click(screen.getByRole('button', { name: 'Neuer Charakter' }));
    expect(gewaehlt).not.toHaveBeenCalled();
    expect(getActiveProfileId()).toBe('default');
  });
});

describe('Unvollständiger Import', () => {
  it('nennt, was fehlt, und behält die gültigen Einträge', async () => {
    const { container } = zeigen();
    importieren(container, { ...held('Berta'), strengthsList: [{ name: 'Zäh', level: 1, source: 'creation' }, { level: 1 }] });
    expect(await screen.findByText(/nicht vollständig.*Stärken: 1 Eintrag/)).toBeTruthy();
    expect((loadFromLocalStorage(getActiveProfileId()) as unknown as CharacterState).strengthsList.map((s) => s.name)).toEqual(['Zäh']);
  });
});

describe('Unlesbare Daten', () => {
  const kaputt = '{"name":"Alrik", kaputt';

  it('bleiben beim Start liegen; der neue Held bekommt ein eigenes Profil', () => {
    localStorage.setItem(SCHLUESSEL, kaputt);
    const { result } = renderHook(() => useCharacterState());
    act(() => result.current.dispatch({ type: 'SET_NAME', payload: 'Neu' }));
    expect(localStorage.getItem(SCHLUESSEL)).toBe(kaputt);
    expect(loadFromLocalStorage(getActiveProfileId())!.name).toBe('Neu');
  });

  it('lassen sich herunterladen; ein Wechsel dorthin ändert nichts', async () => {
    localStorage.setItem(SCHLUESSEL, kaputt);
    saveToLocalStorage(held('Berta'), 'b');
    setActiveProfileId('b');
    const { gewaehlt } = zeigen();
    fireEvent.click(screen.getByRole('button', { name: 'Alrik laden' }));
    expect(await screen.findByText(/lässt sich nicht lesen/)).toBeTruthy();
    expect([gewaehlt.mock.calls.length, getActiveProfileId()]).toEqual([0, 'b']);
    fireEvent.click(screen.getByRole('button', { name: 'Rohdaten herunterladen' }));
    expect(JSON.parse(dateien[0].text)[SCHLUESSEL]).toBe(kaputt);
  });

  it('die Fehlerseite bietet die Rohdaten an', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const Absturz = () => { throw new Error('Absturz'); };
    render(<ErrorBoundary><Absturz /></ErrorBoundary>);
    fireEvent.click(screen.getByRole('button', { name: 'Rohdaten herunterladen' }));
    expect(JSON.parse(JSON.parse(dateien[0].text)[SCHLUESSEL]).name).toBe('Alrik');
  });
});

describe('Exportdatei des aktiven Charakters', () => {
  it('behält das Mondzeichen trotz „Nur gewöhnliche Sterbliche“', async () => {
    saveToLocalStorage({ ...held('Alrik'), moonSign: 'Der Fels', systemanpassungen: ['nur_sterbliche'] }, 'default');
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Meine Charaktere' }));
    fireEvent.click(screen.getByRole('button', { name: 'Alrik als JSON exportieren' }));
    await waitFor(() => expect(dateien).toHaveLength(1));
    expect(JSON.parse(dateien[0].text)).toMatchObject({ name: 'Alrik', moonSign: 'Der Fels' });
  });

  it('lässt den Verlauf weg', () => {
    const s = { ...DEFAULT_STATE, name: 'Alrik', advancementHistory: [{ xpTotal: 1 }] } as CharacterState;
    render(<ProfileModal onClose={() => {}} onSelectProfile={() => {}} currentState={s} />);
    fireEvent.click(screen.getByRole('button', { name: 'Alrik als JSON exportieren' }));
    expect(JSON.parse(dateien[0].text)).not.toHaveProperty('advancementHistory');
  });
});
