/**
 * Charakterbogen als PDF (components/export/PdfExport.ts): dieselben Werte wie in der App und alle Angaben zum Spielen –
 * Fertigkeiten mit dauerhaften Boni, Angriffswerte je Waffe, Rüstung, Ausrüstung, Geld, Relikte und Wirkungen in Lagen.
 * Mit FOKUS_PDF_AUSGABE=<Datei> wird der Bogen zum Ansehen gespeichert.
 */
import fs from 'fs';
import { describe, expect, it } from 'vitest';
import { jsPDF } from 'jspdf';
import autoTableModul from 'jspdf-autotable';
import { charakterbogen } from '../components/export/PdfExport';
import { DEFAULT_STATE } from '../hooks/useCharacterState';
import { calculateCharacter } from '../utils/characterCalculations';
import { aktiverKatalog } from '../regelwerk/bruecke';
import { alleAusruestung } from '../regelwerk/ausruestung';
import { grwZauber } from '../regelwerk/grwListen';
import type { CharacterState, InventoryItem } from '../types';

const k = aktiverKatalog()!;
const ausr = alleAusruestung(k);
const breitschwert = ausr.find((i) => i.type === 'weapon' && i.name === 'Breitschwert')!;
const kette = ausr.find((i) => i.type === 'armor' && i.name === 'Kette, leicht')!;

const held = (): CharacterState => ({
  ...DEFAULT_STATE, name: 'Bogenheld', mode: 'xp', creationFinalized: true, xpTotal: 100,
  skillsBase: { ...DEFAULT_STATE.skillsBase, Empathie: 2, Klingenwaffen: 4 },
  // Einfühlsamkeit: dauerhaft +2 auf Empathie (eingerechnet); Gutes Gedächtnis: Bonus nur in einer Lage
  masteries: { Empathie: [{ id: 'm1', name: 'Einfühlsamkeit', tier: 1, cost: 0, isFree: true, isCreationBonus: false, source: 'GRW' }] },
  strengthsList: [{ name: 'Gutes Gedächtnis', level: 1, source: 'GRW' }],
  inventory: [
    { id: 'w1', name: 'Breitschwert', type: 'weapon', quantity: 1, equipped: true, weaponSkill: 'Klingenwaffen', damage: '1W6+4', wgs: 9, attributes: (breitschwert as { attributes?: string }).attributes },
    { id: 'a1', name: 'Kette, leicht', type: 'armor', quantity: 1, equipped: true, vtdBonus: 2, sr: 2, handicap: 1, tickModifier: 1 },
    { id: 'g1', name: 'Seil (10 m)', type: 'gear', quantity: 2, weight: 1 },
    { id: 'r1i', name: 'Ahnenklinge', type: 'weapon', quantity: 1, weaponSkill: 'Klingenwaffen', damage: '1W6+4', wgs: 9, hardness: 9, basisId: breitschwert.id },
  ] as InventoryItem[],
  money: { solare: 1, lunare: 23, telare: 45 },
  relikte: [{ id: 'r1', name: 'Ahnenklinge', punkte: 3, art: 'waffe', inventarId: 'r1i', basisId: breitschwert.id, basisName: 'Breitschwert',
    bausteine: [{ id: 'grw:verbesserung:haerte-1', anzahl: 2 }],
    chronik: [{ id: 'c1', art: 'belohnung', punkte: 1, text: 'Drachen erschlagen', heldengrad: 2 }] }],
});

/** Bogen bauen und jede Tabelle mitschreiben */
function bauen(state: CharacterState) {
  const tabellen: Array<{ head?: string[]; body: unknown[][] }> = [];
  const echt = autoTableModul as unknown as (d: jsPDF, o: unknown) => void;
  const autoTable = (d: jsPDF, o: unknown) => {
    const opt = o as { head?: unknown[][]; body: unknown[][] };
    tabellen.push({ head: opt.head?.[0] as string[] | undefined, body: opt.body });
    echt(d, o);
  };
  const calc = calculateCharacter(state);
  const doc = charakterbogen({ state, derived: calc.derived, heldengrad: calc.heldengrad, splinterPoints: calc.splinterPoints, xpSpent: calc.xpSpent,
    currentAttributes: calc.currentAttributes as unknown as Record<string, number>, groupedMasteries: calc.groupedMasteries, groupedSpells: calc.groupedSpells,
    getAttrValue: calc.getAttrValue }, jsPDF, autoTable);
  const zelle = (c: unknown) => (c && typeof c === 'object' ? String((c as { content?: unknown }).content ?? '') : String(c ?? ''));
  const zeilen = tabellen.flatMap((t) => t.body.map((r) => r.map(zelle)));
  return { doc, calc, tabellen, zeilen, roh: doc.output() };
}

describe('Charakterbogen als PDF', () => {
  it('Fertigkeitswerte wie in der App, mit dauerhaften Boni', () => {
    const { calc, zeilen } = bauen(held());
    expect(calc.getSkillBonus('Empathie')).toBe(2);
    const z = zeilen.find((r) => r[0] === 'Empathie' || r[3] === 'Empathie')!;
    const i = z[0] === 'Empathie' ? 2 : 5;
    expect(z[i]).toBe(String(calc.getSkillTotal('Empathie')));
  });

  it('Lebenspunkte und Fokus mit Robust und Erhöhter Fokuspool, Kürzel STÄ', () => {
    const s = { ...held(), strengthsList: [{ name: 'Robust', level: 1, source: 'GRW' }, { name: 'Erhöhter Fokuspool', level: 1, source: 'GRW' }] } as CharacterState;
    const { calc, zeilen } = bauen(s);
    expect(calc.maxLP).toBeGreaterThan(calc.derived.LP);
    expect(calc.maxFO).toBeGreaterThan(calc.derived.FO);
    expect(zeilen.find((r) => r[0] === 'Lebenspunkte (LP)')![1]).toBe(String(calc.maxLP));
    expect(zeilen.find((r) => r[0] === 'Fokus (FO)')![1]).toBe(String(calc.maxFO));
    expect(zeilen.find((r) => r[0] === 'Stärke')![1]).toBe('STÄ');
  });

  it('Zauber mit den Angaben für den Tisch, Schwierigkeit fest oder als Widerstand', () => {
    const wahl = [grwZauber().find((z) => z.difficultyType === 'fest')!, grwZauber().find((z) => z.difficultyType === 'KW')!];
    const { tabellen } = bauen({ ...held(), spellsList: wahl.map((z) => ({ name: z.name, school: z.school, grade: z.grade, cost: z.cost, source: 'GRW' })) } as unknown as CharacterState);
    const t = tabellen.find((x) => x.head?.[0] === 'Zauber')!;
    const z = (n: string) => t.body.find((r) => r[0] === n)!.map(String);
    expect(z(wahl[0].name)[2]).toBe(String(wahl[0].difficultyValue));
    expect(z(wahl[1].name)[2]).toBe('KW');
    expect(z(wahl[0].name)[3]).toBe(wahl[0].cost);
  });

  it('Kampffertigkeiten ohne festen Wert, dafür Angriffswert je Waffe', () => {
    const { calc, zeilen, tabellen } = bauen(held());
    const kf = zeilen.find((r) => r[0] === 'Klingenwaffen' || r[3] === 'Klingenwaffen')!;
    expect(kf[kf[0] === 'Klingenwaffen' ? 2 : 5]).toBe('–');
    const waffen = tabellen.find((t) => t.head?.[0] === 'Waffe')!;
    const bs = waffen.body.find((r) => String(r[0]) === 'Breitschwert')!;
    expect(String(bs[2])).toMatch(new RegExp(`^${calc.getAttackValue('Klingenwaffen', ['BEW', 'STA'])}\\b|^\\d+`));
    expect(String(bs[3])).toBe('1W6+4');
    expect(waffen.body.some((r) => String(r[0]) === 'Waffenlos')).toBe(true);
  });

  it('Rüstung, Ausrüstung, Traglast und Geld', () => {
    const { zeilen, roh } = bauen(held());
    expect(zeilen.find((r) => r[0] === 'Kette, leicht')?.slice(1, 5)).toEqual(['+2', '2', '1', '1']);
    expect(zeilen.find((r) => r[0] === 'Seil (10 m)')?.slice(2)).toEqual(['2', '1']);
    expect(roh).toContain('Geld: 1 Solare, 23 Lunare, 45 Telare');
    expect(roh).toMatch(/Angelegt gesamt: SR 2/);
  });

  it('Relikte mit Bausteinen, Härte und Chronik', () => {
    const { zeilen, roh } = bauen(held());
    expect(roh).toContain('RELIKTE');
    expect(roh).toContain('Ahnenklinge \\(3 Punkte\\)');
    expect(zeilen.find((r) => r[0] === 'Bausteine')?.[1]).toMatch(/Härte \+1 ×2/);
    expect(zeilen.find((r) => r[0] === 'Härte')?.[1]).toBe('9');
    expect(zeilen.find((r) => /^Chronik/.test(r[0]))?.[1]).toMatch(/Drachen erschlagen/);
  });

  it('Wirkungen in bestimmten Lagen stehen mit Bedingung auf dem Bogen', () => {
    const { calc, zeilen, roh } = bauen(held());
    const bed = calc.wirkungen!.liste.filter((w) => w.status === 'bedingt');
    expect(bed.length).toBeGreaterThan(0);
    expect(roh).toContain('WIRKUNGEN UND SITUATIVE BONI');
    expect(zeilen.some((r) => r[0] === 'In bestimmten Lagen')).toBe(true);
    expect(zeilen.some((r) => r[0] === bed[0].quelleName && r[1].includes(bed[0].wirkung.bedingung ?? ''))).toBe(true);
    // eingerechnete Boni stehen schon im Wert und nicht noch einmal unter Wirkungen
    expect(zeilen.some((r) => r[0] === 'Einfühlsamkeit')).toBe(false);
  });

  it('ohne Waffen, Relikte und Wirkungen bleibt der Bogen vollständig', () => {
    const { doc, roh } = bauen({ ...DEFAULT_STATE, name: 'Leer' });
    expect(roh).toContain('AUSRÜSTUNG UND GELD');
    expect(roh).not.toContain('RELIKTE');
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
  });

  it('Beispiel speichern', () => {
    const { doc } = bauen(held());
    if (process.env.FOKUS_PDF_AUSGABE) fs.writeFileSync(process.env.FOKUS_PDF_AUSGABE, Buffer.from(doc.output('arraybuffer')));
    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
  });
});
