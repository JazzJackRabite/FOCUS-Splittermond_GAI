/**
 * Stand 158: Dauern aus den Grimoires und dem GRW, die bisher nur im Text standen. Einträge des GRW echt, die der Grimoires erfunden
 * (nur die Felder der Datenseite zählen, FUNDAMENT Grundsatz 3).
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { basisAusDateien } from '../regelwerk/__tests__/hilfen';
import { setzeAktivenKatalog } from '../regelwerk/bruecke';
import { Katalog } from '../regelwerk/katalog';
import type { RegelPaket } from '../regelwerk/typen';
import { ausloesenUnverlangsamt, dauerMal, gelernteMeisterschaften, vorbereitungBleibt, zauberdauerRegel } from '../regelwerk/meisterschaftswerte';
import { angriffsTicks, dauerNachErgebnis, meisterschaftsAktionen, tickAenderungen, zauberTicks } from '../regelwerk/tickkosten';
import { folgeangriff, geisterangriff, geschosseFuer, kampfstile, nachtraeglich, rueckstossWeniger } from '../regelwerk/angriffslage';
import { ausruestungDesZaubers, zauberMinderung } from '../regelwerk/spielwirkungen';
import { situativeBoni, zauberAnpassungen, zauberdauerAnpassen, wirkungenDesCharakters } from '../regelwerk/wirkungen';
import { getAvailableCombatManeuvers } from '../utils/combatRules';
import { AttackModal, type AttackModalProps } from '../components/play/AttackModal';
import { CastSpellModal } from '../components/play/CastSpellModal';
import { CharacterContext } from '../context/CharacterContext';
import { DEFAULT_STATE } from '../hooks/useCharacterState';
import { calculateCharacter } from '../utils/characterCalculations';

const b = basisAusDateien();
const T = 'testbuch';
const e = (id: string, typ: string, name: string, daten: object) => ({ id: `${T}:${typ}:${id}`, typ, aktion: 'neu', name, quelle: { paket: T, buch_seiten: [7] }, daten });
const m = (id: string, fertigkeit: string, daten: object) => e(id, 'meisterschaft', `Probe ${id.toUpperCase()}`, { schwelle: 1, fertigkeit, fertigkeit_name: b.basis.paket.eintraege.find((x) => x.id === fertigkeit)?.name, beschreibung: 'x', ...daten });
const NAH = 'grw:meisterschaftsgruppe:allgemeine-nahkampfmeisterschaften', MAG = 'grw:meisterschaftsgruppe:allgemeine-magiemeisterschaften';
const w = (daten: object) => ({ traeger: 'selbst', gilt: 'bedingt', beleg: 'x', bedingung: null, gruppe: 'B', ...daten });
const zauber = (id: string, name: string, schule: string, daten: object) => e(id, 'zauber', name, { art: 'Spruch', schulen: [{ id: `grw:fertigkeit:${schule}`, schule: 'x', grad: 3 }], typus: ['Probetyp'], schwierigkeit: '20', kosten: '4V1', zauberdauer: '9 Ticks', reichweite: '10 m', wirkung: 'x', ...daten });
const EINTRAEGE = [
  m('a', NAH, { strukturiert: { tick_aenderung: [{ ziel: 'wgs', weniger: 1, fertigkeit: 'eigene', bei: 'streiftreffer', gruppe: 'kampfstil' }] } }),
  m('b', NAH, { strukturiert: { streiftreffer_ziel_verliert_ticks: 1 } }),
  m('c', NAH, { strukturiert: { tick_aenderung: [{ ziel: 'angriff', weniger: 2, fertigkeit: 'eigene', wahl: 'Partner hilft', partner: true }, { ziel: 'aktion', name: 'Probe C', art: 'Reaktion', ticks: 1 }] } }),
  m('d', NAH, { strukturiert: { tick_aenderung: [{ ziel: 'helfen', weniger: 3, fertigkeit: 'eigene', wahl: 'hilft dem Partner', partner: true }] } }),
  m('e', 'grw:fertigkeit:schusswaffen', { strukturiert: { rueckstoss_stufen_weniger: 1, tick_aenderung: [{ ziel: 'bereitmachen', weniger: 3, fertigkeit: 'Schusswaffen', merkmal: 'Zündloch' }] } }),
  m('f', MAG, { wirkungen_strukturiert: [w({ art: 'wert_gesenkt', wert: 1, bezug: 'zauberdauer', einheit: 'ticks', mindestens: 3 }), w({ art: 'kosten_erhoeht', wert: '1V1', bezug: 'zauberkosten' })] }),
  m('g', 'grw:fertigkeit:todesmagie', { strukturiert: { zauberdauer_faktor: { faktor: 0.5, typus: 'Probetyp' } } }),
  m('h', 'grw:fertigkeit:todesmagie', { strukturiert: { zauberdauer_je_grad: { ticks: 10, typus: 'Probetyp', nur_art: 'Ritus' } } }),
  m('i', 'grw:fertigkeit:kampfmagie', { strukturiert: { ausloesen_ohne_verlangsamung: true } }),
  m('j', 'grw:fertigkeit:arkane-kunde', { strukturiert: { aufladung: { attribut: 'VER', faktor: 0.5, schaden: { wuerfel: '1W6', je_grad: 1 } } }, wirkungen_strukturiert: [w({ art: 'wert_erhoeht', wert: 5, bezug: 'zauberdauer', einheit: 'ticks' }), w({ art: 'kosten_erhoeht', wert: 2, bezug: 'zauberkosten' }), w({ art: 'zusatzschaden', wert: '1W6+Zaubergrad', bezug: 'zauberschaden' })] }),
  m('k', 'grw:fertigkeit:arkane-kunde', { strukturiert: { aufladung: { hoechstens: 1 } }, wirkungen_strukturiert: [w({ art: 'wert_erhoeht', wert: 5, bezug: 'zauberdauer', einheit: 'ticks' })] }),
  m('l', 'grw:fertigkeit:arkane-kunde', { strukturiert: { vorbereitung_bleibt: { art: 'zauber' } } }),
  m('n', 'grw:fertigkeit:schutzmagie', { strukturiert: { tick_aenderung: [{ ziel: 'aktion', name: 'Schutz weitergeben', art: 'Sofortige Reaktion', ticks: 5 }] } }),
  m('o', 'grw:fertigkeit:schutzmagie', { strukturiert: { tick_aenderung: [{ ziel: 'aktion_dauer', name: 'Schutz weitergeben', ticks: 3 }] } }),
  m('p', 'grw:fertigkeit:entschlossenheit', { strukturiert: { geisterwelt_angriff: { faktor: 1, wgs_weniger: 1 } } }),
  e('jenseits', 'regel', 'Proberegel', { text: 'x', strukturiert: { geisterwelt_angriff: { wgs_nahkampf: 7, wgs_fernkampf: 6, schaden: '1W6', attribut: 'WIL', faktor: 0.5, reichweite_hoechstens: 10 } } }),
  e('zuendloch', 'merkmal', 'Zündloch', { parameter: 'Stufe', beschreibung: 'Stufe', merkmal_wirkung: { ausloesen_ticks: 'stufe' } }),
  e('stossend', 'merkmal', 'Stoßend', { parameter: 'Stufe', beschreibung: 'Stufe', merkmal_wirkung: { benommen_selbst: 'stufe' } }),
  e('probepfeil', 'projektil', 'Probepfeil', { schaden: '-2', strukturiert: { geschoss: { waffen: ['grw:waffe:kurzbogen:fernkampf'], bereitmachen_ticks: 3, schaden: -2, reichweite_faktor: 0.5, text: 'Brennt.' } } }),
  e('probekugel', 'projektil', 'Probekugel', { schaden: '0', strukturiert: { geschoss: { waffen: ['grw:waffe:schleuder:fernkampf'], bereitmachen_ticks: 3, ohne_schaden: true } } }),
  zauber('ritus', 'Proberitus', 'todesmagie', { art: 'Ritus', zauberdauer: '5 Minuten' }),
  zauber('spruch', 'Probespruch', 'todesmagie', { zauberdauer: '15 Ticks' }),
  zauber('schild', 'Probeschild', 'windmagie', { typus: ['Objekt', 'Schild'], kosten: 'K4V1', reichweite: 'Berührung', wirkungen_strukturiert: ['behinderung', 'tick_zuschlag'].map((bezug) => ({ art: 'wert_gesenkt', wert: 1, bezug, traeger: 'ziel', gilt: 'solange der Zauber wirkt', gilt_fuer: 'schild', beleg: 'x', gruppe: 'A' })) }),
];
const K = new Katalog(b.manifest, [b.basis, { info: { id: T, titel: 'Testbuch', kuerzel: 'T', abhaengigkeiten: [], ladereihenfolge: 99, eintraege: EINTRAEGE.length } as never,
  paket: { format: 'splittermond-regelpaket', paket: { id: T, titel: 'Testbuch', kuerzel: 'T' }, statistik: { eintraege: EINTRAEGE.length }, eintraege: EINTRAEGE } as unknown as RegelPaket } as never]);
type Liste = Record<string, string[]>;
const masteries = (l: Liste) => Object.fromEntries(Object.entries(l).map(([f, n]) => [f, n.map((x) => ({ id: x, name: x.length === 1 ? `Probe ${x}` : x, tier: 1, cost: 0, isFree: true, isCreationBonus: false, source: 'T' }))]));
const stand = (l: Liste, mehr: object = {}) => ({ ...DEFAULT_STATE, masteries: masteries(l), ...mehr }) as typeof DEFAULT_STATE;
const ms = (l: Liste) => gelernteMeisterschaften(stand(l) as never, K);
const ta = (l: Liste) => tickAenderungen(stand(l), K);
const kx = (l: Liste, zuschlag = 0, benommen = 0) => ({ zuschlag, benommen, aenderungen: ta(l) });
beforeEach(() => setzeAktivenKatalog(K, false));
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Dauer eines Angriffs', () => {
  it('Lage, die der Spieler anklickt, zählt nur gewählt, nur für die Fertigkeit und nie unter 3', () => {
    const c = kx({ Klingenwaffen: ['C'] }); const gewaehlt = new Set(['Probe C']);
    const t = (wgs: number, skill: string, an = true) => angriffsTicks(wgs, true, c, K, { skill, gewaehlt: an ? gewaehlt : undefined })!.gesamt;
    expect([t(8, 'Klingenwaffen'), t(8, 'Klingenwaffen', false), t(8, 'Hiebwaffen'), t(4, 'Klingenwaffen')]).toEqual([6, 8, 8, 3]);
  });
  it('Hilfsangriff 3 Ticks schneller, der eigene Angriff nicht', () => {
    const c = kx({ Klingenwaffen: ['D'] }, 1); const g = { skill: 'Klingenwaffen', gewaehlt: new Set(['Probe D']) };
    expect(angriffsTicks(8, true, c, K, { ...g, hilfe: true, manoever: { name: 'Helfen', ticks: 8 } })!.gesamt).toBe(6);
    expect(angriffsTicks(8, true, c, K, g)!.gesamt).toBe(9);
  });
  it('Merkmal verlängert das Auslösen, die Meisterschaft verkürzt nur das Bereitmachen solcher Waffen; Geschoss kommt dazu', () => {
    const c = kx({ Schusswaffen: ['E'] });
    const t = (merkmale: string, geschoss?: { name: string; ticks: number }) => angriffsTicks(15, false, c, K, { skill: 'Schusswaffen', merkmale, geschoss })!.schritte.map((s) => s.ticks);
    expect(t('Zündloch 2, Zweihändig')).toEqual([12, 5]);
    expect(t('Zweihändig')).toEqual([15, 3]);
    expect(t('Zweihändig', { name: 'Probepfeil', ticks: 3 })).toEqual([18, 3]);
  });
  it('nach dem Wurf: weniger nie unter dem Minimum, die Ticks aus dem Manöver kommen danach dazu', () => {
    const k = angriffsTicks(4, true, 0, K, { skill: 'Klingenwaffen' });
    expect(dauerNachErgebnis(k, [{ text: 'a', ticks: 1 }, { text: 'b', ticks: 1 }], [], true, K)).toEqual({ ticks: 3, mehr: -1 });
    expect(dauerNachErgebnis(k, [{ text: 'a', ticks: 1 }], [{ text: 'b', ticks: 2 }], true, K)).toEqual({ ticks: 5, mehr: 1 });
  });
  it('Kampfstile beim Streiftreffer, Benommen durch die Waffe, eigene Aktionen mit kürzerer Dauer', () => {
    const l = { Klingenwaffen: ['A', 'B'] };
    expect(kampfstile(ms(l), ta(l), 'Klingenwaffen')).toEqual([{ name: 'Probe A', weniger: 1, zielTicks: 0 }, { name: 'Probe B', weniger: 0, zielTicks: 1 }]);
    expect(kampfstile(ms(l), ta(l), 'Hiebwaffen')).toEqual([]);
    expect(angriffsTicks(8, true, kx(l), K, { skill: 'Klingenwaffen' })!.gesamt).toBe(8);
    expect(rueckstossWeniger(ms({ Schusswaffen: ['E'] }))).toEqual({ stufen: 1, quelle: 'Probe E' });
    expect(meisterschaftsAktionen(kx({ Schutzmagie: ['N'] })).map((a) => [a.name, a.ticks])).toEqual([['Schutz weitergeben', 5]]);
    expect(meisterschaftsAktionen(kx({ Schutzmagie: ['N', 'O'] })).map((a) => [a.name, a.ticks, a.quelle])).toEqual([['Schutz weitergeben', 3, 'Probe O']]);
  });
  it('Geschosse: nur die im Gepäck und nur für passende Waffen', () => {
    const g = [{ name: 'Probepfeil' }, { name: 'Probekugel' }, { name: 'Seil' }];
    expect(geschosseFuer(g, { name: 'Kurzbogen', weaponSkill: 'Schusswaffen' }, K)).toMatchObject([{ name: 'Probepfeil', ticks: 3, schaden: -2, ohneSchaden: false, reichweiteFaktor: 0.5 }]);
    expect(geschosseFuer(g, { name: 'Schleuder', weaponSkill: 'Schusswaffen' }, K)).toMatchObject([{ name: 'Probekugel', ohneSchaden: true }]);
    expect(geschosseFuer([], { name: 'Kurzbogen' }, K)).toEqual([]);
    // die Kennung gilt vor dem Namen: umbenannter Gegenstand ja, Gleichnamiges aus einem fehlenden Grimoire nein
    const mitId = (name: string, regelId: string) => geschosseFuer([{ name, regelId }], { name: 'Kurzbogen', weaponSkill: 'Schusswaffen' }, K).map((x) => x.name);
    expect([mitId('Mein Pfeil', `${T}:projektil:probepfeil`), mitId('Probepfeil', 'fehlt:projektil:probepfeil')]).toEqual([['Probepfeil'], []]);
  });
  it('Geisterwelt: feste Werte, mit der Meisterschaft volle Willenskraft und eine WGS weniger; ohne das Buch nichts', () => {
    expect(geisterangriff([], { WIL: 3 }, true, K)).toMatchObject({ wgs: 7, schaden: '1W6+2', reichweite: 10, meisterschaft: null });
    expect(geisterangriff(ms({ Entschlossenheit: ['P'] }), { WIL: 3 }, false, K)).toMatchObject({ wgs: 5, schaden: '1W6+3', meisterschaft: 'Probe P' });
    expect(geisterangriff([], { WIL: 3 }, true, new Katalog(b.manifest, [b.basis]))).toBeNull();
  });
});

describe('Zauber', () => {
  it('Untergrenze hält nur die Senkung auf, Verlängerungen zählen zuerst', () => {
    const f = { wert: -1, einheit: 'ticks' as const, mindestens: 3 };
    expect(['9 Ticks', '3 Ticks', '1 Tick', '2 Minuten'].map((d) => zauberdauerAnpassen(d, [f]))).toEqual(['8 Ticks', '3 Ticks', '1 Tick', '2 Minuten']);
    expect(zauberdauerAnpassen('3 Ticks', [f, { wert: 5, einheit: 'ticks' }])).toBe('7 Ticks');
    expect(zauberdauerAnpassen('2 Ticks', [{ wert: -2, einheit: 'ticks', mindestens: 1 }])).toBe('1 Tick');
  });
  it('halbieren: Ticks gerundet, Minuten genau', () => {
    expect(['15 Ticks', '6 Ticks', '1 Tick', '5 Minuten', '10 Minuten', '1 Minute', '2 Minuten', 'kanalisiert'].map((d) => dauerMal(d, 0.5))).toEqual(['8 Ticks', '3 Ticks', '1 Tick', '2,5 Minuten', '5 Minuten', '30 Sekunden', '1 Minute', 'kanalisiert']);
  });
  it('Zauberdauer eines Typus halbiert, je Grad nur für Riten und nur in der Schule', () => {
    const l = ms({ Todesmagie: ['G', 'H'] });
    expect(zauberdauerRegel(l, 'Todesmagie', { name: 'Proberitus' }, K)).toEqual({ faktor: 0.5, faktorQuelle: 'Probe G', jeGrad: { ticks: 10, quelle: 'Probe H' } });
    expect(zauberdauerRegel(l, 'Todesmagie', { name: 'Probespruch' }, K)).toMatchObject({ faktor: 0.5, jeGrad: null });
    expect(zauberdauerRegel(l, 'Lichtmagie', { name: 'Proberitus' }, K)).toMatchObject({ faktor: 1, jeGrad: null });
    expect(zauberdauerRegel(l, 'Todesmagie', { name: 'Probeschild' }, K)).toMatchObject({ faktor: 1, jeGrad: null });
  });
  it('Auslösen ohne Tick-Zuschlag und Zustände: nur das Auslösen, nur in der Schule', () => {
    const l = ms({ Kampfmagie: ['I'] });
    expect([ausloesenUnverlangsamt(l, 'Kampfmagie', K), ausloesenUnverlangsamt(l, 'Feuermagie', K)]).toEqual(['Probe I', null]);
    expect(zauberTicks('5 Ticks', 2, undefined, K, 1)!.schritte.map((s) => s.ticks)).toEqual([6, 6]);
    expect(zauberTicks('5 Ticks', 2, undefined, K, 1, 'Probe I')!.schritte.map((s) => s.ticks)).toEqual([6, 3]);
  });
  it('Aufladung: so oft wie das halbe Attribut; Kosten und Dauer aus derselben Meisterschaft', () => {
    const l = wirkungenDesCharakters(K, [`${T}:meisterschaft:j`, `${T}:meisterschaft:f`], { [`${T}:meisterschaft:f`]: ['Feuermagie'] });
    const a = (VER: number) => zauberAnpassungen(K, l, 'Feuermagie', false, [], { VER });
    expect(a(5).filter((x) => x.id.endsWith(':j')).map((x) => [x.art, x.aufladung?.hoechstens])).toEqual([['dauer', 3], ['kosten', 3], ['hinweis', 3]]);
    expect(a(0).some((x) => x.id.endsWith(':j'))).toBe(false);
    expect(a(5).filter((x) => x.id.endsWith(':f')).map((x) => x.text)).toEqual(['Zauberdauer −1 Tick (mindestens 3)', 'Kosten +1V1']);
    // Schaden, der nur für Zauber gilt, hat im Angriffsfenster nichts zu suchen
    expect(situativeBoni(K, l, 'angriff', 'Klingenwaffen').filter((x) => x.id.includes(':j#'))).toEqual([]);
  });
  it('Reaktion lässt die Vorbereitung bestehen: je nach Art und Abwehr', () => {
    const l = ms({ 'Arkane Kunde': ['L'], Akrobatik: ['Koordiniertes Ausweichen'] });
    expect([vorbereitungBleibt(l, 'zauber'), vorbereitungBleibt(l, 'waffe'), vorbereitungBleibt(l, 'waffe', 'ausweichen')]).toEqual(['Probe L', null, 'Koordiniertes Ausweichen']);
  });
  it('kanalisierter Zauber auf dem Schild senkt Behinderung und Tick-Zuschlag, solange der Schild angelegt ist', () => {
    const schild = { id: 's', type: 'shield' as const, name: 'Schild', equipped: true, handicap: 2, tickModifier: 1, quantity: 1 };
    const z = [{ id: 'z', name: 'Probeschild', channeledFocus: 3, targetItemId: 's' }];
    expect(ausruestungDesZaubers({ name: 'Probeschild' }, K)).toBe('schild');
    expect(zauberMinderung(z, [schild], K)).toMatchObject({ werte: { schild: { behinderung: 1, tick_zuschlag: 1 }, ruestung: { behinderung: 0, tick_zuschlag: 0 } }, quellen: ['Probeschild'] });
    expect(zauberMinderung([{ name: 'Probeschild' }], [schild], K).quellen).toEqual([]);
    expect(zauberMinderung([{ ...z[0], regelId: 'fehlt:zauber:schild' }], [schild], K).quellen).toEqual([]);
    const s = (laufend: unknown[]) => calculateCharacter(stand({}, { inventory: [schild], playState: { ...DEFAULT_STATE.playState, channeledSpells: laufend } }));
    expect([s([]).gearTickModifier, s(z).gearTickModifier, s([]).totalHandicap! - s(z).totalHandicap!]).toEqual([1, 0, 1]);
    expect(s(z).zauberAufAusruestung).toEqual(['Probeschild']);
  });
});

describe('Weiterer Angriff und nachträglicher Schaden (GRW)', () => {
  const manoever = (name: string, skill: string) => getAvailableCombatManeuvers([{ name, skill }], skill, skill === 'Wurfwaffen' ? 'Fernkampf' : 'Nahkampf', {}, K).find((x) => x.name === name)!;
  it('Klingenwirbel: halbe WGS und −3; weitreichend ohne Abzug und mit drittem Angriff; Mehrfachwurf 2 Ticks', () => {
    expect(manoever('Klingenwirbel', 'Klingenwaffen').zweiterAngriff).toMatchObject({ wgsFaktor: 0.5, malus: 3 });
    expect(manoever('Mehrfachwurf', 'Wurfwaffen').zweiterAngriff).toMatchObject({ ticks: 2, lastHoechstens: 1 });
    expect(folgeangriff(manoever('Klingenwirbel', 'Stangenwaffen'), [], 'Stangenwaffen')).toEqual({ name: 'Klingenwirbel', nr: 2, malus: 3, halb: false });
    expect(folgeangriff(manoever('Klingenwirbel', 'Stangenwaffen'), ms({ Stangenwaffen: ['Weitreichender Klingenwirbel'] }), 'Stangenwaffen')).toMatchObject({ malus: 0, danach: { nr: 3, malus: 0, halb: true } });
    expect(folgeangriff(manoever('Hammerschlag', 'Hiebwaffen'), [], 'Hiebwaffen')).toBeNull();
  });
  it('Kraftvoller Hammerschlag nur nach dem Hammerschlag', () => {
    const l = ms({ Hiebwaffen: ['Kraftvoller Hammerschlag'] });
    expect(nachtraeglich(l, 'Hiebwaffen', ['grw:meisterschaft:hiebwaffen:hammerschlag'])).toEqual({ name: 'Kraftvoller Hammerschlag', ticks: 1, eg: 1, schaden: '1W6', hoechstens: 2 });
    expect(nachtraeglich(l, 'Hiebwaffen', [undefined])).toBeNull();
  });
});

// ---------------------------------------------------------------- Fenster
const mitHeld = (l: Liste, mehr: object, kind: React.ReactNode) => { const state = stand(l, mehr); const calc = calculateCharacter(state); return render(<CharacterContext.Provider value={{ state, calc, dispatch: () => {} } as never}>{kind}</CharacterContext.Provider>); };
const liste = (l: Liste) => Object.entries(masteries(l)).flatMap(([skill, x]) => x.map((y) => ({ ...y, skill })));
function angriffsfenster(l: Liste, waffe: object, skillName: string, mehr: { stand?: object; ziel?: object; props?: Partial<AttackModalProps> } = {}) {
  const treffer = vi.fn(), fehl = vi.fn();
  mitHeld(l, mehr.stand ?? {}, <AttackModal target={{ weapon: { name: 'Probewaffe', damage: '1W8+4', wgs: 9, ...waffe }, skillName, skillTotal: 10, targetVTD: 15, ...mehr.ziel } as never} characterMasteries={liste(l)} splitterpunkte={0} onClose={() => {}}
    onSpendSplitterpunkt={() => {}} onAttackSuccess={treffer} onAttackFailure={fehl} {...mehr.props} />);
  return { treffer, fehl };
}
const wurf = (n: number) => { fireEvent.click(screen.getByRole('button', { name: /Tisch-Wurf/ })); fireEvent.change(screen.getByPlaceholderText('z.B. 14'), { target: { value: String(n) } }); fireEvent.click(screen.getByRole('button', { name: 'Übernehmen' })); };
const manoeverKnopf = (name: string) => fireEvent.click(screen.getAllByTestId(/^manoever-mastery/).find((x) => x.textContent!.includes(name))!);
const wuerfleSchaden = async () => { fireEvent.click(screen.getAllByRole('button', { name: /^Schaden würfeln/ })[0]); const v = screen.queryByTestId('eg-nachfrage-verfallen'); if (v) fireEvent.click(v); await waitFor(() => screen.getByTestId('schaden-ergebnis')); };

describe('Angriffsfenster', () => {
  it('Klingenwirbel gelungen: kostet die halbe WGS mehr und führt zum zweiten Angriff', async () => {
    const { treffer } = angriffsfenster({ Klingenwaffen: ['Klingenwirbel'] }, {}, 'Klingenwaffen');
    manoeverKnopf('Klingenwirbel'); wurf(14); // 24 gegen 15: 3 EG
    expect(screen.getByTestId('folgeangriff').textContent).toContain('5 Ticks mehr, dafür sofort ein weiterer Angriff mit −3');
    await wuerfleSchaden();
    fireEvent.click(screen.getByTestId('weiterer-angriff'));
    expect(treffer.mock.calls[0][0].weiter).toEqual({ name: 'Klingenwirbel', nr: 2, malus: 3, halb: false });
  });
  it('misslungen oder Streiftreffer: kein zweiter Angriff', () => {
    angriffsfenster({ Klingenwaffen: ['Klingenwirbel'] }, {}, 'Klingenwaffen');
    manoeverKnopf('Klingenwirbel'); wurf(5); // genau 15: 0 EG, Streiftreffer
    expect(screen.queryByTestId('folgeangriff')).toBeNull();
    expect(screen.getByTestId('streiftreffer')).toBeTruthy();
  });
  it('zweiter Angriff: ohne Ticks, mit Abzug, nur freie Manöver, ohne Lücke suchen und Helfen', () => {
    angriffsfenster({ Klingenwaffen: ['Klingenwirbel'] }, {}, 'Klingenwaffen', { ziel: { folge: { name: 'Klingenwirbel', nr: 2, malus: 3, halb: false } } });
    expect(screen.getByTestId('angriff-ticks').textContent).toBe('ohne eigene Ticks (Klingenwirbel)');
    expect(screen.getByTestId('lage-summe').textContent).toContain('Klingenwirbel, 2. Angriff -3');
    for (const t of ['lage-ticks', 'zusammenarbeit', 'gelegenheitsangriff']) expect(screen.queryByTestId(t)).toBeNull();
    expect(screen.queryAllByTestId(/^manoever-mastery/)).toEqual([]);
  });
  it('dritter Angriff: halber Schaden', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // 1W8 = 8
    const { treffer } = angriffsfenster({}, {}, 'Klingenwaffen', { ziel: { folge: { name: 'Klingenwirbel', nr: 3, malus: 0, halb: true, hinweis: 'höchstens 2 der Angriffe gegen dasselbe Ziel' } } });
    expect(screen.getByTestId('folge-hinweis').textContent).toContain('höchstens 2');
    wurf(14); await wuerfleSchaden();
    fireEvent.click(screen.getByRole('button', { name: /Angriff vollenden/ }));
    expect(treffer.mock.calls[0][0].damageRoll.grossDamage).toBe(6);
  });
  it('Kraftvoller Hammerschlag: höchstens zweimal, je 1W6', () => {
    angriffsfenster({ Hiebwaffen: ['Hammerschlag', 'Kraftvoller Hammerschlag'] }, {}, 'Hiebwaffen');
    manoeverKnopf('Hammerschlag'); wurf(18); // 28 gegen 15: 4 EG, 1 für das Manöver
    const mehr = () => screen.getByRole('button', { name: 'Kraftvoller Hammerschlag: ein EG mehr' }) as HTMLButtonElement;
    fireEvent.click(mehr()); fireEvent.click(mehr());
    expect(mehr().disabled).toBe(true);
    expect(screen.getAllByRole('button', { name: /^Schaden würfeln/ })[0].textContent!.match(/\+ 1W6/g)).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Wuchtangriff: ein EG mehr' })).toHaveProperty('disabled', false);
  });
  it('Streiftreffer mit zwei Kampfstilen: der Spieler wählt einen', () => {
    angriffsfenster({ Klingenwaffen: ['Klingenwirbel', 'A', 'B'] }, {}, 'Klingenwaffen');
    manoeverKnopf('Klingenwirbel'); wurf(5);
    const k = within(screen.getByTestId('kampfstil')).getAllByRole('button');
    expect(k.map((x) => [x.textContent, x.getAttribute('aria-pressed')])).toEqual([['Probe A: Angriff 1 Tick kürzer', 'true'], ['Probe B: Ziel verliert 1 Tick mehr', 'false']]);
    fireEvent.click(k[1]);
    expect(k[1].getAttribute('aria-pressed')).toBe('true');
  });
  it('Lage anklicken verkürzt den Angriff, beim Helfen gilt nur die Meisterschaft dafür', () => {
    angriffsfenster({ Klingenwaffen: ['C', 'D'] }, {}, 'Klingenwaffen');
    expect(screen.getByTestId('angriff-ticks').textContent).toContain('9 Ticks');
    fireEvent.click(within(screen.getByTestId('tick-lagen')).getByRole('button', { name: /Probe C/ }));
    expect(screen.getByTestId('angriff-ticks').textContent).toContain('7 Ticks');
    fireEvent.click(screen.getByTestId('angriff-helfen'));
    expect(screen.getByTestId('angriff-ticks').textContent).toContain('8 Ticks');
    fireEvent.click(within(screen.getByTestId('tick-lagen')).getByRole('button', { name: /Probe D/ }));
    expect(screen.getByTestId('angriff-ticks').textContent).toContain('5 Ticks');
  });
  it('Geschoss aus dem Gepäck: länger bereitmachen, weniger Schaden, halbe Reichweite', () => {
    angriffsfenster({}, { name: 'Kurzbogen', damage: '1W10+2', wgs: 6, category: 'Fernkampf', range: '40' }, 'Schusswaffen', { stand: { inventory: [{ id: 'g', name: 'Probepfeil', type: 'gear', quantity: 5 }] } });
    expect(screen.getByTestId('angriff-ticks').textContent).toContain('9 Ticks');
    fireEvent.change(within(screen.getByTestId('geschoss')).getByRole('combobox'), { target: { value: 'Probepfeil' } });
    expect(screen.getByTestId('angriff-ticks').textContent).toContain('12 Ticks');
    expect(screen.getByTestId('geschoss').textContent).toContain('Brennt.');
    expect(screen.getByTestId('reichweite-eg').textContent).toContain('Grundreichweite 20 m');
    wurf(14);
    expect(screen.getAllByRole('button', { name: /^Schaden würfeln/ })[0].textContent).toContain('1W10');
    expect(screen.getAllByRole('button', { name: /^Schaden würfeln/ })[0].textContent).not.toContain('1W10+2');
  });
  it('Geisterwelt: feste WGS und Schaden, ohne Meisterschaften und Ausrüstung', () => {
    angriffsfenster({ Klingenwaffen: ['Klingentanz'] }, { attributes: 'Scharf 2' }, 'Klingenwaffen');
    expect(screen.getByTestId('angriff-ticks').textContent).toContain('8 Ticks');
    fireEvent.click(within(screen.getByTestId('geisterwelt')).getByRole('button'));
    expect(screen.getByTestId('angriff-ticks').textContent).toContain('7 Ticks');
    expect(screen.queryByTestId('waffenmerkmale')).toBeNull();
  });
  it('Waffe, die benommen macht: Es steht im Ergebnis, auch beim Fehlschlag, mit Meisterschaft geringer', () => {
    const waffe = { name: 'Proberohr', wgs: 15, category: 'Fernkampf', range: '10', attributes: 'Zündloch 2, Stoßend 2' };
    const a = angriffsfenster({}, waffe, 'Schusswaffen'); wurf(4);
    fireEvent.click(screen.getByRole('button', { name: /Angriff vollenden/ }));
    expect(a.fehl.mock.calls[0][0].benommen).toEqual({ stufe: 2, quelle: 'Stoßend 2' });
    cleanup();
    const c = angriffsfenster({ Schusswaffen: ['E'] }, waffe, 'Schusswaffen'); wurf(4);
    fireEvent.click(screen.getByRole('button', { name: /Angriff vollenden/ }));
    expect(c.fehl.mock.calls[0][0].benommen).toEqual({ stufe: 1, quelle: 'Stoßend 2, Probe E −1' });
  });
});

describe('Zauberfenster', () => {
  const fenster = (l: Liste, spell: object, school: string, mehr: object = {}) => mitHeld(l, mehr, <CastSpellModal spell={{ id: 'z', grade: 3, school, cost: '4V1', difficulty: '20', ...spell } as never} schoolSkillTotal={15} schoolSkillName={school} availableFocus={40} maxFO={40}
    focusState={{ exhausted: 0, channeled: 0, consumed: 0 } as never} splitterpunkte={0} onClose={() => {}} onCastSuccess={() => {}} onCastFailure={() => {}} onSpendSplitterpunkt={() => {}} />);
  const ticks = () => screen.getByTestId('zauber-ticks').textContent!;
  it('halbierte Zauberdauer gilt von selbst; als Spruch nach dem Grad, auch davon die Hälfte', () => {
    fenster({ Todesmagie: ['G', 'H'] }, { name: 'Proberitus', castTime: '5 Minuten' }, 'Todesmagie');
    expect(ticks()).toContain('2,5 Minuten');
    fireEvent.click(screen.getByTestId('zauberdauer-je-grad'));
    expect(ticks()).toContain('18 Ticks'); // 3 × 10 halbiert, dazu 3 fürs Auslösen
  });
  it('nur eine Aufladung je Zauber, diese mehrmals', () => {
    fenster({ 'Arkane Kunde': ['J', 'K'] }, { name: 'Probespruch', castTime: '15 Ticks' }, 'Todesmagie', { attrBase: { ...DEFAULT_STATE.attrBase, VER: 4 } });
    const k = (n: string) => within(screen.getByTestId('zauber-anpassungen')).getByRole('button', { name: new RegExp(n) });
    fireEvent.click(k('Probe K')); expect(ticks()).toContain('23 Ticks');
    expect(screen.queryByTestId('aufladung-mal')).toBeNull();
    fireEvent.click(k('Probe J')); expect(ticks()).toContain('23 Ticks');
    expect(k('Probe K').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Einmal mehr aufladen' }));
    expect(ticks()).toContain('28 Ticks');
    expect(screen.getByTestId('aufladung-mal').textContent).toContain('2×');
    expect(screen.getByTestId('aufladung-ziele').textContent).toContain('+2W6+6 Schaden');
  });
});
