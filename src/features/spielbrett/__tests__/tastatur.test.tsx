/** Ohne Auswahlfeld im Menü: Mit der Tastatur kommt eine Figur durch die Ablagen aufs Rad und zurück in den Vorrat */
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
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

it('Pfeile: Vorrat, Abwarten, Bereithalten, Feld 0 und weiter je Tick; Pos1 zurück in den Vorrat', async () => {
  render(<SpielbrettView />);
  await act(() => runde.hoste('Johann'));
  act(() => { runde.fuehreAus({ art: 'aufstellen', figuren: [{ id: 'figur1', symbol: 'krake', farbe: 'rubin', name: 'Krake' }] }); });
  const marker = () => document.querySelector<SVGGElement>('[data-figur=figur1][data-bereich=rad]')!;
  const druecke = (...tasten: string[]) => tasten.map((key) => { fireEvent.keyDown(marker(), { key }); return marker().getAttribute('aria-label')!.split(', ')[1]; });
  marker().focus();
  expect(druecke('ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft', 'Home'))
    .toEqual(['Vorrat', 'Abwartefeld', 'Bereithaltefeld', 'Abwartefeld', 'Bereithaltefeld', 'Feld 0', 'Feld 1', 'Feld 0', 'Feld 49', 'Vorrat']);
  expect(document.activeElement).toBe(marker());
  // im Menü der gewählten Figur steht kein Auswahlfeld mehr
  expect(screen.getByLabelText('Gewählte Figur').querySelector('select')).toBeNull();
});
