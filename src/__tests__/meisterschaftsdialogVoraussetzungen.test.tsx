/**
 * Meisterschaftsdialog: Voraussetzung „Stärke X“ prüft die Stärken des Charakters (GRW S. 110: Missionar braucht
 * die Stärke Priester), und die allgemeinen Nahkampfmeisterschaften gelten nur für Nahkampffertigkeiten (GRW S. 95).
 */
import React from 'react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Katalog } from '../regelwerk/katalog';
import { basisAusDateien } from '../regelwerk/__tests__/hilfen';
import { hatGrossmeister, setzeAktivenKatalog } from '../regelwerk/bruecke';
import { allgemeineKampfgruppenFuer, grwAllgemeineKampfmeisterschaftenFuer } from '../regelwerk/grwListen';
import { MasteryModal } from '../components/modals/MasteryModal';

describe('Meisterschaftsdialog', () => {
  const b = basisAusDateien(); const K = new Katalog(b.manifest, [b.basis]);
  beforeAll(() => setzeAktivenKatalog(K, false));
  afterAll(() => setzeAktivenKatalog(null, false));

  const option = (text: RegExp) => screen.getAllByRole('option').find((o) => text.test(o.textContent ?? ''))!.textContent ?? '';

  it('Stärke als Voraussetzung: mit der Stärke Priester ist Missionar wählbar', () => {
    const { unmount } = render(<MasteryModal skillName="Diplomatie" skillVal={9} currentFreeTiers={[]} onClose={() => {}} onAdd={() => {}}
      existingMasteries={[]} allCharacterMasteries={[]} skills={{ Diplomatie: 9 }} heldengrad={2} />);
    expect(option(/Missionar/)).toMatch(/Fehlt: Stärke Priester/);
    unmount();
    render(<MasteryModal skillName="Diplomatie" skillVal={9} currentFreeTiers={[]} onClose={() => {}} onAdd={() => {}}
      existingMasteries={[]} allCharacterMasteries={[]} skills={{ Diplomatie: 9 }} heldengrad={2}
      strengths={[{ name: 'Priester', level: 1 }]} />);
    expect(option(/Missionar/)).not.toMatch(/Fehlt/);
  });

  it('allgemeine Nahkampfmeisterschaften nur für Nahkampffertigkeiten', () => {
    expect(allgemeineKampfgruppenFuer('Schusswaffen', K)).toEqual(['Allgemeine Kampfmeisterschaften']);
    expect(allgemeineKampfgruppenFuer('Klingenwaffen', K).sort()).toEqual(['Allgemeine Kampfmeisterschaften', 'Allgemeine Nahkampfmeisterschaften']);
    const fern = grwAllgemeineKampfmeisterschaftenFuer('Schusswaffen', K).map((m) => m.baseName);
    const nah = grwAllgemeineKampfmeisterschaftenFuer('Hiebwaffen', K).map((m) => m.baseName);
    expect(fern).not.toContain('Klingentanz');
    expect(nah).toContain('Klingentanz');
    expect(nah.length).toBeGreaterThan(fern.length);
    render(<MasteryModal skillName="Schusswaffen" skillVal={12} currentFreeTiers={[]} onClose={() => {}} onAdd={() => {}}
      existingMasteries={[]} allCharacterMasteries={[]} skills={{ Schusswaffen: 12 }} heldengrad={3} />);
    expect(screen.getAllByRole('option').some((o) => /Klingentanz/.test(o.textContent ?? ''))).toBe(false);
  });

  it('Großmeister ist eine Meisterschaft der Schwelle 4, für jede Fertigkeit wählbar und nicht automatisch', () => {
    expect(hatGrossmeister({ Hiebwaffen: [{ name: 'Abdrängen (S1)' }] }, 'Hiebwaffen')).toBe(false);
    expect(hatGrossmeister({ Hiebwaffen: [{ name: 'Großmeister (S4)' }] }, 'Hiebwaffen')).toBe(true);
    expect(hatGrossmeister({ Hiebwaffen: [{ name: 'Großmeister (S4)' }] }, 'Zähigkeit')).toBe(false);
    for (const [skill, n] of [['Hiebwaffen', 1], ['Zähigkeit', 1], ['Felsmagie', 1]] as const) {
      const { unmount } = render(<MasteryModal skillName={skill} skillVal={15} currentFreeTiers={[]} onClose={() => {}} onAdd={() => {}}
        existingMasteries={[]} allCharacterMasteries={[]} skills={{ [skill]: 15 }} heldengrad={4} />);
      expect(screen.getAllByRole('option').filter((o) => /^(✓ )?Großmeister \(S4\)/.test(o.textContent ?? '')).length).toBe(n);
      unmount();
    }
  });
});
