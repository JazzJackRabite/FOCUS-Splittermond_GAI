/**
 * Stand 109: vierte Prüfrunde. Steigerungskosten, Heldengrade und ihre Boni, Ruhephase und Verschnaufpause gegen die
 * Tabellen des Pakets (GRW S. 87–89, 173), automatisch über alle Zeilen.
 */
import { describe, expect, it } from 'vitest';
import { aktiverKatalog } from '../regelwerk/bruecke';
import { calculateCharacter } from '../utils/characterCalculations';
import { DEFAULT_STATE } from '../hooks/useCharacterState';
import { calculateItemCost, getAttrXpCost, getSkillXpCost } from '../utils/costCalculations';
import { ruheregeln, ruhephasenRegeneration } from '../regelwerk/spielwirkungen';
import type { CharacterState, Spell } from '../types';

const K = aktiverKatalog()!;
const S = K.get('grw:regel:steigerung-regeln:erfahrungspunkte-einsetzen')!.daten.strukturiert.steigerungskosten;
const HG = K.get('grw:regel:steigerung-regeln:auswirkungen')!.daten.strukturiert.heldengrade as { grad: number; noetige_ep: number; max_fertigkeitspunkte: number; widerstaende: string; splitterpunkte_zusatz: string }[];

describe('Steigerungskosten = Tabelle des Pakets (GRW S. 87)', () => {
  it('Fertigkeitspunkte: jeder Wert von 1 bis zum Höchstwert', () => {
    const baender = S.fertigkeitspunkt as { bis_wert: number; kosten_ep_pro_punkt: number }[];
    for (let n = 1; n <= baender[baender.length - 1].bis_wert; n++) {
      const b = baender.find((x) => n <= x.bis_wert)!;
      expect(getSkillXpCost(n), `Wert ${n}`).toBe(b.kosten_ep_pro_punkt);
    }
  });
  it('Attribute: jede Steigerung', () => {
    for (const z of S.attribut as { steigerung: number; kosten_ep: number }[]) expect(getAttrXpCost(z.steigerung - 1), `Steigerung ${z.steigerung}`).toBe(z.kosten_ep);
  });
  it('Meisterschaften je Schwelle, Zauber je Grad, Sprache, Ressourcenpunkt, Stärke', () => {
    for (const z of S.meisterschaft_nach_schwelle) expect(calculateItemCost('mastery', z.schwelle)).toBe(z.kosten_ep);
    for (const z of S.zauber_nach_grad) expect(calculateItemCost('spell', z.grad)).toBe(z.kosten_ep);
    expect(calculateItemCost('language', 1)).toBe(S.sprache);
    expect(calculateItemCost('resource', 1)).toBe(S.ressource_pro_punkt);
    expect(calculateItemCost('strength', 1)).toBe(S.staerke.stufe_1);
  });
});

describe('Heldengrade: Schwellen und Boni (GRW S. 88)', () => {
  const mitEp = (ep: number): CharacterState => ({
    ...DEFAULT_STATE, race: 'Mensch',
    spellsList: ep ? [{ name: 'Testzauber', school: 'Feuermagie', grade: 1, cost: '4', castTime: '1 Tick', range: '', duration: '', description: '', isFree: false, xpCost: ep, sourceMode: 'xp' } as unknown as Spell] : [],
  });
  const c0 = calculateCharacter(mitEp(0));
  it.each(HG.map((h) => [h.grad, h] as const))('Heldengrad %i: ab genau den nötigen EP, nicht einen darunter', (_g, h) => {
    const c = calculateCharacter(mitEp(h.noetige_ep));
    expect(c.heldengrad.nr).toBe(h.grad);
    expect(c.heldengrad.maxSkill).toBe(h.max_fertigkeitspunkte);
    if (h.noetige_ep > 0) expect(calculateCharacter(mitEp(h.noetige_ep - 1)).heldengrad.nr).toBe(h.grad - 1);
    // Widerstände: Summe der Zuschläge aller erreichten Grade; Splitterpunkte ebenso
    const sum = (feld: 'widerstaende' | 'splitterpunkte_zusatz') => HG.filter((x) => x.grad <= h.grad).reduce((n, x) => n + (Number(String(x[feld]).match(/[+-]?\d+/)?.[0]) || 0), 0);
    for (const w of ['VTD', 'GW', 'KW'] as const) expect(c.derived[w] - c0.derived[w], w).toBe(sum('widerstaende'));
    expect(c.splinterPoints - c0.splinterPoints).toBe(sum('splitterpunkte_zusatz'));
  });
});

describe('Ruhephase und Verschnaufpause (GRW S. 173)', () => {
  const P = K.get('grw:regel:kampf-regeln:heilung')!.daten.strukturiert.pausen as { name: string; wirkung: string }[];
  it('Faktoren der Ruhephase stehen im Paket: KON × 2 echter Schaden, WIL × 2 verzehrter Fokus', () => {
    const ruhe = P.find((p) => p.name === 'Ruhephase')!.wirkung;
    const r = ruheregeln();
    expect(ruhe).toContain(`KON x ${r.lpFaktor}`);
    expect(ruhe).toContain(`WIL x ${r.foFaktor}`);
    expect(ruhephasenRegeneration(3, 4, [], r)).toEqual({ lp: 3 * r.lpFaktor, fo: 4 * r.foFaktor });
  });
  it('Erhöhte Lebens-/Fokusregeneration verdreifachen statt verdoppeln; Zusatzpunkte kommen dazu; bedingte nicht', () => {
    const r = ruheregeln();
    expect(ruhephasenRegeneration(3, 4, [{ lp_faktor: 3 }, { fo_faktor: 3 }, { lp_zusatz: 1 }, { lp_zusatz: 2, bedingung: 'in der Natur' }] as never, r)).toEqual({ lp: 10, fo: 12 });
  });
});

