/** Spielbrett: Rechte und Züge, Orte der Zeichnung, Verschlüsselung und eine ganze Runde über einen Dienst im Speicher */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FELDER, KARTE_RAND, LEERES_BRETT, aktionLesen, anwenden, brettLesen, figurenAuf, namenFuer, type Brett, type Spieler } from '../brett';
import { ABLAGEN, abstand, allesZeigen, amBand, aufBahn, aufteilen, ersteSicht, hinein, imRundeck, istIn, kartenStein, meterText, mitte, ortBei, plaetze, platz, steinAuf, stelleBei, vergroessern, vonBahn, zuBild, zuMeter } from '../geometrie';
import { FARBEN, SYMBOLE } from '../symbole';
import { codeAnzeige, codeVollstaendig, entsiegeln, neuesSchluesselpaar, neuerCode, paket, paketleser, raumAus, versiegeln } from '../../runde/vermittlung';
import { Runde, ZEITEN } from '../runde';
import { FalscherSocket, Hilfsdienst, schluesselpaarVon, dienste } from '../../runde/__tests__/hilfsdienst';

const HOST: Spieler = { id: 'aaaaaaaa', name: 'Johann', host: true };
const MIRA: Spieler = { id: 'bbbbbbbb', name: 'Mira', host: false };
const TAREK: Spieler = { id: 'cccccccc', name: 'Tarek', host: false };
const neu = (id: string, name = id) => ({ art: 'aufstellen' as const, figuren: [{ id, symbol: 'krieger' as const, farbe: 'rubin' as const, name }] });
const ort = (b: Brett, id: string) => b.figuren.find((f) => f.id === id)?.ort;

describe('Brett: Züge und Rechte', () => {
  const brett = [[neu('figur1'), MIRA], [neu('figur2'), TAREK], [neu('figur3'), HOST]].reduce((b, [a, w]) => anwenden(b, a as ReturnType<typeof neu>, w as Spieler), LEERES_BRETT);

  it('eigene Figuren bewegen alle, fremde nur der Host', () => {
    expect(ort(anwenden(brett, { art: 'zug', id: 'figur1', nach: 7 }, MIRA), 'figur1')).toBe(7);
    expect(anwenden(brett, { art: 'zug', id: 'figur2', nach: 7 }, MIRA)).toBe(brett);
    expect(anwenden(brett, { art: 'zug', id: 'figur3', nach: 7 }, MIRA)).toBe(brett);
    expect(ort(anwenden(brett, { art: 'zug', id: 'figur1', nach: 9 }, HOST), 'figur1')).toBe(9);
  });

  it('auch Entfernen, Ändern, Übergeben und Zurücksetzen folgen den Rechten', () => {
    expect(anwenden(brett, { art: 'weg', id: 'figur2' }, MIRA)).toBe(brett);
    expect(anwenden(brett, { art: 'neuerKampf' }, MIRA)).toBe(brett);
    const uebergabe = { art: 'aendern' as const, id: 'figur1', symbol: 'wolf' as const, farbe: 'saphir' as const, name: 'X', besitzer: TAREK.id };
    expect(anwenden(brett, uebergabe, MIRA)).toBe(brett);
    const b = anwenden(brett, uebergabe, HOST);
    expect(ort(anwenden(b, { art: 'zug', id: 'figur1', nach: 3 }, TAREK), 'figur1')).toBe(3);
    expect(anwenden(b, { art: 'zug', id: 'figur1', nach: 3 }, MIRA)).toBe(b);
  });

  it('50 Felder; über das Ende des Rads geht es von vorn weiter (GRW S. 157)', () => {
    expect(FELDER).toBe(50);
    let b = anwenden(brett, { art: 'zug', id: 'figur1', nach: 48 }, MIRA);
    b = anwenden(b, { art: 'vor', id: 'figur1', ticks: 11 }, MIRA);
    expect(ort(b, 'figur1')).toBe(9);
    expect(ort(anwenden(b, { art: 'vor', id: 'figur1', ticks: -10 }, MIRA), 'figur1')).toBe(49);
    // wer nicht auf dem Rad steht, rückt nicht weiter
    expect(anwenden(b, { art: 'vor', id: 'figur2', ticks: 3 }, TAREK)).toBe(b);
  });

  it('wer später kommt, steht weiter außen', () => {
    let b = anwenden(brett, { art: 'zug', id: 'figur3', nach: 12 }, HOST);
    b = anwenden(b, { art: 'zug', id: 'figur1', nach: 12 }, MIRA);
    expect(figurenAuf(b, 12).map((f) => f.id)).toEqual(['figur3', 'figur1']);
    // Feld 12 liegt rechts: innen ist links
    const p = plaetze(aufteilen(1100, 700), b);
    expect(p.get('figur3')!.x).toBeLessThan(p.get('figur1')!.x);
  });

  it('Reihenfolge auf einem Feld ändern: nur dort, nur mit eigenen Figuren, im Verlauf vermerkt', () => {
    let b = brett;
    for (const [id, w] of [['figur3', HOST], ['figur1', MIRA], ['figur2', TAREK]] as const) b = anwenden(b, { art: 'zug', id, nach: 12 }, w);
    b = anwenden(b, neu('figur4'), HOST);
    const reihe = (x: Brett) => figurenAuf(x, 12).map((f) => f.id);
    const vorn = anwenden(b, { art: 'ordnen', id: 'figur2', stelle: 0 }, TAREK);
    expect(reihe(vorn)).toEqual(['figur2', 'figur3', 'figur1']);
    expect(vorn.verlauf.at(-1)).toMatchObject({ figur: 'figur2', von: 12, nach: 12, stelle: 1, wer: 'Tarek' });
    expect(vorn.figuren.find((f) => f.id === 'figur4')).toBe(b.figuren.find((f) => f.id === 'figur4'));
    expect(reihe(anwenden(b, { art: 'ordnen', id: 'figur3', stelle: 1 }, HOST))).toEqual(['figur1', 'figur3', 'figur2']);
    expect(reihe(anwenden(b, { art: 'ordnen', id: 'figur3', stelle: 40 }, HOST))).toEqual(['figur1', 'figur2', 'figur3']);
    // gleiche Stelle, fremde Figur: nichts passiert
    expect(anwenden(b, { art: 'ordnen', id: 'figur3', stelle: 0 }, HOST)).toBe(b);
    expect(anwenden(b, { art: 'ordnen', id: 'figur3', stelle: 1 }, MIRA)).toBe(b);
    // wer danach dazukommt, steht wieder hinten
    expect(reihe(anwenden(vorn, { art: 'zug', id: 'figur4', nach: 12 }, HOST)).at(-1)).toBe('figur4');
  });

  it('Spielfeld: jede Figur bekommt einen eigenen Platz und bewegt sich frei, unabhängig vom Rad', () => {
    let b = LEERES_BRETT;
    for (let i = 0; i < 60; i++) b = anwenden(b, { art: 'aufstellen', figuren: [{ id: `figur${100 + i}`, symbol: i % 2 ? 'wolf' : 'magier', farbe: 'rubin', name: `F ${i}` }] }, i < 20 ? HOST : { id: `gast${String(Math.floor(i / 5)).padStart(4, '0')}`, name: 'x', host: false });
    expect(b.figuren).toHaveLength(60);
    b.figuren.forEach((f, i) => b.figuren.slice(i + 1).forEach((g) => expect(abstand(f, g)).toBeGreaterThan(1)));
    expect(b.figuren[0].x).toBeLessThan(0);
    expect(b.figuren[1].x).toBeGreaterThan(0);
    b = anwenden(b, { art: 'gehen', id: 'figur100', x: 3.14159, y: -2.5 }, HOST);
    expect(b.figuren[0]).toMatchObject({ x: 3.14, y: -2.5, ort: 'vorrat' });
    expect(anwenden(b, { art: 'vor', id: 'figur100', ticks: 5 }, HOST)).toBe(b);
    b = anwenden(b, { art: 'zug', id: 'figur100', nach: 5 }, HOST);
    expect(b.figuren[0]).toMatchObject({ x: 3.14, y: -2.5, ort: 5 });
    expect(anwenden(b, { art: 'gehen', id: 'figur100', x: 0, y: 0 }, MIRA)).toBe(b);
    expect(anwenden(b, { art: 'gehen', id: 'figur100', x: 9999, y: 0 }, HOST).figuren[0].x).toBe(KARTE_RAND);
  });

  it('mehrere gleiche Figuren werden durchnummeriert', () => {
    expect(namenFuer(LEERES_BRETT, '', 'wolf', 1)).toEqual(['Wolf']);
    expect(namenFuer(LEERES_BRETT, 'Ratte', 'wolf', 3)).toEqual(['Ratte 1', 'Ratte 2', 'Ratte 3']);
    expect(namenFuer(anwenden(LEERES_BRETT, neu('figur9', 'Wolf'), HOST), '', 'wolf', 2)).toEqual(['Wolf 2', 'Wolf 3']);
  });

  it('Daten von außen: Unbekanntes und Kaputtes fällt heraus', () => {
    expect(aktionLesen({ art: 'zug', id: 'figur1', nach: FELDER })).toBeNull();
    expect(aktionLesen({ art: 'zug', id: 'figur1', nach: '3' })).toBeNull();
    expect(aktionLesen({ art: 'aufstellen', figuren: [{ id: 'figur1', symbol: 'toString', farbe: 'rubin', name: 'x' }] })).toBeNull();
    expect(aktionLesen({ art: 'zug', id: 'figur1', nach: 'abwarten', mehr: 1 })).toEqual({ art: 'zug', id: 'figur1', nach: 'abwarten' });
    expect(aktionLesen({ art: 'gehen', id: 'figur1', x: NaN, y: 0 })).toBeNull();
    expect(aktionLesen({ art: 'ordnen', id: 'figur1', stelle: -1 })).toBeNull();
    expect(brettLesen(JSON.parse(JSON.stringify(brett)))).toEqual(brett);
    // Runde aus der ersten Fassung ohne Spielfeld: Figuren bekommen freie Plätze
    const alt = brettLesen({ ...brett, figuren: brett.figuren.map(({ x: _x, y: _y, ...f }) => f) })!;
    expect(alt.figuren).toHaveLength(3);
    expect(abstand(alt.figuren[0], alt.figuren[1])).toBeGreaterThan(1);
    expect(brettLesen({ figuren: [{ id: 'x' }, null, 5], zaehler: 3 })).toEqual({ figuren: [], zaehler: 3, verlauf: [] });
    expect(brettLesen('unsinn')).toBeNull();
  });

  it('fünf Farben, Symbole für Helden und Monster', () => {
    expect(FARBEN).toHaveLength(5);
    expect(SYMBOLE.filter((s) => s.gruppe === 'held').length).toBeGreaterThanOrEqual(12);
    expect(SYMBOLE.filter((s) => s.gruppe === 'monster').length).toBeGreaterThanOrEqual(8);
    expect(new Set(SYMBOLE.map((s) => s.name)).size).toBe(SYMBOLE.length);
  });
});

describe('Zeichnung', () => {
  const orte = [...Array.from({ length: FELDER }, (_, i) => i), ...ABLAGEN];
  it.each([[1044, 669], [1100, 620], [1500, 780], [1900, 1000], [2300, 700], [700, 900], [370, 640]])('bei %i × %i liegt jeder Platz auf seinem Feld und wird dort wiedererkannt', (b, h) => {
    const a = aufteilen(b, h);
    expect(a.felder).toHaveLength(FELDER);
    // Feld 0 oben, 25 unten in der Mitte; schmal und lang, die Marker deutlich schmaler als das Feld
    expect(a.felder[0].mitte.x).toBeCloseTo(b / 2);
    expect(a.felder[25].mitte.x).toBeCloseTo(b / 2);
    expect(a.felder[25].mitte.y).toBeGreaterThan(a.felder[0].mitte.y);
    expect(a.bahn.tiefe / a.bahn.feld).toBeGreaterThan(b / h > 3 ? 1.4 : 1.9);
    expect((2 * a.stein) / a.bahn.feld).toBeLessThan(0.7);
    for (const o of orte) for (const anzahl of [1, 2, 3, 4, 6, 30]) for (let n = 0; n < anzahl; n++) {
      const p = platz(a, o, n, anzahl), wo = `${o} ${n}/${anzahl}`;
      if (typeof o !== 'number') expect(istIn(p, a.ablagen[o]), wo).toBe(true);
      else {
        // der ganze Marker bleibt zwischen den Rändern der Bahn, die Zahl innen bleibt frei
        const { quer } = vonBahn(a.bahn, p)!, r = steinAuf(a, o, anzahl);
        expect(quer - r, wo).toBeGreaterThanOrEqual(-a.bahn.tiefe / 2 + a.zahlStreifen - 0.1);
        expect(quer + r, wo).toBeLessThanOrEqual(a.bahn.tiefe / 2);
      }
      expect(ortBei(a, p), wo).toBe(o);
      if (anzahl <= 6) expect(stelleBei(a, o, anzahl, p)).toBe(n);
    }
    expect(ortBei(a, mitte(a.karte))).toBeNull();
    if (b > 1000) expect((a.karte.b * a.karte.h) / (b * h)).toBeGreaterThan(0.4);
  });

  it('Bahn: gleich breite Felder, hin und zurück gerechnet derselbe Ort', () => {
    const { bahn } = aufteilen(1100, 700);
    for (let weg = 0; weg < FELDER; weg += 0.37) for (const quer of [-30, 0, 41]) {
      const da = vonBahn(bahn, aufBahn(bahn, weg, quer))!;
      expect(Math.min(Math.abs(da.weg - weg), FELDER - Math.abs(da.weg - weg)), `${weg}`).toBeLessThan(1e-6);
      expect(da.quer).toBeCloseTo(quer);
    }
    const weiten = Array.from({ length: FELDER }, (_, n) => abstand(aufBahn(bahn, n, 0), aufBahn(bahn, n + 1, 0)));
    expect(Math.max(...weiten) - Math.min(...weiten)).toBeLessThan(1);
  });

  it('auf dem Rad geht es an der Bahn entlang, über Feld 0 hinweg auf dem kürzeren Weg', () => {
    const a = aufteilen(1100, 700), m = (n: number) => a.felder[n].mitte;
    const gleich = (p: { x: number; y: number }, q: { x: number; y: number }) => expect(abstand(p, q)).toBeLessThan(0.01);
    gleich(amBand(a, 48, 2, m(48), m(2), 0.5), m(0));
    gleich(amBand(a, 2, 48, m(2), m(48), 1), m(48));
    gleich(amBand(a, 5, 15, m(5), m(15), 0.5), m(10));
  });

  it('Spielfeld mit runden Ecken: nichts lässt sich dahinter ablegen, „alle zeigen“ zeigt alle', () => {
    const k = aufteilen(1100, 700).karte;
    expect(imRundeck({ x: k.x + 2, y: k.y + 2 }, k)).toBe(false);
    expect(imRundeck(hinein({ x: k.x - 50, y: k.y - 50 }, k), k)).toBe(true);
    const punkte = [{ x: -12, y: -5 }, { x: 12, y: -5 }, { x: 12, y: 5 }, { x: -12, y: 5 }], s = allesZeigen(k, punkte);
    for (const p of punkte) expect(imRundeck(zuBild(k, s, p), k)).toBe(true);
  });

  it('Spielfeld: Meter und Bildpunkte passen zusammen, Vergrößern hält den Ort unter dem Zeiger', () => {
    const k = aufteilen(1100, 700).karte, s = ersteSicht(k), p = { x: 3.5, y: -2 };
    const zurueck = zuMeter(k, s, zuBild(k, s, p));
    expect(zurueck.x).toBeCloseTo(3.5); expect(zurueck.y).toBeCloseTo(-2);
    const zeiger = { x: k.x + 100, y: k.y + 50 }, neu = vergroessern(k, s, 2, zeiger);
    expect(neu.s).toBeCloseTo(s.s * 2);
    expect(abstand(zuMeter(k, s, zeiger), zuMeter(k, neu, zeiger))).toBeLessThan(1e-9);
    // Marker sind 1 m groß
    expect(kartenStein(s.s)).toBe(0.5);
    const weit = allesZeigen(k, [{ x: -30, y: 0 }, { x: 40, y: 20 }]);
    for (const q of [{ x: -30, y: 0 }, { x: 40, y: 20 }]) expect(istIn(zuBild(k, weit, q), k)).toBe(true);
    expect(meterText(abstand({ x: 0, y: 0 }, { x: 3, y: 4 }))).toBe('5,0 m');
  });
});

describe('Code und Verschlüsselung', () => {
  it('Code: acht Zeichen, Eingabe klein und ohne Strich geht auch', () => {
    const c = neuerCode();
    expect(c).toMatch(/^[A-HJKMNP-TV-Z2-9]{4}-[A-HJKMNP-TV-Z2-9]{4}$/);
    expect(codeAnzeige(` ${c.toLowerCase().replace('-', ' ')} `)).toBe(c);
    expect(codeVollstaendig('ABCD-234')).toBe(false);
  });

  it('nur mit demselben Code und im selben Kanal lesbar', async () => {
    const [a, b] = await Promise.all([raumAus('ABCD-2345'), raumAus('ABCD-2346')]);
    expect(a.name).not.toBe(b.name);
    const ich = await neuesSchluesselpaar(), x = await versiegeln(a, 'thema', 'alle', ich, [1, 1], new Uint8Array([7, 8]));
    expect(await entsiegeln(await raumAus('abcd2345'), 'thema', 'alle', x, new Map())).toEqual({ von: ich.id, inhalt: new Uint8Array([7, 8]) });
    expect(await entsiegeln(b, 'thema', 'alle', x, new Map())).toBeNull();
    expect(await entsiegeln(a, 'thema', 'host', x, new Map())).toBeNull();
  });

  it('Paketleser setzt Stücke zusammen und trennt mehrere Pakete', () => {
    const lang = new Uint8Array(300).fill(7);
    const strom = [...paket(0x30, lang), ...paket(0xd0)];
    const lies = paketleser();
    const out = [strom.slice(0, 1), strom.slice(1, 2), strom.slice(2, 200), strom.slice(200)].flatMap((s) => lies(new Uint8Array(s)));
    expect(out.map((p) => [p.kopf, p.rumpf.length])).toEqual([[0x30, 300], [0xd0, 0]]);
  });
});

describe('Runde über den Vermittlungsdienst', () => {
  const zeiten = { ...ZEITEN };
  let runden: Runde[] = [];
  const runde = () => { const r = new Runde(['eins', 'zwei']); runden.push(r); return r; };
  const bis = (p: () => boolean) => vi.waitFor(() => { if (!p()) throw new Error('noch nicht'); }, { timeout: 8000, interval: 10 });
  beforeEach(() => {
    localStorage.clear(); sessionStorage.clear();
    dienste.clear(); dienste.set('eins', new Hilfsdienst()); dienste.set('zwei', new Hilfsdienst());
    vi.stubGlobal('WebSocket', FalscherSocket);
    Object.assign(ZEITEN, { suche: 2000, antwort: 500, vorsprung: 200, nachschlag: 120, takt: 40, nochmal: 150, pause: [30] });
  });
  afterEach(() => { runden.forEach((r) => r.trenne()); runden = []; Object.assign(ZEITEN, zeiten); vi.unstubAllGlobals(); });

  const eroeffnet = async () => {
    const host = runde();
    await host.hoste('Johann');
    const { code } = host.lies();
    const mira = runde(), tarek = runde();
    await mira.trittBei(code, 'Mira');
    // im selben Browser gemerkte Kennung nicht wiederverwenden: hier sind es verschiedene Personen
    localStorage.removeItem('fokus_spielbrett');
    await tarek.trittBei(code, 'Tarek');
    await bis(() => host.lies().spieler.length === 3 && mira.lies().spieler.length === 3);
    return { host, mira, tarek, code };
  };

  it('Host und Mitspieler sehen dasselbe Brett; der Dienst sieht nur Verschlüsseltes', async () => {
    const { host, mira, tarek } = await eroeffnet();
    expect(mira.fuehreAus({ art: 'aufstellen', figuren: [{ id: 'selesha1', symbol: 'magier', farbe: 'saphir', name: 'Selesha' }] })).toBe(true);
    // eigene Züge sind sofort zu sehen
    expect(mira.lies().brett.figuren).toHaveLength(1);
    await bis(() => tarek.lies().brett.figuren.length === 1);
    mira.fuehreAus({ art: 'zug', id: 'selesha1', nach: 12 });
    await bis(() => ort(host.lies().brett, 'selesha1') === 12 && ort(tarek.lies().brett, 'selesha1') === 12);
    expect(tarek.fuehreAus({ art: 'zug', id: 'selesha1', nach: 1 })).toBe(false);
    expect(host.fuehreAus({ art: 'vor', id: 'selesha1', ticks: 30 })).toBe(true);
    await bis(() => ort(mira.lies().brett, 'selesha1') === 42);
    const gesehen = [...dienste.values()].flatMap((d) => d.mitschnitt).map((m) => m.thema + new TextDecoder().decode(m.inhalt)).join('');
    for (const klar of ['Mira', 'Selesha', 'stand', host.lies().code, host.lies().code.replace('-', '')]) expect(gesehen).not.toContain(klar);
  }, 20_000);

  it('der Host lehnt fremde Züge ab, auch wenn ein Programm sie trotzdem schickt', async () => {
    const { host, mira, tarek } = await eroeffnet();
    host.fuehreAus({ art: 'aufstellen', figuren: [{ id: 'wolf0001', symbol: 'wolf', farbe: 'rubin', name: 'Wolf' }] });
    await bis(() => tarek.lies().brett.figuren.length === 1);
    (tarek as unknown as { sendeAnHost(x: unknown): void }).sendeAnHost({ t: 'aktion', von: tarek.lies().ich!.id, nr: Date.now() + 9, aktion: { art: 'zug', id: 'wolf0001', nach: 5 } });
    mira.fuehreAus({ art: 'aufstellen', figuren: [{ id: 'danach01', symbol: 'barde', farbe: 'rubin', name: 'Danach' }] });
    await bis(() => host.lies().brett.figuren.length === 2);
    expect(ort(host.lies().brett, 'wolf0001')).toBe('vorrat');
  }, 20_000);

  it('Ziehen ist bei den anderen zu sehen, aber nur für eigene Figuren', async () => {
    const { host, mira, tarek } = await eroeffnet();
    mira.fuehreAus({ art: 'aufstellen', figuren: [{ id: 'selesha1', symbol: 'magier', farbe: 'saphir', name: 'Selesha' }] });
    await bis(() => tarek.lies().brett.figuren.length === 1 && host.lies().brett.figuren.length === 1);
    tarek.zeigeZiehen('selesha1', { x: 1, y: 1 });
    mira.zeigeZiehen('selesha1', { x: 3.004, y: -2 });
    await bis(() => 'x' in (tarek.lies().gezogen.selesha1 ?? {}));
    expect(host.lies().gezogen.selesha1).toMatchObject({ x: 3, y: -2, von: mira.lies().ich!.id });
    mira.fuehreAus({ art: 'gehen', id: 'selesha1', x: 3, y: -2 });
    await bis(() => !host.lies().gezogen.selesha1 && tarek.lies().brett.figuren[0].x === 3);
    mira.zeigeZiehen('selesha1', { ort: 4 });
    await bis(() => 'ort' in (host.lies().gezogen.selesha1 ?? {}));
    mira.fuehreAus({ art: 'zug', id: 'selesha1', nach: 4 });
    await bis(() => !host.lies().gezogen.selesha1 && ort(tarek.lies().brett, 'selesha1') === 4);
  }, 20_000);

  it('Dienst fällt aus: alle finden sich beim anderen wieder, das Brett bleibt', async () => {
    const { host, mira } = await eroeffnet();
    host.fuehreAus({ art: 'aufstellen', figuren: [{ id: 'wolf0001', symbol: 'wolf', farbe: 'rubin', name: 'Wolf' }] });
    await bis(() => mira.lies().brett.figuren.length === 1);
    const benutzt = [...dienste.values()].find((d) => d.verbindungen.size >= 3)!;
    benutzt.ausfall();
    expect(host.lies().phase).toBe('getrennt');
    await bis(() => host.lies().phase === 'laeuft' && mira.lies().phase === 'laeuft');
    host.fuehreAus({ art: 'zug', id: 'wolf0001', nach: 20 });
    await bis(() => ort(mira.lies().brett, 'wolf0001') === 20);
  }, 20_000);

  it('Host lädt neu: Runde, Brett und Rechte sind wieder da', async () => {
    const { host, mira } = await eroeffnet();
    // eroeffnet() leert die Ablage; ein Zug des Hosts schreibt sie im echten Ablauf laufend fort
    const { code, ich } = host.lies();
    host.fuehreAus({ art: 'aufstellen', figuren: [{ id: 'wolf0001', symbol: 'wolf', farbe: 'rubin', name: 'Wolf' }] });
    localStorage.setItem('fokus_spielbrett', JSON.stringify({ host: { code, id: ich!.id, name: 'Johann', schluesselpaar: schluesselpaarVon(host), brett: host.lies().brett } }));
    host.trenne();
    await bis(() => mira.lies().phase === 'laeuft' || mira.lies().phase === 'getrennt');
    const wieder = runde();
    await wieder.setzeFort('host');
    expect(wieder.lies().brett.figuren.map((f) => f.name)).toEqual(['Wolf']);
    wieder.fuehreAus({ art: 'zug', id: 'wolf0001', nach: 31 });
    await bis(() => mira.lies().phase === 'laeuft' && ort(mira.lies().brett, 'wolf0001') === 31);
  }, 20_000);

  it('zweiter Tab im selben Browser: eigene Person; danach gehört der ersten noch, was ihr gehörte', async () => {
    const belegt = new Set<string>();
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), {
      locks: { request: async (name: string, _o: unknown, f: (s: object | null) => unknown) => { if (belegt.has(name)) return f(null); belegt.add(name); try { return await f({}); } finally { belegt.delete(name); } } },
    }));
    const host = runde();
    await host.hoste('Johann');
    const { code } = host.lies(), mira = runde(), zoe = runde();
    await mira.trittBei(code, 'Mira');
    const id = mira.lies().ich!.id;
    await zoe.trittBei(code, 'Zoë');
    expect(zoe.lies().ich!.id).not.toBe(id);
    mira.verlasse(); zoe.verlasse();
    await new Promise((r) => { setTimeout(r, 20); });
    const wieder = runde();
    await wieder.setzeFort('gast');
    expect(wieder.lies().ich).toMatchObject({ id, name: 'Mira' });
    wieder.verlasse();
    await new Promise((r) => { setTimeout(r, 20); });
    const nochmal = runde();
    await nochmal.trittBei(code, 'Mira');
    expect(nochmal.lies().ich!.id).toBe(id);
  }, 20_000);

  it('verlorene Nachricht: der Stand kommt gleich noch einmal', async () => {
    const { host, mira } = await eroeffnet();
    const d = [...dienste.values()].find((x) => x.verbindungen.size >= 3)!;
    const verteile = d.verteile.bind(d);
    let verschluckt = 0;
    d.verteile = (thema, inhalt) => { if (thema.endsWith('/alle') && verschluckt < 1) { verschluckt++; return; } verteile(thema, inhalt); };
    host.fuehreAus({ art: 'aufstellen', figuren: [{ id: 'wolf0001', symbol: 'wolf', farbe: 'rubin', name: 'Wolf' }] });
    await bis(() => mira.lies().brett.figuren.length === 1);
    expect(verschluckt).toBe(1);
  }, 20_000);

  it('bevorzugter Dienst weg: der Host nimmt den nächsten', async () => {
    dienste.get('eins')!.aus = true;
    const host = runde();
    await host.hoste('Johann');
    expect(host.lies().phase).toBe('laeuft');
    expect(dienste.get('zwei')!.verbindungen.size).toBe(1);
  }, 20_000);

  it('Host beendet die Runde: alle sind draußen und wissen warum', async () => {
    const { host, mira } = await eroeffnet();
    host.verlasse();
    await bis(() => mira.lies().phase === 'aus');
    expect(mira.lies().hinweis).toContain('beendet');
    expect(host.lies()).toMatchObject({ phase: 'aus', hinweis: null });
  }, 20_000);

  it('falscher Code oder kein Dienst: verständliche Meldung statt Warten', async () => {
    const r = runde();
    await r.trittBei('ABCD-2345', 'Mira');
    expect(r.lies().phase).toBe('aus');
    expect(r.lies().hinweis).toContain('ABCD-2345');
    expect(r.lies().hinweis).not.toContain('Vermittlungsdienst');
    // nur ein Dienst gesperrt: Die Runde kann dort laufen
    dienste.get('eins')!.aus = true;
    await r.trittBei('ABCD-2345', 'Mira');
    expect(r.lies().hinweis).toMatch(/ABCD-2345.*Einer der Vermittlungsdienste/);
    dienste.forEach((d) => { d.aus = true; });
    const h = runde();
    await h.hoste('Johann');
    expect(h.lies().hinweis).toContain('nicht erreichbar');
    // auch wer beitritt, erfährt, dass es am Dienst liegt und nicht am Code
    const g = runde();
    await g.trittBei('ABCD-2345', 'Mira');
    expect(g.lies().hinweis).toContain('nicht erreichbar');
    expect(g.lies().hinweis).not.toContain('ABCD-2345');
  }, 20_000);

  it('wer geht und mit demselben Code wiederkommt, hat seine Figuren noch', async () => {
    const { host, mira, tarek, code } = await eroeffnet();
    tarek.fuehreAus({ art: 'aufstellen', figuren: [{ id: 'arrou001', symbol: 'waldlaeufer', farbe: 'smaragd', name: 'Arrou' }] });
    await bis(() => host.lies().brett.figuren.length === 1);
    const { id } = tarek.lies().ich!;
    tarek.verlasse();
    await bis(() => host.lies().spieler.find((s) => s.id === id)?.da === false);
    expect(mira.lies().phase).toBe('laeuft');
    await tarek.trittBei(code, 'Tarek');
    expect(tarek.lies().ich!.id).toBe(id);
    await bis(() => host.lies().spieler.filter((s) => s.name === 'Tarek' && s.da).length === 1 && host.lies().spieler.length === 3);
    expect(tarek.fuehreAus({ art: 'zug', id: 'arrou001', nach: 7 })).toBe(true);
    await bis(() => ort(host.lies().brett, 'arrou001') === 7);
  }, 20_000);

  it('Host schaltet das Experiment aus: die anderen merken es sofort und warten auf ihn', async () => {
    const { host, mira } = await eroeffnet();
    localStorage.setItem('fokus_spielbrett', JSON.stringify({ host: { code: host.lies().code, id: host.lies().ich!.id, name: 'Johann', schluesselpaar: schluesselpaarVon(host), brett: host.lies().brett } }));
    host.trenne();
    await bis(() => mira.lies().phase === 'getrennt');
    expect(mira.lies().spieler.find((s) => s.host)?.da).toBe(false);
    await host.setzeFort('host');
    await bis(() => mira.lies().phase === 'laeuft');
  }, 20_000);
});
