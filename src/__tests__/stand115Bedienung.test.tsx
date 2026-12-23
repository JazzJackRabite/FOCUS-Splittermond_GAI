/**
 * Stand 115, Kundentest, Bedienung: Startvermögen beim Abschluss der Erschaffung, Hinweis nennt, was fehlt, Dialoge halten den
 * Tastaturfokus, Escape schließt nur den obersten, ein entfernter Gegenstand lässt sich zurückholen.
 */
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Toaster, toast } from 'react-hot-toast';
import { DEFAULT_STATE } from '../hooks/useCharacterState';
import { erschaffungAbschliessen, startgeld } from '../features/creation/abschluss';
import { gegenstandEntfernen } from '../features/inventory/entfernen';
import { startvermoegen } from '../regelwerk/grwListen';
import { Dialog, Knopf } from '../fundament';
import type { CharacterAction, CharacterState, InventoryItem, ItemEntry } from '../types';

const mit = (stufe: number, x: Partial<CharacterState> = {}): CharacterState => ({ ...DEFAULT_STATE, money: { solare: 0, lunare: 5, telare: 0 }, inventory: [],
  resourcesList: stufe ? [{ name: 'Vermögen', level: stufe, source: 'creation' } as ItemEntry] : [], ...x });

afterEach(() => { act(() => { toast.remove(); }); vi.restoreAllMocks(); });

describe('Startvermögen', () => {
  it('kommt beim ersten Abschluss in den Geldbeutel, auch ohne die Ressource', () => {
    expect(startgeld(mit(3), 0)?.geld).toEqual(startvermoegen(3)!.geld);
    expect(startgeld(mit(0), 0)?.geld).toEqual(startvermoegen(0)!.geld);
  });
  it('überschreibt nichts, wenn schon gekauft, gesteigert oder Geld geändert wurde', () => {
    expect(startgeld(mit(3, { inventory: [{ id: 'a', name: 'Seil', type: 'gear', quantity: 1 } as InventoryItem] }), 0)).toBeNull();
    expect(startgeld(mit(3), 7)).toBeNull();
    expect(startgeld(mit(3, { money: { solare: 0, lunare: 4, telare: 0 } }), 0)).toBeNull();
  });
});

describe('Erschaffung abschließen', () => {
  it('nennt, was fehlt, und fragt dann nicht nach', () => {
    const fehler = vi.spyOn(toast, 'error'); const frage = vi.fn();
    erschaffungAbschliessen({ state: mit(0), calc: { creationMissing: ['Sprachen 1 von 2'], xpSpent: 0 }, ziel: 'xp', dispatch: vi.fn(), frage });
    expect(fehler.mock.calls[0][0]).toBe('Noch nicht vollständig: Sprachen 1 von 2.');
    expect(frage).not.toHaveBeenCalled();
  });
});

const Probe: React.FC = () => {
  const [a, setA] = useState(false); const [b, setB] = useState(false);
  return (<>
    <Knopf onClick={() => setA(true)}>Öffnen</Knopf>
    {a && <Dialog titel="Außen" onSchliessen={() => setA(false)}>
      <Knopf onClick={() => setB(true)}>Nachfragen</Knopf>
      {b && <Dialog titel="Innen" onSchliessen={() => setB(false)}><Knopf>Ja</Knopf></Dialog>}
    </Dialog>}
  </>);
};

describe('Dialoge mit der Tastatur', () => {
  it('Fokus geht hinein und nach dem Schließen zurück; Escape schließt nur den obersten', () => {
    vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
    render(<Probe />);
    const oeffnen = screen.getByRole('button', { name: 'Öffnen' }); oeffnen.focus(); fireEvent.click(oeffnen);
    expect(screen.getByRole('dialog', { name: 'Außen' })).toBe(document.activeElement);
    const nach = screen.getByRole('button', { name: 'Nachfragen' }); nach.focus(); fireEvent.click(nach);
    const innen = screen.getByRole('dialog', { name: 'Innen' }); expect(innen).toBe(document.activeElement);
    // Tab bleibt im obersten Dialog: vom letzten Knopf zum ersten
    screen.getByRole('button', { name: 'Ja' }).focus(); fireEvent.keyDown(document.activeElement!, { key: 'Tab' });
    expect(innen.contains(document.activeElement)).toBe(true); expect(document.activeElement).not.toBe(screen.getByRole('button', { name: 'Ja' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Innen' })).toBeNull(); expect(screen.getByRole('dialog', { name: 'Außen' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Nachfragen' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull(); expect(document.activeElement).toBe(oeffnen);
  });
});

describe('Gegenstand entfernen', () => {
  it('„Zurückholen“ legt ihn unverändert wieder ins Gepäck', async () => {
    const taten: CharacterAction[] = []; const seil = { id: 's1', name: 'Seil', type: 'gear', quantity: 3, weight: 1 } as InventoryItem;
    window.matchMedia ??= (() => ({ matches: true, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    render(<Toaster />);
    act(() => gegenstandEntfernen((a) => taten.push(a), seil));
    fireEvent.click(await screen.findByRole('button', { name: 'Zurückholen' }));
    expect(taten).toEqual([{ type: 'REMOVE_INVENTORY_ITEM', payload: { id: 's1' } }, { type: 'ADD_INVENTORY_ITEM', payload: seil }]);
  });
});
