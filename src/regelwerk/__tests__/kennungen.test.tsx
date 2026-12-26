/**
 * Feste Kennungen (Stand 157): Ein Charakter übersteht das Löschen, Neuladen und Überarbeiten eines Grimoires. Mit erfundenen
 * Grimoires; der zweite Teil nimmt alle echten, wenn FOKUS_GRIMOIRES gesetzt ist.
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { basisAusDateien } from './hilfen';
import { Katalog } from '../katalog';
import { erstelleKatalog, grimoireLesen } from '../laden';
import { grimoireModule, mitRegelIds, setzeAktivenKatalog, wirkungenFuerCharakter } from '../bruecke';
import { namenAbgleichen, regelIdsErmitteln } from '../ids';
import { alleAusruestung, waffeImPaket } from '../ausruestung';
import { listenAuffrischen } from '../../utils/gameResourceManager';
import { validateCharacterImport } from '../../utils/importValidation';
import { DEFAULT_STATE } from '../../hooks/useCharacterState';
import type { CharacterState, InventoryItem, Mastery } from '../../types';
import type { LadePaket, RegelPaket } from '../typen';

const b = basisAusDateien();
type E = { id: string; typ: string; name: string; daten: Record<string, unknown> };
const e = (id: string, typ: string, name: string, daten: object): E => ({ id: `testbuch:${id}`, typ, name, daten: daten as never });
const FELS = 'grw:fertigkeit:felsmagie';
const EINTRAEGE: E[] = [
  e('zauber:a', 'zauber', 'Probezauber', { schulen: [{ id: FELS, schule: 'Felsmagie', grad: 1 }], typus: ['Probe'], kosten: '4V1', zauberdauer: '2 Ticks', reichweite: '5 m', wirkungsdauer: '1 Stunde', wirkung: 'alt' }),
  e('staerke:a', 'staerke', 'Probestärke', { stufe: 1, beschreibung: 'alt' }),
  e('schwaeche:a', 'schwaeche', 'Probeschwäche', { beschreibung: 'alt' }),
  e('ressource:a', 'ressource', 'Proberessource', { beschreibung: 'alt' }),
  // heißt wie eine GRW-Meisterschaft einer anderen Fertigkeit
  e('meisterschaft:felsmagie:a', 'meisterschaft', 'Einfühlsamkeit', { schwelle: 1, fertigkeit: FELS, beschreibung: 'alt' }),
  e('zustand:a', 'zustand', 'Probezustand', { beschreibung: 'alt' }),
];
const buch = (eintraege: E[], umbenannt: Record<string, string> = {}): LadePaket => ({
  info: { id: 'testbuch', titel: 'Testbuch', kuerzel: 'T', abhaengigkeiten: [], ladereihenfolge: 99, eintraege: eintraege.length } as never, umbenannt,
  paket: { format: 'splittermond-regelpaket', paket: { id: 'testbuch', titel: 'Testbuch', kuerzel: 'T' }, statistik: { eintraege: eintraege.length },
    eintraege: eintraege.map((x) => ({ aktion: 'neu', quelle: { paket: 'testbuch', buch_seiten: [1] }, ...x })) } as unknown as RegelPaket });
const katalog = (...g: LadePaket[]) => new Katalog(b.manifest, [b.basis, ...g]);
const MIT = katalog(buch(EINTRAEGE)); const OHNE = katalog();

const M = (name: string, skill: string): Mastery => ({ id: name, name, tier: 1, cost: 5, isFree: false, isCreationBonus: false, source: 'T', skill });
const held = (): CharacterState => ({ ...DEFAULT_STATE, race: 'Gnom',
  strengthsList: [{ name: 'Probestärke', level: 1, source: 'xp' }], weaknessesList: [{ name: 'Probeschwäche', level: 1, source: 'xp' }],
  resourcesList: [{ name: 'Proberessource', level: 2, source: 'xp' }], masteries: { Felsmagie: [M('Einfühlsamkeit (S1)', 'Felsmagie')] },
  spellsList: [{ name: 'Probezauber', school: 'Felsmagie', grade: 1, cost: '4V1', castTime: '2 Ticks', duration: '1 Stunde' }],
  playState: { ...DEFAULT_STATE.playState, channeledSpells: [{ id: 'k', name: 'Probezauber', school: 'Felsmagie', channeledFocus: 4 }], conditions: [{ id: 'z', key: 'Probezustand', level: 1 }] } } as CharacterState);

/** wie die App bei einem Wechsel der Pakete: Kennungen, Namen, mitgespeicherte Werte, danach speichern und laden */
function wechsel(k: Katalog, c: CharacterState): CharacterState {
  setzeAktivenKatalog(k, false);
  const { aenderung } = namenAbgleichen(k, c); const s = { ...c, ...aenderung };
  const t = { ...s, ...listenAuffrischen(s) };
  return JSON.parse(JSON.stringify(mitRegelIds(t))) as CharacterState;
}
const kennungen = (c: CharacterState) => [...c.strengthsList, ...c.weaknessesList, ...c.resourcesList, ...Object.values(c.masteries).flat(), ...c.spellsList,
  ...c.playState.channeledSpells, ...c.playState.conditions].map((x) => x.regelId);
const IDS = ['staerke:a', 'schwaeche:a', 'ressource:a', 'meisterschaft:felsmagie:a', 'zauber:a', 'zauber:a', 'zustand:a'].map((x) => `testbuch:${x}`);
afterEach(() => setzeAktivenKatalog(null, false));

describe('Grimoire löschen und wieder laden', () => {
  it('Kennungen stehen am Eintrag, überstehen das Fehlen, und danach ist der Charakter derselbe', () => {
    const vorher = wechsel(MIT, held());
    expect(kennungen(vorher)).toEqual(IDS);
    const fehlt = wechsel(OHNE, vorher);
    expect(kennungen(fehlt)).toEqual(IDS);
    expect(fehlt.spellsList).toEqual(vorher.spellsList);
    expect(wechsel(MIT, fehlt)).toEqual(vorher);
  });
  it('solange es fehlt, gilt kein gleichnamiger Eintrag einer anderen Fertigkeit', () => {
    const fehlt = wechsel(OHNE, wechsel(MIT, held()));
    expect(regelIdsErmitteln(OHNE, fehlt).meisterschaften).toEqual({ 'Felsmagie|Einfühlsamkeit (S1)': 'testbuch:meisterschaft:felsmagie:a' });
    expect(wirkungenFuerCharakter(fehlt)!.liste).toEqual([]);
  });
  it('ohne Änderung wird nichts neu gesetzt (keine Schleife)', () => {
    const c = wechsel(MIT, held());
    expect(namenAbgleichen(MIT, c)).toEqual({ aenderung: {}, umbenannt: [] });
    expect(listenAuffrischen(c)).toEqual({});
  });
  it('alter Speicherstand mit falsch gemerkter gleichnamiger Meisterschaft wird berichtigt', () => {
    const c = { ...held(), regelIds: { ...regelIdsErmitteln(OHNE, held()), meisterschaften: { 'Felsmagie|Einfühlsamkeit (S1)': 'grw:meisterschaft:beherrschungsmagie:einfuehlsamkeit' } } };
    expect(wechsel(MIT, c).masteries.Felsmagie[0].regelId).toBe('testbuch:meisterschaft:felsmagie:a');
  });
  it('Export und Import behalten die Kennungen', () => {
    const c = wechsel(MIT, held());
    expect(kennungen({ ...held(), ...validateCharacterImport(c) } as CharacterState)).toEqual(IDS);
  });
});

describe('Grimoire überarbeitet', () => {
  const neueWerte = (x: E): E => ({ ...x, name: `${x.name} neu`, daten: { ...x.daten, ...(x.typ === 'zauber' ? { kosten: '6V2', wirkungsdauer: '2 Stunden', wirkung: 'neu' } : { beschreibung: 'neu' }) } });
  const pruefe = (k: Katalog, ids = IDS) => {
    const c = wechsel(k, wechsel(OHNE, wechsel(MIT, held())));
    expect(kennungen(c).map((i) => k.get(i)?.id)).toEqual(ids);
    expect([c.strengthsList[0].name, c.masteries.Felsmagie[0].name, c.spellsList[0].name, c.playState.channeledSpells[0].name, c.playState.conditions[0].key])
      .toEqual(['Probestärke neu', 'Einfühlsamkeit neu (S1)', 'Probezauber neu', 'Probezauber neu', 'Probezustand neu']);
    expect(c.spellsList[0]).toMatchObject({ cost: '6V2', duration: '2 Stunden', description: 'neu' });
    expect(c.strengthsList[0].desc).toBe('neu');
  };
  it('neue Namen und Werte, gleiche IDs', () => pruefe(katalog(buch(EINTRAEGE.map(neueWerte)))));
  it('auch wenn der alte Name jetzt einem anderen Eintrag gehört', () =>
    pruefe(katalog(buch([...EINTRAEGE.map((x) => ({ ...x, id: `${x.id}-anders` })), ...EINTRAEGE.map(neueWerte)]))));
  it('auch mit umbenannten IDs, über mehrere Fassungen', () => {
    const u = Object.fromEntries(EINTRAEGE.flatMap((x) => [[x.id, `${x.id}-zwei`], [`${x.id}-zwei`, `${x.id}-drei`]]));
    pruefe(katalog(buch(EINTRAEGE.map((x) => neueWerte({ ...x, id: `${x.id}-drei` })), u)), IDS.map((i) => `${i}-drei`));
  });
  it('umbenannte IDs auch bei Begleitern, Relikten und Modulen', () => {
    const k = katalog(buch([{ ...EINTRAEGE[1], id: 'testbuch:staerke:b' }], { 'testbuch:staerke:a': 'testbuch:staerke:b' }));
    const c = { ...held(), begleiter: [{ id: 'grw:kreatur:pferd', art: 'tier', name: 'Pferd', meisterschaften: ['testbuch:staerke:a'], waffen: [] }],
      relikte: [{ id: 'r', name: 'R', punkte: 1, art: 'waffe', inventarId: 'i', basisId: 'testbuch:staerke:a', bausteine: [{ id: 'testbuch:staerke:a', anzahl: 1 }] }],
      erschaffung: { kultur: { modul: 'testbuch:staerke:a' } } } as unknown as CharacterState;
    const { aenderung: a } = namenAbgleichen(k, c);
    expect(a.begleiter![0].meisterschaften).toEqual(['testbuch:staerke:b']);
    expect(a.relikte![0]).toMatchObject({ basisId: 'testbuch:staerke:b', bausteine: [{ id: 'testbuch:staerke:b' }] });
    expect(a.erschaffung!.kultur!.modul).toBe('testbuch:staerke:b');
  });
  it('entfallener Eintrag bleibt beim Charakter stehen', () => {
    const c = wechsel(katalog(buch([])), wechsel(MIT, held()));
    expect(c.strengthsList[0]).toMatchObject({ name: 'Probestärke', regelId: 'testbuch:staerke:a' });
    expect(c.spellsList[0]).toMatchObject({ name: 'Probezauber', cost: '4V1' });
  });
});

describe('Inventar', () => {
  it('bekommt die Kennung; ein eigener Name ändert nichts an den Regeln der Waffe', () => {
    setzeAktivenKatalog(OHNE, false);
    const w = alleAusruestung(OHNE).find((i) => i.type === 'weapon' && (i as { mindestattribute?: object }).mindestattribute)!;
    const it0 = { id: 'x', name: w.name, type: 'weapon', quantity: 1, weaponSkill: (w as { skill?: string }).skill, source: w.source, page: w.page } as InventoryItem;
    const neu = namenAbgleichen(OHNE, { ...held(), inventory: [it0] }).aenderung.inventory![0];
    expect(neu).toEqual({ ...it0, regelId: w.id });
    expect(waffeImPaket({ ...neu, name: 'Erbstück' }, OHNE)?.id).toBe(w.id);
    expect(waffeImPaket({ ...neu, regelId: 'testbuch:waffe:fehlt' }, OHNE)).toBeNull();
  });
});

const ORDNER = process.env.FOKUS_GRIMOIRES;
describe.skipIf(!ORDNER)('Alle echten Grimoires', () => {
  const laden = () => fs.readdirSync(ORDNER!).filter((f) => f.endsWith('.grim')).map((f) => fs.readFileSync(path.join(ORDNER!, f), 'utf8'));
  it('jeder wählbare Eintrag übersteht Löschen, Neuladen und Umbenennen jedes Namens', () => {
    const texte = laden(); const lese = (t: string) => grimoireLesen(t, b.manifest);
    const voll = erstelleKatalog(b, texte.map(lese)).katalog; const ohne = erstelleKatalog(b, []).katalog;
    setzeAktivenKatalog(voll, false);
    const c = { ...DEFAULT_STATE, race: 'Mensch', masteries: {}, strengthsList: [], weaknessesList: [], resourcesList: [], spellsList: [], inventory: [] } as unknown as CharacterState;
    for (const mod of grimoireModule()) {
      const r = mod.resources as unknown as Record<string, { id: string; name: string; skill?: string; school?: string; level?: number; grade?: number; cost?: string }[]>;
      for (const m of r.masteries ?? []) (c.masteries[m.skill!] ??= []).push({ ...M(m.name, m.skill!), id: m.id });
      for (const s of r.spells ?? []) c.spellsList.push({ name: s.name, school: s.school!, grade: s.grade!, cost: s.cost! });
      for (const [q, z] of [['strengths', c.strengthsList], ['weaknesses', c.weaknessesList], ['gameResources', c.resourcesList]] as const) for (const x of r[q] ?? []) z.push({ name: x.name, level: 1, source: 'xp' });
    }
    c.inventory = alleAusruestung(voll).map((i, n) => ({ id: `i${n}`, name: i.name, type: i.type, quantity: 1, source: i.source, page: i.page, regelId: i.id, weaponSkill: (i as { skill?: string }).skill }) as InventoryItem);
    const alle = (x: CharacterState) => [...x.strengthsList, ...x.weaknessesList, ...x.resourcesList, ...Object.values(x.masteries).flat(), ...x.spellsList, ...(x.inventory ?? [])].map((y) => y.regelId);
    const vorher = wechsel(voll, c);
    expect(alle(vorher).every((i) => i && voll.get(i))).toBe(true);
    expect(alle(vorher).length).toBeGreaterThan(1500);
    const fehlt = wechsel(ohne, vorher);
    expect(alle(fehlt)).toEqual(alle(vorher));
    expect(wechsel(voll, fehlt)).toEqual(vorher);
    // überarbeitete Fassung: jeder Name der Grimoires geändert
    const neu = erstelleKatalog(b, texte.map((t) => { const p = JSON.parse(t); for (const x of p.eintraege) if (x.aktion === 'neu') x.name = `${x.name} neu`; return lese(JSON.stringify(p)); })).katalog;
    const danach = wechsel(neu, fehlt);
    expect(alle(danach)).toEqual(alle(vorher));
    const namen = [...danach.strengthsList, ...danach.weaknessesList, ...danach.resourcesList, ...Object.values(danach.masteries).flat(), ...danach.spellsList];
    expect(namen.filter((x) => neu.get(x.regelId)!.name !== x.name.replace(/ \(S\d\)$/, '')).map((x) => x.name)).toEqual([]);
  }, 60_000);
});
