/**
 * Stand 107: zweite Prüfrunde. Nebenwaffe mit Meister mit zwei Waffen / Beidhändiger Angriff (halbe WGS),
 * Schildstoß mit dem Aufschlag der falschen Hand auch in Übersicht und Knopf, Wundabzug vor dem Halbieren der GSW,
 * eigener Schlüssel je Würfeldialog.
 */
import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Katalog } from '../regelwerk/katalog';
import { basisAusDateien } from '../regelwerk/__tests__/hilfen';
import { angriffsTicks, tickAenderungen, type TickKontext } from '../regelwerk/tickkosten';
import { HandlungenKarte } from '../components/play/Handlungsliste';
import { TickZeile } from '../components/play/Ticks';
import { CharacterContext } from '../context/CharacterContext';
import { DEFAULT_STATE } from '../hooks/useCharacterState';
import { mitZustaenden, zustandswerte } from '../regelwerk/zustandswerte';
import type { Mastery } from '../types';

const b = basisAusDateien();
const K = new Katalog(b.manifest, [b.basis]);
const m = (name: string, skill: string): Mastery => ({ id: name, name, tier: 2, cost: 0, isFree: false, isCreationBonus: false, source: 'GRW', skill });
const meister = (l: [string, string][]) => {
  const out: Record<string, Mastery[]> = {};
  for (const [n, s] of l) (out[s] ??= []).push(m(n, s));
  return out;
};
const kx = (masteries: Record<string, Mastery[]>, zuschlag = 0, benommen = 0): TickKontext => ({ zuschlag, benommen, aenderungen: tickAenderungen({ masteries }, K) });

describe('Nebenwaffe: halbe WGS (GRW S. 96)', () => {
  it('Meister mit zwei Waffen: halbe WGS nach Aufschlägen, kaufmännisch; Zuschlag danach; nie unter 3', () => {
    const k = kx(meister([['Meister mit zwei Waffen', 'Klingenwaffen']]), 1);
    // Kurzschwert WGS 6 + falsche Hand 0 (Kampf mit zwei Waffen) → 3, + Zuschlag 1 = 4
    const t = angriffsTicks(6, true, k, K, { skill: 'Klingenwaffen', nebenwaffe: true })!;
    expect(t.gesamt).toBe(7);
    expect(t.varianten).toEqual([expect.objectContaining({ gesamt: 4 })]);
    expect(t.varianten![0].text).toContain('abwechselnd mit der Hauptwaffe');
    // WGS 7 → 3,5 → 4 (+1) = 5
    expect(angriffsTicks(7, true, k, K, { skill: 'Klingenwaffen', nebenwaffe: true })!.varianten![0].gesamt).toBe(5);
    // WGS 4 → 2 → mindestens 3
    expect(angriffsTicks(4, true, kx(meister([['Meister mit zwei Waffen', 'Klingenwaffen']])), K, { skill: 'Klingenwaffen', nebenwaffe: true })!.varianten![0].gesamt).toBe(3);
  });
  it('nur für die Nebenwaffe und nur in der Fertigkeit der Meisterschaft', () => {
    const k = kx(meister([['Beidhändiger Angriff', 'Klingenwaffen']]));
    expect(angriffsTicks(6, true, k, K, { skill: 'Klingenwaffen' })!.varianten).toBeUndefined();
    expect(angriffsTicks(6, true, k, K, { skill: 'Hiebwaffen', nebenwaffe: true })!.varianten).toBeUndefined();
    expect(angriffsTicks(6, true, k, K, { skill: 'Klingenwaffen', nebenwaffe: true })!.varianten![0].text).toContain('für 1 EG');
  });
  it('Anzeige: zweite Zeile mit der Dauer unter Bedingung', () => {
    const t = angriffsTicks(8, true, kx(meister([['Meister mit zwei Waffen', 'Klingenwaffen']])), K, { skill: 'Klingenwaffen', nebenwaffe: true });
    render(<TickZeile kosten={t} testid="z" />);
    expect(screen.getByTestId('z-variante').textContent).toContain('4 Ticks');
  });
});

describe('Schildstoß: falsche Hand auch in der Übersicht (GRW S. 161)', () => {
  const held = (masteries: Record<string, Mastery[]>) => ({ ...DEFAULT_STATE, masteries });
  const zeige = (masteries: Record<string, Mastery[]>) => render(
    <CharacterContext.Provider value={{ state: held(masteries), dispatch: () => {}, calc: { gearTickModifier: 0 } } as never}>
      <HandlungenKarte kontext={{ zuschlag: 0, benommen: 0, aenderungen: [] }} />
    </CharacterContext.Provider>);
  it('ohne Meisterschaft: 7 + 2', () => {
    zeige({});
    expect(screen.getByTestId('handlung-Schildstoß').textContent).toContain('9 Ticks');
  });
  it('mit Starker Schildarm I: 7', () => {
    zeige(meister([['Starker Schildarm I', 'Zähigkeit']]));
    expect(screen.getByTestId('handlung-Schildstoß').textContent).toContain('7 Ticks');
  });
});

describe('Geschwindigkeit: Wundabzug vor dem Halbieren (Kernregel Rundung, GRW S. 11)', () => {
  it('GSW 10, Wundabzug −1, Lahm: (10 − 1) / 2 = 4,5 → 5 (nicht 10/2 − 1 = 4)', () => {
    const zw = zustandswerte([{ id: '1', key: 'Lahm' }], K);
    expect(mitZustaenden('GSW', 10 - 1, zw)).toBe(5);
  });
});

import { mitWundabzug, textMitZustaenden } from '../regelwerk/zustandswerte';

describe('Begleiter: Wundabzug auf Geschwindigkeit und Initiative (GRW S. 172)', () => {
  it('GSW sinkt, INI steigt; mit Lahm erst abziehen, dann halbieren', () => {
    const zw = mitWundabzug(null, -2)!;
    expect(textMitZustaenden('GSW', '8', zw).text).toBe('6');
    expect(textMitZustaenden('INI', '7', zw).text).toBe('9');
    const lahm = mitWundabzug(zustandswerte([{ id: '1', key: 'Lahm' }], K), -1)!;
    expect(textMitZustaenden('GSW', 10, lahm).text).toBe('5');
    expect(mitWundabzug(null, 0)).toBeNull();
  });
});
