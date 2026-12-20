/**
 * Stand 76: Regeln mit festen Werten aus dem Paket (Felder `strukturiert`, Datenseite kernregeln.py mit Belegsätzen):
 * 0-EG-Grenze ohne Fertigkeitspunkte und knapp misslungen (GRW S. 17), fehlende Geste/Formel, herausragend Fokus sparen,
 * Patzerstufe senken (S. 198, 201, 73), Stärken (S. 72–73), Blutend/Brennend, Angsterfüllt/Rasend, Geblendet (S. 168).
 */
import { describe, expect, it } from 'vitest';
import { erfolgsgrade, knappAlsMisserfolg, ohnePunkteBegrenzen } from '../regelwerk/proben';
import { gesenkteZeile, gesteFormelMalus, herausragendFokusSparen, patzerSenkung } from '../regelwerk/zaubervorgang';
import { lichtVerbesserung, staerkenFeld, zustaendeFuerAbzuege } from '../regelwerk/staerkenfelder';
import { erzwungeneWurfart, sichtObergrenze, zustandsverlauf } from '../regelwerk/zustaende';
import { DEFAULT_STATE } from '../hooks/useCharacterState';
import type { CharacterState } from '../types';

const mit = (staerken: { name: string; level?: number }[], extra: Partial<CharacterState> = {}): CharacterState =>
  ({ ...DEFAULT_STATE, strengthsList: staerken.map((s, i) => ({ id: `s${i}`, name: s.name, level: s.level ?? 1 })), ...extra } as unknown as CharacterState);

describe('Proben', () => {
  it('ohne Fertigkeitspunkte höchstens 0 EG, Triumph bleibt', () => {
    const e = erfolgsgrade(29, 20); // 3 EG
    expect(e.eg).toBe(3);
    expect(ohnePunkteBegrenzen(e).eg).toBe(0);
    const knappGelungen = erfolgsgrade(20, 20);
    expect(ohnePunkteBegrenzen(knappGelungen)).toBe(knappGelungen);
    const misslungen = erfolgsgrade(12, 20);
    expect(ohnePunkteBegrenzen(misslungen)).toBe(misslungen);
  });
  it('knapp misslungen wahlweise als Misserfolg mit −1 EG', () => {
    const k = erfolgsgrade(19, 20);
    expect(k.eg).toBe(0);
    const m = knappAlsMisserfolg(k)!;
    expect(m.eg).toBe(-1);
    expect(m.gelungen).toBe(false);
    expect(knappAlsMisserfolg(erfolgsgrade(14, 20))).toBeNull();
    expect(knappAlsMisserfolg(erfolgsgrade(22, 20))).toBeNull();
  });
});

describe('Zaubervorgang', () => {
  it('Geste und Formel', () => {
    expect(gesteFormelMalus(false, false)).toBe(0);
    expect(gesteFormelMalus(true, false)).toBe(-6);
    expect(gesteFormelMalus(false, true)).toBe(-6);
    expect(gesteFormelMalus(true, true)).toBe(-12);
  });
  it('herausragend gelungen spart einen Fokuspunkt', () => {
    expect(herausragendFokusSparen()).toBe(1);
  });
  it('Patzerstufe senken: Stärke Stabile Magie, Zeile verschieben', () => {
    expect(patzerSenkung(mit([]), 'Feuermagie').stufen).toBe(0);
    const s = patzerSenkung(mit([{ name: 'Stabile Magie' }]), 'Feuermagie');
    expect(s.stufen).toBe(1);
    const zeilen = [{ von: 1 }, { von: 6 }, { von: 11 }];
    expect(gesenkteZeile(zeilen, zeilen[2], 1)).toBe(zeilen[1]);
    expect(gesenkteZeile(zeilen, zeilen[0], 1)).toBeNull();
    expect(gesenkteZeile(zeilen, zeilen[1], 0)).toBe(zeilen[1]);
  });
});

describe('Stärken', () => {
  it('Dämmersicht, Resistenzen, Lastesel, Entfernungssinn', () => {
    expect(lichtVerbesserung(mit([]))).toBeNull();
    expect(lichtVerbesserung(mit([{ name: 'Dämmersicht' }]))).toMatchObject({ stufen: 2, nichtAbStufe: 5 });
    expect(staerkenFeld(mit([{ name: 'Hitzeresistenz' }]), 'hitzestufe_weniger').summe).toBe(1);
    expect(staerkenFeld(mit([{ name: 'Kälteresistenz' }]), 'kaeltestufe_weniger').summe).toBe(1);
    expect(staerkenFeld(mit([{ name: 'Entfernungssinn' }]), 'reichweite_eg_weniger').summe).toBe(1);
    expect(staerkenFeld(mit([{ name: 'Natürliche Waffe' }]), 'waffenlos_echter_schaden').summe).toBe(1);
  });
  it('Ausdauernd halbiert Erschöpft (kaufmännisch gerundet, GRW S. 11) und verdoppelt die KON für Überanstrengung', () => {
    const z = [{ key: 'Erschöpft', level: 3 }, { key: 'Blutend', level: 2 }];
    expect(zustaendeFuerAbzuege(mit([]), z)).toBe(z);
    const h = zustaendeFuerAbzuege(mit([{ name: 'Ausdauernd' }]), z);
    expect(h.find((x) => x.key === 'Erschöpft')!.level).toBe(2);
    expect(h.find((x) => x.key === 'Blutend')!.level).toBe(2);
    expect(zustaendeFuerAbzuege(mit([{ name: 'Ausdauernd' }]), [{ key: 'Erschöpft', level: 1 }])[0].level).toBe(1);
    expect(staerkenFeld(mit([{ name: 'Ausdauernd' }]), 'ueberanstrengung_kon_faktor').werte).toEqual([2]);
  });
});

describe('Zustände', () => {
  it('Blutend und Brennend je Intervall', () => {
    expect(zustandsverlauf('Blutend')).toMatchObject({ ticks: 15, lpJeStufe: 3 });
    expect(zustandsverlauf('Brennend')).toMatchObject({ ticks: 15, schadenJeStufe: '1W6', loeschen: { ticks: 10, stufen: 1 } });
    expect(zustandsverlauf('Lahm')).toBeNull();
  });
  it('Angsterfüllt und Rasend erzwingen die Wurfart', () => {
    expect(erzwungeneWurfart([])).toBeNull();
    expect(erzwungeneWurfart([{ key: 'Angsterfüllt' }])).toEqual({ art: 'safe', zustand: 'Angsterfüllt' });
    expect(erzwungeneWurfart([{ key: 'Rasend' }])).toEqual({ art: 'risk', zustand: 'Rasend' });
  });
  it('Geblendet: Zustand und Licht höchstens −12', () => {
    expect(sichtObergrenze([{ key: 'Blutend', level: 2 }])).toBeNull();
    expect(sichtObergrenze([{ key: 'Geblendet', level: 3 }])).toEqual({ grenze: -12, zustandsMalus: -6, zustand: 'Geblendet' });
    expect(sichtObergrenze([{ key: 'Geblendet', level: 6 }])!.zustandsMalus).toBe(-8);
  });
});
