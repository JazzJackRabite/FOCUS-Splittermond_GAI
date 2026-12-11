/** Stand 91: Befunde aus dem Testlauf mit fünf Charakteren (GRW S. 72, 95, 110, 145, 171, 185). */
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { aktiverKatalog } from '../bruecke';
import { getAvailableCombatManeuvers } from '../../utils/combatRules';
import { situativeBoni } from '../wirkungen';
import { wirkungenFuerCharakter } from '../bruecke';
import { waffeImPaket } from '../ausruestung';
import { einstellungVerbessert } from '../anwendungen';
import { Dialogfenster } from '../../fundament';

const m = (name: string, skill: string) => ({ id: name, name: `${name} (S1)`, tier: 1, cost: 0, isFree: false, skill });

describe('Kampfmeisterschaften nur in ihrer Fertigkeit', () => {
  it('allgemeine Nahkampfmeisterschaft gilt nur für die Fertigkeit, für die sie gewählt wurde', () => {
    const ms = { Handgemenge: [m('Abdrängen', 'Handgemenge')] };
    expect(getAvailableCombatManeuvers(ms, 'Handgemenge').map((x) => x.name)).toContain('Abdrängen');
    expect(getAvailableCombatManeuvers(ms, 'Hiebwaffen').map((x) => x.name)).not.toContain('Abdrängen');
  });
  it('situativer Bonus einer Wurfwaffen-Meisterschaft nicht beim Hiebwaffen-Angriff', () => {
    const w = wirkungenFuerCharakter({ strengthsList: [], masteries: { Wurfwaffen: [m('Improvisation', 'Wurfwaffen')] } } as never)!;
    const k = aktiverKatalog()!;
    expect(situativeBoni(k, w.liste, 'angriff', 'Hiebwaffen').map((b) => b.quelle)).not.toContain('Improvisation');
    expect(situativeBoni(k, w.liste, 'angriff', 'Wurfwaffen').map((b) => b.quelle)).toContain('Improvisation');
  });
});

describe('hergestellte Waffe', () => {
  it('findet die Vorlage über den Grundnamen (Attribute für den Angriffswert)', () => {
    const w = waffeImPaket({ id: 'neu', name: 'Kurzschwert (Qualität 2)', weaponSkill: 'Klingenwaffen' });
    expect(w?.name).toBe('Kurzschwert');
    expect(w?.kampfAttribute?.length).toBe(2);
  });
});

describe('Einstellung eine Stufe besser', () => {
  it('Diplomat nur bei Diplomatie, höchstens aufgeschlossen; Attraktivität bis hilfsbereit', () => {
    const k = aktiverKatalog()!;
    const dip = 'grw:meisterschaft:diplomatie:diplomat'; const att = 'grw:staerke:attraktivitaet';
    expect(einstellungVerbessert('Ablehnend', 'Diplomatie', [dip], k)).toEqual({ stufe: 'Reserviert', quellen: ['Diplomat'] });
    expect(einstellungVerbessert('Ablehnend', 'Empathie', [dip], k).quellen).toEqual([]);
    expect(einstellungVerbessert('Aufgeschlossen', 'Diplomatie', [dip], k).stufe).toBe('Aufgeschlossen');
    expect(einstellungVerbessert('Reserviert', 'Diplomatie', [dip, att], k)).toEqual({ stufe: 'Aufgeschlossen', quellen: ['Diplomat', 'Attraktivität'] });
    expect(einstellungVerbessert('Hilfsbereit', 'Redegewandtheit', [att], k).stufe).toBe('Hilfsbereit');
  });
});

describe('Dialoge', () => {
  it('Dialogfenster ist ein Dialog für Vorleseprogramme', () => {
    const { getByRole } = render(<Dialogfenster>x</Dialogfenster>);
    expect(getByRole('dialog').getAttribute('aria-modal')).toBe('true');
  });
});
