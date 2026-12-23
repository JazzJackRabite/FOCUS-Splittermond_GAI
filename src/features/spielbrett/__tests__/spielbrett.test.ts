/** Spielbrett: Rechte und Züge, Orte der Zeichnung, Verschlüsselung und eine ganze Runde über einen Dienst im Speicher */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FELDER, LEERES_BRETT, aktionLesen, anwenden, brettLesen, figurenAuf, namenFuer, type Brett, type Spieler } from '../brett';
import { FLAECHE, ortBei, plaetze, platz } from '../geometrie';
import { FARBEN, SYMBOLE } from '../symbole';
import { codeAnzeige, codeVollstaendig, entschluesseln, neuerCode, paket, paketleser, raumAus, verschluesseln } from '../vermittlung';
import { Runde, ZEITEN } from '../runde';
import { FalscherSocket, Hilfsdienst, dienste } from './hilfsdienst';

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

  it('über das Ende des Rads geht es von vorn weiter (GRW S. 157: von 38 um 11 Ticks auf 9)', () => {
    let b = anwenden(brett, { art: 'zug', id: 'figur1', nach: 38 }, MIRA);
    b = anwenden(b, { art: 'vor', id: 'figur1', ticks: 11 }, MIRA);
    expect(ort(b, 'figur1')).toBe(9);
    expect(ort(anwenden(b, { art: 'vor', id: 'figur1', ticks: -10 }, MIRA), 'figur1')).toBe(39);
    // wer nicht auf dem Rad steht, rückt nicht weiter
    expect(anwenden(b, { art: 'vor', id: 'figur2', ticks: 3 }, TAREK)).toBe(b);
  });

  it('wer später kommt, steht weiter außen', () => {
    let b = anwenden(brett, { art: 'zug', id: 'figur3', nach: 12 }, HOST);
    b = anwenden(b, { art: 'zug', id: 'figur1', nach: 12 }, MIRA);
    expect(figurenAuf(b, 12).map((f) => f.id)).toEqual(['figur3', 'figur1']);
    const p = plaetze(b, 'quer');
    const abstand = (id: string) => Math.hypot(p.get(id)!.x - 500, p.get(id)!.y - 500);
    expect(abstand('figur1')).toBeGreaterThan(abstand('figur3'));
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
    expect(brettLesen(JSON.parse(JSON.stringify(brett)))).toEqual(brett);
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
  it.each(['hoch', 'quer'] as const)('jeder Platz liegt auf der Fläche und wird wieder als derselbe Ort erkannt (%s)', (lage) => {
    const g = FLAECHE[lage];
    for (const o of [...Array.from({ length: FELDER }, (_, i) => i), 'abwarten', 'bereithalten', 'vorrat'] as const) for (const anzahl of [1, 3, 14, 60]) for (let n = 0; n < anzahl; n++) {
      const p = platz(o, n, anzahl, lage);
      expect(p.x > g.x && p.x < g.x + g.b && p.y > g.y && p.y < g.y + g.h, `${o} ${n}/${anzahl}`).toBe(true);
      expect(ortBei(p, lage), `${o} ${n}/${anzahl}`).toBe(o);
    }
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
    const x = await verschluesseln(a, 'alle', { t: 'stand' });
    expect(await entschluesseln(await raumAus('abcd2345'), 'alle', x)).toEqual({ t: 'stand' });
    expect(await entschluesseln(b, 'alle', x)).toBeNull();
    expect(await entschluesseln(a, 'host', x)).toBeNull();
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
    await bis(() => ort(mira.lies().brett, 'selesha1') === 2);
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
    mira.zeigeZiehen('selesha1', { x: 300.4, y: 200 });
    await bis(() => tarek.lies().gezogen.selesha1?.x === 300);
    expect(host.lies().gezogen.selesha1).toMatchObject({ x: 300, y: 200, von: mira.lies().ich!.id });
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
    localStorage.setItem('fokus_spielbrett', JSON.stringify({ host: { code, id: ich!.id, name: 'Johann', brett: host.lies().brett } }));
    host.trenne();
    await bis(() => mira.lies().phase === 'laeuft' || mira.lies().phase === 'getrennt');
    const wieder = runde();
    await wieder.setzeFort('host');
    expect(wieder.lies().brett.figuren.map((f) => f.name)).toEqual(['Wolf']);
    wieder.fuehreAus({ art: 'zug', id: 'wolf0001', nach: 31 });
    await bis(() => mira.lies().phase === 'laeuft' && ort(mira.lies().brett, 'wolf0001') === 31);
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
    dienste.forEach((d) => { d.aus = true; });
    const h = runde();
    await h.hoste('Johann');
    expect(h.lies().hinweis).toContain('nicht erreichbar');
  }, 20_000);
});
