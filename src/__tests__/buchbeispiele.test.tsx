/**
 * Gegenprobe gegen die Rechenbeispiele des Grundregelwerks (Stand 106). Jede Zahl steht im Beispieltext des Pakets;
 * der Test prüft, dass die Funktionen des Editors zum selben Ergebnis kommen.
 */
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getSkillXpCost, calculateItemCost } from '../utils/costCalculations';
import { calculateAttackEG } from '../utils/combatRules';
import { kampfsituationen } from '../regelwerk/kampflage';
import { abwehrErhoehung, aktiveAbwehrRegel } from '../regelwerk/abwehr';
import { erfolgsgrade, erweiterteRegeln } from '../regelwerk/proben';
import { qualitaetAus } from '../regelwerk/handwerk';
import { useCharacterState } from '../hooks/useCharacterState';
import { calculateCharacter } from '../utils/characterCalculations';
import { aktiverKatalog } from '../regelwerk/bruecke';

const beispiel = (id: string, satz: string) => {
  const t = aktiverKatalog()!.get(id)!.daten.text as string;
  expect(t).toContain(satz);
};

describe('Rechenbeispiele des Grundregelwerks', () => {
  it('Steigerung (GRW S. 87): 5 → 6 kostet 3, 6 → 7 kostet 5, ein Zauber des 2. Grades 6 EP', () => {
    beispiel('grw:regel:steigerung-regeln:erfahrungspunkte-einsetzen', 'Hierzu muss er 8 Erfahrungspunkte aufwenden: 3, um die Fertigkeit von 5 auf 6 zu steigern, plus 5, um sie von 6 auf 7 zu steigern.');
    expect(getSkillXpCost(6)).toBe(3);
    expect(getSkillXpCost(7)).toBe(5);
    expect(calculateItemCost('spell', 2)).toBe(6);
  });
  it('Meisterschaft nachträglich auf der zweiten Schwelle (GRW S. 92): 10 EP', () => {
    beispiel('grw:regel:fertigkeiten-regeln:meisterschaften-erhalten', 'kauft er nachträglich für 10');
    expect(calculateItemCost('mastery', 2)).toBe(10);
  });
  it('Gegenstandsqualität (GRW S. 142): Schaden +1, Schwerpunkt +1, 1 Tick schneller = Qualität 5', () => {
    beispiel('grw:regel:herstellung-regeln:gegenstandsqualitaet', 'benötigt 5 Qualitätsstufen');
    expect(qualitaetAus({ schaden: 1, schwerpunkt_bonus: 1, wgs: 1 })).toEqual({ qualitaet: 5, fehler: [] });
  });
  it('Nahkampfangriff (GRW S. 160): Cederion 6 + 3 + 4, Wurf 11 → 24 gegen VTD 19 → 1 EG', () => {
    beispiel('grw:regel:kampf-regeln:nahkampfhandlungen', 'Damit erreicht er ein Gesamtergebnis von 24 und liegt 5 Punkte über der Verteidigung des Gegners, was 1 Erfolgsgrad bedeutet.');
    const e = calculateAttackEG(5 + 6 + 6 + 3 + 4, 19);
    expect(e.eg).toBe(1);
    expect(e.isSuccess).toBe(true);
  });
  it('Aktive Abwehr (GRW S. 164): 8 + 12 = 20 gegen 15 → 1 EG → Verteidigung 19 wird 21', () => {
    beispiel('grw:regel:kampf-regeln:verteidigungshandlungen', 'Cederions Schwierigkeit für den Angriff ist daher 21 statt 19');
    const r = aktiveAbwehrRegel()!;
    const e = erfolgsgrade(20, r.schwierigkeit);
    expect(e.eg).toBe(1);
    expect(19 + abwehrErhoehung(r, true, e.eg)).toBe(21);
  });
  it('Taktischer Vorteil (GRW S. 166): zwei Vorteile = +6, einer = +3', () => {
    beispiel('grw:regel:kampf-regeln:taktischer-vorteil', 'insgesamt also einen Bonus in Höhe von 6 Punkten');
    const v = kampfsituationen().taktischerVorteil!.bonus;
    expect(2 * v).toBe(6);
    expect(v).toBe(3);
  });
  it('Überzahl (GRW S. 170): sechs gegen drei = +3, fünf gegen drei = +2', () => {
    beispiel('grw:regel:kampf-regeln:ueberzahl', 'erhält jeder Rattling einen Bonus in Höhe von 3 Punkten');
    const u = kampfsituationen().ueberzahl!;
    const bonus = (wir: number, sie: number) => Math.min(u.hoechstens, Math.max(0, wir - sie) * u.bonusJeKaempfer);
    expect(bonus(6, 3)).toBe(3);
    expect(bonus(5, 3)).toBe(2);
  });
  it('Erweiterte Probe (GRW S. 20): höchstens so viele Proben wie die Summe der Attribute (BEW 4 + STÄ 2 = 6)', () => {
    beispiel('grw:regel:proben-regeln:teilerfolge-und-maximale-probenanzahl', 'also darf sie maximal 6 Proben ablegen');
    expect(erweiterteRegeln()!.hoechstzahlAusAttributen).toBe(true);
  });
  it('Schaden (GRW S. 172): 2 Punkte über die erste Stufe hinaus → Angeschlagen, Wundabzug 1', () => {
    beispiel('grw:regel:kampf-regeln:schaden', 'Erleidet er also unverletzt 11 Punkte Schaden, verliert er alle Punkte in der Stufe Unverletzt und 2 Punkte in der Stufe Angeschlagen.');
    localStorage.clear();
    const { result } = renderHook(() => useCharacterState());
    const lp = calculateCharacter(result.current.state).maxLP;
    act(() => result.current.dispatch({ type: 'PLAY_RESET', payload: { maxLP: lp, maxFocus: 8, maxSplitter: 3 } }));
    act(() => result.current.dispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', maxLP: lp, amount: lp + 2 } }));
    const c = calculateCharacter(result.current.state);
    expect(c.currentWoundPenalty).toBe(-1);
    expect(c.currentHealthLevelName).toBe('Angeschlagen');
    expect(result.current.state.playState.healthSlots.filter((s) => s.type === 'consumed').length).toBe(lp + 2);
    // Wirkung auf Initiative und Geschwindigkeit in der Anzeige: nachtest104.test.tsx
  });
  it('Schadensarten (GRW S. 173): Betäubung zählt nicht für Wundabzüge; echter Schaden verschiebt sie nach unten', () => {
    beispiel('grw:regel:kampf-regeln:zusammenspiel-der-schadensarten', 'Falls Arrou mindestens 5 Punkte weiteren echten Schaden erhält, würde er als angeschlagen gelten');
    localStorage.clear();
    const { result } = renderHook(() => useCharacterState());
    const lp = calculateCharacter(result.current.state).maxLP;
    expect(lp).toBeGreaterThan(4);
    act(() => result.current.dispatch({ type: 'PLAY_RESET', payload: { maxLP: lp, maxFocus: 8, maxSplitter: 3 } }));
    // wie im Beispiel: ein Punkt weniger als die LP als Betäubung, dann 4 echte Punkte
    act(() => result.current.dispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'exhausted', maxLP: lp, amount: lp - 1 } }));
    act(() => result.current.dispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', maxLP: lp, amount: 4 } }));
    let s = result.current.state.playState.healthSlots;
    expect(s.slice(0, 4).every((x) => x.type === 'consumed')).toBe(true);
    expect(s.filter((x) => x.type === 'exhausted').length).toBe(lp - 1);
    expect(calculateCharacter(result.current.state).currentWoundPenalty).toBe(0);
    // weitere echte Punkte bis über die erste Stufe: angeschlagen
    act(() => result.current.dispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', maxLP: lp, amount: lp - 4 } }));
    expect(calculateCharacter(result.current.state).currentWoundPenalty).toBe(0);
    act(() => result.current.dispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', maxLP: lp, amount: 1 } }));
    s = result.current.state.playState.healthSlots;
    expect(calculateCharacter(result.current.state).currentWoundPenalty).toBe(-1);
    expect(s.filter((x) => x.type === 'exhausted').length).toBe(lp - 1);
  });
});
