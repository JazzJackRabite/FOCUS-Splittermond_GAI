/**
 * Stand 109: Begleiter – Ticks der Waffen (Benommen, Fernkampf mit Bereitmachen und Schuss).
 */
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { BegleiterView } from '../features/begleiter/BegleiterView';
import { baseCharacterReducer, DEFAULT_STATE } from '../hooks/useCharacterState';
import { CharacterContext } from '../context/CharacterContext';
import { Katalog } from '../regelwerk/katalog';
import { basisAusDateien } from '../regelwerk/__tests__/hilfen';
import { setzeAktivenKatalog } from '../regelwerk/bruecke';
import type { CharacterState } from '../types';

const b = basisAusDateien(); const K = new Katalog(b.manifest, [b.basis]);
setzeAktivenKatalog(K, false);
vi.mock('../regelwerk/RegelwerkContext', () => ({ useRegelwerk: () => ({ katalog: K }) }));
const Rahmen: React.FC<{ start: Partial<CharacterState> }> = ({ start }) => {
  const [state, dispatch] = React.useReducer(baseCharacterReducer, { ...DEFAULT_STATE, ...start });
  return <CharacterContext.Provider value={{ state, dispatch, calc: { heldengrad: { maxSkill: 6 } } as never }}><BegleiterView /></CharacterContext.Provider>;
};

describe('Begleiter: Ticks der Waffen (Stand 109)', () => {
  it('Wolf (Nahkampf) mit Benommen 1: WGS + 1', () => {
    render(<Rahmen start={{ begleiter: [{ id: 'grw:kreatur:wolf', art: 'tier', name: 'Wolf', zustand: { zustaende: [{ id: 'b', key: 'Benommen', level: 1 }] } } as never] }} />);
    const wgs = Number(String(K.get('grw:kreatur:wolf')!.daten.waffen[0].wgs).replace(/[^\d]/g, ''));
    const t = within(screen.getByTestId('begleiter-blatt')).getAllByTestId('begleiter-waffe-ticks')[0].textContent!;
    expect(t).toContain(`${wgs + 1} Ticks`);
    expect(t).toContain('Benommen 1');
  });
  it('Söldner mit leichter Armbrust (Reichweite): Bereitmachen + Schuss', () => {
    render(<Rahmen start={{ begleiter: [{ id: 'grw:kreatur:soeldner', art: 'tier', name: 'Söldner' } as never] }} />);
    const alle = within(screen.getByTestId('begleiter-blatt')).getAllByTestId('begleiter-waffe-ticks').map((e) => e.textContent!);
    expect(alle.some((t) => /bereitmachen/i.test(t) && /Fernkampfangriff/.test(t))).toBe(true);
  });
});
