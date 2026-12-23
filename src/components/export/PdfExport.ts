import { anzahl, attributKuerzel } from '../../utils/worte';
import { getFullSpellInfo } from '../../utils/magicRules';
import type { jsPDF } from 'jspdf';

import { calculateCharacter } from '../../utils/characterCalculations';
import type {
  CharacterState,
  DerivedStats,
  ItemEntry,
  Mastery,
  Spell,
} from '../../types';
import { grwAttribute, grwFertigkeitsKategorien, grwFertigkeitsattribute, grwRassen } from '../../regelwerk/grwListen';
import { aktiverKatalog } from '../../regelwerk/bruecke';
import { begleiterSeiten, pdfText } from './begleiterPdf';
import { alleAusruestung, findeAusruestung, mindestattributeVon, mindestFehlbetrag, waffenAttribute, waffenlosImPaket } from '../../regelwerk/ausruestung';
import { isSkillAffectedByBehinderung } from '../../utils/conditionModifiers';
import { beschaedigungsMalus } from '../../regelwerk/patzer';
import { auswahlAnzeige, bausteineAktiv, reliktWerte } from '../../regelwerk/relikte';
import { wirkungKurz, type WirkungsStatus } from '../../regelwerk/wirkungen';

interface GroupedItem<T> {
  skill: string;
  items: T[];
}

export interface GeneratePdfOptions {
  state: CharacterState;
  derived: DerivedStats;
  heldengrad: { name: string };
  splinterPoints: number;
  xpSpent: number;
  currentAttributes: Record<string, number>;
  groupedMasteries: Array<GroupedItem<Mastery>>;
  groupedSpells: Array<GroupedItem<Spell>>;
  getAttrValue: (key: string) => number;
}

const colBlue: [number, number, number] = [27, 54, 93];
const colGold: [number, number, number] = [197, 160, 89];
const colText: [number, number, number] = [44, 24, 16];
const colLight: [number, number, number] = [250, 244, 230];

export async function generatePdfForState(state: CharacterState): Promise<void> {
  const calc = calculateCharacter(state);
  await generatePDF({
    state,
    derived: calc.derived,
    heldengrad: calc.heldengrad,
    splinterPoints: calc.splinterPoints,
    xpSpent: calc.xpSpent,
    currentAttributes: calc.currentAttributes,
    groupedMasteries: calc.groupedMasteries,
    groupedSpells: calc.groupedSpells,
    getAttrValue: calc.getAttrValue,
  });
}

export async function generatePDF(opts: GeneratePdfOptions): Promise<void> {
  const [{ default: jsPDFClass }, autoTableModule] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const autoTable = (autoTableModule.default || autoTableModule) as unknown as AutoTable;
  const doc = charakterbogen(opts, jsPDFClass, autoTable);
  doc.save(`${(opts.state.name || 'Held').replace(/[^\p{L}\p{N}_-]+/gu, '_')}_Charakterbogen.pdf`);
}

type AutoTable = (d: jsPDF, options: import('jspdf-autotable').UserOptions) => void;
const ART: Record<string, string> = { gear: 'Ausrüstung', alchemika: 'Alchemikum', other: 'Sonstiges' };
const vz = (n: number) => (n > 0 ? `+${n}` : String(n));

/** Charakterbogen als PDF-Dokument (ohne Speichern); Werte wie in der App aus calculateCharacter und den geladenen Paketen */
export function charakterbogen(opts: GeneratePdfOptions, jsPDFClass: new () => jsPDF, autoTable: AutoTable): jsPDF {

  const {
    state,
    derived,
    heldengrad,
    splinterPoints,
    xpSpent,
    currentAttributes,
    groupedMasteries,
    groupedSpells,
    getAttrValue,
  } = opts;
  const {
    name,
    race,
    moonSign,
    homeRegion,
    xpTotal,
    attrBase,
    raceBonusAttrs,
    attrIncrements,
    skillsBase,
    skillsXp,
    strengthsList,
    weaknessesList,
    resourcesList,
    languagesList,
  } = state;

  const doc = new jsPDFClass();
  let y = 20;
  // dieselben Werte wie in der App: Fertigkeitswerte mit dauerhaften Boni, Angriffswerte, Rüstung, Traglast, Wirkungen
  const calc = calculateCharacter(state);
  const katalog = aktiverKatalog();
  const inventory = state.inventory ?? [];
  const endY = () => (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  const platz = (hoehe: number) => { if (y > 287 - hoehe) { doc.addPage(); y = 20; } };
  const ueberschrift = (t: string, groesse = 12) => {
    doc.setFont('times', 'bold'); doc.setFontSize(groesse); doc.setTextColor(colBlue[0], colBlue[1], colBlue[2]); doc.text(pdfText(t), 14, y);
  };
  const tabelle = (head: string[] | null, body: Array<Array<string | number>>, extra: Record<string, unknown> = {}) => {
    autoTable(doc, {
      startY: y, ...(head ? { head: [head.map(pdfText)] } : {}), body: body.map((r) => r.map((c) => (typeof c === 'string' ? pdfText(c) : c))),
      theme: 'grid',
      headStyles: { fillColor: colBlue, textColor: 255, font: 'times', fontSize: 9 },
      bodyStyles: { font: 'times', textColor: colText, fontSize: 9, cellPadding: 1.5 },
      margin: { left: 14, right: 14 }, styles: { overflow: 'linebreak' }, ...extra,
    });
    y = endY() + 8;
  };

  /**
   * Tabelle mit Zwischenzeilen: passt eine Gruppe nicht mehr auf die Seite, beginnt sie auf der nächsten (mit Kopfzeile),
   * damit eine Zwischenzeile nie allein unten steht. Höhe geschätzt (rund 7 mm je Zeile).
   */
  const gruppenTabelle = (head: string[] | null, gruppen: { titel: string; zeilen: Array<Array<string | number>> }[], spalten: number, titelStil: Record<string, unknown>, extra: Record<string, unknown>) => {
    let kopf = true;
    for (const g of gruppen) {
      const hoehe = 7 * (g.zeilen.length + 1 + (kopf && head ? 1 : 0));
      if (y > 20 && y + Math.min(hoehe, 7 * 4) > 280 || (y > 60 && y + hoehe > 280 && hoehe < 100)) { doc.addPage(); y = 20; kopf = true; }
      const titel = { content: pdfText(g.titel), colSpan: spalten, styles: { fillColor: colLight, fontStyle: 'bold', ...titelStil } } as unknown as string;
      tabelle(kopf ? head : null, [[titel], ...g.zeilen], extra);
      y -= 8; kopf = false;
    }
    y += 8;
  };

  // Title Section
  doc.setFillColor(colBlue[0], colBlue[1], colBlue[2]);
  doc.rect(0, 0, 210, 35, 'F');
  doc.setFont('times', 'bold');
  doc.setFontSize(28);
  doc.setTextColor(255, 255, 255);
  doc.text('SPLITTERMOND', 105, 22, { align: 'center' });
  doc.setFontSize(12);
  doc.setTextColor(colGold[0], colGold[1], colGold[2]);
  doc.text('CHARAKTERDOKUMENT', 105, 29, { align: 'center' });
  doc.setDrawColor(colGold[0], colGold[1], colGold[2]);
  doc.setLineWidth(2);
  doc.line(0, 35, 210, 35);

  // General Info
  y = 45;
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(colText[0], colText[1], colText[2]);

  const generalInfo = [
    ['Name', name, 'Rasse', race],
    ['Heldengrad', heldengrad.name, 'Splitterpunkte', String(splinterPoints)],
    ['Mondzeichen', moonSign || '-', 'Region', homeRegion || '-'],
    ['Erfahrung (Gesamt)', String(xpTotal), 'Erfahrung (Investiert)', String(xpSpent)],
  ];

  autoTable(doc, {
    startY: y,
    body: generalInfo,
    theme: 'plain',
    styles: { font: 'times', fontSize: 10, cellPadding: 2, textColor: colText },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 38 },
      1: { cellWidth: 50 },
      2: { fontStyle: 'bold', cellWidth: 41 },
      3: { cellWidth: 'wrap' },
    },
    margin: { left: 14, right: 14 },
  });

  y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
  doc.setDrawColor(200, 200, 200);
  doc.setLineWidth(0.5);
  doc.line(14, y, 196, y);
  y += 8;

  // Attributes
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(colBlue[0], colBlue[1], colBlue[2]);
  doc.text('ATTRIBUTE', 14, y);

  const raceData = grwRassen()[race as keyof ReturnType<typeof grwRassen>] as {
    mods: Record<string, number>;
  };
  const attrBody = Object.keys(grwAttribute()).map((k) => {
    const base = attrBase[k as keyof typeof attrBase] ?? 0;
    const raceMod = (raceData?.mods?.[k] ?? 0) as number;
    const bonus = raceBonusAttrs.includes(k) ? 1 : 0;
    const startVal = base + raceMod + bonus;
    return [grwAttribute()[k as keyof ReturnType<typeof grwAttribute>], attributKuerzel(k), startVal, getAttrValue(k)];
  });

  autoTable(doc, {
    startY: y + 3,
    head: [['Attribut', 'Kürzel', 'Start', 'Wert']],
    body: attrBody,
    theme: 'grid',
    headStyles: { fillColor: colBlue, textColor: 255, font: 'times', fontStyle: 'bold' },
    bodyStyles: { font: 'times', textColor: colText, halign: 'center' },
    columnStyles: { 0: { halign: 'left' } },
    margin: { left: 14 },
    tableWidth: 85,
  });

  doc.text('ABGELEITETE WERTE', 110, y);
  const derivedBody = [
    // mit Stärken wie Robust und Erhöhter Fokuspool, wie in der App
    ['Lebenspunkte (LP)', calc.maxLP],
    ['Fokus (FO)', calc.maxFO],
    ['Geschwindigkeit (GSW)', derived.GSW],
    ['Initiative (INI)', derived.INI],
    ['Verteidigung (VTD)', derived.VTD],
    ['Schadensreduktion (SR)', derived.SR],
    ['Geistiger Widerstand (GW)', derived.GW],
    ['Körperlicher Widerstand (KW)', derived.KW],
  ];

  autoTable(doc, {
    startY: y + 3,
    head: [['Wert', 'Gesamt']],
    body: derivedBody,
    theme: 'grid',
    headStyles: { fillColor: colGold, textColor: colText, font: 'times', fontStyle: 'bold' },
    bodyStyles: { font: 'times', textColor: colText, halign: 'center', fontStyle: 'bold' },
    columnStyles: { 0: { halign: 'left', fontStyle: 'normal' } },
    margin: { left: 110 },
    tableWidth: 85,
  });

  y =
    (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;

  // Skills
  const skillCats = [
    { key: 'GENERAL', label: 'ALLGEMEINE FERTIGKEITEN' },
    { key: 'COMBAT', label: 'KAMPFFERTIGKEITEN' },
    { key: 'MAGIC', label: 'MAGIESCHULEN' },
  ];

  for (const cat of skillCats) {
    const catSkills = grwFertigkeitsKategorien()[cat.key as keyof ReturnType<typeof grwFertigkeitsKategorien>] as string[];
    const skillsInCat = catSkills.map((s) => {
      const val = (Number(skillsBase[s]) || 0) + (Number(skillsXp[s]) || 0);
      const attrKeys = grwFertigkeitsattribute()[s];
      // Kampffertigkeiten haben keinen festen Wert: Attribute und Angriffswert hängen an der Waffe (GRW S. 185)
      if (cat.key === 'COMBAT') return { name: s, val, total: '–' as string | number };
      const ohneBoni = attrKeys
        ? val + Number(currentAttributes[attrKeys[0]]) + Number(currentAttributes[attrKeys[1]])
        : val;
      // wie in der App: mit dauerhaften Boni aus Stärken und Meisterschaften
      const total: string | number = calc.getSkillTotal(s) ?? ohneBoni;
      return { name: s, val, total };
    });

    if (skillsInCat.length > 0) {
      if (y > 250) {
        doc.addPage();
        y = 20;
      }
      doc.setFont('times', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(colBlue[0], colBlue[1], colBlue[2]);
      doc.text(cat.label, 14, y);
      y += 2;

      const rows = [];
      for (let i = 0; i < skillsInCat.length; i += 2) {
        const s1 = skillsInCat[i];
        const s2 = skillsInCat[i + 1];
        rows.push([
          s1.name,
          s1.val === 0 ? '' : s1.val,
          s1.total,
          s2 ? s2.name : '',
          s2 && s2.val !== 0 ? s2.val : '',
          s2 ? s2.total : '',
        ]);
      }

      autoTable(doc, {
        startY: y,
        head: [['Fertigkeit', 'Pkt', 'Wert', 'Fertigkeit', 'Pkt', 'Wert']],
        body: rows,
        theme: 'grid',
        headStyles: {
          fillColor: colBlue,
          textColor: 255,
          font: 'times',
          fontSize: 9,
          halign: 'center',
        },
        bodyStyles: {
          font: 'times',
          textColor: colText,
          fontSize: 9,
          halign: 'center',
          cellPadding: 1.5,
        },
        columnStyles: {
          0: { halign: 'left', fontStyle: 'bold', cellWidth: 63 },
          1: { cellWidth: 14 },
          2: { cellWidth: 14, fontStyle: 'bold' },
          3: { halign: 'left', fontStyle: 'bold', cellWidth: 63 },
          4: { cellWidth: 14 },
          5: { cellWidth: 14, fontStyle: 'bold' },
        },
        margin: { left: 14, right: 14 },
        styles: { overflow: 'linebreak' },
        tableWidth: 182,
      });

      y =
        (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY +
        8;
      // Die Werte stehen wie in der App ohne Behinderung; was am Tisch noch abgeht, steht darunter
      const behindert = calc.totalHandicap > 0 ? catSkills.filter(isSkillAffectedByBehinderung) : [];
      const zusatz = cat.key === 'COMBAT' ? 'Kampffertigkeiten: Der Angriffswert hängt von der Waffe ab, siehe Waffen.'
        : cat.key === 'GENERAL' && behindert.length ? `Behinderung: noch ${calc.totalHandicap} abziehen bei ${behindert.join(', ')}.` : '';
      if (zusatz) {
        doc.setFont('times', 'italic'); doc.setFontSize(8); doc.setTextColor(colText[0], colText[1], colText[2]);
        doc.text(pdfText(zusatz), 14, y - 4);
        y += 2;
      }
    }
  }

  // Waffen, Rüstung und Schild mit den Werten des Kampf-Tabs
  const waffen = inventory.filter((i) => i.type === 'weapon');
  const waffenlos = waffenlosImPaket(katalog);
  const attrText = (l: string[]) => l.map((a) => (a === 'STA' ? 'STÄ' : a)).join('+');
  const waffenZeilen: Array<Array<string | number>> = [];
  if (waffenlos) {
    const att = waffenlos.kampfAttribute ?? [];
    waffenZeilen.push(['Waffenlos', 'Handgemenge', `${calc.getAttackValue('Handgemenge', att)} (${attrText(att)})`, waffenlos.damage ?? '', String(waffenlos.wgs ?? ''), '–', waffenlos.attributes || '–']);
  }
  for (const w of waffen) {
    const skill = w.weaponSkill || 'Klingenwaffen';
    const att = waffenAttribute(w, katalog);
    // Mindestattribute nicht erreicht: Fehlbetrag vom Angriff ab, auf die WGS auf (GRW S. 186); Beschädigung (GRW S. 172)
    const fehl = mindestFehlbetrag(mindestattributeVon({ ...w, type: 'weapon' }, katalog), calc.currentAttributes as unknown as Record<string, number>);
    const malus = beschaedigungsMalus(w.beschaedigung, katalog);
    const at = malus === null ? 'unbrauchbar' : `${calc.getAttackValue(skill, att) - fehl - malus}${att.length ? ` (${attrText(att)})` : ''}`;
    const wgs = w.wgs !== undefined && w.wgs !== '' ? `${w.wgs}${fehl ? ` (+${fehl})` : ''}` : '–';
    waffenZeilen.push([`${w.name}${w.equipped ? '' : ' (im Gepäck)'}${w.beschaedigung ? ` – ${w.beschaedigung}` : ''}`, skill, at, w.damage || '–', wgs, w.range || '–', w.attributes || '–']);
  }
  if (waffenZeilen.length) {
    platz(30); ueberschrift('WAFFEN'); y += 2;
    tabelle(['Waffe', 'Fertigkeit', 'Angriff', 'Schaden', 'WGS', 'Reichw.', 'Merkmale'], waffenZeilen,
      { columnStyles: { 0: { cellWidth: 38, fontStyle: 'bold' }, 1: { cellWidth: 26 }, 2: { cellWidth: 24 }, 3: { cellWidth: 20 }, 4: { cellWidth: 14 }, 5: { cellWidth: 16 } } });
  }
  const schutz = inventory.filter((i) => i.type === 'armor' || i.type === 'shield');
  if (schutz.length) {
    platz(30); ueberschrift('RÜSTUNG UND SCHILD'); y += 2;
    tabelle(['Gegenstand', 'VTD', 'SR', 'Behinderung', 'Tick-Zuschlag', 'Merkmale'],
      schutz.map((i) => [`${i.name}${i.type === 'shield' ? ' (Schild)' : ''}${i.equipped ? '' : ' (abgelegt)'}`, i.vtdBonus ? vz(i.vtdBonus) : '–', i.sr ?? '–', i.handicap ?? '–', i.tickModifier ?? '–', i.attributes || '–']),
      { columnStyles: { 0: { cellWidth: 50, fontStyle: 'bold' } } });
    doc.setFont('times', 'normal'); doc.setFontSize(9); doc.setTextColor(colText[0], colText[1], colText[2]);
    doc.text(pdfText(`Angelegt gesamt: SR ${calc.armorSR}, Behinderung ${calc.totalHandicap}, Tick-Zuschlag ${calc.gearTickModifier}`), 14, y - 4);
    y += 6;
  }

  // S/W/R/Languages
  if (y > 220) {
    doc.addPage();
    y = 20;
  }
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(colBlue[0], colBlue[1], colBlue[2]);
  doc.text('STÄRKEN, SCHWÄCHEN & RESSOURCEN', 14, y);

  const swBody: Array<(string | number)[]> = [];
  const maxRows = Math.max(
    strengthsList.length,
    weaknessesList.length,
    resourcesList.length,
    languagesList.length,
  );
  for (let i = 0; i < maxRows; i++) {
    const sItem = strengthsList[i] as ItemEntry | undefined;
    const s = sItem ? (sItem.level > 1 ? `${sItem.name} (${sItem.level})` : sItem.name) : '';
    const w = (weaknessesList[i] as ItemEntry | undefined)?.name ?? '';
    const r = (resourcesList[i] as ItemEntry | undefined)
      ? `${resourcesList[i].name} (${resourcesList[i].level})`
      : '';
    const l = (languagesList[i] as ItemEntry | undefined)?.name ?? '';
    swBody.push([s, w, r, l]);
  }

  if (swBody.length > 0) {
    autoTable(doc, {
      startY: y + 3,
      head: [['Stärken', 'Schwächen', 'Ressourcen', 'Sprachen']],
      body: swBody,
      theme: 'grid',
      headStyles: { fillColor: colGold, textColor: colText, font: 'times' },
      bodyStyles: { font: 'times', textColor: colText, fontSize: 9 },
      columnStyles: {
        0: { cellWidth: 45, overflow: 'linebreak' },
        1: { cellWidth: 45, overflow: 'linebreak' },
        2: { cellWidth: 45, overflow: 'linebreak' },
        3: { cellWidth: 45, overflow: 'linebreak' },
      },
      margin: { left: 14, right: 14 },
      tableWidth: 180,
    });
    y =
      (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY +
      10;
  }

  // Masteries
  if (groupedMasteries.length > 0) {
    if (y > 250) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('times', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(colBlue[0], colBlue[1], colBlue[2]);
    doc.text('MEISTERSCHAFTEN', 14, y);
    y += 5;

    groupedMasteries.forEach((group) => {
      if (y > 260) {
        doc.addPage();
        y = 20;
      }
      doc.setFillColor(colLight[0], colLight[1], colLight[2]);
      doc.setDrawColor(colGold[0], colGold[1], colGold[2]);
      doc.rect(14, y, 182, 6, 'F');
      doc.setFont('times', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(colBlue[0], colBlue[1], colBlue[2]);
      doc.text(group.skill, 16, y + 4.5);
      y += 6;

      const rows = group.items.map((m) => {
        const showTier = !/\(S\d+\)/.test(m.name);
        const mName = showTier ? `${m.name} (S${m.tier})` : m.name;
        const ref = m.source + (m.page ? ` S. ${m.page}` : '');
        return [mName, ref];
      });

      autoTable(doc, {
        startY: y,
        body: rows,
        theme: 'plain',
        styles: { font: 'times', fontSize: 10, cellPadding: 1.5, textColor: colText },
        columnStyles: { 0: { cellWidth: 110, fontStyle: 'bold' }, 1: { cellWidth: 40 } },
        margin: { left: 14, right: 14 },
        tableWidth: 150,
      });
      y =
        (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY +
        2;
    });
    y += 5;
  }

  // Spells
  if (groupedSpells.length > 0) {
    if (y > 250) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('times', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(colBlue[0], colBlue[1], colBlue[2]);
    doc.text('ZAUBER', 14, y);
    y += 2;
    // je Zauber die Angaben, die man am Tisch braucht; Schulen als Zwischenzeilen
    const gruppen = groupedSpells.map((g) => ({ titel: g.skill, zeilen: g.items.map((roh) => {
      const z = getFullSpellInfo(roh);
      const schwierigkeit = z.difficultyType === 'fest' ? String(z.difficultyValue ?? z.difficulty ?? '–') : z.difficultyType ?? z.difficulty ?? '–';
      return [z.name, z.grade, schwierigkeit, String(z.cost ?? '–'), z.castTime ?? '–', z.range ?? '–', z.duration ?? '–', `${z.source ?? ''}${z.page ? ` S. ${z.page}` : ''}`]
        .map((x) => (x === '—' ? '–' : x)) as Array<string | number>;
    }) }));
    gruppenTabelle(['Zauber', 'Grad', 'Schw.', 'Fokus', 'Zauberdauer', 'Reichweite', 'Wirkungsdauer', 'Quelle'], gruppen, 8, { textColor: colBlue }, {
      columnStyles: { 0: { cellWidth: 47, fontStyle: 'bold' }, 1: { cellWidth: 11, halign: 'center' }, 2: { cellWidth: 13, halign: 'center' }, 3: { cellWidth: 16, halign: 'center' }, 4: { cellWidth: 22 }, 5: { cellWidth: 22 }, 6: { cellWidth: 27 }, 7: { cellWidth: 24 } },
    });
  }

  // Wirkungen, die nicht als Zahl im Bogen stehen: dauerhaft, in bestimmten Lagen, bei Manövern (wie die Karte „Wirkungen“)
  const gruppen: Array<{ status: WirkungsStatus; titel: string }> = [
    { status: 'dauerhaft', titel: 'Dauerhaft' }, { status: 'bedingt', titel: 'In bestimmten Lagen' }, { status: 'manoever', titel: 'Bei Manövern' },
  ];
  const wl = calc.wirkungen?.liste ?? [];
  const wGruppen = gruppen.map((g) => ({ titel: g.titel, zeilen: wl.filter((x) => x.status === g.status).map((cw) => {
    const bed = cw.wirkung.bedingung || (cw.wirkung.gegen_typus ? `gegen ${cw.wirkung.gegen_typus}` : '');
    return [cw.quelleName, `${wirkungKurz(cw.wirkung)}${bed ? ` – ${bed}` : ''}`];
  }) })).filter((g) => g.zeilen.length);
  if (wGruppen.length) {
    y += 6; platz(30); ueberschrift('WIRKUNGEN UND SITUATIVE BONI'); y += 2;
    gruppenTabelle(null, wGruppen, 2, {}, { columnStyles: { 0: { cellWidth: 50, fontStyle: 'bold' } } });
  }

  // Ausrüstung, Traglast und Geld
  const sonstiges = inventory.filter((i) => i.type !== 'weapon' && i.type !== 'armor' && i.type !== 'shield');
  const geld = state.money ?? { solare: 0, lunare: 0, telare: 0 };
  platz(30); ueberschrift('AUSRÜSTUNG UND GELD'); y += 2;
  if (sonstiges.length) {
    tabelle(['Gegenstand', 'Art', 'Anzahl', 'Last'],
      sonstiges.map((i) => [i.name, i.category || ART[i.type] || '', i.quantity ?? 1, i.weight ?? '–']),
      { columnStyles: { 0: { cellWidth: 90, fontStyle: 'bold' }, 2: { halign: 'center' }, 3: { halign: 'center' } } });
  } else y += 7;
  doc.setFont('times', 'normal'); doc.setFontSize(10); doc.setTextColor(colText[0], colText[1], colText[2]);
  const last = !state.ignoreEncumbrance && Number.isFinite(calc.loadCapacity) ? `Traglast: ${calc.totalLoad} von ${calc.loadCapacity}` : `Last gesamt: ${calc.totalLoad}`;
  doc.text(pdfText(`Geld: ${geld.solare ?? 0} Solare, ${geld.lunare ?? 0} Lunare, ${geld.telare ?? 0} Telare    ${last}`), 14, y - 3);
  y += 6;

  // Relikte: Bausteine, geänderte Werte, Härte, Chronik und Beseelung (wie die Relikt-Karte im Inventar)
  const relikte = state.relikte ?? [];
  if (relikte.length) {
    const bausteine = katalog ? bausteineAktiv(katalog) : [];
    const nachId = new Map(bausteine.map((b) => [b.id, b]));
    const ausruestung = katalog ? alleAusruestung(katalog) : [];
    platz(30); ueberschrift('RELIKTE'); y += 2;
    for (const r of relikte) {
      const basis = findeAusruestung(ausruestung, r.basisId);
      const item = inventory.find((i) => i.id === r.inventarId);
      const z: Array<Array<string | number>> = [];
      const art = r.art ? r.art.charAt(0).toUpperCase() + r.art.slice(1) : '';
      z.push(['Gegenstand', [r.basisName || basis?.name || '', art].filter(Boolean).join(', ') || '–']);
      if (r.bausteine.length) {
        z.push(['Bausteine', r.bausteine.map((w) => {
          const b = nachId.get(w.id);
          const wahl = auswahlAnzeige(b, w, katalog);
          return `${w.name || b?.name || w.id}${w.anzahl > 1 ? ` ×${w.anzahl}` : ''}${w.grad !== undefined ? ` (Grad ${w.grad})` : ''}${w.stufe !== undefined ? ` (Stufe ${w.stufe})` : ''}${wahl ? `: ${wahl}` : ''}`;
        }).join('; ')]);
        const werte = katalog ? reliktWerte(r, bausteine, basis).zeilen : [];
        if (werte.length) z.push(['Geänderte Werte', werte.join('; ')]);
      }
      if (item?.hardness !== undefined) z.push(['Härte', item.hardness]);
      for (const c of r.chronik ?? []) z.push([`Chronik (${c.punkte > 0 ? '+' : ''}${c.punkte} P.)`, [c.text, c.heldengrad ? `Heldengrad ${c.heldengrad}` : '', c.datum ?? ''].filter(Boolean).join(' – ')]);
      if (r.beseelung) {
        const be = r.beseelung;
        z.push(['Beseelung', [katalog?.get(be.domaene)?.name ?? be.domaene, be.heiliger, be.gebote ? `Gebote: ${be.gebote}` : ''].filter(Boolean).join(' – ')]);
        const ruht = be.ruht ?? 0;
        be.kraefte.forEach((kr, i) => z.push([`Kraft ${i + 1}`, [katalog?.get(kr.id)?.name ?? kr.id, kr.queste ? `Queste: ${kr.queste}` : '', kr.erfuellt ? 'erfüllt' : '',
          i >= be.kraefte.length - ruht ? 'ruht' : ''].filter(Boolean).join(' – ')]));
      }
      if (r.notiz) z.push(['Notiz', r.notiz]);
      platz(25);
      doc.setFillColor(colLight[0], colLight[1], colLight[2]); doc.rect(14, y, 182, 6, 'F');
      doc.setFont('times', 'bold'); doc.setFontSize(10); doc.setTextColor(colBlue[0], colBlue[1], colBlue[2]);
      doc.text(pdfText(`${r.name} (${anzahl(r.punkte, 'Punkt', 'Punkte')})`), 16, y + 4.5);
      y += 6;
      tabelle(null, z, { theme: 'plain', columnStyles: { 0: { cellWidth: 40, fontStyle: 'bold' } } });
      y -= 4;
    }
  }

  // Begleiter: je Begleiter ein Wertekasten mit Kästchen für LP und Fokus (braucht die geladenen Pakete)
  if (katalog) begleiterSeiten(doc, autoTable, katalog, state, calc, { blau: colBlue, gold: colGold, text: colText, hell: colLight });

  return doc;
}
