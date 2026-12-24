/** Kartograph: Was über der Karte schwebt (Infofenster, Zeigen, Pingen), ist auch im Entwicklungsmodus zu sehen, etwa in der Vorschau von AI Studio */
import React from 'react';
import { render } from '@testing-library/react';
import OlKarte from 'ol/Map';
import { expect, it, vi } from 'vitest';
import { Auflage } from '../Kartenflaeche';

it('der Inhalt steckt in der Hülle, die auf der Karte liegt, auch im StrictMode', () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  const map = new OlKarte({ controls: [], interactions: [] });
  render(<React.StrictMode><Auflage map={map} bei={[1, 2]} lage="center-center"><b>hier</b></Auflage></React.StrictMode>);
  const auflagen = map.getOverlays().getArray();
  expect(auflagen).toHaveLength(1);
  const huelle = (auflagen[0] as unknown as { element: HTMLElement }).element;
  expect(huelle.textContent).toBe('hier');
});
