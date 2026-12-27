/** Kampf zu Pferd: Rüstung, Schild, Angriff, Abwehr, Bewegung und die Probe, um im Sattel zu bleiben. Namen und Zahlen der Einträge sind erfunden. */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { basisAusDateien } from '../regelwerk/__tests__/hilfen';
import { setzeAktivenKatalog } from '../regelwerk/bruecke';
import { Katalog } from '../regelwerk/katalog';
import type { RegelPaket } from '../regelwerk/typen';
import { angriffZuPferd, aufsitzen, ausweichenZuPferd, bewegungZuPferd, fertigkeitZuPferd, gswBeimVorstuermen, manoeverZuPferd, tierfuehrungZuPferd, waffeGesperrt } from '../regelwerk/beritten';
import { gelernteMeisterschaften } from '../regelwerk/meisterschaftswerte';
import { loesen } from '../regelwerk/kampfhandlungen';
import { Reiten } from '../components/play/Reiten';
import { CharacterContext } from '../context/CharacterContext';
import { baseCharacterReducer, DEFAULT_STATE } from '../hooks/useCharacterState';
import { calculateCharacter } from '../utils/characterCalculations';
import type { CharacterState } from '../types';

const b = basisAusDateien();
const T = 'testbuch', R = 'bestien:regel:regeln:', TF = 'grw:fertigkeit:tierfuehrung', V = 'grw:meisterschaft:allgemeine-nahkampfmeisterschaften:vorstuermen';
const e = (id: string, typ: string, name: string, daten: object) => ({ id, typ, aktion: 'neu', name, quelle: { paket: T, buch_seiten: [7] }, daten });
const ms = (id: string, name: string, fertigkeit: string, fertigkeit_name: string, beritten: object) => e(`${T}:meisterschaft:${id}`, 'meisterschaft', name, { fertigkeit, fertigkeit_name, schwelle: 1, beschreibung: 'x', strukturiert: { beritten } });
const EINTRAEGE = [
  e(`${T}:merkmal:a`, 'merkmal', 'Sattelpanzer', { beschreibung: 'x', merkmal_wirkung: { behinderung_weniger: 2, sattel: 2, bedingung: 'beritten' } }),
  e(`${T}:merkmal:b`, 'merkmal', 'Sattelschild', { beschreibung: 'x', merkmal_wirkung: { vtd: 1, behinderung_weniger: 1, bedingung: 'beritten' } }),
  ms('halb', 'Halbe Last', 'grw:fertigkeit:athletik', 'Athletik', { behinderung_ruestung_faktor: 0.5 }),
  ms('schuss', 'Ruhige Hand', 'grw:fertigkeit:schusswaffen', 'Schusswaffen', { fernkampf_ohne_malus: true }),
  ms('stoss', 'Wuchtiger Ritt', TF, 'Tierführung', { schaden_bei: { manoever: [V], wert: 2 } }),
  ms('wehr', 'Zügelparade', TF, 'Tierführung', { abwehr_mit: TF, loesen_mit: TF }),
  ms('akro', 'Obenauf', 'grw:fertigkeit:akrobatik', 'Akrobatik', { ausweichen_ohne_absitzen: true, aufsitzen_ticks: 3 }),
  e(`${T}:abrichtung:ross`, 'abrichtung', 'Kampfpferd', { beschreibung: 'x', macht_reittier: true, strukturiert: { beritten: { sattel: 2 } } }),
  ...([['waffeneinsatz-auf-dem-pferderuecken', { fernkampf: { steht: -2, bewegt: -4 }, haende_belegt: { fertigkeit: TF, wert: -6 } }], ['angriffe-von-reiter-und-reittier-schaden', { sattelprobe: { fertigkeit: TF, schwierigkeit: 10 } }],
    ['angriffe-von-reiter-und-reittier-vorstuermen-zu-pferd', { vorstuermen: { manoever: [V], fertigkeit: TF, schwierigkeit: 20, anlauf_m: 5 } }], ['angriffe-von-reiter-und-reittier-aktive-abwehr-auf-dem-pferderuecken', { ausweichen_springt_ab: true }],
    ['bewegungen-zu-pferd', { bewegung: { aufsitzen_ticks: 5, sprinten: { fertigkeit: TF, schwierigkeit: 25 } } }], ['bewegungen-zu-pferd-stuerze', { sturz_stufe: 1 }]] as const).map(([id, beritten]) => e(R + id, 'regel', `Regel ${id}`, { text: 'x', strukturiert: { beritten } })),
];
const K = new Katalog(b.manifest, [b.basis, { info: { id: T, titel: 'Testbuch', kuerzel: 'T', abhaengigkeiten: [], ladereihenfolge: 99, eintraege: EINTRAEGE.length } as never,
  paket: { format: 'splittermond-regelpaket', paket: { id: T, titel: 'Testbuch', kuerzel: 'T' }, statistik: { eintraege: EINTRAEGE.length }, eintraege: EINTRAEGE } as unknown as RegelPaket } as never]);
const NUR_GRW = new Katalog(b.manifest, [b.basis]);
beforeEach(() => setzeAktivenKatalog(K, false));
afterEach(() => { cleanup(); vi.restoreAllMocks(); setzeAktivenKatalog(null, false); });

const held = (masteries: Record<string, string[]>, mehr: Partial<CharacterState> = {}, beritten?: object): CharacterState => ({ ...DEFAULT_STATE, ...mehr,
  masteries: Object.fromEntries(Object.entries(masteries).map(([f, l]) => [f, l.map((name) => ({ name, threshold: 1 }))])) as never, playState: { ...DEFAULT_STATE.playState, ...(beritten ? { beritten } : {}) } });
const gelernt = (m: Record<string, string[]>) => gelernteMeisterschaften(held(m));
const REITER = K.get('grw:meisterschaft:tierfuehrung:reiterkampf')!.name;

describe('Rüstung und Schild', () => {
  const inventory = [{ id: 'r', name: 'Probepanzer', type: 'armor', equipped: true, quantity: 1, handicap: 5, sr: 3, vtdBonus: 1, attributes: 'Sattelpanzer' },
    { id: 's', name: 'Probeschild', type: 'shield', equipped: true, quantity: 1, handicap: 2, vtdBonus: 1, attributes: 'Sattelschild' }] as never;
  const c = (m: Record<string, string[]>, auf: boolean) => calculateCharacter(held(m, { inventory }, auf ? {} : undefined));
  it('zu Fuß ändert sich nichts, im Sattel sinkt die Behinderung und der Schild schützt besser', () => {
    const fuss = c({}, false), pferd = c({}, true);
    expect([fuss.armorHandicap, fuss.shieldHandicap]).toEqual([5, 2]);
    expect([pferd.armorHandicap, pferd.shieldHandicap]).toEqual([3, 1]);
    expect(pferd.derived.VTD - fuss.derived.VTD).toBe(1);
  });
  it('halbe Behinderung der Rüstung, kaufmännisch gerundet, nur im Sattel', () => {
    expect(c({ Athletik: ['Halbe Last'] }, true).armorHandicap).toBe(2);
    expect(c({ Athletik: ['Halbe Last'] }, false).armorHandicap).toBe(5);
  });
});

describe('Angriff', () => {
  const werte = (l: { wert: number }[]) => l.map((x) => x.wert);
  it('Taktischer Vorteil mit der Meisterschaft, Schuss vom stehenden und vom bewegten Tier', () => {
    expect(werte(angriffZuPferd({}, 'Klingenwaffen', true, gelernt({})))).toEqual([]);
    expect(werte(angriffZuPferd({}, 'Klingenwaffen', true, gelernt({ Tierführung: [REITER] })))).toEqual([3]);
    expect(werte(angriffZuPferd({}, 'Schusswaffen', false, gelernt({})))).toEqual([-2]);
    expect(werte(angriffZuPferd({ bewegt: true }, 'Schusswaffen', false, gelernt({ Tierführung: [REITER] })))).toEqual([3, -4]);
    expect(werte(angriffZuPferd({ bewegt: true }, 'Schusswaffen', false, gelernt({ Schusswaffen: ['Ruhige Hand'] })))).toEqual([]);
    expect(werte(angriffZuPferd({ bewegt: true }, 'Wurfwaffen', false, gelernt({ Schusswaffen: ['Ruhige Hand'] })))).toEqual([-4]);
  });
  it('Vorstürmen: Zusatzschaden, Probe davor, Geschwindigkeit des Reittiers', () => {
    const r = manoeverZuPferd(gelernt({ Tierführung: ['Wuchtiger Ritt'] }), [V]);
    expect(r.wert).toBe(2); expect(r.hinweise.join()).toContain('gegen 20');
    expect(manoeverZuPferd(gelernt({ Tierführung: ['Wuchtiger Ritt'] }), [])).toEqual({ wert: 0, quellen: [], hinweise: [] });
    expect(gswBeimVorstuermen({ gsw: 13 })).toBe(13); expect(gswBeimVorstuermen({})).toBeNull(); expect(gswBeimVorstuermen({ gsw: 13 }, NUR_GRW)).toBeNull();
  });
  it('Zweihändige Waffen nur mit Reiterwaffe oder freien Händen', () => {
    const z = K.get('grw:merkmal:zweihaendig')!.name, rw = K.get('grw:merkmal:reiterwaffe')!.name, frei = K.get('grw:meisterschaft:tierfuehrung:freihaendigkeit')!.name;
    expect(waffeGesperrt(z, [])).toContain('im Sattel nicht einsetzbar');
    expect(waffeGesperrt(`${rw} 2, ${z}`, [])).toBeNull();
    expect(waffeGesperrt(z, gelernt({ Tierführung: [frei] }))).toBeNull();
    expect(waffeGesperrt('', [])).toBeNull();
  });
});

describe('Abwehr, Lösen, Bewegung', () => {
  it('Tierführung zum Abwehren und Lösen nur im Sattel', () => {
    const m = gelernt({ Tierführung: ['Zügelparade'] });
    expect(fertigkeitZuPferd(m, 'abwehr_mit')).toEqual({ fertigkeit: 'Tierführung', quelle: 'Zügelparade' });
    expect(loesen(m, [], K, true)!.wege.some((w) => w.fertigkeit === 'Tierführung')).toBe(true);
    expect(loesen(m, [], K)!.wege.some((w) => w.fertigkeit === 'Tierführung')).toBe(false);
  });
  it('Ausweichen springt ab, außer mit der Meisterschaft; Aufsitzen, Sprinten', () => {
    expect(ausweichenZuPferd([])?.springtAb).toBe(true);
    expect(ausweichenZuPferd(gelernt({ Akrobatik: ['Obenauf'] }))?.springtAb).toBe(false);
    expect([aufsitzen([])?.ticks, aufsitzen(gelernt({ Akrobatik: ['Obenauf'] }))?.ticks, aufsitzen([], NUR_GRW)]).toEqual([5, 3, null]);
    expect(bewegungZuPferd({ gsw: 12 })).toMatchObject({ gsw: 12, sprinten: expect.stringContaining('gegen 25') });
    expect(bewegungZuPferd({})).toBeNull();
  });
});

describe('Im Sattel bleiben', () => {
  const ruestung = [{ type: 'armor', equipped: true, attributes: 'Sattelpanzer' }] as never;
  it('Boni vorausgewählt, solange die Probe offen ist; belegte Hände zum Anklicken', () => {
    const l = (sattelprobe?: number) => tierfuehrungZuPferd({ sattelprobe }, 'Tierführung', [], ruestung, { name: 'Hansi', abrichtungen: [`${T}:abrichtung:ross`] }).map((x) => [x.wert, x.auto]);
    expect(l(15)).toEqual([[2, true], [2, true], [-6, false]]);
    expect(l()).toEqual([[2, false], [2, false], [-6, false]]);
    expect(tierfuehrungZuPferd({}, 'Athletik', [], ruestung, null)).toEqual([]);
  });
  const treffer = (beritten: object | undefined, amount: number, kind = 'consumed') => {
    const s = held({}, {}, beritten); const voll = { ...s, playState: { ...s.playState, healthSlots: Array.from({ length: 40 }, () => ({ type: 'empty' as const })) } };
    return baseCharacterReducer(voll, { type: 'PLAY_TAKE_DAMAGE', payload: { kind, amount, maxLP: 8 } } as never).playState.beritten;
  };
  it('eine Gesundheitsstufe verloren: Schwierigkeit 10 plus Schaden', () => {
    expect(treffer({ gsw: 12 }, 9)).toEqual({ gsw: 12, sattelprobe: 19 });
    expect(treffer({ gsw: 12 }, 8)).toEqual({ gsw: 12 });
    expect(treffer({ gsw: 12 }, 9, 'channeled')).toEqual({ gsw: 12 });
    expect(treffer(undefined, 9)).toBeUndefined();
  });
  it('Fenster: aufsitzen, Geschwindigkeit eintragen, stürzen', () => {
    let s = held({});
    const Rahmen = () => { const [st, setSt] = React.useState(s); s = st; return <CharacterContext.Provider value={{ state: st, calc: calculateCharacter(st), dispatch: (a: never) => setSt((x) => baseCharacterReducer(x, a)) } as never}><Reiten /></CharacterContext.Provider>; };
    render(<Rahmen />);
    fireEvent.click(screen.getByTestId('aufsitzen')); expect(s.playState.beritten).toEqual({});
    fireEvent.change(screen.getByTestId('reittier-gsw'), { target: { value: '13' } }); expect(s.playState.beritten?.gsw).toBe(13);
    fireEvent.click(screen.getByTestId('absitzen')); expect(s.playState.beritten).toBeUndefined();
    cleanup(); s = held({}, {}, { sattelprobe: 19 }); render(<Rahmen />);
    expect(screen.getByTestId('sattelprobe').textContent).toContain('gegen 19');
    fireEvent.click(screen.getByTestId('sattelprobe-misslungen'));
    expect(s.playState.beritten).toBeUndefined(); expect(s.playState.conditions.map((c) => c.key)).toContain('Liegend');
  });
});
