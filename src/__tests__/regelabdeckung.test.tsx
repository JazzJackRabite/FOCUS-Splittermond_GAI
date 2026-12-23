/**
 * Regeln aus der Prüfliste „Regelabdeckung GRW“, die umgesetzt waren, aber keinen eigenen Test hatten.
 * Jede Zahl kommt aus dem GRW-Paket (Testaufbau lädt es); die Seitenangaben stehen am jeweiligen Block.
 */
import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { erfolgsgrade } from '../regelwerk/proben';
import { wuerfeln } from '../utils/wuerfeln';
import { useCharacterState } from '../hooks/useCharacterState';
import { useCalculations } from '../hooks/useCalculations';
import { calculateCharacter } from '../utils/characterCalculations';
import { traglast } from '../regelwerk/spielwirkungen';
import { grwRassen, grwSchwellen, startvermoegen } from '../regelwerk/grwListen';
import { freieZauberGrade } from '../regelwerk/abgeleitet';
import { aktiverKatalog } from '../regelwerk/bruecke';
import { validateFreeMasteryAssignment } from '../utils/validation';
import { useSpellHandlers } from '../hooks/useSpellHandlers';
import { bezahlen, geldInTelare, preisInTelare } from '../regelwerk/geld';
import { heldengrade } from '../regelwerk/steigerungsregeln';

describe('Proben: Triumph (GRW S. 18)', () => {
  it('zwei Würfel mit 19 oder mehr: Triumph, +3 EG', () => {
    const w = wuerfeln('standard', false, () => 0.95);
    expect(w.result).toBe(20);
    expect(w.isCrit).toBe(true);
    expect(erfolgsgrade(25, 20, false, true).eg - erfolgsgrade(25, 20).eg).toBe(3);
  });
});

describe('Wundabzüge zählen nur echten Schaden (GRW S. 15, 172)', () => {
  it('Betäubung füllt LP, gibt aber keinen Wundabzug; echter Schaden über eine Stufe schon', () => {
    const { result } = renderHook(() => { const c = useCharacterState(); return { ...c, calc: useCalculations(c.state) }; });
    const maxLP = result.current.calc.derived.LP;
    act(() => { result.current.dispatch({ type: 'PLAY_RESET', payload: { maxLP, maxFocus: 10, maxSplitter: 3 } }); });
    act(() => { result.current.dispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'exhausted', amount: maxLP + 1, maxLP } }); });
    expect(result.current.calc.currentWoundPenalty).toBe(0);
    act(() => { result.current.dispatch({ type: 'PLAY_RESET', payload: { maxLP, maxFocus: 10, maxSplitter: 3 } }); });
    act(() => { result.current.dispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', amount: maxLP + 1, maxLP } }); });
    expect(result.current.calc.currentWoundPenalty).toBeLessThan(0);
  });
});

describe('Traglast (Optionalregel, GRW S. 181)', () => {
  it('Tragkraft = Attribut × Last je Punkt; darüber Behinderung je Lastpunkt', () => {
    const t = traglast()!;
    expect(t).toMatchObject({ attribut: 'Stärke' });
    expect(t.lastJePunkt).toBeGreaterThan(0);
    const { result } = renderHook(() => useCharacterState());
    // Optionalregel: neue Helden beginnen ohne sie
    expect(result.current.state.ignoreEncumbrance).toBe(true);
    const s = { ...result.current.state, ignoreEncumbrance: false };
    const leer = calculateCharacter(s);
    const cap = leer.loadCapacity;
    const schwer = calculateCharacter({ ...s, inventory: [{ id: 'x', name: 'Last', type: 'gear', weight: cap + 2, quantity: 1 } as never] });
    expect(schwer.totalHandicap - leer.totalHandicap).toBe(2 * t.behinderungJeLastpunkt);
    expect(calculateCharacter({ ...s, ignoreEncumbrance: true, inventory: [{ id: 'x', name: 'Last', type: 'gear', weight: cap + 2, quantity: 1 } as never] }).totalHandicap).toBe(leer.totalHandicap);
  });
});

describe('Erschaffung (GRW S. 32–37, 77)', () => {
  it('Rassen: Größenklasse und feste Attributsmodifikatoren aus dem Paket', () => {
    const r = grwRassen();
    expect(r['Zwerg']?.gk).toBe(4);
    expect(r['Varg']?.gk).toBe(6);
    expect(r['Varg']?.mods).toMatchObject({ STA: 2, WIL: -1 });
    expect(r['Mensch']?.freeMods).toBeGreaterThan(0);
  });
  it('Vermögen: Startgeld nach Stufe', () => {
    const v0 = startvermoegen(0)!;
    const v2 = startvermoegen(2)!;
    expect(geldInTelare(v2.geld)).toBeGreaterThan(geldInTelare(v0.geld));
  });
});

describe('Heldengrade und Schwellen (GRW S. 88, 92)', () => {
  it('Heldengrade ab 100/300/600 ausgegebenen EP', () => {
    expect(heldengrade()!.map((g) => g.minXP)).toEqual([0, 100, 300, 600]);
  });
  it('Schwellen 6/9/12/15 aus dem Paket; freie Meisterschaft je erreichter Schwelle (diese oder niedriger)', () => {
    expect(grwSchwellen()).toEqual({ 1: 6, 2: 9, 3: 12, 4: 15 });
    expect(validateFreeMasteryAssignment(9, [2, 1])).toBe(true);
    expect(validateFreeMasteryAssignment(9, [2, 2])).toBe(false);
    expect(validateFreeMasteryAssignment(15, [4])).toBe(true);
    expect(validateFreeMasteryAssignment(15, [4], {})).toBe(false); // ohne Paket keine Plätze
  });
});

describe('Zauberei (GRW S. 193, 200, 221)', () => {
  it('freier Zauber je erreichter Schwelle der Magieschule', () => {
    const k = aktiverKatalog();
    expect(freieZauberGrade(0, k)).toEqual([]);
    expect(freieZauberGrade(1, k)).toEqual([0]);
    expect(freieZauberGrade(6, k)).toEqual(expect.arrayContaining([0, 1, 2]));
  });
  it('derselbe Zauber in zwei Schulen wird je Schule eigens gelernt', () => {
    const basis = { xpAvailable: 100, activeSkillForSpell: 'Feuermagie', skillsBase: { Feuermagie: 6 }, skillsXp: {}, dispatch: () => {} };
    const ohne = renderHook(() => useSpellHandlers({ ...basis, spellsList: [] })).result.current.contextSpells;
    const z = ohne[0];
    expect(z).toBeTruthy();
    const mitGleicherSchule = renderHook(() => useSpellHandlers({ ...basis, spellsList: [{ ...z }] as never })).result.current.contextSpells;
    expect(mitGleicherSchule.some((s) => s.name === z.name)).toBe(false);
    const mitAndererSchule = renderHook(() => useSpellHandlers({ ...basis, spellsList: [{ ...z, school: 'Lichtmagie' }] as never })).result.current.contextSpells;
    expect(mitAndererSchule.some((s) => s.name === z.name)).toBe(true);
  });
});

describe('Währung (GRW S. 181)', () => {
  it('1 Solar = 100 Lunare = 10.000 Telare; Bezahlen mit Wechselgeld', () => {
    expect(preisInTelare('1 S')).toBe(10000);
    expect(preisInTelare('2 L 50 T')).toBe(250);
    expect(bezahlen({ solare: 1, lunare: 0, telare: 0 }, 250)).toEqual({ solare: 0, lunare: 97, telare: 50 });
    expect(bezahlen({ solare: 0, lunare: 1, telare: 0 }, 250)).toBeNull();
  });
});

import { situativeBoni, wirkungenDesCharakters } from '../regelwerk/wirkungen';
describe('Aktive Abwehr: Meisterschaften mit Bezug „Aktive Abwehr“ (GRW S. 163; Verteidiger, Arkane Verteidigung II, Riposte)', () => {
  it('erscheinen nur im Abwehrwurf als Lage zum Anklicken', () => {
    const k = aktiverKatalog()!;
    const id = Object.values(k.eintraege).find((e) => e.typ === 'meisterschaft' && e.name === 'Arkane Verteidigung II')!.id;
    const liste = wirkungenDesCharakters(k, [id]);
    const abwehr = situativeBoni(k, liste, 'abwehr', 'Akrobatik');
    expect(abwehr.map((b) => b.wert)).toEqual([6]);
    expect(situativeBoni(k, liste, 'probe', 'Akrobatik')).toEqual([]);
  });
});

import React from 'react';
import { CharacterContext } from '../context/CharacterContext';
import { PlaySessionProvider, usePlaySession } from '../context/PlaySessionContext';
describe('Aktive Abwehr mit beschädigter Waffe (GRW S. 172)', () => {
  it('angeschlagen: Malus auf die Abwehr; demoliert: keine Abwehr mit der Waffe', () => {
    let sitzung: ReturnType<typeof usePlaySession> | null = null;
    const Sonde = () => { sitzung = usePlaySession(); return null; };
    const waffe = (b?: 'angeschlagen' | 'demoliert') => ({ id: 'axt', name: 'Streitaxt', type: 'weapon', weaponSkill: 'Hiebwaffen', equipped: true, beschaedigung: b });
    const Huelle: React.FC<{ b?: 'angeschlagen' | 'demoliert' }> = ({ b }) => {
      const { state, dispatch } = useCharacterState();
      const s = { ...state, inventory: [waffe(b) as never] };
      return <CharacterContext.Provider value={{ state: s, dispatch, calc: calculateCharacter(s) }}><PlaySessionProvider><Sonde /></PlaySessionProvider></CharacterContext.Provider>;
    };
    const wert = (b?: 'angeschlagen' | 'demoliert') => {
      const r = renderHook(() => null, { wrapper: () => <Huelle b={b} /> });
      const o = sitzung!.abwehrOptionen().find((x) => x.id === 'nah-axt');
      r.unmount();
      return o?.wert;
    };
    const heil = wert();
    expect(heil).toBeTypeOf('number');
    expect(wert('angeschlagen')).toBe(heil! - 3);
    expect(wert('demoliert')).toBeUndefined();
  });
});
