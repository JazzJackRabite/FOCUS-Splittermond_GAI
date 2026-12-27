import { nTicks } from '../../regelwerk/tickText';
import { anzahl } from '../../utils/worte';
import { erzwungeneWurfart } from '../../regelwerk/zustaende';
import { KreaturContext } from '../../context/KreaturContext';
import { gelegenheitsangriff, schildSchadenFolge, schildManoever } from '../../regelwerk/spieltisch';
import { Auswahl, Dialog, Dialogfenster, Dialoghintergrund, Dialogkopf, Knopf, Marke, Wahlknopf, useEscape } from '../../fundament';
import { waffenAttribute } from '../../regelwerk/ausruestung';
import React, { useState, useMemo, useEffect, useId, useContext } from 'react';
import {
  Sword,
  Shield,
  Target,
  Dice1,
  Sparkles,
  Zap,
  Check,
  X,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  HelpCircle,
  Flame,
  Award,
} from 'lucide-react';
import type { Mastery, StatusCondition, ChanneledSpell } from '../../types';
import type { RollEntry } from './DiceLog';
import { getActiveRollModifiers } from '../../utils/conditionModifiers';
import {
  begrenzeZauberbonus,
  combineDamageFormula,
  getActiveSpellRollBonuses,
  getSpellWeaponDamageBonus,
  istWaffenlos,
  zauberHoechstbonus,
} from '../../utils/magicRules';
import { staerkenFeld } from '../../regelwerk/staerkenfelder';
import { CharacterContext } from '../../context/CharacterContext';
import { angriffsTicks, dauerNachErgebnis, gleicheFertigkeit, herausragendTicks, wirksameWgs, zustandsTicks, type WaffenInfo } from '../../regelwerk/tickkosten';
import { folgeangriff, geisterangriff, geschosseFuer, kampfstile, nachtraeglich, rueckstossWeniger, type Folgeangriff } from '../../regelwerk/angriffslage';
import { beitragImKampf, helferMeisterschaften, helferRegel } from '../../regelwerk/kampfbeginn';
import { TickZeile, useTickKontext } from './Ticks';
import {
  calculateAttackEG,
  getAvailableCombatManeuvers,
  parseWeaponDamage,
  executeAttackDamageRoll,
  isMeleeWeapon,
  manoeverRegeln,
  wuchtangriffJeEg,
  kombiniereManoever,
  egBeiMehrerenZielen,
  manoeverHinzufuegbar,
  type AngreiferWerte,
  type CombatManeuver,
  type AttackEGCalculation,
  type DamageRollResult,
} from '../../utils/combatRules';
import { toast } from 'react-hot-toast';

export interface AttackWeaponData {
  id?: string;
  name: string;
  weaponSkill?: string;
  skill?: string;
  damage?: string;
  wgs?: number | string;
  range?: string;
  attributes?: string;
  category?: string;
  equipped?: boolean;
  /** in der Nebenhand / zweite Waffe */
  falscheHand?: boolean;
}

export interface AttackTargetConfig {
  weapon: AttackWeaponData;
  skillName: string;
  skillTotal: number;
  /** Fertigkeitspunkte der Kampffertigkeit (0: höchstens 0 EG, GRW S. 18) */
  fertigkeitspunkte?: number;
  customBonus?: number;
  targetVTD?: number;
  /** Meisterschaft Großmeister in der Waffenfertigkeit: zusätzlicher W10 */
  grossmeister?: boolean;
  /** nur freie Manöver (z. B. Schildstoß, GRW S. 161): Begründung für die Anzeige */
  nurFreieManoever?: string;
  /** Kampffertigkeit für Meisterschaften, wenn `skillName` nur die Beschriftung ist (Kreaturen: „Bär: Körper“ → Handgemenge) */
  regelFertigkeit?: string;
  /** was beim Öffnen schon gewählt ist (Knopf in „Handlungen im Kampf“): Gelegenheitsangriff, Ticks für Lücke suchen oder Zielen */
  vorgabe?: { gelegenheit?: boolean; vorbereitung?: number };
  /** feste Schwierigkeiten der Gegenproben je Meisterschaft (Kreaturen, GRW S. 263: „Umreißen [Schwierigkeit 20]“) */
  schwierigkeiten?: Record<string, number>;
  /** weiterer Angriff nach einem gelungenen Manöver (Klingenwirbel, Mehrfachwurf): ohne eigene Ticks, nur freie Manöver */
  folge?: Folgeangriff;
}

/** Folgen für den Angreifer, die nicht vom Treffer abhängen */
interface NachDemAngriff {
  /** Benommen durch die eigene Waffe */
  benommen?: { stufe: number; quelle: string };
  /** als Nächstes gleich den weiteren Angriff öffnen */
  weiter?: Folgeangriff;
}

export interface AttackSuccessResult extends NachDemAngriff {
  weapon: AttackWeaponData;
  maneuver: CombatManeuver;
  totalRoll: number;
  targetVTD: number;
  differenz: number;
  eg: number;
  egDamageSpent: number;
  /** Störender Angriff: EG, je +3 auf die Entschlossenheit-Probe des Ziels (GRW S. 161) */
  egStoerendSpent: number;
  /** Betäubungsschlag (1 EG): Schaden als Betäubungsschaden */
  betaeubungsschlag: boolean;
  /** alle angesagten Meisterschafts-Manöver (GRW S. 161: mehrere gegen denselben Widerstand) */
  maneuvers: CombatManeuver[];
  /** weitere EG für angesagte Manöver (z. B. Abdrängen je 0,5 m), Summe */
  egManoeverExtra: number;
  /** weitere EG je Manöver */
  egManoeverExtraJe: Record<string, number>;
  /** EG, die für die Deckung des Ziels nötig waren (Fernkampf, GRW S. 162) */
  egDeckung: number;
  /** zu wenige EG für das angesagte Manöver: Streiftreffer (GRW S. 161) */
  streiftreffer: boolean;
  /** Streiftreffer: Betäubungsschaden für den Angreifer statt Schadensabzug (GRW S. 161) */
  streiftrefferBetaeubung: number;
  isCrit: boolean;
  /** Hilfsangriff (GRW S. 167): Beitrag für den Hauptangreifer */
  hilfe?: string;
  damageRoll?: DamageRollResult;
  notes?: string;
}

export interface AttackFailureResult extends NachDemAngriff {
  weapon: AttackWeaponData;
  maneuver: CombatManeuver;
  totalRoll: number;
  targetVTD: number;
  differenz: number;
  isFumble: boolean;
  /** Ergebnis auf der Patzertabelle (GRW S. 172), wenn gewürfelt */
  patzer?: PatzerErgebnis;
  /** Hilfsangriff (GRW S. 167): Malus für den Hauptangreifer */
  hilfe?: string;
  notes?: string;
}

export interface AttackModalProps {
  target: AttackTargetConfig;
  characterMasteries?: any[];
  /** Werte des Angreifers für Zusatzschaden aus Manövern (Stärke, Intuition, Geschwindigkeit) */
  angreiferWerte?: AngreiferWerte;
  conditions?: StatusCondition[];
  channeledSpells?: ChanneledSpell[];
  woundPenalty?: number;
  splitterpunkte: number;
  onClose: () => void;
  /** `anzahl`: Splitterpunkte (verstärkte Mondgabe 2) */
  onSpendSplitterpunkt: (anzahl?: number) => void;
  onRecordRoll?: (roll: RollEntry) => void;
  onAttackSuccess: (result: AttackSuccessResult) => void;
  onAttackFailure: (result: AttackFailureResult) => void;
  /** Wer greift an: beim Begleiter keine Stärken, Meisterschaften und Relikte des Helden */
  angreifer?: 'held' | 'begleiter';
}

type RollType = 'standard' | 'safe' | 'risk';
import { gezaehlteWuerfel, wuerfeln } from '../../utils/wuerfeln';
import { Mondgabe } from './Mondgabe';
import { useProbenbonus } from './useProbenbonus';
import { PatzerWurf, type PatzerErgebnis } from './PatzerWurf';
import { FigurHaken, useFigurBewegen } from './FigurBewegen';
import { useEigeneFigur } from '../../features/spielbrett/eigener';
import { haltungVon } from '../../regelwerk/kampfhandlungen';
import { patzerTicks } from '../../regelwerk/patzer';
import { istVerheerend, kampfPatzertabelle } from '../../regelwerk/patzer';
import { SituativeBoni, useSituativeBoni } from './SituativeBoni';
import { manoeverZuPferd, waffeGesperrt } from '../../regelwerk/beritten';
import { erfolgsgrade, wurfgrenzen } from '../../regelwerk/proben';
import { grundreichweiteVon, ignoriertSituation, kampfsituationen, positionsModifikator, positionsNamen, reichweitenEg, reichweitenStufen, sonderlagen, vorbereitungsBonus } from '../../regelwerk/kampflage';
import { liegtLautZustaenden } from '../../regelwerk/zustandswerte';
import { meisterschaftsIdsVon, merkmalSchaden, rueckstossStufe, waffenMerkmale, paarBonus, reichweiteDurchMerkmale, umwerfen } from '../../regelwerk/merkmale';
import { nurMeisterschaften } from '../../regelwerk/kreaturmeisterschaften';
import { ersteReichweiteFrei, gelernteMeisterschaften, fernkampfReichweiteFaktor, manoeverZusaetze, vollerSchadenBei, waffenlosEchterSchaden } from '../../regelwerk/meisterschaftswerte';
import { deckungWeniger, merkmaleDurchMeisterschaften, srIgnorierenDurchMeisterschaften, zusatzschadenBeiManoever } from '../../regelwerk/kampfmeisterschaften';
import { KAMPFPOSITION_LIEGEND } from '../../regelwerk/zustaende';
import { useZielwert } from './useZielwert';


/** Stabile leere Liste: ein `= []` als Vorgabe erzeugt bei jedem Rendern ein neues Array und löst über den Effekt unten eine Endlosschleife aus. */
const KEINE_ZAUBER: ChanneledSpell[] = [];
const KEINE_WERTE: AngreiferWerte = {};
const WIDERSTAND_TEXT: Record<'VTD' | 'KW' | 'GW', string> = { VTD: 'Verteidigung (VTD)', KW: 'Körperlicher Widerstand (KW)', GW: 'Geistiger Widerstand (GW)' };
const WIDERSTAND_AKKUSATIV: typeof WIDERSTAND_TEXT = { VTD: 'die Verteidigung (VTD)', KW: 'den Körperlichen Widerstand (KW)', GW: 'den Geistigen Widerstand (GW)' };

/** Zähler (−/+) für Erfolgsgrade und Lage, mindestens 44 Pixel hohe Knöpfe */
const EgZaehler: React.FC<{ titel: string; text: string; wert: number; setze: (f: (v: number) => number) => void; mehrMoeglich: boolean; testid: string; einheit?: string }> = ({ titel, text, wert, setze, mehrMoeglich, testid, einheit = 'EG' }) => (
  <div className="bg-seite p-2.5 rounded-knopf border border-rahmen flex flex-wrap items-center justify-between gap-2" data-testid={testid}>
    <div className="min-w-0 flex-1 basis-32">
      <span className="font-bold text-schrift block">{titel}</span>
      <span className="text-[11px] text-leise">{text}</span>
    </div>
    <div className="flex items-center gap-1.5 shrink-0">
      <Knopf nurSymbol aria-label={`${titel}: ein ${einheit} weniger`} disabled={wert <= 0} onClick={() => setze((v) => Math.max(0, v - 1))}>−</Knopf>
      <span className="w-6 text-center tabular-nums font-bold text-schrift" data-testid={`${testid}-wert`}>{wert}</span>
      <Knopf nurSymbol aria-label={`${titel}: ein ${einheit} mehr`} disabled={!mehrMoeglich} onClick={() => setze((v) => (mehrMoeglich ? v + 1 : v))}>+</Knopf>
    </div>
  </div>
);

export const AttackModal: React.FC<AttackModalProps> = ({
  target,
  characterMasteries = [],
  angreiferWerte = KEINE_WERTE,
  conditions = [],
  channeledSpells = KEINE_ZAUBER,
  woundPenalty = 0,
  splitterpunkte,
  onClose,
  onSpendSplitterpunkt,
  onRecordRoll,
  onAttackSuccess,
  onAttackFailure,
  angreifer = 'held',
}) => {
  const modalHeadingId = useId();
  const { skillName, skillTotal, folge } = target;
  const kampfFertigkeit = target.regelFertigkeit ?? skillName;
  const charCtxAt = useContext(CharacterContext);
  // Meisterschaften, die Schaden, Reichweite oder Manöver ändern: die des Helden bzw. die aus dem Wertekasten des Begleiters
  const heldMs = useMemo(() => gelernteMeisterschaften(angreifer === 'begleiter' ? nurMeisterschaften(characterMasteries as unknown as Record<string, Mastery[]>) : charCtxAt?.state), [charCtxAt?.state?.masteries, characterMasteries, angreifer]);
  // Besonderes Geschoss (Optionalregel) und Angriffe in der Geisterwelt ändern die Werte der Waffe für diesen Angriff
  const grundwaffe = target.weapon;
  const nahkampf = isMeleeWeapon(kampfFertigkeit, grundwaffe.category);
  const inventar = angreifer === 'begleiter' ? undefined : charCtxAt?.state?.inventory;
  const geschosse = useMemo(() => (nahkampf || !inventar ? [] : geschosseFuer(inventar, grundwaffe)), [nahkampf, inventar, grundwaffe]);
  const [geschossName, setGeschossName] = useState('');
  const geschoss = geschosse.find((g) => g.name === geschossName) ?? null;
  const geist = useMemo(() => (angreifer === 'begleiter' || target.nurFreieManoever ? null : geisterangriff(heldMs, charCtxAt?.calc?.currentAttributes as unknown as Record<string, number> | undefined, nahkampf)),
    [angreifer, target.nurFreieManoever, heldMs, charCtxAt?.calc?.currentAttributes, nahkampf]);
  const [inGeisterwelt, setInGeisterwelt] = useState(false);
  const geisterwelt = inGeisterwelt ? geist : null;
  const weapon = useMemo<AttackWeaponData>(() => (geisterwelt ? { ...grundwaffe, wgs: geisterwelt.wgs, damage: geisterwelt.schaden, attributes: '' }
    : geschoss ? { ...grundwaffe, damage: geschoss.ohneSchaden ? '0' : combineDamageFormula(grundwaffe.damage || '1W6', geschoss.schaden) } : grundwaffe), [grundwaffe, geisterwelt, geschoss]);
  const situativ = useSituativeBoni('angriff', skillName, angreifer === 'begleiter', waffenAttribute(weapon));

  // Gelegenheitsangriff bzw. Schildstoß: keine Meisterschafts-Manöver, freie schon (GRW S. 160–161)
  const gelegenheitRegel = useMemo(() => gelegenheitsangriff(), []);
  const [gelegenheit, setGelegenheit] = useState(!!target.vorgabe?.gelegenheit);
  // Zusammenarbeit im Kampf (GRW S. 167): Hilfsangriff (feste Dauer, gesenkte Verteidigung, kein Schaden) bzw. gesammelter Modifikator der Helfenden
  const hilfeRegel = useMemo(() => helferRegel(), []);
  const [helfen, setHelfen] = useState(false);
  const [hilfeFertigkeitAn, setHilfeFertigkeitAn] = useState(false);
  const [hilfeWiderstandAn, setHilfeWiderstandAn] = useState(false);
  const [hilfeMod, setHilfeMod] = useState(0);
  const nurFreiVorgabe = target.nurFreieManoever ?? (folge ? `${folge.nr}. Angriff (${folge.name}), ohne eigene Ticks` : undefined);
  const nurFrei = nurFreiVorgabe ?? (helfen && hilfeRegel ? `Hilfsangriff (${hilfeRegel.quelle})` : gelegenheit && gelegenheitRegel?.nurFreieManoever ? `Gelegenheitsangriff (${gelegenheitRegel.quelle})` : undefined);
  // Available Maneuvers (Free + Masteries) filtered strictly by weapon category & skill
  const availableManeuvers = useMemo(() => {
    // Meisterschaft, mit der ein Manöver vollen statt halben Schaden macht (Verbessertes Umreißen)
    const voll = vollerSchadenBei(heldMs, kampfFertigkeit);
    const alle = getAvailableCombatManeuvers(characterMasteries, kampfFertigkeit, weapon.category, angreiferWerte).map((m0) => {
      // Gegenprobe des Ziels: feste Schwierigkeit aus dem Wertekasten, sonst Grundwert + Fertigkeitspunkte des Angreifers
      const gegen = (m0.regelId ? target.schwierigkeiten?.[m0.regelId] : undefined)
        ?? (m0.gegenprobeBasis !== undefined && target.fertigkeitspunkte !== undefined ? m0.gegenprobeBasis + target.fertigkeitspunkte : undefined);
      const m = gegen !== undefined ? { ...m0, shortDesc: `${m0.shortDesc} · Schwierigkeit für das Ziel: ${gegen}` } : m0;
      const q = m.regelId && m.damageMultiplier === 0.5 ? voll.get(m.regelId) : undefined;
      return q ? { ...m, damageMultiplier: 1, shortDesc: m.shortDesc.replace('halber Schaden', `voller Schaden (${q})`) } : m;
    });
    return nurFrei ? alle.filter((m) => m.type !== 'mastery') : alle;
  }, [characterMasteries, kampfFertigkeit, weapon.category, angreiferWerte, nurFrei, heldMs, target.schwierigkeiten, target.fertigkeitspunkte]);
  // Freie Manöver und Streiftreffer aus dem Paket (GRW S. 161)
  const regeln = useMemo(() => manoeverRegeln(), []);
  const wuchtJeEg = useMemo(() => wuchtangriffJeEg(weapon.attributes), [weapon.attributes]);
  // Merkmale der Waffe aus den Paketen (GRW S. 186, Grimoires)
  const meisterschaftIds = useMemo(() => meisterschaftsIdsVon(characterMasteries), [characterMasteries]);
  // Meisterschaften, die Merkmale der Waffe verleihen oder erhöhen (z. B. Scharf), SR ignorieren, Deckung senken (Paket)
  const merkmalAusMs = useMemo(() => merkmaleDurchMeisterschaften(waffenMerkmale(weapon.attributes),
    { fertigkeit: kampfFertigkeit, nahkampf: isMeleeWeapon(kampfFertigkeit, weapon.category), schaden: weapon.damage, meisterschaftIds }),
  [weapon.attributes, weapon.damage, weapon.category, kampfFertigkeit, meisterschaftIds]);
  const merkmalListe = merkmalAusMs.merkmale;
  const srMs = useMemo(() => srIgnorierenDurchMeisterschaften(kampfFertigkeit, meisterschaftIds), [kampfFertigkeit, meisterschaftIds]);
  const deckungMs = useMemo(() => deckungWeniger(kampfFertigkeit, meisterschaftIds), [kampfFertigkeit, meisterschaftIds]);
  const imSattel = angreifer !== 'begleiter' && !geisterwelt && !!charCtxAt?.state?.playState?.beritten;
  const [merkmalLage, setMerkmalLage] = useState<{ zweihaendig: boolean; beritten: boolean; ziel_ruestung_ohne_primitiv: boolean }>({ zweihaendig: false, beritten: imSattel, ziel_ruestung_ohne_primitiv: false });
  const stoerend = regeln.freie.find((f) => f.je_eg?.entschlossenheit_erschwert);
  const betaeubung = regeln.freie.find((f) => f.betaeubungsschaden && (!f.nur_nahkampf || nahkampf));

  // Angesagte Meisterschafts-Manöver; leer = Angriff ohne Meisterschafts-Manöver (GRW S. 161)
  const [gewaehlteManoever, setGewaehlteManoever] = useState<CombatManeuver[]>([]);
  useEffect(() => {
    setGewaehlteManoever((g) => (g.every((m) => availableManeuvers.some((a) => a.id === m.id)) ? g : g.filter((m) => availableManeuvers.some((a) => a.id === m.id))));
  }, [availableManeuvers]);
  const kombi = useMemo(() => kombiniereManoever(gewaehlteManoever, regeln), [gewaehlteManoever, regeln]);
  // Zusatzschaden, der mit dem angesagten Manöver kommt (Kraftvoller Rundumschlag, GRW S. 97)
  const manoeverIds = useMemo(() => kombi.manoever.map((m) => m.regelId).filter((x): x is string => !!x), [kombi.manoever]);
  // im Sattel: Zusatzschaden und Hinweise zum Manöver, Waffen, die dort nicht gehen
  const zuPferd = useMemo(() => (imSattel ? manoeverZuPferd(heldMs, manoeverIds) : null), [imSattel, heldMs, manoeverIds]);
  const sattelSperre = useMemo(() => (imSattel ? waffeGesperrt(weapon.attributes, heldMs) : null), [imSattel, weapon.attributes, heldMs]);
  const manoeverZusatz = useMemo(() => {
    const z = zusatzschadenBeiManoever(kampfFertigkeit, meisterschaftIds, manoeverIds);
    return zuPferd?.wert ? { wert: z.wert + zuPferd.wert, quellen: [...z.quellen, ...zuPferd.quellen] } : z;
  }, [kampfFertigkeit, meisterschaftIds, manoeverIds, zuPferd]);
  // Weitere Ziele (z. B. Rundumschlag): EG für die übrigen Manöver je Ziel getrennt (GRW S. 160)
  const weitereZieleMax = kombi.manoever.reduce((n, m) => n + (m.zusaetzlicheZiele ?? 0), 0);
  const [weitereZiele, setWeitereZiele] = useState(0);
  const ziele = 1 + Math.min(weitereZiele, weitereZieleMax);
  const schildId = useMemo(() => schildManoever(kombi.manoever.map((m) => m.regelId)), [kombi.manoever]);
  const [schildHaerte, setSchildHaerte] = useState(0);
  const [schildAngeschlagen, setSchildAngeschlagen] = useState(false);
  const selectedManeuver = kombi.gesamt;
  const umschaltenManoever = (m: CombatManeuver) => {
    if (m.type !== 'mastery') { setGewaehlteManoever([]); return; }
    setGewaehlteManoever((g) => {
      if (g.some((x) => x.id === m.id)) return g.filter((x) => x.id !== m.id);
      return manoeverHinzufuegbar(g, m, regeln) ? (regeln.kombination.mehrere ? g : [m]) : [...g, m];
    });
  };

  // Step 1: Target Defense & Modifiers
  const zielwert = useZielwert(target.targetVTD);
  const targetVTD = zielwert.wert ?? 0;
  const [targetArmor, setTargetArmor] = useState<number>(0);
  const [situationalMod, setSituationalMod] = useState<number>(0);
  // Lage beim Angriff aus dem Paket (GRW S. 161–162, 170–171)
  const lage = useMemo(() => kampfsituationen(), []);
  const positionen = useMemo(() => positionsNamen(), []);
  const art = nahkampf ? 'nahkampf' as const : 'fernkampf' as const;
  // Liegt der Charakter laut Zuständen, ist „Liegend“ als eigene Position vorausgewählt (statt als Abzug auf die Probe)
  const liegtSchon = useMemo(() => liegtLautZustaenden(conditions) && positionen.includes(KAMPFPOSITION_LIEGEND), [conditions, positionen]);
  // Haltung des Helden (Stand 159). Läuft gerade das Aufstehen, ist es bei der nächsten Aktion fertig, bei einem Gelegenheitsangriff nicht
  const { vorbereitung: laeuft } = useEigeneFigur();
  const haltungJetzt = angreifer === 'begleiter' ? (liegtSchon ? KAMPFPOSITION_LIEGEND : null) : haltungVon({ conditions, haltung: charCtxAt?.state?.playState?.haltung });
  const haltungDanach = angreifer !== 'begleiter' && laeuft?.wirkung?.art === 'haltung' ? laeuft.wirkung.haltung : haltungJetzt;
  const alsPosition = (h: string | null) => (h && positionen.includes(h) ? h : positionen[0] ?? '');
  const [eigenePosition, setEigenePosition] = useState<string>(alsPosition(target.vorgabe?.gelegenheit ? haltungJetzt : haltungDanach));
  const [zielPosition, setZielPosition] = useState<string>(positionen[0] ?? '');
  const [taktischeVorteile, setTaktischeVorteile] = useState<number>(0);
  const [ueberzahl, setUeberzahl] = useState<number>(0);
  // einzeln vorgezogen („Erst nur: Zielen“): Der Bonus gilt weiter, wenn das Fenster zum Angriff wieder aufgeht
  const [vorbereitungTicks, setVorbereitungTicks] = useState<number>(() => (angreifer !== 'begleiter' && laeuft?.art === 'waffe' && laeuft.id === (weapon.id ?? weapon.name) ? laeuft.lage : undefined) ?? target.vorgabe?.vorbereitung ?? 0);
  const [deckung, setDeckung] = useState<'keine' | 'leicht' | 'schwer'>('keine');
  // Entfernung zum Ziel in Metern (Fernkampf, GRW S. 162); leer = innerhalb der Grundreichweite
  const [entfernung, setEntfernung] = useState<string>('');
  const [kampfgetuemmel, setKampfgetuemmel] = useState<boolean>(false);
  const scharfschuetze = useMemo(
    () => (nahkampf ? null : ignoriertSituation('kampfgetuemmel', characterMasteries, kampfFertigkeit)),
    [nahkampf, characterMasteries, kampfFertigkeit],
  );
  const [attackNote, setAttackNote] = useState<string>('');

  // Active condition modifiers
  // Zustände für Kampffertigkeiten; der Wundabzug selbst wird unten gesondert gezeigt
  const conditionMods = useMemo(() => getActiveRollModifiers(conditions, woundPenalty, '', 0, false, 'kampf').filter((m) => m.source === 'condition'), [conditions, woundPenalty]);
  const [activeConditionsState, setActiveConditionsState] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    conditionMods.forEach((c) => {
      init[c.id] = c.active;
    });
    return init;
  });

  const totalConditionPenalty = useMemo(() => {
    return conditionMods.reduce((sum, c) => {
      return sum + (activeConditionsState[c.id] ? c.malus : 0);
    }, 0);
  }, [conditionMods, activeConditionsState]);

  // Abwechselnde Angriffe mit zwei Waffen, die beide das passende Merkmal haben
  const paar = useMemo(() => (angreifer === 'begleiter' || geisterwelt || !inventar ? null : paarBonus(weapon, inventar)), [angreifer, geisterwelt, inventar, weapon]);
  const [paarAn, setPaarAn] = useState(false);
  // Modifikatoren der Lage, alle Zahlen aus dem Paket
  const lageTeile = useMemo(() => {
    const t: { text: string; wert: number }[] = [];
    if (folge?.malus) t.push({ text: `${folge.name}, ${folge.nr}. Angriff`, wert: -folge.malus });
    const pe = eigenePosition ? positionsModifikator(eigenePosition, art, 'eigene', weapon.name) : 0;
    if (pe) t.push({ text: `eigene Position ${eigenePosition}`, wert: pe });
    const pz = zielPosition ? positionsModifikator(zielPosition, art, 'gegnerisch', weapon.name) : 0;
    if (pz) t.push({ text: `Ziel ${zielPosition}`, wert: pz });
    if (lage.taktischerVorteil && taktischeVorteile > 0) t.push({ text: `Taktischer Vorteil ×${taktischeVorteile}`, wert: taktischeVorteile * lage.taktischerVorteil.bonus });
    if (nahkampf && lage.ueberzahl && ueberzahl > 0) t.push({ text: 'Überzahl', wert: Math.min(lage.ueberzahl.hoechstens, ueberzahl * lage.ueberzahl.bonusJeKaempfer) });
    if (paar && paarAn) t.push({ text: paar.name, wert: paar.bonus });
    const vb = vorbereitungsBonus(vorbereitungTicks, art);
    if (vb) t.push({ text: nahkampf ? 'Lücke suchen' : 'Zielen', wert: vb });
    if (nahkampf && !helfen && hilfeMod) t.push({ text: 'Zusammenarbeit', wert: hilfeMod });
    if (!nahkampf && lage.kampfgetuemmel && kampfgetuemmel && !scharfschuetze) t.push({ text: 'Kampfgetümmel', wert: -lage.kampfgetuemmel.malus });
    return t;
  }, [eigenePosition, zielPosition, art, weapon.name, lage, taktischeVorteile, nahkampf, ueberzahl, vorbereitungTicks, kampfgetuemmel, scharfschuetze, helfen, hilfeMod, folge, paar, paarAn]);
  const situationPresetBonus = lageTeile.reduce((s, t) => s + t.wert, 0);
  // Belagerungsschütze u. ä.: Deckung zählt Stufen niedriger (keine < leicht < schwer)
  const DECKUNGEN = ['keine', 'leicht', 'schwer'] as const;
  const deckungWirksam = DECKUNGEN[Math.max(0, DECKUNGEN.indexOf(deckung) - (nahkampf ? 0 : deckungMs.stufen))];
  const egDeckung = !nahkampf && lage.deckung && deckungWirksam !== 'keine' ? lage.deckung[deckungWirksam] : 0;
  const weit = nahkampf ? { faktor: 1, quelle: null } : fernkampfReichweiteFaktor(heldMs);
  const grundreichweite = nahkampf ? 0 : Math.min(geisterwelt?.reichweite ?? Infinity, Math.trunc(grundreichweiteVon(weapon.range) * weit.faktor * (geisterwelt ? 1 : geschoss?.reichweiteFaktor ?? 1) + 0.5));
  const entfernungM = Number(entfernung.replace(',', '.')) || 0;
  // Merkmale der Waffe: erste Erhöhung frei, größere Höchstreichweite
  const mkReichweite = useMemo(() => reichweiteDurchMerkmale(merkmalListe), [merkmalListe]);
  const reichweite = useMemo(
    () => reichweitenEg(entfernungM, grundreichweite, nahkampf || !lage.reichweite ? undefined : { ...lage.reichweite, hoechstensEg: Math.max(lage.reichweite.hoechstensEg, mkReichweite.hoechstensEg ?? 0) }),
    [entfernungM, grundreichweite, nahkampf, lage.reichweite, mkReichweite]
  );
  const mkSchaden = useMemo(() => merkmalSchaden(merkmalListe, {
    zweihaendig: merkmalLage.zweihaendig, beritten: merkmalLage.beritten, zielRuestungOhnePrimitiv: merkmalLage.ziel_ruestung_ohne_primitiv, meisterschaftIds,
    reichweitenStufen: nahkampf ? 0 : reichweitenStufen(entfernungM, grundreichweite),
  }), [merkmalListe, merkmalLage, meisterschaftIds, nahkampf, entfernungM, grundreichweite]);
  // Entfernungssinn: im Fernkampf immer einen Erfolgsgrad weniger für weiter entfernte Ziele (Feld der Stärke, GRW S. 72)
  // Tick-Kosten des Angriffs (Stand 105): WGS bzw. Bereitmachen + Angriff, Tick-Zuschlag der Ausrüstung des Helden
  // Benommen aus den Zuständen des Angreifers (Held oder Begleiter); Zuschlag und Meisterschaften nur beim Helden
  const heldTicks = useTickKontext();
  // in der Geisterwelt zählen weder die Ausrüstung noch Meisterschaften, die Zeit sparen; beim Begleiter nur die aus dem Paarkampf
  const tickKx = useMemo(() => {
    const benommen = zustandsTicks(conditions);
    if (geisterwelt) return { zuschlag: 0, benommen, aenderungen: [] };
    return angreifer === 'begleiter' ? { zuschlag: 0, benommen, aenderungen: heldTicks.aenderungen.filter((a) => a.partner).map((a) => ({ ...a, fertigkeit: skillName })) } : { ...heldTicks, benommen };
  }, [conditions, angreifer, heldTicks, geisterwelt, skillName]);
  // Lagen, in denen eine Meisterschaft diesen Angriff bzw. die Hilfe verkürzt: der Spieler klickt sie an
  const tickLagen = useMemo(() => (nahkampf && !folge ? tickKx.aenderungen.filter((a) => a.wahl && a.ziel === (helfen ? 'helfen' : 'angriff') && gleicheFertigkeit(a.fertigkeit, skillName)) : []), [nahkampf, folge, tickKx, helfen, skillName]);
  const [tickLagenAn, setTickLagenAn] = useState<ReadonlySet<string>>(() => new Set());
  const waffenInfo = useMemo<WaffenInfo>(() => ({ skill: skillName, merkmale: weapon.attributes, nebenwaffe: !!weapon.falscheHand && !geisterwelt, gelegenheit: nahkampf && gelegenheit, gewaehlt: tickLagenAn, hilfe: helfen, geschoss: geisterwelt ? null : geschoss }),
    [skillName, weapon.attributes, weapon.falscheHand, nahkampf, gelegenheit, tickLagenAn, helfen, geschoss, geisterwelt]);
  const tickKosten = useMemo(() => {
    if (folge) return null; // die Ticks hat schon das Manöver gekostet
    // Hilfsangriff: feste Dauer statt der Waffengeschwindigkeit; Tick-Zuschlag und Benommen kommen wie bei jedem Angriff dazu
    const md = helfen && hilfeRegel ? { name: 'Helfen', dauer: { ticks: hilfeRegel.ticks, wgsFaktor: undefined } } : kombi.manoever.find((m) => m.dauer);
    return angriffsTicks(Number(weapon.wgs), nahkampf, tickKx, undefined, { ...waffenInfo,
      ...(md?.dauer ? { manoever: { name: md.name, ticks: md.dauer.ticks, wgsFaktor: md.dauer.wgsFaktor } } : {}),
      ...(vorbereitungTicks > 0 ? { vorbereitung: { name: nahkampf ? 'Lücke suchen' : 'Zielen', ticks: vorbereitungTicks } } : {}) });
  }, [folge, weapon.wgs, nahkampf, tickKx, waffenInfo, kombi.manoever, vorbereitungTicks, helfen, hilfeRegel]);
  const entfernungssinn = !nahkampf && angreifer !== 'begleiter' && charCtxAt?.state ? staerkenFeld(charCtxAt.state, 'reichweite_eg_weniger') : null;
  const wurfarm = !nahkampf ? ersteReichweiteFrei(heldMs, kampfFertigkeit) : null;
  const egReichweite = Math.max(0, reichweite.eg - (reichweite.eg > 0 ? (entfernungssinn?.summe ?? 0) + (wurfarm ? 1 : 0) + (mkReichweite.ersteFrei ? 1 : 0) : 0));
  const freieErhoehungen = [wurfarm, nahkampf ? null : mkReichweite.ersteFrei].filter(Boolean);
  // Natürliche Waffe: waffenlos nach Wahl echter Schaden statt Betäubungsschaden
  // Natürliche Waffe (Stärke) oder Tödlicher Schaden (Meisterschaft)
  const natuerlicheWaffe = useMemo(() => {
    if (!istWaffenlos(weapon.id, weapon.name) || angreifer === 'begleiter' || !charCtxAt?.state) return null;
    const st = staerkenFeld(charCtxAt.state, 'waffenlos_echter_schaden'); const ms = waffenlosEchterSchaden(heldMs);
    return { summe: (st?.summe ?? 0) + ms.length, quellen: [...(st?.quellen ?? []), ...ms] };
  }, [weapon.id, weapon.name, angreifer, charCtxAt?.state, heldMs]);
  const [echterSchaden, setEchterSchaden] = useState(false);

  const hilfeMs = useMemo(() => (angreifer === 'begleiter' ? {} : helferMeisterschaften([...meisterschaftIds])), [angreifer, meisterschaftIds]);
  // Meisterschaften beim Helfen: andere Fertigkeit statt der Kampffertigkeit, anderer Widerstand statt der gesenkten Verteidigung
  const hilfeFertigkeit = helfen && hilfeFertigkeitAn ? hilfeMs.fertigkeit : undefined;
  const hilfeWiderstand = helfen && hilfeWiderstandAn ? hilfeMs.widerstand : undefined;
  const hilfeFertigkeitswert = hilfeMs.fertigkeit ? charCtxAt?.calc?.getSkillTotal(hilfeMs.fertigkeit.name) ?? null : null;
  const zielWiderstand: 'VTD' | 'KW' | 'GW' = hilfeWiderstand?.wert ?? selectedManeuver.targetResistance ?? 'VTD';
  const hilfeAenderung = helfen && hilfeRegel ? hilfeWiderstand?.aenderung ?? hilfeRegel.verteidigung : 0;
  const effectiveTargetVTD = targetVTD + hilfeAenderung;
  const zielwertFehlt = zielwert.fehlt ? `Zum Würfeln erst ${WIDERSTAND_AKKUSATIV[zielWiderstand]} des Ziels eintragen.` : undefined;

  // Splittermond GRW: Aktive kanalisierte Zauber (Aura des Anführers, Beflügelte Waffe, Flammende Waffe etc.)
  // Waffenlose Angriffe kommen ohne Ausrüstungs-ID an – sonst träfen Waffenzauber ohne Zielangabe auch sie.
  const waffenId = istWaffenlos(weapon.id, weapon.name) ? 'waffenlos' : weapon.id;
  const spellAttackBonuses = useMemo(() => {
    return getActiveSpellRollBonuses(channeledSpells, skillName, true, waffenId);
  }, [channeledSpells, skillName, waffenId]);

  const [activeSpellBonusIds, setActiveSpellBonusIds] = useState<Set<string>>(() => {
    return new Set(spellAttackBonuses.filter((b) => b.active).map((b) => b.id));
  });

  useEffect(() => {
    setActiveSpellBonusIds(new Set(spellAttackBonuses.filter((b) => b.active).map((b) => b.id)));
  }, [spellAttackBonuses]);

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
  const spellAttackBonusRoh = useMemo(() => {
    return spellAttackBonuses
      .filter((b) => activeSpellBonusIds.has(b.id))
      .reduce((sum, b) => sum + b.bonus, 0);
  }, [spellAttackBonuses, activeSpellBonusIds]);
  const spellAttackBonusTotal = begrenzeZauberbonus(spellAttackBonusRoh, hoechstbonusZauber);

  const spellWeaponDamage = useMemo(() => {
    return getSpellWeaponDamageBonus(channeledSpells, waffenId, weapon.name);
  }, [channeledSpells, waffenId, weapon.name]);

  const extraSpellDmg = spellWeaponDamage.totalDamage;

  const hilfeZauber = hilfeFertigkeit ? begrenzeZauberbonus(getActiveSpellRollBonuses(channeledSpells, hilfeFertigkeit.name).filter((b) => b.active).reduce((s, b) => s + b.bonus, 0), hoechstbonusZauber) : 0;
  // Total modifier applied to the 2W10 roll; beim Helfen mit anderer Fertigkeit ohne die Boni der Waffe und der Kampffertigkeit
  const totalAttackModifier = hilfeFertigkeit && hilfeFertigkeitswert !== null ? hilfeFertigkeitswert + hilfeZauber + woundPenalty + totalConditionPenalty + situationalMod + situationPresetBonus :
    skillTotal +
    woundPenalty +
    totalConditionPenalty +
    situationalMod +
    situationPresetBonus +
    situativ.summe +
    spellAttackBonusTotal +
    (target.customBonus ?? 0);

  // ohne Fertigkeitspunkte höchstens 0 EG (GRW S. 18)
  const ohnePunkte = hilfeFertigkeit ? (charCtxAt?.calc?.getSkillValue(hilfeFertigkeit.name) ?? 0) === 0 : target.fertigkeitspunkte === 0;

  // Step 2: Roll Execution & State
  const [hasRolled, setHasRolled] = useState<boolean>(false);
  const [rollDice, setRollDice] = useState<number[]>([0, 0]);
  const [gewuerfelteArt, setGewuerfelteArt] = useState<RollType>('standard');
  const [diceSum, setDiceSum] = useState<number>(0);
  const [isFumble, setIsFumble] = useState<boolean>(false);
  const [isCrit, setIsCrit] = useState<boolean>(false);
  const [rollTypeWahl, setRollType] = useState<RollType>('standard');
  // Angsterfüllt/Rasend erzwingen die Wurfart (Feld `wurfart` des Zustands, GRW S. 168)
  const kreatur = useContext(KreaturContext);
  // Kreaturen ohne Taktiker würfeln nur Standardwürfe (GRW S. 263)
  const wurfZwang = useMemo(() => erzwungeneWurfart(conditions) ?? (kreatur?.nurStandardwurf ? { art: 'standard' as const, zustand: kreatur.nurStandardwurf } : null), [conditions, kreatur]);
  const rollType: RollType = wurfZwang?.art ?? rollTypeWahl;
  const [isRolling, setIsRolling] = useState<boolean>(false);
  const [extraSPBonus, setExtraSPBonus] = useState<number>(0);
  // GRW: jede Splittergabe einmal je Probe – Probenbonus und Mondzeichen-Gabe je Wurf einmal
  const probenbonus = useProbenbonus(angreifer !== 'begleiter');
  const [spBonusGenutzt, setSpBonusGenutzt] = useState(false);
  const [mondGenutzt, setMondGenutzt] = useState(false);
  const [manualInputOpen, setManualInputOpen] = useState<boolean>(false);
  const [manualRollVal, setManualRollVal] = useState<string>('');

  // Total rolled result
  const gezaehlt = gezaehlteWuerfel(rollDice, gewuerfelteArt, isFumble, !!target.grossmeister);
  const totalRollResult = hasRolled ? diceSum + totalAttackModifier + extraSPBonus : 0;

  // EG calculation
  const egCalculation: AttackEGCalculation | null = useMemo(() => {
    if (!hasRolled) return null;
    return calculateAttackEG(totalRollResult, effectiveTargetVTD, isFumble, isCrit, ohnePunkte);
  }, [hasRolled, totalRollResult, effectiveTargetVTD, isFumble, isCrit]);

  // Step 3: EG Allocation
  const [egDamageSpent, setEgDamageSpent] = useState<number>(0);
  const [egStoerendSpent, setEgStoerendSpent] = useState<number>(0);
  const [betaeubungsschlag, setBetaeubungsschlag] = useState<boolean>(false);
  const [egManoeverExtraJe, setEgManoeverExtraJe] = useState<Record<string, number>>({});
  const egManoeverExtra = Object.values(egManoeverExtraJe).reduce((a, b) => a + b, 0);

  // Deckung (Fernkampf): zusätzliche EG für einen Treffer, sonst trifft der Angriff die Deckung (GRW S. 162)
  const egGesamt = egCalculation?.eg ?? 0;
  // Reichweite (Fernkampf): erst die EG für die Entfernung, sonst geht der Schuss ins Leere (GRW S. 162)
  const zuWenigReichweite = !!egCalculation?.isSuccess && (reichweite.zuWeit || egGesamt < egReichweite);
  const trifftDeckung = !!egCalculation?.isSuccess && !zuWenigReichweite && egGesamt < egReichweite + egDeckung;
  const trifft = !!egCalculation?.isSuccess && !zuWenigReichweite && !trifftDeckung;
  // Herausragender Angriff: einen Tick weniger (GRW S. 95); Ansage der Dauer fürs Protokoll
  const herausragend = trifft && egCalculation && !hilfeFertigkeit ? herausragendTicks(tickKosten, egCalculation.outcomeLabel.split(' – ').pop() ?? '', nahkampf) : null;
  // Verheerender Misserfolg (Patzer oder EG unter der Grenze): Wurf auf die Patzertabelle im Kampf (GRW S. 172)
  const patzertabelle = useMemo(() => kampfPatzertabelle(), []);
  const verheerend = !!egCalculation && !egCalculation.isSuccess
    && istVerheerend(erfolgsgrade(totalRollResult, effectiveTargetVTD, isFumble, isCrit).eg, isFumble);
  const [patzerErgebnis, setPatzerErgebnis] = useState<PatzerErgebnis | null>(null);
  const totalEgAvailable = Math.max(0, egGesamt - egReichweite - egDeckung);
  // Jedes angesagte Meisterschafts-Manöver kostet EG; reichen sie nicht, ist es ein Streiftreffer und alle EG verfallen
  const manoeverKosten = ziele > 1 ? egBeiMehrerenZielen(kombi.manoever, ziele, 0, regeln).meisterschaft : kombi.egKosten;
  const streiftreffer = trifft && totalEgAvailable < manoeverKosten;
  const freieEg = streiftreffer ? 0 : Math.max(0, totalEgAvailable - manoeverKosten);
  // Streiftreffer: Schaden senken oder stattdessen selbst Betäubungsschaden nehmen; ohne Schaden nur Betäubung (GRW S. 161)
  const [streifBetaeubungGewaehlt, setStreifBetaeubungGewaehlt] = useState(false);
  const streifOhneSchaden = kombi.damageMultiplier === 0;
  const streifBetaeubung = streiftreffer && (streifBetaeubungGewaehlt || streifOhneSchaden);
  const streifBetaeubungPunkte = streifBetaeubung ? kombi.angesagt * regeln.streiftrefferBetaeubung : 0;
  // Nach dem Treffer: Schaden für weitere EG und Ticks, Kampfstil beim Streiftreffer, weiterer Angriff nach dem Manöver
  const nachtrag = useMemo(() => nachtraeglich(heldMs, kampfFertigkeit, kombi.manoever.map((m) => m.regelId)), [heldMs, kampfFertigkeit, kombi.manoever]);
  const [nachMalRoh, setNachMal] = useState(0);
  const nachMal = nachtrag && trifft && !streiftreffer ? Math.min(nachMalRoh, nachtrag.hoechstens) : 0;
  const stile = useMemo(() => kampfstile(heldMs, tickKx.aenderungen, kampfFertigkeit), [heldMs, tickKx, kampfFertigkeit]);
  const [stilName, setStilName] = useState('');
  const stil = streiftreffer ? stile.find((s) => s.name === stilName) ?? stile[0] : undefined;
  const folgeManoever = trifft && !streiftreffer && !folge ? kombi.manoever.find((m) => m.zweiterAngriff) : undefined;
  const weiter = folge ? folge.danach : folgeManoever ? folgeangriff(folgeManoever, heldMs, kampfFertigkeit) ?? undefined : undefined;
  const folgeTicks = folgeManoever?.zweiterAngriff ? folgeManoever.zweiterAngriff.ticks ?? Math.trunc(wirksameWgs(Number(weapon.wgs), tickKx, waffenInfo) * (folgeManoever.zweiterAngriff.wgsFaktor ?? 0) + 0.5) : 0;
  const dauerEnde = trifft && tickKosten ? dauerNachErgebnis(tickKosten,
    [...(herausragend ? [{ text: 'herausragend', ticks: herausragend.weniger }] : []), ...(stil?.weniger ? [{ text: stil.name, ticks: stil.weniger }] : [])],
    [...(folgeTicks ? [{ text: folgeManoever!.name, ticks: folgeTicks }] : []), ...(nachMal ? [{ text: nachtrag!.name, ticks: nachMal * nachtrag!.ticks }] : [])], nahkampf) : null;
  const tickAnsage = tickKosten?.gesamt != null ? ` · ${nTicks(tickKosten.gesamt + (dauerEnde?.mehr ?? 0))}` : '';
  const patzerT = verheerend ? patzerTicks(patzerErgebnis) : 0;
  const figur = useFigurBewegen({
    // der weitere Angriff kostet nichts; die Figur rückt dabei nur durch einen Patzer
    aktiv: angreifer !== 'begleiter' && (!folge || patzerT > 0), reaktion: nahkampf && gelegenheit, kosten: tickKosten, ...(folge ? { ticks: 0 } : {}), weniger: -(dauerEnde?.mehr ?? 0), patzer: patzerT,
    varianten: tickKosten?.varianten?.map((v) => ({ text: v.text, ticks: v.gesamt })), fuer: { art: 'waffe', id: weapon.id ?? weapon.name, name: weapon.name, ...(vorbereitungTicks > 0 ? { lage: vorbereitungTicks } : {}) },
  });
  // Die eigene Waffe macht benommen: nach dem Angriff, ob er trifft oder nicht
  const benommen = useMemo(() => {
    const r = rueckstossStufe(merkmalListe); if (!r) return undefined;
    const w = rueckstossWeniger(heldMs); const stufe = r.stufe - w.stufen;
    return stufe > 0 ? { stufe, quelle: `${r.name}${w.quelle ? `, ${w.quelle} −${w.stufen}` : ''}` } : undefined;
  }, [merkmalListe, heldMs]);
  const totalEgAllocated = egBeiMehrerenZielen(kombi.manoever, ziele, egDamageSpent + egStoerendSpent + (betaeubungsschlag ? (betaeubung?.eg ?? 1) : 0), regeln).frei + egManoeverExtra + nachMal * (nachtrag?.eg ?? 0);
  const remainingEG = Math.max(0, freieEg - totalEgAllocated);
  // EG je freiem Manöver bei mehreren Zielen (GRW S. 160): ein Punkt kostet so viele EG, wie Ziele getroffen sind
  const egJePunkt = egBeiMehrerenZielen(kombi.manoever, ziele, 1, regeln).frei;
  // Nach dem Wurf ist nichts vorbelegt: Die Spieler verteilen die EG selbst; vor dem Schadenswurf fragt der Dialog nach.
  const [egNachfrage, setEgNachfrage] = useState(false);
  const verteileStandard = (_eg: number, _erfolg: boolean) => {
    setEgNachfrage(false);
    setEgDamageSpent(0);
    setEgStoerendSpent(0);
    setBetaeubungsschlag(false);
    setEgManoeverExtraJe({});
    setNachMal(0);
  };

  // Step 4: Integrated Damage Roll
  const [damageRollResult, setDamageRollResult] = useState<DamageRollResult | null>(null);
  // Waffe wirft um: Fertigkeitspunkte und Schaden zusammen gegen das KW des Ziels
  const umwurf = damageRollResult ? umwerfen(merkmalListe, target.fertigkeitspunkte, damageRollResult.netDamage) : null;
  const attackCausesDamage = !helfen && Boolean(weapon.damage !== '0' && weapon.damage !== '-');
  // Beitrag für den Hauptangreifer (GRW S. 167)
  const hilfeBeitrag = helfen && hilfeRegel && egCalculation ? beitragImKampf(trifft, trifft ? egCalculation.eg : erfolgsgrade(totalRollResult, effectiveTargetVTD, isFumble, isCrit).eg, hilfeRegel) : null;
  const hilfeText = hilfeBeitrag === null ? '' : `${hilfeBeitrag > 0 ? '+' : '−'}${Math.abs(hilfeBeitrag)} für den nächsten Nahkampfangriff des Hauptangreifers`;

  // Execute the attack roll
  const handleExecuteRoll = (forcedType?: RollType) => {
    if (zielwert.fehlt) return;
    const typeToUse = wurfZwang?.art ?? (forcedType || rollType);
    setIsRolling(true);

    setTimeout(() => {
      let rolledDice: number[] = [];
      let sum = 0;
      let fumble = false;
      let crit = false;

      // Würfel nach GRW S. 16–19 (gemeinsame Würfellogik), mit der Meisterschaft Großmeister
      const w = wuerfeln(typeToUse, !!target.grossmeister);
      rolledDice = w.dice;
      sum = w.result;
      fumble = w.isFumble;
      crit = w.isCrit;

      setRollDice(rolledDice);
      setGewuerfelteArt(typeToUse);
      setMondGenutzt(false);
      setDiceSum(sum);
      setIsFumble(fumble);
      setIsCrit(crit);
      setHasRolled(true);
      setIsRolling(false);
      setDamageRollResult(null);

      // Default EG allocation for damage
      const calc = calculateAttackEG(
        sum + totalAttackModifier + extraSPBonus,
        effectiveTargetVTD,
        fumble,
        crit,
        ohnePunkte
      );
      verteileStandard(calc.eg, calc.isSuccess);
    }, 180);
  };

  const handleManualRollSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (zielwert.fehlt) return;
    const val = parseInt(manualRollVal, 10);
    if (isNaN(val) || val < 2 || val > 30) {
      toast.error('Bitte eine gültige Würfelsumme zwischen 2 und 30 eingeben');
      return;
    }
    const d1 = Math.floor(val / 2);
    const d2 = val - d1;
    setRollDice([d1, d2]);
    setDiceSum(val);
    // Patzer und Triumph nach den Grenzen des Pakets (GRW S. 18: Summe ≤ 3 bzw. ≥ 19)
    const grenzen = wurfgrenzen();
    setIsFumble(val <= grenzen.patzer);
    setIsCrit(val >= grenzen.triumph);
    setHasRolled(true);
    setManualInputOpen(false);
    setDamageRollResult(null);

    const calc = calculateAttackEG(
      val + totalAttackModifier + extraSPBonus,
      effectiveTargetVTD,
      val <= grenzen.patzer,
      val >= grenzen.triumph,
      ohnePunkte
    );
    verteileStandard(calc.eg, calc.isSuccess);
  };

  // Perform the Damage Roll
  /** Schaden würfeln; sind noch EG frei, erst nachfragen (Wuchtangriff oder verfallen lassen) */
  useEffect(() => {
    if (egNachfrage) (document.querySelector('[data-testid="eg-nachfrage"]') as HTMLElement | null)?.scrollIntoView?.({ block: 'nearest' });
  }, [egNachfrage]);
  // Ergebnis des Wurfs bzw. des Schadens in den sichtbaren Bereich rücken
  useEffect(() => {
    if (hasRolled) (document.querySelector('[data-testid="angriff-ergebnis"]') as HTMLElement | null)?.scrollIntoView?.({ block: 'center' });
  }, [hasRolled, rollDice]);
  useEffect(() => {
    if (damageRollResult) (document.querySelector('[data-testid="schaden-ergebnis"]') as HTMLElement | null)?.scrollIntoView?.({ block: 'nearest' });
  }, [damageRollResult]);
  /** was zum Waffenschaden hinzukommt, in Worten der Formel: Manöver, Zauber, Wuchtangriff */
  const nachWuerfel = Array.from({ length: nachMal }, () => nachtrag!.schaden);
  const schadensFaktor = kombi.damageMultiplier * (folge?.halb ? 0.5 : 1);
  const manoeverFest = streiftreffer ? 0 : kombi.fixedExtraDamage + manoeverZusatz.wert;
  const schadensZusatz = [
    ...(streiftreffer ? [] : kombi.extraDamageFormulas), ...nachWuerfel,
    ...situativ.schaden.wuerfel, ...(situativ.schaden.fest ? [`${situativ.schaden.fest} ${situativ.schaden.quellen.join(', ')}`] : []),
    ...(manoeverFest ? [`${manoeverFest} Manöver`] : []),
    ...(extraSpellDmg > 0 ? [`${extraSpellDmg} Zauber`] : []),
    ...(!streiftreffer && egDamageSpent > 0 ? [`${egDamageSpent * wuchtJeEg} Wucht`] : []),
  ].map((t) => ` + ${t}`).join('') + (schadensFaktor === 0.5 ? ', halbiert' : '');
  const schadenAnfragen = () => {
    if (!streiftreffer && remainingEG > 0 && !damageRollResult) setEgNachfrage(true);
    else handleRollDamage();
  };
  const handleRollDamage = (zusatzWucht = 0) => {
    setEgNachfrage(false);
    if (zusatzWucht) setEgDamageSpent(w => w + zusatzWucht);
    const egBonus = streiftreffer ? 0 : (egDamageSpent + zusatzWucht) * wuchtJeEg;
    const res = executeAttackDamageRoll({
      baseFormula: weapon.damage || '1W6',
      // Beim Streiftreffer bleiben die Effekte der Manöver aus; Schadenseinschränkungen (halber Schaden) gelten für den ganzen Angriff weiter
      maneuverExtraFormulas: [...(streiftreffer ? [] : kombi.extraDamageFormulas), ...nachWuerfel, ...situativ.schaden.wuerfel],
      maneuverFixedDamage: (streiftreffer ? 0 : kombi.fixedExtraDamage) + situativ.schaden.fest,
      zusatzNachHalbierung: streiftreffer ? 0 : manoeverZusatz.wert,
      egBonusDamage: egBonus + extraSpellDmg,
      damageMultiplier: schadensFaktor,
      targetArmorReduction: targetArmor,
      // Meisterschaften der Fertigkeit, die Schadensreduktion ignorieren (zählt zusätzlich zu Merkmalen, GRW S. 95–101)
      armorPenetrationEG: srMs.wert,
      maneuverConditions: streiftreffer ? [] : kombi.zustaende,
      stunDamage: betaeubungsschlag && !streiftreffer,
      streiftrefferAbzug: streiftreffer && !streifBetaeubung ? kombi.angesagt * regeln.streiftrefferSchaden : 0,
      merkmale: merkmalListe.length ? (echterSchaden && natuerlicheWaffe?.summe ? { ...mkSchaden, betaeubung: false } : mkSchaden) : undefined,
    });

    setDamageRollResult(res);
    const spellDmgText = extraSpellDmg > 0 ? ` (inkl. ${spellWeaponDamage.bonusText})` : '';
    toast.success(`${res.netDamage} Schaden erzielt! (${res.grossDamage} Brutto - ${res.effectiveArmor} SR)${spellDmgText}`);
  };

  // Complete and Log Attack
  const handleCompleteAttack = (mitWeiterem = false) => {
    if (!egCalculation) return;
    figur.bewege();
    const danach = { ...(benommen ? { benommen } : {}), ...(mitWeiterem && weiter ? { weiter } : {}) };

    if (trifft) {
      // Record to dice protocol
      if (onRecordRoll) {
        const activeSpellLabels = spellAttackBonuses
          .filter((b) => activeSpellBonusIds.has(b.id))
          .map((b) => `${b.source} (+${b.bonus})`);
        const allBuffLabels = [...situativ.labels, ...activeSpellLabels];

        onRecordRoll({
          id: `atk_${Date.now()}`,
          type: 'roll',
          timestamp: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }),
          label: `Angriff mit ${weapon.name} (${selectedManeuver.name})${allBuffLabels.length ? ` [${allBuffLabels.join(', ')}]` : ''}`,
          d10s: gezaehlt.map((i) => rollDice[i]),
          baseVal: totalAttackModifier,
          modifier: extraSPBonus,
          total: totalRollResult,
          isTriumph: isCrit,
          isPatzer: isFumble,
          outcome: `${egCalculation.outcomeLabel} (${egCalculation.eg} EG vs. VTD ${effectiveTargetVTD})${
            damageRollResult ? ` · ${damageRollResult.netDamage} Schaden (${damageRollResult.breakdownText})` : ''
          }${hilfeText ? ` · ${hilfeText}` : ''}${tickAnsage}`,
        });
      }

      onAttackSuccess({
        weapon,
        maneuver: selectedManeuver,
        maneuvers: kombi.angesagt ? kombi.manoever : [],
        totalRoll: totalRollResult,
        targetVTD: effectiveTargetVTD,
        differenz: egCalculation.differenz,
        eg: egCalculation.eg,
        egDamageSpent,
        egStoerendSpent,
        betaeubungsschlag,
        egManoeverExtra,
        egManoeverExtraJe,
        egDeckung,
        streiftreffer,
        streiftrefferBetaeubung: streifBetaeubungPunkte,
        isCrit,
        damageRoll: damageRollResult || undefined,
        notes: attackNote,
        hilfe: hilfeText || undefined,
        ...danach,
      });

      const dmgText = damageRollResult ? ` · ${damageRollResult.netDamage} Schaden angerichtet!` : '';
      toast.success(`Treffer mit ${weapon.name}! (${egCalculation.eg} EG)${dmgText}`);
    } else {
      if (onRecordRoll) {
        onRecordRoll({
          id: `atk_miss_${Date.now()}`,
          type: 'roll',
          timestamp: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }),
          label: `Angriff mit ${weapon.name} (${selectedManeuver.name})${situativ.labels.length ? ` [${situativ.labels.join(', ')}]` : ''}`,
          d10s: gezaehlt.map((i) => rollDice[i]),
          baseVal: totalAttackModifier,
          modifier: extraSPBonus,
          total: totalRollResult,
          isTriumph: false,
          isPatzer: isFumble,
          outcome: `${trifftDeckung ? 'Trifft die Deckung' : egCalculation.outcomeLabel} (Diff: ${egCalculation.differenz} vs. VTD ${effectiveTargetVTD})${hilfeText ? ` · ${hilfeText}` : ''}${tickAnsage}`,
        });
      }

      onAttackFailure({
        weapon,
        maneuver: selectedManeuver,
        totalRoll: totalRollResult,
        targetVTD: effectiveTargetVTD,
        differenz: egCalculation.differenz,
        isFumble,
        patzer: patzerErgebnis ?? undefined,
        notes: trifftDeckung ? ['Trifft die Deckung', attackNote].filter(Boolean).join(' · ') : attackNote,
        hilfe: hilfeText || undefined,
        ...danach,
      });

      toast(trifftDeckung ? `Angriff mit ${weapon.name} trifft die Deckung (${egGesamt} von ${egReichweite + egDeckung} EG).`
        : zuWenigReichweite ? `Angriff mit ${weapon.name} verfehlt: zu weit entfernt (${egGesamt} von ${egReichweite} EG für die Reichweite).` : `Angriff mit ${weapon.name} verfehlt (Diff ${egCalculation.differenz}).`);
    }

    if (!danach.weiter) onClose();
  };

  useEscape(onClose);
  return (
    <Dialoghintergrund
      className="animate-fadeIn"
    >
      <Dialogfenster aria-labelledby={modalHeadingId} breite="2xl">
        {/* ── HEADER ── */}
        <Dialogkopf
          titelId={modalHeadingId}
          symbol={<Sword size={22} />}
          ton="schaden"
          titel={<>Angriff: {weapon.name} <Marke klein>{skillName}</Marke></>}
          untertitel={
            <span className="tabular-nums flex items-center gap-x-2 gap-y-0.5 flex-wrap">
              <span>Basis-AT: <strong className="text-schrift">{skillTotal}</strong></span>
              <span className="max-sm:hidden">·</span>
              <span>Schaden: <strong className="text-schrift">{weapon.damage || '1W6'}</strong></span>
              {tickKosten ? (<><span className="max-sm:hidden">·</span><TickZeile kosten={tickKosten} testid="angriff-ticks" /></>) : folge ? (<><span className="max-sm:hidden">·</span><span data-testid="angriff-ticks">ohne eigene Ticks ({folge.name})</span></>) : weapon.wgs && (<><span className="max-sm:hidden">·</span><span>WGS: {weapon.wgs} Ticks</span></>)}
              {weapon.attributes && !/^[-–—\s]*$/.test(weapon.attributes) && (<><span className="max-sm:hidden">·</span><span className="italic truncate max-w-[180px]" title={weapon.attributes}>{weapon.attributes}</span></>)}
            </span>
          }
          aktionen={splitterpunkte > 0 && (
            <>
              <Knopf art="sekundaer" disabled={spBonusGenutzt}
                onClick={() => { onSpendSplitterpunkt(); setSpBonusGenutzt(true); setExtraSPBonus((prev) => prev + probenbonus.punkte); }}
                title={spBonusGenutzt ? 'Der Probenbonus ist je Probe nur einmal möglich (GRW: jede Splittergabe einmal)' : `Splitterpunkt einsetzen: +${probenbonus.punkte} auf den Wurf`}>
                <Sparkles size={13} aria-hidden="true" />
                <span>+{probenbonus.punkte}<span className="max-sm:hidden"> (SP: {splitterpunkte})</span><span className="sm:hidden"> SP</span></span>
              </Knopf>
              {!spBonusGenutzt && probenbonus.schalter}
            </>
          )}
          onSchliessen={onClose}
        />

        {/* ── MODAL BODY (Scrollable) ── */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-schrift">
          {/* ── ROW 1: ZIEL-VERTEIDIGUNG & SITUATION ── */}
          <div className="bg-seite border border-rahmen rounded-karte p-3.5 space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold uppercase tracking-wider text-gold fantasy-font flex items-center gap-1.5">
                <Target size={14} /> 1. Ziel &amp; Verteidigung (VTD)
              </span>
              <span className="text-xs tabular-nums font-bold text-schrift bg-seite px-2 py-0.5 rounded-knopf border border-rahmen">
                Effektive{zielWiderstand === 'VTD' ? ' VTD' : `r ${zielWiderstand}`}: {zielwert.fehlt ? '–' : effectiveTargetVTD}
              </span>
            </div>

            {/* Verteidigung und Schadensreduktion des Ziels */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-leise block mb-1">{WIDERSTAND_TEXT[zielWiderstand]} des Ziels:</label>
                <div className="flex items-center bg-seite border border-rahmen rounded-knopf overflow-hidden">
                  <Knopf aria-label="Verteidigung des Ziels −1" disabled={zielwert.fehlt}
                    onClick={() => zielwert.aendere(-1)}
                  >
                    −
                  </Knopf>
                  <input
                    type="number" aria-label="Verteidigung des Ziels"
                    min={1}
                    placeholder="eintragen"
                    value={zielwert.text}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => zielwert.setze(e.target.value)}
                    onBlur={() => { if (hasRolled) zielwert.wiederherstellen(); }}
                    className="w-full text-center bg-transparent text-schrift tabular-nums font-bold text-sm py-1.5 focus:outline-hidden"
                  />
                  <Knopf aria-label="Verteidigung des Ziels +1" disabled={zielwert.fehlt}
                    onClick={() => zielwert.aendere(1)}
                  >
                    +
                  </Knopf>
                </div>
              </div>

              {/* Schadensreduktion des Ziels */}
              <div>
                <label className="text-xs text-leise block mb-1">Schadensreduktion des Ziels (SR):</label>
                <div className="flex items-center bg-seite border border-rahmen rounded-knopf overflow-hidden">
                  <Knopf
                    onClick={() => setTargetArmor((prev) => Math.max(0, prev - 1))}
                  >
                    −
                  </Knopf>
                  <input
                    type="number" aria-label="Schadensreduktion des Ziels"
                    value={targetArmor}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setTargetArmor(Math.max(0, parseInt(e.target.value, 10) || 0))}
                    className="w-full text-center bg-transparent text-schrift tabular-nums font-bold text-sm py-1.5 focus:outline-hidden"
                  />
                  <Knopf
                    onClick={() => setTargetArmor((prev) => prev + 1)}
                  >
                    +
                  </Knopf>
                </div>
              </div>
            </div>

            <SituativeBoni boni={situativ.boni} gewaehlt={situativ.gewaehlt} onToggle={situativ.umschalten} dunkel typen={situativ.typen} zielTypus={situativ.zielTypus} onZielTypus={situativ.setZielTypus} />

            {/* Splittermond GRW: Aktive Zauber-Wirkungen (Aura des Anführers, Beflügelte Waffe, Flammende Waffe, etc.) */}
            {(spellAttackBonuses.length > 0 || spellWeaponDamage.totalDamage > 0) && (
              <div className="bg-magie-grund border border-magie rounded-karte p-3 text-xs space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-schrift flex items-center gap-1.5 uppercase tracking-wide text-[11px]">
                    <Sparkles size={13} className="text-magie" /> Aktive Zauber-Wirkungen
                  </span>
                  {spellAttackBonusTotal > 0 && (
                    <span className="tabular-nums font-bold px-2 py-0.5 rounded-knopf bg-magie-grund text-schrift border border-magie">
                      AT-Bonus: +{spellAttackBonusTotal}
                      {spellAttackBonusRoh > spellAttackBonusTotal && ` (von +${spellAttackBonusRoh}, Höchstbonus GRW S. 18)`}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {spellAttackBonuses.map((b) => {
                    const isActive = activeSpellBonusIds.has(b.id);
                    return (
                      <Wahlknopf gewaehlt={isActive} mittig key={b.id} onClick={() => toggleSpellBonus(b.id)} title={`${b.description} (Klicken zum ${isActive ? 'Abwählen' : 'Aktivieren'})`} className="text-xs font-semibold">
                        {isActive ? <Check size={12} className="text-magie" /> : <X size={12} className="text-leise" />}
                        <span>{b.source}</span>
                        <span className="tabular-nums font-bold text-schrift">+{b.bonus} AT</span>
                      </Wahlknopf>
                    );
                  })}
                  {spellWeaponDamage.totalDamage > 0 && (
                    <span className="flex items-center gap-1 px-2.5 py-1 rounded-knopf text-xs font-semibold bg-erschoepft-grund text-gold-hell border border-erschoepft ">
                      <Flame size={12} className="text-erschoepft" />
                      <span>{spellWeaponDamage.bonusText}</span>
                    </span>
                  )}
                </div>
              </div>
            )}

            {(merkmalAusMs.posten.length > 0 || srMs.wert > 0 || (deckungMs.stufen > 0 && !nahkampf)) && (
              <ul className="text-xs text-leise list-disc pl-4" data-testid="angriff-meisterschaften">
                {merkmalAusMs.posten.map((t) => <li key={t}>{t}</li>)}
                {srMs.wert > 0 && <li>{srMs.quellen.join(', ')}: {srMs.wert} SR ignoriert</li>}
                {deckungMs.stufen > 0 && !nahkampf && <li>{deckungMs.quelle}: Deckung zählt {deckungMs.stufen} Stufe niedriger</li>}
              </ul>
            )}
            {geschosse.length > 0 && !geisterwelt && (
              <div className="pt-2 border-t border-rahmen space-y-1.5 text-xs" data-testid="geschoss">
                <Auswahl beschriftung="Geschoss" value={geschossName} disabled={hasRolled} onChange={(e) => setGeschossName(e.target.value)}>
                  <option value="">Standardgeschoss</option>
                  {geschosse.map((g) => <option key={g.name} value={g.name}>{g.name}{g.ticks ? ` (${nTicks(g.ticks)} mehr)` : ''}</option>)}
                </Auswahl>
                {geschoss && <p className="text-leise" title={geschoss.quelle}>{geschoss.text || `Schaden ${geschoss.schaden}`}</p>}
              </div>
            )}
            {geist && (
              <div className="pt-2 border-t border-rahmen text-xs" data-testid="geisterwelt">
                <Wahlknopf gewaehlt={inGeisterwelt} disabled={hasRolled} className="text-xs" title={geist.quelle} onClick={() => setInGeisterwelt(!inGeisterwelt)}>
                  In der Geisterwelt: WGS {geist.wgs}, {geist.schaden} Schaden{geist.meisterschaft ? ` (${geist.meisterschaft})` : ''}
                </Wahlknopf>
              </div>
            )}
            {sattelSperre && <div className="pt-2 border-t border-rahmen text-xs text-schrift" data-testid="sattel-sperre">{sattelSperre}</div>}
            {merkmalListe.length > 0 && (
              <div className="pt-2 border-t border-rahmen space-y-2 text-xs" data-testid="waffenmerkmale">
                <div className="text-leise">Merkmale der Waffe</div>
                {mkSchaden.schalter.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {mkSchaden.schalter.map((sch) => (
                      <Wahlknopf key={sch} gewaehlt={merkmalLage[sch]} mittig className="text-xs" data-testid={`merkmal-schalter-${sch}`}
                        onClick={() => setMerkmalLage((l) => ({ ...l, [sch]: !l[sch] }))}>
                        {sch === 'zweihaendig' ? 'zweihändig geführt' : sch === 'beritten' ? 'vom Reittier' : 'Ziel trägt Rüstung ohne Primitiv'}
                      </Wahlknopf>
                    ))}
                  </div>
                )}
                {paar && (
                  <Wahlknopf gewaehlt={paarAn} className="text-xs" data-testid="zwei-waffen" title={paar.quelle} onClick={() => setPaarAn(!paarAn)}>
                    {paar.name}: abwechselnd mit der anderen Waffe, +{paar.bonus}
                  </Wahlknopf>
                )}
                {mkSchaden.posten.length > 0 && (
                  <ul className="space-y-0.5 text-schrift" data-testid="merkmal-posten">
                    {mkSchaden.posten.map((t) => <li key={t}>{t}</li>)}
                  </ul>
                )}
                {mkSchaden.hinweise.map((t) => <div key={t} className="text-leise">{t}</div>)}
                {mkSchaden.betaeubung && !!natuerlicheWaffe?.summe && (
                  <Wahlknopf gewaehlt={echterSchaden} className="text-xs" data-testid="natuerliche-waffe" onClick={() => setEchterSchaden(!echterSchaden)}
                    title="Im unbewaffneten Nahkampf nach Wahl echter Schaden statt Betäubungsschaden (GRW S. 72)">
                    Echter Schaden ({natuerlicheWaffe.quellen.join(', ')})
                  </Wahlknopf>
                )}
              </div>
            )}

            {/* Lage beim Angriff: alle Werte aus dem GRW-Paket (Kampfpositionen S. 170, Situationen S. 161–162, 170–171) */}
            <div className="pt-2 border-t border-rahmen space-y-2 text-xs" data-testid="kampflage">
              {positionen.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1" title={lage.quellen.positionen}>
                    <span className="text-leise">Eigene Position{haltungJetzt !== haltungDanach && !gelegenheit ? <span data-testid="position-danach"> · nach „{laeuft!.name}“</span> : liegtSchon && <span data-testid="position-aus-zustand"> · liegt laut Zuständen</span>}</span>
                    <select value={eigenePosition} onChange={(e) => setEigenePosition(e.target.value)} data-testid="position-eigene"
                      className="min-h-11 bg-seite border border-rahmen rounded-knopf px-2 text-schrift">
                      {positionen.map((p) => { const w = positionsModifikator(p, art, 'eigene', weapon.name); return <option key={p} value={p}>{p}{w ? ` (${w > 0 ? '+' : ''}${w})` : ''}</option>; })}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1" title={lage.quellen.positionen}>
                    <span className="text-leise">Position des Ziels</span>
                    <select value={zielPosition} onChange={(e) => setZielPosition(e.target.value)} data-testid="position-ziel"
                      className="min-h-11 bg-seite border border-rahmen rounded-knopf px-2 text-schrift">
                      {positionen.map((p) => { const w = positionsModifikator(p, art, 'gegnerisch', weapon.name); return <option key={p} value={p}>{p}{w ? ` (${w > 0 ? '+' : ''}${w})` : ''}</option>; })}
                    </select>
                  </label>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {lage.taktischerVorteil && (
                  <EgZaehler titel="Taktische Vorteile" text={`+${lage.taktischerVorteil.bonus} je Vorteil (${lage.quellen.vorteil})`}
                    wert={taktischeVorteile} setze={setTaktischeVorteile} mehrMoeglich testid="lage-vorteil" einheit="Vorteil" />
                )}
                {nahkampf && lage.ueberzahl && (
                  <EgZaehler titel="Überzahl" text={`+${lage.ueberzahl.bonusJeKaempfer} je überzähligem Kämpfer, höchstens +${lage.ueberzahl.hoechstens} (${lage.quellen.ueberzahl})${sonderlagen().koloss?.ueberzahlWieStufe ? `; ein Koloss zählt so viele Kämpfer wie die Stufe seines Merkmals (${sonderlagen().quellen.koloss})` : ''}`}
                    wert={ueberzahl} setze={setUeberzahl} mehrMoeglich={ueberzahl * lage.ueberzahl.bonusJeKaempfer < lage.ueberzahl.hoechstens} testid="lage-ueberzahl" einheit="Kämpfer" />
                )}
                {!folge && (nahkampf ? lage.lueckeSuchen : lage.zielen) && (() => {
                  const r = (nahkampf ? lage.lueckeSuchen : lage.zielen)!;
                  return (
                    <EgZaehler titel={nahkampf ? 'Lücke suchen' : 'Zielen'} text={`+${r.bonus} je ${nTicks(r.ticks)}, höchstens +${r.hoechstens} (${nahkampf ? lage.quellen.nah : lage.quellen.fern})`}
                      wert={vorbereitungTicks} setze={setVorbereitungTicks} mehrMoeglich={vorbereitungsBonus(vorbereitungTicks, art) < r.hoechstens} testid="lage-ticks" einheit="Tick" />
                  );
                })()}
                {!nahkampf && lage.deckung && (
                  <div className="bg-seite p-2.5 rounded-knopf border border-rahmen" title={lage.quellen.fern}>
                    <span className="font-bold text-schrift block mb-1">Deckung des Ziels</span>
                    <div className="flex flex-wrap gap-1" role="group" aria-label="Deckung des Ziels">
                      {(['keine', 'leicht', 'schwer'] as const).map((d) => (
                        <Knopf key={d} art={deckung === d ? 'primaer' : 'neutral'} aria-pressed={deckung === d} onClick={() => setDeckung(d)} data-testid={`deckung-${d}`}>
                          {d === 'keine' ? 'Keine' : `${d === 'leicht' ? 'Leicht' : 'Schwer'} (+${lage.deckung![d]} EG)`}
                        </Knopf>
                      ))}
                    </div>
                  </div>
                )}
                {!nahkampf && lage.reichweite && grundreichweite > 0 && (
                  <div className="bg-seite p-2.5 rounded-knopf border border-rahmen" title={lage.quellen.fern}>
                    <label className="font-bold text-schrift block mb-1" htmlFor="ziel-entfernung">Entfernung zum Ziel</label>
                    <div className="flex items-center gap-2">
                      <input id="ziel-entfernung" type="number" min={0} inputMode="decimal" value={entfernung} placeholder={`bis ${grundreichweite}`}
                        onChange={(e) => setEntfernung(e.target.value)} disabled={hasRolled}
                        className="w-20 px-2 py-1 rounded-knopf border border-rahmen bg-erhoeht text-schrift" data-testid="ziel-entfernung" />
                      <span className="text-[11px] text-leise" data-testid="reichweite-eg">
                        m · Grundreichweite {grundreichweite} m{reichweite.zuWeit ? ' – außer Reichweite' : egReichweite > 0 ? ` – +${egReichweite} EG für einen Treffer` : ''}
                        {reichweite.eg > 0 && freieErhoehungen.length > 0 && ` (${freieErhoehungen.join(' und ')}: ${freieErhoehungen.length > 1 ? 'die ersten zwei Erhöhungen' : 'erste Erhöhung'} ohne EG)`}
                        {reichweite.eg > 0 && !!entfernungssinn?.summe && ` (${entfernungssinn.quellen.join(', ')}: −${Math.min(reichweite.eg, entfernungssinn.summe)} EG)`}
                      </span>
                    </div>
                  </div>
                )}
                {!nahkampf && lage.kampfgetuemmel && (
                  <div className="bg-seite p-2.5 rounded-knopf border border-rahmen flex items-center justify-between gap-2" title={lage.quellen.fern}>
                    <div>
                      <span className="font-bold text-schrift block">Ziel im Kampfgetümmel</span>
                      <span className="text-[11px] text-leise">{scharfschuetze ? `entfällt (${scharfschuetze})` : `−${lage.kampfgetuemmel.malus} auf den Angriff`}</span>
                    </div>
                    <Knopf art={kampfgetuemmel ? 'primaer' : 'neutral'} aria-pressed={kampfgetuemmel} onClick={() => setKampfgetuemmel((v) => !v)} data-testid="lage-getuemmel">
                      {kampfgetuemmel ? 'Ja' : 'Nein'}
                    </Knopf>
                  </div>
                )}
              </div>
              {(lageTeile.length > 0 || egDeckung > 0 || egReichweite > 0) && (
                <div className="text-leise" data-testid="lage-summe">
                  Lage: {lageTeile.map((t) => `${t.text} ${t.wert > 0 ? '+' : ''}${t.wert}`).join(', ')}
                  {egReichweite > 0 && `${lageTeile.length ? ' · ' : ''}Reichweite: ${egReichweite} EG zusätzlich für einen Treffer`}
                  {egDeckung > 0 && `${lageTeile.length || egReichweite ? ' · ' : ''}Deckung: ${egDeckung} EG zusätzlich für einen Treffer`}
                </div>
              )}
              <div className="flex items-center gap-1">
                <span className="text-leise text-xs">Sonstiger Modifikator (Spielleitung):</span>
                <Knopf nurSymbol aria-label="Modifikator −1" onClick={() => setSituationalMod((prev) => prev - 1)}>−</Knopf>
                <span className="w-7 text-center tabular-nums font-bold text-xs text-schrift">
                  {situationalMod >= 0 ? `+${situationalMod}` : situationalMod}
                </span>
                <Knopf nurSymbol aria-label="Modifikator +1" onClick={() => setSituationalMod((prev) => prev + 1)}>+</Knopf>
              </div>
            </div>

            {/* Conditions & Wound Penalty summary */}
            {(woundPenalty !== 0 || conditionMods.length > 0) && (
              <div className="pt-2 border-t border-rahmen flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-leise flex items-center gap-1">
                  <AlertCircle size={13} className="text-gold" />
                  Aktive Abzüge:
                </span>
                {woundPenalty !== 0 && (
                  <span className="bg-schaden-grund text-schrift px-2 py-0.5 rounded-knopf text-[11px] font-bold border border-schaden">
                    Wundabzug: {woundPenalty}
                  </span>
                )}
                {conditionMods.map((c) => (
                  <Wahlknopf gewaehlt={activeConditionsState[c.id]} ton="gefahr" mittig key={c.id} onClick={() =>
                      setActiveConditionsState((prev) => ({ ...prev, [c.id]: !prev[c.id] }))
                    } className="text-[11px] font-bold">
                    {c.label} ({c.malus})
                  </Wahlknopf>
                ))}
              </div>
            )}
          </div>

          {/* ── ROW 2: MANÖVER-AUSWAHL (EXAKT NACH REGELWERK) ── */}
          <div className="bg-seite border border-rahmen rounded-karte p-3.5 space-y-2.5">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold uppercase tracking-wider text-gold fantasy-font flex items-center gap-1.5">
                <Zap size={14} /> 2. Meisterschafts-Manöver ansagen
              </span>
              <span className="text-xs text-leise font-medium" title={regeln.quelle}>
                {regeln.kombination.mehrere ? 'mehrere gegen denselben Widerstand möglich' : `${availableManeuvers.filter((m) => m.type === 'mastery').length} erlernte Meisterschaften`}
              </span>
            </div>
            {nahkampf && gelegenheitRegel && !nurFreiVorgabe && !helfen && (
              <Wahlknopf gewaehlt={gelegenheit} className="text-xs" data-testid="gelegenheitsangriff" onClick={() => { setGelegenheit(!gelegenheit); if (haltungJetzt !== haltungDanach) setEigenePosition(alsPosition(gelegenheit ? haltungDanach : haltungJetzt)); }}
                title={`Reaktion auf eine Handlung des Gegners in Nahkampfdistanz (${gelegenheitRegel.quelle})`}>
                Gelegenheitsangriff
              </Wahlknopf>
            )}
            {nahkampf && hilfeRegel && !nurFreiVorgabe && !gelegenheit && (
              <div className="flex flex-wrap items-center gap-1.5" data-testid="zusammenarbeit">
                <Wahlknopf gewaehlt={helfen} disabled={hasRolled} className="text-xs" data-testid="angriff-helfen" onClick={() => setHelfen(!helfen)}
                  title={`Zusammenarbeit im Kampf (${hilfeRegel.quelle}): Hilfsangriff gegen die um ${Math.abs(hilfeRegel.verteidigung)} gesenkte Verteidigung, ${nTicks(hilfeRegel.ticks)}, kein Schaden`}>
                  Ich helfe
                </Wahlknopf>
                {helfen && hilfeMs.fertigkeit && hilfeFertigkeitswert !== null && (
                  <Wahlknopf gewaehlt={hilfeFertigkeitAn} disabled={hasRolled} className="text-xs" data-testid="helfen-fertigkeit" title={hilfeMs.fertigkeit.quelle} onClick={() => setHilfeFertigkeitAn(!hilfeFertigkeitAn)}>
                    mit {hilfeMs.fertigkeit.name} ({hilfeFertigkeitswert})
                  </Wahlknopf>
                )}
                {helfen && hilfeMs.widerstand && (
                  <Wahlknopf gewaehlt={hilfeWiderstandAn} disabled={hasRolled} className="text-xs" data-testid="helfen-widerstand" title={hilfeMs.widerstand.quelle} onClick={() => setHilfeWiderstandAn(!hilfeWiderstandAn)}>
                    gegen {hilfeMs.widerstand.wert}
                  </Wahlknopf>
                )}
                {!helfen && (
                  <span className="flex items-center gap-1 text-xs text-leise" title={`Gesammelter Modifikator der Helfenden für den nächsten Nahkampfangriff gegen dieses Ziel (${hilfeRegel.quelle})`} data-testid="hilfe-modifikator">
                    Hilfe:
                    <Knopf nurSymbol aria-label="Modifikator der Helfenden −1" disabled={hasRolled} onClick={() => setHilfeMod((v) => v - 1)}>−</Knopf>
                    <span className="w-7 text-center tabular-nums font-bold text-schrift">{hilfeMod > 0 ? `+${hilfeMod}` : hilfeMod}</span>
                    <Knopf nurSymbol aria-label="Modifikator der Helfenden +1" disabled={hasRolled} onClick={() => setHilfeMod((v) => v + 1)}>+</Knopf>
                  </span>
                )}
              </div>
            )}
            {tickLagen.length > 0 && !hasRolled && (
              <div className="flex flex-wrap gap-1.5" data-testid="tick-lagen">
                {tickLagen.map((a) => (
                  <Wahlknopf key={a.quelle} gewaehlt={tickLagenAn.has(a.quelle)} className="text-xs" onClick={() => setTickLagenAn((alt) => { const n = new Set(alt); if (!n.delete(a.quelle)) n.add(a.quelle); return n; })}>
                    <span className="tabular-nums font-bold mr-1">{nTicks(a.weniger!)} weniger</span>{a.quelle} – {a.wahl}
                  </Wahlknopf>
                ))}
              </div>
            )}
            {folge?.hinweis && <div className="text-xs text-leise" data-testid="folge-hinweis">{folge.hinweis}</div>}
            {nurFrei && <div className="text-xs text-leise" data-testid="nur-freie-manoever">{nurFrei}: {helfen ? 'keine Manöver, kein Schaden; die Erfolgsgrade erhöhen den Bonus des Hauptangreifers.' : 'nur freie Manöver, keine Meisterschafts-Manöver.'}</div>}

            {/* Maneuvers Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {availableManeuvers.map((m) => {
                const isMastery = m.type === 'mastery';
                const isSelected = isMastery ? gewaehlteManoever.some((g) => g.id === m.id) : gewaehlteManoever.length === 0;
                const sperre = isMastery && !isSelected && regeln.kombination.mehrere ? manoeverHinzufuegbar(gewaehlteManoever, m, regeln) : null;
                return (
                  <Wahlknopf gewaehlt={isSelected} key={m.id} onClick={() => umschaltenManoever(m)} disabled={!!sperre} title={[sperre ?? '', m.page ? `${m.source ?? 'GRW'} S. ${m.page}` : '', ...(m.belege ?? [])].filter(Boolean).join('\n') || undefined} data-testid={`manoever-${m.id}`} className="relative">
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <div className="flex items-center gap-1.5 font-bold text-xs text-schrift">
                        <span>{m.name}</span>
                      </div>
                      <span
                        className={`text-[11px] px-1.5 py-0.2 rounded-knopf font-semibold uppercase tracking-wider ${
                          isMastery
                            ? 'bg-erschoepft-grund text-gold-hell border border-erschoepft'
                            : 'bg-seite text-schrift'
                        }`}
                      >
                        {isMastery ? `${m.egCost} EG` : 'Ohne'}
                      </span>
                    </div>
                    <p className="text-[11px] text-schrift leading-snug line-clamp-2">
                      {m.shortDesc}
                      {isMastery && manoeverZusaetze(heldMs, m.regelId, kampfFertigkeit).map((z) => <span key={z.name} className="block text-leise" data-testid="manoever-meisterschaft"><strong>{z.name}:</strong> {z.text}</span>)}
                    </p>
                  </Wahlknopf>
                );
              })}
            </div>

            {zuPferd?.hinweise.map((t) => <div key={t} className="text-xs text-schrift" data-testid="manoever-beritten">{t}</div>)}
            {manoeverZusatz.wert > 0 && <div className="text-xs text-schrift" data-testid="manoever-zusatzschaden">Zusatzschaden beim Manöver: {manoeverZusatz.quellen.join(', ')}</div>}
            {/* Beschreibung und Voraussetzungen der angesagten Manöver (aus dem Paket) */}
            {kombi.angesagt > 0 && (
              <div className="bg-seite p-2.5 rounded-knopf border border-rahmen text-xs text-schrift mt-1 space-y-1">
                {kombi.manoever.map((m) => (
                  <div key={m.id}>
                    <span className="font-bold text-gold-hell">{m.name}</span>
                    {m.page ? <span className="text-leise"> ({m.source ?? 'GRW'} S. {m.page})</span> : null}:{' '}
                    <span>{m.description}</span>
                    {m.hoechstensGk && <span> Nur gegen Ziele bis Größenklasse {m.hoechstensGk}.</span>}
                  </div>
                ))}
                {weitereZieleMax > 0 && (
                  <div className="flex flex-wrap items-center gap-1" data-testid="weitere-ziele">
                    <span className="text-leise">Weitere Ziele getroffen:</span>
                    {Array.from({ length: weitereZieleMax + 1 }, (_, n) => (
                      <Wahlknopf key={n} gewaehlt={Math.min(weitereZiele, weitereZieleMax) === n} className="text-xs" onClick={() => setWeitereZiele(n)}>{n}</Wahlknopf>
                    ))}
                    {ziele > 1 && regeln.mehrereZiele.egJeZiel && (
                      <span className="text-leise">– EG für weitere Manöver je Ziel ({ziele}×), Meisterschafts-Manöver dabei einmal je Gegner (GRW S. 160)</span>
                    )}
                  </div>
                )}
                {kombi.angesagt > 1 && (
                  <div data-testid="manoever-kombination">
                    Zusammen: {kombi.egKosten} EG, gegen {WIDERSTAND_TEXT[kombi.widerstand]}
                    {kombi.damageMultiplier !== 1 && regeln.kombination.schadenFuerAngriff && `, ${kombi.damageMultiplier === 0 ? 'kein Schaden' : 'halber Schaden'} für den ganzen Angriff`}.
                  </div>
                )}
                {kombi.voraussetzungen.includes('zielen') && (
                  <div data-testid="manoever-voraussetzung" className={!nahkampf && vorbereitungTicks === 0 ? 'text-schrift font-semibold' : ''}>
                    Voraussetzung: mindestens eine Zielen-Aktion vor dem Angriff{!nahkampf && vorbereitungTicks === 0 ? ' – bei „Zielen“ oben sind noch keine Ticks eingetragen.' : '.'}
                  </div>
                )}
                {kombi.voraussetzungen.includes('ringend') && <div data-testid="manoever-voraussetzung">Voraussetzung: Angreifer und Ziel sind ringend.</div>}
              </div>
            )}
          </div>

          {/* ── ROW 3: WURF AUSFÜHREN ── */}
          <div className="bg-seite border border-rahmen rounded-karte p-3.5 space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-gold fantasy-font flex items-center gap-1.5">
                <Dice1 size={14} /> 3. Angriffswurf (2W10 + AT vs. VTD)
              </span>
              <div className="flex items-center gap-1">
                {(['standard', 'safe', 'risk'] as RollType[]).map((mode) => (
                  <Wahlknopf gewaehlt={rollType === mode} mittig key={mode} disabled={!!wurfZwang && mode !== wurfZwang.art} onClick={() => {
                      setRollType(mode);
                      if (hasRolled) handleExecuteRoll(mode);
                    }} className="text-xs font-medium">
                    {mode === 'standard' ? 'Standard' : mode === 'safe' ? 'Sicherheit' : 'Risiko'}
                  </Wahlknopf>
                ))}
              </div>
            </div>
            {wurfZwang && <p className="text-xs text-schrift mt-1" data-testid="wurfart-zwang">{wurfZwang.zustand}: nur {wurfZwang.art === 'safe' ? 'Sicherheitswurf' : wurfZwang.art === 'risk' ? 'Risikowurf' : 'Standardwurf'} erlaubt.</p>}

            {/* Total calculation formula bar */}
            <div className="bg-seite p-2.5 rounded-knopf border border-rahmen flex items-center justify-between text-xs tabular-nums flex-wrap gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-leise">Probe:</span>
                <span className="text-schrift font-bold">2W10</span>
                <span>+</span>
                {hilfeFertigkeit && hilfeFertigkeitswert !== null ? <span title={hilfeFertigkeit.quelle}>{hilfeFertigkeitswert} {hilfeFertigkeit.name}{hilfeZauber ? ` + ${hilfeZauber} Zauber` : ''}</span> : <span title="Basis-AT">{skillTotal} AT</span>}
                {woundPenalty !== 0 && (
                  <span className="text-schrift">({woundPenalty} Wunde)</span>
                )}
                {totalConditionPenalty !== 0 && (
                  <span className="text-schrift">({totalConditionPenalty} Zustand)</span>
                )}
                {situativ.summe !== 0 && !hilfeFertigkeit && (
                  <span className="text-schrift">({situativ.summe > 0 ? '+' : ''}{situativ.summe} Stärken/Meisterschaften)</span>
                )}
                {situationalMod + situationPresetBonus !== 0 && (
                  <span className="text-schrift">
                    ({situationalMod + situationPresetBonus > 0 ? `+${situationalMod + situationPresetBonus}` : situationalMod + situationPresetBonus} Sit.)
                  </span>
                )}
                {extraSPBonus > 0 && <span className="text-gold">(+{extraSPBonus} SP)</span>}
                <span>=</span>
                <strong className="text-schrift text-sm">
                  2W10 {totalAttackModifier + extraSPBonus >= 0 ? `+ ${totalAttackModifier + extraSPBonus}` : `- ${Math.abs(totalAttackModifier + extraSPBonus)}`}
                </strong>
              </div>

              <span className="text-leise">
                Ziel-{zielWiderstand}: <strong className="text-schrift">{zielwert.fehlt ? '–' : effectiveTargetVTD}</strong>{!zielwert.fehlt && hilfeAenderung !== 0 && ` (${targetVTD} − ${Math.abs(hilfeAenderung)})`}
              </span>
            </div>

            {zielwertFehlt && <p className="text-xs text-schrift" data-testid="zielwert-fehlt">{zielwertFehlt}</p>}
            {/* Roll trigger buttons */}
            <div className="flex items-center gap-2">
              <Knopf art="primaer"
                onClick={() => handleExecuteRoll()}
                disabled={isRolling || zielwert.fehlt}
                className="flex-1 text-sm gap-2 active:scale-98"
              >
                <Dice1 size={18} />
                <span>{hasRolled ? 'Erneut würfeln' : 'Angriff würfeln'}</span>
              </Knopf>

              <Knopf
                onClick={() => setManualInputOpen((prev) => !prev)}
                className="text-xs"
                title="Ergebnis vom echten Spieltisch eingeben"
              >
                Tisch-Wurf
              </Knopf>
            </div>

            {/* Manual table dice input */}
            {manualInputOpen && (
              <form onSubmit={handleManualRollSubmit} className="flex flex-wrap items-center gap-2 bg-seite p-2 rounded-knopf border border-erschoepft">
                <span className="text-xs text-schrift">Würfelsumme (2W10):</span>
                <input
                  type="number" aria-label="Ergebnis der Würfel am Tisch"
                  min="2"
                  max="30"
                  placeholder="z.B. 14"
                  value={manualRollVal}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setManualRollVal(e.target.value)}
                  className="w-20 bg-seite text-schrift tabular-nums font-bold text-center px-2 py-1 rounded-knopf border border-rahmen text-xs"
                />
                <Knopf art="primaer"
                  type="submit"
                  disabled={zielwert.fehlt}
                  className="text-xs"
                >
                  Übernehmen
                </Knopf>
              </form>
            )}

            {/* ── ROLL RESULT DISPLAY ── */}
            {hasRolled && egCalculation && (
              <div data-testid="angriff-ergebnis"
                className={`p-3.5 rounded-karte border transition-all ${
                  egCalculation.isSuccess
                    ? isCrit
                      ? 'bg-erschoepft-grund border-erschoepft shadow-amber-950/20'
                      : 'bg-unverletzt-grund border-unverletzt'
                    : 'bg-schaden-grund border-schaden'
                }`}
              >
                <div className="flex justify-between items-center flex-wrap gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex gap-1">
                      {rollDice.map((d, i) => (
                        <span
                          key={i}
                          title={gezaehlt.includes(i) ? 'zählt' : 'zählt nicht'}
                          className={`w-8 h-8 rounded-knopf bg-seite border border-rahmen text-schrift tabular-nums font-extrabold flex items-center justify-center text-sm ${gezaehlt.includes(i) ? '' : 'opacity-40 line-through'}`}
                        >
                          {d}
                        </span>
                      ))}
                    </div>
                    <div>
                      <span className="text-xs text-leise tabular-nums">
                        [{gezaehlt.map((i) => rollDice[i]).join(' + ')}] + {totalAttackModifier + extraSPBonus} =
                      </span>
                      <span className="font-extrabold text-lg text-schrift ml-1.5 tabular-nums">
                        {totalRollResult}
                      </span>
                    </div>
                  </div>

                  <div className="sm:text-right">
                    <span
                      className={`inline-block text-sm font-bold fantasy-font tracking-wide px-2.5 py-0.5 rounded-knopf border ${
                        trifft
                          ? isCrit
                            ? 'bg-erschoepft-grund text-gold-hell border-erschoepft'
                            : 'bg-unverletzt-grund text-schrift border-unverletzt'
                          : 'bg-schaden-grund text-schrift border-schaden'
                      }`}
                    >
                      {egCalculation.outcomeLabel}
                    </span>
                    {trifftDeckung && <div className="text-xs text-schrift font-semibold mt-0.5" data-testid="trifft-deckung">Trifft die Deckung ({egGesamt} von {egReichweite + egDeckung} EG)</div>}
                    {verheerend && patzertabelle && (
                      <PatzerWurf tabelle={patzertabelle} titel="Patzertabelle im Kampf" ergebnis={patzerErgebnis} onErgebnis={setPatzerErgebnis} mitFigur={!!figur.figur} />
                    )}
                    {zuWenigReichweite && <div className="text-xs text-schrift font-semibold mt-0.5" data-testid="zu-weit">{reichweite.zuWeit ? 'Außer Reichweite der Waffe' : `Zu weit: ${egGesamt} von ${egReichweite} EG für die Entfernung`}</div>}
                    <div className="text-xs text-leise tabular-nums mt-0.5">
                      Diff: {egCalculation.differenz >= 0 ? `+${egCalculation.differenz}` : egCalculation.differenz} vs. VTD {effectiveTargetVTD}
                    </div>
                    {herausragend && (
                      <div className="text-xs text-schrift font-semibold mt-0.5" data-testid="angriff-herausragend-ticks" title={herausragend.quelle}>
                        Herausragend: {herausragend.weniger} Tick weniger, Angriff dauert {nTicks(herausragend.ticks)}
                      </div>
                    )}
                  </div>
                </div>

                {angreifer !== 'begleiter' && splitterpunkte > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2.5 empty:hidden">
                    <Mondgabe art={gewuerfelteArt} wundabzug={woundPenalty} splitterpunkte={splitterpunkte} genutzt={mondGenutzt}
                      ergebnis={{ dice: rollDice, result: diceSum, isFumble, isCrit, grossmeisterWuerfel: target.grossmeister ? rollDice[rollDice.length - 1] : undefined }}
                      onEinsatz={(_grund, a) => {
                        onSpendSplitterpunkt(a.kosten);
                        setMondGenutzt(true);
                        if (a.ergebnis) { setRollDice(a.ergebnis.dice); setDiceSum(a.ergebnis.result); setIsFumble(a.ergebnis.isFumble); setIsCrit(a.ergebnis.isCrit); }
                        if (a.bonus) setExtraSPBonus((prev) => prev + a.bonus!);
                      }} />
                  </div>
                )}
                {hilfeBeitrag !== null && (
                  <div className="mt-2.5 pt-2.5 border-t border-rahmen text-sm font-bold text-schrift" data-testid="hilfe-beitrag">
                    {hilfeText}
                  </div>
                )}
                {trifft && !helfen && (
                  <div className="mt-2.5 pt-2.5 border-t border-rahmen flex items-center justify-between text-xs">
                    <span className="font-semibold text-schrift">
                      Erfolgsgrade (EG):{' '}
                      <strong className="text-schrift text-sm font-bold tabular-nums">
                        {egCalculation.eg} EG
                      </strong>
                    </span>
                    <span className="text-leise">
                      Noch frei:{' '}
                      <strong
                        className={`tabular-nums font-bold ${
                          remainingEG === 0 ? 'text-schrift' : 'text-gold'
                        }`}
                      >
                        {remainingEG} EG
                      </strong>
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── ROW 4: ERFOLGSGRADE EINSETZEN (WENN TREFFER) – freie Manöver und Kosten des Manövers aus dem Paket, GRW S. 161 ── */}
          {hasRolled && egCalculation && trifft && !helfen && (
            <div className="bg-seite border border-rahmen rounded-karte p-3.5 space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold uppercase tracking-wider text-gold fantasy-font flex items-center gap-1.5">
                  <Award size={14} /> 4. Erfolgsgrade einsetzen ({egCalculation.eg} EG{egReichweite > 0 ? `, davon ${egReichweite} für die Reichweite` : ''}{egDeckung > 0 ? `${egReichweite > 0 ? ',' : ', davon'} ${egDeckung} für die Deckung` : ''})
                </span>
                <span className="text-xs tabular-nums text-leise">
                  Eingesetzt: {totalEgAllocated + (streiftreffer ? 0 : manoeverKosten)} / {totalEgAvailable} EG
                </span>
              </div>

              {egDeckung > 0 && (
                <div className="p-2.5 rounded-knopf bg-erhoeht border border-rahmen text-xs text-schrift" data-testid="eg-deckung" title={lage.quellen.fern}>
                  Deckung: {egDeckung} EG zusätzlich für den Treffer
                </div>
              )}
              {kombi.angesagt > 0 && (
                streiftreffer ? (
                  <div className="p-2.5 rounded-knopf bg-schaden-grund border border-schaden text-xs text-schrift" data-testid="streiftreffer" title={regeln.quelle}>
                    <strong>Streiftreffer:</strong> {selectedManeuver.name} {kombi.angesagt > 1 ? 'brauchen' : 'braucht'} {manoeverKosten} EG. Die Wirkung {kombi.angesagt > 1 ? 'der Manöver' : 'des Manövers'} bleibt aus,
                    alle Erfolgsgrade verfallen – {regeln.quelle}.
                    {streifOhneSchaden ? (
                      <div className="mt-1.5" data-testid="streif-nur-betaeubung">
                        Der Angriff verursacht ohnehin keinen Schaden: Du erleidest {anzahl(kombi.angesagt * regeln.streiftrefferBetaeubung, 'Punkt', 'Punkte')} Betäubungsschaden.
                      </div>
                    ) : (
                      <div className="mt-1.5 flex flex-col gap-1" role="radiogroup" aria-label="Nachteil des Streiftreffers">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input type="radio" name="streif-nachteil" checked={!streifBetaeubungGewaehlt} disabled={!!damageRollResult}
                            onChange={() => setStreifBetaeubungGewaehlt(false)} data-testid="streif-abzug" />
                          Schaden um {kombi.angesagt * regeln.streiftrefferSchaden} senken
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input type="radio" name="streif-nachteil" checked={streifBetaeubungGewaehlt} disabled={!!damageRollResult}
                            onChange={() => setStreifBetaeubungGewaehlt(true)} data-testid="streif-betaeubung" />
                          stattdessen selbst {anzahl(kombi.angesagt * regeln.streiftrefferBetaeubung, 'Punkt', 'Punkte')} Betäubungsschaden erleiden
                        </label>
                      </div>
                    )}
                    {stil && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5" data-testid="kampfstil">
                        {stile.length > 1 ? stile.map((s) => (
                          <Wahlknopf key={s.name} gewaehlt={s.name === stil.name} className="text-xs" onClick={() => setStilName(s.name)}>{s.name}: {s.weniger ? `Angriff ${nTicks(s.weniger)} kürzer` : `Ziel verliert ${nTicks(s.zielTicks)} mehr`}</Wahlknopf>
                        )) : <span>{stil.name}: {stil.weniger ? `Angriff ${nTicks(stil.weniger)} kürzer` : `Ziel verliert ${nTicks(stil.zielTicks)} mehr`}</span>}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-2.5 rounded-knopf bg-erhoeht border border-rahmen text-xs text-schrift" data-testid="manoever-kosten">
                    {selectedManeuver.name}: {manoeverKosten} EG für {kombi.angesagt > 1 ? 'die angesagten Manöver' : 'das angesagte Manöver'}
                    {schildId && (() => {
                      // Schild beschädigen (GRW S. 97): je Härtepunkt über der Grenze ein weiterer EG, doppelte EG oder zweiter Treffer demoliert
                      const sf = schildSchadenFolge(schildHaerte, freieEg, schildAngeschlagen, undefined, schildId);
                      return sf && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5" data-testid="schild-beschaedigen">
                          <label className="flex items-center gap-1">Härte des Schilds
                            <input type="number" min={0} value={schildHaerte} onChange={(e) => setSchildHaerte(Math.max(0, Number(e.target.value) || 0))} className="w-14 bg-erhoeht border border-rahmen rounded-knopf px-1" aria-label="Härte des Schilds" />
                          </label>
                          <label className="flex items-center gap-1"><input type="checkbox" checked={schildAngeschlagen} onChange={(e) => setSchildAngeschlagen(e.target.checked)} /> schon angeschlagen</label>
                          <span className="font-bold" data-testid="schild-beschaedigen-folge">
                            {sf.folge ? `Schild ${sf.folge}` : `Schild hält (${sf.noetig} weitere EG nötig)`}
                          </span>
                          <span className="text-leise">({sf.quelle})</span>
                        </div>
                      );
                    })()}
                  </div>
                )
              )}

              {folgeTicks > 0 && weiter && (
                <div className="p-2.5 rounded-knopf bg-erhoeht border border-rahmen text-xs text-schrift" data-testid="folgeangriff">
                  <strong>{folgeManoever!.name}:</strong> {nTicks(folgeTicks)} mehr, dafür sofort ein weiterer Angriff{weiter.malus ? ` mit −${weiter.malus}` : ''}{weiter.danach ? ' und danach ein dritter' : ''}.
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {nachtrag && !streiftreffer && (
                  <EgZaehler titel={nachtrag.name} text={`+${nachtrag.schaden} Schaden je ${nachtrag.eg} EG und ${nTicks(nachtrag.ticks)}, höchstens ${nachtrag.hoechstens}×`} wert={nachMal} setze={setNachMal}
                    mehrMoeglich={nachMal < nachtrag.hoechstens && remainingEG >= nachtrag.eg} testid="eg-nachtraeglich" />
                )}
                {/* Wuchtangriff */}
                <EgZaehler
                  titel="Wuchtangriff"
                  text={`+${wuchtJeEg} Schaden je EG${wuchtJeEg > 1 ? ' (Merkmal der Waffe)' : ''}`}
                  wert={egDamageSpent}
                  setze={setEgDamageSpent}
                  mehrMoeglich={remainingEG >= egJePunkt}
                  testid="eg-wucht"
                />

                {/* Störender Angriff */}
                {stoerend && (
                  <EgZaehler
                    titel="Störender Angriff"
                    text={`Entschlossenheit des Ziels gegen Unterbrechung +${stoerend.je_eg?.entschlossenheit_erschwert} je EG`}
                    wert={egStoerendSpent}
                    setze={setEgStoerendSpent}
                    mehrMoeglich={remainingEG >= egJePunkt}
                    testid="eg-stoerend"
                  />
                )}

                {/* Betäubungsschlag (nur Nahkampf) */}
                {betaeubung && (
                  <div className="bg-seite p-2.5 rounded-knopf border border-rahmen flex items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-schrift block">Betäubungsschlag</span>
                      <span className="text-[11px] text-leise">{betaeubung.eg ?? 1} EG: Schaden wird Betäubungsschaden</span>
                    </div>
                    <Knopf
                      art={betaeubungsschlag ? 'erholung' : 'neutral'}
                      aria-pressed={betaeubungsschlag}
                      disabled={!betaeubungsschlag && remainingEG < (betaeubung.eg ?? 1) * egJePunkt}
                      onClick={() => setBetaeubungsschlag((v) => !v)}
                      data-testid="eg-betaeubung"
                    >
                      {betaeubungsschlag ? 'Gewählt' : `${betaeubung.eg ?? 1} EG`}
                    </Knopf>
                  </div>
                )}

                {/* Weitere EG je angesagtem Manöver */}
                {!streiftreffer && kombi.manoever.filter((m) => m.jeWeiteremEg).map((m) => (
                  <EgZaehler
                    key={m.id}
                    titel={m.name}
                    text={`Je weiterem EG: ${m.jeWeiteremEg}`}
                    wert={egManoeverExtraJe[m.id] ?? 0}
                    setze={(f) => setEgManoeverExtraJe((alt) => ({ ...alt, [m.id]: f(alt[m.id] ?? 0) }))}
                    mehrMoeglich={remainingEG > 0}
                    testid={kombi.manoever.filter((x) => x.jeWeiteremEg).length > 1 ? `eg-manoever-${m.id}` : 'eg-manoever'}
                  />
                ))}
              </div>
            </div>
          )}

          {/* ── ROW 5: DIREKTER SCHADENSWURF (INTEGRIERTER SCHADEN) ── */}
          {hasRolled && egCalculation && trifft && !helfen && (
            <div className="bg-seite border border-rahmen rounded-karte p-3.5 space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold uppercase tracking-wider text-gold fantasy-font flex items-center gap-1.5">
                  <Flame size={14} className="text-schaden" /> 5. Schaden auswürfeln
                </span>
                <span className="text-xs tabular-nums text-schrift">
                  Formel: <strong className="text-schrift">{weapon.damage || '1W6'}</strong>{schadensZusatz}
                </span>
              </div>

              {egNachfrage && (
                <div role="alertdialog" aria-label="Erfolgsgrade nicht eingesetzt" data-testid="eg-nachfrage" className="p-3 rounded-knopf bg-erhoeht border border-gold space-y-2 text-xs text-schrift">
                  <p><strong>{remainingEG} EG</strong> {remainingEG === 1 ? 'ist' : 'sind'} noch nicht eingesetzt.</p>
                  <div className="flex flex-wrap gap-2">
                    <Knopf art="sekundaer" onClick={() => handleRollDamage(remainingEG)} data-testid="eg-nachfrage-wucht">
                      Als Wuchtangriff (+{remainingEG * wuchtJeEg} Schaden) und würfeln
                    </Knopf>
                    <Knopf art="neutral" onClick={() => handleRollDamage()} data-testid="eg-nachfrage-verfallen">Verfallen lassen und würfeln</Knopf>
                    <Knopf art="neutral" onClick={() => setEgNachfrage(false)}>Zurück</Knopf>
                  </div>
                </div>
              )}

              {/* Damage Action Button */}
              <Knopf
                onClick={schadenAnfragen}
                className="w-full damage-roll-btn text-sm gap-2 active:scale-98"
              >
                <Flame size={16} />
                <span>
                  {damageRollResult
                    ? 'Schaden erneut würfeln'
                    : `Schaden würfeln (${weapon.damage || '1W6'}${schadensZusatz})`}
                </span>
              </Knopf>

              {/* Damage Roll Result Details */}
              {damageRollResult && (
                <div data-testid="schaden-ergebnis" className="bg-seite p-3 rounded-karte border border-schaden space-y-2">
                  <div className="flex justify-between items-center flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-leise tabular-nums">Waffenschaden:</span>
                      <span className="text-sm tabular-nums font-bold text-schrift">
                        [{damageRollResult.baseDice.join(', ')}]
                        {damageRollResult.baseBonus !== 0 && (damageRollResult.baseBonus > 0 ? ` + ${damageRollResult.baseBonus}` : ` - ${Math.abs(damageRollResult.baseBonus)}`)}
                      </span>
                      {damageRollResult.maneuverDice.length > 0 && (
                        <span className="text-xs text-gold-hell tabular-nums">
                          + Manöver [{damageRollResult.maneuverDice.join(', ')}]
                        </span>
                      )}
                      {extraSpellDmg > 0 && (
                        <span className="text-xs text-gold-hell tabular-nums">
                          + {extraSpellDmg} Zauber
                        </span>
                      )}
                      {egDamageSpent > 0 && (
                        <span className="text-xs text-schrift tabular-nums">
                          + {egDamageSpent * wuchtJeEg} Wucht
                        </span>
                      )}
                    </div>

                    <div className="text-right">
                      <span className="text-xs text-leise mr-1.5">Netto am Ziel:</span>
                      <span className="text-lg font-extrabold text-schaden tabular-nums">
                        {damageRollResult.netDamage} {damageRollResult.damageType}
                      </span>
                    </div>
                  </div>

                  {merkmalListe.length > 0 && (
                    <div className="text-xs tabular-nums text-leise" data-testid="schaden-rechnung">{damageRollResult.breakdownText}</div>
                  )}

                  {umwurf && (
                    <div className="text-xs text-schrift" data-testid="umwerfen" title={umwurf.quelle}>
                      {umwurf.name}: {umwurf.summe === null ? 'Fertigkeitspunkte + Schaden gegen das KW des Ziels' : <>Summe <strong>{umwurf.summe}</strong> ({target.fertigkeitspunkte} Fertigkeitspunkte + {damageRollResult.netDamage} Schaden). Liegt das KW des Ziels darunter, liegt es am Boden.</>}
                      {umwurf.ticks > 0 && ` Es verliert in jedem Fall ${nTicks(umwurf.ticks)}.`}
                    </div>
                  )}

                  <div className="pt-2 border-t border-rahmen text-xs tabular-nums text-leise flex justify-between items-center flex-wrap gap-2">
                    <span>
                      Brutto: <strong className="text-schrift">{damageRollResult.grossDamage}</strong>
                      {targetArmor > 0 && (
                        <span>
                          {' '}· Rüstung: -{damageRollResult.effectiveArmor} SR
                          {damageRollResult.effectiveArmor < targetArmor && (
                            <span className="text-schrift"> ({targetArmor - damageRollResult.effectiveArmor} ignoriert)</span>
                          )}
                        </span>
                      )}
                    </span>

                    {damageRollResult.appliedConditions.length > 0 && (
                      <span className="text-gold font-bold">
                        Effekte: {damageRollResult.appliedConditions.join(', ')}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Optional Notes */}
          <div>
            <input
              type="text"
              value={attackNote}
              onChange={(e) => setAttackNote(e.target.value)}
              placeholder="Notiz zum Ziel / Angriff (optional, z.B. 'Ork-Anführer mit Schild')..."
              className="w-full bg-seite border border-rahmen rounded-knopf text-xs text-schrift px-3 py-2 focus:outline-hidden focus:border-gold"
            />
          </div>
        </div>

        <FigurHaken f={figur} lage="leiste" onBegonnen={hasRolled ? undefined : onClose} />
        {/* ── FOOTER ACTIONS ── */}
        <div className="bg-seite p-3.5 sm:p-4 border-t border-rahmen flex items-center justify-between gap-2 shrink-0">
          <Knopf
            onClick={onClose}
            className="text-xs"
          >
            Abbrechen
          </Knopf>

          <div className="flex flex-wrap justify-end items-center gap-2">
            {!hasRolled && (
              // am Handy liegt der Würfelknopf weit unten im Formular
              <Knopf art="primaer" className="sm:hidden flach:inline-flex" disabled={isRolling || zielwert.fehlt} title={zielwertFehlt} onClick={() => handleExecuteRoll()}><Dice1 size={16} />Jetzt würfeln</Knopf>
            )}
            {hasRolled && weiter && (
              // auch ohne Schadenswurf (Würfel am Tisch), dann aber nicht als Hauptknopf
              <Knopf art={trifft && attackCausesDamage && !damageRollResult ? 'neutral' : 'primaer'} className="text-xs sm:text-sm gap-1.5" data-testid="weiterer-angriff" onClick={() => handleCompleteAttack(true)}>Weiter zum {weiter.nr}. Angriff</Knopf>
            )}
            {hasRolled && (
              trifft && attackCausesDamage && !damageRollResult ? (
                <div className="flex flex-wrap justify-end items-center gap-2">
                  <Knopf
                    onClick={() => handleCompleteAttack(false)}
                    className="text-xs"
                    title="Angriff abschließen ohne Schaden auszuwürfeln"
                  >
                    Ohne Schaden vollenden
                  </Knopf>
                  <Knopf art="primaer"
                    onClick={schadenAnfragen}
                    className="text-xs sm:text-sm gap-1.5 active:scale-95"
                  >
                    <Flame size={16} />
                    <span>
                      Schaden würfeln ({weapon.damage || '1W6'}{schadensZusatz})
                    </span>
                  </Knopf>
                </div>
              ) : (
                <Knopf art={weiter ? 'neutral' : 'primaer'}
                  onClick={() => handleCompleteAttack(false)}
                  className="text-xs sm:text-sm gap-1.5"
                >
                  <Check size={16} />
                  <span>
                    Angriff vollenden
                    {damageRollResult ? ` (${damageRollResult.netDamage} Schaden)` : ''}
                  </span>
                </Knopf>
              )
            )}
          </div>
        </div>
      </Dialogfenster>
    </Dialoghintergrund>
  );
};

export default AttackModal;
