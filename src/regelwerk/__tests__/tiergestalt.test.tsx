/** Tiergestalt (GRW S. 218–219): Formen, Wesen, anteiliger Schaden, Optionalregel, Dialog. */
import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { aktiverKatalog } from '../bruecke';
import { anteilig, ausruestungInTiergestalt, gestalt, gestaltLeben, gestaltPasst, moeglicheGestalten, monstergradEinzel, tiergestaltRegeln, werteInTiergestalt } from '../tiergestalt';
import { baseCharacterReducer, DEFAULT_STATE } from '../../hooks/useCharacterState';
import { CharacterContext } from '../../context/CharacterContext';
import { Tiergestalt } from '../../components/play/Tiergestalt';
import { archetypen, archetypZuCharakter } from '../archetypen';
import { referenceCharacterResources } from '../../utils/gameResourceManager';
import { calculateCharacter } from '../../utils/characterCalculations';
import type { CharacterState } from '../../types';

const namen = (z: string) => moeglicheGestalten(`grw:zauber:${z}`).filter((g) => g.quelle === 'GRW').map((g) => g.name);

describe('Tiergestalt aus dem Paket', () => {
  it('vier Formen mit Belegen aus Regel und Zauber', () => {
    const r = tiergestaltRegeln()!;
    expect(r.formen.map((f) => f.name)).toEqual(['Kleintierform', 'Tierform', 'Vogelform', 'Bestienform']);
    for (const f of r.formen) expect(f.belege.map((b) => b.id)).toEqual(expect.arrayContaining([f.zauber, 'grw:regel:magie-regeln:tiergestalt']));
    expect([r.lastHoechstens, r.schadenAnteilig, r.gesteFormelFehlen, r.mondzeichenBehalten]).toEqual([6, true, true, true]);
  });

  it('Monstergrad als Einzelgegner: Wert vor dem Spiegelstrich, „0-“ unter 0', () => {
    expect([monstergradEinzel('2 / 1'), monstergradEinzel('0- / 0-'), monstergradEinzel('3'), monstergradEinzel('')]).toEqual([2, -0.5, 3, null]);
  });

  it('Wesen je Form nach Typus, Größenklasse, Monstergrad und Flugfähigkeit', () => {
    expect(namen('kleintierform')).toEqual(['Skorpion']);
    expect(namen('tierform')).toEqual(expect.arrayContaining(['Wolf', 'Jaguar', 'Skorpion']));
    expect(namen('tierform')).not.toContain('Löwe'); // GK 6
    expect(namen('vogelform')).toEqual(['Taube']); // Adler und Falke sind größer als GK 1
    expect(namen('bestienform')).toEqual(expect.arrayContaining(['Ghul', 'Bär', 'Hai']));
    expect(namen('bestienform')).not.toContain('Skelett'); // weder Monster noch Tier
    const f = tiergestaltRegeln()!.formen[1];
    expect(gestaltPasst(f, gestalt('grw:kreatur:adler')!).gruende).toEqual(['nicht flugfähig']);
  });

  it('Schaden anteilig, kaufmännisch gerundet, hin und zurück', () => {
    expect(anteilig({ schaden: 10 }, 20, 30)).toEqual({ schaden: 15, betaeubung: 0, kanalisiert: 0 });
    expect(anteilig({ schaden: 3, betaeubung: 2 }, 35, 20)).toEqual({ schaden: 2, betaeubung: 1, kanalisiert: 0 });
    expect(anteilig({ schaden: 5 }, 0, 20)).toEqual({ schaden: 0, betaeubung: 0, kanalisiert: 0 });
  });

  it('Rückverwandlung schreibt den Schaden anteilig in die Lebenspunkte des Helden', () => {
    const slots = Array.from({ length: 36 }, (_, i) => ({ type: (i < 7 ? 'consumed' : 'empty') as 'consumed' | 'empty' }));
    let s: CharacterState = { ...DEFAULT_STATE, playState: { ...DEFAULT_STATE.playState, healthSlots: slots } };
    s = baseCharacterReducer(s, { type: 'PLAY_TIERGESTALT_BEGINN', payload: { gestalt: 'grw:kreatur:wolf', zauber: 'grw:zauber:tierform', gesamtHeld: 35, gesamtTier: 20 } });
    expect(s.playState.tiergestalt!.zustand).toEqual({ schaden: 4, betaeubung: 0, kanalisiert: 0 });
    expect(s.playState.healthSlots.filter((x) => x.type === 'consumed')).toHaveLength(7); // ruht
    s = baseCharacterReducer(s, { type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', amount: 6, maxLP: 7 } });
    expect(s.playState.tiergestalt!.zustand.schaden).toBe(10);
    s = baseCharacterReducer(s, { type: 'PLAY_TIERGESTALT_ENDE', payload: { gesamtHeld: 35, gesamtTier: 20 } });
    expect(s.playState.tiergestalt).toBeUndefined();
    expect(s.playState.healthSlots.filter((x) => x.type === 'consumed')).toHaveLength(18); // 10/20 × 35 = 17,5 → 18
    expect(s.playState.healthSlots).toHaveLength(36);
  });

  it('Ausrüstung: nur Getragenes zählt, Grenze Last 6', () => {
    expect(ausruestungInTiergestalt([{ weight: 4, equipped: true }, { weight: 2, quantity: 2, equipped: true }, { weight: 9 }])).toEqual({ last: 8, hoechstens: 6, zuViel: true });
  });

  it('Optionalregel: körperliche Werte und Merkmale vom Tier (ohne Feigling/Taktiker), Magieschulen vom Helden', () => {
    const j = gestalt('grw:kreatur:jaguar')!;
    const w = werteInTiergestalt(j, { attribute: { AUS: 3, BEW: 2, INT: 2, KON: 2, MYS: 4, STA: 1, VER: 3, WIL: 3 }, abgeleitet: { FO: 24, GW: 18, INI: 8 },
      fertigkeiten: { Feuermagie: 9, Schmieden: 4 } })!;
    const jw = j.eintrag.daten.attribute;
    expect(w.attribute.find((a) => a.kuerzel === 'BEW')).toEqual({ kuerzel: 'BEW', wert: String(jw.BEW), quelle: 'tier' });
    expect(w.attribute.find((a) => a.kuerzel === 'MYS')).toEqual({ kuerzel: 'MYS', wert: '4', quelle: 'held' });
    expect(w.abgeleitet.find((a) => a.kuerzel === 'FO')!.wert).toBe('24');
    expect(w.ohneMerkmale).toEqual(['Feigling', 'Taktiker']);
    expect(w.merkmale).toContain('Hitzeresistenz 1');
    expect(w.fertigkeiten.find((f) => f.name === 'Feuermagie')).toEqual({ name: 'Feuermagie', wert: 9, quelle: 'held' });
    expect(w.fertigkeiten.find((f) => f.name === 'Schmieden')?.quelle).toBe('spielleitung');
    expect(w.waffen!.length).toBeGreaterThan(0);
    expect(gestaltLeben(j).stufen).toHaveLength(5);
  });
});

describe('Karte im Spielmodus', () => {
  it('Form und Wesen wählen, verwandeln', () => {
    const k = aktiverKatalog()!;
    const c = referenceCharacterResources(archetypZuCharakter(archetypen(k)[0].id, k)!) as CharacterState;
    const calc = calculateCharacter(c);
    const aktionen: { type: string; payload?: { gestalt?: string; gesamtTier?: number } }[] = [];
    render(
      <CharacterContext.Provider value={{ state: c, dispatch: (a) => aktionen.push(a as never), calc: calc as never }}>
        <Tiergestalt />
      </CharacterContext.Provider>);
    fireEvent.click(screen.getByTestId('form-tierform'));
    fireEvent.change(screen.getByTestId('tiergestalt-wesen'), { target: { value: 'grw:kreatur:wolf' } });
    fireEvent.click(screen.getByTestId('tiergestalt-beginn'));
    const l = gestaltLeben(gestalt('grw:kreatur:wolf')!);
    expect(aktionen[0]).toMatchObject({ type: 'PLAY_TIERGESTALT_BEGINN', payload: { gestalt: 'grw:kreatur:wolf', gesamtTier: l.lp * l.stufen.length } });
  });

  it('in Tiergestalt: LP des Wesens, Hinweise, Werte der Optionalregel', () => {
    const k = aktiverKatalog()!;
    const c0 = referenceCharacterResources(archetypZuCharakter(archetypen(k)[0].id, k)!) as CharacterState;
    const c = { ...c0, playState: { ...c0.playState, tiergestalt: { gestalt: 'grw:kreatur:wolf', zauber: 'grw:zauber:tierform', zustand: { schaden: 2 }, optional: true } } };
    render(
      <CharacterContext.Provider value={{ state: c, dispatch: () => {}, calc: calculateCharacter(c) as never }}>
        <Tiergestalt />
      </CharacterContext.Provider>);
    const l = gestaltLeben(gestalt('grw:kreatur:wolf')!);
    expect(screen.getByTestId('tiergestalt-lp').textContent).toContain(`LP ${l.lp * l.stufen.length - 2} / ${l.lp * l.stufen.length}`);
    expect(screen.getByTestId('tiergestalt').textContent).toContain('ohne Geste und Formel: -12');
    expect(screen.getByTestId('tiergestalt-werte').textContent).toContain('nicht: Feigling');
  });
});
