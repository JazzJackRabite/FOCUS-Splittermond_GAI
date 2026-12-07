/** Systemanpassungen (GRW S. 262): Überlagerung des Katalogs und Wirkungen aus dem Paket. */
import React from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CharacterContext } from '../../context/CharacterContext';
import { baseCharacterReducer, DEFAULT_STATE } from '../../hooks/useCharacterState';
import { validateCharacterImport } from '../../utils/importValidation';
import { SystemanpassungenWahl } from '../../components/common/SystemanpassungenWahl';
import { Katalog } from '../katalog';
import { basisAusDateien } from './hilfen';
import { aktiverKatalog, setzeAktivenKatalog, setzeSystemanpassungen } from '../bruecke';
import { aenderungAnwenden, aktiveAnpassungen, anpassungsWirkungen, aufgeloest, mitAnpassungen, ohneAnpassungen, systemanpassungen } from '../systemanpassungen';
import { standardGesundheitsstufen, lpKaestchen } from '../schadenUndHeilung';
import { ruheregeln } from '../spielwirkungen';
import { kostenZauber, mindestpunkteZauber } from '../steigerungsregeln';
import { abgeleiteteWerte } from '../abgeleitet';
import { erschaffungsGrenzen } from '../grwListen';
import { patzerSenkung } from '../zaubervorgang';
import { archetypen, archetypZuCharakter } from '../archetypen';
import { referenceCharacterResources } from '../../utils/gameResourceManager';
import { calculateCharacter } from '../../utils/characterCalculations';
import type { CharacterState } from '../../types';

const basis = basisAusDateien();
const K = new Katalog(basis.manifest, [basis.basis]);
let vorher: ReturnType<typeof aktiverKatalog>;
beforeAll(() => { vorher = aktiverKatalog(); setzeAktivenKatalog(K, false); });
afterEach(() => setzeSystemanpassungen([], false));
afterAll(() => setzeAktivenKatalog(vorher, false));

const A = { Ausstrahlung: 2, Beweglichkeit: 2, Intuition: 2, Konstitution: 3, Mystik: 3, Stärke: 2, Verstand: 2, Willenskraft: 2 };

describe('Systemanpassungen aus dem Paket', () => {
  it('vier Anpassungen; „Kein Erbarmen“ löst sich in beide Teile auf', () => {
    expect(systemanpassungen(K).map((a) => a.name)).toEqual(['Nur gewöhnliche Sterbliche', 'Wer blutet, stirbt', 'Kein Erbarmen', 'Magie ist überall!']);
    expect(aufgeloest(K, ['kein_erbarmen']).map((a) => a.schluessel)).toEqual(['nur_sterbliche', 'wer_blutet_stirbt']);
    expect(aufgeloest(K, ['kein_erbarmen', 'nur_sterbliche', 'unbekannt'])).toHaveLength(2);
    expect(mitAnpassungen(K, [])).toBe(K);
    for (const a of systemanpassungen(K)) for (const b of a.belege) expect(b.id).toBe('grw:regel:welt-regeln:systemanpassungen');
  });

  it('Änderungen: Feld setzen, Element entfernen, teilen (kaufmännisch), vom Vorgänger übernehmen', () => {
    const d = { l: [{ n: 'a', x: 1, y: 3 }, { n: 'b', x: 3, y: 9 }, { n: 'c', x: 6, y: 15 }] };
    aenderungAnwenden(d, { eintrag: '', pfad: ['l', '*', 'y'], teilen: 2 });
    aenderungAnwenden(d, { eintrag: '', pfad: ['l'], vom_vorgaenger: 'x' });
    aenderungAnwenden(d, { eintrag: '', pfad: ['l', { n: 'b' }], entfernen: true });
    aenderungAnwenden(d, { eintrag: '', pfad: ['l', { n: 'c' }, 'n'], setzen: 'z' });
    expect(d.l).toEqual([{ n: 'a', x: 1, y: 2 }, { n: 'z', x: 3, y: 8 }]);
  });

  it('Wer blutet, stirbt: ohne Schwer verletzt, Ruhephase einfache KON, Heiltränke zehnfach; das Original bleibt', () => {
    const W = mitAnpassungen(K, ['wer_blutet_stirbt']);
    expect(standardGesundheitsstufen(W).map((s) => s.name)).toEqual(['Unverletzt', 'Angeschlagen', 'Verletzt', 'Todgeweiht']);
    expect(standardGesundheitsstufen(K)).toHaveLength(5);
    expect(lpKaestchen(10, W)).toBe(lpKaestchen(10, K) - 10);
    expect([ruheregeln(W).lpFaktor, ruheregeln(K).lpFaktor, ruheregeln(W).foFaktor]).toEqual([1, 2, 2]);
    expect(W.get('grw:alchemikum:heiltrank-leicht')!.daten.preis).toEqual({ text: '50 L', telare: 5000 });
    expect(K.get('grw:alchemikum:heiltrank-leicht')!.daten.preis).toEqual({ text: '5 L', telare: 500 });
    expect(abgeleiteteWerte(W, A, 'grw:rasse:menschen').werte.LP_gesamt).toBe(abgeleiteteWerte(W, A, 'grw:rasse:menschen').werte.LP * 4);
    expect(ohneAnpassungen(W)).toBe(K);
    expect(anpassungsWirkungen(W).zustaende_ohne_selbstende).toEqual(['Blutend', 'Verwundet']);
  });

  it('Magie ist überall!: Fokus ×4, Zauberschwellen eine Stufe tiefer, Zauber-EP halbiert, Ruhephase WIL ×4, +6 Fertigkeitspunkte, Patzer −2', () => {
    const M = mitAnpassungen(K, ['magie_ueberall']);
    expect(abgeleiteteWerte(M, A, 'grw:rasse:menschen').werte.FO).toBe(2 * abgeleiteteWerte(K, A, 'grw:rasse:menschen').werte.FO);
    expect([0, 1, 2, 3, 4, 5].map((g) => mindestpunkteZauber(g, M))).toEqual([1, 1, 3, 6, 9, 12]);
    expect([0, 1, 2, 3, 4, 5].map((g) => kostenZauber(g, M))).toEqual([1, 2, 3, 5, 6, 8]);
    expect(ruheregeln(M).foFaktor).toBe(4);
    expect(erschaffungsGrenzen(M).fertigkeitPunkte).toBe(erschaffungsGrenzen(K).fertigkeitPunkte + 6);
    const c = referenceCharacterResources(archetypZuCharakter(archetypen(K)[0].id, K)!) as CharacterState;
    expect(patzerSenkung(c, 'Feuermagie', M).stufen).toBe(patzerSenkung(c, 'Feuermagie', K).stufen + 2);
  });

  it('am aktiven Charakter: aktiverKatalog() überlagert, Splitterpunkte 0 bei Nur gewöhnliche Sterbliche', () => {
    const c = referenceCharacterResources(archetypZuCharakter(archetypen(K)[0].id, K)!) as CharacterState;
    const sp = calculateCharacter(c).splinterPoints;
    expect(sp).toBeGreaterThan(0);
    setzeSystemanpassungen(['kein_erbarmen'], false);
    expect(aktiveAnpassungen(aktiverKatalog()).map((a) => a.schluessel)).toEqual(['nur_sterbliche', 'wer_blutet_stirbt']);
    expect(aktiverKatalog()).toBe(aktiverKatalog()); // zwischengespeichert
    expect(calculateCharacter(c).splinterPoints).toBe(0);
    expect(standardGesundheitsstufen()).toHaveLength(4);
    // Fokus und Lebenspunkte des Charakters folgen der Überlagerung (abgeleitete Werte über aktiverKatalog())
    const fo = calculateCharacter({ ...c, systemanpassungen: [] }).maxFO;
    setzeSystemanpassungen(['magie_ueberall'], false);
    // Differenz = (MYS + WIL) × 2, also positiv und gerade
    expect(calculateCharacter(c).maxFO - fo).toBeGreaterThan(0);
    expect((calculateCharacter(c).maxFO - fo) % 2).toBe(0);
    setzeSystemanpassungen([], false);
    expect(aktiverKatalog()).toBe(K);
    expect(calculateCharacter(c).splinterPoints).toBe(sp);
  });
});

describe('Wahl in den Einstellungen', () => {
  it('Häkchen setzen die Systemanpassung am Charakter; „Kein Erbarmen“ schließt beide Teile ein', () => {
    const aktionen: unknown[] = [];
    const zeige = (gewaehlt?: string[]) => render(
      <CharacterContext.Provider value={{ state: { ...DEFAULT_STATE, systemanpassungen: gewaehlt }, dispatch: (a) => aktionen.push(a), calc: {} as never }}>
        <SystemanpassungenWahl />
      </CharacterContext.Provider>);
    const { unmount } = zeige();
    fireEvent.click(screen.getByTestId('sysanp-magie_ueberall'));
    expect(aktionen).toEqual([{ type: 'SET_SYSTEMANPASSUNGEN', payload: ['magie_ueberall'] }]);
    expect(screen.getByTestId('systemanpassungen').textContent).toContain('Patzertabelle −2 Stufen');
    unmount();
    zeige(['kein_erbarmen']);
    expect((screen.getByTestId('sysanp-nur_sterbliche') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByTestId('sysanp-wer_blutet_stirbt') as HTMLInputElement).disabled).toBe(true);
  });
});

describe('Speichern und Laden', () => {
  it('die Wahl übersteht Laden des Charakters und Import', () => {
    const s = baseCharacterReducer(DEFAULT_STATE, { type: 'LOAD_STATE', payload: { ...DEFAULT_STATE, systemanpassungen: ['magie_ueberall'] } });
    expect(s.systemanpassungen).toEqual(['magie_ueberall']);
    expect(validateCharacterImport({ ...DEFAULT_STATE, systemanpassungen: ['kein_erbarmen', 3] }).systemanpassungen).toEqual(['kein_erbarmen']);
  });
});
