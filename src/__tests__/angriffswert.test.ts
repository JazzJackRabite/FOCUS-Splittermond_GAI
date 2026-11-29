/**
 * Angriffswert = Punkte der Kampffertigkeit + die beiden Attribute der Waffe (GRW S. 185); die Attribute stehen im Paket
 * (daten.attribute). Vorher zählten nur die Fertigkeitspunkte.
 */
import { describe, expect, it } from 'vitest';
import { waffenAttribute, waffenlosImPaket, waffeImPaket } from '../regelwerk/ausruestung';
import { calculateCharacter } from '../utils/characterCalculations';
import { DEFAULT_STATE } from '../hooks/useCharacterState';
import type { CharacterState } from '../types';

describe('Angriffswert aus Fertigkeit und Waffenattributen', () => {
  it('Waffenlos aus dem GRW-Paket: Handgemenge, BEW und STÄ, Merkmale aus dem Paket', () => {
    const w = waffenlosImPaket()!;
    expect(w.kampfAttribute).toEqual(['BEW', 'STA']);
    expect(w.attributes).toContain('Stumpf');
    expect(Number(w.wgs)).toBeGreaterThan(0);
  });

  it('Inventarwaffe nach ID oder Name', () => {
    const lang = waffeImPaket({ name: 'Langschwert' })!;
    expect(lang.kampfAttribute?.length).toBe(2);
    expect(waffenAttribute({ id: 'unbekannt', name: 'Langschwert', weaponSkill: lang.skill })).toEqual(lang.kampfAttribute);
    expect(waffenAttribute({ name: 'Gibt es nicht' })).toEqual([]);
  });

  it('getAttackValue zählt Punkte und Attribute', () => {
    const state = { ...DEFAULT_STATE, skillsBase: { ...(DEFAULT_STATE as CharacterState).skillsBase, Handgemenge: 4 } } as CharacterState;
    const c = calculateCharacter(state);
    const erwartet = c.getSkillValue('Handgemenge') + c.currentAttributes.BEW + c.currentAttributes.STA + c.getSkillBonus('Handgemenge');
    expect(c.getAttackValue('Handgemenge', ['BEW', 'STA'])).toBe(erwartet);
    expect(c.getAttackValue('Handgemenge', [])).toBe(c.getSkillValue('Handgemenge') + c.getSkillBonus('Handgemenge'));
  });
});

describe('Mindestattribute (GRW S. 165, 186)', () => {
  it('Fehlbetrag: Summe der fehlenden Punkte, STÄ wie STA', async () => {
    const { mindestFehlbetrag } = await import('../regelwerk/ausruestung');
    expect(mindestFehlbetrag({ 'KON': 2, 'STÄ': 3 }, { KON: 2, STA: 1 })).toBe(2);
    expect(mindestFehlbetrag({ 'BEW': 3 }, { BEW: 4 })).toBe(0);
    expect(mindestFehlbetrag(undefined, { BEW: 1 })).toBe(0);
  });

  it('Streitaxt aus dem Paket hat Mindestattribute KON 2, STÄ 3', () => {
    expect(waffeImPaket({ name: 'Streitaxt' })!.mindestattribute).toEqual({ 'KON': 2, 'STÄ': 3 });
  });

  it('Rüstung mit zu wenig Stärke: Fehlbetrag auf Behinderung und Tick-Zuschlag', async () => {
    const { alleAusruestung } = await import('../regelwerk/ausruestung');
    const kette = alleAusruestung().find((i) => i.type === 'armor' && i.name === 'Kette, leicht')!;
    const mit = (sta: number) => calculateCharacter({ ...DEFAULT_STATE,
      attrBase: { ...(DEFAULT_STATE as CharacterState).attrBase, STA: sta },
      inventory: [{ ...(kette as object), id: 'k', quantity: 1, equipped: true } as never] } as CharacterState);
    const genug = mit(3); const zuWenig = mit(1);
    const fehl = Math.max(0, 2 - zuWenig.currentAttributes.STA) - Math.max(0, 2 - genug.currentAttributes.STA);
    expect(fehl).toBeGreaterThan(0);
    expect(zuWenig.armorHandicap - genug.armorHandicap).toBe(fehl);
    expect(zuWenig.gearTickModifier - genug.gearTickModifier).toBe(fehl);
  });
});
