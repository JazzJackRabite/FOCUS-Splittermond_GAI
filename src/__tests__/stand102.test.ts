/**
 * Stand 102: alle Wertekästen des Gegnerkapitels im Grundregelwerk-Paket (GRW S. 267–287), auch die 22 bisher fehlenden.
 */
import { describe, expect, it } from 'vitest';
import { Katalog } from '../regelwerk/katalog';
import { basisAusDateien } from '../regelwerk/__tests__/hilfen';

const b = basisAusDateien();
const K = new Katalog(b.manifest, [b.basis]);
const kreaturen = Object.values(K.eintraege).filter((e) => e.typ === 'kreatur');
const nach = (n: string) => kreaturen.find((e) => e.name === n)!;

describe('Gegnerkapitel vollständig', () => {
  it('51 Kreaturen; jede mit acht Attributen, abgeleiteten Werten und Typus', () => {
    expect(kreaturen).toHaveLength(51);
    for (const e of kreaturen) {
      expect(Object.keys(e.daten.attribute), e.id).toHaveLength(8);
      expect(Number(String(e.daten.abgeleitete_werte.LP)), e.id).toBeGreaterThan(0);
      expect(e.daten.felder.typus, e.id).toBeTruthy();
    }
  });
  it('neu: Geisterwolf, Oger, Rattling, Söldner u. a. mit Waffentabelle aus dem Paket', () => {
    for (const n of ['Geisterwolf', 'Oger', 'Rattling', 'Söldner', 'Orkspäher', 'Hydra', 'Walddrache', 'Zaubermeister']) {
      const e = nach(n);
      expect(e, n).toBeTruthy();
      expect(e.daten.waffen.length, n).toBeGreaterThan(0);
      for (const w of e.daten.waffen) {
        expect(w.wert, `${n} ${w.name}`).toMatch(/^\d+$/);
        expect(w.wgs, `${n} ${w.name}`).toMatch(/^\d+$/);
      }
    }
    // mehrzeiliger Waffenname und Spalte Reichweite („Reichw.“)
    const bogen = nach('Orkspäher').daten.waffen.find((w: { name: string }) => w.name === 'Kurzbogen');
    expect(bogen.reichweite).toMatch(/m$/);
    expect(nach('Söldner').daten.waffen.map((w: { name: string }) => w.name)).toEqual(['Körper', 'Leichte Armbrust', 'Streithammer']);
  });
});
