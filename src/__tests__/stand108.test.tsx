/**
 * Stand 108: dritte Prüfrunde. Aktionen aus Meisterschaften mit fester Dauer (Sammeln, Scharfe Zunge, Gliederpuppe …)
 * erscheinen mit ihren Ticks; „bis zu zweimal wählbar“ (Blitzreflexe, Sprinter) siehe massentest.test.tsx.
 */
import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Katalog } from '../regelwerk/katalog';
import { basisAusDateien } from '../regelwerk/__tests__/hilfen';
import { handlungFuer, meisterschaftsAktionen, tickAenderungen, tickregeln, type TickKontext } from '../regelwerk/tickkosten';
import { HandlungenKarte } from '../components/play/Handlungsliste';
import type { Mastery } from '../types';

const b = basisAusDateien();
const K = new Katalog(b.manifest, [b.basis]);
const m = (name: string, skill: string): Mastery => ({ id: name, name: `${name} (S1)`, tier: 1, cost: 0, isFree: false, isCreationBonus: false, source: 'GRW', skill });
const kx = (l: [string, string][], zuschlag = 0, benommen = 0): TickKontext => {
  const masteries: Record<string, Mastery[]> = {};
  for (const [n, s] of l) (masteries[s] ??= []).push(m(n, s));
  return { zuschlag, benommen, aenderungen: tickAenderungen({ masteries }, K) };
};

describe('Aktionen aus Meisterschaften mit fester Dauer', () => {
  it('Dauer, Art und Quelle aus dem Paket', () => {
    const a = meisterschaftsAktionen(kx([['Sammeln', 'Anführen'], ['Gliederpuppe', 'Bewegungsmagie'], ['Schlösserhammer', 'Schlösser und Fallen']]));
    expect(a.map((h) => [h.name, h.art, h.ticks])).toEqual(expect.arrayContaining([
      ['Sammeln', 'Kontinuierliche Aktion', 5], ['Gliederpuppe', 'Sofortige Reaktion', 3], ['Schloss aufbrechen', '', 5]]));
  });
  it('Tick-Zuschlag nur bei sofortigen Aktionen, Benommen bei allen', () => {
    const k = kx([['Sammeln', 'Anführen'], ['Gliederpuppe', 'Bewegungsmagie']], 2, 1);
    const r = tickregeln(K);
    const t = (n: string) => handlungFuer(meisterschaftsAktionen(k).find((h) => h.name === n)!, k, r).ticks;
    expect(t('Sammeln')).toBe(6);
    expect(t('Gliederpuppe')).toBe(4);
  });
  it('alle 15 Aktionen haben eine Zahl; Übersicht zeigt sie unter „Aus deinen Meisterschaften“', () => {
    const alle = Object.values(K.eintraege).filter((e) => (e.daten.strukturiert?.tick_aenderung ?? []).some((a: { ziel: string }) => a.ziel === 'aktion'));
    expect(alle.length).toBe(15);
    render(<HandlungenKarte kontext={kx([['Scharfe Zunge', 'Diplomatie'], ['Tier einschätzen', 'Tierführung']])} />);
    expect(screen.getByTestId('meisterschaft-aktion-Scharfe Zunge').textContent).toContain('10 Ticks');
    expect(screen.getByTestId('meisterschaft-aktion-Tier einschätzen').textContent).toContain('10 Ticks');
  });
  it('ohne solche Meisterschaften keine eigene Gruppe', () => {
    render(<HandlungenKarte kontext={kx([])} />);
    expect(screen.queryByTestId('handlungen-meisterschaften')).toBeNull();
  });
});
