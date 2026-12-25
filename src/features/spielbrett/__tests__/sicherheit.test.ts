/**
 * Was kann jemand anrichten, der den Code kennt und ein umgebautes Programm benutzt, und was jemand ohne Code? Jeder Test hier war
 * vor Stand 144 ein gelungener Angriff.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANNAHME, eimer, entsiegeln, neuesSchluesselpaar, paket, paketleser, raumAus, senden, verbinden, versiegeln, type Schluesselpaar, type Leitung } from '../../runde/vermittlung';
import { LEUTE_HOECHSTENS, istId, kurz } from '../../runde/kern';
import { FalscherSocket, Hilfsdienst, schluesselpaarVon, dienste } from '../../runde/__tests__/hilfsdienst';
import { Runde, ZEICHNUNG_SENDEN, ZEITEN } from '../runde';
import { FIGUREN_HOECHSTENS, FIGUREN_HOST, FIGUREN_JE_GAST, aktionLesen, anwenden, brettLesen, platzFuer, LEERES_BRETT, type Brett } from '../brett';
import { FELD_HOECHSTENS, type Ding } from '../bilder';
import { passtNoch, zeichnungLesen } from '../zeichnung';
import { dateiLesen } from '../datei';

const warte = (ms: number) => new Promise((r) => { setTimeout(r, ms); });
const bis = async (f: () => boolean, ms = 6_000) => { for (const ende = Date.now() + ms; !f();) { if (Date.now() > ende) throw new Error('noch nicht'); await warte(10); } };
const steht = (r: Runde, id: string) => r.lies().brett.figuren.find((f) => f.id === id)?.ort;
const bild = (n: number, mehr: Partial<Ding['bild']> = {}): Ding => ({ art: 'bild', id: `bild${String(n).padStart(4, '0')}`, nr: n, bild: { hash: n.toString(16).padStart(64, '0'), typ: 'image/png', breite: 100, hoehe: 100, bytes: 1000, ...mehr }, name: 'x', x: 0, y: 0, b: 1, w: 0 });

describe('Angriffe auf eine Runde', () => {
  const zeiten = { ...ZEITEN }, senden_ = { ...ZEICHNUNG_SENDEN };
  let runden: Runde[] = [], leitungen: Leitung[] = [];
  const runde = () => { const r = new Runde(['eins']); runden.push(r); return r; };
  beforeEach(() => {
    localStorage.clear(); sessionStorage.clear();
    dienste.clear(); dienste.set('eins', new Hilfsdienst());
    vi.stubGlobal('WebSocket', FalscherSocket);
    Object.assign(ZEITEN, { suche: 2000, antwort: 500, vorsprung: 200, nachschlag: 120, takt: 40, nochmal: 150, pause: [30] });
    Object.assign(ZEICHNUNG_SENDEN, { nach: 5, abstand: 1, nochmal: 100 });
  });
  afterEach(() => { leitungen.forEach((l) => l.schliesse()); leitungen = []; runden.forEach((r) => r.trenne()); runden = []; Object.assign(ZEITEN, zeiten); Object.assign(ZEICHNUNG_SENDEN, senden_); vi.unstubAllGlobals(); });

  /** Host und Mira am Tisch, je eine Figur; dazu jemand, der den Code kennt und schickt, was er will */
  const eroeffnet = async () => {
    const host = runde();
    await host.hoste('Johann');
    const { code } = host.lies(), mira = runde();
    await mira.trittBei(code, 'Mira');
    await bis(() => host.lies().spieler.length === 2);
    host.fuehreAus({ art: 'aufstellen', figuren: [{ id: 'wolf0001', symbol: 'wolf', farbe: 'rubin', name: 'Wolf' }] });
    mira.fuehreAus({ art: 'aufstellen', figuren: [{ id: 'selesha1', symbol: 'magier', farbe: 'saphir', name: 'Selesha' }] });
    await bis(() => host.lies().brett.figuren.length === 2 && mira.lies().brett.figuren.length === 2);
    const boese = async (schluesselpaar?: Schluesselpaar) => {
      const a = schluesselpaar ?? await neuesSchluesselpaar(), gehoert: string[] = [];
      const l = await verbinden('eins', { raum: await raumAus(code), schluesselpaar: a, verbindung: Date.now(), gehoert: new Map(), empfange: ['host', 'alle'], abschied: { kanal: 'host', inhalt: {} }, nachricht: (_k, n) => { gehoert.push(String(n.t)); }, getrennt: () => {} });
      leitungen.push(l);
      return { l, id: a.id, gehoert };
    };
    return { host, mira, code, boese, hostId: host.lies().ich!.id, miraId: mira.lies().ich!.id };
  };

  it('niemand kann sich als Host ausgeben: weder Ende noch Stand noch Zeichnung', async () => {
    const { host, mira, boese, hostId } = await eroeffnet(), { l, id } = await boese();
    for (const von of [hostId, id]) {
      l.sende('alle', { t: 'ende', von });
      l.sende('alle', { t: 'hostweg', von });
      l.sende('alle', { t: 'stand', von, brett: LEERES_BRETT, spieler: [{ id: von, name: 'Host', da: true }], bis: {}, z: 0 });
      l.sende('alle', { t: 'strich', von, vor: 0, fassung: 5, plus: [{ id: 'wand0001', nr: 1, art: 'linie', farbe: 'rubin', staerke: 3, p: [0, 0, 5, 5] }], weg: [] });
    }
    await warte(150);
    expect(mira.lies()).toMatchObject({ phase: 'laeuft', zeichnung: [] });
    expect(mira.lies().brett.figuren).toHaveLength(2);
    // beide erfahren, dass es jemand versucht hat
    expect(mira.lies().hinweis).toContain('zwei Hosts');
    expect(host.lies().hinweis).toContain('gibt sich als Host aus');
  });

  it('niemand kann für andere handeln oder sie aussperren', async () => {
    const { host, mira, boese, miraId } = await eroeffnet(), { l, id } = await boese();
    l.sende('host', { t: 'hallo', von: id, name: 'Fremder' });
    l.sende('host', { t: 'aktion', von: miraId, nr: Number.MAX_SAFE_INTEGER, aktion: { art: 'weg', id: 'selesha1' } });
    l.sende('host', { t: 'tschuess', von: miraId });
    l.sende('host', { t: 'aktion', von: id, nr: 1, aktion: { art: 'weg', id: 'selesha1' } });
    l.sende('alle', { t: 'zieh', von: miraId, id: 'selesha1', x: 50, y: 50 });
    l.sende('alle', { t: 'zieh', von: id, id: 'selesha1', x: 50, y: 50 });
    await bis(() => host.lies().spieler.length === 3);
    await warte(100);
    expect(host.lies().spieler.find((s) => s.id === miraId)?.da).toBe(true);
    expect(host.lies().gezogen).toEqual({});
    mira.fuehreAus({ art: 'zug', id: 'selesha1', nach: 14 });
    await bis(() => steht(host, 'selesha1') === 14);
  });

  it('ohne Code: mitgeschnittene Nachrichten gelten kein zweites Mal, auch nicht nach dem Neuladen des Hosts', async () => {
    const { host, mira, code } = await eroeffnet(), dienst = dienste.get('eins')!;
    mira.fuehreAus({ art: 'zug', id: 'selesha1', nach: 7 });
    await bis(() => steht(host, 'selesha1') === 7);
    mira.fuehreAus({ art: 'zug', id: 'selesha1', nach: 9 });
    await bis(() => steht(host, 'selesha1') === 9 && steht(mira, 'selesha1') === 9);
    const wiederholen = async () => { for (const { thema, inhalt } of [...dienst.mitschnitt]) for (const v of dienst.verbindungen) if (v.themen.has(thema)) v.gib(senden(thema, inhalt)); await warte(150); };
    await wiederholen();
    expect([steht(host, 'selesha1'), steht(mira, 'selesha1'), mira.lies().phase]).toEqual([9, 9, 'laeuft']);
    // Host lädt neu: Merkzettel wie im Browser, dazu ein Abschied, der sich mitschneiden lässt
    const { ich, brett } = host.lies(), { bis: zuletzt } = host as unknown as { bis: Record<string, number> };
    localStorage.setItem('fokus_spielbrett', JSON.stringify({ host: { code, id: ich!.id, name: 'Johann', schluesselpaar: schluesselpaarVon(host), brett, bis: zuletzt } }));
    host.trenne();
    await bis(() => mira.lies().phase === 'getrennt');
    const wieder = runde();
    await wieder.setzeFort('host');
    await bis(() => mira.lies().phase === 'laeuft');
    await wiederholen();
    expect([steht(wieder, 'selesha1'), steht(mira, 'selesha1'), mira.lies().phase]).toEqual([9, 9, 'laeuft']);
  }, 20_000);

  it('Geiststift: eine Flut wird überhört, auch als „abgesetzt“; Figuren und die Striche des Hosts kommen weiter an', async () => {
    const { host, mira, boese, hostId } = await eroeffnet(), { l, id } = await boese();
    l.sende('host', { t: 'hallo', von: id, name: 'Störer' });
    await bis(() => host.lies().spieler.length === 3 && mira.lies().spieler.length === 3);
    const strich = { art: 'geist' as const, farbe: 'rubin' as const, staerke: 1 as const, p: [0, 0, 1, 1] };
    expect(host.zeigeStift('vomhost1', strich)).toBe(true);
    await bis(() => !!mira.lies().stifte.vomhost1);
    let neue = 0, vorher = new Set<string>();
    host.abonniere(() => { const jetzt = new Set(Object.entries(host.lies().stifte).filter(([, s]) => s.von === id).map(([k]) => k)); for (const k of jetzt) if (!vorher.has(k)) neue++; vorher = jetzt; });
    for (let i = 0; i < 250; i++) l.sende('alle', { t: 'stift', von: id, id: `f${String(i).padStart(7, '0')}`, ...strich, p: Array.from({ length: 300 }, () => 1), ab: 0, ende: true });
    await warte(600);
    expect(neue).toBeGreaterThan(0);
    expect(neue).toBeLessThanOrEqual(16);
    const seine = Object.values(host.lies().stifte).filter((s) => s.von === id);
    expect(seine.length).toBeLessThanOrEqual(8);
    expect(seine.reduce((n, s) => n + s.p.length, 0)).toBeLessThanOrEqual(2000);
    expect(mira.lies().stifte.vomhost1?.von).toBe(hostId);
    mira.fuehreAus({ art: 'gehen', id: 'selesha1', x: 3, y: 3 });
    await bis(() => host.lies().brett.figuren.some((f) => f.id === 'selesha1' && f.x === 3));
    // von Hand: ein Schwung geht, dann kurz warten; ein begonnener Strich lässt sich zu Ende ziehen
    const gut = Array.from({ length: 13 }, (_, i) => mira.zeigeStift(`mira${String(i).padStart(4, '0')}`, strich));
    expect(gut.filter(Boolean)).toHaveLength(10);
    expect(mira.zeigeStift('mira0009', { ...strich, ende: true }, 4)).toBe(true);
    await bis(() => host.lies().stifte.mira0009?.ende === true);
  }, 20_000);

  it('erfundene Mitspieler: Die Liste bleibt kurz, wer am Tisch sitzt, bleibt', async () => {
    const { host, miraId, boese } = await eroeffnet();
    for (let i = 0; i < LEUTE_HOECHSTENS + 10; i++) { const { l, id } = await boese(); l.sende('host', { t: 'hallo', von: id, name: `Quatsch ${i}` }); }
    await warte(200);
    expect(host.lies().spieler.length).toBeLessThanOrEqual(LEUTE_HOECHSTENS);
    expect(host.lies().spieler.some((s) => s.id === miraId && s.da)).toBe(true);
  }, 20_000);

  it('Nachfragen: Aus einer kleinen Frage wird nicht beliebig viel Antwort', async () => {
    const { host, boese } = await eroeffnet(), { l, id, gehoert } = await boese();
    host.zeichne({ id: 'wand0001', art: 'linie', farbe: 'kreide', staerke: 2, p: [0, 0, 1, 1] });
    l.sende('host', { t: 'hallo', von: id, name: 'X' });
    for (let i = 0; i < 40; i++) { l.sende('host', { t: 'zeichnung?', von: id }); await warte(10); }
    expect(gehoert.filter((t) => t === 'zeichnung').length).toBeLessThan(8);
  });
});

describe('Grenzen', () => {
  it('der Host stellt höchstens 20 Figuren auf, jeder Mitspieler 5; dem Host bleiben seine Plätze immer', () => {
    const viele = (n: number, v: string) => ({ art: 'aufstellen' as const, figuren: Array.from({ length: n }, (_, i) => ({ id: `${v}${String(i).padStart(4, '0')}`, symbol: 'wolf' as const, farbe: 'rubin' as const, name: 'x' })) });
    const host = { id: 'host0001', name: 'Host', host: true }, mira = { id: 'mira0001', name: 'Mira', host: false }, von = (b: Brett, id: string) => b.figuren.filter((f) => f.besitzer === id).length;
    expect([FIGUREN_HOST, FIGUREN_JE_GAST]).toEqual([20, 5]);
    let b = anwenden(anwenden(LEERES_BRETT, viele(12, 'aaaa'), host), viele(12, 'bbbb'), host);
    expect([von(b, host.id), platzFuer(b, host), platzFuer(b, mira)]).toEqual([20, 0, 5]);
    b = anwenden(anwenden(b, viele(3, 'cccc'), mira), viele(3, 'dddd'), mira);
    expect(von(b, mira.id)).toBe(5);
    expect(anwenden(b, viele(1, 'eeee'), mira)).toBe(b);
    // eine weg, eine neue; was der Host zuweist, zählt mit
    b = anwenden(b, { art: 'weg', id: 'cccc0000' }, mira);
    expect(platzFuer(b, mira)).toBe(1);
    b = anwenden(b, { art: 'aendern', id: 'aaaa0000', symbol: 'wolf', farbe: 'rubin', name: 'x', besitzer: mira.id }, host);
    expect([platzFuer(b, mira), platzFuer(b, host)]).toEqual([0, 1]);
    // auch wenn beliebig viele Leute mitmachen
    let c: Brett = LEERES_BRETT;
    for (let i = 0; i < 30; i++) c = anwenden(c, viele(60, `v${String(i).padStart(3, '0')}`), { id: `gast${String(i).padStart(4, '0')}`, name: 'x', host: false });
    expect(c.figuren).toHaveLength(FIGUREN_HOECHSTENS - FIGUREN_HOST);
    c = anwenden(c, viele(60, 'ffff'), host);
    expect([von(c, host.id), c.figuren.length]).toEqual([20, FIGUREN_HOECHSTENS]);
    expect(brettLesen(JSON.parse(JSON.stringify(c)))?.figuren).toHaveLength(FIGUREN_HOECHSTENS);
  });

  it('Kennungen und Namen: keine Fallen, nichts Unsichtbares, nichts, das die Zeile umdreht', () => {
    expect(istId('constructor')).toBe(false);
    expect(aktionLesen({ art: 'aufstellen', figuren: [{ id: 'constructor', symbol: 'wolf', farbe: 'rubin', name: 'x' }] })).toBeNull();
    expect(kurz('\u202eoma\u0000 Mira\u200b')).toBe('oma Mira');
    expect(kurz(' \u200d\u2066\u200b ')).toBe('');
    expect(kurz(`x${'\u0301'.repeat(50)}y`)).toBe('x\u0301\u0301\u0301y');
    expect(kurz('Zoë 👩‍👩‍👧 Đặng')).toBe('Zoë 👩‍👩‍👧 Đặng');
    expect(kurz('a'.repeat(23) + '😀')).toBe('a'.repeat(23));
    const f = { id: 'wolf0001', besitzer: 'aaaaaaaa', symbol: 'wolf', farbe: 'rubin', name: 'x', ort: 1, folge: 1, x: 0, y: 0 };
    expect(brettLesen({ figuren: [f, { ...f, name: 'doppelt' }], zaehler: 1, verlauf: [] })!.figuren).toHaveLength(1);
  });

  it('Bilder: zu groß ausgepackt oder zu viele zusammen', () => {
    expect(zeichnungLesen([bild(1, { breite: 16_000, hoehe: 16_000 })])).toEqual([]);
    const uebergross = Array.from({ length: 30 }, (_, i) => bild(i + 1, { breite: 8_192, hoehe: 8_192 })), geht = zeichnungLesen(uebergross);
    expect(geht).toHaveLength(Math.floor(FELD_HOECHSTENS.punkte / 8_192 ** 2));
    expect(passtNoch(geht, bild(99, { breite: 8_192, hoehe: 8_192 }))).toBe(false);
    // dasselbe Bild noch einmal kostet nichts
    expect(passtNoch(geht, { ...bild(1, { breite: 8_192, hoehe: 8_192 }), id: 'nocheins' })).toBe(true);
    expect(zeichnungLesen(Array.from({ length: 60 }, (_, i) => bild(i + 1, { bytes: 8 * 1024 * 1024 })))).toHaveLength(37);
  });

  it('Datei mit riesigen Nummern: Danach lässt sich noch ziehen und zeichnen', () => {
    const f = { id: 'wolf0001', besitzer: 'aaaaaaaa', symbol: 'wolf', farbe: 'rubin', name: 'x', ort: 1, folge: Number.MAX_SAFE_INTEGER, x: 0, y: 0 };
    const d = dateiLesen(JSON.stringify({ format: 'focus-spielbrett', version: 1, figuren: [f], zeichnung: [{ ...bild(1), nr: Number.MAX_SAFE_INTEGER }] }));
    const b = anwenden(d.brett, { art: 'zug', id: 'wolf0001', nach: 2 }, { id: 'host0001', name: 'Host', host: true });
    expect(brettLesen(JSON.parse(JSON.stringify(b)))?.figuren[0].ort).toBe(2);
    expect(d.zeichnung[0].nr).toBe(1);
  });

  it('Riesige Pakete werden übergangen, ohne sie zu sammeln; das nächste kommt an', () => {
    const lies = paketleser(1_000), strom = new Uint8Array([...paket(0x30, new Uint8Array(5_000)), ...paket(0xd0)]), out: number[] = [];
    for (let i = 0; i < strom.length; i += 700) out.push(...lies(strom.slice(i, i + 700)).map((p) => p.kopf));
    expect(out).toEqual([0xd0]);
    expect(ANNAHME.bytes).toBeGreaterThan(300 * 1024);
  });

  it('Wer zu viel schickt, wird überhört; andere nicht, und nach einer Pause geht es weiter', () => {
    const darf = eimer(10, 20);
    expect(Array.from({ length: 50 }, () => darf('laut', 0)).filter(Boolean)).toHaveLength(20);
    expect(darf('leise', 0)).toBe(true);
    expect(Array.from({ length: 50 }, () => darf('laut', 1_000)).filter(Boolean)).toHaveLength(10);
  });

  it('Unterschrift: Inhalt, Kanal, Raum und Absender lassen sich nicht austauschen', async () => {
    const raum = await raumAus('ABCD-2345'), a = await neuesSchluesselpaar(), b = await neuesSchluesselpaar(), text = new TextEncoder().encode('{}');
    expect(a.id).toMatch(/^[0-9a-f]{32}$/);
    // Bs geheimer Schlüssel unter As Namen
    const falsch = await versiegeln(raum, 't', 'alle', { ...b, oeffentlich: a.oeffentlich }, [1, 1], text);
    expect(await entsiegeln(raum, 't', 'alle', falsch, new Map())).toBeNull();
    const gut = await versiegeln(raum, 't', 'alle', a, [1, 5], text), gehoert = new Map();
    expect(await entsiegeln(raum, 'anderer Raum', 'alle', gut, new Map())).toBeNull();
    expect((await entsiegeln(raum, 't', 'alle', gut, gehoert))?.von).toBe(a.id);
    expect(await entsiegeln(raum, 't', 'alle', gut, gehoert)).toBeNull();
    expect(await entsiegeln(raum, 't', 'alle', await versiegeln(raum, 't', 'alle', a, [1, 4], text), gehoert)).toBeNull();
    expect(await entsiegeln(raum, 't', 'alle', await versiegeln(raum, 't', 'alle', a, [2, 1], text), gehoert)).not.toBeNull();
  });
});
