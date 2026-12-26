import { begabtFuer, weissagungFuer } from '../../regelwerk/meisterschaftseinsatz';
import { meisterschaftsIdsVon } from '../../regelwerk/merkmale';
import { erzwungeneWurfart } from '../../regelwerk/zustaende';
import { KreaturContext } from '../../context/KreaturContext';
import React, { useState, useEffect, useRef, useMemo, useContext } from 'react';
import { X, Sparkles, Zap, Check, Clock } from 'lucide-react';
import DiceIcon from '../ui/DiceIcon';
import { WuerfelFlaeche as D10Face, WuerfelRollen, WURF_DAUER_MS } from '../ui/WuerfelFlaeche';
import { Dialog, Knopf, Wahlknopf } from '../../fundament';
import { Mondgabe } from './Mondgabe';
import type { RollEntry } from './DiceLog';
import { generateId } from '../../utils/id';
import type { StatusCondition, ChanneledSpell } from '../../types';
import {
  getActiveRollModifiers, probenbereich,
  isSkillAffectedByBehinderung,
  type ActiveRollModifier,
} from '../../utils/conditionModifiers';
import { begrenzeZauberbonus, getActiveSpellRollBonuses, zauberHoechstbonus } from '../../utils/magicRules';
import { CharacterContext } from '../../context/CharacterContext';
import { SituativeBoni, useSituativeBoni } from './SituativeBoni';

// ---------------------------------------------------------------
// Dice roll logic (RAW)
// ---------------------------------------------------------------

type RollType = 'standard' | 'safe' | 'risk';

import { wuerfeln, type WurfErgebnis as RollResult } from '../../utils/wuerfeln';
import { egBegrenzen, erfolgsgrade, knappAlsMisserfolg, ohnePunkteBegrenzen, schwierigkeitsstufen, vergleich, type ProbenErgebnis } from '../../regelwerk/proben';
import { gruppierteFertigkeit, gruppierteOptionen, gruppierteVorwahl } from '../../regelwerk/gruppiert';
import { aktiverKatalog } from '../../regelwerk/bruecke';
import { ProbenartWahl, ProbenartErgebnis, wirksameSchwierigkeit, type ProbenArt } from './Probenart';
import { abwehrErhoehung, type AbwehrAnzeige } from '../../regelwerk/abwehr';
import { fertigkeitsTicks, tickregeln } from '../../regelwerk/tickkosten';
import { useTickKontext } from './Ticks';
import { AbwehrFolgen, abwehrDauer, abwehrStufe, knappBonus } from './AbwehrFolgen';
import { FigurHaken, useFigurBewegen } from './FigurBewegen';
import { patzerTicks, type PatzerErgebnis } from '../../regelwerk/patzer';
import { AuswirkungAnzeige } from './AuswirkungAnzeige';
import { AnwendungWahl, type AnwendungsBonus } from './AnwendungWahl';
import { resonanzFuer } from '../../regelwerk/resonanz';
import { geheimeGaben, mondgabe } from '../../regelwerk/grwListen';
import { splittergabe } from '../../regelwerk/schadenUndHeilung';

/** Stabile leere Liste: ein `= []` als Vorgabe erzeugt bei jedem Rendern ein neues Array und löst über den Effekt unten eine Endlosschleife aus. */
const KEINE_ZAUBER: ChanneledSpell[] = [];

export { wuerfeln };

// ---------------------------------------------------------------
// Erfolgsgrade (EG) – success-degree helpers
// ---------------------------------------------------------------

interface EGResult {
  eg: number;
  differenz: number;
  qualitaet: string;
  qualitaetEmoji: string;
  hasFumbleModifier: boolean;
  hasCritModifier: boolean;
}

function calcEG(
  total: number,
  schwierigkeit: number,
  isFumble: boolean,
  isCrit: boolean,
  ohnePunkte = false,
  knappAlsMisslungen = false,
  maxEg: number | null = null,
): EGResult & { begrenzt?: boolean; knapp?: boolean; gruppiertBegrenzt?: boolean; ergebnis: ProbenErgebnis } {
  // Erfolgsgrade und Einstufung nach den Probenregeln des Pakets (regelwerk/proben.ts, GRW S. 17–18);
  // ohne Fertigkeitspunkte höchstens 0 EG, knapp misslungen wahlweise als Misserfolg
  const roh = erfolgsgrade(total, schwierigkeit, isFumble, isCrit);
  const b = ohnePunkte ? ohnePunkteBegrenzen(roh) : roh;
  // Gruppierte Fertigkeit: höchstens so viele EG, wie die Meisterschaft im Schwerpunkt erlaubt (GRW S. 93)
  const g = egBegrenzen(b, maxEg);
  const km = knappAlsMisserfolg(g);
  const r = knappAlsMisslungen && km ? km : g;
  return { eg: r.eg, differenz: r.differenz, qualitaet: r.einstufung, qualitaetEmoji: '', hasFumbleModifier: isFumble, hasCritModifier: r.triumph, begrenzt: b !== roh, knapp: !!km, gruppiertBegrenzt: g !== b, ergebnis: r };
}

export interface RollModalProps {
  skillName: string;
  /** Wer würfelt: beim Begleiter keine Stärken, Meisterschaften und Relikte des Helden */
  wuerfelnder?: 'held' | 'begleiter';
  baseValue: number;
  woundPenalty?: number;
  healthLevelName?: string;
  conditions?: StatusCondition[];
  channeledSpells?: ChanneledSpell[];
  activeModifiers?: ActiveRollModifier[];
  /** Behinderung (Armor / Shield / Overweight Handicap) */
  behinderung?: number;
  /** Current available splinter points */
  splitterPoints?: number;
  /** Aktive Abwehr oder Ausweichsprung: Ergebnis als erhöhter Widerstand bzw. Schadensminderung (GRW S. 163–164) */
  abwehr?: AbwehrAnzeige;
  /** eigene Fertigkeitspunkte der Probe (für geliehene Punkte, Freundschaft der Trabanten) */
  fertigkeitspunkte?: number;
  /** Fertigkeit der Probe, wenn der angezeigte Name abweicht (Aktive Abwehr) */
  fertigkeit?: string;
  /** Callback when 1 SP is spent during or for this roll (ohne: kein Splitterpunkte-Bereich, z. B. bei Begleitern) */
  /** `anzahl`: Splitterpunkte (verstärkte Mondgabe 2) */
  onSpendSplitterPoint?: (reason: string, anzahl?: number) => void;
  onClose: () => void;
  /** Optional callback after a successful roll (e.g. deduct focus costs) */
  onSuccess?: () => void;
  /** If provided, shows a "Erfolg!" button after rolling */
  successLabel?: string;
  /** Pre-fills the Schwierigkeit (difficulty) field */
  initialSchwierigkeit?: number;
  /** beim Öffnen gewählte Anwendung mit eigenem Ablauf */
  anwendung?: string;
  /** Meisterschaft Großmeister (Schwelle 4): zusätzlicher W10 bei jeder Probe */
  grossmeister?: boolean;
  /** Called when the roll fails against the Schwierigkeit (total < schwierigkeit) */
  onFailure?: () => void;
  /** Custom outcome labels shown automatically after rolling when Schwierigkeit is set */
  probeOutcomeLabels?: { success: string; failure: string };
  /** Optional callback to log roll to history */
  onRecordRoll?: (entry: RollEntry) => void;
  /** Summe der Attribute der Fertigkeit: Höchstzahl der Proben einer erweiterten Probe (GRW S. 19) */
  attributsumme?: number;
  /** Probenart beim Öffnen */
  initialProbenArt?: ProbenArt;
  /** Knopf nach gewonnener vergleichender Probe (z. B. Ringend aufheben) */
  beiSieg?: { label: string; aktion: () => void };
  /** Ergebnis an den Aufrufer zurückgeben (Werkstatt, Heilkunde, Gifte …): Knopf nach dem Wurf, eigene Auswirkungen dort */
  onUebernehmen?: (e: ProbenErgebnis) => void;
  /** feste Dauer im Kampf in Ticks, falls bekannt (Ausweichsprung, aus einer Umklammerung befreien) */
  ticks?: number | null;
  /** Gruppierte Fertigkeit: Schwerpunkt der Probe, dessen beste Meisterschaft vorgewählt ist (leer: die beste überhaupt); fehlt: keine Vorwahl */
  gruppiertSchwerpunkt?: string;
}

export const RollModal: React.FC<RollModalProps> = ({
  skillName,
  wuerfelnder = 'held',
  baseValue: grundwert,
  fertigkeitspunkte,
  fertigkeit,
  woundPenalty = 0,
  healthLevelName = 'Unverletzt',
  conditions = [],
  channeledSpells = KEINE_ZAUBER,
  activeModifiers,
  behinderung = 0,
  splitterPoints = 0,
  onSpendSplitterPoint,
  onClose,
  onSuccess,
  abwehr,
  successLabel,
  initialSchwierigkeit,
  anwendung: initialAnwendung,
  onFailure,
  grossmeister = false,
  probeOutcomeLabels,
  onRecordRoll,
  attributsumme,
  initialProbenArt,
  beiSieg,
  onUebernehmen,
  ticks,
  gruppiertSchwerpunkt,
}) => {
  const tickKx = useTickKontext();
  const [rollTypeWahl, setRollType] = useState<RollType>('standard');
  // Angsterfüllt/Rasend erzwingen die Wurfart (Feld `wurfart` des Zustands, GRW S. 168)
  const kreatur = useContext(KreaturContext);
  // Kreaturen ohne Taktiker würfeln nur Standardwürfe (GRW S. 263)
  const wurfZwang = useMemo(() => erzwungeneWurfart(conditions) ?? (kreatur?.nurStandardwurf ? { art: 'standard' as const, zustand: kreatur.nurStandardwurf } : null), [conditions, kreatur]);
  const rollType: RollType = wurfZwang?.art ?? rollTypeWahl;
  const charCtx = useContext(CharacterContext);
  const hg = charCtx?.calc?.heldengrad?.nr ?? 1;
  const res = wuerfelnder === 'held' ? resonanzFuer(hg) : null;
  const eigeneGabe = wuerfelnder === 'held' ? mondgabe(charCtx?.state?.moonSign) : null;
  // Splittergabe Probenbonus (Paket); mit Resonanz verstärkt ein Gefährte sie (GRW S. 82)
  const probenbonus = splittergabe('Probenbonus')?.punkte ?? 0;
  const [spResonanz, setSpResonanz] = useState(false);
  const spPunkte = spResonanz && res ? res.verstaerkung.probenbonus : probenbonus;
  // Vor dem Wurf: beiseitegelegter Würfel (eigener oder eines Gefährten), geliehene Fertigkeitspunkte
  const beiseite = wuerfelnder === 'held' ? (charCtx?.state?.playState?.beiseiteWuerfel ?? []) : [];
  const [eigenerWuerfel, setEigenerWuerfel] = useState<number | null>(null);
  const [fremderWuerfel, setFremderWuerfel] = useState('');
  const [leihArt, setLeihArt] = useState<'' | 'punkte' | 'wert' | 'geheim'>('');
  const [leihWert, setLeihWert] = useState('');
  const fremdeGunst = res ? geheimeGaben().find((x) => x.art === 'beiseite_wuerfel_nutzen' && x.zeichen !== eigeneGabe?.name) : undefined;
  const eigeneFreundschaftGeheim = eigeneGabe?.geheim?.art === 'fertigkeitspunkte_verleihen' && hg >= eigeneGabe.geheim.abHeldengrad ? eigeneGabe.geheim : undefined;
  const leihZahl = Number(leihWert);
  const baseValue = leihArt && leihWert !== '' && Number.isFinite(leihZahl)
    ? (leihArt === 'wert' ? leihZahl : grundwert - (fertigkeitspunkte ?? 0) + leihZahl)
    : grundwert;
  const vorgegebenerWuerfel = eigenerWuerfel !== null ? beiseite[eigenerWuerfel] : fremderWuerfel !== '' && fremdeGunst ? Number(fremderWuerfel) : undefined;

  const initialModifiers = useMemo(() => {
    if (activeModifiers) return activeModifiers;
    const isAffected = isSkillAffectedByBehinderung(fertigkeit ?? skillName);
    return getActiveRollModifiers(
      conditions,
      woundPenalty,
      healthLevelName,
      behinderung,
      isAffected,
      probenbereich(fertigkeit ?? skillName),
      fertigkeit ?? skillName
    );
  }, [activeModifiers, conditions, woundPenalty, healthLevelName, behinderung, skillName, fertigkeit]);

  const [modifiersList, setModifiersList] = useState<ActiveRollModifier[]>(initialModifiers);
  // Aktive Abwehr: Wirkungen mit Bezug „Aktive Abwehr“ und die der verwendeten Fertigkeit
  const situativ = useSituativeBoni(abwehr ? 'abwehr' : 'probe', fertigkeit ?? skillName, wuerfelnder === 'begleiter');

  // Splittermond GRW: Aktive kanalisierte Zauber-Boni (automatisch aktiv)
  const spellBonuses = useMemo(() => {
    // Aktive Abwehr mit einer Kampffertigkeit ist kein Angriff: Angriffsboni zählen dort nicht
    return getActiveSpellRollBonuses(channeledSpells, fertigkeit ?? skillName, abwehr ? 'abwehr' : false);
  }, [channeledSpells, skillName, fertigkeit, abwehr]);

  const [activeSpellBonusIds, setActiveSpellBonusIds] = useState<Set<string>>(() => {
    return new Set(spellBonuses.filter((b) => b.active).map((b) => b.id));
  });

  useEffect(() => {
    setActiveSpellBonusIds(new Set(spellBonuses.filter((b) => b.active).map((b) => b.id)));
  }, [spellBonuses]);

  const toggleSpellBonus = (id: string) => {
    setActiveSpellBonusIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Höchstbonus aus Zauberei (GRW S. 18–19): 3 zu Spielbeginn, +1 je Heldengrad
  const hoechstbonusZauber = zauberHoechstbonus(useContext(CharacterContext)?.calc);
  const spellBonusRoh = useMemo(() => {
    return spellBonuses
      .filter((b) => activeSpellBonusIds.has(b.id))
      .reduce((sum, b) => sum + b.bonus, 0);
  }, [spellBonuses, activeSpellBonusIds]);
  const spellBonusTotal = begrenzeZauberbonus(spellBonusRoh, hoechstbonusZauber);

  const [extraModifier, setExtraModifier] = useState(0);
  const [extraModifierStr, setExtraModifierStr] = useState('0');
  const [schwierigkeit, setSchwierigkeit] = useState<number | null>(initialSchwierigkeit ?? null);
  const [schwierigkeitStr, setSchwierigkeitStr] = useState(
    initialSchwierigkeit !== undefined ? String(initialSchwierigkeit) : '',
  );
  const [result, setResult] = useState<RollResult | null>(null);
  const [probenArt, setProbenArt] = useState<ProbenArt>(initialProbenArt ?? 'einfach');
  // Anwendung mit festem Ablauf (GRW S. 106–139) und Einstellung des Gegenübers (GRW S. 145)
  const [anwendungTitel, setAnwendungTitel] = useState<string | null>(null);
  const [anwendungBonus, setAnwendungBonus] = useState<AnwendungsBonus>({ wert: 0, labels: [] });
  const [zielVorschlag, setZielVorschlag] = useState<number | null>(null);
  const [aufwandFaktor, setAufwandFaktor] = useState(1);
  const [zeitraumVorschlag, setZeitraumVorschlag] = useState<string | null>(null);
  const [ergebnisErsatz, setErgebnisErsatz] = useState<{ basis: number; je_eg: number } | null>(null);
  const [vorhabenId, setVorhabenId] = useState<string | null>(null);
  // wirksame Schwierigkeit (Helfende: gesenkt); bei der vergleichenden Probe ist sie das Ergebnis des Kontrahenten
  const effS = wirksameSchwierigkeit(probenArt, schwierigkeit);
  // Orientierungswerte (GRW S. 17) nur als Hinweis am Feld: den Wert nennt die Spielleitung oder die Anwendung
  const orientierung = probenArt === 'vergleichend' ? [] : schwierigkeitsstufen();
  const schwierigkeitHinweis = orientierung.length ? `Orientierungswerte (GRW S. 17): ${orientierung.map((x) => `${x.wert} ${x.name}`).join(', ')}` : undefined;
  // Probe ohne Fertigkeitspunkte (GRW S. 18): höchstens 0 EG, außer bei geliehenen Punkten
  const ohnePunkte = fertigkeitspunkte === 0 && !leihArt;
  const [knappMisslungen, setKnappMisslungen] = useState(false);
  // Gruppierte Fertigkeit (GRW S. 93): passende Meisterschaft im Schwerpunkt dieser Probe; ohne nur wenige EG
  const gruppiert = wuerfelnder === 'held' && !abwehr ? gruppierteFertigkeit(fertigkeit ?? skillName) : null;
  const gruppiertOptionen = gruppiert ? gruppierteOptionen(fertigkeit ?? skillName, charCtx?.state.masteries?.[fertigkeit ?? skillName] ?? []) : [];
  const [gruppiertWahl, setGruppiertWahl] = useState<string>(() => (gruppiertSchwerpunkt !== undefined ? gruppierteVorwahl(gruppiertOptionen, gruppiertSchwerpunkt)?.schluessel ?? '' : ''));
  const gruppiertMax = gruppiert ? (gruppiertOptionen.find((o) => o.schluessel === gruppiertWahl)?.maxEg ?? (gruppiertWahl ? null : gruppiert.ohne)) : null;
  const [wiederholt, setWiederholt] = useState(false);
  const verbrauchtRef = useRef(new Set<string>());
  const charRef = useRef(charCtx);
  charRef.current = charCtx;
  useEffect(() => () => {
    const c = charRef.current; const weg = verbrauchtRef.current;
    const vb = c?.state.playState.vorgemerkteBoni ?? [];
    const einmal = (b: { id: string; dauer: string; einmal?: boolean }) => weg.has(b.id) && (b.dauer === 'einmalig' || b.dauer === 'naechste' || !!b.einmal);
    if (c && vb.some(einmal)) c.dispatch({ type: 'PLAY_FELDER', payload: { vorgemerkteBoni: vb.filter((b) => !einmal(b)) } });
  }, []);
  useEffect(() => setKnappMisslungen(false), [result]);
  const egFuer = (gesamt: number, p: boolean, t: boolean): number | undefined => {
    if (effS === null) return undefined;
    if (probenArt === 'vergleichend') { const v = vergleich(gesamt, effS, p, t); return v ? (v.ausgang === 'niederlage' ? -v.eg : v.eg) : undefined; }
    return calcEG(gesamt, effS, p, t, ohnePunkte, knappMisslungen, gruppiertMax).eg;
  };
  const [isRolling, setIsRolling] = useState(false);
  const [splinterBonusSpent, setSplinterBonusSpent] = useState(false);
  // Mondzeichen-Gabe (einmal je Probe): ersetztes Wurfergebnis oder Bonus
  const [mondGenutzt, setMondGenutzt] = useState(false);
  const [mondBonus, setMondBonus] = useState(0);
  // Meisterschaften mit Einsatz (GRW S. 103–137): Splitterpunkt nachträglich für einen Attributsbonus; Weissagung vormerken
  const msIdsEinsatz = useMemo(() => (charCtx && wuerfelnder === 'held' ? meisterschaftsIdsVon(charCtx.state.masteries) : new Set<string>()), [charCtx, wuerfelnder]);
  const begabt = useMemo(() => begabtFuer(fertigkeit ?? skillName, msIdsEinsatz, charCtx?.calc?.currentAttributes ?? {}), [fertigkeit, skillName, msIdsEinsatz, charCtx]);
  const weissagung = useMemo(() => weissagungFuer(fertigkeit ?? skillName, msIdsEinsatz), [fertigkeit, skillName, msIdsEinsatz]);
  const [begabtBonus, setBegabtBonus] = useState<{ quelle: string; wert: number } | null>(null);
  const [weissagungVorgemerkt, setWeissagungVorgemerkt] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Clean up timeout on unmount
  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) clearTimeout(timeoutRef.current);
    };
  }, []);

  const conditionMalusTotal = modifiersList
    .filter((m) => m.active)
    .reduce((sum, m) => sum + m.malus, 0);

  const splinterModifier = splinterBonusSpent ? spPunkte : 0;
  const effectiveModifier = conditionMalusTotal + situativ.summe + extraModifier + splinterModifier + spellBonusTotal + mondBonus + (begabtBonus?.wert ?? 0) + anwendungBonus.wert;
  const diceCount = (rollType === 'risk' ? 4 : 2) + (grossmeister ? 1 : 0);

  const toggleModifier = (id: string) => {
    setModifiersList((prev) =>
      prev.map((m) => (m.id === id ? { ...m, active: !m.active } : m))
    );
  };

  const executeRoll = (bonusApplied = splinterBonusSpent) => {
    const vorgabe = vorgegebenerWuerfel !== undefined && vorgegebenerWuerfel >= 1 && vorgegebenerWuerfel <= 10 ? [vorgegebenerWuerfel] : [];
    const r: RollResult = wuerfeln(rollType, grossmeister, Math.random, undefined, vorgabe);
    // verbrauchte Vorgaben: eigener Würfel aus dem Vorrat, Gefährten-Würfel und geheime Freundschaft kosten je 1 SP
    if (vorgabe.length && eigenerWuerfel !== null) {
      charCtx?.dispatch({ type: 'PLAY_FELDER', payload: { beiseiteWuerfel: beiseite.filter((_, i) => i !== eigenerWuerfel) } });
      setEigenerWuerfel(null);
    } else if (vorgabe.length && fremdeGunst && onSpendSplitterPoint) {
      onSpendSplitterPoint(`Geheime Gabe ${fremdeGunst.zeichen} (Gefährte): Würfel ${vorgabe[0]} genutzt (${skillName})`, fremdeGunst.kosten);
      setFremderWuerfel('');
    }
    if (leihArt === 'geheim' && eigeneFreundschaftGeheim && onSpendSplitterPoint) {
      onSpendSplitterPoint(`Geheime Gabe ${eigeneFreundschaftGeheim.zeichen}: Fertigkeitspunkte eines Gefährten (${skillName})`, eigeneFreundschaftGeheim.kosten);
    }

    // Clear any previous timeout
    if (timeoutRef.current !== null) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }

    // Start animation
    setIsRolling(true);
    setResult(null);

    timeoutRef.current = setTimeout(() => {
      timeoutRef.current = null;
      setIsRolling(false);
      setResult(r);

      // gemerkte Boni „einmal“ bzw. „nächste Probe“ sind verbraucht (GRW S. 106–139); ausgetragen beim Schließen,
      // damit das angezeigte Ergebnis den Bonus behält
      if (wuerfelnder !== 'begleiter') [...situativ.gewaehlt].filter((id) => id.startsWith('vorgemerkt:')).forEach((id) => verbrauchtRef.current.add(id.slice('vorgemerkt:'.length)));
      const currentEffMod = conditionMalusTotal + situativ.summe + extraModifier + (bonusApplied ? spPunkte : 0) + spellBonusTotal + anwendungBonus.wert;
      const computedTotal = baseValue + r.result + currentEffMod;
      const computedEg = egFuer(computedTotal, r.isFumble, r.isCrit);

      const activeConditionLabels = modifiersList
        .filter((m) => m.active)
        .map((m) => `${m.label} (${m.malus >= 0 ? `+${m.malus}` : m.malus})`);
      activeConditionLabels.push(...situativ.labels, ...anwendungBonus.labels, ...(anwendungTitel ? [`Anwendung: ${anwendungTitel}`] : []));

      const activeSpellBonusLabels = spellBonuses
        .filter((b) => activeSpellBonusIds.has(b.id))
        .map((b) => `${b.source} (+${b.bonus})`);
      activeConditionLabels.push(...activeSpellBonusLabels);

      if (bonusApplied) {
        activeConditionLabels.push(`Splitterpunkt +${spPunkte}${spResonanz ? ' (Resonanz)' : ''}`);
      }

      const rollLabel = `${skillName} (${rollType === 'standard' ? 'Standard' : rollType === 'safe' ? 'Sicherheit' : 'Risiko'})${
        activeConditionLabels.length > 0 ? ` [${activeConditionLabels.join(', ')}]` : ''
      }`;

      if (onRecordRoll) {
        onRecordRoll({
          id: generateId(),
          timestamp: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          label: rollLabel,
          d10s: r.dice,
          baseVal: baseValue,
          modifier: currentEffMod,
          total: computedTotal,
          target: effS ?? undefined,
          eg: computedEg,
          isTriumph: r.isCrit,
          isPatzer: r.isFumble,
        });
      }
    }, WURF_DAUER_MS);
  };

  const handleRoll = () => {
    setSplinterBonusSpent(false);
    setMondGenutzt(false);
    setMondBonus(0); setBegabtBonus(null); setWeissagungVorgemerkt(false);
    executeRoll(false);
  };

  const handleSplinterBonus = () => {
    if (splitterPoints < 1 || splinterBonusSpent) return;
    if (onSpendSplitterPoint) {
      onSpendSplitterPoint(`+${spPunkte} auf Probe${spResonanz ? ' (mit Resonanz eines Gefährten)' : ''} (${skillName})`);
    }
    setSplinterBonusSpent(true);

    if (result && onRecordRoll) {
      const newEffMod = conditionMalusTotal + situativ.summe + extraModifier + spPunkte + spellBonusTotal + anwendungBonus.wert;
      const newComputedTotal = baseValue + result.result + newEffMod;
      const newComputedEg = egFuer(newComputedTotal, result.isFumble, result.isCrit);

      const activeConditionLabels = modifiersList
        .filter((m) => m.active)
        .map((m) => `${m.label} (${m.malus >= 0 ? `+${m.malus}` : m.malus})`);
      activeConditionLabels.push(...situativ.labels, ...anwendungBonus.labels, ...(anwendungTitel ? [`Anwendung: ${anwendungTitel}`] : []));

      const activeSpellBonusLabels = spellBonuses
        .filter((b) => activeSpellBonusIds.has(b.id))
        .map((b) => `${b.source} (+${b.bonus})`);
      activeConditionLabels.push(...activeSpellBonusLabels);
      activeConditionLabels.push(`Splitterpunkt +${spPunkte}`);

      onRecordRoll({
        id: generateId(),
        timestamp: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        label: `${skillName} (${rollType === 'standard' ? 'Standard' : rollType === 'safe' ? 'Sicherheit' : 'Risiko'}) [${activeConditionLabels.join(', ')}]`,
        d10s: result.dice,
        baseVal: baseValue,
        modifier: newEffMod,
        total: newComputedTotal,
        target: effS ?? undefined,
        eg: newComputedEg,
        isTriumph: result.isCrit,
        isPatzer: result.isFumble,
      });
    }
  };

  const total = result ? baseValue + result.result + effectiveModifier : null;
  // Ergebnis nach dem Wurf in den sichtbaren Bereich rücken (auf dem Handy steht es sonst unter dem Rand)
  useEffect(() => {
    if (!isRolling && result) (document.querySelector('[data-testid="wurf-ergebnis"]') as HTMLElement | null)?.scrollIntoView?.({ block: 'nearest' });
  }, [isRolling, result]);
  const egResult =
    total !== null && result && effS !== null && probenArt !== 'vergleichend'
      ? calcEG(total, effS, result.isFumble, result.isCrit, ohnePunkte, knappMisslungen, gruppiertMax)
      : null;
  // Auswirkung: einfache Probe; mit Anwendung auch erweitert (Sturz, Schaden) und vergleichend (Handeln und Feilschen)
  const auswirkungsWurf = (() => {
    if (probenArt === 'einfach' || (anwendungTitel && probenArt === 'erweitert')) return egResult ? { differenz: egResult.differenz, eg: egResult.eg, patzer: egResult.hasFumbleModifier } : null;
    if (anwendungTitel && probenArt === 'vergleichend' && total !== null && result && effS !== null) {
      const v = vergleich(total, effS, result.isFumble, result.isCrit);
      if (!v || v.ausgang === 'gleichstand') return null;
      return { differenz: v.wert - effS, eg: v.ausgang === 'sieg' ? v.eg : -v.eg, patzer: false };
    }
    return null;
  })();

  // Eigene Figur auf dem Spielbrett: Hier schließt nichts den Wurf ab, sie rückt deshalb beim Schließen weiter
  const [patzer, setPatzer] = useState<PatzerErgebnis | null>(null);
  useEffect(() => setPatzer(null), [result]);
  const stufeAbwehr = abwehr && egResult ? abwehrStufe(egResult.differenz, egResult.eg, egResult.hasFumbleModifier) : null;
  const imKampf = fertigkeitsTicks(fertigkeit ?? skillName, undefined, tickKx.aenderungen)
    .flatMap((a) => { const n = /^\s*(\d+)\s*Ticks?\b/.exec(a.dauer); return n ? [{ text: a.titel, ticks: Number(n[1]) + tickKx.benommen }] : []; });
  const figur = useFigurBewegen({
    aktiv: wuerfelnder === 'held', reaktion: !!abwehr, patzer: patzerTicks(patzer),
    ticks: ticks ?? (abwehr ? abwehrDauer(abwehr, stufeAbwehr ?? 'gelungen') : imKampf.find((a) => a.text === anwendungTitel)?.ticks ?? null),
    varianten: abwehr ? tickKx.aenderungen.filter((a) => abwehr.nahkampf && a.ziel === 'handlung' && a.nur && a.ticks !== undefined && a.handlung === 'Aktive Abwehr').map((a) => ({ text: a.quelle, ticks: a.ticks! + tickKx.benommen })) : imKampf,
  });
  const ziehen = () => { if (result) figur.bewege(); };
  const schliessen = () => { ziehen(); onClose(); };
  const abschliessen = (aktion: () => void) => { ziehen(); aktion(); onClose(); };

  return (
    <Dialog titel={skillName} untertitel="Fertigkeitsprobe" onSchliessen={schliessen} breite="schmal"
      fuss={figur.figur && !isRolling && result ? <FigurHaken f={figur} lage="fuss"><Knopf art="primaer" className="ml-auto" data-testid="probe-fertig" onClick={schliessen}>Fertig</Knopf></FigurHaken> : undefined}>
          {/* Basiswert Info */}
          <div className="bg-seite rounded-knopf p-3 text-sm space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-schrift font-medium">Basiswert:</span>
            <span className="font-bold text-lg text-schrift">{baseValue}</span>
          </div>
          {effectiveModifier !== 0 && (
            <div className="flex justify-between items-center pt-1 border-t border-rahmen">
              <span className="text-schrift font-medium">Gesamt-Modifikator:</span>
              <span className={`font-bold ${effectiveModifier < 0 ? 'text-schrift' : 'text-schrift'}`}>
                {effectiveModifier >= 0 ? `+${effectiveModifier}` : effectiveModifier}
              </span>
            </div>
          )}
        </div>

        {/* Dauer im Kampf (Stand 105): Anwendungen mit Ticks aus dem Paket, sonst legt die Spielleitung die Dauer fest */}
        {!abwehr && (() => {
          const r = tickregeln();
          const l = fertigkeitsTicks(fertigkeit ?? skillName, undefined, wuerfelnder === 'begleiter' ? [] : tickKx.aenderungen);
          if (!r?.sonstiges && !l.length) return null;
          return (
            <div className="text-xs text-leise flex items-start gap-1.5" data-testid="fertigkeit-ticks" title={l[0]?.quelle ?? r?.sonstiges?.quelle}>
              <Clock size={12} className="text-gold shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Im Kampf: {l.map((a) => `${a.titel} ${a.dauer}`).join(' · ')}{l.length && r?.sonstiges ? '; sonst ' : ''}
                {r?.sonstiges && `Dauer legt die Spielleitung fest (${r.sonstiges.art}, Probe ${r.sonstiges.probeKontinuierlich})`}
                {wuerfelnder === 'held' && tickKx.benommen > 0 && `; Benommen: jede Handlung +${tickKx.benommen} ${tickKx.benommen === 1 ? 'Tick' : 'Ticks'}`}
              </span>
            </div>
          );
        })()}

        {/* Aktive Zauber-Wirkungen (GRW: Bärenstärke, Katzenreflexe, Sinne verstärken, etc.) */}
        {spellBonuses.length > 0 && (
          <div className="bg-erhoeht rounded-karte p-3 mb-3 border border-rahmen">
            <div className="flex justify-between items-center mb-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-schrift fantasy-font flex items-center gap-1.5">
                <Sparkles size={14} className="text-magie" /> Aktive Zauber-Wirkungen
              </span>
              <span className="text-xs font-bold tabular-nums px-2 py-0.5 rounded-knopf border bg-magie-grund text-schrift border-magie">
                Bonus: +{spellBonusTotal}
                {spellBonusRoh > spellBonusTotal && ` (von +${spellBonusRoh})`}
              </span>
            </div>
            <p className="text-xs text-schrift mb-2 leading-relaxed">
              Aus aktiven Zaubern. Anklicken zum Ab- oder Zuwählen; durchgestrichene gelten nur in bestimmten Lagen.
              {spellBonusRoh > spellBonusTotal && ` Zauberboni sind auf den Höchstbonus +${hoechstbonusZauber} begrenzt (GRW S. 18).`}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {spellBonuses.map((b) => {
                const isActive = activeSpellBonusIds.has(b.id);
                return (
                  <Wahlknopf gewaehlt={isActive} mittig key={b.id} onClick={() => toggleSpellBonus(b.id)} title={`${b.description} (Klicken zum ${isActive ? 'Abwählen' : 'Aktivieren'})`} className="text-xs font-bold">
                    {isActive ? (
                      <Check size={12} strokeWidth={3} className="shrink-0 text-magie" />
                    ) : (
                      <X size={12} strokeWidth={3} className="shrink-0 text-leise" />
                    )}
                    <span>{b.source}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-knopf text-[11px] tabular-nums font-bold ${
                        isActive ? 'bg-black/25 text-schrift' : 'bg-rahmen text-schrift'
                      }`}
                    >
                      +{b.bonus}
                    </span>
                  </Wahlknopf>
                );
              })}
            </div>
          </div>
        )}

        {/* Zustands- & Wundabzüge (D&D Beyond Style: automatisch eingerechnet und einzeln abwählbar) */}
        <SituativeBoni boni={situativ.boni} gewaehlt={situativ.gewaehlt} onToggle={situativ.umschalten} typen={situativ.typen} zielTypus={situativ.zielTypus} onZielTypus={situativ.setZielTypus} />

        {modifiersList.length > 0 && (
          <div className="bg-seite rounded-karte p-3 mb-3 border border-rahmen">
            <div className="flex justify-between items-center mb-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-schrift fantasy-font flex items-center gap-1.5">
                <Zap size={14} className="text-gold" /> Aktive Zustände & Wunden
              </span>
              <span
                className={`text-xs font-bold tabular-nums px-2 py-0.5 rounded-knopf border ${
                  modifiersList.some((m) => (m.source === 'wound' || m.id === 'wound_penalty') && m.active) || conditionMalusTotal < 0
                    ? 'bg-schaden-grund text-schrift border-schaden'
                    : 'bg-erhoeht text-schrift border-rahmen'
                }`}
              >
                Abzug: {conditionMalusTotal >= 0 ? `+${conditionMalusTotal}` : conditionMalusTotal}
              </span>
            </div>
            <p className="text-xs text-leise mb-2 leading-relaxed">
              Automatisch vorausgewählt. Klicke auf einen Zustand, um ihn für diese Probe abzuwählen:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {modifiersList.map((m) => {
                const isWound = m.source === 'wound' || m.id === 'wound_penalty';
                const isBehinderung = m.source === 'behinderung' || m.id === 'behinderung';
                return (
                  <Wahlknopf
                    key={m.id}
                    gewaehlt={m.active}
                    ton={isWound || isBehinderung ? 'gefahr' : 'gold'}
                    mittig
                    onClick={() => toggleModifier(m.id)}
                    title={`${m.description || m.label} (Klicken zum ${m.active ? 'Abwählen' : 'Aktivieren'})`}
                    className={`px-2.5 text-xs font-bold ${m.active ? '' : 'text-leise line-through'}`}
                  >
                    {m.active ? (
                      <Check
                        size={12}
                        strokeWidth={3}
                        className={`shrink-0 ${isWound || isBehinderung ? 'text-schrift' : 'text-gold'}`}
                      />
                    ) : (
                      <X size={12} strokeWidth={3} className="shrink-0 text-leise" />
                    )}
                    <span>{m.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-knopf text-[11px] tabular-nums font-bold ${
                        m.active
                          ? isWound || isBehinderung
                            ? 'bg-black/25 text-schrift'
                            : 'bg-flaeche text-schrift'
                          : 'bg-rahmen text-schrift'
                      }`}
                    >
                      {m.malus > 0 ? `+${m.malus}` : m.malus}
                    </span>
                  </Wahlknopf>
                );
              })}
            </div>
          </div>
        )}

        {/* Situativer Zusatz-Modifier + Schwierigkeit */}
        <div className="flex gap-3 mb-4">
          <label className="block flex-1">
            <span className="block text-xs uppercase text-leise font-bold mb-1">
              Situativer Zusatz-Mod.
            </span>
            <input
              type="number"
              value={extraModifierStr}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                setExtraModifierStr(e.target.value);
                const n = parseInt(e.target.value, 10);
                setExtraModifier(isNaN(n) ? 0 : n);
              }}
              className="w-full bg-flaeche border border-rahmen rounded-knopf px-3 py-1.5 text-schrift font-bold focus:outline-none focus:border-rahmen"
            />
          </label>
          <label className="block flex-1" title={schwierigkeitHinweis}>
            <span className="block text-xs uppercase text-leise font-bold mb-1">
              {probenArt === 'vergleichend' ? 'Ergebnis Kontrahent' : 'Schwierigkeit (optional)'}
            </span>
            <input
              type="number"
              value={schwierigkeitStr}
              placeholder="—"
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                setSchwierigkeitStr(e.target.value);
                const n = parseInt(e.target.value, 10);
                setSchwierigkeit(isNaN(n) ? null : n);
              }}
              className="w-full bg-flaeche border border-rahmen rounded-knopf px-3 py-1.5 text-schrift font-bold focus:outline-none focus:border-rahmen"
            />
          </label>
        </div>

        {gruppiert && (
          <label className="mb-3 flex flex-wrap items-center gap-2 text-xs text-leise" title={`Gruppierte Fertigkeit (${gruppiert.quelle})`}>
            Meisterschaft im Schwerpunkt dieser Probe
            <select value={gruppiertWahl} onChange={(e) => setGruppiertWahl(e.target.value)} data-testid="gruppiert-wahl"
              className="bg-flaeche border border-rahmen rounded-knopf px-2 py-0.5 text-schrift">
              <option value="">keine passende (höchstens {gruppiert.ohne} EG)</option>
              {gruppiertOptionen.map((o) => <option key={o.schluessel} value={o.schluessel}>{o.text} ({o.maxEg === null ? 'beliebig viele EG' : `höchstens ${o.maxEg} EG`})</option>)}
            </select>
          </label>
        )}
        {wuerfelnder === 'held' && !abwehr && (
          <AnwendungWahl fertigkeit={fertigkeit ?? skillName} schwierigkeit={schwierigkeit} titel={anwendungTitel} setTitel={setAnwendungTitel} setArt={setProbenArt}
            setSchwierigkeit={(n) => { setSchwierigkeit(n); setSchwierigkeitStr(String(n)); }} onBonus={setAnwendungBonus} onZielFp={setZielVorschlag} initialTitel={initialAnwendung} onAufwand={setAufwandFaktor} onErsatz={setErgebnisErsatz} onZeitraum={setZeitraumVorschlag} />
        )}

        <ProbenartWahl art={probenArt} setArt={setProbenArt} schwierigkeit={schwierigkeit} anwendungTitel={anwendungTitel} zielVorschlag={zielVorschlag} zeitraumVorschlag={zeitraumVorschlag}
          setSchwierigkeit={(n) => { setSchwierigkeit(n); setSchwierigkeitStr(String(n)); }}
          fertigkeit={fertigkeit ?? skillName} attributsumme={attributsumme} vorhabenId={vorhabenId} setVorhabenId={setVorhabenId}
          mitVorhaben={wuerfelnder === 'held' && !abwehr} />

        {/* Roll type selection */}
        <div className="mb-4">
          <label className="block text-xs uppercase text-leise font-bold mb-2">Wurfart</label>
          <div className="flex gap-2">
            {([
              { key: 'standard', label: 'Standard' },
              { key: 'safe', label: 'Sicherheit' },
              { key: 'risk', label: 'Risiko' },
            ] as { key: RollType; label: string }[]).map(({ key, label }) => (
              <Wahlknopf gewaehlt={rollType === key} mittig key={key} onClick={() => setRollType(key)} disabled={!!wurfZwang && key !== wurfZwang.art} className="flex-1 text-sm font-bold">
                {label}
              </Wahlknopf>
            ))}
          </div>
          <p className="text-xs text-leise mt-1">
            {rollType === 'standard' && '2W10 addieren. ≤3 = Patzer, ≥19 = Triumph.'}
            {rollType === 'safe' && '2W10, nur höchster zählt. Kein Patzer/Triumph.'}
            {rollType === 'risk' && '4W10, niedrigste 2 prüfen (Patzer?), sonst höchste 2 addieren.'}
            {grossmeister && ' Großmeister: +1 W10 (zählt nicht für Patzer, sonst gelten die besten Würfel).'}
          </p>
          {wurfZwang && <p className="text-xs text-schrift mt-1" data-testid="wurfart-zwang">{wurfZwang.zustand}: nur {wurfZwang.art === 'safe' ? 'Sicherheitswurf' : wurfZwang.art === 'risk' ? 'Risikowurf' : 'Standardwurf'} erlaubt.</p>}
        </div>

        {/* Vor dem Wurf: Gunst des reichen Mannes (beiseitegelegte Würfel), Freundschaft der Trabanten (geliehene Punkte) */}
        {wuerfelnder === 'held' && (
          <div className="mb-4 space-y-2" data-testid="vor-dem-wurf">
            {beiseite.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-bold text-leise">Beiseitegelegter Würfel:</span>
                {beiseite.map((x, i) => (
                  <Wahlknopf key={i} gewaehlt={eigenerWuerfel === i} className="text-xs" data-testid={`beiseite-${i}`}
                    onClick={() => { setEigenerWuerfel(eigenerWuerfel === i ? null : i); setFremderWuerfel(''); }}>{x}</Wahlknopf>
                ))}
                <span className="text-leise">(ein Würfel weniger)</span>
              </div>
            )}
            {fremdeGunst && eigenerWuerfel === null && (
              <label className="flex items-center gap-1.5 text-xs" title={fremdeGunst.text}>
                <span className="font-bold text-leise">Würfel eines Gefährten ({fremdeGunst.zeichen}, {fremdeGunst.kosten} SP):</span>
                <input type="number" min={1} max={10} value={fremderWuerfel} onChange={(e) => setFremderWuerfel(e.target.value)}
                  className="w-14 px-2 py-1 rounded-knopf border border-rahmen bg-erhoeht text-schrift" data-testid="fremder-wuerfel" />
              </label>
            )}
            <details className="text-xs">
              <summary className="cursor-pointer text-leise font-bold">Geliehene Fertigkeitspunkte (Freundschaft der Trabanten)</summary>
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                <Wahlknopf gewaehlt={leihArt === 'punkte'} className="text-xs" onClick={() => setLeihArt(leihArt === 'punkte' ? '' : 'punkte')}
                  title="Ein Gefährte verleiht seine Fertigkeitspunkte für diese Probe">Punkte</Wahlknopf>
                <Wahlknopf gewaehlt={leihArt === 'wert'} className="text-xs" onClick={() => setLeihArt(leihArt === 'wert' ? '' : 'wert')}
                  title="Verstärkt: der komplette Fertigkeitswert des Gefährten">Fertigkeitswert</Wahlknopf>
                {eigeneFreundschaftGeheim && (
                  <Wahlknopf gewaehlt={leihArt === 'geheim'} className="text-xs" onClick={() => setLeihArt(leihArt === 'geheim' ? '' : 'geheim')}
                    title={eigeneFreundschaftGeheim.text}>Geheime Gabe ({eigeneFreundschaftGeheim.kosten} SP)</Wahlknopf>
                )}
                {leihArt && (
                  <input type="number" min={0} value={leihWert} onChange={(e) => setLeihWert(e.target.value)} aria-label="Geliehener Wert"
                    className="w-16 px-2 py-1 rounded-knopf border border-rahmen bg-erhoeht text-schrift" data-testid="leih-wert" />
                )}
                {leihArt && leihWert !== '' && <span className="text-leise">Basis {grundwert} → {baseValue}</span>}
              </div>
            </details>
          </div>
        )}

        {/* Roll button */}
        <div className={`shrink-0 ${result ? '' : 'sticky -bottom-5 z-10 -mx-5 px-5 py-3 bg-flaeche border-t border-rahmen'}`}>
          <Knopf art="primaer" onClick={handleRoll} disabled={isRolling} className="w-full text-base">
            <DiceIcon size={20} stroke="currentColor" /> Würfeln!
          </Knopf>
        </div>

        {/* Dice rolling animation */}
        {isRolling && <WuerfelRollen anzahl={diceCount} />}

        {/* Result */}
        {!isRolling && result && total !== null && (
          <div data-testid="wurf-ergebnis" className="bg-flaeche rounded-karte border border-gold p-4 text-center space-y-2">
            {result.isFumble && (
              <div className="roll-patzer-banner font-bold py-2.5 px-4 rounded-knopf text-lg fantasy-font tracking-wide flex items-center justify-center gap-2">
                
                <span className="tracking-widest font-black">PATZER!</span>
              </div>
            )}
            {result.isCrit && !result.isFumble && (
              <div className="roll-triumph-banner font-bold py-2.5 px-4 rounded-knopf text-lg fantasy-font tracking-wide flex items-center justify-center gap-2">
                
                <span className="tracking-widest font-black">TRIUMPH!</span>
              </div>
            )}
            <div className="flex justify-center gap-3 mb-2">
              {result.dice.map((v, i) => (
                <D10Face
                  key={i}
                  value={v}
                  dimmed={rollType === 'risk' && i < 2}
                />
              ))}
            </div>
            <div className="text-sm font-medium text-leise dark:text-schrift">
              <span className="font-semibold text-schrift dark:text-schrift">{baseValue}</span> (Basis) +{' '}
              <span className="font-semibold text-schrift dark:text-schrift">{result.result}</span> (Wurf){' '}
              {effectiveModifier !== 0 ? (
                <span className={effectiveModifier < 0 ? 'text-schrift dark:text-schaden font-bold tabular-nums' : 'text-schrift dark:text-unverletzt font-bold tabular-nums'}>
                  {effectiveModifier >= 0 ? `+ ${effectiveModifier}` : `− ${Math.abs(effectiveModifier)}`} (Mod.)
                </span>
              ) : ''}
            </div>
            <div className="text-5xl font-black tabular-nums text-schrift dark:text-schrift tracking-tight py-1">{total}</div>

            {/* Splitterpunkt einsetzen (GRW Splittermond) */}
            {onSpendSplitterPoint && (
            <div className="mt-3 pt-3 border-t border-rahmen bg-erhoeht -mx-4 -mb-2 p-3 rounded-b-karte border-b border-rahmen">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-schrift fantasy-font flex items-center gap-1">
                  <Sparkles size={14} className="text-gold" /> Splitterpunkte
                </span>
                <span className="text-xs font-bold tabular-nums text-schrift bg-erhoeht border border-rahmen px-2 py-0.5 rounded-knopf">
                  Vorrat: {splitterPoints} SP
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                {/* Option 1: +3 Bonus auf diese Probe */}
                <Knopf
                  art={splinterBonusSpent ? 'sekundaer' : 'primaer'}
                  onClick={handleSplinterBonus}
                  disabled={splitterPoints < 1 || splinterBonusSpent}
                  title={
                    splinterBonusSpent
                      ? 'Splitterpunkt-Bonus (+3) bereits für diese Probe angewendet'
                      : splitterPoints < 1
                      ? 'Keine Splitterpunkte mehr verfügbar'
                      : `1 SP einsetzen für +${spPunkte} auf dieses Würfelergebnis`
                  }
                  className="flex-1 text-xs font-bold"
                >
                  <Sparkles size={14} />
                  <span>{splinterBonusSpent ? `✓ +${spPunkte} SP aktiv` : `Splitterpunkt: +${spPunkte} (1 SP)`}</span>
                </Knopf>
                {res && !splinterBonusSpent && (
                  <Wahlknopf gewaehlt={spResonanz} className="text-xs" data-testid="sp-resonanz" onClick={() => setSpResonanz((x) => !x)}
                    title={`Ein Gefährte verstärkt die Splittergabe mit einem eigenen Splitterpunkt (Resonanz, ${res.quelle})`}>
                    Resonanz: +{res.verstaerkung.probenbonus}
                  </Wahlknopf>
                )}

                {begabt.map((b) => (
                  <Wahlknopf key={b.quelle} gewaehlt={begabtBonus?.quelle === b.quelle} className="text-xs" data-testid="sp-begabt"
                    disabled={!!begabtBonus || splitterPoints < b.splitterpunkte || b.wert <= 0}
                    title={`Splitterpunkt nachträglich: Bonus in Höhe von ${b.attribut} auf diese Probe (Meisterschaft ${b.quelle})`}
                    onClick={() => { onSpendSplitterPoint(`${b.quelle} (${skillName})`, b.splitterpunkte); setBegabtBonus({ quelle: b.quelle, wert: b.wert }); }}>
                    {b.quelle}: +{b.wert} ({b.splitterpunkte} SP)
                  </Wahlknopf>
                ))}
                {wuerfelnder === 'held' && (
                  <Mondgabe art={rollType} ergebnis={result} wundabzug={woundPenalty} splitterpunkte={splitterPoints} genutzt={mondGenutzt}
                    onEinsatz={(grund, a) => {
                      onSpendSplitterPoint(`${grund} (${skillName})`, a.kosten);
                      setMondGenutzt(true);
                      if (a.ergebnis) setResult(a.ergebnis);
                      if (a.bonus) setMondBonus(a.bonus);
                    }} />
                )}

              </div>
            </div>
            )}

            {weissagung && egResult && egResult.eg >= 0 && effS !== null && effS >= weissagung.schwierigkeit && charCtx && (
              <div className="mt-2 text-xs flex flex-wrap items-center gap-2" data-testid="weissagung">
                <span className="text-leise">{weissagung.quelle}: Bonus {weissagung.bonus + weissagung.jeEg * Math.max(0, egResult.eg)} für einen späteren Wurf ({weissagung.dauer === '24h' ? '24 Stunden' : weissagung.dauer}{weissagung.einmalig ? ', einmal' : ''}{weissagung.fuerGefaehrten ? '; auch für einen Gefährten' : ''})</span>
                <Knopf art="sekundaer" eng disabled={weissagungVorgemerkt} onClick={() => {
                  const wert = weissagung.bonus + weissagung.jeEg * Math.max(0, egResult.eg);
                  charCtx.dispatch({ type: 'PLAY_FELDER', payload: { vorgemerkteBoni: [...(charCtx.state.playState.vorgemerkteBoni ?? []),
                    { id: `weissagung-${Date.now()}`, quelle: weissagung.quelle, wert, dauer: weissagung.dauer as never, fertigkeiten: [], einmal: weissagung.einmalig, bedingung: weissagung.einmalig ? 'einmal, nachträglich' : undefined }] } });
                  setWeissagungVorgemerkt(true);
                }}>{weissagungVorgemerkt ? 'Vorgemerkt' : 'Vormerken'}</Knopf>
              </div>
            )}
            {/* EG block – only when Schwierigkeit was provided */}
            {egResult && (
              <div className="mt-3 pt-3 border-t border-rahmen space-y-1">
                <div className="text-3xl font-bold text-schrift">
                  EG: {egResult.eg >= 0 ? '+' : ''}{egResult.eg}
                </div>
                <div className="inline-block rounded-knopf px-3 py-1 text-sm font-bold bg-erhoeht text-schrift border border-gold">
                  {egResult.qualitaetEmoji} {egResult.qualitaet}
                </div>
                {egResult.hasFumbleModifier && (
                  <div className="text-xs text-schrift font-medium">
                    Patzer: −3 EG, max. −1 EG
                  </div>
                )}
                {egResult.hasCritModifier && (
                  <div className="text-xs text-gold font-medium">
                    Triumph: +3 EG
                  </div>
                )}
                <div className="text-xs text-leise font-medium">
                  Differenz: {egResult.differenz >= 0 ? '+' : ''}{egResult.differenz} (Schwierigkeit {effS})
                </div>
                {egResult.begrenzt && (
                  <div className="text-xs text-schrift" data-testid="ohne-punkte">Ohne Fertigkeitspunkte höchstens 0 EG; die EG eines Triumphs zählen trotzdem (GRW S. 18).</div>
                )}
                {egResult.gruppiertBegrenzt && gruppiert && (
                  <div className="text-xs text-schrift" data-testid="gruppiert-begrenzt">Gruppierte Fertigkeit: höchstens {gruppiertMax} EG {gruppiertWahl ? 'mit dieser Meisterschaft im Schwerpunkt' : 'ohne Meisterschaft im Schwerpunkt'}; die EG eines Triumphs zählen trotzdem ({gruppiert.quelle}).</div>
                )}
                {egResult.knapp && (
                  <Wahlknopf gewaehlt={knappMisslungen} className="text-xs" data-testid="knapp-als-misserfolg" onClick={() => setKnappMisslungen(!knappMisslungen)}
                    title="Etwa wenn die Folgen einer knapp misslungenen Probe nicht erstrebenswert sind (GRW S. 17)">
                    Als misslungene Probe mit −1 EG werten
                  </Wahlknopf>
                )}
              </div>
            )}

            {result && total !== null && (
              <ProbenartErgebnis art={probenArt} total={total} schwierigkeit={effS} patzer={result.isFumble} triumph={result.isCrit} vorhabenId={vorhabenId} wurf={result}
                beiSieg={beiSieg ? { label: beiSieg.label, aktion: () => abschliessen(beiSieg.aktion) } : undefined} />
            )}

            {onUebernehmen && egResult && (
              <Knopf art="primaer" className="w-full mt-2" data-testid="probe-uebernehmen" onClick={() => abschliessen(() => onUebernehmen(egResult.ergebnis))}>
                Ergebnis übernehmen ({egResult.qualitaet}, {egResult.eg >= 0 ? '+' : ''}{egResult.eg} EG)
              </Knopf>
            )}

            {!abwehr && !onUebernehmen && auswirkungsWurf && wuerfelnder !== 'begleiter' && (
              <AuswirkungAnzeige fertigkeit={fertigkeit ?? skillName} differenz={auswirkungsWurf.differenz} eg={auswirkungsWurf.eg} patzer={auswirkungsWurf.patzer}
                anwendungTitel={anwendungTitel} erweitert={probenArt === 'erweitert'} aufwandFaktor={aufwandFaktor} ergebnisErsatz={ergebnisErsatz} vorFolgeprobe={ziehen}
                onWiederholen={(malus, kumulativ) => {
                  ziehen();
                  // erneuter Versuch (GRW S. 106–139): Malus auf den Zusatz-Modifikator, kumulativ bei jedem weiteren Versuch
                  if (!kumulativ && wiederholt) { setResult(null); return; }
                  setWiederholt(true);
                  setExtraModifier((m) => m + malus);
                  setExtraModifierStr((x) => String((Number(x) || 0) + malus));
                  setResult(null);
                }} />
            )}
            {abwehr && egResult && (() => {
              const gelungen = egResult.differenz >= 0 && !egResult.hasFumbleModifier;
              const sprung = abwehr.widerstand === 'Schaden';
              // Ergebnis der Aktiven Abwehr (GRW S. 138): knapp misslungen erhöht trotzdem um 1
              const stufe = abwehrStufe(egResult.differenz, egResult.eg, egResult.hasFumbleModifier);
              const plus = gelungen ? abwehrErhoehung(abwehr, gelungen, egResult.eg, abwehr.defensivEg) : sprung ? 0 : knappBonus(stufe);
              return (
                <div data-testid="abwehr-ergebnis" title={abwehr.quelle}
                  className={`mt-2 rounded-knopf px-4 py-2 text-sm font-bold border text-schrift ${gelungen ? 'border-unverletzt' : 'border-schaden'} bg-erhoeht`}>
                  {plus > 0
                    ? sprung
                      ? `Schaden um ${plus} senken`
                      : `${abwehr.widerstand} gegen diesen Angriff: ${abwehr.wert} → ${abwehr.wert + plus} (+${plus})`
                    : sprung ? 'Kein Schaden abgewendet' : `${abwehr.widerstand} bleibt ${abwehr.wert}`}
                  {gelungen && abwehr.defensivEg > 0 && <span className="block text-xs font-medium text-leise">davon {abwehr.egQuelle ?? 'Defensiv'}: +{abwehr.defensivEg} EG</span>}
                  {!sprung && <AbwehrFolgen abwehr={abwehr} stufe={stufe} onPatzer={setPatzer} mitFigur={!!figur.figur} />}
                </div>
              );
            })()}

            {/* Probe outcome – shown automatically when Schwierigkeit + outcome labels are set */}
            {probeOutcomeLabels && schwierigkeit !== null ? (
              total >= schwierigkeit ? (
                <div className="mt-2 space-y-2">
                  <div className="bg-erhoeht border border-unverletzt rounded-knopf px-4 py-2 text-schrift font-bold text-sm ">
                    {probeOutcomeLabels.success}
                  </div>
                  {onSuccess && successLabel && (
                    <Knopf
                      onClick={() => abschliessen(onSuccess)}
                      className="w-full"
                    >
                      {successLabel}
                    </Knopf>
                  )}
                </div>
              ) : (
                <div className="mt-2 space-y-2">
                  <div className="bg-erhoeht border border-schaden rounded-knopf px-4 py-2 text-schrift font-bold text-sm ">
                    {probeOutcomeLabels.failure}
                  </div>
                  {onFailure && (
                    <Knopf art="gefahr"
                      onClick={() => abschliessen(onFailure)}
                      className="w-full"
                    >
                      Bewusstlos setzen & schließen
                    </Knopf>
                  )}
                </div>
              )
            ) : (
              onSuccess && successLabel && (
                <Knopf
                  onClick={() => abschliessen(onSuccess)}
                  className="mt-2"
                >
                  {successLabel}
                </Knopf>
              )
            )}
          </div>
        )}
    </Dialog>
  );
};

