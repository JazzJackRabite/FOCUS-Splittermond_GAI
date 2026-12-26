/** Meisterschaften aus Grimoires für Zauber und Schutz (Stand 154), mit erfundenen Einträgen: nur die Felder der Datenseite zählen. */
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { basisAusDateien } from './hilfen';
import { Katalog } from '../katalog';
import { setzeAktivenKatalog } from '../bruecke';
import { dauerMal, gelernteMeisterschaften, heilungJeGrad, verstaerkungVerzehrtWeniger, wirkungsdauerFaktor, wirkungsweiteFaktor, zeitLassen } from '../meisterschaftswerte';
import { merkmaleDurchMeisterschaften } from '../kampfmeisterschaften';
import { bedingteSchadensreduktion, schadensResistenzen } from '../spieltisch';
import { situativeBoni, wirkungenDesCharakters } from '../wirkungen';
import { waffenMerkmale } from '../merkmale';
import { TakeDamageModal } from '../../components/play/TakeDamageModal';
import type { RegelPaket } from '../typen';

const b = basisAusDateien();
const ALLG = 'grw:meisterschaftsgruppe:allgemeine-magiemeisterschaften';
const m = (id: string, fertigkeit: string, daten: object) => ({ id: `testbuch:meisterschaft:${id}`, typ: 'meisterschaft', aktion: 'neu', name: `Probe ${id.toUpperCase()}`, quelle: { paket: 'testbuch', buch_seiten: [1] },
  daten: { schwelle: 1, fertigkeit, beschreibung: 'x', ...daten } });
const w = (daten: object) => ({ wirkungen_strukturiert: [{ traeger: 'selbst', gilt: 'bedingt', beleg: 'x', bedingung: 'Lage', ...daten }] });
const EINTRAEGE = [
  m('a', ALLG, { strukturiert: { wirkungsdauer_faktor: 2, wirkungsweite_faktor: 2, verstaerkung_verzehrt_weniger: 1, zeit_lassen: { zauberdauer_faktor: 2, eg: 1 } } }),
  m('b', 'grw:fertigkeit:heilungsmagie', { strukturiert: { heilung_je_grad: { erschoepft: 1, lp_je_grad: 3, grad_weniger: 1, typus: 'Leben' } } }),
  m('c', 'grw:fertigkeit:illusionsmagie', { strukturiert: { merkmal_erhoehen: { merkmal: 'grw:merkmal:scharf', alle_angriffe: true, ohne: { mehrere_wuerfel: 1, ein_wuerfel: 1 }, plus: { mehrere_wuerfel: 1, ein_wuerfel: 1 } } } }),
  m('d', 'grw:fertigkeit:felsmagie', w({ art: 'bonus', wert: 1, bezug: 'SR', gruppe: 'A' })),
  m('e', 'grw:fertigkeit:feuermagie', w({ art: 'immunitaet', schadensart: 'Feuerschaden', gilt: 'immer', gruppe: 'A' })),
  m('f', 'grw:fertigkeit:kampfmagie', w({ art: 'zusatzschaden', wert: 2, bezug: 'zauberschaden', alle_zauber: true, gegen_typus: 'Probewesen', gruppe: 'B' })),
];
const K = new Katalog(b.manifest, [b.basis, { info: { id: 'testbuch', titel: 'Testbuch', kuerzel: 'T', abhaengigkeiten: [], ladereihenfolge: 99, eintraege: EINTRAEGE.length } as never,
  paket: { format: 'splittermond-regelpaket', paket: { id: 'testbuch', titel: 'Testbuch', kuerzel: 'T' }, statistik: { eintraege: EINTRAEGE.length }, eintraege: EINTRAEGE } as unknown as RegelPaket } as never]);
const ms = (l: Record<string, string[]>) => { setzeAktivenKatalog(K, false); return gelernteMeisterschaften({ race: 'Mensch', strengthsList: [], weaknessesList: [], resourcesList: [], spellsList: [],
  masteries: Object.fromEntries(Object.entries(l).map(([f, n]) => [f, n.map((x) => ({ id: x, name: `Probe ${x} (S1)`, tier: 1, cost: 0, isFree: true, isCreationBonus: false, source: 'T' }))])) } as never, K); };
const wirkungen = (...ids: string[]) => wirkungenDesCharakters(K, ids.map((i) => `testbuch:meisterschaft:${i}`));
afterEach(() => setzeAktivenKatalog(null, false));

describe('Zauber', () => {
  it('gilt nur für die Schule, unter der die allgemeine Meisterschaft gelernt ist', () => {
    const l = ms({ Felsmagie: ['A'] });
    for (const f of [wirkungsdauerFaktor, wirkungsweiteFaktor]) { expect(f(l, 'Felsmagie', K)).toEqual({ faktor: 2, quelle: 'Probe A' }); expect(f(l, 'Feuermagie', K).faktor).toBe(1); }
    expect(verstaerkungVerzehrtWeniger(l, 'Felsmagie', K).wert).toBe(1);
    expect(verstaerkungVerzehrtWeniger(l, 'Feuermagie', K).wert).toBe(0);
    expect(zeitLassen(l, 'Felsmagie', K)).toEqual({ faktor: 2, eg: 1, quelle: 'Probe A' });
    expect(zeitLassen(l, 'Feuermagie', K)).toBeNull();
  });
  it('Dauer vervielfachen, mit richtiger Mehrzahl; ohne Zahl unverändert', () => {
    expect(['60 Ticks', '1 Stunde', '1 Tag', '3 Ticks', 'kanalisiert', undefined].map((d) => dauerMal(d, 2))).toEqual(['120 Ticks', '2 Stunden', '2 Tage', '6 Ticks', 'kanalisiert', undefined]);
    expect(dauerMal('1 Stunde', 1)).toBe('1 Stunde');
  });
  it('mehr Heilung je Zaubergrad: nur der genannte Typus, Grad 1 bringt nichts', () => {
    const l = ms({ Heilungsmagie: ['B'] });
    expect(heilungJeGrad(l, 'Heilungsmagie', 3, ['Leben'], K)).toEqual({ erschoepft: 1, lp: 6, quelle: 'Probe B' });
    expect(heilungJeGrad(l, 'Heilungsmagie', 1, ['Leben'], K)).toBeNull();
    expect(heilungJeGrad(l, 'Heilungsmagie', 3, ['Bann'], K)).toBeNull();
    expect(heilungJeGrad(l, 'Naturmagie', 3, ['Leben'], K)).toBeNull();
  });
  it('Zusatzschaden für alle Zauber zählt bei jeder Schule, aber nicht bei Angriffen', () => {
    setzeAktivenKatalog(K, false);
    const l = wirkungen('f');
    expect(situativeBoni(K, l, 'zauber', 'Feuermagie')).toMatchObject([{ schaden: { fest: 2 }, typus: 'Probewesen' }]);
    expect(situativeBoni(K, l, 'angriff', 'Klingenwaffen')).toEqual([]);
  });
});

describe('Angriff und Schutz', () => {
  it('Merkmal für alle Angriffe, auch mit Waffen anderer Fertigkeiten; vorhandenes steigt um 1', () => {
    setzeAktivenKatalog(K, false);
    const r = (merkmale: string) => merkmaleDurchMeisterschaften(waffenMerkmale(merkmale, K), { fertigkeit: 'Klingenwaffen', nahkampf: true, schaden: '1W6', meisterschaftIds: ['testbuch:meisterschaft:c'] }, K).posten;
    expect(r('')).toEqual(['Probe C: Scharf 1']);
    expect(r('Scharf 2')).toEqual(['Probe C: Scharf 2 → 3']);
  });
  it('Schadensdialog: SR in einer Lage anklickbar, Immunität setzt den Schaden der Art auf 0', () => {
    setzeAktivenKatalog(K, false);
    const l = wirkungen('d', 'e');
    expect(schadensResistenzen(l)).toEqual([{ schadensart: 'Feuerschaden', wert: 0, quelle: 'Probe E', faktor: 0 }]);
    render(<TakeDamageModal onClose={() => {}} maxLP={8} derivedSR={2} armorSR={2} currentSplitterPoints={0} activeTempHP={0} currentHealthSlots={[]}
      resistenzen={schadensResistenzen(l)} srInLage={bedingteSchadensreduktion(l)} onApplyDamage={() => {}} />);
    const sr = () => (document.body.textContent ?? '').match(/Brutto − (\d+) SR/)?.[1];
    expect(sr()).toBe('2');
    const knopf = within(screen.getByTestId('sr-in-lage')).getByRole('button', { name: /SR \+1 Probe D – Lage/ });
    fireEvent.click(knopf); expect(sr()).toBe('3');
    fireEvent.click(knopf); expect(sr()).toBe('2');
    fireEvent.click(screen.getByTestId('schadensart-Feuerschaden'));
    expect(document.body.textContent).toContain('= 0 Schaden');
    expect(screen.getByTestId('schaden-faktor').textContent).toBe('×0 (Probe E)');
  });
});
