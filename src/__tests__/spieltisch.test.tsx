/**
 * Stand 77: kleine Regeln am Spieltisch aus dem Paket (GRW S. 13, 96–97, 114, 129, 138, 144, 160–161, 175, 186, 193, 196).
 */
import { describe, expect, it } from 'vitest';
import {
  abwehrFolgen, abwehrTicksMeisterschaft, alchemikaGrenze, gelaendeTeiler, gelegenheitsangriff, gswImGelaende, heimlichkeitGk, heimlichkeitName,
  parierBehinderung, ruestungsHinweise, schadensResistenzen, schildManoever, schildSchadenFolge, schildstoss, schwimmFertigkeit, schwimmgeschwindigkeit,
  wattiertMinderung, zauberSperre, zustandsUmstaende, zweiteWaffeSperre,
} from '../regelwerk/spieltisch';
import { abwehrStufe, knappBonus } from '../components/play/AbwehrFolgen';
import { getActiveRollModifiers } from '../utils/conditionModifiers';
import { nachPause } from '../regelwerk/zustaende';
import { baseCharacterReducer, DEFAULT_STATE } from '../hooks/useCharacterState';
import { wirkungenFuerCharakter } from '../regelwerk/bruecke';
import type { CharacterState } from '../types';

describe('Zaubern', () => {
  it('ohne Fertigkeitspunkt keine Probe, ohne genug Fokus kein Zauber', () => {
    expect(zauberSperre(0, 10, 2)).toMatch(/Fertigkeitspunkt/);
    expect(zauberSperre(1, 1, 2)).toMatch(/Nicht genug Fokus: 2 nötig, 1 frei/);
    expect(zauberSperre(3, 2, 2)).toBeNull();
    expect(zauberSperre(undefined, 5, 2)).toBeNull();
  });
});

describe('Werte', () => {
  it('Größenklasse auf Heimlichkeit', () => {
    expect(heimlichkeitName()).toBe('Heimlichkeit');
    expect(heimlichkeitGk(3)).toBe(2);
    expect(heimlichkeitGk(5)).toBe(0);
    expect(heimlichkeitGk(6)).toBe(-1);
  });
  it('Schwimmgeschwindigkeit nach Punkten', () => {
    expect(schwimmFertigkeit()).toBe('Schwimmen');
    expect(schwimmgeschwindigkeit(0)!.wert).toBe(1);
    expect(schwimmgeschwindigkeit(5)!.wert).toBe(1);
    expect(schwimmgeschwindigkeit(6)!.wert).toBe(2);
  });
  it('hilfreiche Alchemika: KON + 2', () => {
    expect(alchemikaGrenze(3)!.grenze).toBe(5);
  });
  it('Angsterfüllt erschwert Entschlossenheit um 2 (leicht negativer Umstand)', () => {
    expect(zustandsUmstaende([{ key: 'Angsterfüllt' }], 'Entschlossenheit')).toEqual([{ zustand: 'Angsterfüllt', wert: -2, text: 'Angsterfüllt (leicht negativ -2)' }]);
    expect(zustandsUmstaende([{ key: 'Angsterfüllt' }], 'Wahrnehmung')).toEqual([]);
    const m = getActiveRollModifiers([{ id: 'a', key: 'Angsterfüllt' }], 0, 'Unverletzt', 0, false, 'allgemein', 'Entschlossenheit');
    expect(m.some((x) => x.malus === -2 && x.label.startsWith('Angsterfüllt'))).toBe(true);
  });
  it('Malus bis Tagesende in den Würfeldialogen', () => {
    const m = getActiveRollModifiers([{ id: 't', key: 'Entschlossenheit verheerend', tagesmalus: -3 }], 0, 'Unverletzt', 0, false, 'allgemein', 'Akrobatik');
    expect(m).toEqual([expect.objectContaining({ malus: -3, active: true })]);
  });
});

describe('Kampf', () => {
  it('Gelände halbiert bzw. drittelt die Geschwindigkeit (kaufmännisch gerundet)', () => {
    expect(gelaendeTeiler('schwierig')).toBe(2);
    expect(gelaendeTeiler('sehr_schwierig')).toBe(3);
    expect(gswImGelaende(7, 'schwierig')).toBe(4);
    expect(gswImGelaende(7, 'sehr_schwierig')).toBe(2);
    expect(gswImGelaende(7, undefined)).toBe(7);
  });
  it('Gelegenheitsangriff und Schildstoß: nur freie Manöver', () => {
    expect(gelegenheitsangriff()!.nurFreieManoever).toBe(true);
    expect(schildstoss()).toMatchObject({ attribute: ['BEW', 'STÄ'], schaden: '1W6+1', ticks: 7, nurFreieManoever: true, falscheHand: true });
  });
  it('zweite Waffe: Zweihändig, Vielseitig, Lange Waffe ausgenommen, außer Doppelwaffe', () => {
    expect(zweiteWaffeSperre('Vielseitig, Scharf 2')).toMatch(/^Vielseitig/);
    expect(zweiteWaffeSperre('Zweihändig')).toMatch(/^Zweihändig/);
    expect(zweiteWaffeSperre('Zweihändig, Doppelwaffe')).toBeNull();
    expect(zweiteWaffeSperre('Scharf 2')).toBeNull();
  });
  it('Schild beschädigen nach Härte und EG', () => {
    const id = schildManoever([undefined, 'grw:meisterschaft:hiebwaffen:schildbrecher'])!;
    expect(id).toBeTruthy();
    expect(schildSchadenFolge(3, 0, false, undefined, id)!.folge).toBe('angeschlagen');
    expect(schildSchadenFolge(5, 1, false, undefined, id)).toMatchObject({ noetig: 2, folge: null });
    expect(schildSchadenFolge(5, 2, false, undefined, id)!.folge).toBe('angeschlagen');
    expect(schildSchadenFolge(5, 4, false, undefined, id)!.folge).toBe('demoliert');
    expect(schildSchadenFolge(2, 0, true, undefined, id)!.folge).toBe('demoliert');
  });
  it('Merkmale Standfestigkeit, Wattiert, Parierwaffe', () => {
    expect(ruestungsHinweise('Standfestigkeit').map((h) => h.art)).toEqual(['kw']);
    expect(ruestungsHinweise('Wattiert').map((h) => h.art)).toEqual(['wucht']);
    expect(wattiertMinderung(['Wattiert'], 5)!.minderung).toBe(2); // 5 → 3 (2,5 aufgerundet)
    expect(wattiertMinderung(['Standfestigkeit'], 5)).toBeNull();
    expect(parierBehinderung('Parierwaffe 1')).toBe(1);
    expect(parierBehinderung('Scharf 2')).toBe(0);
  });
  it('Feuerresistenz senkt Feuerschaden', () => {
    const w = wirkungenFuerCharakter({ strengthsList: [], masteries: { Feuermagie: [{ name: 'Feuerresistenz I' } as never] } });
    expect(schadensResistenzen(w?.liste)).toEqual([expect.objectContaining({ schadensart: 'Feuerschaden', wert: 2 })]);
  });
});

describe('Aktive Abwehr', () => {
  it('Einstufung und Folgen aus dem Paket', () => {
    const f = abwehrFolgen()!;
    expect(f.ticks).toBe(3);
    expect(f.herausragendTicks).toBe(2);
    expect(f.knappMisslungen).toEqual({ bonus: 1, betaeubung: '1W6' });
    expect(f.verheerend.Akrobatik).toMatchObject({ schaden: '2W6', zustand: 'liegend' });
    expect(f.verheerend.Entschlossenheit).toMatchObject({ malusAlleProben: -3, bis: 'tagesende' });
    expect(f.verheerend.nahkampf).toMatchObject({ patzertabelle: 'kampf' });
    expect(f.verheerend['Zähigkeit']).toMatchObject({ zustand: 'Erschöpft', stufe: 3, bis: 'ruhephase' });
    expect(abwehrStufe(-1, 0, false)).toBe('knapp');
    expect(knappBonus('knapp')).toBe(1);
    expect(abwehrStufe(-4, -1, false)).toBe('misslungen');
    expect(abwehrStufe(-20, -6, false)).toBe('verheerend');
    expect(abwehrStufe(-1, -3, true)).toBe('verheerend');
    expect(abwehrStufe(16, 5, false)).toBe('herausragend');
    expect(abwehrStufe(3, 1, false)).toBe('gelungen');
  });
  it('Schnelle Schildabwehr: 2 Ticks nur mit Schild', () => {
    const id = ['grw:meisterschaft:zaehigkeit:schnelle-schildabwehr'];
    expect(abwehrTicksMeisterschaft(id, true)!.ticks).toBe(2);
    expect(abwehrTicksMeisterschaft(id, false)).toBeNull();
  });
  it('Erschöpft bis zur Ruhephase übersteht Verschnaufpausen', () => {
    const z = [{ key: 'Erschöpft', level: 3, bisRuhephase: true }, { key: 'Erschöpft', level: 1 }];
    expect(nachPause(z, 'verschnaufpause')).toEqual([z[0]]);
    expect(nachPause(z, 'ruhephase')).toEqual([]);
  });
  it('Zustand mit eigener Dauer kommt als eigener Eintrag; Stufen addieren sich', () => {
    let s: CharacterState = { ...DEFAULT_STATE, playState: { ...DEFAULT_STATE.playState, conditions: [{ id: 'e', key: 'Erschöpft', level: 1 }] } };
    s = baseCharacterReducer(s, { type: 'PLAY_ADD_CONDITION', payload: { id: 'x', key: 'Erschöpft', level: 3, bisRuhephase: true } });
    expect(s.playState.conditions).toHaveLength(2);
    s = baseCharacterReducer(s, { type: 'PLAY_ADD_CONDITION', payload: { id: 'y', key: 'Benommen', level: 2 } });
    s = baseCharacterReducer(s, { type: 'PLAY_ADD_CONDITION', payload: { id: 'z', key: 'Benommen', level: 2 } });
    expect(s.playState.conditions.find((c) => c.key === 'Benommen')!.level).toBe(4);
  });
  it('Neuer Tag hebt Tagesmali auf, Ruhephase setzt Alchemika zurück', () => {
    const s0: CharacterState = { ...DEFAULT_STATE, playState: { ...DEFAULT_STATE.playState, tagesmali: [{ id: 't', quelle: 'x', wert: -3 }], alchemikaSeitRuhe: 4 } };
    expect(baseCharacterReducer(s0, { type: 'PLAY_NEUER_TAG' }).playState.tagesmali).toBeUndefined();
    expect(baseCharacterReducer(s0, { type: 'PLAY_REST_HEAL', payload: { konAmount: 2, wilAmount: 2 } }).playState.alchemikaSeitRuhe).toBeUndefined();
  });
});

describe('Nahkampffertigkeit für die Folgen der Aktiven Abwehr', () => {
  it('Klingenwaffen ja, Zähigkeit/Akrobatik/Schusswaffen nein', async () => {
    const { istNahkampffertigkeit } = await import('../utils/combatRules');
    expect(istNahkampffertigkeit('Klingenwaffen')).toBe(true);
    expect(istNahkampffertigkeit('Zähigkeit')).toBe(false);
    expect(istNahkampffertigkeit('Akrobatik')).toBe(false);
    expect(istNahkampffertigkeit('Schusswaffen')).toBe(false);
  });
});
