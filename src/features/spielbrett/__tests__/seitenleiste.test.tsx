/** Seitenleiste ein- und ausklappen: Das Brett bekommt die Breite, die Runde läuft weiter */
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FalscherSocket, Hilfsdienst, dienste } from '../../runde/__tests__/hilfsdienst';
import { runde } from '../runde';
import { SpielbrettView } from '../SpielbrettView';

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); dienste.clear();
  dienste.set('wss://broker.hivemq.com:8884/mqtt', new Hilfsdienst());
  vi.stubGlobal('WebSocket', FalscherSocket);
});
afterEach(() => { act(() => runde.verlasse()); cleanup(); vi.unstubAllGlobals(); });

it('klappt ein und aus, merkt es sich für den Tab, und die Verbindung bleibt', async () => {
  const { unmount } = render(<SpielbrettView />);
  await act(() => runde.hoste('Johann'));
  const code = await waitFor(() => screen.getByTestId('rundencode'));
  const leiste = code.closest('.shrink-0.flex-col.min-w-0')!;
  expect(leiste.className).not.toContain('lg:hidden');
  fireEvent.click(screen.getByRole('button', { name: 'Seitenleiste einklappen' }));
  expect(leiste.className).toContain('lg:hidden');
  expect(runde.lies().phase).toBe('laeuft');
  const auf = screen.getByRole('button', { name: 'Seitenleiste ausklappen' });
  expect(document.activeElement).toBe(auf);
  // Reiter gewechselt oder neu geladen: bleibt zu
  unmount();
  render(<SpielbrettView />);
  fireEvent.click(await screen.findByRole('button', { name: 'Seitenleiste ausklappen' }));
  expect(screen.queryByRole('button', { name: 'Seitenleiste ausklappen' })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Seitenleiste einklappen' }));
});
