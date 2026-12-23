/** Pfeil in der Kopfzeile: im Reiter Charakter die letzte Steigerung, sonst der letzte Schritt am Tisch – nie das eine statt des anderen */
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { DEFAULT_STATE } from '../hooks/useCharacterState';

window.matchMedia ??= ((query: string) => ({ matches: false, media: query })) as unknown as typeof window.matchMedia;
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('ohne Netz')))); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const reiter = (n: string) => fireEvent.click(within(screen.getByRole('tablist', { name: 'Bereiche' })).getByRole('tab', { name: n }));
const pfeil = () => screen.getAllByRole('button', { name: 'Rückgängig' })[0] as HTMLButtonElement;

it('Steigerung und Spielschritt kommen sich nicht in die Quere', async () => {
  localStorage.setItem('splittermond_char_v95', JSON.stringify({ ...DEFAULT_STATE, name: 'X', mode: 'xp', creationFinalized: true, xpTotal: 100 }));
  render(<App />);
  expect(pfeil().disabled).toBe(true);
  fireEvent.click(screen.getByLabelText('Schwimmen erhöhen')); expect(pfeil().disabled).toBe(false);
  for (const n of ['Inventar', 'Begleiter', 'Spielen']) { reiter(n); expect(pfeil().disabled, n).toBe(true); }
  fireEvent.click(screen.getByRole('button', { name: 'Neuer Tag' }));
  for (const n of ['Spielen', 'Kampf & Magie', 'Inventar']) { reiter(n); expect(pfeil().title, n).toContain('Letzte Aktion'); }
  fireEvent.click(pfeil()); expect(pfeil().disabled).toBe(true);
  reiter('Charakter'); expect(pfeil().title).toContain('Letzte Steigerung');
}, 30_000);
