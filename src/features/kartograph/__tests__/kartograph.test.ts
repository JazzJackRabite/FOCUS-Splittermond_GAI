/** Kartograph: Rechte und Inhalt, Maßstab und Koordinaten, Datei und eine ganze Runde über einen Dienst im Speicher */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ZEITEN } from '../../runde/kern';
import { FalscherSocket, Hilfsdienst, schluesselpaarVon, dienste } from '../../runde/__tests__/hilfsdienst';
import { FARBEN } from '../../spielbrett/symbole';
import { bildtyp } from '../bild';
import { ausText, dateiname } from '../datei';
import { FANG, entfernung, fensterplatz, gefangen, gesamtlaenge, gitter, glatt, glattAuf, knotenBei, koordinaten, leiste, massstabAus, ohnePunkt, reisedauer, stelleAuf, strecke, zahlLesen } from '../geometrie';
import { ALLEIN, LEERE_KARTE, PUNKTE_HOECHSTENS, SIGNATUREN, aktionLesen, anwenden, karteLesen, wegLesen, type Karte, type Kartenbild, type Ort, type Weg } from '../karte';
import { bildHolen, bildSpeichern, fingerabdruck, karteHolen, karteSpeichern, kartenliste } from '../lager';
import { striche } from '../linien';
import { ergebnisText, reiseErgebnis } from '../reise';
import { Kartenrunde, UEBERTRAGUNG } from '../runde';
import { reiseregeln } from '../../../regelwerk/reisen';
import { sichtbar, verborgeneLesen, verborgeneMerken } from '../sichtbar';
import { Werkstatt } from '../werkstatt';
import { ZEICHEN } from '../zeichen';

const HOST = { id: 'aaaaaaaa', name: 'Johann', host: true };
const MIRA = { id: 'bbbbbbbb', name: 'Mira', host: false };
const TAREK = { id: 'cccccccc', name: 'Tarek', host: false };
const BILD: Kartenbild = { hash: 'a'.repeat(64), typ: 'image/png', breite: 2000, hoehe: 1000, bytes: 300_000 };
const ort = (id: string, mehr: Partial<Ort> = {}): Ort => ({ id, name: id, beschreibung: '', zeichen: 'stadt', farbe: 'saphir', x: 100, y: 200, ...mehr });
const weg = (id: string, mehr: Partial<Weg> = {}): Weg => ({ id, name: id, beschreibung: '', farbe: 'rubin', signatur: 'gestrichelt', pfeil: 'ende', staerke: 'mittel', teile: [[[0, 0], [30, 40]]], ...mehr });
const LEER: Karte = { ...LEERE_KARTE, id: 'karte001', name: 'Nordküste', bild: BILD };

describe('Karte: Inhalt und Rechte', () => {
  const karte = ([[ort('ortmira1'), MIRA], [ort('orthost1'), HOST]] as const).reduce((k, [o, w]) => anwenden(k, { art: 'ort', ort: o }, w), LEER);

  it('jeder trägt ein; ändern und löschen kann man nur Eigenes, der Host alles', () => {
    expect(karte.orte.map((o) => o.von?.name)).toEqual(['Mira', undefined]);
    expect(anwenden(karte, { art: 'ort', ort: ort('ortmira1', { name: 'Neu' }) }, TAREK)).toBe(karte);
    expect(anwenden(karte, { art: 'ort', ort: ort('orthost1', { name: 'Neu' }) }, MIRA)).toBe(karte);
    expect(anwenden(karte, { art: 'loesche', id: 'orthost1' }, MIRA)).toBe(karte);
    expect(anwenden(karte, { art: 'loesche', id: 'ortmira1' }, MIRA).orte).toHaveLength(1);
    // auch nach einer Änderung durch den Host gehört der Ort noch Mira
    const g = anwenden(karte, { art: 'ort', ort: ort('ortmira1', { name: 'Vom Host', von: { id: 'zzzzzzzz', name: 'Falsch' } }) }, HOST);
    expect(g.orte[0]).toMatchObject({ name: 'Vom Host', von: { id: MIRA.id, name: 'Mira' } });
  });

  it('niemand gibt sich für jemand anderen aus', () => {
    const k = anwenden(LEER, { art: 'ort', ort: ort('ort00001', { von: { id: MIRA.id, name: 'Mira' } }) }, TAREK);
    expect(k.orte[0].von).toEqual({ id: TAREK.id, name: 'Tarek' });
  });

  it('Maßstab, Name und Bild ändert nur der Host', () => {
    const m = { art: 'massstab' as const, massstab: { kmJePixel: 0.5, einheit: 'km' as const } };
    expect(anwenden(karte, m, MIRA)).toBe(karte);
    expect(anwenden(karte, { art: 'name', name: 'X' }, MIRA)).toBe(karte);
    expect(anwenden(karte, { art: 'bild', bild: BILD }, MIRA)).toBe(karte);
    expect(anwenden(karte, m, HOST).massstab?.kmJePixel).toBe(0.5);
  });

  it('Maßstab berichtigen verschiebt nichts', () => {
    const a = anwenden(karte, { art: 'massstab', massstab: { kmJePixel: 0.5, einheit: 'km' } }, ALLEIN);
    const b = anwenden(a, { art: 'massstab', massstab: { kmJePixel: 2, einheit: 'km' } }, ALLEIN);
    expect(b.orte).toBe(a.orte);
  });

  it('schärferes Bild derselben Karte: Orte, Linien und Entfernungen wandern mit', () => {
    let k = anwenden(anwenden(karte, { art: 'massstab', massstab: { kmJePixel: 1, einheit: 'km' } }, HOST), { art: 'weg', weg: weg('weg00001') }, HOST);
    const vorher = strecke(gesamtlaenge(k.wege[0].teile), k.massstab!);
    k = anwenden(k, { art: 'bild', bild: { ...BILD, hash: 'b'.repeat(64), breite: 4000, hoehe: 2000 } }, HOST);
    expect(k.orte[0]).toMatchObject({ x: 200, y: 400 });
    expect(strecke(gesamtlaenge(k.wege[0].teile), k.massstab!)).toBe(vorher);
  });

  it('außerhalb des Bilds liegt nichts, und Ort und Linie teilen sich keine Kennung', () => {
    expect(anwenden(LEER, { art: 'ort', ort: ort('ort00001', { x: 2001 }) }, HOST)).toBe(LEER);
    expect(anwenden(LEER, { art: 'weg', weg: weg('weg00001', { teile: [[[0, 0], [5, -1]]] }) }, HOST)).toBe(LEER);
    expect(anwenden(karte, { art: 'weg', weg: weg('orthost1') }, HOST)).toBe(karte);
  });

  it('mehrteilige Linie: die Länge ist die Summe der Teile, ohne den Sprung dazwischen', () => {
    expect(gesamtlaenge([[[0, 0], [30, 40]], [[100, 100], [100, 110]]])).toBe(60);
  });

  it('Reiseoptionen stehen an der Linie: bleiben in Datei und Runde, lassen sich entfernen, Kaputtes fällt weg', () => {
    const w = weg('weg00001', { reise: { reisender: 'Wanderer', zone: '' } });
    expect(aktionLesen(JSON.parse(JSON.stringify({ art: 'weg', weg: w })))).toEqual({ art: 'weg', weg: w });
    const k = anwenden(LEER, { art: 'weg', weg: w }, HOST);
    expect(karteLesen(JSON.parse(JSON.stringify(k)))).toEqual(k);
    expect(anwenden(k, { art: 'weg', weg: weg('weg00001') }, HOST).wege[0]).not.toHaveProperty('reise');
    for (const reise of ['ja', null, { reisender: 5, zone: '' }, { reisender: 'Wanderer' }]) expect(wegLesen({ ...w, reise })).toEqual(weg('weg00001'));
    expect(wegLesen({ ...w, reise: { reisender: 'x'.repeat(500), zone: '' } })!.reise!.reisender).toHaveLength(80);
    const alles = { reisender: 'Luftschiff', zone: 'Wildnis', km: 60.5, gewaltmarsch: true as const, abzug: 5 };
    expect(wegLesen({ ...w, reise: alles })!.reise).toEqual(alles);
    expect(wegLesen({ ...w, reise: { ...alles, km: -1, gewaltmarsch: 'ja', abzug: '5', fremd: 1 } })!.reise).toEqual({ reisender: 'Luftschiff', zone: 'Wildnis' });
  });

  it('Linien mit einer entfallenen Signatur bleiben erhalten', () => {
    const neu = (signatur: string) => wegLesen({ ...weg('weg00001'), signatur })?.signatur;
    expect(['linie', 'gestrichelt', 'gepunktet', 'strichpunkt', 'doppellinie', 'querstriche', 'toString', 5].map((x) => neu(x as string))).toEqual(['linie', 'gestrichelt', 'gepunktet', 'gestrichelt', 'linie', 'linie', undefined, undefined]);
  });

  it('Ausgeblendetes: je Karte gemerkt, Angewähltes ist trotzdem zu sehen, ohne Ausgeblendetes bleibt es dieselbe Karte', () => {
    localStorage.clear();
    const k = { ...LEER, orte: [ort('ort00001'), ort('ort00002')], wege: [weg('weg00001')] };
    verborgeneMerken(k.id, new Set(['ort00001', 'weg00001']));
    verborgeneMerken('karte002', new Set(['ort00002']));
    const zu = verborgeneLesen(k.id);
    expect([...zu]).toEqual(['ort00001', 'weg00001']);
    expect(sichtbar(k, zu, [])).toMatchObject({ orte: [{ id: 'ort00002' }], wege: [] });
    expect(sichtbar(k, zu, ['weg00001', null]).wege).toHaveLength(1);
    expect(sichtbar(k, verborgeneLesen('karte003'), [])).toBe(k);
    verborgeneMerken(k.id, new Set());
    expect(verborgeneLesen(k.id).size).toBe(0);
    expect([...verborgeneLesen('karte002')]).toEqual(['ort00002']);
    localStorage.setItem('fokus_kartograph_verborgen', '{"kaputt":');
    expect(verborgeneLesen(k.id).size).toBe(0);
  });

  it('Daten von außen: Unbekanntes und Kaputtes fällt heraus', () => {
    expect(karteLesen(JSON.parse(JSON.stringify(karte)))).toEqual(karte);
    expect(karteLesen('unsinn')).toBeNull();
    expect(karteLesen({ id: 'karte001', name: 'X', orte: [{ id: 'x' }, null, ort('ort00001'), ort('ort00001')], wege: 5 })).toMatchObject({ orte: [{ id: 'ort00001' }], wege: [], bild: null, massstab: null });
    expect(aktionLesen({ art: 'ort', ort: { ...ort('ort00001'), zeichen: 'toString' } })).toBeNull();
    expect(aktionLesen({ art: 'massstab', massstab: { kmJePixel: 0, einheit: 'km' } })).toBeNull();
    expect(aktionLesen({ art: 'bild', bild: { ...BILD, typ: 'image/svg+xml' } })).toBeNull();
    expect(aktionLesen({ art: 'ort', ort: { ...ort('ort00001'), x: '5' } })).toBeNull();
    expect(wegLesen({ ...weg('weg00001'), teile: [[[1, 1]]] })).toBeNull();
    expect(wegLesen({ ...weg('weg00001'), teile: [Array.from({ length: PUNKTE_HOECHSTENS + 1 }, (_, i) => [i, 0])] })).toBeNull();
  });
});

describe('Maßstab, Entfernungen, Koordinaten', () => {
  it('Linie von 200 Bildpunkten = 100 km: alles Weitere folgt daraus', () => {
    const m = massstabAus(200, 100, 'km');
    expect(m.kmJePixel).toBe(0.5);
    expect(strecke(200, m)).toBe('100 km');
    expect(strecke(25, m)).toBe('12,5 km');
    expect(koordinaten([429.2, 374.6], m)).toBe('O 214,6 · N 187,3 km');
  });
  it('Meilen', () => {
    const m = massstabAus(100, 50, 'meilen');
    expect(m.kmJePixel).toBeCloseTo(0.804672, 6);
    expect(strecke(100, m)).toBe('50 Meilen');
    expect(entfernung(1.609344, 'meilen')).toBe('1 Meile');
  });
  it('kurze Strecken in Metern, Stadtplan', () => { const m = massstabAus(400, 0.2, 'km'); expect(strecke(100, m)).toBe('50 m'); expect(entfernung(1, 'km')).toBe('1 km'); });
  it('ohne Maßstab in Bildpunkten', () => expect(koordinaten([12.4, 7], null)).toBe('O 12 · N 7 Bildpunkte'));
  it('glatte Zahlen für Leiste und Gitter', () => {
    expect([0.7, 1, 1.9, 2, 4.9, 5, 99, 100].map(glatt)).toEqual([0.5, 1, 1, 2, 2, 5, 50, 100]);
    expect([0.7, 1, 1.1, 2, 2.1, 5, 51, 100].map(glattAuf)).toEqual([1, 1, 2, 2, 5, 5, 100, 100]);
    // 1 Bildpunkt = 0,5 km, auf dem Schirm halbiert: 120 Punkte sind 120 km, die Leiste zeigt 100
    expect(leiste({ kmJePixel: 0.5, einheit: 'km' }, 2, 120)).toEqual({ breite: 100, text: '100 km' });
  });
  it('Gitter: Linien nur im sichtbaren Teil des Bilds, mit Werten ab dem Nullpunkt unten links', () => {
    const g = gitter({ kmJePixel: 0.5, einheit: 'km' }, BILD, 1, [-50, -50, 700, 500]);
    expect(g.filter((l) => l.achse === 'o').map((l) => l.text)).toEqual(['0', '100', '200', '300']);
    expect(g.find((l) => l.text === '100' && l.achse === 'o')).toMatchObject({ von: [200, 0], bis: [200, 500] });
  });
  it('Zahlen, wie man sie tippt', () => expect(['100', '2,5', '2.5', '1.250', '1.250,5', '1 000', 'abc', '', '1,2,3'].map(zahlLesen)).toEqual([100, 2.5, 2.5, 1250, 1250.5, 1000, null, null, null]));
  it('Infofenster passt überall hinein, ohne dass die Karte sich bewegt, und verdeckt weder Stelle noch Linienpunkte', () => {
    const luft = { oben: 58, unten: 30, seite: 32 };
    for (const flaeche of [[1000, 650], [348, 480]]) for (const fenster of [[256, 150], [256, 220]]) {
      for (let x = 0; x <= flaeche[0]; x += 29) for (let y = 0; y <= flaeche[1]; y += 31) {
        const [l, o] = fensterplatz({ flaeche, fenster, bei: [x, y], luft });
        expect(l >= 8 && o >= 8 && l + fenster[0] <= flaeche[0] - 8 && o + fenster[1] <= flaeche[1] - 38, `${flaeche} ${fenster} ${x},${y} → ${l},${o}`).toBe(true);
        // die Knöpfe rechts oben bleiben frei
        expect(l + fenster[0] <= flaeche[0] - 60 || o >= 160).toBe(true);
        if (flaeche[0] === 1000) expect(x > l && x < l + fenster[0] && y > o && y < o + fenster[1]).toBe(false);
      }
    }
    // über der Stelle; liegen dort Punkte der Linie, lieber darunter
    const frage = { flaeche: [1000, 650], fenster: [256, 200], bei: [500, 320], luft };
    expect(fensterplatz(frage)[1]).toBe(320 - 58 - 200);
    expect(fensterplatz({ ...frage, meiden: [[480, 150]] })[1]).toBe(350);
    // ringsum Punkte der Linie: in die nächste freie Ecke, damit sich alle greifen lassen
    const meiden = [[420, 200], [580, 420], [600, 300], [400, 300]], [l, o] = fensterplatz({ ...frage, meiden });
    expect(meiden.some(([p, q]) => p > l && p < l + 256 && q > o && q < o + 200)).toBe(false);
    expect([8, 650 - 38 - 200]).toContain(o);
  });
  it('Einrasten: bis 10 Bildschirmpunkte an den Ort heran oder auf der Nadel, bei mehreren am nächsten', () => {
    const orte = [{ id: 'a', stelle: [100, 100] }, { id: 'b', stelle: [118, 100] }], bei = (x: number, y: number) => gefangen([x, y], orte)?.id ?? null;
    expect(FANG).toBe(10);
    expect([bei(90, 100), bei(89, 100), bei(100, 110), bei(100, 111)]).toEqual(['a', null, 'a', null]);
    expect([bei(108, 100), bei(110, 100)]).toEqual(['a', 'b']);
    // auf dem Kopf der Nadel, daneben nicht
    expect([bei(95, 70), bei(100, 40), bei(70, 72)]).toEqual(['a', null, null]);
  });
  it('Stelle auf der Linie: dort entsteht beim Ziehen ein neuer Punkt', () => {
    const teile = [[[0, 0], [100, 0], [100, 40]], [[500, 0], [500, 200]]];
    expect(stelleAuf(teile, [30, 5], 8)).toEqual({ teil: 0, vor: 1, bei: [30, 0] });
    expect(stelleAuf(teile, [104, 20], 8)).toEqual({ teil: 0, vor: 2, bei: [100, 20] });
    expect(stelleAuf(teile, [494, 150], 8)).toEqual({ teil: 1, vor: 1, bei: [500, 150] });
    // zu weit weg, auch in der Lücke zwischen den Teilen
    expect([stelleAuf(teile, [30, 9], 8), stelleAuf(teile, [300, 0], 8)]).toEqual([null, null]);
  });
  it('Orte rasten am nächsten Linienpunkt ein, nicht dazwischen', () => {
    const wege = [{ teile: [[[0, 0], [100, 0]], [[104, 0], [300, 50]]] as [number, number][][] }];
    expect([knotenBei(wege, [101, 3], 10), knotenBei(wege, [103, 0], 10), knotenBei(wege, [50, 0], 10), knotenBei(wege, [300, 61], 10)]).toEqual([[100, 0], [104, 0], null, null]);
  });
  it('Punkt löschen: ein Teil mit nur noch einem Punkt fällt weg, die Linie selbst bleibt mindestens zwei Punkte lang', () => {
    const teile: [number, number][][] = [[[0, 0], [100, 0], [100, 40]], [[500, 0], [500, 200]]];
    expect(ohnePunkt(teile, [100, 0])).toEqual([[[0, 0], [100, 40]], [[500, 0], [500, 200]]]);
    expect(ohnePunkt(teile, [500, 200])).toEqual([[[0, 0], [100, 0], [100, 40]]]);
    expect(ohnePunkt([[[0, 0], [100, 0]]], [0, 0])).toEqual([]);
  });
  it('Reisezeit auf halbe Tage', () => {
    expect(reisedauer(312, 25)).toBe('etwa 12,5 Tage');
    expect(reisedauer(25, 25)).toBe('etwa ein Tag');
    expect(reisedauer(5, 25)).toBe('wenige Stunden');
    expect(reisedauer(5, 0)).toBeNull();
  });
  it('Reiseart: Land mit Zone, Unbekanntes fällt auf die Vorgabe zurück, zur See zählt keine Zone', () => {
    const { tagesleistung, zonen } = reiseregeln()!, land = tagesleistung[0], see = tagesleistung.find((t) => t.see)!, zone = zonen.find((z) => z.tagesleistung_km < 0)!;
    expect(reiseErgebnis(100, { reisender: land.reisender, zone: zone.name })).toMatchObject({ amTag: Math.max(0, land.km + zone.tagesleistung_km), zone: { name: zone.name } });
    expect(reiseErgebnis(100, { reisender: 'gibt es nicht', zone: 'auch nicht' })).toMatchObject({ art: land, zone: null, amTag: land.km });
    expect(reiseErgebnis(100, { reisender: see.reisender, zone: zone.name, gewaltmarsch: true })).toMatchObject({ zone: null, amTag: see.km, text: see.reisender });
    expect(reiseErgebnis(100, { reisender: land.reisender, zone: '', gewaltmarsch: true, abzug: 5 })).toMatchObject({ amTag: (land.km - 5) * 1.5, text: `${land.reisender}, Gewaltmarsch, schlechte Umstände −5 km` });
    expect(reiseErgebnis(120, { reisender: 'Luftschiff', zone: '', km: 60 })).toMatchObject({ amTag: 60, dauer: 'etwa 2 Tage', text: 'Luftschiff' });
    expect(ergebnisText(reiseErgebnis(10, { reisender: '', zone: '', km: 5, abzug: 9 })!)).toBe('so nicht zu schaffen');
  });
});

describe('Zeichen, Signaturen, Datei', () => {
  it('genug verschiedene Zeichen in denselben Farben wie auf dem Spielbrett', () => {
    expect(FARBEN).toHaveLength(5);
    expect(ZEICHEN.length).toBeGreaterThanOrEqual(24);
    expect(new Set(ZEICHEN.map((z) => z.name)).size).toBe(ZEICHEN.length);
  });
  it('jede Signatur hat eine dunkle Kontur und einen Strich in ihrer Farbe', () => {
    for (const s of SIGNATUREN) { const x = striche(s.id, 'mittel'); expect(x[0].rand).toBe(true); expect(x.some((y) => !y.rand)).toBe(true); }
  });
  it('Dateiname ohne Sonderzeichen', () => { expect(dateiname('Küste & Hügel / Süd')).toBe('Karte_Küste_Hügel_Süd.json'); expect(dateiname('???')).toBe('Karte_ohne_Namen.json'); });
  it('fremde und beschädigte Dateien werden verständlich abgelehnt', async () => {
    await expect(ausText('{')).rejects.toThrow('keine gültige');
    await expect(ausText('{"characterName":"x"}')).rejects.toThrow('keine Karte');
    await expect(ausText(JSON.stringify({ format: 'focus-karte', version: 99 }))).rejects.toThrow('neueren Fassung');
    await expect(ausText(JSON.stringify({ format: 'focus-karte', version: 1, karte: LEER }))).rejects.toThrow('Kartenbild fehlt');
  });
  it('Bildtyp nach Inhalt, nicht nach Endung', () => {
    expect(bildtyp(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe('image/png');
    expect(bildtyp(new TextEncoder().encode('<svg xmlns=""></svg>'))).toBeNull();
  });
});

describe('Kartenrunde über den Vermittlungsdienst', () => {
  const zeiten = { ...ZEITEN }, uebertragung = { ...UEBERTRAGUNG };
  let runden: Kartenrunde[] = [];
  let werk: Werkstatt, karte: Karte, roh: Uint8Array;
  /** `leer`: Browser, der das Kartenbild noch nicht hat (sonst teilen sich in diesem Test alle ein Lager) */
  const faecher = new Map<Kartenrunde, Map<string, Uint8Array>>();
  const runde = (w = new Werkstatt(), leer = false) => {
    const fach = new Map<string, Uint8Array>();
    const r = new Kartenrunde(['eins', 'zwei'], w, leer
      ? { holen: async (hash) => { const daten = fach.get(hash); return daten ? { hash, typ: 'image/png', daten } : null; }, speichern: async (b) => { fach.set(b.hash, b.daten); return true; }, pruefen: async () => {} }
      : { holen: bildHolen, speichern: bildSpeichern, pruefen: async () => {} });
    faecher.set(r, fach); runden.push(r); return r;
  };
  const bis = (p: () => boolean | undefined) => vi.waitFor(() => { if (!p()) throw new Error('noch nicht'); }, { timeout: 8000, interval: 10 });
  beforeEach(async () => {
    localStorage.clear(); sessionStorage.clear();
    dienste.clear(); dienste.set('eins', new Hilfsdienst()); dienste.set('zwei', new Hilfsdienst());
    vi.stubGlobal('WebSocket', FalscherSocket);
    Object.assign(ZEITEN, { suche: 2000, antwort: 500, vorsprung: 200, nachschlag: 120, takt: 40, nochmal: 150, standAlle: 400, pause: [30] });
    Object.assign(UEBERTRAGUNG, { abstand: 2, nachfragen: 120, inhaltNach: 10, inhaltNochmal: 80, schritteLang: 300, textstueck: 700, block: 20_000 });
    roh = new Uint8Array(130_000).map((_, i) => (i * 31) % 251);
    roh.set([Math.random() * 255, Math.random() * 255, Math.random() * 255]);
    const hash = await fingerabdruck(roh);
    karte = { ...LEER, id: `karte${Math.random().toString(16).slice(2, 10)}`, bild: { ...BILD, hash, bytes: roh.length } };
    werk = new Werkstatt();
    await bildSpeichern({ hash, typ: 'image/png', daten: roh });
    await karteSpeichern(karte);
    await werk.oeffne(karte.id);
  });
  afterEach(() => { runden.forEach((r) => r.trenne()); runden = []; Object.assign(ZEITEN, zeiten); Object.assign(UEBERTRAGUNG, uebertragung); vi.unstubAllGlobals(); });

  const eroeffnet = async (ohneBild = false) => {
    const host = runde(werk);
    await host.teile(karte, 'Johann');
    const { code } = host.lies();
    const mira = runde(undefined, ohneBild), tarek = runde(undefined, ohneBild);
    await mira.trittBei(code, 'Mira');
    localStorage.removeItem('fokus_kartograph');
    await tarek.trittBei(code, 'Tarek');
    await bis(() => host.lies().spieler.length === 3 && [mira, tarek].every((r) => r.lies().karte.id === karte.id));
    return { host, mira, tarek, code };
  };
  const namen = (r: Kartenrunde) => r.lies().karte.orte.map((o) => o.name).sort();

  it('alle sehen dieselbe Karte, Änderungen kommen bei allen an und beim Host in den Speicher', async () => {
    const { host, mira, tarek } = await eroeffnet();
    expect(mira.fuehreAus({ art: 'ort', ort: ort('ortmira1', { name: 'Miras Lager' }) })).toBe(true);
    expect(namen(mira)).toEqual(['Miras Lager']);
    host.fuehreAus({ art: 'ort', ort: ort('orthost1', { name: 'Hauptstadt' }) });
    host.fuehreAus({ art: 'massstab', massstab: { kmJePixel: 0.5, einheit: 'km' } });
    await bis(() => [host, mira, tarek].every((r) => namen(r).join() === 'Hauptstadt,Miras Lager' && r.lies().karte.massstab?.kmJePixel === 0.5));
    expect(tarek.fuehreAus({ art: 'loesche', id: 'ortmira1' })).toBe(false);
    expect(host.fuehreAus({ art: 'loesche', id: 'ortmira1' })).toBe(true);
    await bis(() => namen(mira).join() === 'Hauptstadt' && namen(tarek).join() === 'Hauptstadt');
    expect(mira.lies().karte).toEqual(host.lies().karte);
    await werk.sichern();
    expect((await karteHolen(karte.id))?.orte.map((o) => o.name)).toEqual(['Hauptstadt']);
    const gesehen = [...dienste.values()].flatMap((d) => d.mitschnitt).map((m) => m.thema + new TextDecoder().decode(m.inhalt)).join('');
    for (const klar of ['Mira', 'Hauptstadt', 'Nordk', host.lies().code]) expect(gesehen).not.toContain(klar);
  }, 20_000);

  it('großer Inhalt kommt in Stücken an', async () => {
    for (let i = 0; i < 40; i++) werk.fuehreAus({ art: 'ort', ort: ort(`ort${String(i).padStart(5, '0')}`, { beschreibung: 'x'.repeat(200) }) });
    karte = werk.lies().offen!;
    const { mira } = await eroeffnet();
    expect(mira.lies().karte.orte).toHaveLength(40);
  }, 20_000);

  it('Kartenbild: Blöcke, verlorene werden nachgefordert; danach hört niemand mehr auf dem Bildkanal', async () => {
    let bloecke = 0;
    for (const d of dienste.values()) { const v = d.verteile.bind(d); d.verteile = (t, i) => { if (t.endsWith('/bild') && ++bloecke <= 3) return; v(t, i); }; }
    const { host, mira, tarek } = await eroeffnet(true);
    await bis(() => [mira, tarek].every((r) => faecher.get(r)!.size === 1 && r.lies().bildfortschritt === null));
    expect(faecher.get(mira)!.get(karte.bild!.hash)).toEqual(roh);
    // 130 000 Bytes in Blöcken zu 20 000: sieben, drei davon verloren
    expect(bloecke).toBeGreaterThanOrEqual(10);
    await bis(() => [...dienste.values()].every((d) => [...d.verbindungen].every((v) => ![...v.themen].some((t) => t.endsWith('/bild')))));
    // wer es schon hat, bekommt es nicht noch einmal
    const vorher = bloecke;
    mira.verlasse();
    await mira.trittBei(host.lies().code, 'Mira');
    await bis(() => mira.lies().karte.id === karte.id);
    await new Promise((r) => { setTimeout(r, 300); });
    expect(bloecke).toBe(vorher);
  }, 20_000);

  it('Host wechselt die Karte: alle wechseln mit, Angefangenes landet nicht auf der falschen', async () => {
    const { host, mira, tarek } = await eroeffnet();
    const zwei: Karte = { ...karte, id: 'karte0zwei', name: 'Stadtplan', orte: [ort('stadttor')] };
    await karteSpeichern(zwei);
    host.wechsle(zwei);
    await bis(() => mira.lies().karte.name === 'Stadtplan');
    expect(namen(mira)).toEqual(['stadttor']);
    (tarek as unknown as { sendeAnHost(x: unknown): void }).sendeAnHost({ t: 'aktion', von: tarek.lies().ich!.id, nr: Date.now() + 9, karte: karte.id, aktion: { art: 'ort', ort: ort('verirrt1') } });
    mira.fuehreAus({ art: 'ort', ort: ort('danach01') });
    await bis(() => namen(host).includes('danach01'));
    expect(namen(host)).not.toContain('verirrt1');
  }, 20_000);

  it('verlorene Nachrichten: der Rückstand wird aufgeholt', async () => {
    const { host, mira, tarek } = await eroeffnet();
    const d = [...dienste.values()].find((x) => x.verbindungen.size >= 3)!;
    const verteile = d.verteile.bind(d);
    let aus = true;
    d.verteile = (t, i) => { if (aus && t.endsWith('/alle')) return; verteile(t, i); };
    for (let i = 0; i < 5; i++) host.fuehreAus({ art: 'ort', ort: ort(`ort0000${i}`) });
    // länger weg, als der Host die einzelnen Schritte mitschickt
    await new Promise((r) => { setTimeout(r, 500); });
    aus = false;
    await bis(() => namen(mira).length === 5 && namen(tarek).length === 5);
    expect(mira.lies().karte).toEqual(host.lies().karte);
  }, 20_000);

  it('Host lädt neu: Runde und Karte sind wieder da', async () => {
    const { host, mira } = await eroeffnet();
    const { code, ich } = host.lies();
    host.fuehreAus({ art: 'ort', ort: ort('orthost1') });
    await werk.sichern();
    localStorage.setItem('fokus_kartograph', JSON.stringify({ host: { code, id: ich!.id, name: 'Johann', schluesselpaar: schluesselpaarVon(host), karte: karte.id } }));
    host.trenne();
    const wieder = runde(new Werkstatt());
    await wieder.setzeFort('host');
    expect(namen(wieder)).toEqual(['orthost1']);
    wieder.fuehreAus({ art: 'ort', ort: ort('orthost2') });
    await bis(() => mira.lies().phase === 'laeuft' && namen(mira).length === 2);
  }, 20_000);

  it('Zeigen ist bei allen kurz zu sehen', async () => {
    Object.assign(UEBERTRAGUNG, { zeigen: 300 });
    const { host, mira, tarek } = await eroeffnet();
    mira.zeigeAuf(500, 400);
    await bis(() => tarek.lies().zeigt.length === 1 && host.lies().zeigt.length === 1);
    expect(tarek.lies().zeigt[0]).toMatchObject({ x: 500, y: 400, name: 'Mira' });
    await bis(() => tarek.lies().zeigt.length === 0);
  }, 20_000);

  it('Pingen: jeder kann jeden Ort bei allen pulsieren lassen, auch einen fremden', async () => {
    Object.assign(UEBERTRAGUNG, { zeigen: 300 });
    const { host, mira, tarek } = await eroeffnet();
    host.fuehreAus({ art: 'ort', ort: ort('burg0001', { name: 'Burg', x: 321.4, y: 87.6 }) });
    await bis(() => [mira, tarek].every((r) => r.lies().karte.orte.length === 1));
    mira.pinge('burg0001');
    await bis(() => tarek.lies().zeigt.length === 1 && host.lies().zeigt.length === 1);
    // genau auf dem Ort, nicht auf gerundeten Koordinaten
    expect(tarek.lies().zeigt[0]).toMatchObject({ ort: 'burg0001', x: 321.4, y: 87.6, name: 'Mira' });
    expect(mira.lies().zeigt[0]).toMatchObject({ ort: 'burg0001', ich: true });
    mira.pinge('burg0001');
    expect(mira.lies().zeigt).toHaveLength(1);
    mira.pinge('gibtsnicht');
    expect(mira.lies().zeigt).toHaveLength(1);
    await bis(() => [host, mira, tarek].every((r) => r.lies().zeigt.length === 0));
  }, 20_000);

  it('Geiststift: alle sehen den Strich wachsen und verblassen, nichts bleibt; niemand ändert den eines anderen', async () => {
    const { host, mira, tarek } = await eroeffnet();
    const strich = (r: Kartenrunde) => Object.values(r.lies().geister)[0];
    mira.zeigeGeist('strich01', { farbe: 'saphir', p: [10, 20, 30, 40.5] });
    await bis(() => !!strich(tarek) && !!strich(host));
    expect(strich(tarek)).toEqual({ von: mira.lies().ich!.id, name: 'Mira', farbe: 'saphir', p: [10, 20, 30, 40.5] });
    // nur das Neue geht hinaus
    mira.zeigeGeist('strich01', { farbe: 'saphir', p: [10, 20, 30, 40.5, 50, 60] }, 4);
    await bis(() => strich(tarek).p.length === 6);
    tarek.zeigeGeist('strich01', { farbe: 'rubin', p: [1, 1, 2, 2] });
    tarek.zeigeGeist('strich01', null);
    await new Promise((r) => setTimeout(r, 120));
    expect(strich(host)).toMatchObject({ name: 'Mira', p: [10, 20, 30, 40.5, 50, 60] });
    mira.zeigeGeist('strich01', { farbe: 'saphir', p: [10, 20, 30, 40.5, 50, 60], ende: true }, 6);
    expect(strich(mira)).toMatchObject({ name: '', ende: true });
    await bis(() => strich(tarek).ende === true);
    await bis(() => [host, mira, tarek].every((r) => !strich(r)));
    // abgebrochen: gleich weg; Unsinn kommt nicht an
    mira.zeigeGeist('strich02', { farbe: 'kreide', p: [1, 2] });
    await bis(() => !!strich(host));
    mira.zeigeGeist('strich02', null);
    await bis(() => !strich(host));
    mira.zeigeGeist('strich03', { farbe: 'kreide', p: [1, NaN] });
    mira.zeigeGeist('strich04', { farbe: 'grau' as 'kreide', p: [1, 2] });
    await new Promise((r) => setTimeout(r, 120));
    expect(strich(host)).toBeUndefined();
  }, 20_000);

  it('Code des Spielbretts öffnet keine Kartenrunde', async () => {
    const { Runde } = await import('../../spielbrett/runde');
    const brett = new Runde(['eins', 'zwei']);
    await brett.hoste('Johann');
    const gast = runde();
    await gast.trittBei(brett.lies().code, 'Mira');
    expect(gast.lies()).toMatchObject({ phase: 'aus' });
    expect(gast.lies().hinweis).toContain('Spielbrett');
    brett.trenne();
  }, 20_000);

  it('gelöschte Karte: die alte Runde lässt sich nicht fortsetzen, statt eine leere zu zeigen', async () => {
    localStorage.setItem('fokus_kartograph', JSON.stringify({ host: { code: 'ABCD-2345', id: 'aaaaaaaa', name: 'Johann', karte: 'gibtsnicht' } }));
    const r = runde(new Werkstatt());
    await r.setzeFort('host');
    expect(r.lies()).toMatchObject({ phase: 'aus' });
    expect(r.lies().hinweis).toContain('nicht mehr vorhanden');
  });
});

describe('Lager ohne IndexedDB', () => {
  it('Karten bleiben bis zum Neuladen, Liste mit Anzahl', async () => {
    const k = { ...LEER, id: 'karte0lag', orte: [ort('ort00001')] };
    expect(await karteSpeichern(k, null)).toBe(false);
    expect((await kartenliste()).find((x) => x.id === k.id)).toMatchObject({ name: 'Nordküste', orte: 1, wege: 0 });
    expect(await bildHolen('0'.repeat(64))).toBeNull();
  });
});
