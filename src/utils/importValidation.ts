import type {
  CharacterState,
  AttrMap,
  ItemEntry,
  Mastery,
  Spell,
  PlayState,
  AppMode,
  AdvancementLogEntry,
  InventoryItem,
  Money,
  ChanneledSpell,
  Begleiter,
  ReliktBeseelung,
  ReliktChronikEintrag,
} from '../types';
import { generateId } from './id';

const VALID_MODES: AppMode[] = ['creation', 'xp', 'play', 'combat', 'inventory', 'begleiter'];

function isString(v: unknown): v is string {
  return typeof v === 'string';
}

function isNumber(v: unknown): v is number {
  return typeof v === 'number' && isFinite(v);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isArray(v: unknown): v is unknown[] {
  return Array.isArray(v);
}

/** `ersatz`: Wert für fehlende oder ungültige Angaben (Grundwert 1, Steigerungen 0) */
function validateAttrMap(v: unknown, ersatz: number): AttrMap | undefined {
  if (!isRecord(v)) return undefined;
  const keys: (keyof AttrMap)[] = ['AUS', 'BEW', 'INT', 'KON', 'MYS', 'STA', 'VER', 'WIL'];
  const result: Partial<AttrMap> = {};
  for (const k of keys) {
    const val = v[k];
    result[k] = isNumber(val) ? Math.round(val) : ersatz;
  }
  return result as AttrMap;
}

function validateNumberRecord(v: unknown): Record<string, number> | undefined {
  if (!isRecord(v)) return undefined;
  const result: Record<string, number> = {};
  for (const [k, val] of Object.entries(v)) {
    if (isString(k) && isNumber(val)) {
      result[k] = val;
    }
  }
  return result;
}

function validateItemEntry(v: unknown): ItemEntry | null {
  if (!isRecord(v)) return null;
  if (!isString(v.name)) return null;
  return {
    name: v.name,
    level: isNumber(v.level) ? v.level : 1,
    source: isString(v.source) ? v.source : 'unknown',
    desc: isString(v.desc) ? v.desc : undefined,
    pointCost: isNumber(v.pointCost) ? v.pointCost : undefined,
    isFree: typeof v.isFree === 'boolean' ? v.isFree : undefined,
    sourceRef: isString(v.sourceRef) ? v.sourceRef : undefined,
    page: isNumber(v.page) ? v.page : undefined,
    isRacial: typeof v.isRacial === 'boolean' ? v.isRacial : undefined,
    onlyCreation: typeof v.onlyCreation === 'boolean' ? v.onlyCreation : undefined,
    // Stufen einer Ressource mit EP bzw. als Belohnung: ohne sie stimmen die ausgegebenen EP nach dem Import nicht
    ...(isNumber(v.xpStufen) ? { xpStufen: v.xpStufen } : {}),
    ...(isNumber(v.belohnungStufen) ? { belohnungStufen: v.belohnungStufen } : {}),
    ...(isString(v.regelId) ? { regelId: v.regelId } : {}),
  };
}

/**
 * Liste prüfen: ungültige Einträge werden übersprungen und in `uebersprungen` genannt, die übrigen bleiben.
 * (Ein Import ersetzt den ganzen Charakter; die Liste ganz zu verwerfen, hieße alle Einträge zu verlieren.)
 */
function gueltigeEintraege<T>(v: unknown, pruefe: (x: unknown) => T | null, bereich: string, uebersprungen: string[]): T[] | undefined {
  if (!isArray(v)) { uebersprungen.push(`${bereich}: ganze Liste unlesbar`); return undefined; }
  const result = v.map(pruefe).filter((x): x is T => x !== null);
  const fehlt = v.length - result.length;
  if (fehlt) uebersprungen.push(`${bereich}: ${fehlt} ${fehlt === 1 ? 'Eintrag' : 'Einträge'}`);
  return result;
}

function validateMastery(v: unknown): Mastery | null {
  if (!isRecord(v)) return null;
  if (!isString(v.name)) return null;
  return {
    id: isString(v.id) && v.id ? v.id : generateId(),
    name: v.name,
    tier: isNumber(v.tier) ? v.tier : 1,
    cost: isNumber(v.cost) ? v.cost : 0,
    isFree: typeof v.isFree === 'boolean' ? v.isFree : false,
    isCreationBonus: typeof v.isCreationBonus === 'boolean' ? v.isCreationBonus : false,
    source: isString(v.source) ? v.source : 'unknown',
    page: isNumber(v.page) ? v.page : undefined,
    desc: isString(v.desc) ? v.desc : undefined,
    skill: isString(v.skill) ? v.skill : undefined,
    userNote: isString(v.userNote) ? v.userNote : undefined,
    ...(isString(v.schwerpunkt) ? { schwerpunkt: v.schwerpunkt } : {}),
    ...(isString(v.regelId) ? { regelId: v.regelId } : {}),
  };
}

function validateSpell(v: unknown): Spell | null {
  if (!isRecord(v)) return null;
  if (!isString(v.name) || !isString(v.school)) return null;
  return {
    name: v.name,
    school: v.school,
    grade: isNumber(v.grade) ? v.grade : 1,
    cost: isNumber(v.cost) ? v.cost : isString(v.cost) ? v.cost : 0,
    castTime: isString(v.castTime) ? v.castTime : undefined,
    range: isString(v.range) ? v.range : undefined,
    duration: isString(v.duration) ? v.duration : undefined,
    target: isString(v.target) ? v.target : undefined,
    description: isString(v.description) ? v.description : undefined,
    page: isNumber(v.page) ? v.page : undefined,
    isFree: typeof v.isFree === 'boolean' ? v.isFree : undefined,
    source: isString(v.source) ? v.source : undefined,
    ...(isNumber(v.xpCost) ? { xpCost: v.xpCost } : {}),
    ...(isString(v.sourceMode) ? { sourceMode: v.sourceMode as Spell['sourceMode'] } : {}),
    ...(isString(v.difficulty) ? { difficulty: v.difficulty } : {}),
    ...(isString(v.difficultyType) && ['fest', 'VTD', 'GW', 'KW'].includes(v.difficultyType) ? { difficultyType: v.difficultyType as Spell['difficultyType'] } : {}),
    ...(isNumber(v.difficultyValue) ? { difficultyValue: v.difficultyValue } : {}),
    ...(isString(v.regelId) ? { regelId: v.regelId } : {}),
  };
}

const VALID_LOG_CATEGORIES: AdvancementLogEntry['category'][] = [
  'xp', 'attr', 'skill', 'mastery', 'spell', 'strength', 'resource', 'language', 'weakness', 'note'
];

function validateAdvancementLogEntry(v: unknown): AdvancementLogEntry | null {
  if (!isRecord(v)) return null;
  if (!isString(v.id) || !isString(v.timestamp) || !isString(v.title)) return null;
  const category = (isString(v.category) && VALID_LOG_CATEGORIES.includes(v.category as AdvancementLogEntry['category']))
    ? (v.category as AdvancementLogEntry['category'])
    : 'note';
  return {
    id: v.id,
    timestamp: v.timestamp,
    category,
    title: v.title,
    detail: isString(v.detail) ? v.detail : undefined,
    xpDelta: isNumber(v.xpDelta) ? v.xpDelta : undefined,
  };
}

/**
 * Übrige Felder des Spielzustands (laufende Proben, Gifte, Krankheiten, Umgebung, Tiergestalt …): nur bekannte Felder mit der
 * erwarteten Grundform werden übernommen, sonst fehlen sie nach dem Import eines Spielstands.
 */
const SPIELFELDER: Partial<Record<keyof PlayState, 'liste' | 'zahlen' | 'objekt' | 'zahl' | 'ja' | 'text' | 'texte'>> = {
  tagesmali: 'liste', vorgemerkteBoni: 'liste', erweiterteProben: 'liste', vergiftungen: 'liste', krankheiten: 'liste', beiseiteWuerfel: 'zahlen', kanalProbe: 'texte',
  umgebung: 'objekt', beritten: 'objekt', heilkunde: 'objekt', widerstandBonus: 'objekt', wundschock: 'objekt', tiergestalt: 'objekt',
  alchemikaSeitRuhe: 'zahl', ruhephasenTag: 'zahl', wundabzugUebernommen: 'zahl', segenRegenerationen: 'zahl',
  wundabzugGetragen: 'ja', reservenGepluendert: 'ja', ueberrascht: 'ja', zauberGesperrtBis: 'text', haltung: 'text', atemGeholt: 'ja',
};
function weitereSpielfelder(v: Record<string, unknown>): Partial<PlayState> {
  const out: Record<string, unknown> = {};
  for (const [feld, form] of Object.entries(SPIELFELDER)) {
    const x = v[feld];
    const passt = form === 'liste' ? isArray(x) && x.every(isRecord) : form === 'zahlen' ? isArray(x) && x.every(isNumber) : form === 'texte' ? isArray(x) && x.every(isString)
      : form === 'objekt' ? isRecord(x) : form === 'zahl' ? isNumber(x) : form === 'ja' ? typeof x === 'boolean' : isString(x);
    if (passt) out[feld] = x;
  }
  // Tiergestalt nur mit Wesen, Zauber und Schaden
  const t = out.tiergestalt as Record<string, unknown> | undefined;
  if (t && !(isString(t.gestalt) && isString(t.zauber) && isRecord(t.zustand))) delete out.tiergestalt;
  return out as Partial<PlayState>;
}

function validatePlayState(v: unknown): PlayState | undefined {
  if (!isRecord(v)) return undefined;
  const focus = isRecord(v.focus)
    ? {
        exhausted: isNumber(v.focus.exhausted) ? v.focus.exhausted : 0,
        channeled: isNumber(v.focus.channeled) ? v.focus.channeled : 0,
        consumed: isNumber(v.focus.consumed) ? v.focus.consumed : 0,
      }
    : { exhausted: 0, channeled: 0, consumed: 0 };

  const healthSlots = isArray(v.healthSlots)
    ? v.healthSlots
        .filter(isRecord)
        .filter((s) => ['empty', 'exhausted', 'consumed', 'channeled'].includes(s.type as string))
        .map((s) => ({ type: s.type as 'empty' | 'exhausted' | 'consumed' | 'channeled' }))
    : [];

  const channeledSpells: ChanneledSpell[] = isArray(v.channeledSpells)
    ? v.channeledSpells
        .filter(isRecord)
        .filter((s) => isString(s.id) && isString(s.name) && isNumber(s.channeledFocus))
        .map((s) => ({
          id: s.id as string,
          name: s.name as string,
          channeledFocus: s.channeledFocus as number,
          ...(isString(s.regelId) ? { regelId: s.regelId } : {}),
          school: isString(s.school) ? s.school : undefined,
          grade: isNumber(s.grade) ? s.grade : undefined,
          castTime: isString(s.castTime) ? s.castTime : undefined,
          duration: isString(s.duration) ? s.duration : undefined,
          range: isString(s.range) ? s.range : undefined,
          target: isString(s.target) ? s.target : undefined,
          enhancements: isArray(s.enhancements) && s.enhancements.every(isString) ? s.enhancements as string[] : undefined,
          // Verstärkung und verzaubertes Ziel: ohne sie rechnet der Zauber nach dem Import falsch
          selectedEnhancementIds: isArray(s.selectedEnhancementIds) && s.selectedEnhancementIds.every(isString) ? s.selectedEnhancementIds as string[] : undefined,
          targetItemId: isString(s.targetItemId) ? s.targetItemId : undefined,
          targetItemName: isString(s.targetItemName) ? s.targetItemName : undefined,
          notes: isString(s.notes) ? s.notes : undefined,
          activeRounds: isNumber(s.activeRounds) ? s.activeRounds : undefined,
          activeTicks: isNumber(s.activeTicks) ? s.activeTicks : undefined,
          startedAt: isString(s.startedAt) ? s.startedAt : undefined,
        }))
    : [];

  const dyingLevel = [0, 2, 3, 4].includes(v.dyingLevel as number) ? (v.dyingLevel as 0 | 2 | 3 | 4) : 0;

  const conditions = isArray(v.conditions)
    ? v.conditions
        .filter(isRecord)
        .filter((c) => isString(c.id) && isString(c.key))
        .map((c) => ({
          id: c.id as string,
          key: c.key as string,
          ...(isString(c.regelId) ? { regelId: c.regelId } : {}),
          level: isNumber(c.level) ? c.level : undefined,
          note: isString(c.note) ? c.note : undefined,
          ...(c.bisRuhephase === true ? { bisRuhephase: true } : {}),
          ...(c.rastTage === true ? { rastTage: true } : {}),
        }))
    : [];

  return {
    ...weitereSpielfelder(v),
    healthSlots,
    focus,
    splitterPoints: isNumber(v.splitterPoints) ? v.splitterPoints : 3,
    channeledSpells,
    dyingLevel,
    conditions,
    tempHP: isNumber(v.tempHP) ? v.tempHP : 0,
    tempHPUsed: isNumber(v.tempHPUsed) ? v.tempHPUsed : 0,
    lpModifier: isNumber(v.lpModifier) ? v.lpModifier : 0,
  };
}

const VALID_ITEM_TYPES: InventoryItem['type'][] = ['weapon', 'armor', 'shield', 'gear', 'alchemika', 'other'];

function validateInventoryItem(v: unknown): InventoryItem | null {
  if (!isRecord(v)) return null;
  const rawName = (isString(v.name) && v.name.trim()) ||
    (isString(v.title) && v.title.trim()) ||
    (isString(v.bezeichnung) && v.bezeichnung.trim()) ||
    (isString(v.label) && v.label.trim());
  if (!rawName) return null;

  // Determine item type, supporting common German synonyms
  let rawType: InventoryItem['type'] = 'gear';
  const typeCandidate = (isString(v.type) ? v.type.toLowerCase().trim() : '') ||
    (isString(v.kategorie) ? v.kategorie.toLowerCase().trim() : '');

  if (VALID_ITEM_TYPES.includes(typeCandidate as InventoryItem['type'])) {
    rawType = typeCandidate as InventoryItem['type'];
  } else if (['waffe', 'nahkampf', 'fernkampf', 'nahkampfwaffe', 'fernkampfwaffe', 'meleeweapon', 'rangedweapon'].includes(typeCandidate)) {
    rawType = 'weapon';
  } else if (['rüstung', 'ruestung', 'panzer', 'bodyarmor'].includes(typeCandidate)) {
    rawType = 'armor';
  } else if (['schild', 'buckler', 'parrierwaffe'].includes(typeCandidate)) {
    rawType = 'shield';
  } else if (['alchemie', 'alchemika', 'trank', 'elixier', 'gift', 'alchemical'].includes(typeCandidate)) {
    rawType = 'alchemika';
  } else if (['ausrüstung', 'ausruestung', 'gegenstand', 'ausruestungsgegenstand', 'gear'].includes(typeCandidate)) {
    rawType = 'gear';
  } else if (typeCandidate === 'other' || typeCandidate === 'sonstiges') {
    rawType = 'other';
  }

  // Quantity
  const rawQty = v.quantity ?? v.anzahl ?? v.count;
  const quantity = isNumber(rawQty)
    ? Math.max(1, Math.round(rawQty))
    : isString(rawQty) && !isNaN(parseInt(rawQty, 10))
      ? Math.max(1, parseInt(rawQty, 10))
      : 1;

  // Weight / Last
  const rawWeight = v.weight ?? v.last ?? v.load ?? v.gewicht;
  const weight = isNumber(rawWeight)
    ? Math.max(0, rawWeight)
    : isString(rawWeight) && !isNaN(parseFloat(rawWeight))
      ? Math.max(0, parseFloat(rawWeight))
      : undefined;

  // Price
  const rawPrice = v.price ?? v.preis ?? v.kosten;
  const price = isString(rawPrice) && rawPrice.trim()
    ? rawPrice.trim()
    : isNumber(rawPrice)
      ? `${rawPrice} L`
      : undefined;

  // Description
  const rawDesc = v.desc ?? v.description ?? v.beschreibung ?? v.text;
  const desc = isString(rawDesc) && rawDesc.trim() ? rawDesc.trim() : undefined;

  // Category
  const rawCat = v.category ?? v.kategorie ?? v.unterkategorie;
  const category = isString(rawCat) && rawCat.trim() ? rawCat.trim() : undefined;

  // Equipped
  const rawEquipped = v.equipped ?? v.ausgerüstet ?? v.ausgeruestet ?? v.angelegt ?? v.isEquipped;
  const equipped = typeof rawEquipped === 'boolean'
    ? rawEquipped
    : rawEquipped === 'true' || rawEquipped === 1 || rawEquipped === '1';

  // Source & Page
  const rawSource = v.source ?? v.quelle ?? v.sourceRef;
  const source = isString(rawSource) && rawSource.trim() ? rawSource.trim() : undefined;

  const rawPage = v.page ?? v.seite;
  const page = isNumber(rawPage)
    ? Math.max(1, Math.round(rawPage))
    : isString(rawPage) && !isNaN(parseInt(rawPage.replace(/\D/g, ''), 10))
      ? parseInt(rawPage.replace(/\D/g, ''), 10)
      : undefined;

  // Weapon specifics
  const rawSkill = v.weaponSkill ?? v.fertigkeit ?? v.skill;
  const weaponSkill = isString(rawSkill) && rawSkill.trim() ? rawSkill.trim() : undefined;

  const rawDmg = v.damage ?? v.schaden;
  const damage = isString(rawDmg) && rawDmg.trim() ? rawDmg.trim() : undefined;

  const rawWgs = v.wgs ?? v.geschwindigkeit;
  const wgs = isNumber(rawWgs) ? rawWgs : isString(rawWgs) && rawWgs.trim() ? rawWgs.trim() : undefined;

  const rawRange = v.range ?? v.reichweite;
  const range = isString(rawRange) && rawRange.trim() ? rawRange.trim() : undefined;

  const rawAttr = v.attributes ?? v.merkmale ?? v.eigenschaften;
  const attributes = isString(rawAttr) && rawAttr.trim() ? rawAttr.trim() : undefined;

  // Armor & Shield specifics
  const parseNumField = (val: unknown): number | undefined => {
    if (isNumber(val)) return val;
    if (isString(val) && !isNaN(parseInt(val, 10))) return parseInt(val, 10);
    return undefined;
  };

  const vtdBonus = parseNumField(v.vtdBonus ?? v.vtd ?? v.verteidigung);
  const sr = parseNumField(v.sr ?? v.rs ?? v.schadensreduktion);
  const handicap = parseNumField(v.handicap ?? v.behinderung ?? v.be);
  const tickModifier = parseNumField(v.tickModifier ?? v.tickMalus ?? v.tick);
  const minStrength = parseNumField(v.minStrength ?? v.mindeststaerke ?? v.minSTA);
  const hardness = parseNumField(v.hardness ?? v.haerte);

  return {
    id: isString(v.id) && v.id.trim() ? v.id : generateId(),
    name: rawName,
    type: rawType,
    category,
    quantity,
    weight,
    price,
    desc,
    equipped,
    source,
    page,
    weaponSkill,
    damage,
    wgs,
    range,
    attributes,
    vtdBonus,
    sr,
    handicap,
    tickModifier,
    minStrength,
    hardness,
    ...(v.beschaedigung === 'angeschlagen' || v.beschaedigung === 'demoliert' ? { beschaedigung: v.beschaedigung } : {}),
    ...(v.irreparabel === true ? { irreparabel: true } : {}),
    ...(v.falscheHand === true ? { falscheHand: true } : {}),
    ...(isNumber(v.qualitaet) ? { qualitaet: v.qualitaet } : {}),
    ...(isArray(v.verbesserungen) && v.verbesserungen.every(isString) ? { verbesserungen: v.verbesserungen as string[] } : {}),
    ...(isNumber(v.heilungLp) ? { heilungLp: v.heilungLp } : {}),
    ...(isRecord(v.trankWirkung) ? { trankWirkung: {
      ...(isNumber(v.trankWirkung.gegengift) ? { gegengift: v.trankWirkung.gegengift } : {}),
      ...(isArray(v.trankWirkung.zustaende) ? { zustaende: v.trankWirkung.zustaende.filter(isRecord).filter((z) => isString(z.name)).map((z) => ({ name: z.name as string, ...(isNumber(z.stufen) ? { stufen: z.stufen } : {}), ...(isNumber(z.bisStufe) ? { bisStufe: z.bisStufe } : {}) })) } : {}),
      ...(isArray(v.trankWirkung.sonst) ? { sonst: v.trankWirkung.sonst.filter(isString) } : {}),
    } } : {}),
    ...(isNumber(v.zutatenQualitaet) ? { zutatenQualitaet: v.zutatenQualitaet } : {}),
    ...(isString(v.basisId) ? { basisId: v.basisId } : {}),
    ...(isString(v.regelId) ? { regelId: v.regelId } : {}),
    ...(isRecord(v.artefakt) && (v.artefakt.art === 'strukturgeber' || v.artefakt.art === 'einmalig') && isNumber(v.artefakt.qualitaet)
      ? { artefakt: { art: v.artefakt.art, qualitaet: v.artefakt.qualitaet, ...(isNumber(v.artefakt.gw) ? { gw: v.artefakt.gw } : {}), ...(isNumber(v.artefakt.kw) ? { kw: v.artefakt.kw } : {}),
        ...(isArray(v.artefakt.zauber) ? { zauber: v.artefakt.zauber.filter(isRecord).filter((z) => isString(z.id) && isNumber(z.grad)).map((z) => ({ id: z.id as string, grad: z.grad as number })) } : {}) } } : {}),
    ...(isString(v.startausruestung) && ['grund', 'handwerkszeug', 'waffe'].includes(v.startausruestung) ? { startausruestung: v.startausruestung as InventoryItem['startausruestung'] } : {}),
  };
}

function validateMoney(v: unknown): Money | undefined {
  if (!isRecord(v)) return undefined;
  const parseCoin = (val: unknown): number => {
    if (isNumber(val)) return Math.max(0, Math.round(val));
    if (isString(val) && !isNaN(parseInt(val, 10))) return Math.max(0, parseInt(val, 10));
    return 0;
  };
  const solare = parseCoin(v.solare ?? v.gold ?? v.S ?? v.Solare);
  const lunare = parseCoin(v.lunare ?? v.silber ?? v.L ?? v.Lunare);
  const telare = parseCoin(v.telare ?? v.kupfer ?? v.T ?? v.Telare);
  return { solare, lunare, telare };
}

/** Wachsen eines Relikts (Anlass, Punkte, Beschreibung) */
function reliktChronik(v: unknown[]): ReliktChronikEintrag[] {
  return v.filter(isRecord).filter((c) => isString(c.id) && isString(c.art)).map((c) => ({
    id: c.id as string, art: c.art as string, punkte: isNumber(c.punkte) ? c.punkte : 0, text: isString(c.text) ? c.text : '',
    ...(isNumber(c.heldengrad) ? { heldengrad: c.heldengrad } : {}), ...(isString(c.datum) ? { datum: c.datum } : {}),
  }));
}

/** Beseelter Gegenstand: Domäne, Kräfte mit Questen, ruhende Kräfte */
function reliktBeseelung(v: Record<string, unknown>): ReliktBeseelung {
  return {
    domaene: v.domaene as string,
    ...(isString(v.heiliger) ? { heiliger: v.heiliger } : {}), ...(isString(v.gebote) ? { gebote: v.gebote } : {}),
    kraefte: (isArray(v.kraefte) ? v.kraefte : []).filter(isRecord).filter((k) => isString(k.id)).map((k) => ({
      id: k.id as string, ...(isString(k.queste) ? { queste: k.queste } : {}), ...(typeof k.erfuellt === 'boolean' ? { erfuellt: k.erfuellt } : {}),
    })),
    ...(isNumber(v.ruht) ? { ruht: v.ruht } : {}),
  };
}

/**
 * Validates an unknown JSON import and returns a Partial<CharacterState>.
 * Invalid fields are filtered out rather than blindly accepted.
 * `uebersprungen` nennt danach, was nicht übernommen werden konnte (für die Meldung an den Nutzer).
 * Throws if the data is completely invalid (missing all identifying fields).
 */
export function validateCharacterImport(data: unknown, uebersprungen: string[] = []): Partial<CharacterState> {
  if (!isRecord(data)) {
    throw new Error('Importdaten sind kein gültiges Objekt.');
  }

  const hasIdentifier = isString(data.name) || isString(data.race) || isRecord(data.attrBase);
  if (!hasIdentifier) {
    throw new Error('Ungültiges Dateiformat: Kein Name, Rasse oder Attribute gefunden.');
  }

  const result: Partial<CharacterState> = {};

  if (isString(data.mode) && VALID_MODES.includes(data.mode as AppMode)) {
    result.mode = data.mode as AppMode;
  }
  if (isNumber(data.xpTotal) && data.xpTotal >= 0) {
    result.xpTotal = Math.round(data.xpTotal);
  }
  if (isString(data.name)) result.name = data.name;
  if (isString(data.race)) result.race = data.race;
  if (isString(data.moonSign)) result.moonSign = data.moonSign;
  if (isString(data.homeRegion)) result.homeRegion = data.homeRegion;

  const attrBase = validateAttrMap(data.attrBase, 1);
  if (attrBase) result.attrBase = attrBase;

  if (isArray(data.raceBonusAttrs) && data.raceBonusAttrs.every(isString)) {
    result.raceBonusAttrs = data.raceBonusAttrs as string[];
  }

  const attrIncrements = validateAttrMap(data.attrIncrements, 0);
  if (attrIncrements) result.attrIncrements = attrIncrements;

  const skillsBase = validateNumberRecord(data.skillsBase);
  if (skillsBase) result.skillsBase = skillsBase;

  const skillsXp = validateNumberRecord(data.skillsXp);
  if (skillsXp) result.skillsXp = skillsXp;

  if (data.masteries !== undefined) {
    if (isRecord(data.masteries)) {
      result.masteries = Object.fromEntries(Object.entries(data.masteries)
        .map(([skill, arr]) => [skill, gueltigeEintraege(arr, validateMastery, `Meisterschaften (${skill})`, uebersprungen) ?? []]));
    } else uebersprungen.push('Meisterschaften: ganze Liste unlesbar');
  }
  for (const [feld, bereich] of [['strengthsList', 'Stärken'], ['resourcesList', 'Ressourcen'], ['weaknessesList', 'Schwächen'], ['languagesList', 'Sprachen']] as const) {
    if (data[feld] === undefined) continue;
    const liste = gueltigeEintraege(data[feld], validateItemEntry, bereich, uebersprungen);
    if (liste) result[feld] = liste;
  }
  if (data.spellsList !== undefined) {
    const spellsList = gueltigeEintraege(data.spellsList, validateSpell, 'Zauber', uebersprungen);
    if (spellsList) result.spellsList = spellsList;
  }
  if (data.advancementLog !== undefined) {
    const advancementLog = gueltigeEintraege(data.advancementLog, validateAdvancementLogEntry, 'Steigerungsprotokoll', uebersprungen);
    if (advancementLog) result.advancementLog = advancementLog;
  }

  const playState = validatePlayState(data.playState);
  if (playState) result.playState = playState;

  // Support inventory and common German / English aliases
  const rawInventory = data.inventory ?? data.inventar ?? data.items ?? data.equipment ?? data.ausruestung;
  if (rawInventory !== undefined) {
    const inventory = gueltigeEintraege(rawInventory, validateInventoryItem, 'Inventar', uebersprungen);
    if (inventory !== undefined) result.inventory = inventory;
  }

  // Support money and common German / English aliases
  const rawMoney = data.money ?? data.geld ?? data.currency;
  if (rawMoney !== undefined) {
    const money = validateMoney(rawMoney);
    if (money !== undefined) result.money = money;
  }

  if (typeof data.ignoreEncumbrance === 'boolean') {
    result.ignoreEncumbrance = data.ignoreEncumbrance;
  }

  // Erschaffung nach Regelwerk (Claude-Edition): gewählte Module mit Katalog-IDs
  if (data.erschaffung && typeof data.erschaffung === 'object' && !Array.isArray(data.erschaffung)) {
    const e: Record<string, unknown> = {};
    for (const art of ['kultur', 'abstammung'] as const) {
      const m = (data.erschaffung as Record<string, unknown>)[art] as Record<string, unknown> | null | undefined;
      if (m && typeof m === 'object' && typeof m.modul === 'string') e[art] = m;
    }
    if (Object.keys(e).length) result.erschaffung = e as CharacterState['erschaffung'];
  }
  const texte = (l: unknown) => (l as unknown[]).filter((a): a is string => typeof a === 'string');
  const kulturWahl = (w: Record<string, unknown>): NonNullable<Begleiter['kulturWahl']> => ({
    ...(w.fertigkeiten && typeof w.fertigkeiten === 'object' && !Array.isArray(w.fertigkeiten)
      ? { fertigkeiten: Object.fromEntries(Object.entries(w.fertigkeiten as Record<string, unknown>).filter(([, v]) => typeof v === 'string')) as Record<string, string> } : {}),
    ...(typeof w.staerke === 'string' ? { staerke: w.staerke } : {}),
    ...(typeof w.meisterschaft === 'number' ? { meisterschaft: w.meisterschaft } : {}),
  });
  const zahlen = (o: unknown) => (o && typeof o === 'object' && !Array.isArray(o)
    ? Object.fromEntries(Object.entries(o as Record<string, unknown>).filter(([, v]) => typeof v === 'number' && v > 0)) as Record<string, number> : undefined);
  const steigerung = (w: Record<string, unknown>): NonNullable<Begleiter['steigerung']> => ({
    ...(zahlen(w.attribute) ? { attribute: zahlen(w.attribute) } : {}),
    ...(zahlen(w.fertigkeiten) ? { fertigkeiten: zahlen(w.fertigkeiten) } : {}),
  });
  const zustand = (z: Record<string, unknown>): NonNullable<Begleiter['zustand']> => ({
    ...(zahlen({ schaden: z.schaden, betaeubung: z.betaeubung, kanalisiert: z.kanalisiert }) ?? {}),
    ...(zahlen(z.fokus) && Object.keys(zahlen(z.fokus)!).length ? { fokus: zahlen(z.fokus) } : {}),
    ...(isRecord(z.heilkunde) ? { heilkunde: {
      ...(z.heilkunde.schaden === true ? { schaden: true } : {}), ...(z.heilkunde.gefoerdert === true ? { gefoerdert: true } : {}),
      ...(isArray(z.heilkunde.zustaende) ? { zustaende: z.heilkunde.zustaende.filter(isString) } : {}),
      ...(isNumber(z.heilkunde.ruhephaseBonus) ? { ruhephaseBonus: Math.max(0, z.heilkunde.ruhephaseBonus) } : {}),
    } } : {}),
    ...(Array.isArray(z.zustaende) ? { zustaende: (z.zustaende as Record<string, unknown>[]).filter(c => c && typeof c.key === 'string')
      .map(c => ({ id: typeof c.id === 'string' ? c.id : String(c.key), key: String(c.key), ...(typeof c.level === 'number' ? { level: c.level } : {}), ...(typeof c.note === 'string' ? { note: c.note } : {}) })) } : {}),
  });
  if (Array.isArray(data.begleiter)) {
    const b = (data.begleiter as unknown[]).filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && typeof (x as Record<string, unknown>).id === 'string'
      && ['tier', 'wesen', 'gefolge', 'golem', 'untoter'].includes(String((x as Record<string, unknown>).art)))
      .map((x) => ({
        id: String(x.id), art: x.art as Begleiter['art'], name: String(x.name ?? x.id),
        ...(typeof x.notiz === 'string' ? { notiz: x.notiz } : {}),
        ...(typeof x.rufname === 'string' ? { rufname: x.rufname } : {}),
        ...(typeof x.kreatur === 'number' && x.kreatur >= 0 ? { kreatur: x.kreatur } : {}),
        ...(typeof x.qualitaet === 'number' && x.qualitaet >= 1 ? { qualitaet: x.qualitaet } : {}),
        ...(x.vertrauter === true ? { vertrauter: true } : {}),
        ...(Array.isArray(x.abrichtungen) ? { abrichtungen: texte(x.abrichtungen) } : {}),
        ...(x.abrichtungWahlen && typeof x.abrichtungWahlen === 'object' && !Array.isArray(x.abrichtungWahlen) ? { abrichtungWahlen: Object.fromEntries(Object.entries(x.abrichtungWahlen as Record<string, unknown>)
          .flatMap(([kk, v]): [string, string | string[]][] => typeof v === 'string' ? [[kk, v]] : Array.isArray(v) ? [[kk, texte(v)]] : [])) } : {}),
        ...(Array.isArray(x.verbesserteAngriffe) ? { verbesserteAngriffe: texte(x.verbesserteAngriffe) } : {}),
        ...(typeof x.aufgabe === 'string' ? { aufgabe: x.aufgabe } : {}),
        ...(typeof x.rasse === 'string' ? { rasse: x.rasse } : {}),
        ...(Array.isArray(x.attributFrei) ? { attributFrei: texte(x.attributFrei) } : {}),
        ...(Array.isArray(x.schwellen) ? { schwellen: texte(x.schwellen) } : {}),
        ...(Array.isArray(x.meisterschaften) ? { meisterschaften: texte(x.meisterschaften) } : {}),
        ...(Array.isArray(x.zauber) ? { zauber: texte(x.zauber) } : {}),
        ...(Array.isArray(x.waffen) ? { waffen: texte(x.waffen) } : {}),
        ...(Array.isArray(x.dienste) ? { dienste: texte(x.dienste) } : {}),
        ...(typeof x.basisdienst === 'string' ? { basisdienst: x.basisdienst } : {}),
        ...(typeof x.material === 'string' ? { material: x.material } : {}),
        ...(Array.isArray(x.bausteine) ? { bausteine: texte(x.bausteine) } : {}),
        ...(Array.isArray(x.sonderausstattung) ? { sonderausstattung: texte(x.sonderausstattung) } : {}),
        ...(x.golemRessource === true ? { golemRessource: true } : {}),
        ...(x.feinschliff && typeof x.feinschliff === 'object' && !Array.isArray(x.feinschliff) ? { feinschliff: Object.fromEntries(Object.entries(x.feinschliff as Record<string, unknown>)
          .flatMap(([kk, v]): [string, string | Record<string, number>][] => typeof v === 'string' ? [[kk, v]] : zahlen(v) ? [[kk, zahlen(v)!]] : [])) } : {}),
        ...(typeof x.erhebung === 'string' ? { erhebung: x.erhebung } : {}),
        ...(typeof x.verstaerkungen === 'number' && x.verstaerkungen >= 0 ? { verstaerkungen: Math.floor(x.verstaerkungen) } : {}),
        ...(typeof x.abnormitaet === 'string' ? { abnormitaet: x.abnormitaet } : {}),
        ...(x.steigerung && typeof x.steigerung === 'object' && !Array.isArray(x.steigerung) ? { steigerung: steigerung(x.steigerung as Record<string, unknown>) } : {}),
        ...(x.zustand && typeof x.zustand === 'object' && !Array.isArray(x.zustand) ? { zustand: zustand(x.zustand as Record<string, unknown>) } : {}),
        ...(x.kulturWahl && typeof x.kulturWahl === 'object' && !Array.isArray(x.kulturWahl) ? { kulturWahl: kulturWahl(x.kulturWahl as Record<string, unknown>) } : {}),
      }));
    if (b.length) result.begleiter = b;
    if (b.length < data.begleiter.length) uebersprungen.push(`Begleiter: ${data.begleiter.length - b.length}`);
  }
  if (Array.isArray(data.relikte)) {
    const r = (data.relikte as unknown[]).filter((x): x is Record<string, unknown> => !!x && typeof x === 'object'
      && typeof (x as Record<string, unknown>).id === 'string' && typeof (x as Record<string, unknown>).inventarId === 'string'
      && Array.isArray((x as Record<string, unknown>).bausteine))
      .map((x) => ({
        id: String(x.id), name: String(x.name ?? 'Relikt'), punkte: Number(x.punkte) || 0, art: String(x.art ?? 'gegenstand'),
        ...(typeof x.basisId === 'string' ? { basisId: x.basisId } : {}), ...(typeof x.basisName === 'string' ? { basisName: x.basisName } : {}),
        ...(typeof x.notiz === 'string' ? { notiz: x.notiz } : {}), inventarId: String(x.inventarId),
        bausteine: (x.bausteine as unknown[]).filter((b): b is Record<string, unknown> => !!b && typeof b === 'object' && typeof (b as Record<string, unknown>).id === 'string')
          .map(b => ({ id: String(b.id), anzahl: Number(b.anzahl) || 1,
            ...(typeof b.name === 'string' ? { name: b.name } : {}), ...(typeof b.grad === 'number' ? { grad: b.grad } : {}),
            ...(typeof b.stufe === 'number' ? { stufe: b.stufe } : {}), ...(typeof b.auswahl === 'string' ? { auswahl: b.auswahl } : {}) })),
        ...(Array.isArray(x.chronik) ? { chronik: reliktChronik(x.chronik) } : {}),
        ...(isRecord(x.beseelung) && isString(x.beseelung.domaene) ? { beseelung: reliktBeseelung(x.beseelung) } : {}),
      }));
    if (r.length) result.relikte = r;
    if (r.length < data.relikte.length) uebersprungen.push(`Relikte: ${data.relikte.length - r.length}`);
  }

  // Regel-IDs (Claude-Edition): nur Zuordnungen Text → Text übernehmen
  if (data.regelIds && typeof data.regelIds === 'object' && !Array.isArray(data.regelIds)) {
    const r = data.regelIds as Record<string, unknown>;
    const map = (x: unknown) => Object.fromEntries(Object.entries((x && typeof x === 'object' && !Array.isArray(x)) ? x as Record<string, unknown> : {})
      .filter(([, v]) => typeof v === 'string')) as Record<string, string>;
    result.regelIds = { version: 1, pakete: map(r.pakete), ...(typeof r.rasse === 'string' ? { rasse: r.rasse } : {}),
      staerken: map(r.staerken), schwaechen: map(r.schwaechen), ressourcen: map(r.ressourcen), meisterschaften: map(r.meisterschaften), zauber: map(r.zauber) };
  }

  if (typeof data.schwaechenHg === 'number' && Number.isFinite(data.schwaechenHg)) result.schwaechenHg = data.schwaechenHg;
  if (Array.isArray(data.systemanpassungen)) result.systemanpassungen = data.systemanpassungen.filter((x: unknown): x is string => typeof x === 'string');

  if (typeof data.creationFinalized === 'boolean') {
    result.creationFinalized = data.creationFinalized;
  } else if (
    (result.inventory && result.inventory.length > 0) ||
    result.mode === 'play' ||
    result.mode === 'combat' ||
    result.mode === 'inventory' ||
    result.mode === 'begleiter' ||
    (typeof data.xpTotal === 'number' && data.xpTotal > 15)
  ) {
    // If the imported character has items, play mode, or spent XP, ensure creation is finalized
    // so they aren't forced back to creation mode locking their inventory
    result.creationFinalized = true;
  }

  return result;
}
