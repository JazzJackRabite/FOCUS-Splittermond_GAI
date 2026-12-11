/** Stand 92: Wundschock (GRW S. 172–173), Kraftvoller Rundumschlag (GRW S. 97), Rufzauber für beschworene Wesen. */
import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useCharacterState } from '../../hooks/useCharacterState';
import { zusatzschadenBeiManoever } from '../kampfmeisterschaften';
import { executeAttackDamageRoll } from '../../utils/combatRules';
import { aktiverKatalog } from '../bruecke';
import { rufbareStufe } from '../begleiter';

describe('Wundschock', () => {
  it('erster echter Punkt auf Todgeweiht: Probe offen; misslungen bewusstlos', () => {
    const { result } = renderHook(() => useCharacterState());
    act(() => {
      result.current.dispatch({ type: 'PLAY_RESET', payload: { maxLP: 4, maxFocus: 8, maxSplitter: 3 } });
      result.current.dispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', maxLP: 4, amount: 16 } });
    });
    expect(result.current.state.playState.wundschock).toBeUndefined();
    act(() => { result.current.dispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', maxLP: 4, amount: 1 } }); });
    expect(result.current.state.playState.wundschock).toEqual({ fertigkeit: 'Zähigkeit', schwierigkeit: 20 });
    act(() => { result.current.dispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', maxLP: 4, amount: 1 } }); });
    act(() => { result.current.dispatch({ type: 'PLAY_WUNDSCHOCK', payload: { misslungen: true } }); });
    expect(result.current.state.playState.wundschock).toBeUndefined();
    expect(result.current.state.playState.conditions.some((c) => c.key === 'Bewusstlos')).toBe(true);
  });
});

describe('Kraftvoller Rundumschlag', () => {
  const ids = ['grw:meisterschaft:hiebwaffen:kraftvoller-rundumschlag'];
  const rund = 'grw:meisterschaft:allgemeine-nahkampfmeisterschaften:rundumschlag';
  it('+2 je Ziel nur mit Rundumschlag und Hiebwaffe', () => {
    expect(zusatzschadenBeiManoever('Hiebwaffen', ids, [rund])).toEqual({ wert: 2, quellen: ['Kraftvoller Rundumschlag +2'] });
    expect(zusatzschadenBeiManoever('Hiebwaffen', ids, []).wert).toBe(0);
    expect(zusatzschadenBeiManoever('Klingenwaffen', ids, [rund]).wert).toBe(0);
  });
  it('kommt nach der Halbierung dazu', () => {
    const r = executeAttackDamageRoll({ baseFormula: '1W6+5', egBonusDamage: 0, damageMultiplier: 0.5, zusatzNachHalbierung: 2, zufall: () => 0.99 } as never);
    expect(r.grossDamage).toBe(Math.round(11 * 0.5) + 2);
  });
});

describe('Rufzauber', () => {
  it('ohne Rufzauber im Paket wird nichts geprüft', () => {
    const k = aktiverKatalog()!;
    expect(rufbareStufe(k, undefined, []).betroffen).toBe(false);
  });
});
