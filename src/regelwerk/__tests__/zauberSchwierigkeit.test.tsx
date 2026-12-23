/**
 * Angaben aus Grimoires kommen vollständig an (Stand 115). Schwierigkeit der Zauber: Zauber aus Grimoires tragen dieselben Angaben wie die des Grundregelwerks – fester Wert
 * oder Widerstand des Ziels – bis in den Zauberdialog. Ohne Angabe trägt der Spieler sie ein; geschätzt wird nichts.
 */
import React from 'react';
import fs from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Katalog } from '../katalog';
import { grimoireLesen } from '../laden';
import { setzeAktivenKatalog, zauberAlsSpell } from '../bruecke';
import { grwZauber } from '../grwListen';
import { getMasteryDetails, getResolvedMasteries, getResolvedSpells, getSpellDetails, referenceCharacterResources } from '../../utils/gameResourceManager';
import { getFullSpellInfo } from '../../utils/magicRules';
import { CastSpellModal } from '../../components/play/CastSpellModal';
import type { RegelPaket } from '../typen';
import type { CharacterState, Spell } from '../../types';
import { basisAusDateien, GRIMOIRE_ORDNER, istGrimoireDatei } from './hilfen';

const b = basisAusDateien();
const zauber = (name: string, daten: object) => ({ id: `testbuch:zauber:${name.toLowerCase()}`, typ: 'zauber', aktion: 'neu', name, quelle: { paket: 'testbuch', buch_seiten: [1] },
  daten: { schulen: [{ id: 'grw:fertigkeit:kampfmagie', schule: 'Kampfmagie', grad: 1 }], kosten: '4', zauberdauer: '2 Ticks', wirkung: 'Test.', ...daten } });
const TESTBUCH = { format: 'splittermond-regelpaket', schema_version: 1, paket: { id: 'testbuch', titel: 'Testbuch', kuerzel: 'T' }, statistik: { eintraege: 2 },
  eintraege: [
    { id: 'testbuch:meisterschaft:m', typ: 'meisterschaft', aktion: 'neu', name: 'Testmal', quelle: { paket: 'testbuch', buch_seiten: [1] }, daten: { schwelle: 1, fertigkeit: 'grw:fertigkeit:kampfmagie', beschreibung: 'x', mehrfach_waehlbar: { anzahl: 4 } } },
    { id: 'testbuch:meisterschaft:g', typ: 'meisterschaft', aktion: 'neu', name: 'Testzug', quelle: { paket: 'testbuch', buch_seiten: [1] }, daten: { schwelle: 1, fertigkeit: 'grw:meisterschaftsgruppe:allgemeine-magiemeisterschaften', beschreibung: 'x' } },
    { id: 'testbuch:meisterschaft:s', typ: 'meisterschaft', aktion: 'neu', name: 'Testje', quelle: { paket: 'testbuch', buch_seiten: [1] }, daten: { schwelle: 1, fertigkeit: 'grw:fertigkeit:kampfmagie', beschreibung: 'x', je_schwerpunkt: true } },
    zauber('Testfest', { schwierigkeit: '23', schwierigkeit_strukturiert: { art: 'fest', wert: 23 } }), zauber('Testziel', { schwierigkeit: 'KW', schwierigkeit_strukturiert: { art: 'KW' } })] } as unknown as RegelPaket;
const mitTestbuch = () => { const k = new Katalog(b.manifest, [b.basis, { info: { id: 'testbuch', titel: 'Testbuch', kuerzel: 'T', abhaengigkeiten: [], ladereihenfolge: 99, eintraege: 2 } as never, paket: TESTBUCH } as never]); setzeAktivenKatalog(k, false); return k; };
const zeige = (spell: Partial<Spell>) => render(<CastSpellModal spell={{ school: 'Kampfmagie', grade: 1, cost: '4', source: 'T', ...spell } as Spell} schoolSkillTotal={10} schoolSkillName="Kampfmagie"
  availableFocus={20} maxFO={20} focusState={{ exhausted: 0, channeled: 0, consumed: 0 }} splitterpunkte={0} onSpendSplitterpunkt={() => {}} onClose={() => {}} onCastSuccess={() => {}} onCastFailure={() => {}} />);

afterEach(() => setzeAktivenKatalog(null, false));

describe('Zauber aus Grimoires', () => {
  it('tragen festen Wert bzw. Widerstand in Liste, Nachschlagen und gespeichertem Zauber', () => {
    const k = mitTestbuch();
    const liste = getResolvedSpells();
    expect(liste.find((s) => s.name === 'Testfest')).toMatchObject({ difficulty: '23', difficultyType: 'fest', difficultyValue: 23 });
    expect(liste.find((s) => s.name === 'Testziel')).toMatchObject({ difficultyType: 'KW' });
    expect(getSpellDetails('Testfest', 'Kampfmagie')).toMatchObject({ difficultyValue: 23 });
    expect(zauberAlsSpell(k, 'testbuch:zauber:testziel')).toMatchObject({ difficultyType: 'KW' });
    // vor Stand 115 gelernt: ohne die Felder gespeichert, wird nachgeschlagen
    expect(getFullSpellInfo({ name: 'Testfest', school: 'Kampfmagie', grade: 1, cost: '4', source: 'T' } as Spell)).toMatchObject({ difficultyType: 'fest', difficultyValue: 23 });
  });
  it('mehrfach wählbare Meisterschaften bleiben es, mit Höchstzahl', () => {
    mitTestbuch();
    const m = getResolvedMasteries('Kampfmagie');
    expect(m.find((x) => x.baseName === 'Testmal')).toMatchObject({ mehrfach: true, mehrfachAnzahl: 4 });
    expect(m.find((x) => x.baseName === 'Testje')).toMatchObject({ jeSchwerpunkt: true });
  });
  it('allgemeine Magiemeisterschaft eines Grimoires wird bei jeder Magieschule gefunden', () => {
    mitTestbuch();
    expect(getMasteryDetails('Heilungsmagie', 'Testzug (S1)')).toMatchObject({ found: true, source: 'T', page: 1 });
    expect(getMasteryDetails('Heilungsmagie', 'Testje (S1)').found).toBe(false);
  });
  it('Held ohne sein Grimoire geladen: Quelle, Seite und Schwierigkeit bleiben gespeichert', () => {
    mitTestbuch();
    const roh = { name: 'X', masteries: { Kampfmagie: [{ id: '1', name: 'Testje (S1)', tier: 1, cost: 0, isFree: true, isCreationBonus: false, source: '' }] },
      spellsList: [{ name: 'Testfest', school: 'Kampfmagie', grade: 1, cost: '4', source: '' }] } as unknown as Partial<CharacterState>;
    const mit = referenceCharacterResources(roh);
    setzeAktivenKatalog(new Katalog(b.manifest, [b.basis]), false);
    const ohne = referenceCharacterResources(mit);
    expect(mit.spellsList[0]).toMatchObject({ source: 'T', page: 1 });
    expect(ohne.spellsList[0]).toMatchObject({ source: 'T', page: 1, difficultyValue: 23 });
    expect(ohne.masteries.Kampfmagie[0]).toMatchObject({ source: 'T', page: 1 });
  });
  it('Zauberdialog: fester Wert, Widerstand des Ziels, eigener Zauber ohne Angabe', () => {
    mitTestbuch();
    const a = zeige({ name: 'Testfest' }); expect(a.container.ownerDocument.body.textContent).toContain('Fester Wert laut Regelwerk (23)'); a.unmount();
    const z = zeige({ name: 'Testziel' }); expect(document.body.textContent).toContain('Laut Regelwerk: gegen KW des Ziels'); z.unmount();
    zeige({ name: 'Eigener Zauber' });
    expect(document.body.textContent).toContain('Keine Schwierigkeit hinterlegt');
    expect(screen.getByRole('spinbutton', { name: /Schwierigkeit des Zaubers/ })).toBeTruthy();
  });
});

describe('alle Zauber der Pakete haben eine Schwierigkeit', () => {
  it('Grundregelwerk', () => {
    mitTestbuch();
    expect(grwZauber().filter((s) => !s.difficultyType || (s.difficultyType === 'fest') !== (typeof s.difficultyValue === 'number')).map((s) => s.name)).toEqual([]);
  });
  it.skipIf(!GRIMOIRE_ORDNER || !fs.existsSync(GRIMOIRE_ORDNER))('alle Grimoires (lokal)', () => {
    const pakete = fs.readdirSync(GRIMOIRE_ORDNER).filter(istGrimoireDatei).map((f) => grimoireLesen(fs.readFileSync(`${GRIMOIRE_ORDNER}/${f}`, 'utf-8'), b.manifest));
    setzeAktivenKatalog(new Katalog(b.manifest, [b.basis, ...pakete]), false);
    const alle = getResolvedSpells();
    expect(alle.length).toBeGreaterThan(grwZauber().length + 300);
    expect(alle.filter((s) => !getFullSpellInfo({ name: s.name, school: s.school, grade: s.grade, cost: s.cost, source: s.source } as Spell).difficultyType).map((s) => s.name)).toEqual([]);
  });
});
