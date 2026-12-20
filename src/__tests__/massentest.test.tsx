/**
 * Massentest (Stand 108): jede Meisterschaft und jede Stärke des GRW mit dauerhafter Wirkung auf abgeleitete Werte,
 * jede Waffe, jeder Zauber und jede Handlung – automatisch gegen das Paket. Findet Lücken, die Einzeltests übersehen.
 */
import { describe, expect, it } from 'vitest';
import { aktiverKatalog } from '../regelwerk/bruecke';
import { calculateCharacter } from '../utils/characterCalculations';
import { DEFAULT_STATE } from '../hooks/useCharacterState';
import { grwAllgemeineKampfmeisterschaften, grwMeisterschaften } from '../regelwerk/grwListen';
import { alleAusruestung } from '../regelwerk/ausruestung';
import { isMeleeWeapon } from '../utils/combatRules';
import { angriffsTicks, handlungen, handlungFuer, tickregeln, zauberTicks } from '../regelwerk/tickkosten';
import type { CharacterState, Mastery } from '../types';

const K = aktiverKatalog()!;
const ABGELEITET = ['GSW', 'INI', 'VTD', 'KW', 'GW'] as const;
const VZ: Record<string, number> = { bonus: 1, wert_erhoeht: 1, malus: -1, wert_gesenkt: -1 };
const basis: CharacterState = { ...DEFAULT_STATE, race: 'Mensch', creationFinalized: true };
const d0 = calculateCharacter(basis).derived as unknown as Record<string, number>;
const mastery = (name: string, skill: string, tier: number): Mastery => ({ id: name, name: `${name} (S${tier})`, tier, cost: 0, isFree: true, isCreationBonus: false, source: 'GRW', skill });

describe('Meisterschaften mit dauerhafter Wirkung auf abgeleitete Werte', () => {
  const alle = [
    ...grwAllgemeineKampfmeisterschaften(K).map((m) => ({ m, skill: 'Klingenwaffen' })),
    ...Object.entries(grwMeisterschaften(K)).flatMap(([skill, l]) => l.map((m) => ({ m, skill }))),
  ];
  const mitWirkung = alle.filter(({ m }) => (K.get(m.id!)?.daten.wirkungen_strukturiert ?? []).some((w: { gilt: string; bezug: string; wert: unknown; traeger: string }) =>
    w.gilt === 'immer' && (ABGELEITET as readonly string[]).includes(w.bezug) && typeof w.wert === 'number' && w.traeger === 'selbst'));
  it('es gibt solche Meisterschaften', () => expect(mitWirkung.length).toBeGreaterThan(3));
  it.each(mitWirkung.map(({ m, skill }) => [m.baseName ?? m.name, skill, m] as const))('%s (%s)', (_n, skill, m) => {
    const s: CharacterState = { ...basis, masteries: { [skill]: [mastery(m.baseName!, skill, m.tier!)] } };
    const d = calculateCharacter(s).derived as unknown as Record<string, number>;
    const erwartet: Record<string, number> = {};
    for (const w of K.get(m.id!)!.daten.wirkungen_strukturiert as { gilt: string; bezug: string; wert: number; art: string; traeger: string }[]) {
      if (w.gilt !== 'immer' || !(ABGELEITET as readonly string[]).includes(w.bezug) || typeof w.wert !== 'number' || w.traeger !== 'selbst') continue;
      erwartet[w.bezug] = (erwartet[w.bezug] ?? 0) + (VZ[w.art] ?? 0) * w.wert;
    }
    for (const [wert, delta] of Object.entries(erwartet)) expect(d[wert] - d0[wert], wert).toBe(delta);
  });
  it('bis zu zweimal wählbar (Blitzreflexe, Sprinter): die zweite Wahl zählt mit', () => {
    for (const [name, skill, wert] of [['Blitzreflexe', 'Akrobatik', 'INI'], ['Sprinter', 'Athletik', 'GSW']] as const) {
      const m = alle.find((x) => x.m.baseName === name)!.m;
      expect(m.mehrfachAnzahl, name).toBe(2);
      const einmal = calculateCharacter({ ...basis, masteries: { [skill]: [mastery(name, skill, m.tier!)] } }).derived as unknown as Record<string, number>;
      const zweimal = calculateCharacter({ ...basis, masteries: { [skill]: [mastery(name, skill, m.tier!), mastery(name, skill, m.tier!)] } }).derived as unknown as Record<string, number>;
      expect(zweimal[wert] - einmal[wert], name).toBe(einmal[wert] - d0[wert]);
      expect(zweimal[wert] - d0[wert], name).not.toBe(0);
    }
  });
});

describe('Stärken mit dauerhafter Wirkung auf abgeleitete Werte', () => {
  const st = Object.values(K.eintraege).filter((e) => e.typ === 'staerke' && e.id.startsWith('grw:'));
  const mitMod = st.filter((e) => (e.daten.abgeleitete_werte_modifikatoren ?? []).some((m: { bedingt?: unknown; abgeleiteter_wert: string }) => !m.bedingt && (ABGELEITET as readonly string[]).includes(m.abgeleiteter_wert)));
  it.each(mitMod.map((e) => [e.name, e] as const))('%s', (_n, e) => {
    const d = calculateCharacter({ ...basis, strengthsList: [{ name: e.name, level: 1, source: 'creation', pointCost: 1 } as never] }).derived as unknown as Record<string, number>;
    const erwartet: Record<string, number> = {};
    for (const m of e.daten.abgeleitete_werte_modifikatoren as { bedingt?: unknown; abgeleiteter_wert: string; bonus: number }[]) if (!m.bedingt && (ABGELEITET as readonly string[]).includes(m.abgeleiteter_wert)) erwartet[m.abgeleiteter_wert] = (erwartet[m.abgeleiteter_wert] ?? 0) + m.bonus;
    for (const [wert, delta] of Object.entries(erwartet)) expect(d[wert] - d0[wert], wert).toBe(delta);
  });
  it('Stärken mit Wirkung „immer“ auf einen abgeleiteten Wert haben auch einen Modifikator (sonst wirkt die Stärke nicht)', () => {
    const ohne = st.filter((e) => (e.daten.wirkungen_strukturiert ?? []).some((w: { gilt: string; bezug: string; wert: unknown }) => w.gilt === 'immer' && (ABGELEITET as readonly string[]).includes(w.bezug) && typeof w.wert === 'number')
      && !(e.daten.abgeleitete_werte_modifikatoren ?? []).length).map((e) => e.name);
    expect(ohne).toEqual([]);
  });
});

describe('Ticks jeder Waffe, jedes Zaubers und jeder Handlung', () => {
  const r = tickregeln(K)!;
  const waffen = alleAusruestung(K).filter((x): x is Extract<typeof x, { type: 'weapon' }> => x.type === 'weapon' && x.wgs !== undefined && x.wgs !== '');
  it('jede Waffe: endliche Ticks; Nahkampf nie unter dem Minimum; Zuschlag +1 wirkt genau einmal', () => {
    expect(waffen.length).toBeGreaterThan(20);
    for (const w of waffen) {
      const nah = isMeleeWeapon(w.skill, w.category);
      const t = angriffsTicks(Number(w.wgs), nah, 0, K)!;
      const t1 = angriffsTicks(Number(w.wgs), nah, 1, K)!;
      expect(Number.isFinite(t.gesamt), w.name).toBe(true);
      if (nah) expect(t.gesamt!, w.name).toBeGreaterThanOrEqual(r.nahkampfMindestens!);
      expect(t1.gesamt! - t.gesamt!, w.name).toBe(nah && Number(w.wgs) < r.nahkampfMindestens! - 1 ? 0 : 1);
    }
  });
  it('jeder Zauber: Zauberdauer in Ticks → Dauer + Auslösen; in Minuten → ohne Summe; sonst gemeldet', () => {
    const zauber = Object.values(K.eintraege).filter((e) => e.typ === 'zauber' && e.id.startsWith('grw:'));
    const unklar: string[] = [];
    for (const z of zauber) {
      const zd = String(z.daten.zauberdauer ?? '');
      const t = zauberTicks(zd, 0, undefined, K)!;
      const m = zd.match(/^\s*(\d+)\s*Ticks?\s*$/i);
      if (m) expect(t.gesamt, z.name).toBe(Number(m[1]) + r.ausloesen!);
      else if (/^\s*\d+\s*Minuten?\s*$/i.test(zd)) expect(t.gesamt, z.name).toBeNull();
      else unklar.push(`${z.name}: ${zd}`);
    }
    expect(unklar).toEqual([]);
  });
  it('jede Handlung: Text oder Ticks', () => {
    for (const h of handlungen(K)) {
      const f = handlungFuer(h, { zuschlag: 1, benommen: 1, aenderungen: [] }, r);
      expect(f.text.length, h.name).toBeGreaterThan(0);
      if (h.ticks !== null) expect(f.ticks, h.name).toBe(h.ticks + 1 + (/^sofortige aktion$/i.test(h.art) || h.name === 'Gelegenheitsangriff' ? 1 : 0));
    }
  });
});
