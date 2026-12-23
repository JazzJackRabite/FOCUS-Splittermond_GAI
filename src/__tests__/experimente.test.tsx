/** Experimentelle Inhalte: Schalter in den Einstellungen, Reiter „Spielbrett“, Trennung vom Helden */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

window.matchMedia ??= ((query: string) => ({ matches: false, media: query })) as unknown as typeof window.matchMedia;

/** frisch geladene Module: der Schalter merkt sich seinen Stand im Modul */
async function app() {
  vi.resetModules();
  await import('../testSetup');
  const { default: App } = await import('../App');
  const { RegelwerkProvider } = await import('../regelwerk/RegelwerkContext');
  return render(<RegelwerkProvider><App /></RegelwerkProvider>);
}
const reiter = () => within(screen.getByRole('tablist', { name: 'Bereiche' })).getAllByRole('tab').map((r) => r.textContent);
const einstellungen = () => fireEvent.click(screen.getByLabelText('Menü & Einstellungen'));

describe('Experimentelle Inhalte', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('ohne Netz')))); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('aus ab Werk; erst Hauptschalter und eigener Haken bringen den Reiter ganz rechts', async () => {
    await app();
    expect(reiter()).not.toContain('Spielbrett');
    einstellungen();
    const haupt = screen.getByLabelText(/Experimentelle Inhalte aktivieren/) as HTMLInputElement;
    expect(haupt.checked).toBe(false);
    expect(screen.queryByRole('list', { name: 'Experimente' })).toBeNull();
    fireEvent.click(haupt);
    const brett = within(screen.getByRole('list', { name: 'Experimente' })).getByRole('checkbox') as HTMLInputElement;
    expect(brett.checked).toBe(false);
    expect(reiter()).not.toContain('Spielbrett');
    fireEvent.click(brett);
    expect(reiter().at(-1)).toBe('Spielbrett');
    // Hauptschalter aus: alles weg, die Auswahl bleibt gemerkt
    fireEvent.click(haupt);
    expect(reiter()).not.toContain('Spielbrett');
    expect(JSON.parse(localStorage.getItem('fokus_experimente')!)).toEqual({ an: false, aktiv: ['spielbrett'] });
  }, 30_000);

  it('das Spielbrett geht auch ohne fertigen Helden, ändert ihn nicht und öffnet keine Verbindung von selbst', async () => {
    const socket = vi.fn();
    vi.stubGlobal('WebSocket', socket);
    localStorage.setItem('fokus_experimente', JSON.stringify({ an: true, aktiv: ['spielbrett', 'gibtesnicht'] }));
    await app();
    const held = () => JSON.stringify(Object.entries({ ...localStorage }).filter(([k]) => !k.startsWith('fokus_experimente')));
    const vorher = held();
    fireEvent.click(screen.getByRole('tab', { name: 'Spielbrett' }));
    expect(screen.getByRole('button', { name: 'Runde hosten' })).toBeTruthy();
    expect(screen.getByLabelText('Code der Runde')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Charakter' }).getAttribute('aria-selected')).toBe('false');
    expect((screen.getByRole('button', { name: 'Rückgängig' }) as HTMLButtonElement).disabled).toBe(true);
    expect(held()).toBe(vorher);
    fireEvent.click(screen.getByRole('tab', { name: 'Charakter' }));
    expect(screen.queryByRole('button', { name: 'Runde hosten' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Charakter' }).getAttribute('aria-selected')).toBe('true');
    expect(socket).not.toHaveBeenCalled();
  }, 30_000);
});
