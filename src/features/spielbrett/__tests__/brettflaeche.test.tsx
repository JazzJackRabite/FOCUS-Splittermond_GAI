/** Brettfläche: Schild beim Darüberfahren nennt Feld und Stelle in der Reihenfolge */
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Brettflaeche } from '../Brettflaeche';
import type { Brett, Figur, Ort } from '../brett';

const figur = (id: string, name: string, ort: Ort, folge: number, x: number): Figur => ({ id, name, symbol: 'wolf', farbe: 'rubin', besitzer: 'host0001', ort, folge, x, y: 0 });
const brett = { figuren: [figur('wolf0001', 'Wolf 1', 12, 1, 3), figur('wolf0002', 'Wolf 2', 12, 2, 4), figur('wolf0003', 'Wolf 3', 12, 3, 5), figur('selesha1', 'Selesha', 7, 4, -3), figur('barde001', 'Barde', 'abwarten', 5, -4), figur('arrou001', 'Arrou', 'abwarten', 6, -5)], verlauf: [], zaehler: 7 } as unknown as Brett;

const zeichne = () => {
  const nichts = vi.fn();
  return render(<Brettflaeche brett={brett} gezogen={{}} nameVon={() => 'Johann'} gewaehlt={null} onWaehlen={nichts} darfZiehen={() => true} istMeine={() => false} eigeneZeigen={false} onZug={nichts} onOrdnen={nichts} onTicks={nichts} onGehen={nichts} onZiehen={nichts} />);
};
const marker = (id: string, bereich: string) => document.querySelector(`[data-figur="${id}"][data-bereich="${bereich}"]`)!;
const schilder = (name: string) => screen.queryAllByText((t) => t === name || t.startsWith(`${name} · `)).map((e) => e.textContent);

describe('Schild beim Darüberfahren', () => {
  afterEach(cleanup);

  it('auf dem Rad: Feld und wievielte Figur, 1 ist ganz innen', () => {
    zeichne();
    expect(schilder('Wolf 2')).toEqual([]);
    fireEvent.pointerEnter(marker('wolf0002', 'rad'));
    expect(schilder('Wolf 2')).toEqual(['Wolf 2 · Feld 12 · 2. von 3', 'Wolf 2']);
    fireEvent.pointerLeave(marker('wolf0002', 'rad'));
    expect(schilder('Wolf 2')).toEqual([]);
  });

  it('auf dem Spielfeld steht es am Marker dort; allein auf dem Feld genügt das Feld; Ablagen zählen auch', () => {
    zeichne();
    fireEvent.pointerEnter(marker('wolf0003', 'karte'));
    expect(schilder('Wolf 3')).toEqual(['Wolf 3', 'Wolf 3 · Feld 12 · 3. von 3']);
    fireEvent.pointerEnter(marker('selesha1', 'rad'));
    expect(schilder('Selesha')).toContain('Selesha · Feld 7');
    fireEvent.pointerEnter(marker('arrou001', 'rad'));
    expect(schilder('Arrou')).toContain('Arrou · Abwartefeld · 2. von 2');
  });
});
