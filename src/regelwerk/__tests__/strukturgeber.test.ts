/** Strukturgeber herstellen (GRW S. 254–255): Fortschritt je Schule, Voraussetzungen, Zeit je Probe. */
import { describe, expect, it } from 'vitest';
import { probenregeln } from '../proben';
import { aktiverKatalog } from '../bruecke';
import { artefaktRegeln, artefaktAnteile, artefaktProjekt, artefaktVoraussetzungen, artefaktZeit, projektFortschritt } from '../handwerk';

const GEHOER = { name: 'Gehör verbessern', grad: 1, schule: 'Stärkungsmagie' };

describe('Strukturgeber herstellen', () => {
  it('Beispiel aus dem Buch: GW +1 und ein Zauber des 1. Grades → je 4 Fortschrittspunkte', () => {
    expect(artefaktAnteile({ gw: 1, kw: 0, zauber: [GEHOER] })).toEqual([
      { fertigkeiten: ['Bannmagie', 'Schutzmagie'], fp: 4, text: 'GW +1' },
      { fertigkeiten: ['Stärkungsmagie'], fp: 4, text: 'Gehör verbessern' },
    ]);
    expect(artefaktProjekt(4)).toMatchObject({ schwierigkeit: 28, zielFp: 8 });
  });

  it('Voraussetzungen: Zauberfinger in Bann- oder Schutzmagie; Kenntnis des Zaubers und eine der Meisterschaften', () => {
    const zf = { name: 'Zauberfinger' };
    expect(artefaktVoraussetzungen({ gw: 1, kw: 0, zauber: [GEHOER] }, {}, [])).toHaveLength(3);
    expect(artefaktVoraussetzungen({ gw: 1, kw: 0, zauber: [GEHOER] }, { Bannmagie: [zf] }, ['Gehör verbessern'])).toEqual([]);
    const nurFeuer = artefaktVoraussetzungen({ gw: 1, kw: 0, zauber: [GEHOER] }, { Feuermagie: [zf] }, ['Gehör verbessern']);
    expect(nurFeuer).toHaveLength(1);
    expect(nurFeuer[0]).toContain('Bann- oder Schutzmagie');
    // zweite Meisterschaft der Voraussetzung für Grad 2 (Arkane Kunde), Name aus dem Paket
    const r = artefaktRegeln()!; const id2 = r.wirkungen.find((w) => w.art === 'zauber' && w.grad === 2)!.voraussetzung_formal!.meisterschaft_eine![1];
    expect(artefaktVoraussetzungen({ gw: 0, kw: 0, zauber: [{ name: 'X', grad: 2, schule: 'Feuermagie' }] }, { 'Arkane Kunde': [{ name: aktiverKatalog()!.get(id2)!.name }] }, ['X'])).toEqual([]);
  });

  it('Zeit je Probe und halbe Zeit bei herausragendem Gelingen', () => {
    expect([artefaktZeit('strukturgeber'), artefaktZeit('einmalig')]).toEqual(['ein halber Tag', '1 Stunde']);
    const v = artefaktProjekt(2)!.verlauf;
    const herausragend = probenregeln().stufen[0].einstufung;
    expect(projektFortschritt(v, { gelungen: true, eg: 5, einstufung: herausragend, patzer: false, triumph: false } as never, 2).halbeZeit).toBe(true);
    expect(projektFortschritt(v, { gelungen: true, eg: 1, einstufung: 'gelungen', patzer: false, triumph: false } as never, 2).halbeZeit).toBe(false);
  });
});
