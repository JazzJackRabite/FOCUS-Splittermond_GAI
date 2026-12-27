import { ausweichenZuPferd, fertigkeitZuPferd, gswBeimVorstuermen } from '../regelwerk/beritten';
import { abwehrSr } from '../regelwerk/merkmale';
import { bezahlen, einzahlen, geldInTelare } from '../regelwerk/geld';
import { attributKuerzel } from '../utils/worte';
import type { ProbenErgebnis } from '../regelwerk/proben';
import { tiergestaltLage } from '../regelwerk/tiergestalt';
import { mindestFehlbetrag, waffeImPaket, waffenlosImPaket } from '../regelwerk/ausruestung';
import { beschaedigungsMalus, patzerFolgenText, patzerZustaende, priesterPatzertabelle, type PatzerErgebnis } from '../regelwerk/patzer';
import { sonderlagen } from '../regelwerk/kampflage';
import { abwehrFolgen, abwehrTicksMeisterschaft, schildstoss } from '../regelwerk/spieltisch';
import { ticksFuer, zustandsTicks } from '../regelwerk/tickkosten';
import { useTickKontext } from '../components/play/Ticks';
import { regelIdsErmitteln } from '../regelwerk/ids';
import { KAMPFPOSITION_LIEGEND } from '../regelwerk/zustaende';
import { abwehrBewaffnet, abwehrErfolgsgrade, gelernteMeisterschaften, heilerWerte } from '../regelwerk/meisterschaftswerte';
import { parierBehinderung } from '../regelwerk/spieltisch';
import { aktiveAbwehrRegel, ausweichsprungRegel, defensivEg, type AbwehrAnzeige, type AbwehrOption } from '../regelwerk/abwehr';
import { fokusDurchZustaende, zustandswerte } from '../regelwerk/zustandswerte';
import { alleZustaende, nachPause, ohneNatuerlicheHeilung } from '../regelwerk/zustaende';
import React, { createContext, useContext, useState, useMemo, useEffect, useRef, useCallback, ReactNode } from 'react';
import { getActiveProfileId } from '../hooks/useLocalStorage';
import { toast } from 'react-hot-toast';
import type {
  InventoryItem,
  Money,
  Begleiter,
  CharacterAction,
  PlayState,
  Spell,
  ChanneledSpell,
  StatusCondition,
} from '../types';
import { CharacterContext, useCharacter } from './CharacterContext';
import type { ProbenArt } from '../components/play/Probenart';
import { zustaendeFuerAbzuege } from '../regelwerk/staerkenfelder';
import { aktiverKatalog } from '../regelwerk/bruecke';
import { lpWirkung, wirksameZustaende } from '../regelwerk/zauberwerte';
import { hatGrossmeister } from '../regelwerk/bruecke';
import { generateId } from '../utils/id';

import { isSkillAffectedByBehinderung } from '../utils/conditionModifiers';
import {
  executeSpellDamageRoll,
  getActiveSpellModifiers,
  type ParsedSpellDamage,
} from '../utils/magicRules';
import {
  DiceLog,
  type LogEntry,
  type RollEntry,
  type RestDetailItem,
  type RestLogEntry,
  type ActionLogEntry,
} from '../components/play/DiceLog';
import { RollModal } from '../components/play/RollModal';
import { Kampfhandlung } from '../components/play/Kampfhandlung';
import {
  CastSpellModal,
  type CastSpellSuccessResult,
  type CastSpellFailureResult,
} from '../components/play/CastSpellModal';
import {
  AttackModal,
  type AttackWeaponData,
  type AttackTargetConfig,
  type AttackSuccessResult,
  type AttackFailureResult,
} from '../components/play/AttackModal';
import { grwFertigkeitsattribute, grwFertigkeiten } from '../regelwerk/grwListen';
import { isMeleeWeapon, istNahkampffertigkeit } from '../utils/combatRules';
import { eigeneFigur, nimmZugZurueck, type Figurenzug } from '../features/spielbrett/eigener';

export interface RollModalConfig {
  skillName: string;
  baseValue: number;
  initialSchwierigkeit?: number;
  /** beim Öffnen gewählte Anwendung mit eigenem Ablauf (Reise: Wildnisführung, Lagerbereitung, Gewaltmarsch, Versorgung) */
  anwendung?: string;
  probeOutcomeLabels?: { success: string; failure: string };
  behinderung?: number;
  /** neu aufbauen (Folgeprobe aus einer Auswirkung) */
  schluessel?: string;
  /** Meisterschaft Großmeister in dieser Fertigkeit (Schwelle 4, GRW S. 92) */
  grossmeister?: boolean;
  /** Aktive Abwehr oder Ausweichsprung (GRW S. 163–164): Ergebnis als erhöhter Widerstand bzw. Schadensminderung */
  abwehr?: AbwehrAnzeige;
  /** Fertigkeit der Probe, wenn sie vom angezeigten Namen abweicht (z. B. „Aktive Abwehr: …“) */
  fertigkeit?: string;
  /** Probenart beim Öffnen (z. B. vergleichend beim Befreien aus einer Umklammerung) */
  probenArt?: ProbenArt;
  /** Knopf nach gewonnener vergleichender Probe */
  beiSieg?: { label: string; aktion: () => void };
  /** Ergebnis der Probe an den Aufrufer zurückgeben (Werkstatt, Heilkunde, Gifte …) */
  uebernehmen?: (e: ProbenErgebnis) => void;
  /** feste Dauer im Kampf in Ticks, falls bekannt */
  ticks?: number | null;
  /** Schwerpunkt der Probe bei Gruppierten Fertigkeiten (siehe RollModal) */
  gruppiertSchwerpunkt?: string;
}

export type { AbwehrAnzeige };


/** Gegenstand vor dem Ereignis und wie viele davon verbraucht werden (0 = nur beschädigt) */
interface GepaeckRueckgabe {
  item: InventoryItem; menge: number;
  /** weitere geänderte Felder des Gegenstands, die „Rückgängig“ auf den Stand von `item` setzt */
  felder?: (keyof InventoryItem)[];
}
/** Was ein Ereignis außerhalb des Spielzustands bewegt hat: Gegenstände, Geld, neue Gegenstände, die Figur auf dem Spielbrett */
type Begleitung = GepaeckRueckgabe | { geld: { vorher: Money; nachher: Money } } | { neu: string } | { zug: Figurenzug };

/** Stand vor einem Spiel-Ereignis für „Rückgängig“ */
interface SpielSchnappschuss {
  playState: PlayState;
  protocolHistory: LogEntry[];
  begleiter?: Begleiter['zustand'][];
  gepaeck?: Begleitung[];
}

export interface PlaySessionContextType {
  // Protocol & history
  protocolHistory: LogEntry[];
  setProtocolHistory: React.Dispatch<React.SetStateAction<LogEntry[]>>;
  playHistory: SpielSchnappschuss[];
  pushPlayHistory: (currentPlayState?: PlayState, currentProtocol?: LogEntry[]) => void;
  handleUndoPlay: () => void;
  /** vor einem Ereignis, das einen Gegenstand verbraucht (`menge`) oder beschädigt: Rückgängig stellt ihn wieder her */
  gepaeckSichern: (item: InventoryItem, menge?: number) => void;
  /** vor einem Ereignis, das die eigene Figur auf dem Spielbrett bewegt hat: Rückgängig stellt sie zurück */
  figurSichern?: (zug: Figurenzug) => void;
  /** Zug, der erst nach dem Ereignis kommt (Probe gewürfelt, beim Schließen rückt die Figur): gehört zum letzten Schritt */
  figurAnhaengen?: (zug: Figurenzug) => void;
  /** nimmt das letzte Ereignis zurück, wenn es noch das mit diesem Titel ist (für Knöpfe in Meldungen; die Funktion bleibt gleich) */
  nimmZurueck: (titel: string) => void;
  dispatchWithHistory: (action: CharacterAction) => void;
  logAndDispatch: (
    action: CharacterAction,
    logEntryData?: {
      category: ActionLogEntry['category'];
      title: string;
      description?: string;
      badge?: ActionLogEntry['badge'];
    }
  ) => void;
  handleRecordRoll: (entry: RollEntry) => void;
  /** Protokolleintrag ohne Charakter-Aktion (z. B. Begleiter) */
  logEintrag: (logEntryData: { category: ActionLogEntry['category']; title: string; description?: string; badge?: ActionLogEntry['badge'] }) => void;
  handleQuickRoll: (sides: number, diceCount: number, label: string, modifier?: number) => void;
  handleRollDiceFormula: (formula: string, label: string) => void;

  // Modals management
  rollConfig: RollModalConfig | null;
  setRollConfig: React.Dispatch<React.SetStateAction<RollModalConfig | null>>;
  castSpellTarget: Spell | null;
  setCastSpellTarget: React.Dispatch<React.SetStateAction<Spell | null>>;
  attackTarget: AttackTargetConfig | null;
  setAttackTarget: React.Dispatch<React.SetStateAction<AttackTargetConfig | null>>;

  // Roll triggers
  openRollForAttr: (attrKey: string) => void;
  openRollForSkill: (skill: string) => void;
  openRollForCombat: (skill: string) => void;
  /** Folgeprobe mit vorgegebener Schwierigkeit (Auswirkung einer Probe) */
  openFolgeprobe: (skill: string, schwierigkeit: number) => void;
  /** Probe mit einer Anwendung (Überlandreise) */
  openAnwendung: (skill: string, anwendung: string) => void;
  /** Probe, deren Ergebnis der Aufrufer weiterverwendet (Werkstatt, Heilkunde, Gifte …); `wert`: anderer Basiswert, z. B. mit anderen Attributen */
  openErgebnisProbe: (skill: string, schwierigkeit: number | undefined, onErgebnis: (e: ProbenErgebnis) => void, opt?: { wert?: number; titel?: string; schwerpunkt?: string; /** feste Dauer im Kampf */ ticks?: number | null; ergebnis?: RollModalConfig['probeOutcomeLabels'] }) => void;
  /** Aktive Abwehr bzw. Ausweichsprung: Möglichkeiten nach Ausrüstung und Fertigkeiten (GRW S. 163–164) */
  abwehrOptionen: () => AbwehrOption[];
  openAktiveAbwehr: (o: AbwehrOption, aktuellerWiderstand: number) => void;
  /** Folgen einer Zeile der Patzertabelle anwenden (LP, Zustände, Waffe, Zaubersperre) */
  patzerAnwenden: (e: PatzerErgebnis, waffeId?: string) => void;
  /** Schildstoß mit einem angelegten Schild (GRW S. 161) */
  openSchildstoss: (schildId: string) => void;
  openRollForWeapon: (
    weaponName: string,
    skill: string,
    customBonus?: number,
    weaponData?: Partial<AttackWeaponData>,
    vorgabe?: AttackTargetConfig['vorgabe']
  ) => void;
  /** Handlung im Kampf mit eigenem Fenster (Kennung aus dem Paket: „atemholen“, „loesen“ …; „haltung“, „alle“); null schließt es */
  handlung: string | null;
  oeffneHandlung: (schluessel: string | null) => void;

  // Spell handlers
  handleOpenCastSpell: (spell: Spell) => void;
  handleCastSpellSuccess: (castResult: CastSpellSuccessResult) => void;
  handleCastSpellFailure: (failureResult: CastSpellFailureResult) => void;
  handleCancelChanneledSpell: (spell: ChanneledSpell) => void;
  handleQuickSpellDamageRoll: (spell: Spell, damageInfo: ParsedSpellDamage) => void;

  // Rest handlers
  handleVerschnaufpause: (options?: {
    healAllStun?: boolean;
    stunAmount?: number;
    healAllExhaustedFocus?: boolean;
    exhaustedFocusAmount?: number;
    exhaustReduction?: number;
    removeConditions?: boolean;
  }) => void;
  handleRuhephase: (konAmount: number, wilAmount: number) => void;

  // UI helpers
  spOption: number;
  setSpOption: React.Dispatch<React.SetStateAction<number>>;
  damageAmount: number;
  setDamageAmount: React.Dispatch<React.SetStateAction<number>>;
  focusAmount: number;
  setFocusAmount: React.Dispatch<React.SetStateAction<number>>;
  tempHPInput: number;
  setTempHPInput: React.Dispatch<React.SetStateAction<number>>;
  selectedCondition: string;
  setSelectedCondition: React.Dispatch<React.SetStateAction<string>>;
  conditionLevel: number;
  setConditionLevel: React.Dispatch<React.SetStateAction<number>>;
  conditionNote: string;
  setConditionNote: React.Dispatch<React.SetStateAction<string>>;
}

const PlaySessionContext = createContext<PlaySessionContextType | null>(null);

/** welche Zustände eine Pause aufhebt bzw. um wie viele Stufen senkt (Vergleich vorher/nachher) */
function zustandsAenderung(vorher: StatusCondition[], nachher: StatusCondition[]): { aufgehoben: string[]; gesenkt: { name: string; stufen: number }[] } {
  const aufgehoben: string[] = []; const gesenkt: { name: string; stufen: number }[] = [];
  for (const z of vorher) {
    const n = nachher.find((x) => x.id === z.id);
    if (!n) aufgehoben.push(z.key);
    else if ((n.level ?? 1) < (z.level ?? 1)) gesenkt.push({ name: z.key, stufen: (z.level ?? 1) - (n.level ?? 1) });
  }
  return { aufgehoben, gesenkt };
}

const KEIN_GELD: Money = { solare: 0, lunare: 0, telare: 0 };
/** Betrag dazu (positiv) oder weg (negativ, höchstens alles) */
const geldUm = (m: Money, telare: number): Money => (telare >= 0 ? einzahlen(m, telare) : bezahlen(m, Math.min(-telare, geldInTelare(m))) ?? m);

/** Aktionen am Spielzustand, die kein eigener Schritt sind: Rücknahme selbst, Angleichen der LP-Leiste, neuer Spielzustand */
const OHNE_VERLAUF = new Set<CharacterAction['type']>(['PLAY_SET_STATE', 'PLAY_LP_ANPASSEN', 'PLAY_RESET']);

/** `ohneProtokoll`: Spielbrett oder Kartograph ist offen, das Protokoll des Helden gehört nicht dorthin */
export const PlaySessionProvider: React.FC<{ children: ReactNode; ohneProtokoll?: boolean }> = ({ children, ohneProtokoll }) => {
  const held = useCharacter();
  const { state, dispatch, calc } = held;
  const { playState, mode } = state;
  const {
    maxLP,
    maxFO,
    currentWoundPenalty,
    zauberWundabzug,
    currentHealthLevelName,
    currentAttributes,
    getSkillTotal,
    getSkillValue,
    getAttackValue,
    splinterPoints: maxSplitter,
    totalHandicap,
  } = calc;

  const { focus, splitterPoints, conditions = [] } = playState;
  const tickKx = useTickKontext();
  // In Tiergestalt gelten die Lebenspunkte des Tieres (GRW S. 218)
  const healthSlots = tiergestaltLage(playState.tiergestalt)?.felder ?? playState.healthSlots;

  // State
  const [protocolHistory, setProtocolHistory] = useState<LogEntry[]>([]);
  const [playHistory, setPlayHistory] = useState<SpielSchnappschuss[]>([]);
  // Gegenstände, die das laufende Spiel-Ereignis verbraucht oder beschädigt (siehe gepaeckSichern)
  const gepaeckVormerkung = useRef<Begleitung[]>([]);
  /** ob im laufenden Ereignis schon ein Stand gesichert wurde */
  const gesichert = useRef(false);
  // Protokoll und Rückgängig gehören zum geladenen Charakter: beim Wechsel leeren,
  // sonst schriebe „Rückgängig“ den Spielstand des vorigen Charakters in den neuen.
  const profilId = getActiveProfileId();
  const vorigesProfil = useRef(profilId);
  useEffect(() => {
    if (vorigesProfil.current === profilId) return;
    vorigesProfil.current = profilId;
    setPlayHistory([]);
    setProtocolHistory([]);
    // offene Proben-, Zauber- und Angriffsdialoge gehören ebenfalls zum vorigen Charakter
    setRollConfig(null);
    setCastSpellTarget(null);
    setAttackTarget(null);
    setHandlung(null);
  }, [profilId]);
  const [rollConfig, setRollConfig] = useState<RollModalConfig | null>(null);
  const [castSpellTarget, setCastSpellTarget] = useState<Spell | null>(null);
  const [attackTarget, setAttackTarget] = useState<AttackTargetConfig | null>(null);
  const [handlung, setHandlung] = useState<string | null>(null);
  // Werte für Zusatzschaden aus Manövern (Stärke, Intuition, Geschwindigkeit)
  const angreiferWerte = useMemo(
    () => ({ STA: currentAttributes.STA ?? 0, INT: currentAttributes.INT ?? 0, GSW: gswBeimVorstuermen(state.playState?.beritten) ?? calc.derived?.GSW ?? 0 }),
    [currentAttributes.STA, currentAttributes.INT, calc.derived?.GSW, state.playState?.beritten]
  );
  const [spOption, setSpOption] = useState(0);

  const [selectedCondition, setSelectedCondition] = useState(() => alleZustaende()[0]);
  const [conditionLevel, setConditionLevel] = useState(1);
  const [conditionNote, setConditionNote] = useState('');
  const [damageAmount, setDamageAmount] = useState(1);
  const [focusAmount, setFocusAmount] = useState(1);
  const [tempHPInput, setTempHPInput] = useState(1);

  const pushPlayHistory = (currentPlayState: PlayState = playState, currentProtocol: LogEntry[] = protocolHistory) => {
    // Spielzustand der Begleiter mitsichern, damit Rückgängig auch Schaden, Heilung und Rast der Begleiter zurücknimmt
    const begleiter = (state.begleiter ?? []).map((b) => b.zustand);
    const gepaeck = gepaeckVormerkung.current;
    gesichert.current = true;
    queueMicrotask(() => { gesichert.current = false; });
    setPlayHistory((prev) => {
      // Ein Ereignis aus mehreren Teilen (Schaden mit Zustand, Fehlschlag mit Patzerfolge) ist ein Schritt: derselbe Stand
      // davor wird nur einmal gesichert, sonst bliebe das zweite „Rückgängig“ ohne Wirkung
      const oben = prev[0];
      if (oben && oben.playState === currentPlayState && oben.protocolHistory === currentProtocol
        && (oben.begleiter ?? []).length === begleiter.length && begleiter.every((z, i) => z === oben.begleiter?.[i])) {
        const neu = gepaeck.filter((g) => !oben.gepaeck?.includes(g));
        return neu.length ? [{ ...oben, gepaeck: [...(oben.gepaeck ?? []), ...neu] }, ...prev.slice(1)] : prev;
      }
      return [{ playState: currentPlayState, protocolHistory: currentProtocol, begleiter, ...(gepaeck.length ? { gepaeck } : {}) }, ...prev].slice(0, 50);
    });
  };

  /**
   * Vor einem Spiel-Ereignis aufrufen, das einen Gegenstand verbraucht (`menge`) oder beschädigt: „Rückgängig“ legt ihn
   * dann zurück ins Gepäck. Gilt nur für Schritte, die im selben Augenblick gesichert werden.
   */
  const vormerken = (...was: Begleitung[]) => {
    gepaeckVormerkung.current = [...gepaeckVormerkung.current, ...was];
    queueMicrotask(() => { gepaeckVormerkung.current = []; });
  };
  const gepaeckSichern = (item: InventoryItem, menge = 0) => vormerken({ item, menge });
  const figurSichern = (zug: Figurenzug) => vormerken({ zug });
  const figurAnhaengen = (zug: Figurenzug) => setPlayHistory(([oben, ...rest]) => (oben ? [{ ...oben, gepaeck: [...(oben.gepaeck ?? []), { zug }] }, ...rest] : []));

  const handleUndoPlay = () => {
    if (playHistory.length === 0) return;
    const [lastSnapshot, ...remaining] = playHistory;
    setPlayHistory(remaining);
    dispatch({ type: 'PLAY_SET_STATE', payload: lastSnapshot.playState });
    if (lastSnapshot.begleiter && lastSnapshot.begleiter.length === (state.begleiter ?? []).length) {
      dispatch({ type: 'BEGLEITER_ZUSTAENDE_SETZEN', payload: lastSnapshot.begleiter.map((zustand, index) => ({ index, zustand })) });
    }
    let geld = state.money ?? KEIN_GELD;
    for (const x of [...(lastSnapshot.gepaeck ?? [])].reverse()) {
      if ('geld' in x) {
        // unberührt: genau die Münzen von vorher; sonst nur der Betrag des Ereignisses
        geld = geldInTelare(geld) === geldInTelare(x.geld.nachher) ? x.geld.vorher : geldUm(geld, geldInTelare(x.geld.vorher) - geldInTelare(x.geld.nachher));
        dispatch({ type: 'SET_MONEY', payload: geld });
        continue;
      }
      if ('neu' in x) { dispatch({ type: 'REMOVE_INVENTORY_ITEM', payload: { id: x.neu } }); continue; }
      // steht sie inzwischen woanders, bleibt sie dort
      if ('zug' in x) { nimmZugZurueck(x.zug); continue; }
      const { item, menge, felder } = x;
      const da = (state.inventory ?? []).find((i) => i.id === item.id);
      if (da) dispatch({ type: 'UPDATE_INVENTORY_ITEM', payload: { id: item.id, updates: { ...Object.fromEntries((felder ?? []).map((f) => [f, item[f]])), quantity: (da.quantity ?? 1) + menge, beschaedigung: item.beschaedigung } } });
      else if (menge > 0) dispatch({ type: 'ADD_INVENTORY_ITEM', payload: { ...item, quantity: menge } });
    }
    setProtocolHistory(lastSnapshot.protocolHistory);
    toast.success('Letztes Spiel-Ereignis rückgängig gemacht');
  };

  const letztes = useRef<{ titel?: string; undo: () => void }>({ undo: handleUndoPlay });
  const oben = protocolHistory[0];
  // Schritte ohne Protokolleintrag (z. B. Licht umgestellt) liegen über dem Eintrag: dann ist er nicht mehr der letzte
  const eintragZuletzt = playHistory[0]?.protocolHistory !== protocolHistory;
  letztes.current = { titel: eintragZuletzt && oben && 'title' in oben ? oben.title : undefined, undo: handleUndoPlay };

  /**
   * Jede Änderung am Spielzustand lässt sich zurücknehmen: Was eine Ansicht darunter ohne eigenen Verlaufsschritt auslöst
   * („Neuer Tag“, Umgebung, Splittergaben, Tiergestalt …), wird hier gesichert. Derselbe Stand davor zählt nur einmal.
   */
  const mitVerlauf = useRef<(a: CharacterAction) => void>(dispatch);
  const geldStand = useRef<Money | null>(null);
  mitVerlauf.current = (a) => {
    if (a.type.startsWith('PLAY_') && !OHNE_VERLAUF.has(a.type)) pushPlayHistory();
    else if (a.type === 'SET_MONEY' || a.type === 'ADD_INVENTORY_ITEM' || a.type === 'UPDATE_INVENTORY_ITEM' || a.type === 'REMOVE_INVENTORY_ITEM') {
      // Geld und Gegenstände gehören zum Schritt, wenn sich im selben Augenblick auch der Spielzustand ändert (Projekt, Reserven)
      if (a.type === 'SET_MONEY') {
        const vorher = geldStand.current ?? state.money ?? KEIN_GELD; const nachher = { ...vorher, ...a.payload };
        geldStand.current = nachher; queueMicrotask(() => { geldStand.current = null; });
        vormerken({ geld: { vorher, nachher } });
      } else if (a.type === 'ADD_INVENTORY_ITEM') vormerken({ neu: a.payload.id });
      else {
        const { id } = a.payload; const item = (state.inventory ?? []).find((i) => i.id === id);
        if (item && !gepaeckVormerkung.current.some((x) => 'item' in x && x.item.id === id)) {
          const updates = a.type === 'UPDATE_INVENTORY_ITEM' ? a.payload.updates : null; const menge = item.quantity ?? 1;
          vormerken({ item, menge: updates ? menge - (updates.quantity ?? menge) : menge, felder: updates ? (Object.keys(updates) as (keyof InventoryItem)[]).filter((f) => f !== 'quantity') : undefined });
        }
      }
      if (gesichert.current) pushPlayHistory();
    }
    dispatch(a);
  };
  const dispatchMitVerlauf = useCallback((a: CharacterAction) => mitVerlauf.current(a), []);
  const heldMitVerlauf = useMemo(() => ({ ...held, dispatch: dispatchMitVerlauf }), [held, dispatchMitVerlauf]);
  const nimmZurueck = useCallback((titel: string) => {
    if (letztes.current.titel === titel) letztes.current.undo();
    else toast('Inzwischen ist mehr passiert. „Rückgängig“ im Reiter Spielen nimmt die Schritte einzeln zurück.');
  }, []);

  const dispatchWithHistory = (action: CharacterAction) => {
    pushPlayHistory();
    dispatch(action);
  };

  const logAndDispatch = (
    action: CharacterAction,
    logEntryData?: {
      category: ActionLogEntry['category'];
      title: string;
      description?: string;
      badge?: ActionLogEntry['badge'];
    }
  ) => {
    pushPlayHistory();
    dispatch(action);
    if (logEntryData) {
      const newEntry: ActionLogEntry = {
        type: 'action',
        id: generateId(),
        timestamp: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        ...logEntryData,
      };
      setProtocolHistory((prev) => [newEntry, ...prev]);
    }
  };

  const logEintrag: PlaySessionContextType['logEintrag'] = (logEntryData) => {
    pushPlayHistory();
    const newEntry: ActionLogEntry = {
      type: 'action',
      id: generateId(),
      timestamp: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      ...logEntryData,
    };
    setProtocolHistory((prev) => [newEntry, ...prev]);
  };

  const handleRecordRoll = (entry: RollEntry) => {
    pushPlayHistory();
    setProtocolHistory((prev) => [entry, ...prev]);
  };

  const handleQuickRoll = (sides: number, diceCount: number, label: string, modifier: number = 0) => {
    pushPlayHistory();
    const dice: number[] = [];
    for (let i = 0; i < diceCount; i++) {
      dice.push(Math.floor(Math.random() * sides) + 1);
    }
    const sum = dice.reduce((a, b) => a + b, 0);
    const finalTotal = sum + modifier;
    const fullLabel = modifier !== 0 ? `${label} (${modifier > 0 ? `+${modifier}` : modifier})` : label;
    const entry: RollEntry = {
      id: generateId(),
      type: 'roll',
      timestamp: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      label: fullLabel,
      d10s: dice,
      baseVal: 0,
      modifier: modifier,
      total: finalTotal,
      isTriumph: sides === 10 && diceCount === 2 && dice[0] === 10 && dice[1] === 10,
      isPatzer: sides === 10 && diceCount === 2 && dice[0] === 1 && dice[1] === 1,
    };
    setProtocolHistory((prev) => [entry, ...prev]);
  };

  const handleRollDiceFormula = (formula: string, label: string) => {
    pushPlayHistory();
    const cleanFormula = formula.trim().replace(/\s+/g, '').toUpperCase();
    // Unterstützt z. B. 1W6, 2W10+5, 1W6-2 sowie kombinierte Zusätze wie 1W6+1+2
    const match = cleanFormula.match(/^(\d*)W(\d+)((?:[+-]\d+)*)$/i);
    if (!match) {
      toast.error(`Ungültige Würfelformel: ${formula}`);
      return;
    }
    const count = parseInt(match[1] || '1', 10);
    const sides = parseInt(match[2], 10);
    const modString = match[3] || '';

    let mod = 0;
    if (modString) {
      const parts = modString.match(/([+-]\d+)/g);
      if (parts) {
        for (const p of parts) {
          mod += parseInt(p, 10);
        }
      }
    }

    const dice: number[] = [];
    for (let i = 0; i < count; i++) {
      dice.push(Math.floor(Math.random() * sides) + 1);
    }
    const sum = dice.reduce((a, b) => a + b, 0);
    const total = sum + mod;
    const isTriumph = count === 2 && sides === 10 && dice[0] === 10 && dice[1] === 10;
    const isPatzer = count === 2 && sides === 10 && dice[0] === 1 && dice[1] === 1;

    const normalizedFormula = `${count}W${sides}${mod !== 0 ? (mod > 0 ? `+${mod}` : `${mod}`) : ''}`;

    const entry: RollEntry = {
      id: generateId(),
      type: 'roll',
      timestamp: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      label: `${label} (${normalizedFormula})`,
      d10s: dice,
      baseVal: 0,
      modifier: mod,
      total: total,
      outcome: `[${dice.join(', ')}]${mod !== 0 ? (mod > 0 ? ` + ${mod}` : ` - ${Math.abs(mod)}`) : ''} = ${total}`,
      isTriumph,
      isPatzer,
    };
    setProtocolHistory((prev) => [entry, ...prev]);
    toast.success(`${label}: ${total} (${normalizedFormula} [${dice.join(', ')}])`);
  };

  // Roll helpers
  const openRollForAttr = (attrKey: string) => {
    const val = currentAttributes[attrKey] ?? 0;
    setRollConfig({ schluessel: generateId(),
      skillName: `${attributKuerzel(attrKey)} (Attribut)`,
      baseValue: val,
    });
  };

  const openRollForSkill = (skill: string) => {
    const total = getSkillTotal(skill);
    if (total === null) return;
    const isAffected = isSkillAffectedByBehinderung(skill);
    const beh = isAffected ? (totalHandicap ?? 0) : 0;
    setRollConfig({ schluessel: generateId(), skillName: skill, baseValue: total, behinderung: beh, grossmeister: hatGrossmeister(state.masteries, skill) });
  };

  // Folgeprobe aus der Auswirkung einer Probe (GRW S. 106–139): neue Probe mit vorgegebener Schwierigkeit
  const openFolgeprobe = (skill: string, schwierigkeit: number) => {
    const total = getSkillTotal(skill);
    if (total === null) return;
    const beh = isSkillAffectedByBehinderung(skill) ? (totalHandicap ?? 0) : 0;
    setRollConfig({ skillName: skill, baseValue: total, initialSchwierigkeit: schwierigkeit, behinderung: beh, grossmeister: hatGrossmeister(state.masteries, skill), schluessel: generateId() });
  };

  // Probe mit allen Modifikatoren im Würfeldialog; das Ergebnis geht an den Aufrufer zurück
  const openErgebnisProbe: PlaySessionContextType['openErgebnisProbe'] = (skill, schwierigkeit, onErgebnis, opt = {}) => {
    const total = opt.wert ?? getSkillTotal(skill);
    if (total === null) return;
    const beh = isSkillAffectedByBehinderung(skill) ? (totalHandicap ?? 0) : 0;
    setRollConfig({ skillName: opt.titel ?? skill, ...(opt.titel ? { fertigkeit: skill } : {}), baseValue: total, initialSchwierigkeit: schwierigkeit, behinderung: beh,
      grossmeister: hatGrossmeister(state.masteries, skill), uebernehmen: onErgebnis, gruppiertSchwerpunkt: opt.schwerpunkt ?? '', ...(opt.ticks !== undefined ? { ticks: opt.ticks } : {}), probeOutcomeLabels: opt.ergebnis, schluessel: generateId() });
  };

  const openAnwendung = (skill: string, anwendung: string) => {
    const total = getSkillTotal(skill);
    if (total === null) return;
    const beh = isSkillAffectedByBehinderung(skill) ? (totalHandicap ?? 0) : 0;
    setRollConfig({ skillName: skill, baseValue: total, anwendung, behinderung: beh, grossmeister: hatGrossmeister(state.masteries, skill), schluessel: generateId() });
  };

  const openRollForCombat = (skill: string) => {
    const val = getSkillValue(skill);
    const attrs = grwFertigkeitsattribute()[skill];
    const total = attrs
      ? val + (currentAttributes[attrs[0]] ?? 0) + (currentAttributes[attrs[1]] ?? 0)
      : val;
    setRollConfig({ schluessel: generateId(), skillName: skill, baseValue: total, grossmeister: hatGrossmeister(state.masteries, skill) });
  };

  // Aktive Abwehr (GRW S. 163–164): Ausweichen, Parieren mit einer Nahkampfwaffe, Schild (beliebige Nahkampffertigkeit, Attribute aus dem Paket);
  // gegen Fernkampf und Zauber nur Ausweichen und Schild; KW und GW mit den Fertigkeiten aus dem Paket; Ausweichsprung mindert Schaden.
  const abwehrOptionen = (): AbwehrOption[] => {
    const r = aktiveAbwehrRegel();
    const sp = ausweichsprungRegel();
    if (!r) return [];
    const raus: AbwehrOption[] = [];
    const gelernt = gelernteMeisterschaften(state);
    const ausweichen = getSkillTotal(r.ausweichen);
    if (ausweichen !== null) {
      // Antäuschen (GRW S. 101): Erfolgsgrade dazu, solange die angelegte Ausrüstung selbst die Grenze einhält
      const an = (state.inventory || []).filter((i) => i.equipped && (i.type === 'armor' || i.type === 'shield' || i.handicap || i.tickModifier || (i.type === 'weapon' && i.falscheHand && parierBehinderung(i.attributes) > 0)));
      const ae = abwehrErfolgsgrade(gelernt, 'ausweichen', { angelegt: an.length > 0,
        behinderung: an.reduce((s, i) => s + (Number(i.handicap) || 0) + (i.type === 'weapon' ? parierBehinderung(i.attributes) : 0), 0),
        ticks: an.reduce((s, i) => s + (Number(i.tickModifier) || 0), 0) });
      const zp = state.playState.beritten ? ausweichenZuPferd(gelernt) : null;
      const o = { label: `Ausweichen (${r.ausweichen})${zp?.springtAb ? ' – springt vom Reittier, liegt danach' : ''}`, fertigkeit: r.ausweichen, wert: ausweichen, defensivEg: ae.eg, ...(ae.quelle ? { egQuelle: ae.quelle } : {}) };
      raus.push({ id: 'nah-ausweichen', gegen: 'nahkampf', ...o });
      raus.push({ id: 'fern-ausweichen', gegen: 'fernkampf', ...o });
    }
    // im Sattel mit der passenden Meisterschaft: Abwehr mit Tierführung (Bestienmeister S. 37)
    const reiter = state.playState.beritten ? fertigkeitZuPferd(gelernt, 'abwehr_mit') : null, reiterWert = reiter ? getSkillTotal(reiter.fertigkeit) : null;
    if (reiter && reiterWert !== null) for (const gegen of ['nahkampf', 'fernkampf'] as const)
      raus.push({ id: `${gegen === 'nahkampf' ? 'nah' : 'fern'}-reiter`, gegen, label: `${reiter.fertigkeit} (${reiter.quelle})`, fertigkeit: reiter.fertigkeit, wert: reiterWert, defensivEg: 0 });
    const inv = (state.inventory || []).filter((i) => i.equipped);
    for (const w of inv.filter((i) => i.type === 'weapon' && i.weaponSkill && isMeleeWeapon(i.weaponSkill, i.category))) {
      // beschädigt (Patzertabelle): angeschlagen mit Malus, demoliert unbrauchbar (GRW S. 172)
      const schaden = beschaedigungsMalus(w.beschaedigung);
      if (schaden === null) continue;
      const waffe = waffeImPaket(w);
      const fehl = mindestFehlbetrag(waffe?.mindestattribute, currentAttributes as unknown as Record<string, number>);
      raus.push({ id: `nah-${w.id}`, gegen: 'nahkampf', label: `${w.name} (${w.weaponSkill})${schaden ? `, angeschlagen −${schaden}` : ''}`, fertigkeit: w.weaponSkill!,
        wert: getAttackValue(w.weaponSkill!, waffe?.kampfAttribute ?? []) - fehl - schaden, defensivEg: defensivEg(w.attributes) });
    }
    // waffenlos mit Handgemenge (GRW S. 138): nur gegen unbewaffnete Angriffe, mit Block (S. 96) auch gegen bewaffnete
    if (r.waffenlos) {
      const block = abwehrBewaffnet(gelernt);
      raus.push({ id: 'nah-waffenlos', gegen: 'nahkampf', label: `${r.waffenlos.name} (${r.waffenlos.fertigkeit})${block ? '' : ' – nur gegen unbewaffnete Angriffe'}`, fertigkeit: r.waffenlos.fertigkeit,
        wert: getAttackValue(r.waffenlos.fertigkeit, r.waffenlos.attribute), defensivEg: 0 });
    }
    const schilde = inv.filter((i) => i.type === 'shield' && beschaedigungsMalus(i.beschaedigung) !== null);
    if (schilde.length && r.schildAttribute.length) {
      // beliebige Nahkampffertigkeit: die mit den meisten Punkten
      const nah = grwFertigkeiten().kampf.filter((f) => isMeleeWeapon(f));
      // bei gleich vielen Punkten die mit Großmeister (zusätzlicher W10, GRW S. 92)
      const beste = nah.reduce<{ f: string; p: number } | null>((b, f) => { const p = getSkillValue(f) + (hatGrossmeister(state.masteries, f) ? 0.5 : 0); return !b || p > b.p ? { f, p } : b; }, null);
      if (beste) {
        for (const sc of schilde) {
          const wert = getAttackValue(beste.f, r.schildAttribute) - (beschaedigungsMalus(sc.beschaedigung) ?? 0);
          const sr = abwehrSr(sc.attributes);
          const o = { fertigkeit: beste.f, wert, defensivEg: defensivEg(sc.attributes), ...(sr ? { sr } : {}) };
          raus.push({ id: `nah-${sc.id}`, gegen: 'nahkampf', label: `${sc.name} (${beste.f}, ${r.schildAttribute.join(' + ')})`, schild: true, ...o });
          raus.push({ id: `fern-${sc.id}`, gegen: 'fernkampf', label: `${sc.name} (${beste.f}, ${r.schildAttribute.join(' + ')})`, schild: true, ...o });
        }
      }
    }
    const kw = getSkillTotal(r.kw); const gw = getSkillTotal(r.gw);
    if (kw !== null) raus.push({ id: 'kw', gegen: 'kw', label: r.kw, fertigkeit: r.kw, wert: kw, defensivEg: 0 });
    if (gw !== null) raus.push({ id: 'gw', gegen: 'gw', label: r.gw, fertigkeit: r.gw, wert: gw, defensivEg: 0 });
    const spw = sp ? getSkillTotal(sp.fertigkeit) : null;
    if (sp && spw !== null) raus.push({ id: 'flaechenschaden', gegen: 'flaechenschaden', label: `Ausweichsprung (${sp.fertigkeit})`, fertigkeit: sp.fertigkeit, wert: spw, defensivEg: 0 });
    return raus;
  };

  const openAktiveAbwehr = (o: AbwehrOption, aktuellerWiderstand: number) => {
    const r = aktiveAbwehrRegel();
    if (!r) return;
    const sp = ausweichsprungRegel();
    const sprung = o.gegen === 'flaechenschaden' && sp;
    const beh = isSkillAffectedByBehinderung(o.fertigkeit) ? (totalHandicap ?? 0) : 0;
    setRollConfig({ schluessel: generateId(),
      skillName: sprung ? o.label : `Aktive Abwehr: ${o.label}`,
      fertigkeit: o.fertigkeit,
      baseValue: o.wert,
      initialSchwierigkeit: sprung ? sp.schwierigkeit : r.schwierigkeit,
      behinderung: beh,
      grossmeister: hatGrossmeister(state.masteries, o.fertigkeit),
      ...(sprung ? { ticks: ticksFuer('Ausweichsprung', tickKx) } : {}),
      abwehr: sprung
        ? { widerstand: 'Schaden', wert: 0, defensivEg: 0, bonusBeiGelingen: sp.minderungBeiGelingen, bonusJeEg: sp.minderungJeEg, quelle: sp.quelle }
        : { widerstand: o.gegen === 'kw' ? 'KW' : o.gegen === 'gw' ? 'GW' : 'VTD', wert: aktuellerWiderstand, defensivEg: o.defensivEg, ...(o.egQuelle ? { egQuelle: o.egQuelle } : {}), ...(o.sr ? { sr: o.sr } : {}),
            bonusBeiGelingen: r.bonusBeiGelingen, bonusJeEg: r.bonusJeEg, quelle: r.quelle,
            // Ergebnisse und Dauer der Aktiven Abwehr (GRW S. 138; Schnelle Schildabwehr S. 137)
            fertigkeit: o.fertigkeit, nahkampf: istNahkampffertigkeit(o.fertigkeit), ausweichen: o.fertigkeit === r.ausweichen,
            ticks: (() => {
              const f = abwehrFolgen(); if (!f) return undefined;
              const k = aktiverKatalog();
              const m = k ? abwehrTicksMeisterschaft(Object.values(regelIdsErmitteln(k, state).meisterschaften), !!o.schild) : null;
              // Benommen verlangsamt jede Handlung (GRW S. 168, Paketfeld handlungen_ticks_je_stufe)
              const b = zustandsTicks(state.playState.conditions, k);
              const basis = m ? { wert: m.ticks, quelle: m.quelle } : { wert: f.ticks, quelle: f.quelle };
              return b ? { ...basis, zusatz: b, quelle: `${basis.quelle}; Benommen +${b}` } : basis;
            })() },
    });
  };

  const openRollForWeapon = (
    weaponName: string,
    skill: string,
    customBonus: number = 0,
    weaponData?: Partial<AttackWeaponData>,
    vorgabe?: AttackTargetConfig['vorgabe']
  ) => {
    const characterWeapons = (state.inventory || []).filter((item) => item.type === 'weapon');
    const foundWeapon = characterWeapons.find((w) => w.name === weaponName);
    // Angriffswert: Punkte der Kampffertigkeit + die Attribute der Waffe aus dem Paket (GRW S. 185)
    const waffe = skill === 'Handgemenge' && weaponName === 'Waffenlos' ? waffenlosImPaket() : waffeImPaket(foundWeapon ?? { id: weaponData?.id, name: weaponName, weaponSkill: skill });
    // Mindestattribute der Waffe nicht erreicht: Fehlbetrag vom Angriff ab, auf die WGS auf (GRW S. 186)
    const mindestFehl = mindestFehlbetrag(waffe?.mindestattribute, currentAttributes as unknown as Record<string, number>);
    // Beschädigte Waffe (Patzertabelle, GRW S. 172): angeschlagen gibt einen Malus, demoliert ist unbrauchbar
    const schadenMalus = beschaedigungsMalus(foundWeapon?.beschaedigung);
    if (schadenMalus === null) {
      toast.error(`${weaponName} ist demoliert und kann nicht mehr verwendet werden.`);
      return;
    }
    const totalVal = getAttackValue(skill, waffe?.kampfAttribute ?? []) - mindestFehl - schadenMalus;

    const payload: AttackWeaponData = {
      id: foundWeapon?.id,
      name: weaponName,
      weaponSkill: skill,
      damage: foundWeapon?.damage || weaponData?.damage || '1W6',
      wgs: foundWeapon?.wgs || weaponData?.wgs || (skill === 'Handgemenge' ? 5 : 7),
      range: foundWeapon?.range || weaponData?.range || (skill === 'Schusswaffen' || skill === 'Wurfwaffen' ? 'Fernkampf' : 'Nahkampf'),
      attributes: foundWeapon?.attributes || weaponData?.attributes || '',
      category: foundWeapon?.category || weaponData?.category || '',
      equipped: foundWeapon?.equipped ?? true,
      ...weaponData,
    };
    if (mindestFehl > 0) payload.wgs = (Number(payload.wgs) || 0) + mindestFehl;

    setAttackTarget({
      weapon: payload,
      skillName: skill,
      skillTotal: totalVal,
      fertigkeitspunkte: getSkillValue(skill),
      customBonus,
      grossmeister: hatGrossmeister(state.masteries, skill),
      ...(vorgabe ? { vorgabe } : {}),
    });
  };

  // Schildstoß (GRW S. 161): Punkte der besten Nahkampffertigkeit + Attribute aus dem Paket, Schaden und Dauer aus dem Paket,
  // nur freie Manöver; WGS wie mit der falschen Hand, außer mit den Meisterschaften aus dem Paket
  const openSchildstoss = (schildId: string) => {
    const r = schildstoss();
    const sc = (state.inventory || []).find((i) => i.id === schildId && i.type === 'shield');
    if (!r || !sc) return;
    const malus = beschaedigungsMalus(sc.beschaedigung);
    if (malus === null) { toast.error(`${sc.name} ist demoliert und kann nicht mehr verwendet werden.`); return; }
    const nah = grwFertigkeiten().kampf.filter((f) => isMeleeWeapon(f));
    const beste = nah.reduce<{ f: string; p: number } | null>((b, f) => { const p = getSkillValue(f); return !b || p > b.p ? { f, p } : b; }, null);
    if (!beste) return;
    const k = aktiverKatalog();
    const ids = k ? Object.values(regelIdsErmitteln(k, state).meisterschaften) : [];
    const fh = r.falscheHand && !r.ohneFalscheHandMit.some((m) => ids.includes(m)) ? (sonderlagen().falscheHand?.wgs ?? 0) : 0;
    setAttackTarget({
      weapon: { id: sc.id, name: `Schildstoß (${sc.name})`, weaponSkill: beste.f, damage: r.schaden, wgs: r.ticks + fh, range: 'Nahkampf', attributes: '', category: '', equipped: true },
      skillName: beste.f,
      skillTotal: getAttackValue(beste.f, r.attribute) - malus,
      fertigkeitspunkte: beste.p,
      grossmeister: hatGrossmeister(state.masteries, beste.f),
      nurFreieManoever: `Schildstoß (${r.quelle})${fh ? `, falsche Hand +${fh} Ticks` : ''}`,
    });
  };

  /** Nach jedem Angriff: Benommen durch die eigene Waffe; dann schließen oder den weiteren Angriff des Manövers öffnen */
  const angriffBeenden = (r: Pick<AttackSuccessResult, 'benommen' | 'weiter'>) => {
    const zustand = r.benommen ? aktiverKatalog()?.get('grw:zustand:benommen')?.name : undefined;
    if (r.benommen && zustand) logAndDispatch(
      { type: 'PLAY_ADD_CONDITION', payload: { id: generateId(), key: zustand, level: r.benommen.stufe, note: r.benommen.quelle } },
      { category: 'condition', title: `${zustand} ${r.benommen.stufe} durch die eigene Waffe`, description: r.benommen.quelle, badge: { text: zustand, variant: 'warning' } });
    setAttackTarget((t) => (t && r.weiter ? { ...t, vorgabe: undefined, folge: r.weiter } : null));
  };

  const handleAttackSuccess = (result: AttackSuccessResult) => {
    const dmgText = result.damageRoll
      ? ` · ${result.damageRoll.netDamage} ${result.damageRoll.damageType} (${result.damageRoll.breakdownText})`
      : '';
    const condText = result.damageRoll?.appliedConditions && result.damageRoll.appliedConditions.length > 0
      ? ` · Effekte: ${result.damageRoll.appliedConditions.join(', ')}`
      : '';

    logAndDispatch(
      { type: 'PLAY_FELDER', payload: {} }, // nur der Protokolleintrag
      {
        category: 'combat',
        title: result.hilfe ? `Hilfsangriff getroffen: ${result.weapon.name} · ${result.hilfe}` : `Angriff getroffen: ${result.weapon.name} (${result.eg} EG)${result.damageRoll ? ` · ${result.damageRoll.netDamage} Schaden` : ''}`,
        description: `Manöver: ${result.maneuver.name} · Wurf: ${result.totalRoll} vs. VTD ${result.targetVTD} (${result.eg} EG erzielt)${dmgText}${condText}${result.notes ? ` · Ziel: ${result.notes}` : ''}`,
        badge: {
          text: result.damageRoll ? `${result.damageRoll.netDamage} Schaden · ${result.eg} EG` : `${result.eg} EG`,
          variant: result.damageRoll ? 'danger' : 'success',
        },
      }
    );
    // Streiftreffer: Betäubungsschaden für den Angreifer statt Schadensabzug (GRW S. 161)
    if (result.streiftrefferBetaeubung > 0) {
      logAndDispatch(
        { type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'exhausted', amount: result.streiftrefferBetaeubung, maxLP } },
        {
          category: 'damage',
          title: `Streiftreffer: ${result.streiftrefferBetaeubung} Betäubungsschaden`,
          description: `${result.streiftrefferBetaeubung} Betäubungsschaden für die angesagten Manöver erlitten (GRW S. 161)`,
          badge: { text: `-${result.streiftrefferBetaeubung} LP`, variant: 'warning' },
        }
      );
    }
    angriffBeenden(result);
  };

  /**
   * Folgen eines Wurfs auf eine Patzertabelle anwenden (GRW S. 172, 199–200): Lebenspunkte, Zustände, Kampfposition
   * Liegend, Beschädigung der Waffe (angeschlagen → demoliert), Zaubersperre bis zur Ruhephase. Ticks nur im Protokoll.
   */
  // Stärke für die Patzertabelle der Priester (Name aus dem Paket)
  const priesterTabelle = priesterPatzertabelle();
  const hatPriesterStaerke = !!priesterTabelle && (state.strengthsList || []).some((st) => st.name === priesterTabelle.staerke);

  // mit einer eigenen Figur auf dem Rad stehen die Ticks beim Häkchen des Fensters
  const figurAufRad = () => { const f = eigeneFigur(); return !!f && f.ort !== 'vorrat'; };

  const patzerAnwenden = (e: PatzerErgebnis, waffeId?: string) => {
    if (e.ohneFolgen) return;
    const f = e.zeile.folgen ?? {};
    const acts: CharacterAction[] = [];
    if (e.lp) acts.push({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', amount: e.lp, maxLP } });
    for (const z of patzerZustaende(e, KAMPFPOSITION_LIEGEND)) {
      acts.push({ type: 'PLAY_ADD_CONDITION', payload: { id: generateId(), key: z.name, level: z.stufe, note: z.dauer_ticks ? `Patzertabelle, ${z.dauer_ticks} Ticks` : 'Patzertabelle' } });
    }
    let waffeText = '';
    const item = waffeId ? (state.inventory || []).find((i) => i.id === waffeId) : undefined;
    if (f.waffe_beschaedigt && item) {
      const neu = item.beschaedigung ? 'demoliert' : 'angeschlagen';
      gepaeckSichern(item);
      acts.push({ type: 'UPDATE_INVENTORY_ITEM', payload: { id: item.id, updates: { beschaedigung: neu } } });
      waffeText = ` · ${item.name} ist jetzt ${neu}${neu === 'angeschlagen' ? ` (−${f.waffe_beschaedigt.malus} bis zur Reparatur)` : ' und unbrauchbar'}`;
    }
    if (f.keine_zauber_bis) acts.push({ type: 'PLAY_FELDER', payload: { zauberGesperrtBis: f.keine_zauber_bis } });
    if (!acts.length) {
      if (f.ticks && !figurAufRad()) toast(`Patzertabelle: ${f.ticks} Ticks auf dem Zeitstrahl nachhalten.`);
      return;
    }
    logAndDispatch(acts[0], {
      category: 'damage',
      title: `Patzerfolgen: ${e.zeile.name}`,
      description: `${patzerFolgenText(e, KAMPFPOSITION_LIEGEND)}${waffeText}`,
      badge: { text: e.lp ? `-${e.lp} LP` : 'Patzer', variant: 'danger' },
    });
    acts.slice(1).forEach((a) => dispatch(a));
  };

  const handleAttackFailure = (result: AttackFailureResult) => {
    logAndDispatch(
      { type: 'PLAY_FELDER', payload: {} }, // nur der Protokolleintrag
      {
        category: 'combat',
        title: result.hilfe ? `Hilfsangriff verfehlt: ${result.weapon.name} · ${result.hilfe}` : `Angriff verfehlt: ${result.weapon.name}`,
        description: `Manöver: ${result.maneuver.name} · Wurf: ${result.totalRoll} vs. VTD ${result.targetVTD} (Diff ${result.differenz})${result.isFumble ? ' · PATZER!' : ''}${result.patzer ? ` · Patzertabelle ${result.patzer.summe}: ${result.patzer.zeile.name} – ${result.patzer.zeile.wirkung}` : ''}`,
        badge: {
          text: result.isFumble ? 'Patzer' : 'Fehlschlag',
          variant: 'danger',
        },
      }
    );
    if (result.patzer) patzerAnwenden(result.patzer, result.weapon.id);
    angriffBeenden(result);
  };

  // Spell casting
  const handleOpenCastSpell = (spell: Spell) => {
    // Patzertabelle der Priester „verderblich“: keine Zauber bis zur nächsten Ruhephase (GRW S. 200)
    if (playState.zauberGesperrtBis) {
      toast.error(`Bis zur nächsten ${playState.zauberGesperrtBis} kannst du keine Zauber wirken.`);
      return;
    }
    setCastSpellTarget(spell);
  };

  const handleCastSpellSuccess = (castResult: CastSpellSuccessResult) => {
    if (!castSpellTarget) return;

    const totalFO = castResult.exhaustedFocus + castResult.channeledFocus + castResult.consumedFocus;
    const modSummary = castResult.modificationsSummary.length > 0 ? ` (${castResult.modificationsSummary.join(', ')})` : '';
    const damageSummary = castResult.damageRoll
      ? ` · ${castResult.damageRoll.total} ${castResult.damageRoll.damageType} (${castResult.damageRoll.formula} [${castResult.damageRoll.dice.join(', ')}])`
      : '';

    const rolle = castSpellTarget.verbrauchtNachWirken ? state.inventory?.find((i) => i.id === castSpellTarget.verbrauchtNachWirken) : undefined;
    if (rolle) gepaeckSichern(rolle, 1);

    logAndDispatch(
      {
        type: 'PLAY_CAST_SPELL',
        payload: {
          exhaustedFocus: castResult.exhaustedFocus,
          channeledFocus: castResult.channeledFocus,
          consumedFocus: castResult.consumedFocus,
          channeledSpell: castResult.channeledSpell,
        },
      },
      {
        category: 'spell',
        title: `Zauber gewirkt: ${castResult.spell.name} (${castResult.eg} EG)${castResult.damageRoll ? ` · ${castResult.damageRoll.total} Schaden` : ''}`,
        description: `${totalFO} FO aufgewendet [${castResult.exhaustedFocus} Erschöpft, ${castResult.channeledFocus} Kanalisiert, ${castResult.consumedFocus} Verzehrt]${castResult.kostenText ? ` · ${castResult.kostenText}${castResult.kostenAufLp ? ` (${castResult.kostenAufLp.exhausted} Betäubung, ${castResult.kostenAufLp.consumed} echter Schaden)` : ''}` : ''} · Auslösezeit: ${castResult.effectiveCastTicks} Ticks${modSummary}${damageSummary}${castResult.notes ? ` · Ziel: ${castResult.notes}` : ''}`,
        badge: {
          text: castResult.damageRoll ? `${castResult.damageRoll.total} Schaden · ${totalFO} FO` : `${totalFO} FO`,
          variant: castResult.damageRoll ? 'danger' : 'info',
        },
      }
    );

    // Geist der Gedanken: Kosten als Schaden gleicher Art auf die Lebenspunkte (GRW S. 83)
    if (castResult.kostenAufLp) {
      const { exhausted, consumed } = castResult.kostenAufLp;
      if (exhausted > 0) dispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'exhausted', amount: exhausted, maxLP } });
      if (consumed > 0) dispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', amount: consumed, maxLP } });
    }
    if (castResult.kostenText) toast(castResult.kostenText);

    const spellName = castResult.spell.name;

    // einmaliger Strukturgeber: nach dem Wirken verbraucht (GRW S. 254)
    if (rolle) {
      if ((rolle.quantity ?? 1) > 1) dispatch({ type: 'UPDATE_INVENTORY_ITEM', payload: { id: rolle.id, updates: { quantity: rolle.quantity - 1 } } });
      else dispatch({ type: 'REMOVE_INVENTORY_ITEM', payload: { id: rolle.id } });
      toast(`${rolle.name} ist verbraucht.`);
    }

    // Zusätzliche Lebenspunkte (z. B. Lebenskraft stärken, Aura der Lebenskraft): Wert aus den Regelpaketen, mit der
    // gewählten Verstärkung der verstärkte Wert
    const mitVerstaerkung = (castResult.modificationsSummary || []).some((m) => m.toLowerCase().startsWith('verstärkung:'));
    const zusatzLp = lpWirkung(aktiverKatalog(), spellName, 'zusatz_lp', mitVerstaerkung);
    if (zusatzLp && typeof zusatzLp.lp === 'number' && zusatzLp.lp > 0) {
      dispatch({ type: 'PLAY_ADD_TEMP_HP', payload: { amount: zusatzLp.lp } });
      toast.success(`+${zusatzLp.lp} temporäre LP erhalten (${spellName})!`);
    }

    // Direkte Selbstheilung oder Zustandsbehebung
    if (castResult.healSelf) {
      if (castResult.healSelf.restoreAll) {
        const consumedCount = healthSlots.filter((s) => s.type === 'consumed').length;
        const exhaustedCount = healthSlots.filter((s) => s.type === 'exhausted' || s.type === 'channeled').length;
        if (consumedCount > 0) {
          dispatch({ type: 'PLAY_UNDO_DAMAGE', payload: { kind: 'consumed', amount: consumedCount, maxLP } });
        }
        if (exhaustedCount > 0) {
          dispatch({ type: 'PLAY_UNDO_DAMAGE', payload: { kind: 'exhausted', amount: exhaustedCount, maxLP } });
        }
        // welche Zustände der Zauber aufhebt, hat der Spieler im Zauberdialog gewählt (keine Zustandsnamen im Code)
        const weg = new Set(castResult.healSelf.conditionIdsToRemove ?? []);
        const entfernt = conditions.filter((c) => weg.has(c.id)).map((c) => c.key);
        // einzeln entfernen: PLAY_SET_STATE mit dem alten playState würde die eben geheilten Lebenspunkte überschreiben
        for (const c of conditions) if (weg.has(c.id)) dispatch({ type: 'PLAY_REMOVE_CONDITION', payload: { id: c.id } });
        toast.success(`${spellName}: alle LP geheilt${entfernt.length ? `, aufgehoben: ${entfernt.join(', ')}` : ''}`);
      } else if (castResult.healSelf.hp && castResult.healSelf.hp > 0) {
        const healAmount = castResult.healSelf.hp;
        const consumedCount = healthSlots.filter((s) => s.type === 'consumed').length;
        const consumedToHeal = Math.min(healAmount, consumedCount);
        const remainingHeal = healAmount - consumedToHeal;
        if (consumedToHeal > 0) {
          dispatch({ type: 'PLAY_UNDO_DAMAGE', payload: { kind: 'consumed', amount: consumedToHeal, maxLP } });
        }
        if (remainingHeal > 0) {
          const exhaustedCount = healthSlots.filter((s) => s.type === 'exhausted' || s.type === 'channeled').length;
          const exhaustedToHeal = Math.min(remainingHeal, exhaustedCount);
          if (exhaustedToHeal > 0) {
            dispatch({ type: 'PLAY_UNDO_DAMAGE', payload: { kind: 'exhausted', amount: exhaustedToHeal, maxLP } });
          }
        }
        // Heilung fördern (Heilungsmagie): magisch behandelt, in der nächsten Ruhephase mehr Lebenspunkte (einmal je Ruhephase)
        const fo = heilerWerte(gelernteMeisterschaften(state).filter((g) => g.fertigkeit === castSpellTarget?.school)).ruhephasePlus.wert;
        if (fo && !state.playState.heilkunde?.gefoerdert) dispatch({ type: 'PLAY_FELDER', payload: { heilkunde: { ...(state.playState.heilkunde ?? {}), ruhephaseBonus: (state.playState.heilkunde?.ruhephaseBonus ?? 0) + fo, gefoerdert: true } } });
        toast.success(`+${healAmount} LP geheilt (${spellName})!`);
      }
    }

    setCastSpellTarget(null);
    const damageToast = castResult.damageRoll
      ? ` · ${castResult.damageRoll.total} ${castResult.damageRoll.damageType} angerichtet!`
      : '';
    toast.success(`„${spellName}“ mit ${castResult.eg} EG erfolgreich gewirkt! (-${totalFO} FO)${damageToast}`);
  };

  const handleCastSpellFailure = (failureResult: CastSpellFailureResult) => {
    if (!castSpellTarget) return;

    // Reicht der freie Fokus nicht, werden bereits erschöpfte Punkte in Höhe der Differenz verzehrt (GRW S. 198)
    const verzehrt = Math.min(focus.exhausted, Math.max(0, failureResult.exhaustedFocusLost - focusAvailable));
    logAndDispatch(
      {
        type: 'PLAY_CAST_SPELL',
        payload: {
          exhaustedFocus: Math.min(failureResult.exhaustedFocusLost, focusAvailable) - verzehrt,
          channeledFocus: 0,
          consumedFocus: verzehrt,
        },
      },
      {
        category: 'spell',
        title: `Zauber verpufft: ${failureResult.spell.name}`,
        description: `Misslungene Zauberprobe (${failureResult.totalRoll} gegen Schwierigkeit ${failureResult.difficulty}). ${failureResult.exhaustedFocusLost} FO erschöpft (${failureResult.negativeEG} negative EG)${verzehrt ? `; der freie Fokus reicht nicht, ${verzehrt} erschöpfte Punkte werden verzehrt (GRW S. 198)` : ''}.${failureResult.patzer ? ` Verheerende Zauberauswirkung ${failureResult.patzer.summe} (${failureResult.patzer.zeile.name}): ${failureResult.patzer.zeile.wirkung}` : ''}`,
        badge: { text: `-${failureResult.exhaustedFocusLost} FO`, variant: 'danger' },
      }
    );

    if (failureResult.patzer) patzerAnwenden(failureResult.patzer);
    const spellName = failureResult.spell.name;
    setCastSpellTarget(null);
    toast.error(`„${spellName}“ ist verpufft! (${failureResult.exhaustedFocusLost} Fokus erschöpft)`);
  };

  const handleCancelChanneledSpell = (spell: ChanneledSpell) => {
    logAndDispatch(
      { type: 'PLAY_CANCEL_CHANNELED_SPELL', payload: { id: spell.id } },
      {
        category: 'spell',
        title: `Kanalisierung beendet: ${spell.name}`,
        description: `'${spell.name}' fallen gelassen (${spell.channeledFocus} FO wurde in erschöpften Fokus überführt)`,
        badge: { text: `${spell.channeledFocus} FO`, variant: 'warning' },
      }
    );

    // Wenn Lebenskraft stärken oder Aura der Lebenskraft abgebrochen wird, verfallen verbleibende Temp-LP
    if (lpWirkung(aktiverKatalog(), spell.name || '', 'zusatz_lp', false)) {
      dispatch({ type: 'PLAY_REMOVE_TEMP_HP', payload: { amount: 999 } });
      toast(`Temporäre Lebenspunkte aus „${spell.name}“ sind verfallen.`);
    }

    toast.success(`Kanalisierung von „${spell.name}“ gelöst: ${spell.channeledFocus} FO ist nun erschöpft.`);
  };

  const handleQuickSpellDamageRoll = (spell: Spell, damageInfo: ParsedSpellDamage) => {
    const res = executeSpellDamageRoll(
      damageInfo.diceCount,
      damageInfo.diceSides,
      damageInfo.baseBonus,
      0,
      damageInfo.damageType
    );
    handleRecordRoll({
      id: generateId(),
      type: 'roll',
      timestamp: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      label: `Schaden: ${spell.name} (${res.formula})`,
      d10s: res.dice,
      baseVal: 0,
      modifier: res.baseBonus,
      total: res.total,
      outcome: `${res.total} ${res.damageType}`,
    });
    toast.success(`${spell.name}: ${res.total} ${res.damageType} gewürfelt! (${res.formula} [${res.dice.join(', ')}])`);
  };

  // Rest handlers
  const handleVerschnaufpause = (options?: {
    healAllStun?: boolean;
    stunAmount?: number;
    healAllExhaustedFocus?: boolean;
    exhaustedFocusAmount?: number;
    exhaustReduction?: number;
    removeConditions?: boolean;
  }) => {
    pushPlayHistory();
    const healAllStun = options?.healAllStun ?? true;
    const stunAmount = options?.stunAmount ?? 0;
    const healAllExhaustedFocus = options?.healAllExhaustedFocus ?? true;
    const exhaustedFocusAmount = options?.exhaustedFocusAmount ?? 0;
    const exhaustReduction = options?.exhaustReduction !== undefined ? options.exhaustReduction : 1;
    const removeConditions = options?.removeConditions ?? true;

    const stunSlotsCount = healthSlots.filter((s) => s.type === 'exhausted').length;
    const sperrt = ohneNatuerlicheHeilung(conditions);
    const actualStunHealed = sperrt.length > 0 ? 0 : healAllStun ? stunSlotsCount : Math.min(stunAmount, stunSlotsCount);

    const exhaustedFocusCount = focus.exhausted;
    const actualFocusHealed = healAllExhaustedFocus ? exhaustedFocusCount : Math.min(exhaustedFocusAmount, exhaustedFocusCount);

    const { aufgehoben: removedConds, gesenkt } = zustandsAenderung(conditions, nachPause(conditions, 'verschnaufpause', undefined, exhaustReduction, removeConditions));

    dispatch({ type: 'PLAY_HEAL_EXHAUSTED', payload: options });

    const details: RestDetailItem[] = [
      sperrt.length > 0
        ? { label: 'Keine natürliche Heilung', value: `${sperrt.join(', ')}: Lebenspunkte heilen nicht`, type: 'hp' }
        : {
          label: 'Betäubungsschaden geheilt',
          value: actualStunHealed > 0
            ? `+${actualStunHealed} LP (${healAllStun ? 'komplett' : `max. ${stunAmount}`})`
            : (stunSlotsCount === 0 ? '0 LP (kein Betäubungsschaden)' : '+0 LP'),
          type: 'hp',
        },
      {
        label: 'Erschöpfter Fokus',
        value: actualFocusHealed > 0
          ? `+${actualFocusHealed} FO (${healAllExhaustedFocus ? 'komplett' : `max. ${exhaustedFocusAmount}`})`
          : (exhaustedFocusCount === 0 ? '0 FO (kein Fokus erschöpft)' : '+0 FO'),
        type: 'fo',
      },
      ...gesenkt.map((g) => ({ label: `Zustand ${g.name}`, value: `-${g.stufen} Stufe(n)`, type: 'exhaust' as const })),
      ...(healthSlots.some((s) => s.type === 'channeled') || focus.channeled > 0
        ? [{ label: 'Kanalisiert', value: 'bleibt (Schaden, bis sein Zustand endet; Fokus, bis der Zauber endet)', type: 'fo' as const }] : []),
    ];

    if (removedConds.length > 0) {
      details.push({
        label: 'Aufgehobene Zustände',
        value: removedConds.join(', '),
        type: 'condition',
      });
    }

    const summaryParts: string[] = [];
    if (actualStunHealed > 0) summaryParts.push(`${actualStunHealed} Betäubung geheilt`);
    if (actualFocusHealed > 0) summaryParts.push(`${actualFocusHealed} Fokus regeneriert`);
    for (const g of gesenkt) summaryParts.push(`${g.name} -${g.stufen}`);
    if (removedConds.length > 0) summaryParts.push(`Zustände entfernt (${removedConds.join(', ')})`);

    const summary = summaryParts.length > 0 ? summaryParts.join(' · ') : 'Keine Erholung nötig (alles voll).';
    const timestamp = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    const logEntry: RestLogEntry = {
      id: generateId(),
      type: 'rest',
      timestamp,
      restType: 'verschnaufpause',
      title: 'Verschnaufpause',
      summary,
      details,
    };
    setProtocolHistory((prev) => [logEntry, ...prev]);
    toast.success(`Verschnaufpause: ${summary}`, { duration: 4000 });
  };

  const handleRuhephase = (konAmount: number, wilAmount: number) => {
    pushPlayHistory();
    // keine_natuerliche_heilung (Paket): solange so ein Zustand besteht, heilt die Ruhephase keine Lebenspunkte
    const sperrt = ohneNatuerlicheHeilung(conditions);
    const stunSlotsCount = sperrt.length > 0 ? 0 : healthSlots.filter((s) => s.type === 'exhausted').length;
    const consumedSlotsCount = healthSlots.filter((s) => s.type === 'consumed').length;
    const actualConsumedHealed = sperrt.length > 0 ? 0 : Math.min(konAmount + (playState.heilkunde?.ruhephaseBonus ?? 0), consumedSlotsCount);

    const exhaustedChanneledFocus = focus.exhausted;
    const actualConsumedFocusHealed = Math.min(wilAmount, focus.consumed);

    const { aufgehoben: removedConds } = zustandsAenderung(conditions, nachPause(conditions, 'ruhephase'));

    dispatch({
      type: 'PLAY_REST_HEAL',
      // die Rast-Ansicht übergibt die fertig berechneten Mengen (Faktor und Mindestwert aus dem Paket schon angewandt)
      payload: { konAmount, wilAmount, lpHealAmount: konAmount, foHealAmount: wilAmount },
    });

    const details: RestDetailItem[] = [
      ...(sperrt.length > 0 ? [{ label: 'Keine natürliche Heilung', value: `${sperrt.join(', ')}: Lebenspunkte und Sterbe-Stufe bleiben`, type: 'hp' as const }] : []),
      {
        label: 'Betäubungsschaden geheilt',
        value: stunSlotsCount > 0 ? `+${stunSlotsCount} LP (komplett)` : '0 LP (kein Schaden)',
        type: 'hp',
      },
      {
        label: 'Echte Wunden geheilt (KON)',
        value: actualConsumedHealed > 0
          ? `+${actualConsumedHealed} LP (Basis: ${konAmount})`
          : (consumedSlotsCount === 0 ? '0 LP (keine Wunden)' : '+0 LP'),
        type: 'hp',
      },
      {
        label: 'Erschöpfter Fokus',
        value: exhaustedChanneledFocus > 0 ? `+${exhaustedChanneledFocus} FO (komplett)` : '0 FO',
        type: 'fo',
      },
      ...((playState.channeledSpells ?? []).length > 0 ? [{ label: 'Kanalisierte Zauber enden', value: `${(playState.channeledSpells ?? []).map((z) => z.name).join(', ')}: ${focus.channeled} FO frei (GRW S. 14)`, type: 'fo' as const }] : []),
      ...((playState.heilkunde?.ruhephaseBonus ?? 0) > 0 && sperrt.length === 0 ? [{ label: 'Heilkunde', value: `+${playState.heilkunde!.ruhephaseBonus} LP durch versorgte Wunden (GRW S. 139)`, type: 'hp' as const }] : []),
      {
        label: 'Verzehrter Fokus geheilt (WIL)',
        value: actualConsumedFocusHealed > 0
          ? `+${actualConsumedFocusHealed} FO (Basis: ${wilAmount})`
          : (focus.consumed === 0 ? '0 FO (kein verzehrter Fokus)' : '+0 FO'),
        type: 'fo',
      },
      ...(healthSlots.some((s) => s.type === 'channeled') ? [{ label: 'Kanalisierter Schaden', value: 'bleibt, bis sein Zustand endet', type: 'hp' as const }] : []),
    ];

    if (removedConds.length > 0) {
      details.push({
        label: 'Entfernte Zustände',
        value: removedConds.join(', '),
        type: 'condition',
      });
    }

    const summaryParts: string[] = [];
    if (stunSlotsCount > 0) summaryParts.push(`${stunSlotsCount} Betäubung geheilt`);
    if (actualConsumedHealed > 0) summaryParts.push(`${actualConsumedHealed} echte LP geheilt`);
    if (exhaustedChanneledFocus > 0) summaryParts.push(`${exhaustedChanneledFocus} erschöpfter FO geheilt`);
    if (actualConsumedFocusHealed > 0) summaryParts.push(`${actualConsumedFocusHealed} verzehrter FO geheilt`);
    if (removedConds.length > 0) summaryParts.push(`Zustände entfernt (${removedConds.join(', ')})`);

    const summary = summaryParts.length > 0 ? summaryParts.join(' · ') : 'Volle Erholung. Keine Wunden oder verzehrter Fokus vorhanden.';
    const timestamp = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    const logEntry: RestLogEntry = {
      id: generateId(),
      type: 'rest',
      timestamp,
      restType: 'ruhephase',
      title: 'Ruhephase',
      summary,
      details,
    };
    setProtocolHistory((prev) => [logEntry, ...prev]);
    toast.success(`Ruhephase: ${summary}`, { duration: 4500 });
  };

  // Zustände wie Verstoßen halten einen Teil des Fokus dauerhaft kanalisiert
  const focusAvailable = Math.max(0, maxFO - focus.exhausted - focus.channeled - focus.consumed - fokusDurchZustaende(maxFO, zustandswerte(conditions)));
  const isPlayOrCombat = mode === 'play' || mode === 'combat' || mode === 'begleiter';
  const activeSpellMods = useMemo(() => getActiveSpellModifiers(playState.channeledSpells), [playState.channeledSpells]);
  // Zustände, von denen ein aktiver Zauber Stufen unterdrückt (z. B. Erfrischung), wirken beim Würfeln nur mit der Reststufe
  // Kanalisierte Zauber enden im Schlaf oder bei Bewusstlosigkeit (Reducer); hier nur der Hinweis (GRW S. 195–196)
  const kanalisiertVorher = React.useRef(playState.channeledSpells?.length ?? 0);
  useEffect(() => {
    const jetzt = playState.channeledSpells?.length ?? 0;
    const ohneBewusstsein = conditions.some((c) => c.key === 'Bewusstlos' || c.key === 'Schlafend');
    if (kanalisiertVorher.current > 0 && jetzt === 0 && ohneBewusstsein) {
      toast(`Kanalisierte Zauber enden: ${conditions.some((c) => c.key === 'Bewusstlos') ? 'bewusstlos' : 'schlafend'} (GRW S. 195–196). Der Fokus ist jetzt erschöpft.`);
    }
    kanalisiertVorher.current = jetzt;
  }, [playState.channeledSpells, conditions]);

  const wirksameZustaendeListe = useMemo(
    () => [...zustaendeFuerAbzuege(state, wirksameZustaende(aktiverKatalog(), conditions, playState.channeledSpells ?? []).wirksam),
      ...(playState.tagesmali ?? []).map((t) => ({ id: t.id, key: t.quelle, tagesmalus: t.wert, note: 'bis Tagesende' }))],
    [conditions, playState.channeledSpells, playState.tagesmali, state.strengthsList]
  );
  // Blutiges Antlitz, geheime Gabe: ein Gefährte trägt die eigenen Wundabzüge bzw. man trägt die eines Gefährten (GRW S. 83)
  const effectiveWoundPenalty = (playState.wundabzugGetragen ? 0 : Math.min(0, currentWoundPenalty + activeSpellMods.woundPenaltyReduction))
    + Math.min(0, playState.wundabzugUebernommen ?? 0);
  // Stählerne Konzentration: auf Zauberproben nur der Abzug der Gesundheitsstufe darüber
  const zauberWundabzugWirksam = effectiveWoundPenalty + (playState.wundabzugGetragen ? 0 : Math.min(0, zauberWundabzug + activeSpellMods.woundPenaltyReduction) - Math.min(0, currentWoundPenalty + activeSpellMods.woundPenaltyReduction));

  return (
    <CharacterContext.Provider value={heldMitVerlauf}>
    <PlaySessionContext.Provider
      value={{
        protocolHistory,
        setProtocolHistory,
        playHistory,
        pushPlayHistory,
        handleUndoPlay,
        gepaeckSichern,
        figurSichern,
        figurAnhaengen,
        nimmZurueck,
        dispatchWithHistory,
        logAndDispatch,
        handleRecordRoll,
        logEintrag,
        handleQuickRoll,
        handleRollDiceFormula,
        rollConfig,
        setRollConfig,
        castSpellTarget,
        setCastSpellTarget,
        attackTarget,
        setAttackTarget,
        openRollForAttr,
        openRollForSkill,
        openRollForCombat,
        openFolgeprobe,
        openErgebnisProbe,
        openAnwendung,
        abwehrOptionen,
        openAktiveAbwehr,
        patzerAnwenden,
        openSchildstoss,
        openRollForWeapon,
        handlung,
        oeffneHandlung: setHandlung,
        handleOpenCastSpell,
        handleCastSpellSuccess,
        handleCastSpellFailure,
        handleCancelChanneledSpell,
        handleQuickSpellDamageRoll,
        handleVerschnaufpause,
        handleRuhephase,
        spOption,
        setSpOption,
        damageAmount,
        setDamageAmount,
        focusAmount,
        setFocusAmount,
        tempHPInput,
        setTempHPInput,
        selectedCondition,
        setSelectedCondition,
        conditionLevel,
        setConditionLevel,
        conditionNote,
        setConditionNote,
      }}
    >
      {children}

      {handlung && <Kampfhandlung key={handlung} schluessel={handlung} onClose={() => setHandlung(null)} />}

      {/* Global Roll Modal */}
      {rollConfig && (
        <RollModal
          key={rollConfig.schluessel ?? 'probe' /* jede neue Probe eigener Schlüssel: Zustand des Dialogs (Abzüge) neu */}
          skillName={rollConfig.skillName}
          baseValue={rollConfig.baseValue}
          woundPenalty={effectiveWoundPenalty}
          healthLevelName={playState.wundabzugGetragen ? `${currentHealthLevelName}, trägt ein Gefährte` : playState.wundabzugUebernommen ? `${currentHealthLevelName}, ${playState.wundabzugUebernommen} von einem Gefährten übernommen` : currentHealthLevelName}
          conditions={wirksameZustaendeListe}
          channeledSpells={playState.channeledSpells}
          behinderung={rollConfig.behinderung}
          abwehr={rollConfig.abwehr}
          fertigkeitspunkte={getSkillValue(rollConfig.fertigkeit ?? rollConfig.skillName)}
          fertigkeit={rollConfig.fertigkeit}
          anwendung={rollConfig.anwendung}
          splitterPoints={splitterPoints}
          onSpendSplitterPoint={(reason, anzahl = 1) => {
            if (splitterPoints >= anzahl) {
              const newSP = splitterPoints - anzahl;
              logAndDispatch(
                { type: 'PLAY_SET_SPLITTER', payload: newSP },
                {
                  category: 'splitter',
                  title: anzahl > 1 ? `${anzahl} Splitterpunkte eingesetzt` : 'Splitterpunkt eingesetzt',
                  description: `${reason} (${newSP} SP übrig)`,
                  badge: { text: `-${anzahl} SP`, variant: 'gold' },
                }
              );
            }
          }}
          onClose={() => setRollConfig(null)}
          initialSchwierigkeit={rollConfig.initialSchwierigkeit}
          probeOutcomeLabels={rollConfig.probeOutcomeLabels}
          onRecordRoll={handleRecordRoll}
          grossmeister={rollConfig.grossmeister}
          initialProbenArt={rollConfig.probenArt}
          beiSieg={rollConfig.beiSieg}
          onUebernehmen={rollConfig.uebernehmen}
          ticks={rollConfig.ticks}
          gruppiertSchwerpunkt={rollConfig.gruppiertSchwerpunkt}
          attributsumme={(() => { const at = grwFertigkeitsattribute()[rollConfig.fertigkeit ?? rollConfig.skillName]; return at ? (currentAttributes[at[0]] ?? 0) + (currentAttributes[at[1]] ?? 0) : undefined; })()}
        />
      )}

      {/* Global Cast Spell Modal */}
      {castSpellTarget && (
        <CastSpellModal
          spell={castSpellTarget}
          schoolSkillTotal={getSkillTotal(castSpellTarget.probeFertigkeit ?? castSpellTarget.school) ?? 0}
          schoolSkillName={castSpellTarget.probeFertigkeit ?? castSpellTarget.school}
          schulPunkte={getSkillValue(castSpellTarget.probeFertigkeit ?? castSpellTarget.school)}
          grossmeister={hatGrossmeister(state.masteries, castSpellTarget.probeFertigkeit ?? castSpellTarget.school)}
          availableFocus={focusAvailable}
          maxFO={maxFO}
          focusState={focus}
          conditions={wirksameZustaendeListe}
          woundPenalty={zauberWundabzugWirksam}
          splitterpunkte={splitterPoints}
          inventory={state.inventory || []}
          priester={hatPriesterStaerke}
          onClose={() => setCastSpellTarget(null)}
          onCastSuccess={handleCastSpellSuccess}
          onCastFailure={handleCastSpellFailure}
          onSpendSplitterpunkt={(anzahl = 1) => {
            if (splitterPoints >= anzahl) {
              const newSP = splitterPoints - anzahl;
              logAndDispatch(
                { type: 'PLAY_SET_SPLITTER', payload: newSP },
                {
                  category: 'splitter',
                  title: anzahl > 1 ? `${anzahl} Splitterpunkte eingesetzt (Zauber)` : 'Splitterpunkt eingesetzt (Zauber)',
                  description: `Probe modifiziert oder wiederholt (${newSP} SP übrig)`,
                  badge: { text: `-${anzahl} SP`, variant: 'gold' },
                }
              );
            }
          }}
          onRecordRoll={handleRecordRoll}
        />
      )}

      {/* Global Attack Modal */}
      {attackTarget && (
        <AttackModal key={attackTarget.folge?.nr ?? 1}
          target={attackTarget}
          characterMasteries={
            Object.entries(state.masteries || {}).flatMap(([skill, list]) =>
              (list || []).map((m: any) => ({ ...m, skill: m.skill || skill }))
            )
          }
          angreiferWerte={angreiferWerte}
          conditions={wirksameZustaendeListe}
          channeledSpells={playState.channeledSpells}
          woundPenalty={effectiveWoundPenalty}
          splitterpunkte={splitterPoints}
          onClose={() => setAttackTarget(null)}
          onSpendSplitterpunkt={(anzahl = 1) => {
            if (splitterPoints >= anzahl) {
              const newSP = splitterPoints - anzahl;
              logAndDispatch(
                { type: 'PLAY_SET_SPLITTER', payload: newSP },
                {
                  category: 'splitter',
                  title: anzahl > 1 ? `${anzahl} Splitterpunkte eingesetzt (Angriff)` : 'Splitterpunkt eingesetzt (Angriff)',
                  description: `Angriff modifiziert (${newSP} SP übrig)`,
                  badge: { text: `-${anzahl} SP`, variant: 'gold' },
                }
              );
              toast.success(`Splitterpunkt eingesetzt! (${newSP} verbleibend)`);
            }
          }}
          onRecordRoll={handleRecordRoll}
          onAttackSuccess={handleAttackSuccess}
          onAttackFailure={handleAttackFailure}
        />
      )}

      {/* Docked DiceLog in Play and Combat modes */}
      {isPlayOrCombat && !ohneProtokoll && (
        <DiceLog
          entries={protocolHistory}
          onClearRolls={() => {
            pushPlayHistory();
            setProtocolHistory([]);
          }}
          onQuickRoll={handleQuickRoll}
          onUndo={handleUndoPlay}
          canUndo={playHistory.length > 0}
        />
      )}
    </PlaySessionContext.Provider>
    </CharacterContext.Provider>
  );
};

/** Wie usePlaySession, aber null außerhalb des Providers (z. B. in Tests einzelner Ansichten) */
export function usePlaySessionOptional(): PlaySessionContextType | null {
  return useContext(PlaySessionContext);
}

export function usePlaySession(): PlaySessionContextType {
  const context = useContext(PlaySessionContext);
  if (!context) {
    throw new Error('usePlaySession must be used within a PlaySessionProvider');
  }
  return context;
}
