/**
 * Heilkunde am Begleiter (GRW S. 139–141): Probe des Abenteurers gegen 20 + Wundabzug, bei Wesen außerhalb der fünf
 * Spielerrassen +5 bzw. +10, außer mit passender Meisterschaft; eine Probe je Tag, der Bonus gilt in der nächsten Ruhephase.
 */
import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { baseCharacterReducer, DEFAULT_STATE } from '../../hooks/useCharacterState';
import { CharacterContext } from '../../context/CharacterContext';
import { BegleiterView } from '../../features/begleiter/BegleiterView';
import { validateCharacterImport } from '../../utils/importValidation';
import { setzeAktivenKatalog } from '../bruecke';
import { ruhephaseBegleiter } from '../begleiterRast';
import { heilkundeVerbuchen } from '../heilkunde';
import { Katalog } from '../katalog';
import { basisAusDateien } from './hilfen';
import type { Begleiter, CharacterAction, CharacterState } from '../../types';

const b = basisAusDateien(); const K = new Katalog(b.manifest, [b.basis]); setzeAktivenKatalog(K, false);
vi.mock('../RegelwerkContext', () => ({ useRegelwerk: () => ({ katalog: K, status: 'bereit', meldungen: [] }) }));
afterEach(cleanup);

const wolf: Begleiter = { id: 'grw:kreatur:wolf', art: 'tier', name: 'Wolf', rufname: 'Grauzahn', zustand: { schaden: 8, zustaende: [{ id: 'z', key: 'Blutend', level: 2 }] } };
const KON = Number(K.get('grw:kreatur:wolf')!.daten.attribute.KON);
let stand: CharacterState, sende: (a: CharacterAction) => void;
const Rahmen: React.FC<{ start: Partial<CharacterState> }> = ({ start }) => {
  const [state, dispatch] = React.useReducer(baseCharacterReducer, { ...DEFAULT_STATE, ...start });
  stand = state; sende = dispatch;
  return <CharacterContext.Provider value={{ state, dispatch, calc: { heldengrad: { maxSkill: 6 }, getSkillTotal: () => 12, getSkillValue: () => 6 } as never }}><BegleiterView /></CharacterContext.Provider>;
};
const meister = (id: string) => ({ masteries: { Heilkunde: [{ id: 'm', name: `${K.get(id)!.name} (S1)`, tier: 1 as const, cost: 0, isFree: true, source: 'GRW', skill: 'Heilkunde' }] } }) as unknown as Partial<CharacterState>;
const oeffnen = () => fireEvent.click(within(screen.getByTestId('begleiter-vitals')).getByRole('button', { name: /Heilen/ }));
const probe = () => screen.getByTestId('heilkunde-probe');
const tisch = (n: number) => fireEvent.change(screen.getByTestId('heilkunde-wert'), { target: { value: String(n) } });

it('Tier: Zuschlag für weit verbreitete und seltene Wesen, Bonus in der nächsten Ruhephase, eine Probe je Tag', () => {
  render(<Rahmen start={{ begleiter: [wolf] }} />);
  oeffnen();
  // 8 Schaden bei 6 LP je Stufe: Wundabzug 2
  expect(probe().textContent).toContain('Heilkunde-Probe gegen 27');
  fireEvent.click(within(probe()).getByRole('button', { name: /selten/ }));
  expect(probe().textContent).toContain('Heilkunde-Probe gegen 32');
  fireEvent.click(within(probe()).getByRole('button', { name: /weit verbreitet/ }));
  tisch(33); // 27 + 6: gelungen, 2 EG
  fireEvent.click(screen.getByTestId('heilkunde-anwenden'));
  expect(stand.begleiter![0].zustand!.heilkunde).toEqual({ schaden: true, ruhephaseBonus: 3 });
  oeffnen();
  expect(screen.getByTestId('heilkunde-gesperrt')).toBeTruthy();
  // neuer Tag: wieder erlaubt, der Bonus bleibt bis zur Ruhephase
  act(() => sende({ type: 'PLAY_NEUER_TAG' }));
  expect(stand.begleiter![0].zustand!.heilkunde).toEqual({ ruhephaseBonus: 3 });
  const r = ruhephaseBegleiter(K, 'tier', stand.begleiter![0].zustand!, K.get('grw:kreatur:wolf')!.daten.attribute);
  expect(r.zustand.schaden).toBe(8 - 2 * KON - 3);
  expect(r.zustand.heilkunde).toBeUndefined();
  expect(r.teile.join()).toContain('Heilkunde +3');
});

it('Misslingen schadet dem Tier; ein Zustand sinkt mit der Probe', () => {
  render(<Rahmen start={{ begleiter: [wolf] }} />);
  oeffnen(); tisch(20); // 7 darunter: 2 negative EG
  fireEvent.click(screen.getByTestId('heilkunde-anwenden'));
  expect(stand.begleiter![0].zustand!.schaden).toBeGreaterThan(8);
  oeffnen();
  fireEvent.click(screen.getByTestId('heilkunde-ziel-zustand'));
  tisch(40);
  fireEvent.click(screen.getByTestId('heilkunde-anwenden'));
  expect(stand.begleiter![0].zustand!.zustaende).toEqual([]);
  expect(stand.begleiter![0].zustand!.heilkunde!.zustaende).toEqual(['Blutend']);
});

it.each([['Tier', 'Typus Tier'], ['alle', 'kein Zuschlag']])('Meisterschaft gegen den Zuschlag (%s): kein Zuschlag vorgewählt', (typus, text) => {
  const id = Object.values(K.eintraege).find((e) => e.typ === 'meisterschaft' && e.daten.strukturiert?.andere_wesen_ignorieren === typus)!.id;
  render(<Rahmen start={{ begleiter: [wolf], ...meister(id) }} />);
  oeffnen();
  expect(probe().textContent).toContain('Heilkunde-Probe gegen 22');
  expect(screen.getByTestId('heilkunde-ohne-zuschlag').textContent).toContain(text);
  fireEvent.click(within(probe()).getByRole('button', { name: /selten/ }));
  expect(probe().textContent).toContain('gegen 32');
  fireEvent.click(screen.getByTestId('heilkunde-ohne-zuschlag'));
  expect(probe().textContent).toContain('gegen 22');
});

it('Gefolge gehört zu den Spielerrassen: ohne Zuschlag', () => {
  render(<Rahmen start={{ begleiter: [{ id: 'grw:kultur:zwingard', art: 'gefolge', name: 'Zwingard', rasse: 'grw:rasse:menschen', zustand: { schaden: 1 } }] }} />);
  oeffnen();
  expect(probe().textContent).toContain('Heilkunde-Probe gegen 20');
  expect(within(probe()).queryByRole('button', { name: /selten/ })).toBeNull();
});

it('Buchung und Import', () => {
  const z = [{ id: 'a', level: 3 }, { id: 'c', level: 1 }];
  expect(heilkundeVerbuchen({ gefoerdert: true, ruhephaseBonus: 2 }, z, { art: 'zustand', zustand: { id: 'a', key: 'Blutend' }, stufeNeu: 1, zaehlt: false, foerdern: 5 }))
    .toEqual({ stand: { gefoerdert: true, ruhephaseBonus: 2 }, zustaende: [{ id: 'a', level: 1 }, { id: 'c', level: 1 }] });
  const r = validateCharacterImport({ ...DEFAULT_STATE, begleiter: [{ ...wolf, zustand: { schaden: 1, heilkunde: { schaden: true, zustaende: ['Blutend', 3], ruhephaseBonus: 4, x: 1 } } }] });
  expect(r.begleiter![0].zustand!.heilkunde).toEqual({ schaden: true, zustaende: ['Blutend'], ruhephaseBonus: 4 });
});
