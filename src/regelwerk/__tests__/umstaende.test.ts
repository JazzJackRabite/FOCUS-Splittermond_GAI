/** Fertigkeiten mit „&“ im Editor und „und“ im Paket: bedingte und dauerhafte Boni, Schwerpunkte (Stand 161) */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { basisAusDateien } from './hilfen';
import { Katalog } from '../katalog';
import { setzeAktivenKatalog } from '../bruecke';
import { fertigkeitsBoni, situativeBoni, wirkungenDesCharakters, type CharakterWirkung } from '../wirkungen';
import { grwFertigkeitsKategorien } from '../grwListen';

const b = basisAusDateien();
const K = new Katalog(b.manifest, [b.basis]);
beforeAll(() => setzeAktivenKatalog(K, false));
afterAll(() => setzeAktivenKatalog(null, false));
const boni = (id: string, fertigkeit: string) => situativeBoni(K, wirkungenDesCharakters(K, [id]), 'probe', fertigkeit).map((x) => x.wert);

describe('Fertigkeiten mit „&“', () => {
  it('bedingte Boni werden angeboten', () => {
    expect(boni('grw:meisterschaft:geschichte-und-mythen:feldforschung', 'Schlösser & Fallen')).toEqual([3]);
    expect(boni('grw:staerke:gutes-gedaechtnis', 'Geschichte & Mythen')).toEqual([3]);
    expect(boni('grw:meisterschaft:schloesser-und-fallen:schloesserhammer', 'Schlösser & Fallen')).toEqual([3]);
    expect(boni('grw:meisterschaft:schloesser-und-fallen:schloesserhammer', 'Geschichte & Mythen')).toEqual([]);
  });
  it('jede Fertigkeit, auf die eine Wirkung im Paket verweist, wird im Editor gefunden', () => {
    const alle = Object.values(grwFertigkeitsKategorien(K)).flat() as string[];
    const liste = Object.values(K.eintraege).filter((e) => e.typ === 'fertigkeit' && Array.isArray(e.daten.attribute)).map((e) => ({ status: 'verrechnet', quelle: 'x', quelleName: 'Probe', quelleTyp: 'staerke',
      wirkung: { art: 'bonus', wert: 1, bezug: 'fertigkeit', fertigkeit_refs: [{ id: e.id, text: e.name }], traeger: 'selbst', gilt: 'immer', beleg: 'x', gruppe: 'A' } }) as unknown as CharakterWirkung);
    expect(liste.length).toBeGreaterThan(40);
    expect(Object.keys(fertigkeitsBoni(K, liste)).filter((n) => !alle.includes(n))).toEqual([]);
  });
});
