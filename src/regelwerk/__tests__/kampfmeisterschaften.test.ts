/** Meisterschaften für Merkmale, SR und Deckung (GRW S. 95–101); EG bei mehreren Zielen (GRW S. 160). */
import { describe, expect, it } from 'vitest';
import { deckungWeniger, merkmaleDurchMeisterschaften, schadenswuerfel, srIgnorierenDurchMeisterschaften } from '../kampfmeisterschaften';
import { waffenMerkmale } from '../merkmale';
import { egBeiMehrerenZielen, manoeverRegeln, type CombatManeuver } from '../../utils/combatRules';

const UNERBITTLICH = 'grw:meisterschaft:kettenwaffen:unerbittlich';
const scharf = (m: { name: string; stufe: number }[]) => m.find((x) => x.name === 'Scharf')?.stufe;

describe('Meisterschaften beim Angriff', () => {
  it('Schadenswürfel zählen', () => {
    expect([schadenswuerfel('2W6+3'), schadenswuerfel('1W10'), schadenswuerfel('3')]).toEqual([2, 1, 0]);
  });

  it('Unerbittlich: Scharf 2 bzw. 3, vorhandenes Scharf +1 bzw. +2; nur Nahkampf mit Kettenwaffen', () => {
    const o = (schaden: string, nahkampf = true, fertigkeit = 'Kettenwaffen') => ({ fertigkeit, nahkampf, schaden, meisterschaftIds: [UNERBITTLICH] });
    expect(scharf(merkmaleDurchMeisterschaften([], o('2W6')).merkmale)).toBe(2);
    expect(scharf(merkmaleDurchMeisterschaften([], o('1W10')).merkmale)).toBe(3);
    expect(scharf(merkmaleDurchMeisterschaften(waffenMerkmale('Scharf 2'), o('2W6')).merkmale)).toBe(3);
    expect(scharf(merkmaleDurchMeisterschaften(waffenMerkmale('Scharf 2'), o('1W10')).merkmale)).toBe(4);
    expect(merkmaleDurchMeisterschaften([], o('1W10', false)).merkmale).toEqual([]);
    expect(merkmaleDurchMeisterschaften([], o('1W10', true, 'Klingenwaffen')).merkmale).toEqual([]);
    expect(merkmaleDurchMeisterschaften([], o('2W6')).posten).toEqual(['Unerbittlich: Scharf 2']);
  });

  it('SR ignorieren: Meisterschaft der Fertigkeit; Gezielte Schüsse II gilt insgesamt', () => {
    expect(srIgnorierenDurchMeisterschaften('Klingenwaffen', ['grw:meisterschaft:klingenwaffen:gezielte-treffer']).wert).toBe(2);
    expect(srIgnorierenDurchMeisterschaften('Stangenwaffen', ['grw:meisterschaft:klingenwaffen:gezielte-treffer']).wert).toBe(0);
    expect(srIgnorierenDurchMeisterschaften('Schusswaffen', ['grw:meisterschaft:schusswaffen:gezielte-schuesse-i']).wert).toBe(2);
    expect(srIgnorierenDurchMeisterschaften('Schusswaffen', ['grw:meisterschaft:schusswaffen:gezielte-schuesse-i', 'grw:meisterschaft:schusswaffen:gezielte-schuesse-ii']))
      .toEqual({ wert: 3, quellen: ['Gezielte Schüsse II'] });
  });

  it('Belagerungsschütze: Deckung eine Stufe niedriger, nur mit Schusswaffen', () => {
    expect(deckungWeniger('Schusswaffen', ['grw:meisterschaft:schusswaffen:belagerungsschuetze'])).toEqual({ stufen: 1, quelle: 'Belagerungsschütze' });
    expect(deckungWeniger('Wurfwaffen', ['grw:meisterschaft:schusswaffen:belagerungsschuetze']).stufen).toBe(0);
  });

  it('mehrere Ziele: übrige Manöver und freie EG je Ziel, das Manöver mit weiteren Zielen einmal', () => {
    const r = manoeverRegeln();
    expect(r.mehrereZiele).toEqual({ egJeZiel: true, meisterschaftJeGegner: true });
    const m = (id: string, z?: number) => ({ id, type: 'mastery', egCost: 1, zusaetzlicheZiele: z } as unknown as CombatManeuver);
    expect(egBeiMehrerenZielen([m('rundum', 2), m('anderes')], 3, 2, r)).toEqual({ meisterschaft: 1 + 3, frei: 6 });
    expect(egBeiMehrerenZielen([m('rundum', 2)], 1, 2, r)).toEqual({ meisterschaft: 1, frei: 2 });
  });
});
