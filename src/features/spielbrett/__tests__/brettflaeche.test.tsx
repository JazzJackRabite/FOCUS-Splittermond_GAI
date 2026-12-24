/** Brettfläche: Schild beim Darüberfahren; Zeichnen mit Maus und Werkzeugen */
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Brettflaeche } from '../Brettflaeche';
import type { Brett, Figur, Ort } from '../brett';
import type { Feldelement, Strich, Werkzeug } from '../zeichnung';

const figur = (id: string, name: string, ort: Ort, folge: number, x: number): Figur => ({ id, name, symbol: 'wolf', farbe: 'rubin', besitzer: 'host0001', ort, folge, x, y: 0 });
const brett = { figuren: [figur('wolf0001', 'Wolf 1', 12, 1, 3), figur('wolf0002', 'Wolf 2', 12, 2, 4), figur('wolf0003', 'Wolf 3', 12, 3, 5), figur('selesha1', 'Selesha', 7, 4, -3), figur('barde001', 'Barde', 'abwarten', 5, -4), figur('arrou001', 'Arrou', 'abwarten', 6, -5)], verlauf: [], zaehler: 7 } as unknown as Brett;

const nichts = () => {};
/** jsdom kennt keine Zeigerereignisse mit Koordinaten */
class Zeiger extends MouseEvent { pointerId = 1; pointerType = 'mouse'; }
const maus = (art: string, x: number, y: number, mehr: MouseEventInit = {}) => { fireEvent(document.querySelector('svg[aria-label=Spielbrett]')!, new Zeiger(art, { bubbles: true, cancelable: true, clientX: x, clientY: y, ...mehr })); };
const strich = (von: [number, number], nach: [number, number], mehr: MouseEventInit = {}) => { maus('pointerdown', ...von, mehr); maus('pointermove', (von[0] + nach[0]) / 2, (von[1] + nach[1]) / 2, mehr); maus('pointermove', ...nach, mehr); maus('pointerup', ...nach, mehr); };
const zeichne = (werkzeug: Werkzeug = 'auswahl', mehr: Partial<React.ComponentProps<typeof Brettflaeche>['zeichnen']> = {}, zeichnung: Feldelement[] = [], mehrBilder: Partial<React.ComponentProps<typeof Brettflaeche>['bilder']> = {}) => {
  const zeichnen = { ich: 'host0001', wahl: { werkzeug, farbe: 'kreide' as const, staerke: 2 as const, voll: false }, istHost: true, bereit: true, zurueck: 0, onWahl: vi.fn(), onZurueck: vi.fn(), onLeeren: vi.fn(), onUmschalten: vi.fn(), onStrich: vi.fn(), onRadieren: vi.fn(), onStift: vi.fn(), ...mehr };
  const bilder = { geschoben: {}, laden: {}, darf: zeichnen.istHost, gewaehlt: null as string | null, onWaehlen: vi.fn(), onAendern: vi.fn(), onLive: vi.fn(), misst: false, onGemessen: vi.fn(), onDateien: vi.fn(), onAusSammlung: vi.fn(), ausschnitt: { current: { x: 0, y: 0, b: 1, h: 1 } }, leiste: null, ...mehrBilder };
  render(<Brettflaeche zeichnung={zeichnung} szene={0} stifte={{}} zeichnen={zeichnen} bilder={bilder} brett={brett} gezogen={{}} nameVon={() => 'Johann'} gewaehlt={null} onWaehlen={nichts} darfZiehen={() => true} istMeine={() => false} eigeneZeigen={false} onZug={nichts} onOrdnen={nichts} onTicks={nichts} onGehen={nichts} onZiehen={nichts} />);
  return { ...zeichnen, bilder };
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

describe('Zeichnen auf dem Spielfeld', () => {
  afterEach(cleanup);

  it('Host: Linie mit Maß; ein bloßer Klick zeichnet nichts', () => {
    const z = zeichne('linie');
    maus('pointerdown', 400, 300); maus('pointermove', 500, 300);
    expect(screen.getByText(/^\d+,\d m$/)).toBeTruthy();
    maus('pointerup', 500, 300);
    expect(z.onStrich).toHaveBeenCalledTimes(1);
    const s = (z.onStrich as ReturnType<typeof vi.fn>).mock.calls[0][0] as Strich;
    expect(s).toMatchObject({ art: 'linie', farbe: 'kreide', staerke: 2 });
    expect(s.p[1]).toBeCloseTo(s.p[3]);
    maus('pointerdown', 400, 320); maus('pointerup', 400, 320);
    expect(z.onStrich).toHaveBeenCalledTimes(1);
  });

  it('rechte Maustaste ist immer der Geiststift: nichts Bleibendes, auch wenn ein anderes Werkzeug gewählt ist', () => {
    const z = zeichne('auswahl', { istHost: false });
    strich([400, 300], [520, 340], { button: 2, buttons: 2 });
    expect(z.onStrich).not.toHaveBeenCalled();
    const letzter = (z.onStift as ReturnType<typeof vi.fn>).mock.calls.at(-1)![1];
    expect(letzter).toMatchObject({ art: 'geist', ende: true });
  });

  it('Gäste sehen nur Farben, keine bleibenden Werkzeuge; ohne Verbindung gibt es gar nichts zu zeichnen', () => {
    zeichne('geist', { istHost: false });
    expect(screen.getByRole('toolbar', { name: 'Zeichnen' })).toBeTruthy();
    for (const name of ['Stift', 'Linie', 'Rechteck', 'Kreis', 'Radierer', 'Zeichnung löschen']) expect(screen.queryByRole('button', { name })).toBeNull();
    expect(screen.getByRole('button', { name: 'Rubin' })).toBeTruthy();
    cleanup();
    const z = zeichne('geist', { istHost: false, bereit: false });
    expect(screen.queryByRole('toolbar')).toBeNull();
    strich([400, 300], [520, 340], { button: 2, buttons: 2 });
    expect(z.onStift).not.toHaveBeenCalled();
  });

  it('Radierer trifft den Strich unter der Maus', () => {
    // Fläche ohne Maße in jsdom: 1000 × 680, Mitte des Spielfelds bei (0, 0) Metern
    const z = zeichne('radierer', {}, [{ id: 'strich01', nr: 1, art: 'linie', farbe: 'rubin', staerke: 2, p: [-3, 0, 3, 0] }, { id: 'strich02', nr: 2, art: 'linie', farbe: 'rubin', staerke: 2, p: [-3, 4, 3, 4] }]);
    const mitte = document.querySelector('svg[aria-label=Spielbrett] [aria-label=Spielfeld] rect')!;
    const [x, y, b, h] = ['x', 'y', 'width', 'height'].map((n) => Number(mitte.getAttribute(n)));
    strich([x + b / 2, y + h / 2 - 40], [x + b / 2, y + h / 2]);
    expect(z.onRadieren).toHaveBeenCalledWith(['strich01'], expect.any(String));
    expect(z.onStrich).not.toHaveBeenCalled();
  });
});

describe('Bilder auf dem Spielfeld', () => {
  afterEach(cleanup);
  const truhe = { art: 'bild' as const, id: 'truhe001', nr: 1, bild: { hash: 'a'.repeat(64), typ: 'image/png' as const, breite: 400, hoehe: 200, bytes: 1000 }, name: 'Truhe', x: 0, y: 0, b: 4, w: 0 };
  const el = (wahl: string) => document.querySelector(wahl)!;
  const an = (ziel: Element, art: string, x: number, y: number, mehr: MouseEventInit = {}) => { fireEvent(ziel, new Zeiger(art, { bubbles: true, cancelable: true, clientX: x, clientY: y, ...mehr })); };

  it('Host: ziehen verschiebt, Klick wählt; Ecke vergrößert, der Griff darüber dreht', () => {
    const { bilder } = zeichne('auswahl', {}, [truhe]);
    an(el('[data-ding]'), 'pointerdown', 500, 300); maus('pointerup', 500, 300);
    expect(bilder.onWaehlen).toHaveBeenCalledWith('truhe001');
    an(el('[data-ding]'), 'pointerdown', 500, 300); maus('pointermove', 560, 300); maus('pointerup', 560, 300);
    const neu = (bilder.onAendern as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(neu.x).toBeGreaterThan(1); expect(neu.y).toBeCloseTo(0); expect(neu.b).toBe(4);
    cleanup();
    const z = zeichne('auswahl', {}, [truhe], { gewaehlt: 'truhe001' }).bilder;
    expect(screen.getByText('4,0 × 2,0 m')).toBeTruthy();
    an(el('[data-griff="1,1"]'), 'pointerdown', 500, 300); maus('pointermove', 900, 600); maus('pointerup', 900, 600);
    expect((z.onAendern as ReturnType<typeof vi.fn>).mock.calls[0][0].b).toBeGreaterThan(4);
    an(el('[data-griff="dreh"]'), 'pointerdown', 500, 200); maus('pointermove', 900, 260); maus('pointerup', 900, 260);
    expect((z.onAendern as ReturnType<typeof vi.fn>).mock.calls[1][0].w).toBeGreaterThan(10);
  });

  it('festgesetzt oder als Gast: Klicks gehen hindurch, keine Griffe', () => {
    zeichne('auswahl', {}, [{ ...truhe, fest: true }], { gewaehlt: 'truhe001' });
    expect(document.querySelector('[data-ding]')).toBeNull();
    expect(document.querySelector('[data-griff]')).toBeNull();
    expect(document.querySelector('[data-testid=bildrahmen]')).toBeTruthy();
    cleanup();
    zeichne('auswahl', { istHost: false }, [truhe], { gewaehlt: 'truhe001' });
    expect(document.querySelector('[data-ding], [data-griff], [data-testid=bildrahmen]')).toBeNull();
  });

  it('Maßstab: gezogene Strecke wird gemeldet, das Bild bleibt liegen; Boden liegt unter dem Raster', () => {
    const { bilder } = zeichne('auswahl', {}, [{ ...truhe, boden: true }], { gewaehlt: 'truhe001', misst: true });
    strich([480, 300], [540, 300]);
    expect(bilder.onAendern).not.toHaveBeenCalled();
    const [a, b] = (bilder.onGemessen as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(b.x - a.x).toBeGreaterThan(1);
    const boden = el('[data-testid=boden]'), raster = el('[fill="url(#spielbrett-hex)"]');
    expect(boden.compareDocumentPosition(raster) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(boden.children).toHaveLength(1);
  });
});
