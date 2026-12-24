/**
 * Teile des Editors, die gerade fehlen: nachgeladene Dateien ohne Netz (Kartograph, PDF) und Module aus nicht geladenen Grimoires.
 * Der übrige Editor bleibt benutzbar.
 */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { Bereichsgrenze, istLadefehler } from '../app/Bereichsgrenze';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Bereichsgrenze', () => {
  const LADEN = new TypeError('Failed to fetch dynamically imported module: https://x/assets/KartographView-1.js');
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });

  it('hält den übrigen Editor am Leben, wenn ein Teil sich nicht nachladen lässt', async () => {
    const Fehlt = React.lazy(() => Promise.reject(LADEN));
    await act(async () => { render(<div><nav>Reiter</nav><Bereichsgrenze titel="Der Kartograph"><React.Suspense fallback="lädt"><Fehlt /></React.Suspense></Bereichsgrenze></div>); });
    expect(screen.getByText('Reiter')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/Der Kartograph lässt sich gerade nicht öffnen.*Verbindung zum Netz/);
  });

  it('sagt bei anderen Fehlern, dass der Charakter nicht betroffen ist', () => {
    const Kaputt = (): React.ReactElement => { throw new Error('quatsch'); };
    render(<Bereichsgrenze titel="Das Spielbrett"><Kaputt /></Bereichsgrenze>);
    expect(screen.getByRole('alert').textContent).toMatch(/Dein Charakter ist davon nicht betroffen/);
  });

  it('erkennt die Meldungen der Browser', () => {
    expect(istLadefehler(LADEN)).toBe(true);
    expect(istLadefehler(new TypeError('error loading dynamically imported module'))).toBe(true);
    expect(istLadefehler(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(istLadefehler(new Error('x is undefined'))).toBe(false);
  });
});

describe('Service Worker', () => {
  const code = fs.readFileSync(path.resolve(__dirname, '../../public/sw.js'), 'utf8');
  const ORT = 'https://focus.test';
  type Antwort = { ok: boolean; art: string; text: string; datum?: string };
  const start = (netz: Record<string, Antwort>) => {
    const lager = new Map<string, Response>(); const hoerer: Record<string, (e: unknown) => void> = {};
    const url = (r: string | { url: string }) => (typeof r === 'string' ? r : r.url);
    const speicher = {
      match: async (r: string | { url: string }) => lager.get(url(r))?.clone(),
      put: async (r: string | { url: string }, a: Response) => { lager.set(url(r), a); },
      delete: async (r: { url: string }) => lager.delete(url(r)),
      keys: async () => [...lager.keys()].map((u) => ({ url: u })),
    };
    const abruf = vi.fn(async (r: string | { url: string }) => {
      const a = netz[url(r)]; if (!a) throw new TypeError('Failed to fetch');
      return new Response(a.text, { status: a.ok ? 200 : 404, headers: { 'content-type': a.art, date: a.datum ?? new Date().toUTCString() } });
    });
    const self = { addEventListener: (n: string, f: (e: unknown) => void) => { hoerer[n] = f; }, location: { origin: ORT }, registration: { scope: `${ORT}/` } };
    vm.runInNewContext(code, { self, caches: { open: async () => speicher, keys: async () => [] }, fetch: abruf, URL, Set, Date, Array, console });
    const hole = async (u: string) => { let p: Promise<Response> | undefined; hoerer.fetch({ request: { url: ORT + u, method: 'GET', mode: 'cors' }, respondWith: (x: Promise<Response>) => { p = x; } }); return p; };
    const melde = async (d: unknown) => { let p: Promise<unknown> | undefined; hoerer.message({ data: d, waitUntil: (x: Promise<unknown>) => { p = x; } }); await p; };
    return { lager, abruf, hole, melde };
  };
  const js = (text: string, datum?: string): Antwort => ({ ok: true, art: 'text/javascript', text, datum });

  it('holt Dateien mit Prüfsumme aus dem Zwischenspeicher, auch wenn der Server sie nicht mehr hat', async () => {
    const netz: Record<string, Antwort> = { [`${ORT}/assets/PdfExport-1.js`]: js('pdf') };
    const w = start(netz);
    await w.melde({ art: 'speichern', adressen: [`${ORT}/assets/PdfExport-1.js`], dateien: [`${ORT}/assets/PdfExport-1.js`] });
    delete netz[`${ORT}/assets/PdfExport-1.js`];
    expect(await (await w.hole('/assets/PdfExport-1.js'))!.text()).toBe('pdf');
  });

  it('speichert keine Fehlerseite unter dem Namen eines Skripts', async () => {
    const w = start({ [`${ORT}/assets/Alt-1.js`]: { ok: true, art: 'text/html; charset=utf-8', text: '<html>' } });
    await w.hole('/assets/Alt-1.js');
    await w.melde({ art: 'speichern', adressen: [`${ORT}/assets/Alt-1.js`], dateien: [`${ORT}/assets/Alt-1.js`] });
    expect(w.lager.size).toBe(0);
  });

  it('räumt nur alte Dateien früherer Fassungen weg', async () => {
    const alt = new Date(Date.now() - 30 * 86400000).toUTCString();
    const w = start({ [`${ORT}/assets/a-1.js`]: js('a', alt), [`${ORT}/assets/b-1.js`]: js('b'), [`${ORT}/assets/c-2.js`]: js('c', alt), [`${ORT}/fonts/f.woff2`]: { ok: true, art: 'font/woff2', text: 'f', datum: alt } });
    await w.melde({ art: 'speichern', adressen: ['/assets/a-1.js', '/assets/b-1.js', '/assets/c-2.js', '/fonts/f.woff2'].map((x) => ORT + x) });
    expect(w.lager.size).toBe(4);
    await w.melde({ art: 'speichern', adressen: [], dateien: [`${ORT}/assets/c-2.js`] });
    expect([...w.lager.keys()].sort()).toEqual([`${ORT}/assets/b-1.js`, `${ORT}/assets/c-2.js`, `${ORT}/fonts/f.woff2`]);
  });

  it('lässt Regelpakete am Zwischenspeicher vorbei', async () => {
    const w = start({});
    expect(await w.hole('/regelpakete/grw.srp.json')).toBeUndefined();
  });
});

