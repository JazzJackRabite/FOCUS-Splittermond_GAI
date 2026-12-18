/**
 * Stand 104: Nachtests für Zeilen der Prüfliste, deren Spalte „Test“ auf eine Datei zeigte, die die Regel nicht prüft
 * (Abgleich Regelname ↔ Testinhalt vom 18.12.2026). Jede Regel wird hier am Verhalten festgehalten; Zahlen kommen aus
 * dem GRW-Paket, nicht aus dem Gedächtnis.
 */
import React from 'react';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Katalog } from '../regelwerk/katalog';
import { basisAusDateien } from '../regelwerk/__tests__/hilfen';
import { setzeAktivenKatalog } from '../regelwerk/bruecke';
import { heldengrade } from '../regelwerk/steigerungsregeln';
import { abgeleiteteWerte, ABGELEITET_ID, ERSCHAFFUNG_ID } from '../regelwerk/abgeleitet';
import { pruefeErschaffung } from '../regelwerk/erschaffung';
import { kampfwerte } from '../regelwerk/zauberwerte';
import { useAttributeHandlers } from '../hooks/useAttributeHandlers';
import { useCharacterState } from '../hooks/useCharacterState';
import { useCalculations } from '../hooks/useCalculations';
import { calculateCharacter } from '../utils/characterCalculations';
import { CharacterContext } from '../context/CharacterContext';
import { PlaySessionProvider } from '../context/PlaySessionContext';
import { PlaySharedVitals } from '../components/play/PlaySharedVitals';
import { grwGesundheitsstufen } from '../regelwerk/grwListen';
import type { AttrMap, CharacterAction } from '../types';

const b = basisAusDateien();
const K = new Katalog(b.manifest, [b.basis]);
beforeAll(() => setzeAktivenKatalog(K, false));
afterAll(() => setzeAktivenKatalog(null, false));
const R = K.get(ABGELEITET_ID)!.daten.strukturiert;
const ATTR = { Ausstrahlung: 2, Beweglichkeit: 3, Intuition: 2, Konstitution: 2, Mystik: 2, Stärke: 2, Verstand: 2, Willenskraft: 2 };

describe('Attribute: Höchstwert Startwert +1 je Heldengrad, im vierten Startwert +4 (GRW S. 11, 88)', () => {
  it('Paket: Heldengrad n erlaubt n Steigerungen je Attribut', () => {
    const hg = heldengrade(K)!;
    expect(hg.map((h) => h.maxAttrMod)).toEqual(hg.map((h) => h.nr));
    expect(hg.at(-1)!.maxAttrMod).toBe(hg.length);
  });
  it('Steigerung über die Grenze des Heldengrads wird abgelehnt, darunter ausgeführt', () => {
    const aktionen: CharacterAction[] = [];
    const inc = { Stärke: 1 } as unknown as AttrMap;
    const { result } = renderHook(() => useAttributeHandlers({
      state: { attrBase: {} as AttrMap, attrIncrements: inc, raceBonusAttrs: [], mode: 'xp', race: '' },
      calc: { creationUsage: { attrMin: 1, attrMax: 3, attr: 0, attrLimit: 18 } as never, heldengrad: { maxAttrMod: 1 }, xpAvailable: 1000 },
      dispatch: (a) => { aktionen.push(a); },
    }));
    act(() => result.current.modAttrXP('Stärke', 1));
    expect(aktionen).toHaveLength(0);
    act(() => result.current.modAttrXP('Mystik', 1));
    expect(aktionen.map((a) => a.type)).toEqual(['MOD_ATTR_XP']);
  });
  it('Erschaffung: Attributspunkte außerhalb der Paketgrenzen sind ein Fehler', () => {
    const A = K.get(ERSCHAFFUNG_ID)!.daten.strukturiert.attribute;
    const zuHoch = { ...ATTR, Stärke: A.maximum + 1, Beweglichkeit: 1 };
    const befunde = pruefeErschaffung(K, { rasse: 'grw:rasse:alben', attribute: zuHoch }).befunde.map((x) => x[1]);
    expect(befunde.some((t) => t.includes(`erlaubt ${A.minimum}–${A.maximum}`))).toBe(true);
  });
});

describe('Geschwindigkeit = BEW + GK, minus halbe Behinderung (GRW S. 15, 165)', () => {
  const gsw = (ruest: string[], attr = ATTR) => abgeleiteteWerte(K, attr, 'grw:rasse:menschen', [], 1, ruest).werte.GSW;
  const beh = (id: string) => K.get(id)!.daten.behinderung as number;
  it('ohne Rüstung: BEW + GK', () => {
    expect(gsw([])).toBe(ATTR.Beweglichkeit + K.get('grw:rasse:menschen')!.daten.groessenklasse);
  });
  it('halbe Behinderung, kaufmännisch gerundet (Paket: Rundungsregel)', () => {
    expect(R.rundung.art).toBe('kaufmännisch');
    for (const id of ['grw:ruestung:leder-mittel', 'grw:ruestung:kette-schwer']) {
      expect(gsw([], { ...ATTR, Stärke: 4 }) - gsw([id], { ...ATTR, Stärke: 4 }), id).toBe(Math.trunc(beh(id) / 2 + 0.5));
    }
  });
  it('fehlende Mindeststärke erhöht die Behinderung', () => {
    const id = 'grw:ruestung:kette-schwer';
    const fehlt = K.get(id)!.daten.mindest_staerke - 1;
    const mit = gsw([id], { ...ATTR, Stärke: 1 }); const ohne = gsw([], { ...ATTR, Stärke: 1 });
    expect(ohne - mit).toBe(Math.trunc((beh(id) + fehlt) / 2 + 0.5));
  });
});

describe('Wundabzüge auf Initiative und Geschwindigkeit (GRW S. 157, 172)', () => {
  it('ab der zweiten Gesundheitsstufe: GSW sinkt um den Wundabzug, INI steigt (kleiner ist besser)', () => {
    const stufen = R.gesundheitsstufen as { stufe: number; wundabzug: number }[];
    const u = abgeleiteteWerte(K, ATTR, 'grw:rasse:menschen', [], 1, [], 1).werte;
    for (const st of stufen.slice(1)) {
      const v = abgeleiteteWerte(K, ATTR, 'grw:rasse:menschen', [], 1, [], st.stufe).werte;
      expect(v.GSW, `Stufe ${st.stufe}`).toBe(Math.max(0, u.GSW + st.wundabzug));
      expect(v.INI, `Stufe ${st.stufe}`).toBe(u.INI - st.wundabzug);
    }
  });
});

describe('Höchstbonus aus Zauberei und Ausrüstung je Heldengrad (GRW S. 18, 88–89)', () => {
  it('Paket: Höchstbonus je Heldengrad; abgeleiteteWerte übernimmt ihn', () => {
    for (const [hg, wert] of Object.entries(R.hoechstbonus.je_quelle_nach_heldengrad)) {
      expect(abgeleiteteWerte(K, ATTR, 'grw:rasse:menschen', [], Number(hg)).hoechstbonus).toBe(wert);
    }
  });
  it('Zauberboni auf VTD werden auf den Höchstbonus begrenzt, mit Hinweis', () => {
    // ein Zauber des GRW mit VTD-Bonus über dem Höchstbonus des ersten Heldengrads
    const hb = R.hoechstbonus.je_quelle_nach_heldengrad['1'];
    const z = Object.values(K.eintraege).find((e) => e.typ === 'zauber' && (e.daten.spielwerte?.werte ?? [])
      .some((x: { bezug: string; wert: number; lage?: boolean }) => x.bezug === 'VTD' && !x.lage && x.wert > hb))!;
    const ohne = kampfwerte(K, [{ id: 'z', name: z.name } as never]);
    expect(ohne.vtd).toBeGreaterThan(hb);
    const mit = kampfwerte(K, [{ id: 'z', name: z.name } as never], hb);
    expect(mit.vtd).toBe(hb);
    expect(mit.hinweise.join(' ')).toMatch(/Höchstbonus/);
  });
  it('Ausrüstung: VTD-Bonus über dem Höchstbonus wird begrenzt', () => {
    const hb = R.hoechstbonus.je_quelle_nach_heldengrad['1'];
    const r = Object.values(K.eintraege).find((e) => e.typ === 'ruestung' && Number(e.daten.vtd_bonus) > hb)!;
    const a = abgeleiteteWerte(K, { ...ATTR, Stärke: 5, Beweglichkeit: 5 }, 'grw:rasse:menschen', [], 1, [r.id]);
    const ohne = abgeleiteteWerte(K, { ...ATTR, Stärke: 5, Beweglichkeit: 5 }, 'grw:rasse:menschen', [], 1, []);
    expect(a.werte.VTD - ohne.werte.VTD).toBe(hb);
    expect(a.hinweise.join(' ')).toMatch(/Höchstbonus/);
  });
});

describe('Feinschliff: freie Meisterschaft nur in Fertigkeiten mit 6 Punkten und Schwelle 1 (GRW S. 25–26)', () => {
  it('freie Meisterschaft ohne 6 Punkte in der Fertigkeit ist ein Befund', () => {
    const m = Object.values(K.eintraege).find((e) => e.typ === 'meisterschaft' && e.daten.schwelle === 1 && String(e.daten.fertigkeit ?? '').startsWith('grw:fertigkeit:'))!;
    const befunde = pruefeErschaffung(K, { rasse: 'grw:rasse:alben', attribute: ATTR, freie_meisterschaften: [m.id] }).befunde.map((x) => x[1]);
    expect(befunde.some((t) => t.startsWith('Feinschliff: freie Meisterschaft in'))).toBe(true);
  });
  it('freie Meisterschaft mit höherer Schwelle ist ein Befund', () => {
    const m = Object.values(K.eintraege).find((e) => e.typ === 'meisterschaft' && Number(e.daten.schwelle) > 1)!;
    const befunde = pruefeErschaffung(K, { rasse: 'grw:rasse:alben', attribute: ATTR, freie_meisterschaften: [m.id] }).befunde.map((x) => x[1]);
    expect(befunde.some((t) => t.includes('muss Schwelle 1 haben'))).toBe(true);
  });
});

describe('Schwächen: Splitterpunkt bei Spielnachteil, auch über den Startwert (GRW S. 81, 83)', () => {
  it('je Schwäche ein Knopf; Klick erhöht die Splitterpunkte über den Startwert', () => {
    localStorage.clear();
    let sp = -1;
    const Huelle: React.FC = () => {
      const { state, dispatch } = useCharacterState();
      const calc = useCalculations(state);
      sp = state.playState.splitterPoints;
      React.useEffect(() => {
        dispatch({ type: 'ADD_WEAKNESS', payload: { name: 'Neugierig' } } as never);
        dispatch({ type: 'ADD_WEAKNESS', payload: { name: 'Jähzornig' } } as never);
      }, []);
      return <CharacterContext.Provider value={{ state, dispatch, calc }}><PlaySessionProvider><PlaySharedVitals /></PlaySessionProvider></CharacterContext.Provider>;
    };
    render(<Huelle />);
    const knoepfe = screen.getAllByTestId('schwaeche-ausgespielt');
    expect(knoepfe.map((k) => k.textContent)).toEqual(['Neugierig +1 SP', 'Jähzornig +1 SP']);
    const vorher = sp;
    fireEvent.click(knoepfe[0]); fireEvent.click(knoepfe[1]);
    expect(sp).toBe(vorher + 2);
  });
});

describe('Schaden: oberste freie Gesundheitsstufe, Wundabzug ab der zweiten Stufe (GRW S. 172)', () => {
  it('Schaden füllt die Felder von oben; Wundabzug erst, wenn die erste Stufe voll ist', () => {
    localStorage.clear();
    const stufen = grwGesundheitsstufen();
    expect(stufen[0].wundabzug).toBe(0);
    expect(stufen[1].wundabzug).toBeLessThan(0);
    const { result } = renderHook(() => useCharacterState());
    const lp = calculateCharacter(result.current.state).maxLP;
    expect(lp).toBeGreaterThan(1);
    act(() => result.current.dispatch({ type: 'PLAY_RESET', payload: { maxLP: lp, maxFocus: 8, maxSplitter: 3 } }));
    act(() => result.current.dispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', maxLP: lp, amount: lp } }));
    const s = result.current.state.playState.healthSlots;
    expect(s.slice(0, lp).every((x) => x.type === 'consumed')).toBe(true);
    expect(s.slice(lp).every((x) => x.type === 'empty')).toBe(true);
    // erste Stufe genau voll: noch kein Wundabzug
    expect(calculateCharacter(result.current.state).currentWoundPenalty).toBe(0);
    // ein Punkt mehr: zweite Stufe, ihr Wundabzug
    act(() => result.current.dispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', maxLP: lp, amount: 1 } }));
    expect(calculateCharacter(result.current.state).currentWoundPenalty).toBe(stufen[1].wundabzug);
  });
});
