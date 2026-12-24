/** Spielbrett, Zeichnung: Rechnen, Prüfen, Rechte und Übertragung */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BREITE, PUNKTE_HOECHSTENS, STRICHE_HOECHSTENS, begradigt, ecken, freiPfad, mass, passtNoch, strichLesen, trifft, vereinfachen, zeichnungLesen, type Strich } from '../zeichnung';
import { Runde, ZEICHNUNG_SENDEN, ZEITEN } from '../runde';
import { FalscherSocket, Hilfsdienst, dienste } from '../../runde/__tests__/hilfsdienst';

const s = (id: string, mehr: Partial<Strich> = {}): Strich => ({ id, nr: 1, art: 'linie', farbe: 'kreide', staerke: 2, p: [0, 0, 4, 0], ...mehr });
const ohneNr = ({ nr: _nr, ...rest }: Strich) => rest;

describe('Striche', () => {
  it('vereinfachen: gerade Stücke brauchen nur ihre Enden, die Höchstzahl gilt immer', () => {
    expect(vereinfachen([0, 0, 1, 0.001, 2, 0, 3, 0, 3, 1, 3, 2], 0.02)).toEqual([0, 0, 3, 0, 3, 2]);
    const wirr = Array.from({ length: 4000 }, (_, i) => (i % 2 ? Math.sin(i * 1.7) * 9 : i / 200));
    expect(vereinfachen(wirr, 0.001).length).toBeLessThanOrEqual(PUNKTE_HOECHSTENS * 2);
    expect(freiPfad([1, 1])).toContain('h0.001');
  });
  it('Maße und Umschalttaste', () => {
    expect(mass('linie', [0, 0, 3, 4])).toBe('5,0 m');
    expect(mass('rechteck', [1, 1, -3, 3.5])).toBe('4,0 × 2,5 m');
    expect(mass('kreis', [0, 0, 0, 3])).toBe('Radius 3,0 m');
    expect(mass('geist', [0, 0, 3, 4])).toBe('');
    const w = begradigt('linie', { x: 0, y: 0 }, { x: 4, y: 0.3 });
    expect(w.y).toBeCloseTo(0);
    expect(begradigt('rechteck', { x: 0, y: 0 }, { x: -3, y: 1 })).toEqual({ x: -3, y: 3 });
    const k = begradigt('kreis', { x: 0, y: 0 }, { x: 2.9, y: 0 });
    expect(k.x).toBeCloseTo(3);
  });
  it('Radierer: Umriss oder, wenn gefüllt, auch das Innere', () => {
    const kreis = s('kreis001', { art: 'kreis', p: [0, 0, 3, 0] }), kasten = s('kasten01', { art: 'rechteck', p: [0, 0, 4, 4] });
    expect(trifft(kreis, { x: 0, y: 0 }, 0.2)).toBe(false);
    expect(trifft({ ...kreis, voll: true }, { x: 0, y: 0 }, 0.2)).toBe(true);
    expect(trifft(kreis, { x: 0, y: 3 }, 0.1)).toBe(true);
    expect(trifft(kasten, { x: 2, y: 2 }, 0.2)).toBe(false);
    expect(trifft(kasten, { x: 4, y: 2 }, 0.05)).toBe(true);
    expect(trifft(s('punkt001', { art: 'frei', p: [1, 1] }), { x: 1, y: 1 + BREITE[2] / 2 }, 0.01)).toBe(true);
    expect(ecken([kreis])).toEqual([{ x: -3, y: -3 }, { x: 3, y: 3 }]);
  });
  it('liest nur Gültiges, jede Kennung einmal, bis zur Höchstzahl', () => {
    expect(strichLesen(s('gut00001'))).toEqual(s('gut00001'));
    for (const x of [null, {}, { ...s('gut00001'), farbe: 'red' }, { ...s('gut00001'), p: [0, 0, Infinity, 1] }, { ...s('gut00001'), p: [0, 0] }, { ...s('gut00001'), staerke: 9 }, { ...s('gut00001'), id: '<b>' }]) expect(strichLesen(x)).toBeNull();
    expect(zeichnungLesen([s('b0000001', { nr: 2 }), s('a0000001'), s('a0000001', { nr: 3 }), 'quatsch']).map((x) => x.id)).toEqual(['a0000001', 'b0000001']);
    expect(passtNoch(Array.from({ length: STRICHE_HOECHSTENS }, (_, i) => s(`voll${1000 + i}`)), s('mehr0001'))).toBe(false);
  });
});

describe('Zeichnung in der Runde', () => {
  const zeiten = { ...ZEITEN }, senden = { ...ZEICHNUNG_SENDEN };
  let runden: Runde[] = [];
  const runde = () => { const r = new Runde(['eins']); runden.push(r); return r; };
  const bis = (p: () => boolean) => vi.waitFor(() => { if (!p()) throw new Error('noch nicht'); }, { timeout: 8000, interval: 10 });
  const ids = (r: Runde) => r.lies().zeichnung.map((x) => x.id).join();
  beforeEach(() => {
    localStorage.clear(); sessionStorage.clear();
    dienste.clear(); dienste.set('eins', new Hilfsdienst());
    vi.stubGlobal('WebSocket', FalscherSocket);
    Object.assign(ZEITEN, { suche: 2000, antwort: 500, vorsprung: 200, nachschlag: 120, takt: 40, nochmal: 150, standAlle: 200, pause: [30] });
    Object.assign(ZEICHNUNG_SENDEN, { nach: 10, abstand: 5, nochmal: 100 });
  });
  afterEach(() => { runden.forEach((r) => r.trenne()); runden = []; Object.assign(ZEITEN, zeiten); Object.assign(ZEICHNUNG_SENDEN, senden); vi.unstubAllGlobals(); });
  const eroeffnet = async () => {
    const host = runde();
    await host.hoste('Johann');
    const mira = runde();
    await mira.trittBei(host.lies().code, 'Mira');
    await bis(() => host.lies().spieler.length === 2 && mira.lies().spieler.length === 2);
    return { host, mira };
  };

  it('der Host zeichnet, radiert und nimmt zurück; alle sehen dasselbe', async () => {
    const { host, mira } = await eroeffnet();
    expect(host.zeichne(ohneNr(s('wand0001')))).toBe(true);
    expect(host.zeichne(ohneNr(s('wand0002', { art: 'kreis' })))).toBe(true);
    await bis(() => ids(mira) === 'wand0001,wand0002');
    host.radiere(['wand0001'], 'zug1'); host.radiere(['wand0002'], 'zug1');
    await bis(() => ids(mira) === '' && host.lies().zeichnung.length === 0);
    // beides in einem Zug radiert: ein Schritt zurück holt beides, in der alten Reihenfolge
    host.zeichnungZurueck();
    await bis(() => ids(mira) === 'wand0001,wand0002');
    host.zeichnungZurueck(); host.zeichnungZurueck();
    expect(host.lies().zurueck).toBe(0);
    await bis(() => ids(mira) === '');
  }, 20_000);

  it('Gäste hinterlassen nichts: weder über die Knöpfe noch mit einem umgebauten Programm', async () => {
    const { host, mira } = await eroeffnet();
    expect(mira.zeichne(ohneNr(s('kritzel1')))).toBe(false);
    host.zeichne(ohneNr(s('wand0001')));
    await bis(() => ids(mira) === 'wand0001');
    const leitung = (mira as unknown as { leitung: { sende(k: string, x: unknown): void } }).leitung, von = mira.lies().ich!.id;
    leitung.sende('alle', { t: 'strich', von, vor: 0, fassung: 5, plus: [s('kritzel1')], weg: ['wand0001'] });
    leitung.sende('host', { t: 'strich', von, vor: 0, fassung: 5, plus: [s('kritzel1')], weg: ['wand0001'] });
    leitung.sende('alle', { t: 'stift', von, id: 'kritzel2', art: 'frei', farbe: 'rubin', staerke: 2, ab: 0, p: [0, 0, 1, 1] });
    mira.zeigeStift('geist001', { art: 'geist', farbe: 'rubin', staerke: 1, p: [0, 0, 1, 1] });
    await bis(() => !!host.lies().stifte.geist001);
    expect(ids(host)).toBe('wand0001');
    expect(host.lies().stifte.kritzel2).toBeUndefined();
    mira.radiere(['wand0001'], 'x'); mira.zeichnungLeeren();
    expect(ids(mira)).toBe('wand0001');
  }, 20_000);

  it('Geiststift: live zu sehen, stückweise zusammengesetzt, nach dem Absetzen weg', async () => {
    const { host, mira } = await eroeffnet();
    const stift = { art: 'geist' as const, farbe: 'saphir' as const, staerke: 1 as const };
    mira.zeigeStift('geist001', { ...stift, p: [0, 0, 1, 0] });
    mira.zeigeStift('geist001', { ...stift, p: [0, 0, 1, 0, 2, 0] }, 4);
    await bis(() => host.lies().stifte.geist001?.p.length === 6);
    expect(host.lies().stifte.geist001).toMatchObject({ von: mira.lies().ich!.id, art: 'geist', p: [0, 0, 1, 0, 2, 0] });
    mira.zeigeStift('geist001', { ...stift, p: [0, 0, 1, 0, 2, 0], ende: true }, 6);
    await bis(() => host.lies().stifte.geist001?.ende === true);
    expect(mira.lies().stifte.geist001.ende).toBe(true);
    await bis(() => !host.lies().stifte.geist001 && !mira.lies().stifte.geist001);
    expect(host.lies().zeichnung).toHaveLength(0);
  }, 20_000);

  it('wer später kommt oder etwas verpasst, bekommt die ganze Zeichnung; der Host behält sie beim Neuladen', async () => {
    const { host, mira } = await eroeffnet();
    for (let i = 0; i < 40; i++) host.zeichne(ohneNr(s(`wand${1000 + i}`, { art: 'frei', p: Array.from({ length: 400 }, (_, k) => (k * 7.13 + i) % 90) })));
    await bis(() => mira.lies().zeichnung.length === 40);
    // größer als eine Nachricht
    const ganz = JSON.stringify(host.lies().zeichnung);
    expect(ganz.length).toBeGreaterThan(ZEICHNUNG_SENDEN.stueck);
    const tarek = runde();
    await tarek.trittBei(host.lies().code, 'Tarek');
    await bis(() => JSON.stringify(tarek.lies().zeichnung) === ganz);
    // eine Änderung geht unterwegs verloren
    const d = dienste.get('eins')!, verteile = d.verteile.bind(d);
    let verschluckt = 0;
    d.verteile = (thema, inhalt) => { if (thema.endsWith('/alle') && verschluckt < 1) { verschluckt++; return; } verteile(thema, inhalt); };
    host.zeichne(ohneNr(s('neu00001')));
    await bis(() => mira.lies().zeichnung.at(-1)?.id === 'neu00001');
    expect(verschluckt).toBe(1);
    host.trenne();
    await host.setzeFort('host');
    expect(host.lies().zeichnung).toHaveLength(41);
    host.zeichne(ohneNr(s('neu00002')));
    await bis(() => mira.lies().phase === 'laeuft' && mira.lies().zeichnung.length === 42);
    // Runde beendet: nichts bleibt liegen
    host.verlasse();
    expect(localStorage.getItem('fokus_spielbrett_zeichnung')).toBeNull();
  }, 30_000);
});
