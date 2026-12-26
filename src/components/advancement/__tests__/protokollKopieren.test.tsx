/** Protokoll kopieren: gelingt es, steht das da; lehnt der Browser ab, auch (statt eines unbehandelten Fehlers) */
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import toast from 'react-hot-toast';
import { afterEach, expect, it, vi } from 'vitest';
import { AdvancementLog } from '../AdvancementLog';

const ablage = (writeText?: (t: string) => Promise<void>) => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: writeText ? { writeText } : undefined });
const klick = () => {
  const ohne = () => {};
  render(<AdvancementLog entries={[{ id: 'a', timestamp: '1.1.2026', category: 'note', title: 'Notiz' }]} xpTotal={30} xpSpent={10} xpAvailable={20} onAddXpWithNote={ohne} onAddCustomLog={ohne} onDeleteLogEntry={ohne} />);
  fireEvent.click(screen.getByRole('button', { name: 'Protokoll in Zwischenablage kopieren' }));
};
afterEach(() => { cleanup(); vi.restoreAllMocks(); ablage(); });

it('kopiert Punkte und Einträge', async () => {
  const schreibe = vi.fn().mockResolvedValue(undefined); const gut = vi.spyOn(toast, 'success');
  ablage(schreibe); klick();
  await waitFor(() => expect(gut).toHaveBeenCalled());
  expect(schreibe.mock.calls[0][0]).toMatch(/Gesamt: 30 EP[\s\S]*Notiz/);
});
it.each([['abgelehnt', () => Promise.reject(new Error('NotAllowedError'))], ['ohne sichere Verbindung', undefined]] as const)('%s: sagt, dass es nicht geht', async (_, f) => {
  const gut = vi.spyOn(toast, 'success'), schlecht = vi.spyOn(toast, 'error');
  ablage(f); klick();
  await waitFor(() => expect(schlecht).toHaveBeenCalledWith(expect.stringContaining('Kopieren geht hier nicht')));
  expect(gut).not.toHaveBeenCalled();
});
