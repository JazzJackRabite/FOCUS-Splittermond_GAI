/**
 * Kartograph: Was ein umgebautes Programm mit Code, ein Fremder ohne Code oder eine präparierte Datei anrichten kann.
 * Der Angreifer spricht das echte Protokoll über denselben Testdienst.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LEUTE_HOECHSTENS, ZEITEN, kurz, type Spieler } from '../../runde/kern';
import { neueKennung, neuesSchluesselpaar, paket, raumAus, senden, verbinden, versiegeln, type Leitung } from '../../runde/vermittlung';
import { FalscherSocket, Hilfsdienst, dienste } from '../../runde/__tests__/hilfsdienst';
import { bildZuGross } from '../bild';
import { GAST_HOECHSTENS, KARTENPUNKTE_HOECHSTENS, LEERE_KARTE, ORTE_HOECHSTENS, anwenden, platzFuer, type Karte, type Kartenbild, type Ort, type Punkt, type Weg } from '../karte';
import { bildHolen, bildSpeichern, fingerabdruck, karteSpeichern } from '../lager';
import { Kartenrunde, UEBERTRAGUNG } from '../runde';
import { Werkstatt } from '../werkstatt';

const BILD: Kartenbild = { hash: 'a'.repeat(64), typ: 'image/png', breite: 4000, hoehe: 3000, bytes: 1000 };
const ort = (id: string, mehr: Partial<Ort> = {}): Ort => ({ id, name: id, beschreibung: '', zeichen: 'stadt', farbe: 'saphir', x: 100, y: 200, ...mehr });
const weg = (id: string, punkte: number, mehr: Partial<Weg> = {}): Weg => ({ id, name: id, beschreibung: '', farbe: 'rubin', signatur: 'linie', pfeil: 'ohne', staerke: 'mittel', teile: [Array.from({ length: punkte }, (_, i): Punkt => [i, i])], ...mehr });
const HOST: Spieler = { id: 'hosthost', name: 'Johann', host: true }, GAST: Spieler = { id: 'gastgast', name: 'Mira', host: false };

describe('Grenzen einer Karte', () => {
  it('Gäste füllen sie nie ganz, der Host hat immer noch Platz', () => {
    let k: Karte = { ...LEERE_KARTE, id: 'karte001', bild: BILD };
    for (let i = 0; i < ORTE_HOECHSTENS; i++) k = anwenden(k, { art: 'ort', ort: ort(`ort${String(i).padStart(5, '0')}`) }, GAST);
    for (let i = 0; i < 200; i++) k = anwenden(k, { art: 'weg', weg: weg(`weg${String(i).padStart(5, '0')}`, 2) }, GAST);
    expect([k.orte.length, k.wege.length]).toEqual([GAST_HOECHSTENS.orte, GAST_HOECHSTENS.wege]);
    expect([platzFuer(k, 'ort', GAST), platzFuer(k, 'weg', GAST, 2), platzFuer(k, 'ort', HOST), platzFuer(k, 'weg', HOST, 2)]).toEqual([false, false, true, true]);
    expect(anwenden(k, { art: 'ort', ort: ort('vomhost1') }, HOST).orte).toHaveLength(GAST_HOECHSTENS.orte + 1);
    // was der Host mit anderen Grenzen angenommen hat, führt der Gast trotzdem aus
    expect(anwenden(k, { art: 'ort', ort: ort('spaeter1') }, GAST, true).orte).toHaveLength(GAST_HOECHSTENS.orte + 1);
  });

  it('alle Linien zusammen haben eine Obergrenze an Punkten; verkleinern geht immer', () => {
    let k: Karte = { ...LEERE_KARTE, id: 'karte001', bild: BILD };
    for (let i = 0; i < 30; i++) k = anwenden(k, { art: 'weg', weg: weg(`weg${String(i).padStart(5, '0')}`, 1000) }, HOST);
    expect(k.wege).toHaveLength(KARTENPUNKTE_HOECHSTENS / 1000);
    const kleiner = anwenden(k, { art: 'weg', weg: weg('weg00000', 500) }, HOST);
    expect(kleiner.wege[0].teile[0]).toHaveLength(500);
    expect(anwenden(kleiner, { art: 'weg', weg: weg('weg00001', 1000, { name: 'Umbenannt' }) }, HOST).wege[1].name).toBe('Umbenannt');
    // eine ältere, größere Karte lässt sich weiter bearbeiten
    const alt = { ...k, wege: [...k.wege, weg('zuviel01', 1000)] };
    expect(anwenden(alt, { art: 'weg', weg: weg('zuviel01', 1000, { name: 'Neu' }) }, HOST).wege.at(-1)!.name).toBe('Neu');
    expect(anwenden(alt, { art: 'weg', weg: weg('zuviel01', 900) }, HOST).wege.at(-1)!.teile[0]).toHaveLength(900);
  });

  it('der Host räumt alles einer Person auf einmal weg, sonst niemand', () => {
    const von = { id: GAST.id, name: GAST.name };
    const k: Karte = { ...LEERE_KARTE, id: 'karte001', bild: BILD, orte: [ort('hostort1'), ort('gastort1', { von }), ort('dritter1', { von: { id: 'dritter0', name: 'Tarek' } })], wege: [weg('gastweg1', 2, { von })] };
    const neu = anwenden(k, { art: 'loescheVon', von: GAST.id }, HOST);
    expect([neu.orte.map((o) => o.id), neu.wege]).toEqual([['hostort1', 'dritter1'], []]);
    expect(anwenden(k, { art: 'loescheVon', von: GAST.id }, GAST)).toBe(k);
    expect(anwenden(neu, { art: 'loescheVon', von: GAST.id }, HOST)).toBe(neu);
  });

  it('erfundene Bildgrößen und Zeichen, die Beschriftungen verdrehen', () => {
    expect([{}, { bytes: 1e13 }, { breite: 20_000 }, { hoehe: 9000 }].map((x) => bildZuGross({ ...BILD, ...x }))).toEqual([false, true, true, true]);
    expect(kurz('Jo\u202ehann\u0007 \n X')).toBe('Johann X');
  });
});

describe('Angriffe auf eine Runde', () => {
  const zeiten = { ...ZEITEN }, uebertragung = { ...UEBERTRAGUNG };
  let runden: Kartenrunde[] = [], fremde: Leitung[] = [];
  let werk: Werkstatt, karte: Karte;
  const runde = (w = new Werkstatt()) => { const r = new Kartenrunde(['eins'], w, { holen: bildHolen, speichern: bildSpeichern, pruefen: async () => {} }); runden.push(r); return r; };
  const bis = (p: () => boolean | undefined) => vi.waitFor(() => { if (!p()) throw new Error('noch nicht'); }, { timeout: 8000, interval: 10 });
  const warte = (ms: number) => new Promise((r) => { setTimeout(r, ms); });
  const mitschnitt = () => dienste.get('eins')!.mitschnitt;
  beforeEach(async () => {
    localStorage.clear(); sessionStorage.clear(); dienste.clear(); dienste.set('eins', new Hilfsdienst());
    vi.stubGlobal('WebSocket', FalscherSocket);
    Object.assign(ZEITEN, { suche: 2000, antwort: 500, vorsprung: 200, nachschlag: 120, takt: 40, nochmal: 150, standAlle: 400, pause: [30] });
    Object.assign(UEBERTRAGUNG, { abstand: 2, nachfragen: 120, inhaltNach: 10, inhaltNochmal: 80, schritteLang: 300 });
    const roh = new Uint8Array(5000).map(() => Math.random() * 255), hash = await fingerabdruck(roh);
    karte = { ...LEERE_KARTE, id: neueKennung(), name: 'Karte', bild: { ...BILD, hash, bytes: roh.length } };
    werk = new Werkstatt();
    await bildSpeichern({ hash, typ: 'image/png', daten: roh });
    await karteSpeichern(karte);
    await werk.oeffne(karte.id);
  });
  afterEach(() => { fremde.forEach((l) => l.schliesse()); fremde = []; runden.forEach((r) => r.trenne()); runden = []; Object.assign(ZEITEN, zeiten); Object.assign(UEBERTRAGUNG, uebertragung); vi.unstubAllGlobals(); });

  const eroeffnet = async () => {
    const host = runde(werk);
    await host.teile(karte, 'Johann');
    const { code } = host.lies(), mira = runde();
    await mira.trittBei(code, 'Mira');
    await bis(() => host.lies().spieler.length === 2 && mira.lies().karte.id === karte.id);
    return { host, mira, code };
  };
  const angreifer = async (code: string) => {
    const schluesselpaar = await neuesSchluesselpaar(), { id } = schluesselpaar;
    const l = await verbinden('eins', { raum: await raumAus(code, 'karte'), schluesselpaar, verbindung: Date.now(), gehoert: new Map(), empfange: ['alle'], abschied: { kanal: 'host', inhalt: { t: 'tschuess', von: id } }, nachricht: () => {}, getrennt: () => {} });
    fremde.push(l);
    return { id, host: (x: object) => l.sende('host', { von: id, ...x }), alle: (x: object) => l.sende('alle', { von: id, ...x }), bild: (b: Uint8Array) => l.sendeBytes('bild', b) };
  };

  it('Mitgeschnittenes noch einmal schicken ändert nichts, auch nicht nach dem Neuladen des Hosts', async () => {
    const { host, mira, code } = await eroeffnet();
    const vorher = mitschnitt().length;
    mira.fuehreAus({ art: 'ort', ort: ort('miraort1') });
    await bis(() => host.lies().karte.orte.length === 1);
    const aufnahme = mitschnitt().slice(vorher).filter((m) => m.thema.endsWith('/host'));
    expect(aufnahme.length).toBeGreaterThan(0);
    mira.fuehreAus({ art: 'loesche', id: 'miraort1' });
    await bis(() => host.lies().karte.orte.length === 0);
    const nochmal = () => { for (const m of aufnahme) dienste.get('eins')!.verteile(m.thema, m.inhalt); return warte(150); };
    await nochmal();
    expect(host.lies().karte.orte).toEqual([]);
    // Seite neu geladen: ein neues Objekt, das von früher nichts weiß
    await werk.sichern();
    host.trenne();
    const danach = runde(werk);
    await danach.setzeFort('host');
    expect(danach.lies()).toMatchObject({ phase: 'laeuft', code });
    await bis(() => danach.lies().spieler.length === 2 && mira.lies().phase === 'laeuft');
    await nochmal();
    expect(danach.lies().karte.orte).toEqual([]);
    // Mira selbst kann weiter ändern
    mira.fuehreAus({ art: 'ort', ort: ort('miraort2') });
    await bis(() => danach.lies().karte.orte.length === 1);
  }, 20_000);

  it('ein verspäteter Abschied wirft niemanden hinaus: weder den Host noch einen Gast', async () => {
    const { host, mira } = await eroeffnet();
    const dienst = dienste.get('eins')!, start = mitschnitt().length;
    dienst.ausfall(); dienst.aus = false;
    // die Abschiede der abgerissenen Verbindungen stehen noch aus: beide neu verbinden lassen, dann einen echten Abriss mitschneiden
    await bis(() => host.lies().phase === 'laeuft' && mira.lies().phase === 'laeuft');
    const vorAbriss = mitschnitt().length;
    for (const v of [...dienst.verbindungen]) v.abriss();
    const abschiede = mitschnitt().slice(vorAbriss, vorAbriss + 2);
    expect(abschiede).toHaveLength(2);
    expect(vorAbriss).toBeGreaterThan(start);
    await bis(() => host.lies().phase === 'laeuft' && mira.lies().phase === 'laeuft' && host.lies().spieler.length === 2);
    await warte(200);
    const phasen = new Set<string>(); let weg = false;
    mira.abonniere(() => phasen.add(mira.lies().phase));
    host.abonniere(() => { if (host.lies().spieler.length < 2) weg = true; });
    for (const m of abschiede) dienst.verteile(m.thema, m.inhalt);
    await warte(300);
    expect([...phasen].filter((p) => p !== 'laeuft')).toEqual([]);
    expect(weg).toBe(false);
    // ein echter Abschied zählt weiterhin
    mira.trenne();
    await bis(() => host.lies().spieler.length === 1);
  }, 20_000);

  it('mit Code: niemand gibt sich als Host oder als andere Mitspielerin aus', async () => {
    const { host, mira, code } = await eroeffnet(), a = await angreifer(code);
    const [hostId, miraId] = [host.lies().ich!.id, mira.lies().ich!.id];
    mira.fuehreAus({ art: 'ort', ort: ort('miraort1') });
    await bis(() => host.lies().karte.orte.length === 1);
    a.alle({ t: 'ende', von: hostId });
    a.alle({ t: 'hostweg', von: hostId });
    a.alle({ t: 'zeig', von: hostId, karte: karte.id, x: 1, y: 1 });
    a.host({ t: 'tschuess', von: miraId });
    a.alle({ t: 'stand', von: hostId, karte: 'falsch01', rev: Date.now(), spieler: [], bis: {}, schritte: [] });
    a.host({ t: 'aktion', von: miraId, nr: Number.MAX_SAFE_INTEGER, karte: karte.id, aktion: { art: 'loesche', id: 'miraort1' } });
    await warte(200);
    expect(mira.lies()).toMatchObject({ phase: 'laeuft', karte: { id: karte.id }, zeigt: [] });
    expect(host.lies().spieler.find((x) => x.id === miraId)?.da).toBe(true);
    mira.fuehreAus({ art: 'ort', ort: ort('miraort2') });
    await bis(() => host.lies().karte.orte.length === 2);
  }, 20_000);

  it('wer neu dazukommt und zuerst einen falschen Host hört, wird gewarnt, ebenso der echte', async () => {
    const { host, code } = await eroeffnet(), a = await angreifer(code), neu = runde();
    const uhr = setInterval(() => a.alle({ t: 'stand', karte: 'falsch01', rev: Date.now(), spieler: [], bis: {}, schritte: [] }), 1);
    await neu.trittBei(code, 'Tarek');
    await bis(() => !!neu.lies().hinweis && !!host.lies().hinweis);
    clearInterval(uhr);
    expect(neu.lies().hinweis).toContain('zwei Hosts');
    expect(host.lies().hinweis).toContain('gibt sich als Host aus');
  }, 20_000);

  it('ein mitgeschnittener Ping leuchtet kein zweites Mal', async () => {
    const { host, mira } = await eroeffnet();
    Object.assign(UEBERTRAGUNG, { zeigen: 100 });
    const vorher = mitschnitt().length;
    mira.zeigeAuf(10, 20);
    await bis(() => host.lies().zeigt.length === 1);
    const ping = mitschnitt()[vorher];
    await bis(() => host.lies().zeigt.length === 0);
    dienste.get('eins')!.verteile(ping.thema, ping.inhalt);
    await warte(60);
    expect(host.lies().zeigt).toEqual([]);
  }, 20_000);

  it('Aufgehobenes und Übergroßes vom Dienst zählt nicht', async () => {
    const raum = await raumAus('ABCD-2345', 'karte'), da: string[] = [], jemand = await neuesSchluesselpaar();
    let nr = 0;
    const l = await verbinden('eins', { raum, schluesselpaar: jemand, verbindung: 1, gehoert: new Map(), empfange: ['alle'], abschied: { kanal: 'host', inhalt: {} }, nachricht: (_k, x) => { da.push((x as { t: string }).t); }, getrennt: () => {} });
    fremde.push(l);
    const [leitung] = dienste.get('eins')!.verbindungen, thema = [...leitung.themen][0];
    // der Rumpf beginnt hinter Kopf und Länge; je nach Größe ist die Länge anders lang
    const rumpf = (b: Uint8Array) => { let i = 1; while (b[i] & 128) i++; return b.slice(i + 1); };
    const schicke = async (t: string, kopf: number, fuellung = '') => leitung.gib(paket(kopf, rumpf(senden(thema, await versiegeln(raum, thema, 'alle', jemand, [2, ++nr], new TextEncoder().encode(JSON.stringify({ t, von: jemand.id, fuellung })))))));
    await schicke('normal', 0x30);
    await schicke('aufgehoben', 0x31);
    await schicke('uebergross', 0x30, 'x'.repeat(3 * 1024 * 1024));
    await schicke('danach', 0x30);
    await bis(() => da.includes('danach'));
    expect(da).toEqual(['normal', 'danach']);
  }, 20_000);

  it('Hunderte falsche Leute und tausend Pings: Die Runde bleibt klein und benutzbar', async () => {
    const { host, mira, code } = await eroeffnet();
    const a = await angreifer(code);
    a.host({ t: 'hallo', name: 'Störer' });
    await bis(() => mira.lies().spieler.length === 3);
    let meldungen = 0;
    mira.abonniere(() => { meldungen++; });
    // ein Schwung wird gebremst und zeichnet die Ansicht nicht jedes Mal neu
    const angenommen = vi.spyOn(mira as unknown as { zeigen: (z: object) => void }, 'zeigen');
    for (let i = 0; i < 20; i++) a.alle({ t: 'zeig', karte: karte.id, x: i, y: i });
    await bis(() => angenommen.mock.calls.length >= 4);
    await warte(100);
    expect(angenommen.mock.calls.length).toBeLessThanOrEqual(8);
    expect(meldungen).toBeLessThan(12);
    for (let i = 0; i < 250; i++) a.alle({ t: 'zeig', karte: karte.id, x: i, y: i });
    a.alle({ t: 'zeig', karte: karte.id, x: 1e308, y: 5 });
    await warte(400);
    expect(mira.lies().zeigt.length).toBeLessThanOrEqual(10);
    expect(angenommen.mock.calls.length).toBeLessThan(12);
    await warte(1200);
    for (let i = 0; i < 20; i++) a.alle({ t: 'geist', karte: karte.id, id: neueKennung(), farbe: 'rubin', ab: 0, p: Array.from({ length: 900 }, () => 5) });
    await warte(200);
    const zahlen = Object.values(mira.lies().geister).reduce((n, g) => n + g.p.length, 0);
    expect(zahlen).toBeGreaterThan(0);
    expect(zahlen).toBeLessThanOrEqual(2000);
    // unter fremder Kennung geht nichts, also mit lauter echten
    a.host({ von: neueKennung(), t: 'hallo', name: 'Falsch' });
    for (let i = 0; i < LEUTE_HOECHSTENS + 10; i++) (await angreifer(code)).host({ t: 'hallo', name: `Bot ${i}` });
    await warte(400);
    expect(host.lies().spieler.length).toBeGreaterThan(20);
    expect(host.lies().spieler.length).toBeLessThanOrEqual(LEUTE_HOECHSTENS);
    expect(host.lies().spieler.some((s) => s.name === 'Falsch')).toBe(false);
    // Mira sitzt noch am Tisch und kann etwas tun
    mira.fuehreAus({ art: 'ort', ort: ort('miraort1') });
    await bis(() => host.lies().karte.orte.some((o) => o.id === 'miraort1'));
  }, 20_000);

  it('Pings: ein Störer verdrängt weder die des Hosts noch die der anderen; wer selbst zu viele schickt, erfährt es', async () => {
    const { host, mira, code } = await eroeffnet(), a = await angreifer(code);
    a.host({ t: 'hallo', name: 'Störer' });
    await bis(() => mira.lies().spieler.length === 3 && host.lies().spieler.length === 3);
    expect(mira.zeigeAuf(500, 500)).toBe(true);
    await bis(() => host.lies().zeigt.some((z) => z.name === 'Mira'));
    for (let i = 0; i < 300; i++) a.alle({ t: 'zeig', karte: karte.id, x: i, y: i });
    await warte(400);
    expect(host.lies().zeigt.filter((z) => z.name === 'Störer').length).toBeLessThanOrEqual(3);
    expect(host.lies().zeigt.some((z) => z.name === 'Mira')).toBe(true);
    expect(host.zeigeAuf(7, 7)).toBe(true);
    await bis(() => mira.lies().zeigt.some((z) => z.name === 'Johann'));
    // von Hand: ein Schwung geht, dann kurz warten
    expect(Array.from({ length: 5 }, (_, i) => mira.zeigeAuf(i, i))).toEqual([true, true, true, false, false]);
    await warte(1100);
    expect(mira.zeigeAuf(1, 1)).toBe(true);
  }, 20_000);

  it('Geiststift: viele kurze Striche werden gebremst, ein begonnener lässt sich immer zu Ende ziehen', async () => {
    const { host, mira, code } = await eroeffnet(), a = await angreifer(code);
    a.host({ t: 'hallo', name: 'Störer' });
    await bis(() => host.lies().spieler.length === 3);
    const strich = { farbe: 'saphir' as const, p: [1, 1, 2, 2] };
    const gut = Array.from({ length: 14 }, (_, i) => mira.zeigeGeist(`strich${String(i).padStart(2, '0')}`, strich));
    expect(gut.filter(Boolean)).toHaveLength(10);
    expect(mira.zeigeGeist('strich09', { ...strich, p: [1, 1, 2, 2, 3, 3], ende: true }, 4)).toBe(true);
    await bis(() => host.lies().geister.strich09?.ende === true);
    const gesetzt = vi.spyOn(host as unknown as { geistSetzen: (id: string, g: object | null) => void }, 'geistSetzen');
    // auch als „abgesetzt“, „weg“ oder immer wieder derselbe
    for (let i = 0; i < 100; i++) { const id = neueKennung(); a.alle({ t: 'geist', karte: karte.id, id, farbe: 'rubin', ab: 0, p: [5, 5, 6, 6], ende: true }); a.alle({ t: 'geist', karte: karte.id, id: neueKennung(), weg: true }); }
    await warte(500);
    expect(gesetzt.mock.calls.filter(([, g]) => g).length).toBeLessThanOrEqual(16);
    expect(Object.values(host.lies().geister).filter((g) => g.name === 'Störer').length).toBeLessThanOrEqual(8);
  }, 20_000);

  it('wer das Bild immer wieder verlangt, legt die Leitung des Hosts nicht lahm', async () => {
    const { host, mira, code } = await eroeffnet();
    const a = await angreifer(code);
    a.host({ t: 'hallo', name: 'Störer' });
    await bis(() => host.lies().spieler.length === 3 && mira.lies().spieler.length === 3);
    const vorher = mitschnitt().length;
    for (let i = 0; i < 60; i++) { a.host({ t: 'bild', hash: karte.bild!.hash, fehlt: null }); a.host({ t: 'brauche' }); await warte(15); }
    await warte(200);
    const bloecke = mitschnitt().slice(vorher).filter((m) => m.thema.endsWith('/bild')).length;
    expect(bloecke).toBeGreaterThan(0);
    expect(bloecke).toBeLessThanOrEqual(25);
  }, 20_000);

  it('Kartenbild nur vom Host: untergeschobene Stücke verderben es nicht', async () => {
    const { code } = await eroeffnet(), a = await angreifer(code), { hash } = karte.bild!;
    const fach = new Map<string, Uint8Array>();
    const neu = new Kartenrunde(['eins'], new Werkstatt(), { holen: async (h) => { const daten = fach.get(h); return daten ? { hash: h, typ: 'image/png', daten } : null; }, speichern: async (b) => { fach.set(b.hash, b.daten); return true; }, pruefen: async () => {} });
    runden.push(neu);
    // Stück 0 von 1, richtiger Anfang des Fingerabdrucks, falscher Inhalt
    const falsch = new Uint8Array([0, 0, 0, 0, 0, 0, 0, 1, ...Array.from({ length: 8 }, (_, i) => parseInt(hash.slice(i * 2, i * 2 + 2), 16)), ...Array.from({ length: 200 }, () => 7)]);
    const uhr = setInterval(() => a.bild(falsch), 1);
    await neu.trittBei(code, 'Tarek');
    await bis(() => fach.has(hash));
    clearInterval(uhr);
    expect(fach.get(hash)).toHaveLength(karte.bild!.bytes);
    expect(neu.lies().hinweis).toBeNull();
  }, 20_000);

  it('böswilliger Host: erfundene Bildgröße friert den Gast nicht ein', async () => {
    const boese = runde(werk);
    await boese.teile(karte, 'Johann');
    const echt = boese.lies().karte;
    boese.fuehreAus({ art: 'bild', bild: { ...echt.bild!, hash: 'b'.repeat(64), bytes: 1e13 } });
    const mira = runde();
    await mira.trittBei(boese.lies().code, 'Mira');
    await bis(() => mira.lies().karte.id === karte.id);
    await bis(() => !!mira.lies().hinweis);
    expect(mira.lies().hinweis).toContain('zu groß');
    expect(mira.lies().bildfortschritt).toBeNull();
  }, 20_000);
});
