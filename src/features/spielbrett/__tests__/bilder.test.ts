/** Spielbrett, Bilder: Rechnen, Prüfen, Rechte und Übertragung an die Runde */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BYTES_HOECHSTENS, DINGE_HOECHSTENS, dingLesen, eckeVon, ersteBreite, gedrehtZu, groesserBis, hoeheVon, nachStrecke, type Bildangabe, type Ding } from '../bilder';
import { BILDWEG } from '../bildweg';
import { Runde, ZEICHNUNG_SENDEN, ZEITEN } from '../runde';
import { ecken, istDing, zeichnungLesen } from '../zeichnung';
import { abstand } from '../geometrie';
import { alsBlock, blockLesen, fingerabdruck, type Bilddaten } from '../../runde/bilddatei';
import { FalscherSocket, Hilfsdienst, dienste } from '../../runde/__tests__/hilfsdienst';

const BILD: Bildangabe = { hash: 'a'.repeat(64), typ: 'image/png', breite: 400, hoehe: 200, bytes: 1000 };
const ding = (mehr: Partial<Ding> = {}): Ding => ({ art: 'bild', id: 'truhe001', nr: 1, bild: BILD, name: 'Truhe', x: 0, y: 0, b: 4, w: 0, ...mehr });
const nahe = (p: { x: number; y: number }, q: { x: number; y: number }) => expect(abstand(p, q)).toBeLessThan(0.02);

describe('Bilder auf dem Feld', () => {
  it('an der Ecke vergrößern: gegenüber bleibt stehen, das Seitenverhältnis auch, ebenso gedreht', () => {
    const d = groesserBis(ding(), 1, 1, { x: 6, y: 3 });
    expect(d.b).toBeCloseTo(8);
    expect(hoeheVon(d)).toBeCloseTo(4);
    nahe(eckeVon(d, -1, -1), eckeVon(ding(), -1, -1));
    const schief = ding({ w: 30, x: 3, y: -2 }), groesser = groesserBis(schief, -1, 1, { x: -9, y: 5 });
    expect(groesser.b).toBeGreaterThan(4);
    nahe(eckeVon(groesser, 1, -1), eckeVon(schief, 1, -1));
    // über die feste Ecke hinausgezogen: nie kleiner als erlaubt, nie gespiegelt
    expect(groesserBis(ding(), 1, 1, { x: -20, y: -20 }).b).toBe(0.1);
  });
  it('drehen, mit Raster in Schritten von 15°', () => {
    expect(gedrehtZu(ding(), { x: 0, y: -5 }, false).w).toBe(0);
    expect(gedrehtZu(ding(), { x: 5, y: 0 }, false).w).toBe(90);
    expect(gedrehtZu(ding(), { x: 5, y: 0.6 }, true).w).toBe(90);
    expect(gedrehtZu(ding(), { x: -0.01, y: 5 }, true).w).toBe(180);
  });
  it('Maßstab: gezogene Strecke hat danach die angegebene Länge, ihr Anfang bleibt an seinem Platz', () => {
    const d = nachStrecke(ding({ x: 1, y: 1 }), { x: 0, y: 0 }, { x: 0.5, y: 0 }, 2);
    expect(d.b).toBeCloseTo(16);
    expect(d.x).toBeCloseTo(4); expect(d.y).toBeCloseTo(4);
    expect(nachStrecke(ding(), { x: 0, y: 0 }, { x: 0, y: 0 }, 2)).toEqual(ding());
  });
  it('erste Größe: Boden füllt den Ausschnitt, Gegenstände 2 m an der langen Seite', () => {
    expect(ersteBreite(BILD, true, { b: 24, h: 8 })).toBeCloseTo(11.52);
    expect(ersteBreite(BILD, false, { b: 24, h: 8 })).toBe(2);
    expect(ersteBreite({ ...BILD, breite: 200, hoehe: 400 }, false, { b: 24, h: 8 })).toBe(1);
  });
  it('liest nur Gültiges; „Alles zeigen“ erfasst auch gedrehte Bilder', () => {
    expect(dingLesen(ding({ boden: true, fest: true }))).toEqual(ding({ boden: true, fest: true }));
    for (const x of [null, ding({ b: 0 }), ding({ x: Infinity }), ding({ id: '<b>' }), ding({ bild: { ...BILD, hash: 'x' } }), ding({ bild: { ...BILD, typ: 'image/svg+xml' as 'image/png' } }), ding({ bild: { ...BILD, bytes: BYTES_HOECHSTENS + 1 } })]) expect(dingLesen(x)).toBeNull();
    expect(zeichnungLesen(Array.from({ length: DINGE_HOECHSTENS + 5 }, (_, i) => ding({ id: `truhe${1000 + i}` })))).toHaveLength(DINGE_HOECHSTENS);
    expect(Math.max(...ecken([ding({ w: 90 })]).map((p) => p.y))).toBeCloseTo(2);
  });
  it('Blöcke tragen Nummer, Anzahl und Herkunft', () => {
    const b = blockLesen(alsBlock('0123456789abcdef'.repeat(4), 7, 300, new Uint8Array([1, 2, 3])))!;
    expect(b).toMatchObject({ nr: 7, anzahl: 300, anfang: '0123456789abcdef' });
    expect([...b.daten]).toEqual([1, 2, 3]);
    expect(blockLesen(new Uint8Array(16))).toBeNull();
  });
});

describe('Bilder in der Runde', () => {
  const zeiten = { ...ZEITEN }, senden = { ...ZEICHNUNG_SENDEN }, weg = { ...BILDWEG };
  let runden: Runde[] = [];
  /** jeder Browser hat sein eigenes Lager */
  const faecher = new Map<Runde, Map<string, Bilddaten>>();
  const runde = (bilder: Bilddaten[] = [], pruefen: (b: Bildangabe, d: Uint8Array) => Promise<void> = async () => {}) => {
    const fach = new Map(bilder.map((b) => [b.hash, b]));
    const r = new Runde(['eins'], { holen: async (h) => fach.get(h) ?? null, speichern: async (b) => { fach.set(b.hash, b); }, pruefen });
    faecher.set(r, fach); runden.push(r);
    return r;
  };
  const bis = (p: () => boolean) => vi.waitFor(() => { if (!p()) throw new Error('noch nicht'); }, { timeout: 8000, interval: 10 });
  const daten = async (n: number, saat: number): Promise<Bilddaten & { angabe: Bildangabe }> => {
    const roh = Uint8Array.from({ length: n }, (_, i) => (i * saat + (i >> 7)) & 255), hash = await fingerabdruck(roh);
    return { hash, typ: 'image/png', daten: roh, angabe: { hash, typ: 'image/png', breite: 400, hoehe: 200, bytes: n } };
  };
  const { nr: _nr, art: _art, ...ohne } = ding();
  beforeEach(() => {
    localStorage.clear(); sessionStorage.clear();
    dienste.clear(); dienste.set('eins', new Hilfsdienst());
    vi.stubGlobal('WebSocket', FalscherSocket);
    Object.assign(ZEITEN, { suche: 2000, antwort: 500, vorsprung: 200, nachschlag: 120, takt: 40, nochmal: 150, standAlle: 200, pause: [30] });
    Object.assign(ZEICHNUNG_SENDEN, { nach: 10, abstand: 5, nochmal: 100 });
    Object.assign(BILDWEG, { block: 1000, abstand: 1, nachfragen: 150 });
  });
  afterEach(() => { runden.forEach((r) => r.trenne()); runden = []; Object.assign(ZEITEN, zeiten); Object.assign(ZEICHNUNG_SENDEN, senden); Object.assign(BILDWEG, weg); vi.unstubAllGlobals(); });
  const beitreten = async (host: Runde, name: string, r = runde()) => { localStorage.removeItem('fokus_spielbrett'); await r.trittBei(host.lies().code, name); await bis(() => host.lies().spieler.some((s) => s.name === name)); return r; };

  it('Host legt Bilder: Lage sofort, Daten in Blöcken, verlorene werden nachgefordert; später Gekommene bekommen sie auch', async () => {
    const gross = await daten(23_456, 7), klein = await daten(1_500, 11);
    const host = runde([gross, klein]);
    await host.hoste('Johann');
    const mira = await beitreten(host, 'Mira');
    const d = dienste.get('eins')!, verteile = d.verteile.bind(d);
    let bloecke = 0;
    d.verteile = (thema, inhalt) => { if (thema.endsWith('/bild') && [2, 5, 9].includes(++bloecke)) return; verteile(thema, inhalt); };
    expect(host.legeBild({ ...ohne, id: 'dungeon1', bild: gross.angabe, boden: true })).toBe(true);
    expect(host.legeBild({ ...ohne, bild: klein.angabe })).toBe(true);
    expect(host.legeBild({ ...ohne, id: 'truhe002', bild: klein.angabe, x: 3 })).toBe(true);
    await bis(() => mira.lies().zeichnung.length === 3);
    expect(mira.lies().zeichnung[0]).toMatchObject({ id: 'dungeon1', boden: true });
    await bis(() => faecher.get(mira)!.size === 2 && Object.keys(mira.lies().laden).length === 0);
    expect(faecher.get(mira)!.get(gross.hash)!.daten).toEqual(gross.daten);
    // danach hört niemand mehr auf dem Bildkanal
    await bis(() => [...d.verbindungen].every((v) => ![...v.themen].some((t) => t.endsWith('/bild'))));
    const tarek = await beitreten(host, 'Tarek');
    await bis(() => faecher.get(tarek)!.size === 2);
    // zum zweiten Mal auf dem Feld: schon da, nichts wird übertragen
    const vorher = bloecke;
    host.legeBild({ ...ohne, id: 'truhe003', bild: klein.angabe, x: 6 });
    await bis(() => mira.lies().zeichnung.length === 4);
    expect(bloecke).toBe(vorher);
  }, 30_000);

  it('Verschieben ist live zu sehen, gilt aber erst beim Loslassen; Zurücknehmen und Reihenfolge', async () => {
    const b = await daten(500, 3), host = runde([b]);
    await host.hoste('Johann');
    const mira = await beitreten(host, 'Mira');
    host.legeBild({ ...ohne, bild: b.angabe }); host.legeBild({ ...ohne, id: 'truhe002', bild: b.angabe });
    await bis(() => mira.lies().zeichnung.length === 2);
    const d = host.lies().zeichnung.find((e) => e.id === 'truhe001') as Ding;
    host.zeigeBild({ ...d, x: 5, b: 6 });
    await bis(() => mira.lies().geschoben.truhe001?.x === 5);
    expect(mira.lies().zeichnung.find((e) => e.id === 'truhe001')).toMatchObject({ x: 0, b: 4 });
    host.setzeBild({ ...d, x: 7 }, 'pfeil'); host.setzeBild({ ...d, x: 8 }, 'pfeil');
    await bis(() => (mira.lies().zeichnung.find((e) => e.id === 'truhe001') as Ding).x === 8 && !mira.lies().geschoben.truhe001);
    host.ordneBild('truhe001', true);
    await bis(() => mira.lies().zeichnung.at(-1)!.id === 'truhe001');
    host.zeichnungZurueck(); host.zeichnungZurueck();
    await bis(() => (mira.lies().zeichnung.find((e) => e.id === 'truhe001') as Ding).x === 0);
    // Zeichnung löschen lässt Bilder liegen
    host.zeichne({ id: 'wand0001', art: 'linie', farbe: 'kreide', staerke: 2, p: [0, 0, 1, 1] });
    host.zeichnungLeeren();
    expect(host.lies().zeichnung.every(istDing)).toBe(true);
    expect(host.lies().zeichnung).toHaveLength(2);
  }, 20_000);

  it('Gäste legen, ändern und verschieben nichts, auch nicht mit einem umgebauten Programm', async () => {
    const b = await daten(500, 3), host = runde([b]);
    await host.hoste('Johann');
    const mira = await beitreten(host, 'Mira'), tarek = await beitreten(host, 'Tarek');
    host.legeBild({ ...ohne, bild: b.angabe });
    await bis(() => mira.lies().zeichnung.length === 1 && tarek.lies().zeichnung.length === 1);
    expect(mira.legeBild({ ...ohne, id: 'fremd001', bild: b.angabe })).toBe(false);
    mira.setzeBild(ding({ bild: b.angabe, x: 9 })); mira.loescheBild('truhe001');
    const leitung = (mira as unknown as { leitung: { sende(k: string, x: unknown): void } }).leitung, von = mira.lies().ich!.id;
    leitung.sende('alle', { t: 'lage', von, id: 'truhe001', x: 9, y: 9, b: 4, w: 0 });
    leitung.sende('alle', { t: 'strich', von, vor: 0, fassung: 9, plus: [ding({ id: 'fremd001' })], weg: ['truhe001'] });
    leitung.sende('host', { t: 'bild?', von, hash: 'f'.repeat(64), fehlt: null });
    await new Promise((r) => { setTimeout(r, 300); });
    for (const r of [host, mira, tarek]) { expect(r.lies().zeichnung.map((e) => e.id)).toEqual(['truhe001']); expect(r.lies().geschoben).toEqual({}); }
  }, 20_000);

  it('Bild beim Host verloren oder beschädigt: Platzhalter statt endlosem Warten, das nächste kommt trotzdem', async () => {
    const weg1 = await daten(700, 3), krumm = await daten(900, 5), gut = await daten(1_200, 9), host = runde([krumm, gut]);
    await host.hoste('Johann');
    const mira = await beitreten(host, 'Mira', runde([], async (b) => { if (b.hash === krumm.hash) throw new Error('kein Bild'); }));
    host.legeBild({ ...ohne, id: 'weg00001', bild: weg1.angabe }); host.legeBild({ ...ohne, id: 'krumm001', bild: krumm.angabe }); host.legeBild({ ...ohne, id: 'gut00001', bild: gut.angabe });
    await bis(() => faecher.get(mira)!.has(gut.hash));
    await bis(() => mira.lies().laden[weg1.hash] === -1 && mira.lies().laden[krumm.hash] === -1);
    expect(mira.lies().laden[gut.hash]).toBeUndefined();
    expect(faecher.get(mira)!.has(krumm.hash)).toBe(false);
  }, 20_000);
});
