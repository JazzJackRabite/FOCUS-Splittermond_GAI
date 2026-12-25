/** Meisterschaften, die Rechenwerte des Werkzeugs ändern (GRW S. 95–137, 201–216), und die übrigen Befunde des Testkampfs mit fünf Helden. */
import React from 'react';
import { act, render, renderHook, screen } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { basisAusDateien } from './hilfen';
import { Katalog } from '../katalog';
import { setzeAktivenKatalog } from '../bruecke';
import {
  ersteReichweiteFrei, fallschadenWeniger, lichtBesser, manoeverZusaetze,
  abwehrBewaffnet, abwehrErfolgsgrade, andereWesenEntfaellt, fernkampfReichweiteFaktor, gelernteMeisterschaften, getuemmelBeiZauber, heilerWerte, heilzauberPlus, reichweiteFaktor,
  reichweiteMal, reiseProzent, sammelWerte, vollerSchadenBei, waffenlosEchterSchaden, wassermalusGesenkt, zauberschadenPlus, zauberWundabzugStufen,
} from '../meisterschaftswerte';
import { anwendung, einstellungen, einstellungVerbessert, ergebnisWert, sprungSchwierigkeit, zielFpFuer } from '../anwendungen';
import { sterbeIntervall } from '../heilkunde';
import { wirksameLichtstufe } from '../kampflage';
import { aktiveAbwehrRegel } from '../abwehr';
import { zutatenRegeln } from '../handwerk';
import { tagesleistung } from '../reisen';
import { kostenAnwenden, situativeBoni, wirkungenDesCharakters } from '../wirkungen';
import { getMasteryDetails } from '../../utils/gameResourceManager';
import { alsMeisterschaften, festeSchwierigkeiten, kreaturMeisterschaften, mitWaffe, waffenFertigkeit, wundabzugDurchMeisterschaften } from '../kreaturmeisterschaften';
import { getAvailableCombatManeuvers } from '../../utils/combatRules';
import { useCharacterState } from '../../hooks/useCharacterState';
import { calculateCharacter } from '../../utils/characterCalculations';
import { MasteryModal } from '../../components/modals/MasteryModal';
import type { Mastery } from '../../types';

const b = basisAusDateien(); const K = new Katalog(b.manifest, [b.basis]);
beforeAll(() => setzeAktivenKatalog(K, false));
afterAll(() => setzeAktivenKatalog(null, false));

const m = (name: string): Mastery => ({ id: name, name, tier: 1, cost: 0, isFree: true, isCreationBonus: false, source: 'GRW' });
const held = (masteries: Record<string, string[]>) => ({ race: 'Mensch', strengthsList: [], weaknessesList: [], resourcesList: [], spellsList: [],
  masteries: Object.fromEntries(Object.entries(masteries).map(([f, l]) => [f, l.map(m)])) });
const ms = (masteries: Record<string, string[]>) => gelernteMeisterschaften(held(masteries), K);
/** Name der Meisterschaft, die ein Feld im Paket trägt (statt des Namens im Test) */
const mitFeld = (feld: string, wert?: string): string => K.nachTyp('meisterschaft').find((e) => {
  const d = (e.daten.strukturiert as Record<string, unknown> | undefined)?.[feld];
  return d !== undefined && (wert === undefined || JSON.stringify(d).includes(wert));
})!.name;
const id = (x: string) => `grw:meisterschaft:${x}`;

describe('Zauber', () => {
  it('Schaden: +1 nur für Zauber der Schule mit dem Typus Schaden', () => {
    const l = ms({ Feuermagie: ['Flammenherz (S1)'], Kampfmagie: ['Herz des Zerstörers (S1)'] });
    expect(zauberschadenPlus(l, 'Feuermagie', ['Schaden'], K)).toEqual({ wert: 1, quellen: ['Flammenherz'] });
    expect(zauberschadenPlus(l, 'Feuermagie', ['Elementarkontrolle'], K).wert).toBe(0);
    expect(zauberschadenPlus(l, 'Windmagie', ['Schaden'], K).wert).toBe(0);
    expect(zauberschadenPlus(l, 'Kampfmagie', ['Schaden'], K).wert).toBe(1);
  });
  it('Reichweite verdoppelt, Kampfgetümmel ohne Malus, Wundabzug eine Stufe weniger, Heilzauber +3', () => {
    const l = ms({ Kampfmagie: ['Fernzauberer (S1)', 'Gezielte Zauber (S1)', 'Stählerne Konzentration (S2)'], Heilungsmagie: ['Gesunder Geist in gesundem Körper (S3)'] });
    expect(reichweiteFaktor(l, 'Kampfmagie', K)).toEqual({ faktor: 2, quelle: 'Fernzauberer' });
    expect(reichweiteFaktor(l, 'Feuermagie', K).faktor).toBe(1);
    expect([reichweiteMal('10 m', 2), reichweiteMal('25 Meter', 2), reichweiteMal('Berührung', 2), reichweiteMal('10 m', 1)]).toEqual(['20 m', '50 Meter', 'Berührung', '10 m']);
    expect(getuemmelBeiZauber(l, 'Feuermagie', K)).toBe('Gezielte Zauber');
    expect(getuemmelBeiZauber([], 'Feuermagie', K)).toBeNull();
    expect(zauberWundabzugStufen(l).stufen).toBe(1);
    expect(heilzauberPlus(l, 'Heilungsmagie', K).wert).toBe(3);
    expect(heilzauberPlus(l, 'Naturmagie', K).wert).toBe(0);
    expect(fernkampfReichweiteFaktor(l).faktor).toBe(1);
  });
  it('Mindestkosten 2, wo die Meisterschaft das sagt; nie teurer als der Zauber selbst', () => {
    const k = (e: number, v: number) => ({ isChanneled: false, exhausted: e, channeled: 0, consumed: v, total: e + v, raw: '' });
    const senken = { erschoepft: -2, kanalisiert: 0, verzehrt: 0, mindestens: 2 };
    expect(kostenAnwenden(k(2, 1), [senken]).total).toBe(2);
    expect(kostenAnwenden(k(3, 1), [senken]).total).toBe(2);
    expect(kostenAnwenden(k(1, 0), [senken]).total).toBe(1);
    expect(kostenAnwenden(k(2, 1), [{ erschoepft: -2, kanalisiert: 0, verzehrt: 0 }]).total).toBe(1);
  });
});

describe('Kampf', () => {
  it('Verbessertes Umreißen: voller Schaden nur mit Handgemenge; Tödlicher Schaden; Block', () => {
    const l = ms({ Handgemenge: ['Umreißen (S1)', 'Verbessertes Umreißen (S2)', 'Tödlicher Schaden (S2)', 'Block (S1)'] });
    expect([...vollerSchadenBei(l, 'Handgemenge')]).toEqual([[id('allgemeine-nahkampfmeisterschaften:umreissen'), 'Verbessertes Umreißen']]);
    expect(vollerSchadenBei(l, 'Klingenwaffen').size).toBe(0);
    expect(waffenlosEchterSchaden(l)).toEqual(['Tödlicher Schaden']);
    expect(abwehrBewaffnet(l)).toBe('Block');
    expect(aktiveAbwehrRegel(K)?.waffenlos).toEqual({ fertigkeit: 'Handgemenge', name: 'Waffenlos', attribute: ['BEW', 'STÄ'] });
  });
  it('Antäuschen I–III nach Behinderung und Tick-Zuschlag der Ausrüstung', () => {
    const l = ms({ Akrobatik: ['Antäuschen I (S1)', 'Antäuschen II (S2)', 'Antäuschen III (S3)'] });
    const eg = (behinderung: number, ticks: number, angelegt = true) => abwehrErfolgsgrade(l, 'ausweichen', { behinderung, ticks, angelegt });
    expect(eg(0, 0, false)).toEqual({ eg: 3, quelle: 'Antäuschen III' });
    expect(eg(0, 0).eg).toBe(2);
    expect(eg(1, 0)).toEqual({ eg: 1, quelle: 'Antäuschen I' });
    expect(eg(2, 0).eg).toBe(0);
    expect(eg(0, 1).eg).toBe(0);
  });
  it('Zusatzschaden in einer Lage: anklickbar, die höhere Stufe ersetzt die niedrigere', () => {
    const ids = ['heimlichkeit:ueberraschungsangriff-i', 'heimlichkeit:ueberraschungsangriff-ii', 'schusswaffen:zielschuss', 'kampfmagie:herz-des-zerstoerers'].map(id);
    const jeId = Object.fromEntries(ids.map((x, i) => [x, [['Heimlichkeit', 'Heimlichkeit', 'Schusswaffen', 'Kampfmagie'][i]]]));
    const w = wirkungenDesCharakters(K, ids, jeId);
    const l = situativeBoni(K, w, 'angriff', 'Schusswaffen').filter((x) => x.schaden);
    expect(l.map((x) => [x.quelle, x.schaden])).toEqual([['Überraschungsangriff II', { fest: 10 }], ['Zielschuss', { wuerfel: '1W6' }]]);
    // Stufe III verweist im Buch nur auf Stufe II: gleicher Schaden, größere Entfernung
    const drei = wirkungenDesCharakters(K, [...ids, id('heimlichkeit:ueberraschungsangriff-iii')], { ...jeId, [id('heimlichkeit:ueberraschungsangriff-iii')]: ['Heimlichkeit'] });
    expect(situativeBoni(K, drei, 'angriff', 'Klingenwaffen').filter((x) => x.schaden).map((x) => [x.quelle, x.schaden, x.bedingung?.includes('30 m')])).toEqual([['Überraschungsangriff III', { fest: 10 }, true]]);
    // den festen Zauberschaden rechnet der Zauberdialog selbst
    expect(situativeBoni(K, w, 'zauber', 'Kampfmagie').filter((x) => x.schaden)).toEqual([]);
  });
});

describe('Proben mit eigenem Ablauf', () => {
  const a = (f: string, t: string, ...x: string[]) => anwendung(f, t, K, x.map(id))!;
  it('Klettern, Springen, Spuren verfolgen, Tauchen', () => {
    expect(zielFpFuer(a('Athletik', 'Klettern').probe, 15)).toBe(5);
    expect(zielFpFuer(a('Athletik', 'Klettern', 'athletik:kletteraffe').probe, 15)).toBe(3);
    expect(a('Athletik', 'Klettern', 'athletik:kletteraffe').geaendertDurch).toEqual(['Kletteraffe']);
    expect(sprungSchwierigkeit(a('Athletik', 'Springen').probe, 4, 5)).toBe(30);
    expect(sprungSchwierigkeit(a('Athletik', 'Springen', 'athletik:weitspringer').probe, 4, 5)).toBe(24);
    expect(zielFpFuer(a('Jagdkunst', 'Spuren verfolgen', 'jagdkunst:unermuedlicher-verfolger').probe, 3)).toBe(3);
    // höchste Schwelle zählt, gleich in welcher Reihenfolge gelernt
    expect(a('Schwimmen', 'Tauchen', 'schwimmen:tiefseetaucher', 'schwimmen:flusstaucher', 'schwimmen:meerestaucher').probe.fp_je?.menge).toBe(7);
    expect(a('Schwimmen', 'Tauchen', 'schwimmen:apnoe').probe.proben_plus_attribut).toBe('KON');
    expect(a('Schwimmen', 'Luft anhalten', 'schwimmen:apnoe').probe.luft).toMatchObject({ sekunden_je_kon: 90, steigung: 3 });
  });
  it('Ergebnisse: Strecke, Rationen, Verdienst, Koordinieren, Wetter', () => {
    const w = (f: string, t: string, stufe: 'Gelungen' | 'Knapp misslungen', eg: number, ...x: string[]) => ergebnisWert(a(f, t, ...x).folgen[stufe]!.find((y) => y.art === 'ergebnis')!, eg);
    expect([w('Schwimmen', 'Langstreckenschwimmen', 'Gelungen', 3), w('Schwimmen', 'Langstreckenschwimmen', 'Gelungen', 3, 'schwimmen:langstreckenschwimmer')]).toEqual([6, 12]);
    expect(w('Schwimmen', 'Langstreckenschwimmen', 'Knapp misslungen', 0, 'schwimmen:langstreckenschwimmer')).toBe(1);
    expect([w('Jagdkunst', 'Nahrungssuche (Jagd)', 'Gelungen', 2), w('Jagdkunst', 'Nahrungssuche (Jagd)', 'Gelungen', 2, 'jagdkunst:effizienter-jaeger')]).toEqual([2, 3]);
    expect(a('Jagdkunst', 'Nahrungssuche (Jagd)', 'jagdkunst:schneller-jaeger').probe.dauer).toBe('1 Stunde');
    expect(a('Darbietung', 'Aufführung', 'darbietung:publikumsliebling').folgen.Gelungen!.find((y) => y.einheit === 'Kupfermünzen')?.faktor).toBe(2);
    expect([w('Anführen', 'Koordinieren', 'Gelungen', 1), w('Anführen', 'Koordinieren', 'Gelungen', 1, 'anfuehren:koordinator')]).toEqual([1, 2]);
    expect([w('Überleben', 'Wettervorhersage', 'Gelungen', 3), w('Überleben', 'Wettervorhersage', 'Gelungen', 3, 'ueberleben:meteorologe')]).toEqual([2, 5]);
    // ohne Meisterschaft bleibt das Paket unverändert
    expect(a('Athletik', 'Klettern').probe.fp_je?.menge).toBe(3);
  });
});

describe('Heilkunde, Wasser, Reise, Suche', () => {
  it('Heiler: 3 Schaden weniger, Ruhephase +2 je Meisterschaft, kein Zuschlag für andere Wesen', () => {
    const h = heilerWerte(ms({ Heilkunde: ['Heilungsgeschick (S1)', 'Heilung fördern (S2)', 'Tierarzt (S2)'], Heilungsmagie: ['Heilung fördern (S2)'] }));
    expect([h.schadenWeniger.wert, h.ruhephasePlus.wert]).toEqual([3, 4]);
    expect([andereWesenEntfaellt(h, ['Tier']), andereWesenEntfaellt(h, ['Monster'])]).toEqual(['Tierarzt', null]);
    expect(andereWesenEntfaellt(heilerWerte(ms({ Heilkunde: [`${mitFeld('andere_wesen_ignorieren', 'alle')} (S3)`] })), ['Monster'])).toBe(mitFeld('andere_wesen_ignorieren', 'alle'));
  });
  it('Wasser: Arbeit und Kampf getrennt, halbiert bzw. ohne Malus', () => {
    const l = ms({ Schwimmen: ['Arbeit unter Wasser (S1)', 'Kampf unter Wasser (S2)'] });
    expect(wassermalusGesenkt(-6, 'unter_wasser', 'probe', l)).toEqual({ malus: -3, quelle: 'Arbeit unter Wasser' });
    expect(wassermalusGesenkt(-3, 'huefthoch', 'angriff', l)).toEqual({ malus: 0, quelle: 'Kampf unter Wasser' });
    expect(wassermalusGesenkt(-6, 'unter_wasser', 'angriff', ms({ Schwimmen: ['Arbeit unter Wasser (S1)'] }))).toEqual({ malus: -6, quelle: null });
  });
  it('Reise +20 %, Suche in einer Stunde, Kräuter dreimal so lange haltbar, halbe Qualität bei Zutaten', () => {
    const l = ms({ Überleben: ['Wildnisläufer (S1)'], Naturkunde: ['Schneller Sammler (S2)', 'Konservierung (S1)', 'Kräuterhexe (S3)', `${mitFeld('sammelwerte', 'zutaten_qualitaet_teiler')} (S1)`] });
    expect(reiseProzent(l).wert).toBe(20);
    const g = { reisender: 'zu Fuß', km: 30 } as never;
    expect([tagesleistung(g, null, {}, K), tagesleistung(g, null, { prozent: 20 }, K)]).toEqual([30, 36]);
    expect(sammelWerte(l, 'Naturkunde')).toMatchObject({ stunden: 1, haltbarFaktor: 3, wirkungProzent: 50, qualitaetTeiler: 2 });
    expect(sammelWerte(l, 'Jagdkunst').quellen).toEqual([]);
    const voll = zutatenRegeln(4, K)!; const halb = zutatenRegeln(4, K, null, 2)!; const zwei = zutatenRegeln(2, K)!;
    expect([halb.schwierigkeit, halb.zielFp]).toEqual([zwei.schwierigkeit, zwei.zielFp]);
    expect(halb.schwierigkeit).toBeLessThan(voll.schwierigkeit);
  });
});

describe('Stärken', () => {
  it('Zäh verdoppelt die Zeit bis zum Verlust einer Gesundheitsstufe; Erwählter hebt die Einstellung nur beim passenden Typus', () => {
    expect([1, 2, 3].map((n) => sterbeIntervall(n, K, 2)!.text)).toEqual(['2 Tage', '2 Stunden', '30 Ticks']);
    expect(sterbeIntervall(2, K)!.text).toBe('1 Stunde');
    const zaeh = K.nachTyp('staerke').find((e) => e.id === 'grw:staerke:zaeh')!; expect(zaeh.daten.strukturiert.sterbend_zeit_faktor).toBe(2);
    const erw = K.nachTyp('staerke').find((e) => e.daten.strukturiert?.einstellung_besser_typus)!; const st = einstellungen(K).map((e) => e.name);
    expect(einstellungVerbessert(st[1], 'Diplomatie', [erw.id], K)).toEqual({ stufe: st[1], quellen: [] });
    expect(einstellungVerbessert(st[1], 'Diplomatie', [erw.id], K, true)).toEqual({ stufe: st[3], quellen: [erw.name] });
  });
});

describe('Weitere Meisterschaften, die der Editor bisher nur als Text kannte', () => {
  it('Manöver-Zusätze, Starker Wurfarm, Abrollen, Nachtsicht', () => {
    const l = ms({ Stangenwaffen: ['Sturmlauf (S2)'], Wurfwaffen: ['Starker Wurfarm (S1)'], Akrobatik: ['Abrollen (S1)'], Schattenmagie: ['Nachtsicht (S3)'] });
    const vor = id('allgemeine-nahkampfmeisterschaften:vorstuermen');
    expect(manoeverZusaetze(l, vor, 'Stangenwaffen').map((x) => x.name)).toEqual(['Sturmlauf']);
    expect(manoeverZusaetze(l, vor, 'Klingenwaffen')).toEqual([]);
    expect([ersteReichweiteFrei(l, 'Wurfwaffen'), ersteReichweiteFrei(l, 'Schusswaffen')]).toEqual(['Starker Wurfarm', null]);
    expect([fallschadenWeniger(l).wert, lichtBesser(l).wert]).toEqual([1, 2]);
    // Finsternis (Stufe 5): Dämmersicht hilft nicht, Nachtsicht schon
    expect(wirksameLichtstufe({ licht: 5 }, K, { stufen: 2, nichtAbStufe: 5 })!.stufe).toBe(5);
    expect(wirksameLichtstufe({ licht: 5 }, K, { stufen: 2, nichtAbStufe: 5, immer: 2 })!.stufe).toBe(3);
    expect(wirksameLichtstufe({ licht: 4 }, K, { stufen: 2, nichtAbStufe: 5, immer: 2 })!.stufe).toBe(wirksameLichtstufe({ licht: 1 }, K)!.stufe);
  });
});

describe('Großmeister einer profanen Fertigkeit', () => {
  it('Text und Seite aus der Regel S. 92, bei Magieschulen S. 201', () => {
    const p = getMasteryDetails('Zähigkeit', 'Großmeister (S4)'); const z = getMasteryDetails('Feuermagie', 'Großmeister (S4)');
    expect(p.page).toBe(92); expect(p.desc).toContain('Bei jeder Probe in dieser Fertigkeit'); expect(p.desc).not.toMatch(/^Großmeister:/);
    expect(z.page).toBe(201); expect(z.desc).toContain('in dieser Magieschule');
  });
});

describe('Meisterschaften von Kreaturen beim Angriff (GRW S. 161, 263)', () => {
  const kreatur = (name: string) => K.nachTyp('kreatur').find((e) => e.name === name)!;
  it('der Text des Wertekastens ergibt dieselben Meisterschaften wie die Verweise des Pakets', () => {
    let n = 0;
    for (const e of K.nachTyp('kreatur')) {
      const soll = ((e.daten.meisterschaften_refs ?? []) as { id: string }[]).map((r) => r.id).filter((x) => K.get(x)?.typ === 'meisterschaft');
      const ist = new Set(kreaturMeisterschaften((e.daten.felder as { meisterschaften?: string } | undefined)?.meisterschaften, K).map((x) => x.id));
      for (const x of soll) { n++; expect(ist.has(x), `${e.name}: ${x}`).toBe(true); }
    }
    expect(n).toBeGreaterThan(60);
  });
  it('Bär: Umreißen gegen feste Schwierigkeit 20, Vorstürmen mit halber Geschwindigkeit', () => {
    const l = kreaturMeisterschaften(kreatur('Bär').daten.felder.meisterschaften, K);
    expect(l.map((x) => [x.fertigkeit, x.name, x.zusatz])).toEqual([['Handgemenge', 'Umreißen', 'Schwierigkeit 20'], ['Handgemenge', 'Vorstürmen', undefined]]);
    expect(festeSchwierigkeiten(l)).toEqual({ [id('allgemeine-nahkampfmeisterschaften:umreissen')]: 20 });
    expect(waffenFertigkeit('Körper', false, K)).toBe('Handgemenge');
    const m = getAvailableCombatManeuvers(alsMeisterschaften(l), 'Handgemenge', 'Nahkampf', { GSW: 12 }, K).filter((x) => x.type === 'mastery');
    expect(m.map((x) => [x.name, x.gegenprobeBasis, x.fixedExtraDamage])).toEqual([['Umreißen', 15, undefined], ['Vorstürmen', undefined, 6]]);
  });
  it('Waffen des Regelwerks nach Namen; Zusatz nennt andere Waffe: gilt mit dieser nicht', () => {
    expect([waffenFertigkeit('Säbel', false, K), waffenFertigkeit('Langbogen', true, K), waffenFertigkeit('Feuerodem', true, K)]).toEqual(['Klingenwaffen', 'Schusswaffen', undefined]);
    const l = kreaturMeisterschaften('Handgemenge (I: Umklammern [Klauen]; II: Rundumschlag [Biss, Schwanz]), Zähigkeit (II: Schmerzwiderstand I, III: Schmerzwiderstand II*)', K);
    expect(mitWaffe(l, 'Klauen', ['Klauen', 'Biss', 'Schwanz']).map((x) => x.name)).toEqual(['Umklammern', 'Schmerzwiderstand I', 'Schmerzwiderstand II']);
    expect(mitWaffe(l, 'Biss', ['Klauen', 'Biss', 'Schwanz']).map((x) => x.name)).toEqual(['Rundumschlag', 'Schmerzwiderstand I', 'Schmerzwiderstand II']);
    expect(wundabzugDurchMeisterschaften(l, K)).toEqual({ wert: 2, quellen: ['Schmerzwiderstand I', 'Schmerzwiderstand II'] });
  });
});

describe('Steigerung', () => {
  it('neuer Heldengrad: der Splitterpunkt kommt gleich zum aktuellen Vorrat, Rückgängig nimmt ihn wieder', () => {
    localStorage.clear();
    const { result } = renderHook(() => useCharacterState());
    const tu = (a: unknown) => act(() => result.current.dispatch(a as never));
    const sp = () => result.current.state.playState.splitterPoints;
    tu({ type: 'SET_MODE', payload: 'xp' }); tu({ type: 'SET_XP_TOTAL', payload: 200 });
    tu({ type: 'PLAY_RESET', payload: { maxLP: calculateCharacter(result.current.state).maxLP, maxFocus: 8, maxSplitter: 2 } }); // einer von dreien ist verbraucht
    expect([sp(), calculateCharacter(result.current.state).splinterPoints]).toEqual([2, 3]);
    let n = 0;
    while (calculateCharacter(result.current.state).splinterPoints === 3 && n++ < 12) tu({ type: 'MOD_ATTR_XP', payload: { key: ['AUS', 'BEW', 'INT', 'KON', 'MYS', 'STA', 'VER', 'WIL'][n - 1], delta: 1 } });
    expect(calculateCharacter(result.current.state).splinterPoints).toBe(4);
    expect(sp()).toBe(3);
    tu({ type: 'UNDO_LAST_ADVANCEMENT' });
    expect([sp(), calculateCharacter(result.current.state).splinterPoints]).toEqual([2, 3]);
  });
  it('freie Meisterschaft trotz fehlender Voraussetzung nur mit dem Platz genau dieser Schwelle', () => {
    // Alchemie, Großmeister schon gelernt: auf Schwelle 4 bleibt nur eine Meisterschaft mit unerfüllter Voraussetzung (GRW S. 92)
    const gm = [{ name: 'Großmeister (S4)' }] as never[];
    const gesperrt = (frei: number[]) => {
      const r = render(<MasteryModal skillName="Alchemie" skillVal={15} currentFreeTiers={frei} onClose={() => {}} onAdd={() => {}} existingMasteries={gm} allCharacterMasteries={gm} skills={{ Alchemie: 15 }} />);
      const o = (screen.getAllByRole('option') as HTMLOptionElement[]).find((x) => /\(S4\)/.test(x.textContent ?? '') && !/Großmeister/.test(x.textContent ?? ''))!; const d = o.disabled; r.unmount(); return d;
    };
    expect([gesperrt([1, 2, 3]), gesperrt([1, 2, 3, 4])]).toEqual([false, true]);
  });
});
