/** Spielbrett als .json: Speichern, Laden, Prüfen, Zuordnen der Figuren, und wer das darf */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { alsDatei, bilderAuspacken, dateiLesen, dateiname, Dateifehler, zuordnen } from '../datei';
import { Runde, ZEICHNUNG_SENDEN, ZEITEN } from '../runde';
import { BILDWEG } from '../bildweg';
import type { Brett, Figur } from '../brett';
import type { Ding } from '../bilder';
import type { Feldelement } from '../zeichnung';
import { fingerabdruck, type Bilddaten } from '../../runde/bilddatei';
import { neuesSchluesselpaar } from '../../runde/vermittlung';
import { FalscherSocket, Hilfsdienst, dienste } from '../../runde/__tests__/hilfsdienst';

const HOST = { id: 'hostalt1', name: 'Johann', host: true }, NEU = { id: 'hostneu1', name: 'Johann', host: true };
const figur = (id: string, besitzer: string, mehr: Partial<Figur> = {}): Figur => ({ id, besitzer, symbol: 'wolf', farbe: 'rubin', name: id, ort: 'vorrat', folge: 1, x: 0, y: 0, ...mehr });
const brett = (figuren: Figur[]): Brett => ({ figuren, zaehler: 9, verlauf: [] });
const da = (id: string, name: string) => ({ id, name, host: false, da: true });
const bilddaten = async (n: number, saat: number): Promise<Bilddaten> => { const roh = Uint8Array.from({ length: n }, (_, i) => (i * saat + (i >> 6)) & 255); return { hash: await fingerabdruck(roh), typ: 'image/png', daten: roh }; };
const ding = (b: Bilddaten, id = 'truhe001'): Ding => ({ art: 'bild', id, nr: 1, bild: { hash: b.hash, typ: b.typ, breite: 40, hoehe: 20, bytes: b.daten.length }, name: 'Truhe', x: 1, y: 2, b: 3, w: 15, boden: true, fest: true });
const wand: Feldelement = { id: 'wand0001', nr: 2, art: 'linie', farbe: 'kreide', staerke: 2, p: [0, 0, 4, 0] };
const holenAus = (...b: Bilddaten[]) => async (h: string) => b.find((x) => x.hash === h) ?? null;

describe('Spielbrett als Datei', () => {
  it('Speichern und Laden ergibt dasselbe Brett samt Bildern', async () => {
    const b = await bilddaten(70_000, 7), figuren = [figur('wolf0001', HOST.id, { ort: 12, folge: 4, x: 3.5, y: -2 }), figur('selesha1', 'mira0001', { ort: 'abwarten', folge: 7 })];
    const { datei, fehlt } = await alsDatei('Goblinhöhle', { brett: brett(figuren), zeichnung: [ding(b), wand], spieler: [{ ...HOST, da: true }, da('mira0001', 'Mira'), da('tarek001', 'Tarek')], ich: HOST }, holenAus(b));
    expect(fehlt).toBe(0);
    const d = dateiLesen(await datei.text());
    expect(d).toMatchObject({ name: 'Goblinhöhle', host: HOST.id, personen: [{ id: 'mira0001', name: 'Mira' }] });
    // Reihenfolge bleibt, gezählt wird von vorn
    expect(d.brett).toEqual({ figuren: figuren.map((f, i) => ({ ...f, folge: i + 1 })), zaehler: 2, verlauf: [] });
    expect(d.zeichnung).toEqual([{ ...ding(b), nr: 1 }, { ...wand, nr: 2 }]);
    const lager = new Map<string, Bilddaten>(), pruefen = vi.fn(async () => {});
    const aus = await bilderAuspacken(d, { holen: async (h) => lager.get(h) ?? null, speichern: async (x) => { lager.set(x.hash, x); }, pruefen });
    expect(aus).toEqual({ zeichnung: d.zeichnung, fehlt: 0 });
    expect(lager.get(b.hash)!.daten).toEqual(b.daten);
    expect(pruefen).toHaveBeenCalledTimes(1);
  });

  it('fehlende, vertauschte und beschädigte Bilder fallen heraus, der Rest kommt an', async () => {
    const [a, b, c] = [await bilddaten(500, 3), await bilddaten(500, 5), await bilddaten(500, 9)];
    const { datei, fehlt } = await alsDatei('x', { brett: brett([]), zeichnung: [ding(a, 'bild000a'), ding(b, 'bild000b'), ding(c, 'bild000c'), wand], spieler: [], ich: HOST }, holenAus(a, b));
    expect(fehlt).toBe(1);
    const d = dateiLesen(await datei.text());
    d.bilder.set(b.hash, d.bilder.get(a.hash)!);
    const { zeichnung, fehlt: weg } = await bilderAuspacken(d, { holen: async () => null, speichern: async () => {}, pruefen: async () => {} });
    expect(zeichnung.map((e) => e.id)).toEqual(['bild000a', 'wand0001']);
    expect(weg).toBe(2);
  });

  it('lehnt Fremdes verständlich ab und übersteht jeden Unsinn', () => {
    expect(() => dateiLesen('{kaputt')).toThrow('keine gültige .json-Datei');
    expect(() => dateiLesen('null')).toThrow(Dateifehler);
    expect(() => dateiLesen('{"name":"Held"}')).toThrow('kein gespeichertes Spielbrett');
    expect(() => dateiLesen('{"format":"focus-karte","version":1}')).toThrow('Kartographen');
    expect(() => dateiLesen('{"format":"focus-spielbrett","version":2,"figuren":[],"zeichnung":[]}')).toThrow('neueren Fassung');
    expect(() => dateiLesen('{"format":"focus-spielbrett","version":1}')).toThrow('beschädigt');
    const d = dateiLesen(JSON.stringify({ format: 'focus-spielbrett', version: 1, name: { a: 1 }, gespeichert: 'gestern', host: 5, personen: [null, 3, { id: 'x' }, { id: 'mira0001', name: 'Mi\u0000ra' }], bilder: { boese: 'x', __proto__: 1 }, zeichnung: [null, { art: 'bild' }, wand], figuren: [null, figur('wolf0001', 'a'.repeat(8)), figur('wolf0001', 'b'.repeat(8)), figur('wolf0002', '<script>'), figur('wolf0003', HOST.id, { x: 1e9 })] }));
    expect(d).toMatchObject({ name: 'Spielbrett', gespeichert: null, host: '' });
    expect(d.brett.figuren.map((f) => f.id)).toEqual(['wolf0001', 'wolf0003']);
    expect(d.zeichnung).toEqual([{ ...wand, nr: 1 }]);
    expect(d.bilder.size).toBe(0);
    expect(dateiname('../Höhle: „Süd“ / 2')).toBe('Spielbrett_Höhle_Süd_2.json');
  });

  it('Figuren gehören danach dem jetzigen Host, derselben Person oder der mit demselben Namen', () => {
    const d = { ...dateiLesen('{"format":"focus-spielbrett","version":1,"figuren":[],"zeichnung":[]}'), host: HOST.id, personen: [{ id: 'mira0001', name: 'Mira' }, { id: 'tarek001', name: 'Tarek' }, { id: 'jolana01', name: 'Jolana' }], brett: brett([figur('wolf0001', HOST.id), figur('selesha1', 'mira0001'), figur('arrou001', 'tarek001'), figur('kater001', 'jolana01'), figur('fremd001', 'niemand1')]) };
    const jetzt = { brett: brett([figur('neu00001', 'tarek999', { ort: 5 }), figur('alt00001', NEU.id)]), spieler: [{ ...NEU, da: true }, da('mira0001', 'Mira'), da('tarek999', 'tarek')], ich: NEU };
    const alles = zuordnen(d, jetzt, false);
    expect(Object.fromEntries(alles.brett.figuren.map((f) => [f.id, f.besitzer]))).toEqual({ wolf0001: NEU.id, selesha1: 'mira0001', arrou001: 'tarek999', kater001: 'jolana01', fremd001: NEU.id });
    // Jolana ist noch nicht da: Ihr Name kommt mit, damit alle sehen, wem der Kater gehört
    expect(alles.personen).toEqual([{ id: 'jolana01', name: 'Jolana' }]);
    const behalten = zuordnen(d, jetzt, true);
    expect(behalten.brett.figuren.map((f) => f.id)).toEqual(['neu00001', 'wolf0001', 'fremd001']);
    expect(behalten.brett.figuren[0].ort).toBe(5);
  });
});

describe('Laden in der Runde', () => {
  const zeiten = { ...ZEITEN }, senden = { ...ZEICHNUNG_SENDEN }, weg = { ...BILDWEG };
  let runden: Runde[] = [];
  const runde = (b: Bilddaten[] = []) => { const fach = new Map(b.map((x) => [x.hash, x])); const r = new Runde(['eins'], { holen: async (h) => fach.get(h) ?? null, speichern: async (x) => { fach.set(x.hash, x); }, pruefen: async () => {} }); runden.push(r); return Object.assign(r, { fach }); };
  const bis = (p: () => boolean) => vi.waitFor(() => { if (!p()) throw new Error('noch nicht'); }, { timeout: 8000, interval: 10 });
  beforeEach(() => {
    localStorage.clear(); sessionStorage.clear(); dienste.clear(); dienste.set('eins', new Hilfsdienst()); vi.stubGlobal('WebSocket', FalscherSocket);
    Object.assign(ZEITEN, { suche: 2000, antwort: 500, vorsprung: 200, nachschlag: 120, takt: 40, nochmal: 150, standAlle: 200, pause: [30] });
    Object.assign(ZEICHNUNG_SENDEN, { nach: 10, abstand: 5, nochmal: 100 }); Object.assign(BILDWEG, { block: 1000, abstand: 1, nachfragen: 150 });
  });
  afterEach(() => { runden.forEach((r) => r.trenne()); runden = []; Object.assign(ZEITEN, zeiten); Object.assign(ZEICHNUNG_SENDEN, senden); Object.assign(BILDWEG, weg); vi.unstubAllGlobals(); });

  it('alle sehen das geladene Brett; wer später im selben Browser kommt, bekommt seine Figur; Gäste können nicht laden', async () => {
    const b = await bilddaten(3_000, 7), host = runde([b]);
    await host.hoste('Johann');
    const { code } = host.lies(), mira = runde(), jolanas = await neuesSchluesselpaar();
    await mira.trittBei(code, 'Mira');
    await bis(() => host.lies().spieler.length === 2);
    host.fuehreAus({ art: 'aufstellen', figuren: [{ id: 'altwolf1', symbol: 'wolf', farbe: 'rubin', name: 'Alt' }] });
    host.zeichne({ id: 'altwand1', art: 'linie', farbe: 'kreide', staerke: 2, p: [0, 0, 1, 1] });
    await bis(() => mira.lies().brett.figuren.length === 1 && mira.lies().zeichnung.length === 1);
    expect(mira.ladeBrett(brett([]), [], [])).toBe(false);
    expect(host.ladeBrett(brett([figur('wolf0001', host.lies().ich!.id, { ort: 5 }), figur('kater001', jolanas.id)]), [ding(b), wand], [{ id: jolanas.id, name: 'Jolana' }])).toBe(true);
    await bis(() => mira.lies().brett.figuren.map((f) => f.id).join() === 'wolf0001,kater001' && mira.lies().zeichnung.map((e) => e.id).join() === 'truhe001,wand0001');
    await bis(() => mira.fach.has(b.hash) && mira.lies().szene === host.lies().szene && host.lies().szene > 0);
    expect(mira.lies().spieler.find((s) => s.id === jolanas.id)).toMatchObject({ name: 'Jolana', da: false });
    expect(host.lies().zurueck).toBe(0);
    // Jolana kommt mit dem Schlüsselpaar, das ihr Browser sich gemerkt hat
    localStorage.setItem('fokus_spielbrett', JSON.stringify({ name: 'Jolana', schluesselpaar: jolanas.text }));
    const jolana = runde();
    await jolana.trittBei(code, 'Jolana');
    await bis(() => jolana.lies().brett.figuren.length === 2);
    expect(jolana.fuehreAus({ art: 'zug', id: 'kater001', nach: 9 })).toBe(true);
    await bis(() => host.lies().brett.figuren.find((f) => f.id === 'kater001')!.ort === 9);
    expect(host.lies().spieler.filter((s) => s.name === 'Jolana')).toHaveLength(1);
  }, 30_000);
});
