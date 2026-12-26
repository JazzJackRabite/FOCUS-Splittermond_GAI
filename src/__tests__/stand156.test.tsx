/**
 * Stand 156: Dauern, die im Paket stehen, aber im Fenster fehlten – Gelegenheitsangriff und Löschen mit Meisterschaft,
 * Verkürzung durch das Mondzeichen (nur die Regel; die Wahl am Häkchen prüft eigener.test).
 */
import { describe, expect, it } from 'vitest';
import { baseCharacterReducer, DEFAULT_STATE } from '../hooks/useCharacterState';
import { setzeAktivenKatalog } from '../regelwerk/bruecke';
import { kampfhandlungKuerzer } from '../regelwerk/grwListen';
import { Katalog } from '../regelwerk/katalog';
import { abschuettelnTicks, angriffsTicks, tickAenderungen, type TickAenderung } from '../regelwerk/tickkosten';
import { zustandsverlauf } from '../regelwerk/zustaende';
import { basisAusDateien } from '../regelwerk/__tests__/hilfen';
import type { CharacterState } from '../types';

const b = basisAusDateien(); const K = new Katalog(b.manifest, [b.basis]); setzeAktivenKatalog(K, false);
const meister = (l: [string, string][]): TickAenderung[] => {
  const masteries: Record<string, { name: string }[]> = {};
  for (const [name, skill] of l) (masteries[skill] ??= []).push({ name });
  return tickAenderungen({ masteries } as never, K);
};
const kx = (aenderungen: TickAenderung[], benommen = 0) => ({ zuschlag: 0, benommen, aenderungen });

describe('Gelegenheitsangriff und Löschen', () => {
  const l = meister([['Opportunist', 'Stangenwaffen']]);
  it('3 Ticks schneller mit der Waffenfertigkeit der Meisterschaft, nur beim Gelegenheitsangriff, nie unter 3', () => {
    expect(angriffsTicks(10, true, kx(l), K, { skill: 'Stangenwaffen', gelegenheit: true })).toMatchObject({ gesamt: 7, schritte: [{ teile: ['WGS 10', 'Opportunist −3'] }] });
    expect(angriffsTicks(10, true, kx(l), K, { skill: 'Stangenwaffen' })!.gesamt).toBe(10);
    expect(angriffsTicks(10, true, kx(l), K, { skill: 'Klingenwaffen', gelegenheit: true })!.gesamt).toBe(10);
    expect(angriffsTicks(5, true, kx(l), K, { skill: 'Stangenwaffen', gelegenheit: true })!.gesamt).toBe(3);
  });
  it('Brennend löschen: 10 Ticks, mit Brandstifter 5; Benommen kommt dazu', () => {
    const grund = zustandsverlauf('Brennend')!.loeschen!.ticks;
    expect(abschuettelnTicks('Brennend', grund, kx([]))).toEqual({ ticks: 10, quelle: undefined });
    expect(abschuettelnTicks('Brennend', grund, kx(meister([['Brandstifter', 'Feuermagie']]), 1))).toEqual({ ticks: 6, quelle: 'Brandstifter' });
    // andere Aktionen aus Meisterschaften haben damit nichts zu tun
    expect(abschuettelnTicks('Brennend', grund, kx(meister([['Sammeln', 'Anführen']]))).ticks).toBe(10);
  });
});

describe('Mondzeichen, das eine Kampfhandlung verkürzt', () => {
  it('einfach 4 Ticks für 1 SP, ab Heldengrad 2 auch 6 Ticks für 2 SP, je mindestens 2; andere Mondzeichen nicht', () => {
    expect(kampfhandlungKuerzer('Der Blitz', 1, K).map((x) => [x.stufe, x.ticks, x.kosten, x.mindestens])).toEqual([['Gabe', 4, 1, 2]]);
    expect(kampfhandlungKuerzer('Der Blitz', 2, K).map((x) => [x.stufe, x.ticks, x.kosten, x.mindestens])).toEqual([['Gabe', 4, 1, 2], ['Verstärkt', 6, 2, 2]]);
    expect(kampfhandlungKuerzer('Der Fels', 4, K)).toEqual([]);
    expect(kampfhandlungKuerzer(undefined, 1, K)).toEqual([]);
  });
});

it('Splitterpunkte ausgeben zählt vom aktuellen Stand und nie unter 0', () => {
  let s = baseCharacterReducer({ ...DEFAULT_STATE, playState: { ...DEFAULT_STATE.playState, splitterPoints: 3 } } as CharacterState, { type: 'PLAY_SPLITTER_AUSGEBEN', payload: 2 });
  expect(s.playState.splitterPoints).toBe(1);
  s = baseCharacterReducer(s, { type: 'PLAY_SPLITTER_AUSGEBEN', payload: 2 });
  expect(s.playState.splitterPoints).toBe(0);
});
