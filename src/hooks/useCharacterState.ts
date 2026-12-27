import { sattelprobe } from '../regelwerk/beritten';
import { anteilig, tiergestaltLage } from '../regelwerk/tiergestalt';
import { lpKaestchen, standardGesundheitsstufen, sterbestand, sterberegeln } from '../regelwerk/schadenUndHeilung';
import { istZustand, zustandHatStufe, nachPause, ohneNatuerlicheHeilung, KAMPFPOSITION_LIEGEND } from '../regelwerk/zustaende';
import { useReducer, useEffect } from 'react';
import type {
  CharacterState,
  CharacterAction,
  AppMode,
  AttrMap,
  ItemEntry,
  Mastery,
  Spell,
  HealthSlot,
  PlayState,
  StatusCondition,
  AdvancementLogEntry,
} from '../types';

import { mitRegelIds } from '../regelwerk/bruecke';
import { toast } from 'react-hot-toast';
import { saveToLocalStorage, loadFromLocalStorage, speicherSchluessel, istUnlesbar, setActiveProfileId } from './useLocalStorage';
import { generateId } from '../utils/id';
import { calculateCharacter } from '../utils/characterCalculations';
import { getSkillXpCost, getAttrXpCost, calculateItemCost } from '../utils/costCalculations';
import { getResolvedResources, referenceCharacterResources } from '../utils/gameResourceManager';
import { aktiverKatalog } from '../regelwerk/bruecke';
import { spielwerteDesZaubers } from '../regelwerk/zauberwerte';
import { gratisStaerkeDerKultur, grwStaerken } from '../regelwerk/grwListen';
import { heilkundeNeuerTag } from '../regelwerk/heilkunde';

function createLogEntry(
  category: AdvancementLogEntry['category'],
  title: string,
  detail?: string,
  xpDelta?: number,
): AdvancementLogEntry {
  return {
    id: generateId(),
    timestamp: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    category,
    title,
    detail,
    xpDelta,
  };
}

// ---------------------------------------------------------------
// Default state
// ---------------------------------------------------------------

const DEFAULT_ATTR_MAP: AttrMap = {
  AUS: 1, BEW: 1, INT: 1, KON: 1, MYS: 1, STA: 1, VER: 1, WIL: 1,
};

const DEFAULT_INCREMENT_MAP: AttrMap = {
  AUS: 0, BEW: 0, INT: 0, KON: 0, MYS: 0, STA: 0, VER: 0, WIL: 0,
};

const DEFAULT_PLAY_STATE: PlayState = {
  healthSlots: [],
  focus: { exhausted: 0, channeled: 0, consumed: 0 },
  splitterPoints: 3, // placeholder; overwritten by PLAY_RESET which uses actual calculated value
  channeledSpells: [],
  dyingLevel: 0,
  conditions: [],
  tempHP: 0,
  tempHPUsed: 0,
  lpModifier: 0,
};

export const DEFAULT_STATE: CharacterState = {
  mode: 'creation',
  xpTotal: 15,
  name: 'Neuer Held',
  race: 'Mensch',
  moonSign: '',
  homeRegion: '',
  attrBase: { ...DEFAULT_ATTR_MAP },
  raceBonusAttrs: [],
  attrIncrements: { ...DEFAULT_INCREMENT_MAP },
  skillsBase: {},
  skillsXp: {},
  masteries: {},
  strengthsList: [],
  resourcesList: [],
  weaknessesList: [],
  languagesList: [],
  spellsList: [],
  playState: { ...DEFAULT_PLAY_STATE },
  inventory: [],
  money: { solare: 0, lunare: 5, telare: 0 },
  advancementLog: [],
  creationFinalized: false,
  // Traglast ist eine Optionalregel (GRW S. 181): neue Helden beginnen ohne sie, gespeicherte behalten ihre Einstellung
  ignoreEncumbrance: true,
};

// ---------------------------------------------------------------
// Health slot helpers
// ---------------------------------------------------------------

/**
 * Sortiert HealthSlots nach Splittermond-Regelwerk:
 * Schwerster Schaden vorne (links), leichtester hinten (rechts).
 * consumed (■) → exhausted (✕) → channeled (/) → empty
 */
function normalizeHealthSlots(slots: HealthSlot[]): HealthSlot[] {
  const consumed  = slots.filter((s) => s.type === 'consumed');
  const exhausted = slots.filter((s) => s.type === 'exhausted');
  const channeled = slots.filter((s) => s.type === 'channeled');
  const empty     = slots.filter((s) => s.type === 'empty');
  return [...consumed, ...exhausted, ...channeled, ...empty];
}

// ---------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------

const ADVANCEMENT_ACTION_TYPES = new Set([
  'SET_XP_TOTAL',
  'ADD_XP_WITH_NOTE',
  'EDIT_XP_TOTAL_WITH_NOTE',
  'ADD_ADVANCEMENT_LOG',
  'REMOVE_ADVANCEMENT_LOG_ENTRY',
  'CLEAR_ADVANCEMENT_LOG',
  'MOD_ATTR_XP',
  'MOD_SKILL',
  'SET_SKILLS_XP',
  'ADD_MASTERY',
  'REMOVE_MASTERY_BY_ID',
  'REMOVE_MASTERY_BY_IDX',
  'ADD_SPELL',
  'REMOVE_SPELL_BY_IDX',
  'ADD_STRENGTH',
  'REMOVE_STRENGTH',
  'ADD_RESOURCE',
  'RESOURCE_STEIGERN',
  'SCHWAECHEN_HG',
  'REMOVE_RESOURCE',
  'ADD_WEAKNESS',
  'REMOVE_WEAKNESS',
  'ADD_LANGUAGE',
  'REMOVE_LANGUAGE',
]);

/** Aktionen, die Lebenspunkte ändern: in Tiergestalt treffen sie das Tier (GRW S. 218) */
const LP_AKTIONEN = new Set<string>(['PLAY_TAKE_DAMAGE', 'PLAY_UNDO_DAMAGE', 'PLAY_KANALISIERT_FREIGEBEN', 'PLAY_HEAL_EXHAUSTED', 'PLAY_ATEMHOLEN', 'PLAY_REST_HEAL']);

/**
 * Schaden und Heilung in Tiergestalt: dieselben Regeln (Betäubung, Sterben, Pausen) auf der Leiste des Tieres. Hat das Tier weniger
 * Gesundheitsstufen (Schwächlich, Zerbrechlich), sind die fehlenden Stufen vorn als verloren gerechnet, damit die letzte Stufe die letzte bleibt.
 */
function lpInTiergestalt(state: CharacterState, action: CharacterAction): CharacterState | null {
  const t = state.playState?.tiergestalt;
  const l = tiergestaltLage(t);
  if (!t || !l || l.lp <= 0) return null;
  const fehlend = Math.max(0, standardGesundheitsstufen().length - l.stufen.length) * l.lp;
  const n = Math.max(lpKaestchen(l.lp), fehlend + l.gesamt);
  const { schaden = 0, betaeubung = 0, kanalisiert = 0 } = t.zustand;
  const slots: HealthSlot[] = Array.from({ length: n }, (_, i) => ({
    type: (i < fehlend + schaden ? 'consumed' : i < fehlend + schaden + betaeubung ? 'exhausted' : i < fehlend + schaden + betaeubung + kanalisiert ? 'channeled' : 'empty') as HealthSlot['type'],
  }));
  const p = (action as { payload?: Record<string, unknown> }).payload;
  const a = p && typeof p === 'object' && 'maxLP' in p && p.maxLP !== undefined ? { ...action, payload: { ...p, maxLP: l.lp } } as CharacterAction : action;
  const neu = baseCharacterReducer({ ...state, playState: { ...state.playState, tiergestalt: undefined, healthSlots: slots } }, a);
  const zaehl = (typ: string) => neu.playState.healthSlots.filter((x) => x.type === typ).length;
  return { ...neu, playState: { ...neu.playState, healthSlots: state.playState.healthSlots,
    tiergestalt: { ...t, zustand: { schaden: Math.max(0, zaehl('consumed') - fehlend), betaeubung: zaehl('exhausted'), kanalisiert: zaehl('channeled') } } } };
}

/** Heimatregion setzen: die kostenlose Kulturkunde der Kultur zieht mit (GRW S. 23), ohne Region fällt sie weg */
function mitHeimatregion(staerken: ItemEntry[], region: string): Pick<CharacterState, 'homeRegion' | 'strengthsList'> {
  const gratis = gratisStaerkeDerKultur();
  const name = region && gratis ? `${gratis} (${region})` : '';
  const ohneAlte = gratis ? staerken.filter((s) => !s.name.startsWith(gratis) || s.name === name || s.source !== 'creation' || !s.isFree) : staerken;
  if (!name || ohneAlte.some((s) => s.name === name)) return { homeRegion: region, strengthsList: ohneAlte };
  const daten = grwStaerken().find((sd) => sd.name === gratis);
  return { homeRegion: region, strengthsList: [...ohneAlte, { name, level: 1, isFree: true, isRacial: false, source: 'creation', desc: daten?.desc ?? 'Heimatregion', pointCost: 0, sourceRef: 'GRW', page: daten?.page }] };
}

export function baseCharacterReducer(
  state: CharacterState,
  action: CharacterAction,
): CharacterState {
  const inTiergestalt = LP_AKTIONEN.has(action.type) ? lpInTiergestalt(state, action) : null;
  if (inTiergestalt) return inTiergestalt;
  switch (action.type) {
    case 'LOAD_STATE': {
      const KNOWN_KEYS: (keyof CharacterState)[] = [
        'mode', 'xpTotal', 'name', 'race', 'moonSign', 'homeRegion',
        'attrBase', 'raceBonusAttrs', 'attrIncrements',
        'skillsBase', 'skillsXp', 'masteries',
        'strengthsList', 'resourcesList', 'weaknessesList', 'languagesList',
        'spellsList', 'playState', 'inventory', 'money', 'advancementLog', 'creationFinalized',
        'ignoreEncumbrance', 'erschaffung', 'begleiter', 'relikte', 'regelIds', 'schwaechenHg', 'systemanpassungen',
      ];
      const safePayload: Partial<CharacterState> = {};
      for (const key of KNOWN_KEYS) {
        if (key in action.payload && action.payload[key] !== undefined) {
          (safePayload as Record<string, unknown>)[key] = action.payload[key];
        }
      }
      // Guarantee inventory and money are explicitly preserved
      if ('inventory' in action.payload) {
        safePayload.inventory = action.payload.inventory ?? [];
      }
      if ('money' in action.payload) {
        safePayload.money = action.payload.money ?? { solare: 0, lunare: 5, telare: 0 };
      }
      // Ein geladener Charakter ersetzt den bisherigen vollständig: fehlende Felder (Kultur-/Abstammungswahl,
      // Begleiter, Relikte, Regel-IDs) kommen aus dem Grundzustand, nicht vom vorher geöffneten Charakter.
      const basis: CharacterState = { ...DEFAULT_STATE, erschaffung: undefined, begleiter: undefined, relikte: undefined, regelIds: undefined } as CharacterState;
      const referenced = referenceCharacterResources({ ...basis, ...safePayload });
      return {
        ...basis,
        ...referenced,
        inventory: safePayload.inventory ?? referenced.inventory ?? [],
        money: safePayload.money ?? referenced.money ?? { solare: 0, lunare: 5, telare: 0 },
      };
    }

    case 'SET_MODE':
      return { ...state, mode: action.payload };

    case 'SET_CREATION_FINALIZED':
      return { ...state, creationFinalized: action.payload };

    case 'SET_XP_TOTAL': {
      const delta = action.payload - state.xpTotal;
      let newLog = state.advancementLog ?? [];
      if (state.mode === 'xp' && delta !== 0) {
        const entry = createLogEntry(
          'xp',
          delta > 0 ? `+${delta} Gesamt-EP angepasst` : `${delta} Gesamt-EP angepasst`,
          `Gesamt-EP von ${state.xpTotal} auf ${action.payload} EP geändert`,
          delta,
        );
        newLog = [entry, ...newLog];
      }
      return { ...state, xpTotal: action.payload, advancementLog: newLog };
    }

    case 'ADD_XP_WITH_NOTE': {
      const { amount, note } = action.payload;
      const newTotal = state.xpTotal + amount;
      const entry = createLogEntry(
        'xp',
        `+${amount} EP erhalten`,
        note ? `${note} · Gesamt: ${newTotal} EP` : `Gesamt: ${newTotal} EP`,
        amount,
      );
      return {
        ...state,
        xpTotal: newTotal,
        advancementLog: [entry, ...(state.advancementLog ?? [])],
      };
    }

    case 'EDIT_XP_TOTAL_WITH_NOTE': {
      const { newTotal, note } = action.payload;
      const safeNewTotal = Math.max(0, newTotal);
      const delta = safeNewTotal - state.xpTotal;
      let newLog = state.advancementLog ?? [];
      if (delta !== 0 || note?.trim()) {
        const deltaFormatted = delta > 0 ? `+${delta}` : `${delta}`;
        const title = delta !== 0
          ? `Gesamt-EP korrigiert (${deltaFormatted} EP)`
          : 'Gesamt-EP Notiz';
        const detailParts: string[] = [];
        if (note?.trim()) {
          detailParts.push(note.trim());
        }
        detailParts.push(`Gesamt: ${state.xpTotal} → ${safeNewTotal} EP`);
        const entry = createLogEntry(
          'xp',
          title,
          detailParts.join(' · '),
          delta,
        );
        newLog = [entry, ...newLog];
      }
      return {
        ...state,
        xpTotal: safeNewTotal,
        advancementLog: newLog,
      };
    }

    case 'ADD_ADVANCEMENT_LOG':
      return {
        ...state,
        advancementLog: [action.payload, ...(state.advancementLog ?? [])],
      };

    case 'REMOVE_ADVANCEMENT_LOG_ENTRY':
      return {
        ...state,
        advancementLog: (state.advancementLog ?? []).filter((e) => e.id !== action.payload),
      };

    case 'CLEAR_ADVANCEMENT_LOG':
      return {
        ...state,
        advancementLog: [],
      };

    case 'SET_NAME':
      return { ...state, name: action.payload };

    case 'SET_RACE':
      return {
        ...state,
        race: action.payload.race,
        raceBonusAttrs: [],
        strengthsList: [
          ...action.payload.racialStrengths,
          ...action.payload.keptStrengths,
        ],
      };

    case 'PLAY_WUNDSCHOCK': {
      // Probe gegen Wundschock erledigt; misslungen: bewusstlos (GRW S. 172–173)
      const conds = state.playState.conditions ?? [];
      const bewusstlos = action.payload?.misslungen && !conds.some((c) => c.key === 'Bewusstlos');
      return { ...state, playState: { ...state.playState, wundschock: undefined,
        ...(bewusstlos ? { conditions: [...conds, { id: generateId(), key: 'Bewusstlos' }] } : {}) } };
    }
    case 'PLAY_KANAL_PROBE':
      return { ...state, playState: { ...state.playState, kanalProbe: action.payload?.length ? action.payload : undefined } };
    // Tiergestalt (GRW S. 218): Schaden anteilig hin und zurück
    case 'PLAY_TIERGESTALT_BEGINN': {
      const sl = state.playState.healthSlots;
      const zaehl = (t: string) => sl.filter((x) => x.type === t).length;
      const eigen = { schaden: zaehl('consumed'), betaeubung: zaehl('exhausted'), kanalisiert: zaehl('channeled') };
      const zustand = anteilig(eigen, action.payload.gesamtHeld, action.payload.gesamtTier);
      return { ...state, playState: { ...state.playState, tiergestalt: { gestalt: action.payload.gestalt, zauber: action.payload.zauber, zustand, optional: action.payload.optional,
        ...(action.payload.verstaerkt ? { verstaerkt: true } : {}), vorher: { eigen, tier: zustand } } } };
    }
    case 'PLAY_TIERGESTALT_OPTIONAL': {
      const t = state.playState.tiergestalt;
      return t ? { ...state, playState: { ...state.playState, tiergestalt: { ...t, ...action.payload } } } : state;
    }
    case 'PLAY_TIERGESTALT_ENDE': {
      const t = state.playState.tiergestalt;
      if (!t) return state;
      const gleich = (a: typeof t.zustand, b: typeof t.zustand) => (['schaden', 'betaeubung', 'kanalisiert'] as const).every((f) => (a[f] ?? 0) === (b[f] ?? 0));
      // ohne Änderung in Tiergestalt genau der frühere Schaden (Runden hin und zurück darf nichts heilen), sonst anteilig (GRW S. 218)
      const z = t.vorher && gleich(t.vorher.tier, t.zustand) ? t.vorher.eigen : anteilig(t.zustand, action.payload.gesamtTier, action.payload.gesamtHeld);
      const n = state.playState.healthSlots.length;
      const healthSlots = Array.from({ length: n }, (_, i) => ({
        type: (i < (z.schaden ?? 0) ? 'consumed' : i < (z.schaden ?? 0) + (z.betaeubung ?? 0) ? 'exhausted'
          : i < (z.schaden ?? 0) + (z.betaeubung ?? 0) + (z.kanalisiert ?? 0) ? 'channeled' : 'empty') as HealthSlot['type'],
      }));
      return { ...state, playState: { ...state.playState, healthSlots, tiergestalt: undefined } };
    }
    case 'SET_SYSTEMANPASSUNGEN':
      return { ...state, systemanpassungen: action.payload.length ? [...action.payload] : undefined };
    case 'SET_MOON_SIGN':
      return { ...state, moonSign: action.payload };

    case 'SET_HOME_REGION':
      return { ...state, ...mitHeimatregion(state.strengthsList, action.payload) };

    case 'MOD_ATTR_BASE': {
      const key = action.payload.key;
      const newVal = (state.attrBase[key] ?? 0) + action.payload.delta;
      return {
        ...state,
        attrBase: { ...state.attrBase, [key]: newVal },
      };
    }

    case 'TOGGLE_RACE_BONUS': {
      const attr = action.payload;
      const current = state.raceBonusAttrs;
      if (current.includes(attr)) {
        return { ...state, raceBonusAttrs: current.filter((a) => a !== attr) };
      }
      return { ...state, raceBonusAttrs: [...current, attr] };
    }

    case 'MOD_ATTR_XP': {
      const key = action.payload.key;
      const currentInc = state.attrIncrements[key] ?? 0;
      const isIncrease = action.payload.delta > 0;
      if (!isIncrease && currentInc <= 0) return state;
      const newInc = Math.max(0, currentInc + action.payload.delta);
      const cost = isIncrease ? getAttrXpCost(currentInc) : getAttrXpCost(newInc);
      const baseVal = state.attrBase[key] ?? 1;
      const raceBonus = state.raceBonusAttrs.includes(key) ? 1 : 0;
      const prevVal = baseVal + raceBonus + currentInc;
      const nextVal = baseVal + raceBonus + newInc;

      let newLog = state.advancementLog ?? [];
      if (state.mode === 'xp') {
        const entry = createLogEntry(
          'attr',
          isIncrease ? `Attribut gesteigert: ${key}` : `Attribut gesenkt: ${key}`,
          `${key} von ${prevVal} auf ${nextVal} ${isIncrease ? 'erhöht' : 'gesenkt'} (${newInc}. Steigerung)`,
          isIncrease ? -cost : cost,
        );
        newLog = [entry, ...newLog];
      }

      return {
        ...state,
        attrIncrements: { ...state.attrIncrements, [key]: newInc },
        advancementLog: newLog,
      };
    }

    case 'MOD_SKILL': {
      if (state.mode === 'creation') {
        const currentBase = state.skillsBase[action.payload.key] ?? 0;
        return {
          ...state,
          skillsBase: {
            ...state.skillsBase,
            [action.payload.key]: currentBase + action.payload.delta,
          },
        };
      } else {
        const key = action.payload.key;
        const delta = action.payload.delta;
        const currentXp = state.skillsXp[key] ?? 0;
        const isIncrease = delta > 0;
        if (!isIncrease && currentXp <= 0) return state;
        const newXp = Math.max(0, currentXp + delta);
        const baseVal = state.skillsBase[key] ?? 0;
        const prevTotal = baseVal + currentXp;
        const nextTotal = baseVal + newXp;
        const cost = isIncrease ? getSkillXpCost(nextTotal) : getSkillXpCost(prevTotal);

        const entry = createLogEntry(
          'skill',
          isIncrease ? `Fertigkeit gesteigert: ${key}` : `Fertigkeit gesenkt: ${key}`,
          `Wert von ${prevTotal} auf ${nextTotal} ${isIncrease ? 'erhöht' : 'gesenkt'} (${cost} EP; ${newXp} Punkt${newXp === 1 ? '' : 'e'} mit EP gesteigert)`,
          isIncrease ? -cost : cost,
        );

        return {
          ...state,
          skillsXp: {
            ...state.skillsXp,
            [key]: newXp,
          },
          advancementLog: [entry, ...(state.advancementLog ?? [])],
        };
      }
    }

    case 'SET_SKILLS_BASE':
      return { ...state, skillsBase: action.payload };

    case 'SET_SKILLS_XP':
      return { ...state, skillsXp: action.payload };

    case 'ADD_MASTERY': {
      const { skill, mastery } = action.payload;
      const current = state.masteries[skill] ?? [];
      const cost = mastery.isFree || mastery.isCreationBonus ? 0 : Number(mastery.cost) || calculateItemCost('mastery', mastery.tier);
      let newLog = state.advancementLog ?? [];
      if (state.mode === 'xp') {
        const entry = createLogEntry(
          'mastery',
          `Meisterschaft gelernt: ${mastery.name}`,
          `Fertigkeit: ${skill} (Schwelle S${mastery.tier})${mastery.isFree ? ' · Frei' : ''}`,
          -cost,
        );
        newLog = [entry, ...newLog];
      }
      return {
        ...state,
        masteries: { ...state.masteries, [skill]: [...current, mastery] },
        advancementLog: newLog,
      };
    }

    case 'SET_MASTERY_SCHWERPUNKT': {
      const { skill, id, schwerpunkt } = action.payload;
      const liste = state.masteries[skill] ?? [];
      return { ...state, masteries: { ...state.masteries, [skill]: liste.map((m) => (m.id === id ? { ...m, schwerpunkt: schwerpunkt.trim() || undefined } : m)) } };
    }
    case 'SET_MASTERY_NOTE': {
      const { skill, id, note } = action.payload;
      const liste = state.masteries[skill] ?? [];
      return { ...state, masteries: { ...state.masteries, [skill]: liste.map((m) => (m.id === id ? { ...m, userNote: note || undefined } : m)) } };
    }
    case 'REMOVE_MASTERY_BY_ID': {
      const { skill, id } = action.payload;
      const current = state.masteries[skill] ?? [];
      const target = current.find((m) => m.id === id);
      const cost = target ? (target.isFree || target.isCreationBonus ? 0 : Number(target.cost) || calculateItemCost('mastery', target.tier)) : 0;
      let newLog = state.advancementLog ?? [];
      if (state.mode === 'xp' && target) {
        const entry = createLogEntry(
          'mastery',
          `Meisterschaft entfernt: ${target.name}`,
          `Fertigkeit: ${skill} (Schwelle S${target.tier})`,
          cost,
        );
        newLog = [entry, ...newLog];
      }
      return {
        ...state,
        masteries: {
          ...state.masteries,
          [skill]: current.filter((m) => m.id !== id),
        },
        advancementLog: newLog,
      };
    }

    case 'REMOVE_MASTERY_BY_IDX': {
      const { skill, idx } = action.payload;
      const current = [...(state.masteries[skill] ?? [])];
      const target = current[idx];
      const cost = target ? (target.isFree || target.isCreationBonus ? 0 : Number(target.cost) || calculateItemCost('mastery', target.tier)) : 0;
      current.splice(idx, 1);
      let newLog = state.advancementLog ?? [];
      if (state.mode === 'xp' && target) {
        const entry = createLogEntry(
          'mastery',
          `Meisterschaft entfernt: ${target.name}`,
          `Fertigkeit: ${skill}`,
          cost,
        );
        newLog = [entry, ...newLog];
      }
      return {
        ...state,
        masteries: { ...state.masteries, [skill]: current },
        advancementLog: newLog,
      };
    }

    case 'ADD_SPELL': {
      const spell = action.payload;
      const cost = spell.isFree
        ? 0
        : (spell.xpCost ?? (typeof spell.cost === 'number' ? spell.cost : calculateItemCost('spell', spell.grade)));
      let newLog = state.advancementLog ?? [];
      if (state.mode === 'xp') {
        const entry = createLogEntry(
          'spell',
          `Zauber gelernt: ${spell.name}`,
          `Schule: ${spell.school || 'Magie'}, Grad ${spell.grade}${spell.isFree ? ' · Frei' : ''}`,
          -cost,
        );
        newLog = [entry, ...newLog];
      }
      return { ...state, spellsList: [...state.spellsList, spell], advancementLog: newLog };
    }

    case 'REMOVE_SPELL_BY_IDX': {
      const target = state.spellsList[action.payload];
      const cost = target
        ? (target.isFree
            ? 0
            : (target.xpCost ?? (typeof target.cost === 'number' ? target.cost : calculateItemCost('spell', target.grade))))
        : 0;
      const newList = [...state.spellsList];
      newList.splice(action.payload, 1);
      let newLog = state.advancementLog ?? [];
      if (state.mode === 'xp' && target) {
        const entry = createLogEntry(
          'spell',
          `Zauber entfernt: ${target.name}`,
          `Schule: ${target.school || 'Magie'}, Grad ${target.grade}`,
          cost,
        );
        newLog = [entry, ...newLog];
      }
      return { ...state, spellsList: newList, advancementLog: newLog };
    }

    case 'ADD_STRENGTH': {
      const item = action.payload;
      const cost = item.isFree ? 0 : (item.level ?? 1) * (item.pointCost ?? 1) * calculateItemCost('strength', 1);
      let newLog = state.advancementLog ?? [];
      if (state.mode === 'xp') {
        const entry = createLogEntry(
          'strength',
          `Stärke erworben: ${item.name}`,
          `Stufe ${item.level}${item.desc ? ` · ${item.desc}` : ''}`,
          -cost,
        );
        newLog = [entry, ...newLog];
      }
      return { ...state, strengthsList: [...state.strengthsList, item], advancementLog: newLog };
    }

    case 'REMOVE_STRENGTH': {
      const target = state.strengthsList[action.payload];
      const cost = target ? (target.isFree ? 0 : (target.level ?? 1) * (target.pointCost ?? 1) * calculateItemCost('strength', 1)) : 0;
      const newList = [...state.strengthsList];
      newList.splice(action.payload, 1);
      let newLog = state.advancementLog ?? [];
      if (state.mode === 'xp' && target) {
        const entry = createLogEntry(
          'strength',
          `Stärke entfernt: ${target.name}`,
          `Stufe ${target.level}`,
          cost,
        );
        newLog = [entry, ...newLog];
      }
      return { ...state, strengthsList: newList, advancementLog: newLog };
    }

    case 'ADD_RESOURCE': {
      const item = action.payload;
      const cost = item.isFree || item.source === 'belohnung' ? 0 : (item.level ?? 1) * (item.pointCost ?? 1) * calculateItemCost('strength', 1);
      let newLog = state.advancementLog ?? [];
      if (state.mode === 'xp') {
        const schonDa = state.resourcesList.some((r) => r.name === item.name) && !getResolvedResources().list.find((r) => r.name === item.name)?.mehrfach;
        const entry = createLogEntry(
          'resource',
          item.source === 'belohnung' ? `Belohnung der Spielleitung: ${item.name}` : schonDa ? `Ressource gesteigert: ${item.name} +${item.level ?? 1}` : `Ressource erworben: ${item.name}`,
          `Stufe ${item.level}${item.desc ? ` · ${item.desc}` : ''}`,
          -cost,
        );
        newLog = [entry, ...newLog];
      }
      // Steigerung einer schon mit EP gekauften Ressource: Stufen zusammenführen statt zweitem Eintrag
      // (bei der Erschaffung genauso: ein Erschaffungseintrag je Ressource)
      // Mehrfach erwerbbare Ressourcen (Kreatur, Relikt, Zuflucht, Rang laut Paket) bleiben eigene Einträge.
      const mehrfach = !!getResolvedResources().list.find((r) => r.name === item.name)?.mehrfach;
      const vorhanden = mehrfach ? -1 : state.resourcesList.findIndex((r) => r.name === item.name && r.source === item.source && !r.isFree && !item.isFree);
      if (vorhanden >= 0) {
        const liste = [...state.resourcesList];
        const alt = liste[vorhanden];
        liste[vorhanden] = { ...alt, level: (alt.level ?? 1) + (item.level ?? 1) };
        return { ...state, resourcesList: liste, advancementLog: newLog };
      }
      return { ...state, resourcesList: [...state.resourcesList, item], advancementLog: newLog };
    }

    case 'SCHWAECHEN_HG':
      return { ...state, schwaechenHg: action.payload };

    case 'RESOURCE_STEIGERN': {
      // eine vorhandene Ressource um Stufen erhöhen; nach der Erschaffung mit EP (bei Erschaffungs-Einträgen als xpStufen)
      const { index, stufen, belohnung } = action.payload;
      const alt = state.resourcesList[index];
      if (!alt || stufen <= 0) return state;
      const liste = [...state.resourcesList];
      // Belohnung der Spielleitung (GRW S. 75, 261): Stufen ohne EP
      const mitEp = state.mode === 'xp' && !belohnung;
      liste[index] = { ...alt, level: (Number(alt.level) || 0) + stufen,
        ...(mitEp && alt.source !== 'xp' ? { xpStufen: (alt.xpStufen ?? 0) + stufen } : {}),
        ...(belohnung ? { belohnungStufen: (alt.belohnungStufen ?? 0) + stufen } : {}) };
      let newLog = state.advancementLog ?? [];
      if (mitEp) {
        const cost = stufen * (alt.pointCost ?? 1) * calculateItemCost('strength', 1);
        newLog = [createLogEntry('resource', `Ressource gesteigert: ${alt.name}`, `Stufe ${alt.level} → ${liste[index].level}`, -cost), ...newLog];
      } else if (belohnung) {
        newLog = [createLogEntry('resource', `Belohnung der Spielleitung: ${alt.name}`, `Stufe ${alt.level} → ${liste[index].level}, ohne EP (GRW S. 75)`, 0), ...newLog];
      }
      // Ressource Kreatur: der Begleiter, der diese Stufe nutzt, wächst mit (sonst bliebe er auf der alten Stufe stehen)
      let begleiter = state.begleiter;
      const altStufe = Number(alt.level) || 0;
      if (alt.name === 'Kreatur' && begleiter?.length) {
        // gleiche Stufe mehrfach: der n-te Eintrag dieser Stufe gehört zum n-ten Begleiter dieser Stufe
        const nr = state.resourcesList.slice(0, index).filter((r) => r.name === 'Kreatur' && (Number(r.level) || 0) === altStufe).length;
        const kandidaten = begleiter.map((b, i) => ({ b, i })).filter((x) => x.b.kreatur === altStufe);
        const ziel = kandidaten[nr];
        if (ziel) begleiter = begleiter.map((b, i) => (i === ziel.i ? { ...b, kreatur: Number(liste[index].level) } : b));
      }
      return { ...state, resourcesList: liste, advancementLog: newLog, ...(begleiter !== state.begleiter ? { begleiter } : {}) };
    }

    case 'REMOVE_RESOURCE': {
      const target = state.resourcesList[action.payload];
      const cost = target ? (target.isFree ? 0 : (target.level ?? 1) * (target.pointCost ?? 1) * calculateItemCost('strength', 1)) : 0;
      const newList = [...state.resourcesList];
      newList.splice(action.payload, 1);
      let newLog = state.advancementLog ?? [];
      if (state.mode === 'xp' && target) {
        const entry = createLogEntry(
          'resource',
          `Ressource entfernt: ${target.name}`,
          `Stufe ${target.level}`,
          cost,
        );
        newLog = [entry, ...newLog];
      }
      return { ...state, resourcesList: newList, advancementLog: newLog };
    }

    case 'ADD_WEAKNESS': {
      const item = action.payload;
      let newLog = state.advancementLog ?? [];
      if (state.mode === 'xp') {
        const entry = createLogEntry(
          'weakness',
          `Schwäche hinzugefügt: ${item.name}`,
          item.desc ?? '',
          0,
        );
        newLog = [entry, ...newLog];
      }
      return { ...state, weaknessesList: [...state.weaknessesList, item], advancementLog: newLog };
    }

    case 'REMOVE_WEAKNESS': {
      const target = state.weaknessesList[action.payload];
      const newList = [...state.weaknessesList];
      newList.splice(action.payload, 1);
      let newLog = state.advancementLog ?? [];
      if (state.mode === 'xp' && target) {
        const entry = createLogEntry(
          'weakness',
          `Schwäche entfernt: ${target.name}`,
          target.desc ?? '',
          0,
        );
        newLog = [entry, ...newLog];
      }
      return { ...state, weaknessesList: newList, advancementLog: newLog };
    }

    case 'ADD_LANGUAGE': {
      const item = action.payload;
      const cost = item.isFree ? 0 : 5;
      let newLog = state.advancementLog ?? [];
      if (state.mode === 'xp') {
        const entry = createLogEntry(
          'language',
          `Sprache gelernt: ${item.name}`,
          `Stufe ${item.level}`,
          -cost,
        );
        newLog = [entry, ...newLog];
      }
      return { ...state, languagesList: [...state.languagesList, item], advancementLog: newLog };
    }

    case 'REMOVE_LANGUAGE': {
      const target = state.languagesList[action.payload];
      const cost = target ? (target.isFree ? 0 : 5) : 0;
      const newList = [...state.languagesList];
      newList.splice(action.payload, 1);
      let newLog = state.advancementLog ?? [];
      if (state.mode === 'xp' && target) {
        const entry = createLogEntry(
          'language',
          `Sprache entfernt: ${target.name}`,
          `Stufe ${target.level}`,
          cost,
        );
        newLog = [entry, ...newLog];
      }
      return { ...state, languagesList: newList, advancementLog: newLog };
    }

    case 'SET_LANGUAGES_LIST':
      return { ...state, languagesList: action.payload };

    case 'SET_STRENGTHS_LIST':
      return { ...state, strengthsList: action.payload };

    case 'PLAY_LP_ANPASSEN': {
      const ziel = lpKaestchen(Math.max(0, action.payload.maxLP));
      const alt = state.playState.healthSlots;
      if (!ziel || alt.length === ziel) return state;
      const schaden = normalizeHealthSlots(alt).filter((x) => x.type !== 'empty').slice(0, ziel);
      const slots: HealthSlot[] = [...schaden, ...Array.from({ length: ziel - schaden.length }, () => ({ type: 'empty' as const }))];
      return { ...state, playState: { ...state.playState, healthSlots: slots } };
    }

    case 'PLAY_RESET': {
      const { maxLP, maxFocus, maxSplitter } = action.payload;
      const slots: HealthSlot[] = Array.from({ length: lpKaestchen(maxLP) }, () => ({ type: 'empty' as const }));
      return {
        ...state,
        playState: {
          healthSlots: slots,
          focus: { exhausted: 0, channeled: 0, consumed: 0 },
          splitterPoints: maxSplitter,
          channeledSpells: [],
          dyingLevel: 0,
          conditions: [],
          tempHP: 0,
          tempHPUsed: 0,
          lpModifier: state.playState.lpModifier ?? 0,
          // einmal im Jahr (GRW S. 77): übersteht das Zurücksetzen des Spielstands
          ...(state.playState.reservenGepluendert ? { reservenGepluendert: true } : {}),
        },
      };
    }

    case 'PLAY_TAKE_DAMAGE': {
      const { kind, maxLP: mLP } = action.payload;

      // Temp HP absorption: absorb damage with available temp HP first
      let remainingDamage = Math.max(1, action.payload.amount ?? 1);
      let nextTempHP = state.playState.tempHP ?? 0;
      let nextTempHPUsed = state.playState.tempHPUsed ?? 0;
      const availableTemp = Math.max(0, nextTempHP - nextTempHPUsed);

      let currentFocus = state.playState.focus;
      let currentChanneledSpells = state.playState.channeledSpells;

      if (availableTemp > 0) {
        const absorb = Math.min(availableTemp, remainingDamage);
        remainingDamage -= absorb;
        nextTempHPUsed += absorb;
        if (nextTempHPUsed >= nextTempHP) {
          nextTempHP = 0;
          nextTempHPUsed = 0;
          // Zauber, die laut Regelpaket enden, sobald ihre zusätzlichen Lebenspunkte aufgebraucht sind (z. B. Lebenskraft stärken)
          const katalog = aktiverKatalog();
          const autoEndIndex = currentChanneledSpells.findIndex(
            (s) => !!spielwerteDesZaubers(katalog, s.name)?.werte.some((x) => x.bezug === 'zusatz_lp' && x.endet_wenn_verbraucht)
          );
          if (autoEndIndex !== -1) {
            const endedSpell = currentChanneledSpells[autoEndIndex];
            currentChanneledSpells = currentChanneledSpells.filter((_, idx) => idx !== autoEndIndex);
            const freedFO = endedSpell.channeledFocus;
            currentFocus = {
              ...currentFocus,
              channeled: Math.max(0, currentFocus.channeled - freedFO),
              exhausted: currentFocus.exhausted + freedFO,
            };
          }
        }
      }

      if (remainingDamage <= 0) {
        return {
          ...state,
          playState: {
            ...state.playState,
            tempHP: nextTempHP,
            tempHPUsed: nextTempHPUsed,
            focus: currentFocus,
            channeledSpells: currentChanneledSpells,
          },
        };
      }

      let slots = [...state.playState.healthSlots];
      const count = remainingDamage;

      for (let step = 0; step < count; step++) {
        const filledCount = slots.filter((s) => s.type !== 'empty').length;
        if (filledCount >= slots.length) {
          // Overflow-Regel: letzten weichen Slot (exhausted oder channeled) in consumed umwandeln
          let overflowIdx = -1;
          for (let i = slots.length - 1; i >= 0; i--) {
            if (slots[i].type === 'exhausted' || slots[i].type === 'channeled') { overflowIdx = i; break; }
          }
          if (overflowIdx === -1) break;
          slots[overflowIdx] = { type: 'consumed' };
        } else {
          // Insert new damage into first empty slot
          const idx = slots.findIndex((s) => s.type === 'empty');
          if (idx !== -1) slots[idx] = { type: kind };
        }
        slots = normalizeHealthSlots(slots);
      }
      const newSlots = normalizeHealthSlots(slots);

      // Sterben nach dem Paket (Kernregel „Sterben“, GRW S. 172–173): Zustände beim ersten echten Punkt auf der letzten
      // Gesundheitsstufe, weitere (Bewusstlos, höhere Sterbe-Stufe), wenn dort alle LP verloren sind; darüber hinaus tot
      let newDyingLevel = state.playState.dyingLevel;
      let newConditions = state.playState.conditions;
      let wundschock = state.playState.wundschock;
      if (mLP && mLP > 0) {
        const st = sterbestand(newSlots, mLP);
        // erster echter Punkt auf der letzten Stufe: Probe gegen Wundschock (Kernregel „Sterben“, misslungen bewusstlos)
        if (st.stufe > 0 && !(newDyingLevel > 0)) { const p = sterberegeln()?.probe; if (p) wundschock = p; }
        if (st.stufe > newDyingLevel) {
          newDyingLevel = st.stufe;
          for (const z of st.zustaende) {
            // ein Zustand je Name: höhere Stufe ersetzt die niedrigere (Sterbend 2 → Sterbend 3)
            const da = newConditions.find((c) => c.key === z.key);
            if (!da) newConditions = [...newConditions, { id: generateId(), key: z.key, ...(z.level ? { level: z.level } : {}) }];
            else if (z.level && (da.level ?? 0) < z.level) newConditions = newConditions.map((c) => (c === da ? { ...c, level: z.level } : c));
          }
          if (st.stufe === 4 && !newConditions.some((c) => c.key === 'Tod')) newConditions = [...newConditions, { id: generateId(), key: 'Tod' }];
        }
      }

      // Regel: Kein freier Slot mehr + channeled oder exhausted Schaden → automatisch Bewusstlos
      if ((kind === 'channeled' || kind === 'exhausted') && mLP && mLP > 0) {
        const remainingEmpty = newSlots.filter((s) => s.type === 'empty').length;
        const alreadyUnconscious = newConditions.some((c) => c.key === 'Bewusstlos');
        if (remainingEmpty === 0 && !alreadyUnconscious) {
          newConditions = [...newConditions, { id: generateId(), key: 'Bewusstlos' }];
        }
      }

      // schon bewusstlos (derselbe Treffer oder vorher): keine Probe gegen Wundschock mehr
      if (newConditions.some((c) => c.key === 'Bewusstlos')) wundschock = undefined;

      // im Sattel: Verlust einer Gesundheitsstufe verlangt eine Probe, um oben zu bleiben (Schwierigkeit aus dem Paket plus Schaden)
      let beritten = state.playState.beritten;
      if (beritten && mLP && mLP > 0) {
        // dieselbe Zählung wie beim Wundabzug (characterCalculations): echter Schaden, die Stufe wechselt mit dem ersten Punkt auf der nächsten
        const stufe = (l: HealthSlot[]) => Math.floor(Math.max(0, l.filter((s) => s.type === 'consumed').length - 1) / mLP);
        const p = stufe(newSlots) > stufe(state.playState.healthSlots) ? sattelprobe(action.payload.amount ?? 1) : null;
        if (p) beritten = { ...beritten, sattelprobe: Math.max(p.schwierigkeit, beritten.sattelprobe ?? 0) };
      }

      return {
        ...state,
        playState: {
          ...state.playState,
          ...(beritten ? { beritten } : {}),
          healthSlots: newSlots,
          dyingLevel: newDyingLevel,
          conditions: newConditions,
          wundschock,
          tempHP: nextTempHP,
          tempHPUsed: nextTempHPUsed,
          focus: currentFocus,
          channeledSpells: currentChanneledSpells,
        },
      };
    }

    case 'PLAY_KANALISIERT_FREIGEBEN': {
      let n = Math.max(0, action.payload.amount);
      const slots = [...state.playState.healthSlots];
      for (let i = slots.length - 1; i >= 0 && n > 0; i--) if (slots[i].type === 'channeled') { slots[i] = { type: 'exhausted' }; n--; }
      return { ...state, playState: { ...state.playState, healthSlots: normalizeHealthSlots(slots) } };
    }

    case 'PLAY_UNDO_DAMAGE': {
      const { kind, amount = 1, maxLP: mLP } = action.payload;
      let slots = [...state.playState.healthSlots];
      // amount 0: nur Protokolleintrag (Heilung schon verbucht), nichts heilen
      const count = Math.max(0, amount);
      for (let step = 0; step < count; step++) {
        if (kind === 'exhausted' || kind === 'channeled') {
          // Find the last slot from the back that matches this type and set it to empty
          let lastIdx = -1;
          for (let i = slots.length - 1; i >= 0; i--) {
            if (slots[i].type === kind) { lastIdx = i; break; }
          }
          if (lastIdx !== -1) slots[lastIdx] = { type: 'empty' };
        } else {
          // consumed: find last consumed slot, set to empty, then re-sort
          let lastIdx = -1;
          for (let i = slots.length - 1; i >= 0; i--) {
            if (slots[i].type === 'consumed') { lastIdx = i; break; }
          }
          if (lastIdx !== -1) slots[lastIdx] = { type: 'empty' };
        }
        slots = normalizeHealthSlots(slots);
      }

      let newDyingLevel = state.playState.dyingLevel;
      let newConditions = state.playState.conditions ?? [];

      if (mLP && mLP > 0) {
        // Schaden zurückgenommen: Sterbe-Stand neu aus der Leiste; Sterbe-Zustände oberhalb des neuen Stands entfallen
        const st = sterbestand(slots, mLP);
        newDyingLevel = st.stufe;
        const r = sterberegeln();
        const sterbeZustaende = [...(r?.beiErstemSchaden ?? []), ...(r?.beiAllenLp ?? [])].filter((z) => z.level);
        if (newDyingLevel < 4) newConditions = newConditions.filter((c) => c.key !== 'Tod');
        // höhere Sterbe-Stufe zurück auf die zum neuen Stand passende, ohne Stand ganz weg
        newConditions = newConditions.flatMap((c) => {
          if (!sterbeZustaende.some((z) => z.key === c.key && z.level === c.level && z.level! > newDyingLevel)) return [c];
          const passend = sterbeZustaende.filter((z) => z.key === c.key && z.level! <= newDyingLevel).map((z) => z.level!).sort((x, y) => y - x)[0];
          return passend ? [{ ...c, level: passend }] : [];
        });
      }

      return {
        ...state,
        playState: {
          ...state.playState,
          healthSlots: slots,
          dyingLevel: newDyingLevel,
          conditions: newConditions,
        },
      };
    }

    case 'PLAY_HEAL_EXHAUSTED': {
      const payload = action.payload;
      const healAllStun = payload?.healAllStun ?? true;
      const stunAmount = payload?.stunAmount ?? 0;
      const healAllExhaustedFocus = payload?.healAllExhaustedFocus ?? true;
      const exhaustedFocusAmount = payload?.exhaustedFocusAmount ?? 0;
      const exhaustReduction = payload?.exhaustReduction !== undefined ? payload.exhaustReduction : 1;
      const removeConditions = payload?.removeConditions ?? true;

      // 1. Betäubungsschaden (GRW S. 173–174); kanalisierter Schaden bleibt, bis sein Zustand aufgehoben ist (S. 173).
      //    Ein Zustand mit keine_natuerliche_heilung (Paket) verhindert jede Heilung von Lebenspunkten durch die Pause.
      const heilungGesperrt = ohneNatuerlicheHeilung(state.playState.conditions ?? []).length > 0;
      let healedSlots = [...state.playState.healthSlots];
      if (heilungGesperrt) {
        // keine Lebenspunkte
      } else if (healAllStun) {
        healedSlots = normalizeHealthSlots(healedSlots.map((s) =>
          s.type === 'exhausted' ? { type: 'empty' as const } : s,
        ));
      } else if (stunAmount > 0) {
        let remaining = stunAmount;
        for (let i = healedSlots.length - 1; i >= 0 && remaining > 0; i--) {
          if (healedSlots[i].type === 'exhausted') {
            healedSlots[i] = { type: 'empty' };
            remaining--;
          }
        }
        healedSlots = normalizeHealthSlots(healedSlots);
      }

      // 2. Focus
      const currentFocus = state.playState.focus;
      let newExhausted = 0;
      let newChanneled = currentFocus.channeled;
      let newChanneledSpells = state.playState.channeledSpells;

      // erschöpfter Fokus; kanalisierte Zauber laufen weiter (sie enden erst in der Ruhephase, GRW S. 196)
      if (healAllExhaustedFocus) {
        newExhausted = 0;
      } else if (exhaustedFocusAmount > 0) {
        newExhausted = Math.max(0, currentFocus.exhausted - exhaustedFocusAmount);
      } else {
        newExhausted = currentFocus.exhausted;
      }

      // 3. Zustände, die laut Paket mit einer Verschnaufpause enden oder abgebaut werden (pause_ende)
      const currentConditions = state.playState.conditions ?? [];
      const newConditions = nachPause(currentConditions, 'verschnaufpause', undefined, exhaustReduction, removeConditions);

      return {
        ...state,
        playState: {
          ...state.playState,
          healthSlots: healedSlots,
          focus: { ...currentFocus, exhausted: newExhausted, channeled: newChanneled },
          channeledSpells: newChanneledSpells,
          conditions: newConditions,
          atemGeholt: undefined,
        },
      };
    }

    case 'PLAY_ATEMHOLEN': {
      // nur Betäubungsschaden (GRW S. 165); was natürliche Heilung verhindert, verhindert auch das
      let rest = ohneNatuerlicheHeilung(state.playState.conditions ?? []).length ? 0 : action.payload.menge;
      const slots = [...state.playState.healthSlots];
      for (let i = slots.length - 1; i >= 0 && rest > 0; i--) if (slots[i].type === 'exhausted') { slots[i] = { type: 'empty' }; rest--; }
      return { ...state, playState: { ...state.playState, healthSlots: normalizeHealthSlots(slots), atemGeholt: true } };
    }

    case 'PLAY_REST_HEAL': {
      const { konAmount, wilAmount, lpHealAmount, foHealAmount } = action.payload;
      // Ein Zustand mit keine_natuerliche_heilung (Paket, z. B. Sterbend) verhindert die Heilung von Lebenspunkten;
      // dann bleiben Schaden und Sterbe-Stufe, Fokus und Zustände werden trotzdem behandelt.
      const heilungGesperrt = ohneNatuerlicheHeilung(state.playState.conditions ?? []).length > 0;
      // Step 1: Betäubungsschaden komplett heilen; kanalisierter Schaden bleibt (GRW S. 173)
      const slots = state.playState.healthSlots.map((s) =>
        s.type === 'exhausted' && !heilungGesperrt ? { type: 'empty' as const } : s,
      );
      // Step 2: Collect indices of remaining consumed slots (they are at the front after step 1)
      const consumedIndices: number[] = [];
      for (let i = 0; i < slots.length; i++) {
        if (slots[i].type === 'consumed') consumedIndices.push(i);
      }
      // Heal the last lpHealAmount (or konAmount*2) consumed slots (from the right / back)
      // Segen der Mondkraft: in dieser Ruhephase mehrfach regenerieren (Anzahl aus dem Paket, beim Einsatz gesetzt)
      const regenerationen = Math.max(1, state.playState.segenRegenerationen ?? 1);
      // Heilkunde: versorgte Wunden erhöhen die Heilung dieser Ruhephase (GRW S. 139)
      const healAmount = (lpHealAmount !== undefined ? lpHealAmount : Math.max(1, konAmount * 2)) * regenerationen + (state.playState.heilkunde?.ruhephaseBonus ?? 0);
      const toHeal = heilungGesperrt ? 0 : Math.min(healAmount, consumedIndices.length);
      for (let j = consumedIndices.length - 1; j >= consumedIndices.length - toHeal; j--) {
        slots[consumedIndices[j]] = { type: 'empty' };
      }
      // Step 3: Re-sort using normalizeHealthSlots (consumed vorne, dann empty)
      const finalSlots = normalizeHealthSlots(slots);
      // Step 4: Fokus: allen erschöpften regenerieren, verzehrten um foHealAmount (bzw. WIL × 2). Kanalisierter Fokus
      // regeneriert in der Ruhephase nicht. Kanalisierte Zauber enden mit der Ruhephase (GRW S. 14; Auslegung, vom Eigentümer
      // bestätigt am 04.12.2026); ihr Fokus wird erschöpft und regeneriert sofort mit.
      const focusHeal = foHealAmount !== undefined ? foHealAmount : Math.max(1, wilAmount * 2);
      const newConsumedFocus = Math.max(0, state.playState.focus.consumed - focusHeal);
      // Step 5: Zustände nach der Ruhephase laut Paket (pause_ende)
      const newConditions = nachPause(state.playState.conditions ?? [], 'ruhephase');
      return {
        ...state,
        playState: {
          ...state.playState,
          healthSlots: finalSlots,
          focus: { ...state.playState.focus, exhausted: 0, channeled: 0, consumed: newConsumedFocus },
          channeledSpells: [],
          conditions: newConditions,
          dyingLevel: heilungGesperrt ? state.playState.dyingLevel : 0,
          heilkunde: undefined,
          vergiftungen: state.playState.vergiftungen?.map(({ heilkunde: _h, ...v }) => v),
          krankheiten: state.playState.krankheiten?.map(({ heilkunde: _h, auskurierenBonus: _b, ...x }) => x),
          ruhephasenTag: (state.playState.ruhephasenTag ?? 0) + 1,
          zauberGesperrtBis: state.playState.zauberGesperrtBis === 'Ruhephase' ? undefined : state.playState.zauberGesperrtBis,
          segenRegenerationen: undefined,
          atemGeholt: undefined,
          // Begrenzung hilfreicher Alchemika wird mit der Ruhephase zurückgesetzt (GRW S. 144)
          alchemikaSeitRuhe: undefined,
        },
      };
    }

    case 'PLAY_RASTTAG': {
      // ein Tag Rast ohne körperliche Anstrengung: Erschöpfung durch Reisen sinkt um 1 Stufe (GRW S. 151)
      const conditions = (state.playState.conditions ?? []).flatMap((c) => (!c.rastTage ? [c] : (c.level ?? 1) > 1 ? [{ ...c, level: (c.level ?? 1) - 1 }] : []));
      return { ...state, playState: { ...state.playState, conditions } };
    }

    case 'PLAY_NEUER_TAG': {
      // neuer Tag: Heilkunde-Proben wieder erlaubt (eine je Tag, GRW S. 139–141); der Bonus für die Ruhephase bleibt
      const begleiter = state.begleiter?.map((b) => (b.zustand?.heilkunde ? { ...b, zustand: { ...b.zustand, heilkunde: heilkundeNeuerTag(b.zustand.heilkunde) } } : b));
      return { ...state, ...(begleiter ? { begleiter } : {}), playState: { ...state.playState, ruhephasenTag: 0, heilkunde: heilkundeNeuerTag(state.playState.heilkunde), tagesmali: undefined,
        // zeitlich begrenzte gemerkte Boni enden mit dem Tag (24 Stunden, Szene, Stunde: spätestens hier)
        vorgemerkteBoni: (state.playState.vorgemerkteBoni ?? []).filter((b) => !['24h', 'tag', 'stunde', 'szene'].includes(b.dauer)),
        vergiftungen: state.playState.vergiftungen?.map(({ heilkunde: _h, ...v }) => v),
        krankheiten: state.playState.krankheiten?.map(({ heilkunde: _h, ...x }) => x) } };
    }

    case 'PLAY_SET_DYING_LEVEL': {
      const newLevel = action.payload;
      let newConditions = state.playState.conditions;
      if (newLevel > state.playState.dyingLevel && (newLevel === 2 || newLevel === 3)) {
        const alreadyPresent = newConditions.some((c) => c.key === 'Sterbend' && c.level === newLevel);
        if (!alreadyPresent) {
          newConditions = [...newConditions, { id: generateId(), key: 'Sterbend', level: newLevel }];
        }
      }
      if (newLevel === 4 && state.playState.dyingLevel < 4) {
        const alreadyPresent = newConditions.some((c) => c.key === 'Tod');
        if (!alreadyPresent) {
          newConditions = [...newConditions, { id: generateId(), key: 'Tod' }];
        }
      }
      return { ...state, playState: { ...state.playState, dyingLevel: newLevel, conditions: newConditions } };
    }

    case 'PLAY_DIVINE_MERCY': {
      const { maxLP: mLP } = action.payload;
      const slots = [...state.playState.healthSlots];
      // Kästchen jenseits der letzten Gesundheitsstufe (Bereich bis zum Tod) leeren; Zahl der Stufen aus dem Paket
      const nStufen = standardGesundheitsstufen().length;
      for (let i = mLP * nStufen; i < mLP * (nStufen + 1) && i < slots.length; i++) {
        slots[i] = { type: 'empty' };
      }
      const newConditions = state.playState.conditions.filter(
        (c) => c.key !== 'Tod' && c.key !== 'Sterbend',
      );
      return {
        ...state,
        playState: {
          ...state.playState,
          healthSlots: slots,
          dyingLevel: 0,
          conditions: newConditions,
        },
      };
    }

    case 'PLAY_SPEND_FOCUS': {
      const { kind, amount } = action.payload;
      const f = state.playState.focus;
      return {
        ...state,
        playState: {
          ...state.playState,
          focus: { ...f, [kind]: Math.max(0, f[kind] + amount) },
        },
      };
    }

    case 'PLAY_ADD_CHANNELED_SPELL': {
      return {
        ...state,
        playState: {
          ...state.playState,
          channeledSpells: [...state.playState.channeledSpells, action.payload],
        },
      };
    }

    case 'PLAY_UPDATE_CHANNELED_SPELL': {
      const { id, update } = action.payload;
      const updatedList = state.playState.channeledSpells.map((s) =>
        s.id === id ? { ...s, ...update } : s
      );
      return {
        ...state,
        playState: {
          ...state.playState,
          channeledSpells: updatedList,
        },
      };
    }

    case 'PLAY_CAST_SPELL': {
      const { exhaustedFocus = 0, channeledFocus = 0, consumedFocus = 0, channeledSpell } = action.payload;
      const f = state.playState.focus;
      const newExhausted = Math.max(0, f.exhausted + exhaustedFocus);
      const newChanneled = Math.max(0, f.channeled + channeledFocus);
      const newConsumed = Math.max(0, f.consumed + consumedFocus);

      let newChanneledSpells = state.playState.channeledSpells;
      if (channeledSpell && (channeledFocus > 0 || channeledSpell.channeledFocus > 0)) {
        newChanneledSpells = [...newChanneledSpells, channeledSpell];
      }

      return {
        ...state,
        playState: {
          ...state.playState,
          focus: {
            exhausted: newExhausted,
            channeled: newChanneled,
            consumed: newConsumed,
          },
          channeledSpells: newChanneledSpells,
        },
      };
    }

    case 'PLAY_CANCEL_CHANNELED_SPELL': {
      const spell = state.playState.channeledSpells.find((s) => s.id === action.payload.id);
      if (!spell) return state;
      const remaining = state.playState.channeledSpells.filter((s) => s.id !== action.payload.id);
      const f = state.playState.focus;
      const newChanneled = Math.max(0, f.channeled - spell.channeledFocus);
      const newExhausted = f.exhausted + spell.channeledFocus;
      return {
        ...state,
        playState: {
          ...state.playState,
          channeledSpells: remaining,
          focus: { ...f, channeled: newChanneled, exhausted: newExhausted },
        },
      };
    }

    case 'PLAY_SET_SPLITTER': {
      return {
        ...state,
        playState: { ...state.playState, splitterPoints: Math.max(0, action.payload) },
      };
    }

    case 'PLAY_SPLITTER_AUSGEBEN':
      return { ...state, playState: { ...state.playState, splitterPoints: Math.max(0, state.playState.splitterPoints - action.payload) } };

    case 'PLAY_ADD_CONDITION': {
      const currentConditions = state.playState.conditions ?? [];
      const { key, level } = action.payload;

      if ((istZustand(key) && !zustandHatStufe(key))) {
        // Stufenlose Zustände dürfen nur einmal vorkommen
        if (currentConditions.some((c) => c.key === key)) {
          return state;
        }
      } else if (action.payload.bisRuhephase) {
        // eigene Dauer (bis zur Ruhephase): als eigener Eintrag neben gleichnamigen Zuständen
      } else if (action.payload.rastTage) {
        // Erschöpfung durch Reisen: eigener Eintrag, weitere Stufen kommen dazu (GRW S. 151)
        const i = currentConditions.findIndex((c) => c.key === key && c.rastTage);
        if (i !== -1) {
          return { ...state, playState: { ...state.playState, conditions: currentConditions.map((c, j) => (j === i ? { ...c, level: (c.level ?? 1) + (level ?? 1) } : c)) } };
        }
      } else if (zustandHatStufe(key) && key !== 'Sterbend') {
        // Stufenbehaftete Zustände (außer Sterbend): vorhandene Stufe um 1 erhöhen statt neu hinzufügen
        const existingIdx = currentConditions.findIndex((c) => c.key === key);
        if (existingIdx !== -1) {
          const updated = currentConditions.map((c, i) =>
            i === existingIdx ? { ...c, level: (c.level ?? 1) + (level ?? 1) } : c
          );
          return { ...state, playState: { ...state.playState, conditions: updated } };
        }
      } else {
        // Sterbend (manuell) und sonstige: Duplikat-Check auf key + level
        if (currentConditions.some((c) => c.key === key && c.level === level)) {
          return state;
        }
      }

      return {
        ...state,
        playState: {
          ...state.playState,
          conditions: [...currentConditions, action.payload],
          // wer hinfällt, kniet nicht mehr
          ...(key === KAMPFPOSITION_LIEGEND ? { haltung: undefined } : {}),
        },
      };
    }

    case 'PLAY_HALTUNG': {
      const { haltung, id } = action.payload;
      const ohne = (state.playState.conditions ?? []).filter((c) => c.key !== KAMPFPOSITION_LIEGEND);
      return { ...state, playState: { ...state.playState, haltung: haltung && haltung !== KAMPFPOSITION_LIEGEND ? haltung : undefined,
        conditions: haltung === KAMPFPOSITION_LIEGEND ? [...ohne, { id, key: KAMPFPOSITION_LIEGEND }] : ohne } };
    }

    case 'PLAY_FELDER': {
      return { ...state, playState: { ...state.playState, ...action.payload } };
    }

    case 'PLAY_REMOVE_CONDITION': {
      return {
        ...state,
        playState: {
          ...state.playState,
          conditions: (state.playState.conditions ?? []).filter((c) => c.id !== action.payload.id),
        },
      };
    }

    case 'PLAY_ADD_TEMP_HP': {
      const current = state.playState.tempHP ?? 0;
      const used = state.playState.tempHPUsed ?? 0;
      const added = Math.max(0, action.payload.amount);
      return {
        ...state,
        playState: {
          ...state.playState,
          tempHP: current + added,
          // Keep existing used count – the new slots appear as fresh (unused) at the end
          tempHPUsed: used,
        },
      };
    }

    case 'PLAY_REMOVE_TEMP_HP': {
      const newTempHP = Math.max(0, (state.playState.tempHP ?? 0) - action.payload.amount);
      const newTempHPUsed = Math.min(state.playState.tempHPUsed ?? 0, newTempHP);
      return {
        ...state,
        playState: {
          ...state.playState,
          tempHP: newTempHP,
          tempHPUsed: newTempHPUsed,
        },
      };
    }

    case 'PLAY_SET_LP_MODIFIER': {
      const newModifier = action.payload.modifier;
      const newMaxLP = action.payload.newMaxLP;
      const targetSlotCount = newMaxLP * 6;
      const currentSlots = [...state.playState.healthSlots];

      let adjustedSlots: HealthSlot[];
      if (targetSlotCount > currentSlots.length) {
        const toAdd = targetSlotCount - currentSlots.length;
        adjustedSlots = [...currentSlots, ...Array.from({ length: toAdd }, () => ({ type: 'empty' as const }))];
      } else if (targetSlotCount < currentSlots.length) {
        adjustedSlots = [...currentSlots];
        while (adjustedSlots.length > targetSlotCount) {
          if (adjustedSlots[adjustedSlots.length - 1].type === 'empty') {
            adjustedSlots.pop();
          } else {
            break;
          }
        }
      } else {
        adjustedSlots = currentSlots;
      }

      return {
        ...state,
        playState: { ...state.playState, lpModifier: newModifier, healthSlots: normalizeHealthSlots(adjustedSlots) },
      };
    }

    case 'PLAY_SET_STATE':
      return {
        ...state,
        playState: action.payload,
      };

    case 'ADD_INVENTORY_ITEM': {
      const currentInv = state.inventory ?? [];
      return {
        ...state,
        inventory: [...currentInv, action.payload],
      };
    }

    case 'REMOVE_INVENTORY_ITEM': {
      const currentInv = state.inventory ?? [];
      return {
        ...state,
        inventory: currentInv.filter((it) => it.id !== action.payload.id),
      };
    }

    case 'UPDATE_INVENTORY_ITEM': {
      const currentInv = state.inventory ?? [];
      return {
        ...state,
        inventory: currentInv.map((it) =>
          it.id === action.payload.id ? { ...it, ...action.payload.updates } : it
        ),
      };
    }

    case 'TOGGLE_EQUIP_ITEM': {
      const currentInv = state.inventory ?? [];
      return {
        ...state,
        inventory: currentInv.map((it) =>
          it.id === action.payload.id ? { ...it, equipped: !it.equipped } : it
        ),
      };
    }

    case 'SET_MONEY': {
      const curMoney = state.money ?? { solare: 0, lunare: 5, telare: 0 };
      return {
        ...state,
        money: { ...curMoney, ...action.payload },
      };
    }

    case 'SET_IGNORE_ENCUMBRANCE': {
      return {
        ...state,
        ignoreEncumbrance: action.payload,
      };
    }

    // ---- Begleiter ----
    case 'BEGLEITER_HINZU':
      return { ...state, begleiter: [...(state.begleiter ?? []), action.payload] };
    case 'REGEL_NAMEN_ABGLEICHEN':
      return { ...state, ...action.payload };
    case 'BEGLEITER_ENTFERNEN':
      return { ...state, begleiter: (state.begleiter ?? []).filter((_, i) => i !== action.payload.index) };
    case 'BEGLEITER_AENDERN':
      return { ...state, begleiter: (state.begleiter ?? []).map((b, i) => (i === action.payload.index ? { ...b, ...action.payload.aenderung } : b)) };

    case 'BEGLEITER_ZUSTAENDE_SETZEN':
      return { ...state, begleiter: (state.begleiter ?? []).map((b, i) => { const n = action.payload.find((x) => x.index === i); return n ? { ...b, zustand: n.zustand } : b; }) };

    // ---- Relikte: Relikt speichern und Inventareintrag anlegen bzw. aktualisieren ----
    case 'RELIKT_SPEICHERN': {
      const { relikt, inventar } = action.payload;
      const liste = state.relikte ?? [];
      const relikte = liste.some(r => r.id === relikt.id) ? liste.map(r => (r.id === relikt.id ? relikt : r)) : [...liste, relikt];
      const inv = state.inventory ?? [];
      const inventory = inv.some(it => it.id === inventar.id) ? inv.map(it => (it.id === inventar.id ? { ...it, ...inventar } : it)) : [...inv, inventar];
      return { ...state, relikte, inventory };
    }
    case 'RELIKT_LOESCHEN': {
      const r = (state.relikte ?? []).find(x => x.id === action.payload.id);
      return {
        ...state,
        relikte: (state.relikte ?? []).filter(x => x.id !== action.payload.id),
        inventory: r ? (state.inventory ?? []).filter(it => it.id !== r.inventarId) : state.inventory,
      };
    }

    // ---- Erschaffung nach Regelwerk: Kultur- und Abstammungsmodule (GRW S. 23–24) ----
    case 'ERSCHAFFUNG_MODUL_SETZEN': {
      const alt = state.erschaffung?.[action.payload.art];
      if (alt?.angewendet) return state; // erst austragen, dann ändern
      return { ...state, erschaffung: { ...(state.erschaffung ?? {}), [action.payload.art]: action.payload.modul } };
    }

    case 'ERSCHAFFUNG_MODUL_EINTRAGEN': {
      const { art, werte, beschreibungen } = action.payload;
      const modul = state.erschaffung?.[art];
      if (!modul || modul.angewendet || state.mode !== 'creation') return state;
      const skillsBase = { ...state.skillsBase };
      for (const [n, p] of Object.entries(werte.fertigkeiten)) skillsBase[n] = (skillsBase[n] ?? 0) + p;
      let resourcesList = [...state.resourcesList];
      for (const [n, p] of Object.entries(werte.ressourcen)) {
        const i = resourcesList.findIndex((r) => r.name === n && r.source === 'creation');
        if (i >= 0) resourcesList[i] = { ...resourcesList[i], level: (Number(resourcesList[i].level) || 0) + p };
        else resourcesList = [...resourcesList, { name: n, level: p, source: 'creation', pointCost: 1, desc: beschreibungen?.[n] }];
      }
      let strengthsList = state.strengthsList;
      if (werte.staerke && !strengthsList.some((s) => s.name === werte.staerke!.name && !s.isRacial)) {
        strengthsList = [...strengthsList, { name: werte.staerke.name, level: 1, pointCost: werte.staerke.stufe, source: 'creation', desc: beschreibungen?.[werte.staerke.name] }];
      }
      let masteries = state.masteries;
      if (werte.meisterschaft) {
        const { skill, name } = werte.meisterschaft;
        const liste = masteries[skill] ?? [];
        if (!liste.some((m) => m.name === name)) {
          const m: Mastery = { id: generateId(), name, tier: 1, cost: 0, isFree: false, isCreationBonus: true, source: 'Erschaffung', skill, desc: beschreibungen?.[name] };
          masteries = { ...masteries, [skill]: [...liste, m] };
        }
      }
      // Start-Sprachen und Heimatregion der Kultur: nur, was noch fehlt; gemerkt wird, was wirklich dazukam
      const sprachen = (werte.sprachen ?? []).filter((x) => !state.languagesList.some((l) => l.name === x.name));
      const { sprachen: _s, heimatregion: _h, ...rest } = werte; void _s; void _h;
      const angewendet = { ...rest, ...(sprachen.length ? { sprachen } : {}), ...(werte.heimatregion && !state.homeRegion ? { heimatregion: werte.heimatregion } : {}) };
      return { ...state, skillsBase, resourcesList, strengthsList, masteries,
        ...(sprachen.length ? { languagesList: [...state.languagesList, ...sprachen] } : {}),
        ...(angewendet.heimatregion ? mitHeimatregion(strengthsList, angewendet.heimatregion) : {}),
        erschaffung: { ...(state.erschaffung ?? {}), [art]: { ...modul, angewendet } } };
    }

    case 'ERSCHAFFUNG_MODUL_AUSTRAGEN': {
      const { art } = action.payload;
      const modul = state.erschaffung?.[art];
      const werte = modul?.angewendet;
      if (!modul || !werte || state.mode !== 'creation') return state;
      const skillsBase = { ...state.skillsBase };
      for (const [n, p] of Object.entries(werte.fertigkeiten)) skillsBase[n] = Math.max(0, (skillsBase[n] ?? 0) - p);
      const resourcesList = state.resourcesList
        .map((r) => (r.source === 'creation' && werte.ressourcen[r.name] ? { ...r, level: (Number(r.level) || 0) - werte.ressourcen[r.name] } : r))
        .filter((r) => (Number(r.level) || 0) > 0);
      let strengthsList = state.strengthsList;
      if (werte.staerke) {
        const i = strengthsList.findIndex((s) => s.name === werte.staerke!.name && !s.isRacial && s.source === 'creation');
        if (i >= 0) strengthsList = strengthsList.filter((_, j) => j !== i);
      }
      let masteries = state.masteries;
      if (werte.meisterschaft) {
        const { skill, name } = werte.meisterschaft;
        masteries = { ...masteries, [skill]: (masteries[skill] ?? []).filter((m) => !(m.name === name && m.isCreationBonus)) };
      }
      const { angewendet: _a, ...ohne } = modul; void _a;
      const languagesList = werte.sprachen?.length ? state.languagesList.filter((l) => !werte.sprachen!.some((x) => x.name === l.name)) : state.languagesList;
      const region = werte.heimatregion && state.homeRegion === werte.heimatregion ? mitHeimatregion(strengthsList, '') : {};
      return { ...state, skillsBase, resourcesList, strengthsList, masteries, languagesList, ...region, erschaffung: { ...(state.erschaffung ?? {}), [art]: ohne } };
    }

    default:
      return state;
  }
}

/** Zustände, in denen kanalisierte Zauber nicht aufrechterhalten werden können (GRW S. 195–196) */
const OHNE_KANALISIEREN = new Set(['Bewusstlos', 'Schlafend']);

/**
 * Im Schlaf oder bewusstlos enden alle kanalisierten Zauber; ihr kanalisierter Fokus wird erschöpft (GRW S. 195–196).
 * Gibt den Zustand unverändert zurück, wenn nichts zu beenden ist.
 */
export function kanalisierteZauberOhneBewusstsein(state: CharacterState): CharacterState {
  const ps = state.playState;
  if (!ps?.channeledSpells?.length || !(ps.conditions ?? []).some((c) => OHNE_KANALISIEREN.has(c.key))) return state;
  const frei = ps.channeledSpells.reduce((n, s) => n + (s.channeledFocus ?? 0), 0);
  return {
    ...state,
    playState: {
      ...ps,
      channeledSpells: [],
      focus: { ...ps.focus, channeled: Math.max(0, ps.focus.channeled - frei), exhausted: ps.focus.exhausted + frei },
    },
  };
}

/** Spielstand: gehört nicht zur Steigerung und bleibt beim Rückgängigmachen, wie er ist */
const NICHT_IM_VERLAUF = new Set<string>(['advancementHistory', 'mode', 'playState', 'inventory', 'money', 'relikte']);

/** Felder, die ein Steigerungsschritt geändert hat, mit ihrem Wert davor */
function geaenderteFelder(vorher: CharacterState, nachher: CharacterState): Partial<CharacterState> {
  const out: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(vorher), ...Object.keys(nachher)]) as Set<keyof CharacterState>) {
    if (!NICHT_IM_VERLAUF.has(k) && vorher[k] !== nachher[k]) out[k] = vorher[k];
  }
  return out as Partial<CharacterState>;
}

/**
 * Neuer Heldengrad (oder Zusätzliche Splitterpunkte): Der Punkt kommt gleich zum aktuellen Vorrat dazu (GRW S. 88), nicht erst
 * mit „Neue Spielsitzung“. Beim Rückgängigmachen geht er wieder ab. Vor dem ersten Spielen füllt PLAY_RESET den Vorrat.
 */
function mitSplitterpunkten(vorher: CharacterState, nachher: CharacterState): CharacterState {
  if (!nachher.playState?.healthSlots?.length) return nachher;
  const diff = calculateCharacter(nachher).splinterPoints - calculateCharacter(vorher).splinterPoints;
  return diff ? { ...nachher, playState: { ...nachher.playState, splitterPoints: Math.max(0, nachher.playState.splitterPoints + diff) } } : nachher;
}

function characterReducer(
  state: CharacterState,
  action: CharacterAction,
): CharacterState {
  if (action.type === 'UNDO_LAST_ADVANCEMENT') {
    if (!state.advancementHistory || state.advancementHistory.length === 0) {
      return state;
    }
    const [vorher, ...remainingHistory] = state.advancementHistory;
    const { begleiter: begleiterVorher, ...felder } = vorher;
    return mitSplitterpunkten(state, {
      ...state,
      ...felder,
      // Die Steigerung hebt bei Begleitern nur die Stufe der Ressource Kreatur; Schaden und neue Begleiter bleiben
      ...(begleiterVorher ? { begleiter: state.begleiter?.map((b, i) => {
        const alt = begleiterVorher[i];
        return alt && alt.id === b.id && alt.art === b.art ? { ...b, kreatur: alt.kreatur } : b;
      }) } : {}),
      advancementHistory: remainingHistory,
    });
  }

  const newState = kanalisierteZauberOhneBewusstsein(baseCharacterReducer(state, action));

  if (state.mode === 'xp' && ADVANCEMENT_ACTION_TYPES.has(action.type) && newState !== state) {
    const history = state.advancementHistory ?? [];
    return mitSplitterpunkten(state, {
      ...newState,
      advancementHistory: [geaenderteFelder(state, newState), ...history].slice(0, 50),
    });
  }

  return newState;
}

// ---------------------------------------------------------------
// Hydrate state from localStorage
// ---------------------------------------------------------------

function hydrateState(): CharacterState {
  const saved = loadFromLocalStorage();
  if (!saved) {
    // unlesbare Daten nicht überschreiben: der neue Held bekommt ein eigenes Profil
    if (istUnlesbar()) setActiveProfileId(`char_${generateId()}`);
    return DEFAULT_STATE;
  }
  const raw: CharacterState = {
    mode: (saved.mode as AppMode) ?? DEFAULT_STATE.mode,
    xpTotal: (saved.xpTotal as number) ?? DEFAULT_STATE.xpTotal,
    name: (saved.name as string) ?? DEFAULT_STATE.name,
    race: (saved.race as string) ?? DEFAULT_STATE.race,
    moonSign: (saved.moonSign as string) ?? DEFAULT_STATE.moonSign,
    homeRegion: (saved.homeRegion as string) ?? DEFAULT_STATE.homeRegion,
    attrBase: (saved.attrBase as AttrMap) ?? DEFAULT_STATE.attrBase,
    raceBonusAttrs: (saved.raceBonusAttrs as string[]) ?? DEFAULT_STATE.raceBonusAttrs,
    attrIncrements: (saved.attrIncrements as AttrMap) ?? DEFAULT_STATE.attrIncrements,
    skillsBase: (saved.skillsBase as Record<string, number>) ?? DEFAULT_STATE.skillsBase,
    skillsXp: (saved.skillsXp as Record<string, number>) ?? DEFAULT_STATE.skillsXp,
    masteries: (saved.masteries as Record<string, Mastery[]>) ?? DEFAULT_STATE.masteries,
    strengthsList: (saved.strengthsList as ItemEntry[]) ?? DEFAULT_STATE.strengthsList,
    resourcesList: (saved.resourcesList as ItemEntry[]) ?? DEFAULT_STATE.resourcesList,
    weaknessesList: (saved.weaknessesList as ItemEntry[]) ?? DEFAULT_STATE.weaknessesList,
    languagesList: (saved.languagesList as ItemEntry[]) ?? DEFAULT_STATE.languagesList,
    spellsList: (saved.spellsList as Spell[]) ?? DEFAULT_STATE.spellsList,
    playState: {
      ...((saved.playState as PlayState) ?? DEFAULT_STATE.playState),
      dyingLevel: (saved.playState as PlayState)?.dyingLevel ?? 0,
      conditions: ((saved.playState as PlayState)?.conditions as StatusCondition[]) ?? [],
      tempHP: (saved.playState as PlayState)?.tempHP ?? 0,
      tempHPUsed: (saved.playState as PlayState)?.tempHPUsed ?? 0,
      lpModifier: (saved.playState as PlayState)?.lpModifier ?? 0,
    },
    inventory: (saved.inventory as any) ?? DEFAULT_STATE.inventory ?? [],
    money: (saved.money as any) ?? DEFAULT_STATE.money ?? { solare: 0, lunare: 5, telare: 0 },
    advancementLog: ((saved.advancementLog as AdvancementLogEntry[]) ?? []),
    creationFinalized: (saved.creationFinalized as boolean) ?? false,
    ignoreEncumbrance: (saved.ignoreEncumbrance as boolean) ?? false,
    // Claude-Edition: Erschaffung nach Regelwerk, Begleiter und Regel-IDs gingen beim Neuladen verloren
    ...(saved.erschaffung ? { erschaffung: saved.erschaffung as CharacterState['erschaffung'] } : {}),
    ...(Array.isArray(saved.begleiter) ? { begleiter: saved.begleiter as CharacterState['begleiter'] } : {}),
    ...(Array.isArray(saved.relikte) ? { relikte: saved.relikte as CharacterState['relikte'] } : {}),
    ...(saved.regelIds && typeof saved.regelIds === 'object' ? { regelIds: saved.regelIds as CharacterState['regelIds'] } : {}),
    ...(typeof saved.schwaechenHg === 'number' ? { schwaechenHg: saved.schwaechenHg } : {}),
    ...(Array.isArray(saved.systemanpassungen) ? { systemanpassungen: (saved.systemanpassungen as unknown[]).filter((x): x is string => typeof x === 'string') } : {}),
  };
  return referenceCharacterResources(raw);
}

// ---------------------------------------------------------------
// Custom hook
// ---------------------------------------------------------------

export function useCharacterState() {
  const [state, dispatch] = useReducer(characterReducer, undefined, hydrateState);

  // Persist to localStorage on every state change
  useEffect(() => {
    const { advancementHistory: _h, ...stateToSave } = state;
    saveToLocalStorage(mitRegelIds(stateToSave) as unknown as Record<string, unknown>);
  }, [state]);

  // Derselbe Charakter in einem zweiten Tab geändert: der zuletzt speichernde Tab gewinnt, deshalb warnen
  useEffect(() => {
    const beiSpeicherung = (e: StorageEvent) => {
      if (e.key !== speicherSchluessel() || !e.newValue) return;
      toast.error('Dieser Charakter ist auch in einem anderen Tab offen und wurde dort geändert. Bitte nur einen Tab benutzen und diesen neu laden, sonst gehen Änderungen verloren.', { id: 'zweiter_tab', duration: 15000 });
    };
    window.addEventListener('storage', beiSpeicherung);
    return () => window.removeEventListener('storage', beiSpeicherung);
  }, []);

  // Initialize automatic languages if empty
  useEffect(() => {
    if (state.languagesList.length === 0) {
      dispatch({
        type: 'SET_LANGUAGES_LIST',
        payload: [
          {
            name: 'Basargnomisch',
            level: 1,
            source: 'creation',
            desc: 'Handelssprache',
            pointCost: 0,
            isFree: true,
            sourceRef: 'Automatisch',
          },
        ],
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { state, dispatch };
}

