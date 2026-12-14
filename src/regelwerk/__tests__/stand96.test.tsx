/**
 * Stand 96: Befunde der Abschlussprüfung (Charakter mit 5000 EP, Abenteuer, Begleiter).
 * - Werkstatt: Last höchstens auf die Hälfte senken (Grenze aus dem Grundwert des Gegenstands)
 * - Relikte: Waffenwerte über den Grundgegenstand (basisId), auch bei eigenem Namen
 * - Feinschliff: dieselbe Meisterschaft nur einmal
 * - Wesen-Baukasten: höchstens so viele Dienste wie die halbe Stufe (lokal mit Grimoires)
 */
import fs from 'fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { Katalog } from '../katalog';
import { basisAusDateien, grimoireDatei } from './hilfen';
import { erstelleKatalog, grimoireLesen } from '../laden';
import { qualitaetAus, qualitaetsRegeln, verbesserungHoechstens } from '../handwerk';
import { alleAusruestung, waffeImPaket } from '../ausruestung';
import { wahlenAnwenden, type GolemWahl } from '../golem';
import { basen, diensteHoechstens, wesenBaukastenWerte } from '../wesenBaukasten';
import type { Werteblock } from '../modifikationen';
import type { Begleiter } from '../../types';

const b = basisAusDateien();
const K0 = new Katalog(b.manifest, [b.basis]);

describe('Werkstatt: Last höchstens auf die Hälfte', () => {
  const v = qualitaetsRegeln(K0)!.verbesserungen.find(x => x.hoechstens_haelfte)!;
  it('Grenze aus dem Grundwert (übrig bleibt die Hälfte, kaufmännisch gerundet)', () => {
    expect(v).toBeTruthy();
    expect(verbesserungHoechstens(v, 4)).toBe(2);
    expect(verbesserungHoechstens(v, 5)).toBe(2);
    expect(verbesserungHoechstens(v, 1)).toBe(0);
    expect(verbesserungHoechstens(v)).toBeUndefined();
  });
  it('qualitaetAus meldet den Verstoß nur mit Grundwert', () => {
    expect(qualitaetAus({ [v.feld]: 3 }, K0, 4).fehler.length).toBe(1);
    expect(qualitaetAus({ [v.feld]: 2 }, K0, 4).fehler).toEqual([]);
  });
});

describe('Relikt-Waffe: Grundgegenstand über basisId', () => {
  it('eigener Name, Werte der Grundwaffe', () => {
    const w = alleAusruestung(K0).find(i => i.type === 'weapon')!;
    expect(waffeImPaket({ name: 'Eigener Reliktname', basisId: w.id }, K0)?.id).toBe(w.id);
    expect(waffeImPaket({ name: 'Eigener Reliktname' }, K0)).toBeNull();
  });
});

describe('Feinschliff: dieselbe Meisterschaft nur einmal', () => {
  it('zweite Wahl derselben Meisterschaft ist ein Verstoß', () => {
    const ms = Object.values(K0.eintraege).find(e => e.typ === 'meisterschaft' && Number(e.daten.schwelle) === 1)!;
    const fert = K0.get(ms.daten.fertigkeit)!;
    const werte = { attribute: {}, abgeleitet: {}, fertigkeiten: [{ id: fert.id, name: fert.name, wert: 6 }], waffen: [], merkmale: [], meisterschaften: '' } as unknown as Werteblock;
    const wahlen = [1, 2].map(n => ({ art: 'meisterschaft', schwelle: 1, text: 'frei', schluessel: `m#${n}`, quelle: `Q${n}` }) as unknown as GolemWahl);
    const v: string[] = [];
    wahlenAnwenden(K0, werte, wahlen, [], { 'm#1': ms.id, 'm#2': ms.id }, t => v.push(t), 'das Wesen');
    expect(v.filter(t => t.includes('schon vorhanden'))).toHaveLength(1);
  });
});

const ordner = process.env.FOKUS_GRIMOIRES;
describe.skipIf(!ordner || !fs.existsSync(grimoireDatei('magie')))('Wesen-Baukasten: Zahl der Dienste (lokal)', () => {
  let K: Katalog;
  beforeAll(() => {
    K = erstelleKatalog(b, [grimoireLesen(fs.readFileSync(grimoireDatei('magie'), 'utf-8'), b.manifest)]).katalog;
  });
  it('halbe Stufe, kaufmännisch gerundet', () => {
    expect(diensteHoechstens(K, 8)).toBe(4);
    expect(diensteHoechstens(K, 7)).toBe(4);
    expect(diensteHoechstens(K, 2)).toBe(1);
    expect(diensteHoechstens(K0, 8)).toBeNull();
  });
  it('mehr Dienste als erlaubt: Hinweis', () => {
    const basis = basen(K, 'beschwoerbar')[0];
    const module = Object.values(K.eintraege).filter(e => (e.typ === 'wesen_baukasten_modul' || e.typ === 'wesen_baukasten_rolle') && (e.daten.moegliche_dienste ?? []).length);
    const wesen: Begleiter = { id: basis.id, art: 'wesen', name: 'W', bausteine: [] };
    const w0 = wesenBaukastenWerte(K, wesen);
    const dienste = [...new Set(module.flatMap(e => (e.daten.moegliche_dienste ?? []).map((d: { id?: string }) => d.id).filter(Boolean)))] as string[];
    const zuviel = dienste.slice(0, (w0.diensteMax ?? 0) + 1);
    expect(wesenBaukastenWerte(K, { ...wesen, dienste: zuviel.slice(0, -1) }).hinweise.some(h => h.schluessel === 'dienste:anzahl')).toBe(false);
    expect(wesenBaukastenWerte(K, { ...wesen, dienste: zuviel }).hinweise.some(h => h.schluessel === 'dienste:anzahl')).toBe(true);
  });
});
