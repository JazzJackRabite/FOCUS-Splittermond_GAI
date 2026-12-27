/** Häkchen „Tot“: durchgestrichen auf Rad, Spielfeld und in der Liste, nur für die eigenen Figuren, bleibt beim Senden und Speichern */
import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FalscherSocket, Hilfsdienst, dienste } from '../../runde/__tests__/hilfsdienst';
import { LEERES_BRETT, aktionLesen, anwenden, brettLesen, type Brett, type Spieler } from '../brett';
import { alsDatei, dateiLesen } from '../datei';
import { runde } from '../runde';
import { SpielbrettView } from '../SpielbrettView';

const HOST: Spieler = { id: 'aaaaaaaa', name: 'Johann', host: true }, MIRA: Spieler = { id: 'bbbbbbbb', name: 'Mira', host: false };
const neu = (id: string) => ({ art: 'aufstellen' as const, figuren: [{ id, symbol: 'krake' as const, farbe: 'rubin' as const, name: id }] });

describe('Stand und Rechte', () => {
  const brett = anwenden(anwenden(LEERES_BRETT, neu('figur1'), MIRA), neu('figur2'), HOST);
  const tot = (b: Brett, id: string) => b.figuren.find((f) => f.id === id)!.tot;

  it('setzen und aufheben: eigene Figuren alle, fremde nur der Host; sonst ändert sich nichts', () => {
    const b = anwenden(brett, { art: 'tot', id: 'figur1', tot: true }, MIRA);
    expect(b).toEqual({ ...brett, figuren: [{ ...brett.figuren[0], tot: true }, brett.figuren[1]] });
    expect(anwenden(b, { art: 'tot', id: 'figur1', tot: true }, MIRA)).toBe(b);
    expect(anwenden(b, { art: 'tot', id: 'figur1', tot: false }, HOST)).toEqual(brett);
    expect(anwenden(brett, { art: 'tot', id: 'figur2', tot: true }, MIRA)).toBe(brett);
    // Ziehen, Ändern und ein neuer Kampf lassen es, wie es ist
    const w = anwenden(anwenden(b, { art: 'zug', id: 'figur1', nach: 7 }, MIRA), { art: 'aendern', id: 'figur1', symbol: 'wolf', farbe: 'saphir', name: 'X' }, MIRA);
    expect([tot(w, 'figur1'), tot(anwenden(w, { art: 'neuerKampf' }, HOST), 'figur1')]).toEqual([true, true]);
  });

  it('übersteht Nachricht und Datei; Unsinn zählt nicht', async () => {
    expect(aktionLesen({ art: 'tot', id: 'figur1', tot: true, mehr: 1 })).toEqual({ art: 'tot', id: 'figur1', tot: true });
    expect(aktionLesen({ art: 'tot', id: 'figur1', tot: 'ja' })).toBeNull();
    const b = anwenden(brett, { art: 'tot', id: 'figur1', tot: true }, HOST);
    expect(brettLesen(JSON.parse(JSON.stringify(b)))).toEqual(b);
    expect(brettLesen({ ...b, figuren: b.figuren.map((f) => ({ ...f, tot: 1 })) })).toEqual(brett);
    const { datei } = await alsDatei('x', { brett: b, zeichnung: [], spieler: [{ ...HOST, da: true }], ich: HOST }, async () => null);
    expect(dateiLesen(await datei.text()).brett.figuren.map((f) => f.tot)).toEqual([true, undefined]);
  });
});

describe('Ansicht', () => {
  beforeEach(() => {
    localStorage.clear(); sessionStorage.clear(); dienste.clear();
    dienste.set('wss://broker.hivemq.com:8884/mqtt', new Hilfsdienst());
    vi.stubGlobal('WebSocket', FalscherSocket);
  });
  afterEach(() => { act(() => runde.verlasse()); cleanup(); vi.unstubAllGlobals(); });

  it('Häkchen im Menü der Figur streicht sie überall durch und nimmt es wieder zurück', async () => {
    render(<SpielbrettView />);
    await act(() => runde.hoste('Johann'));
    act(() => { runde.fuehreAus(neu('figur1')); runde.fuehreAus(neu('figur2')); runde.fuehreAus({ art: 'zug', id: 'figur1', nach: 12 }); });
    fireEvent.click(within(await screen.findByLabelText('Figuren auf dem Brett')).getByText('figur1'));
    const gestrichen = () => [...document.querySelectorAll('[data-tot]')].map((e) => e.closest('[data-bereich]')?.getAttribute('data-bereich') ?? 'Bild').sort();
    const haken = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Tot' });
    expect([haken.checked, gestrichen()]).toEqual([false, []]);
    fireEvent.click(haken);
    // je einmal auf Rad und Spielfeld, dazu im Menü und in der Liste
    expect([haken.checked, gestrichen()]).toEqual([true, ['Bild', 'Bild', 'karte', 'rad']]);
    expect(document.querySelector('[data-figur=figur1][data-bereich=rad]')!.getAttribute('aria-label')).toContain('Feld 12, tot');
    expect(document.querySelectorAll('[data-figur=figur2] [data-tot]')).toHaveLength(0);
    fireEvent.click(haken);
    expect([haken.checked, gestrichen()]).toEqual([false, []]);
  });
});
