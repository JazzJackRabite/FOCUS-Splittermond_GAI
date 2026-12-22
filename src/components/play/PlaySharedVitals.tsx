import { dauerHalbiert, einsaetzeImSpiel } from '../../regelwerk/meisterschaftseinsatz';
import { meisterschaftsIdsVon } from '../../regelwerk/merkmale';
import { KanalHinweis } from './KanalHinweis';
import { standardGesundheitsstufen, sterberegeln } from '../../regelwerk/schadenUndHeilung';
import { fokusDurchZustaende, mitZustaenden, zustandsErklaerung, zustandswerte } from '../../regelwerk/zustandswerte';
import { alchemikaGrenze, gswImGelaende, schadensResistenzen } from '../../regelwerk/spieltisch';
import { DAUER } from './SituativeBoni';
import { alleZustaende, zustandHatStufe, zustandQuelle, zustandsverlauf } from '../../regelwerk/zustaende';
import { Rauten, Knopf, Wahlknopf, Leistenknopf, Feldknopf } from '../../fundament';
import React, { useState, useMemo } from 'react';
import {
  AlertTriangle,
  Check,
  Sparkles,
  Shield,
  Flame,
  Plus,
  Heart,
  Zap,
  RefreshCw,
  Timer,
} from 'lucide-react';
import { useCharacter } from '../../context/CharacterContext';
import { usePlaySession } from '../../context/PlaySessionContext';
import { AktiveAbwehr } from './AktiveAbwehr';
import { InitiativWurf } from './InitiativWurf';
import { tiergestaltLage } from '../../regelwerk/tiergestalt';
import { initiativRegel } from '../../regelwerk/kampfbeginn';
import { Splittergaben } from './Splittergaben';
import { grwFertigkeitsattribute, grwGesundheitsstufen } from '../../regelwerk/grwListen';
import { zustandTooltip } from '../../utils/conditionModifiers';
import { toast } from 'react-hot-toast';
import { generateId } from '../../utils/id';
import type { StatusCondition, HealthSlot, ChanneledSpell } from '../../types';
import { TakeDamageModal } from './TakeDamageModal';
import { AussenSchaden } from './AussenSchaden';
import { useGepaeckTraenke } from './useGepaeckTraenke';
import { Umgebung } from './Umgebung';
import { sonderlagen, unterbrechenSchwierigkeit } from '../../regelwerk/kampflage';
import { HealModal } from './HealModal';
import type { HeilkundeAnwendung } from './HeilkundeProbe';
import { sterbeIntervall, sterbendName } from '../../regelwerk/heilkunde';
import { wuerfelAusdruck } from '../../regelwerk/patzer';
import { zustaendeFuerAbzuege } from '../../regelwerk/staerkenfelder';
import { regelIdsErmitteln } from '../../regelwerk/ids';
import { aktiverKatalog } from '../../regelwerk/bruecke';
import { anpassungsWirkungen } from '../../regelwerk/systemanpassungen';
import { FocusCostModal } from './FocusCostModal';
import { FocusRegenModal } from './FocusRegenModal';
import { getActiveSpellModifiers, zauberHoechstbonus } from '../../utils/magicRules';

// ============================================================================
// Compound Stepper Button Component (matches user's screenshot)
// [  −        Label / Symbol        1   +  ]
// ============================================================================

interface CompoundStepperProps {
  label: string;
  symbol?: string;
  variant: 'amber' | 'red' | 'blue' | 'teal';
  amount: number;
  onAmountChange: (val: number) => void;
  onMinus: () => void;
  onPlus: () => void;
  onLabelClick?: () => void;
  minusTitle?: string;
  plusTitle?: string;
}

const CompoundStepper: React.FC<CompoundStepperProps> = ({
  label,
  symbol,
  variant,
  amount,
  onAmountChange,
  onMinus,
  onPlus,
  onLabelClick,
  minusTitle = 'Verringern / Heilen',
  plusTitle = 'Hinzufügen / Ausgeben',
}) => {
  const styles = {
    amber: {
      border: 'border-erschoepft hover:border-gold',
      bg: 'bg-erschoepft-grund',
      accent: 'text-gold',
      text: 'text-schrift',
      hoverBtn: 'hover:bg-rahmen',
    },
    red: {
      border: 'border-schaden hover:border-schaden',
      bg: 'bg-schaden-grund',
      accent: 'text-schaden',
      text: 'text-schrift',
      hoverBtn: 'hover:bg-rahmen',
    },
    blue: {
      border: 'border-rahmen hover:border-kanalisiert',
      bg: 'bg-kanalisiert-grund',
      accent: 'text-kanalisiert',
      text: 'text-schrift',
      hoverBtn: 'hover:bg-rahmen',
    },
    teal: {
      border: 'border-temporaer hover:border-temporaer',
      bg: 'bg-temporaer-grund',
      accent: 'text-temporaer',
      text: 'text-schrift',
      hoverBtn: 'hover:bg-rahmen',
    },
  }[variant];

  return (
    <div
      className={`flex items-center justify-between rounded-knopf border ${styles.border} ${styles.bg} px-1.5 min-h-11 select-none transition-all`}
    >
      {/* Minus Button */}
      <Leistenknopf
        onClick={onMinus}
        title={minusTitle}
        aria-label={minusTitle}
        className={`text-base font-bold ${styles.accent} ${styles.hoverBtn} shrink-0`}
      >
        −
      </Leistenknopf>

      {/* Center Label (Clickable) */}
      <Leistenknopf
        onClick={onLabelClick || onPlus}
        className={`flex-1 text-center font-bold text-xs tracking-wide ${styles.text} hover:opacity-90 px-0.5 min-w-0 truncate gap-1`}
      >
        <span className="truncate">{label}</span>
        {symbol && <span className="tabular-nums text-[11px] opacity-90 shrink-0">{symbol}</span>}
      </Leistenknopf>

      {/* Right Stepper: Value + Plus */}
      <div className="flex items-center gap-0.5 shrink-0">
        <input
          type="number"
          min={1}
          max={20}
          value={amount}
          onFocus={(e) => e.target.select()}
          onChange={(e) => onAmountChange(Math.max(1, Math.min(20, parseInt(e.target.value, 10) || 1)))}
          className={`w-6 sm:w-7 text-center bg-transparent border-0 tabular-nums font-bold text-xs ${styles.text} focus:outline-none p-0`}
        />
        <Leistenknopf
          onClick={onPlus}
          title={plusTitle}
          aria-label={plusTitle}
          className={`text-base font-bold ${styles.accent} ${styles.hoverBtn} shrink-0`}
        >
          +
        </Leistenknopf>
      </div>
    </div>
  );
};

// ============================================================================
// PlaySharedVitals Main Component
// ============================================================================

export interface PlaySharedVitalsProps {
  isMinimal?: boolean;
}

export const PlaySharedVitals: React.FC<PlaySharedVitalsProps> = ({ isMinimal = false }) => {
  const { state, dispatch, calc } = useCharacter();
  const session = usePlaySession();

  const { playState, name, race, moonSign } = state;
  const {
    maxLP,
    maxFO,
    currentWoundPenalty,
    currentHealthLevelName,
    derived,
    robustBonus,
    armorSR,
    gearVtdBonus,
    splinterPoints: maxSplitter,
    heldengrad,
    totalHandicap = 0,
  } = calc;
  const ohneSplitter = anpassungsWirkungen(aktiverKatalog()).splitterpunkte === 0;

  const { focus, splitterPoints, channeledSpells, dyingLevel } = playState;
  // In Tiergestalt gelten die Lebenspunkte des Tieres (GRW S. 218): Leiste, Schaden und Heilung laufen darüber
  const tier = tiergestaltLage(playState.tiergestalt);
  const healthSlots = tier?.felder ?? playState.healthSlots;
  const lpJeStufe = tier?.lp ?? maxLP;
  const [abwehrOffen, setAbwehrOffen] = useState(false);
  const [initiativeOffen, setInitiativeOffen] = useState(false);
  const conditions = playState.conditions ?? [];
  const tempHP = playState.tempHP ?? 0;
  const tempHPUsed = playState.tempHPUsed ?? 0;
  const activeTempHP = Math.max(0, tempHP - tempHPUsed);
  const lpModifier = playState.lpModifier ?? 0;

  // Damage & Heal modals & Stepper amounts state
  const [showTakeDamageModal, setShowTakeDamageModal] = useState<boolean>(false);
  const [aussenOffen, setAussenOffen] = useState(false);
  const [showHealModal, setShowHealModal] = useState<boolean>(false);
  const [tempHPAmount, setTempHPAmount] = useState<number>(1);

  const [showFocusCostModal, setShowFocusCostModal] = useState<boolean>(false);
  const [showFocusRegenModal, setShowFocusRegenModal] = useState<boolean>(false);

  // Condition dropdown state

  // Minimal condition quick-picker state (Tab Spielen)
  const [showMinimalConditionPicker, setShowMinimalConditionPicker] = useState<boolean>(false);
  const [selectedMinimalCondition, setSelectedMinimalCondition] = useState<string>('Liegend');
  const [minimalConditionLevel, setMinimalConditionLevel] = useState<number>(1);

  const totalChanneledFO = (channeledSpells ?? []).reduce((sum, s) => sum + (s.channeledFocus || 0), 0);
  const consumedLP = healthSlots.filter((s) => s.type === 'consumed').length;
  const exhaustedLP = healthSlots.filter((s) => s.type === 'exhausted').length;
  const channeledLP = healthSlots.filter((s) => s.type === 'channeled').length;
  // Lebenspunkte = LP je Gesundheitsstufe × Zahl der Stufen (GRW S. 172: 5 × LP). Die Kästchen dahinter gehören zur
  // Sterbe-Rechnung (Stufe nach Todgeweiht) und zählen nicht als Lebenspunkte.
  const totalLP = tier ? tier.gesamt : maxLP > 0 ? maxLP * standardGesundheitsstufen().length || healthSlots.length : healthSlots.length;
  const freeLP = healthSlots.slice(0, totalLP).filter((s) => s.type === 'empty').length;
  const totalDamage = consumedLP + exhaustedLP + channeledLP;

  const gepaeckTraenke = useGepaeckTraenke();
  const zwFokus = useMemo(() => zustandswerte(conditions), [conditions]);
  const fokusGesperrt = fokusDurchZustaende(maxFO, zwFokus);
  const focusAvailable = Math.max(0, maxFO - focus.exhausted - focus.channeled - focus.consumed - fokusGesperrt);
  // Zauberboni auf abgeleitete Werte sind auf den Höchstbonus aus Zauberei begrenzt (GRW S. 18–19)
  const hoechstbonusZauber = zauberHoechstbonus(calc);
  const activeSpellMods = useMemo(() => getActiveSpellModifiers(channeledSpells, hoechstbonusZauber), [channeledSpells, hoechstbonusZauber]);
  // Blutiges Antlitz, geheime Gabe: ein Gefährte trägt die eigenen Wundabzüge bzw. man trägt die eines Gefährten (GRW S. 83)
  const effectiveWoundPenalty = (playState.wundabzugGetragen ? 0 : Math.min(0, currentWoundPenalty + activeSpellMods.woundPenaltyReduction))
    + Math.min(0, playState.wundabzugUebernommen ?? 0);
  const woundPenaltyDisplay = effectiveWoundPenalty;

  // Zustände wirken auf die abgeleiteten Werte (Zahlen aus den Paketeinträgen, regelwerk/zustandswerte.ts)
  const zw = useMemo(() => zustandswerte(zustaendeFuerAbzuege(state, conditions)), [conditions, state.strengthsList]);
  // Wundabzüge gelten auch für Initiative und Geschwindigkeit (GRW S. 157, 172): GSW sinkt, INI steigt (kleiner ist besser)
  // Gelände halbiert bzw. drittelt die Geschwindigkeit (GRW S. 160)
  // Zu- und Abschläge (Zauber, Wundabzug) vor dem Halbieren durch Zustände wie Lahm (Kernregel Rundung, GRW S. 11)
  const effectiveGSW = gswImGelaende(Math.max(0, mitZustaenden('GSW', derived.GSW + activeSpellMods.gswBonus + effectiveWoundPenalty, zw)), playState.umgebung?.gelaende);
  const effectiveINI = mitZustaenden('INI', derived.INI + activeSpellMods.iniBonus, zw) - effectiveWoundPenalty;
  // Splittergabe Widerstand gegen eine Probe (GRW S. 81), solange sie gilt
  const spW = (w: 'VTD' | 'KW' | 'GW') => (playState.widerstandBonus?.wert === w ? playState.widerstandBonus.punkte : 0);
  const effectiveVTD = mitZustaenden('VTD', derived.VTD + activeSpellMods.vtdBonus, zw) + spW('VTD');
  const effectiveSR = mitZustaenden('SR', (derived.SR || 0) + activeSpellMods.srBonus, zw);
  const effectiveGW = mitZustaenden('GW', (derived.GW || 0) + activeSpellMods.gwBonus, zw) + spW('GW');
  const effectiveKW = mitZustaenden('KW', (derived.KW || 0) + activeSpellMods.kwBonus, zw) + spW('KW');
  const spMarke = (w: 'VTD' | 'KW' | 'GW') => spW(w) > 0 && (
    <span className="text-[11px] text-schrift font-bold ml-1 px-1 rounded-knopf border border-gold" data-testid={`widerstand-sp-${w}`}
      title="Splittergabe Widerstand gegen eine Probe (GRW S. 81)">+{spW(w)} SP</span>
  );

  // Heilkunde (GRW S. 139–140): Schaden bei Misslingen, Tagesgrenze, Bonus für die Ruhephase, Zustand senken, Lebenspunkte sofort
  const heilkundeAnwenden = (a: HeilkundeAnwendung) => {
    const hk = playState.heilkunde ?? {};
    const neu = { ...hk };
    if (a.zaehlt) {
      if (a.art === 'schaden') neu.schaden = true;
      else if (a.zustand) neu.zustaende = [...(hk.zustaende ?? []), a.zustand.key];
    }
    if (a.ruhephaseBonus) neu.ruhephaseBonus = (hk.ruhephaseBonus ?? 0) + a.ruhephaseBonus;
    let conds = conditions;
    if (a.zustand && a.stufeNeu !== undefined) {
      conds = a.stufeNeu <= 0 ? conditions.filter((c) => c.id !== a.zustand!.id) : conditions.map((c) => (c.id === a.zustand!.id ? { ...c, level: a.stufeNeu } : c));
    }
    session.logAndDispatch({ type: 'PLAY_FELDER', payload: { heilkunde: neu, conditions: conds } },
      { category: 'heal', title: `Heilkunde: ${a.art === 'schaden' ? 'Schaden versorgen' : a.zustand?.key ?? ''}`, description: `${a.text} (GRW S. 139–140)`, badge: { text: 'Heilkunde', variant: a.schaden ? 'danger' : 'success' } });
    if (a.lpSofort) dispatch({ type: 'PLAY_UNDO_DAMAGE', payload: { kind: 'consumed', amount: a.lpSofort, maxLP } });
    if (a.schaden) dispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', amount: a.schaden, maxLP } });
  };

  const formatConditionLabel = (c: StatusCondition) => {
    let lbl = c.key;
    if (c.level && c.level > 1) lbl += ` ${c.level}`;
    if (c.note) lbl += ` (${c.note})`;
    return lbl;
  };

  const handleAddQuickCondition = (conditionKey: string, customLevel?: number) => {
    const hasLevels = zustandHatStufe(conditionKey);
    const existing = conditions.find((c) => c.key === conditionKey);
    const levelToSet = hasLevels ? (existing ? (existing.level ?? 1) + 1 : (customLevel ?? 1)) : undefined;

    const newCondition: StatusCondition = {
      id: generateId(),
      key: conditionKey,
      level: levelToSet,
    };

    session.logAndDispatch(
      { type: 'PLAY_ADD_CONDITION', payload: newCondition },
      {
        category: 'condition',
        title: `Zustand erhalten: ${conditionKey}`,
        description: formatConditionLabel(newCondition),
        badge: { text: conditionKey, variant: 'warning' },
      }
    );

    toast.success(
      existing && hasLevels
        ? `Zustand ${conditionKey} auf Stufe ${levelToSet} erhöht`
        : `Zustand ${conditionKey}${levelToSet && levelToSet > 1 ? ` ${levelToSet}` : ''} hinzugefügt`
    );
  };

  // Slot click removal
  const handleRemoveSlotDamage = (slot: HealthSlot, index: number) => {
    session.logAndDispatch(
      { type: 'PLAY_UNDO_DAMAGE', payload: { kind: slot.type as 'exhausted' | 'consumed' | 'channeled', amount: 1, maxLP } },
      {
        category: 'heal',
        title: '1 Schadenspunkt entfernt',
        description: `Schaden (${slot.type}) per Klick auf Kästchen #${index + 1} entfernt`,
        badge: { text: '-1 Schaden', variant: 'success' },
      }
    );
    toast.success('1 Schadenspunkt entfernt.');
  };

  const handleRemoveFocusSlot = (slotType: 'consumed' | 'channeled' | 'exhausted') => {
    if (slotType === 'consumed') {
      session.logAndDispatch(
        { type: 'PLAY_SPEND_FOCUS', payload: { kind: 'consumed', amount: -1 } },
        {
          category: 'focus',
          title: 'Verzehrter Fokus regeneriert',
          description: '1 verzehrter Fokus per Klick auf Kästchen regeneriert',
          badge: { text: '-1 Verzehrt', variant: 'success' },
        }
      );
      toast.success('1 verzehrter Fokus regeneriert.');
    } else if (slotType === 'channeled') {
      session.logAndDispatch(
        { type: 'PLAY_SPEND_FOCUS', payload: { kind: 'channeled', amount: -1 } },
        {
          category: 'focus',
          title: 'Kanalisierter Fokus verringert',
          description: '1 kanalisierter Fokus per Klick auf Kästchen freigegeben',
          badge: { text: '-1 Kanalisiert', variant: 'info' },
        }
      );
      toast.success('1 kanalisierter Fokus freigegeben.');
    } else if (slotType === 'exhausted') {
      session.logAndDispatch(
        { type: 'PLAY_SPEND_FOCUS', payload: { kind: 'exhausted', amount: -1 } },
        {
          category: 'focus',
          title: 'Erschöpfter Fokus regeneriert',
          description: '1 erschöpfter Fokus per Klick auf Kästchen regeneriert',
          badge: { text: '-1 Erschöpft', variant: 'success' },
        }
      );
      toast.success('1 erschöpfter Fokus regeneriert.');
    }
  };

  // Render health slot box (sleek solid minimal tiles from screenshot)
  const renderHealthSlot = (slot: HealthSlot, index: number) => {
    let styleClass = 'bg-unverletzt-grund border border-unverletzt';
    let title = 'Frei';

    if (slot.type === 'consumed') {
      styleClass = 'bg-schaden border border-schaden';
      title = isMinimal ? 'Echter Schaden' : 'Echter Schaden (■) – Klick zum Entfernen';
    } else if (slot.type === 'exhausted') {
      styleClass = 'bg-erschoepft border border-erschoepft';
      title = isMinimal ? 'Betäubungsschaden' : 'Betäubungsschaden (✕) – Klick zum Entfernen';
    } else if (slot.type === 'channeled') {
      styleClass = 'bg-kanalisiert border border-kanalisiert';
      title = isMinimal ? 'Kanalisierter Schaden' : 'Kanalisierter Schaden (/) – Klick zum Entfernen';
    }

    if (isMinimal) {
      return (
        <div
          key={index}
          title={title}
          className={`w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-[3px] select-none ${styleClass}`}
        />
      );
    }

    const isClickable = slot.type !== 'empty';

    return (
      <Feldknopf
        key={index}
        disabled={!isClickable}
        onClick={isClickable ? () => handleRemoveSlotDamage(slot, index) : undefined}
        beschriftung={title}
        className={styleClass}
      />
    );
  };

  // Render focus slot box (sleek solid tiles from screenshot)
  const renderFocusSlot = (type: 'consumed' | 'channeled' | 'exhausted' | 'empty', index: number) => {
    let styleClass = 'bg-kanalisiert-grund border border-kanalisiert';
    let title = 'Frei';

    if (type === 'consumed') {
      styleClass = 'bg-schaden border border-schaden';
      title = isMinimal ? 'Verzehrter Fokus' : 'Verzehrter Fokus – Klick zum Regenerieren';
    } else if (type === 'channeled') {
      styleClass = 'bg-kanalisiert border border-kanalisiert';
      title = isMinimal ? 'Kanalisierter Fokus' : 'Kanalisierter Fokus – Klick zum Freigeben';
    } else if (type === 'exhausted') {
      styleClass = 'bg-erschoepft border border-erschoepft';
      title = isMinimal ? 'Erschöpfter Fokus' : 'Erschöpfter Fokus – Klick zum Regenerieren';
    }

    if (isMinimal) {
      return (
        <div
          key={index}
          title={title}
          className={`w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-[3px] select-none ${styleClass}`}
        />
      );
    }

    const isClickable = type !== 'empty';

    return (
      <Feldknopf
        key={index}
        disabled={!isClickable}
        onClick={isClickable ? () => handleRemoveFocusSlot(type) : undefined}
        beschriftung={title}
        className={styleClass}
      />
    );
  };

  // Zustände: ein gemeinsamer Bereich für die Reiter „Spielen“ und „Kampf & Magie“
  // Meisterschaften, die die Dauer aktiver Zustände halbieren (z. B. Dickschädel, GRW S. 137)
  const halbiert = dauerHalbiert(meisterschaftsIdsVon(state.masteries)).filter((h) => conditions.some((c) => c.key === h.zustand));
  const zustandsbereich = (
    <div className="pt-1.5 border-t border-rahmen space-y-1.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Wahlknopf
            gewaehlt={showMinimalConditionPicker}
            mittig
            onClick={() => setShowMinimalConditionPicker((prev) => !prev)}
            className="px-3 text-xs uppercase tracking-wider fantasy-font gap-1.5"
            title={showMinimalConditionPicker ? 'Zustandsauswahl schließen' : 'Zustand hinzufügen'}
            aria-expanded={showMinimalConditionPicker}
          >
            <span aria-hidden="true">{showMinimalConditionPicker ? '✕' : '+'}</span>
            <span>Zustände</span>
          </Wahlknopf>
        </div>
        <span className="text-[11px] text-leise font-semibold">
          {conditions.length} aktiv
        </span>
      </div>

      {halbiert.length > 0 && (
        <div className="text-[11px] text-leise" data-testid="dauer-halbiert">
          {halbiert.map((h) => `${h.quelle}: Dauer von ${h.zustand} halbiert`).join(' · ')}
        </div>
      )}

      {/* Dezente Schnellauswahl */}
      {showMinimalConditionPicker && (
        <div className="bg-erhoeht border border-rahmen rounded-knopf p-2 sm:p-2.5 space-y-2 text-xs">
          <div className="flex items-center justify-between text-[11px] text-leise">
            <span className="font-semibold text-schrift">Schnellauswahl (1 Klick):</span>
            <Knopf
              onClick={() => setShowMinimalConditionPicker(false)}
              className="text-xs"
              title="Schließen"
            >
              ✕
            </Knopf>
          </div>

          {/* Häufigste Zustände als Schnell-Chips */}
          <div className="flex flex-wrap gap-1">
            {['Liegend', 'Benommen', 'Erschöpft', 'Blutend', 'Brennend', 'Geblendet', 'Bewusstlos'].map((key) => {
              const existing = conditions.find((c) => c.key === key);
              return (
                <Wahlknopf gewaehlt={!!existing} mittig key={key} onClick={() => handleAddQuickCondition(key)} title={`${existing ? `${key} aktiv (Klick erhöht Stufe)` : `${key} hinzufügen`}\nQuelle: ${zustandQuelle(key)}`} className="rounded-full text-[11px] font-medium">
                  <span>{key}</span>
                  {existing && existing.level && (
                    <span className="text-gold tabular-nums font-bold text-[11px]">
                      {existing.level}
                    </span>
                  )}
                  <span className="text-gold text-[11px] font-bold">+</span>
                </Wahlknopf>
              );
            })}
          </div>

          {/* Auswahlliste für alle Splittermond-Zustände */}
          <div className="flex items-center gap-1.5 pt-1.5 border-t border-rahmen">
            <select
              value={selectedMinimalCondition}
              onChange={(e) => setSelectedMinimalCondition(e.target.value)}
              className="bg-erhoeht border border-rahmen rounded-knopf px-2 py-1 text-xs text-schrift font-medium focus:outline-none focus:border-gold cursor-pointer flex-1 min-w-[110px]"
            >
              {alleZustaende().map((cond: string) => (
                <option key={cond} value={cond} className="bg-erhoeht text-schrift" title={`Quelle: ${zustandQuelle(cond)}`}>
                  {cond}
                </option>
              ))}
            </select>

            {zustandHatStufe(selectedMinimalCondition) && (
              <div className="flex items-center gap-1">
                <span className="text-[11px] text-leise">Stufe:</span>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={minimalConditionLevel}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setMinimalConditionLevel(parseInt(e.target.value, 10) || 1)}
                  className="w-10 bg-erhoeht border border-rahmen rounded-knopf px-1 py-1 text-center text-xs tabular-nums font-bold text-schrift focus:outline-none focus:border-gold"
                />
              </div>
            )}

            <Knopf art="primaer"
              onClick={() => handleAddQuickCondition(selectedMinimalCondition, minimalConditionLevel)}
              className="text-xs shrink-0"
              title="Ausgewählten Zustand hinzufügen"
            >
              + Hinzufügen
            </Knopf>
          </div>
        </div>
      )}

      {/* Aktive Zustände Badges */}
      {conditions.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {conditions.map((c) => (
            <Knopf
              key={c.id}
              onClick={() => {
                session.logAndDispatch(
                  { type: 'PLAY_REMOVE_CONDITION', payload: { id: c.id } },
                  {
                    category: 'condition',
                    title: 'Zustand entfernt',
                    description: `${formatConditionLabel(c)} aufgehoben`,
                    badge: { text: `${c.key} weg`, variant: 'success' },
                  }
                );
              }}
              title={`${zustandTooltip(c)}\n\nKlick: Zustand entfernen`}
              aria-label={`${formatConditionLabel(c)} entfernen`}
              className="rounded-full! px-3! gap-1.5 text-xs font-medium hover:bg-rahmen hover:border-gold"
            >
              <span>{c.key}</span>
              {c.level && c.level > 1 && (
                <span className="text-gold tabular-nums font-bold text-[11px]">
                  {c.level}
                </span>
              )}
              {c.note && (
                <span className="text-leise text-[11px] font-normal">
                  ({c.note})
                </span>
              )}
              <span aria-hidden="true" className="text-leise text-sm leading-none">×</span>
            </Knopf>
          ))}
        </div>
      ) : (
        <div
          onClick={() => setShowMinimalConditionPicker((prev) => !prev)}
          className="text-[11px] text-leise hover:text-leise italic cursor-pointer transition-colors"
          title="Klicken, um Zustand-Schnellauswahl zu öffnen"
        >
          Keine aktiven Zustände
        </div>
      )}
      {state.playState.wundschock && (
        // Probe gegen Wundschock nach dem ersten echten Punkt auf der letzten Gesundheitsstufe (GRW S. 172–173)
        <div className="rounded-knopf border border-schaden bg-schaden-grund p-2 space-y-1 text-[11px] text-schrift" data-testid="wundschock">
          <div>Wundschock: Probe auf {state.playState.wundschock.fertigkeit} gegen {state.playState.wundschock.schwierigkeit}, misslungen bewusstlos ({sterberegeln()?.quelle}).</div>
          <div className="flex flex-wrap gap-1">
            {session && <Knopf art="sekundaer" eng onClick={() => session.openFolgeprobe(state.playState.wundschock!.fertigkeit, state.playState.wundschock!.schwierigkeit)}>Probe würfeln</Knopf>}
            <Knopf art="neutral" eng data-testid="wundschock-gelungen" onClick={() => dispatch({ type: 'PLAY_WUNDSCHOCK', payload: null })}>Gelungen</Knopf>
            <Knopf art="gefahr" eng data-testid="wundschock-misslungen" onClick={() => dispatch({ type: 'PLAY_WUNDSCHOCK', payload: { misslungen: true } })}>Misslungen: bewusstlos</Knopf>
          </div>
        </div>
      )}
      {(() => {
        // Sterbend: nach dem Intervall der Stufe geht eine volle Gesundheitsstufe verloren (GRW S. 169)
        const name = sterbendName();
        const st = name ? conditions.find((c) => c.key === name) : undefined;
        const iv = st ? sterbeIntervall(st.level ?? 1) : null;
        if (!st || !iv) return null;
        return (
          <div className="flex flex-wrap items-center gap-1.5 text-xs" data-testid="sterbend-intervall">
            <span className="text-leise">{name} {st.level ?? 1}: alle {iv.text} eine Gesundheitsstufe (GRW S. 169)</span>
            <Knopf eng art="gefahr" className="text-xs" data-testid="sterbend-intervall-knopf"
              onClick={() => session.logAndDispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', amount: maxLP, maxLP } },
                { category: 'damage', title: `${name}: Intervall verstrichen`, description: `−${maxLP} LP (eine Gesundheitsstufe, GRW S. 169)`, badge: { text: `−${maxLP} LP`, variant: 'danger' } })}>
              {iv.text} verstrichen: −1 Gesundheitsstufe
            </Knopf>
          </div>
        );
      })()}
      {(playState.vorgemerkteBoni ?? []).map((b) => (
        <div key={b.id} className="flex flex-wrap items-center gap-1.5 text-xs" data-testid="vorgemerkter-bonus">
          <span>{b.quelle}: {b.wert > 0 ? `+${b.wert}` : b.wert} auf {b.fertigkeiten.length ? b.fertigkeiten.join(', ') : 'eine passende Probe'} ({DAUER[b.dauer]}{b.bedingung ? `; ${b.bedingung}` : ''})</span>
          <Knopf eng className="text-xs" aria-label={`${b.quelle} aufheben`}
            onClick={() => {
              dispatch({ type: 'PLAY_FELDER', payload: { vorgemerkteBoni: (playState.vorgemerkteBoni ?? []).filter((x) => x.id !== b.id) } });
              // Zustand nach Ablauf (Willensanstrengung): Erschöpft I für eine Stunde
              if (b.danach) {
                dispatch({ type: 'PLAY_ADD_CONDITION', payload: { id: generateId(), key: b.danach.zustand, level: b.danach.stufe, note: `${b.quelle}${b.danach.dauer === 'stunde' ? ', eine Stunde' : ''}` } });
                toast(`${b.quelle} vorbei: ${b.danach.zustand} ${b.danach.stufe}${b.danach.dauer === 'stunde' ? ' für eine Stunde' : ''}`);
              }
            }}>{b.danach ? 'vorbei' : 'aufheben'}</Knopf>
        </div>
      ))}
      {(playState.tagesmali ?? []).map((t) => (
        <div key={t.id} className="flex flex-wrap items-center gap-1.5 text-xs" data-testid="tagesmalus">
          <span>{t.quelle}: {t.wert} auf alle Proben bis Tagesende</span>
          <Knopf eng className="text-xs" aria-label={`${t.quelle} aufheben`}
            onClick={() => dispatch({ type: 'PLAY_FELDER', payload: { tagesmali: (playState.tagesmali ?? []).filter((x) => x.id !== t.id) } })}>aufheben</Knopf>
        </div>
      ))}
      {conditions.map((c) => {
        // Blutend/Brennend: Schaden je Intervall, Brennend zusätzlich Löschen (GRW S. 168; Werte aus dem Paket)
        const v = zustandsverlauf(c.key);
        if (!v) return null;
        const stufe = c.level ?? 1;
        const id = c.key.toLowerCase();
        const schadenText = v.lpJeStufe != null ? `${v.lpJeStufe * stufe} LP` : v.schadenJeStufe ? `${stufe}×${v.schadenJeStufe}` : '';
        const intervall = () => {
          const betrag = v.lpJeStufe != null ? v.lpJeStufe * stufe
            : v.schadenJeStufe ? Array.from({ length: stufe }, () => wuerfelAusdruck(v.schadenJeStufe!)).reduce((a, b) => a + b, 0) : 0;
          if (betrag <= 0) return;
          session.logAndDispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', amount: betrag, maxLP } },
            { category: 'damage', title: `${c.key} ${stufe}: ${v.ticks} Ticks verstrichen`, description: `−${betrag} LP${v.schadenJeStufe ? ` (${schadenText})` : ''} (${v.quelle})`, badge: { text: `−${betrag} LP`, variant: 'danger' } });
        };
        const loeschen = () => {
          if (!v.loeschen) return;
          const rest = stufe - v.loeschen.stufen;
          const neu = rest > 0 ? conditions.map((x) => x.id === c.id ? { ...x, level: rest } : x) : conditions.filter((x) => x.id !== c.id);
          session.logAndDispatch({ type: 'PLAY_FELDER', payload: { conditions: neu } },
            { category: 'condition', title: `${c.key} gelöscht`, description: `${v.loeschen.ticks} Ticks: −${v.loeschen.stufen} Stufe (${v.quelle})`, badge: { text: rest > 0 ? `${c.key} ${rest}` : `${c.key} weg`, variant: 'success' } });
        };
        return (
          <div key={`verlauf-${c.id}`} className="flex flex-wrap items-center gap-1.5 text-xs" data-testid={`${id}-intervall`}>
            <span className="text-leise">{c.key} {stufe}: alle {v.ticks} Ticks {schadenText} ({v.quelle})</span>
            <Knopf eng art="gefahr" className="text-xs" data-testid={`${id}-intervall-knopf`} onClick={intervall}>{v.ticks} Ticks verstrichen</Knopf>
            {v.loeschen && <Knopf eng className="text-xs" data-testid={`${id}-loeschen-knopf`} onClick={loeschen}>Löschen ({v.loeschen.ticks} Ticks): −{v.loeschen.stufen} Stufe</Knopf>}
          </div>
        );
      })}
      {(() => {
        const u = sonderlagen().umklammerung;
        const ringend = u ? conditions.find((c) => c.key === u.zustand) : undefined;
        if (!u || !ringend) return null;
        return (
          <div className="flex flex-wrap items-center gap-1.5 text-xs" data-testid="ringend-befreien" title={`Aus Umklammerung befreien (${sonderlagen().quellen.abwehr})`}>
            <span className="text-leise">Befreien (vergleichende Probe gegen den Haltenden):</span>
            {u.fertigkeiten.map((f) => (
              <Knopf key={f} eng className="text-xs" data-testid={`befreien-${f}`} onClick={() => session.setRollConfig({
                skillName: f, baseValue: calc.getSkillTotal(f) ?? 0, probenArt: 'vergleichend',
                beiSieg: { label: `Befreit: ${u.zustand} aufheben`, aktion: () => session.logAndDispatch({ type: 'PLAY_REMOVE_CONDITION', payload: { id: ringend.id } },
                  { category: 'condition', title: 'Aus der Umklammerung befreit', description: `${u.zustand} aufgehoben (${f})`, badge: { text: `${u.zustand} weg`, variant: 'success' } }) },
              })}>{f}</Knopf>
            ))}
          </div>
        );
      })()}
      <details className="text-xs" open={!!playState.umgebung}>
        <summary className="cursor-pointer text-leise font-semibold">Umgebung: Licht, Wasser, Gelände{playState.umgebung ? ' (aktiv)' : ''}</summary>
        <div className="pt-1.5"><Umgebung /></div>
      </details>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* ── 2-Column Grid: LEBENSPUNKTE (Links) & FOKUS (Rechts) nebeneinander ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start w-full">
        {/* ── WINDOW 1: LEBENSPUNKTE ── */}
        <div className={`bg-flaeche border border-rahmen rounded-karte ${isMinimal ? 'p-4 space-y-3' : 'p-5 space-y-3.5'}`}>
          {/* Header: LEBENSPUNKTE on left, Unverletzt / Wundstufe pill on right */}
          <div className="flex justify-between items-center pb-1.5 border-b border-rahmen gap-2">
            <h3 className={`text-[17px] font-bold fantasy-font tracking-wide text-gold-hell`}>
              LEBENSPUNKTE{tier && <span className="font-text text-xs text-leise font-normal normal-case tracking-normal" data-testid="lp-tiergestalt"> in Tiergestalt ({tier.name})</span>}
            </h3>

            <div>
              {woundPenaltyDisplay !== 0 ? (
                <span
                  className="border border-schaden bg-schaden-grund text-schrift text-xs font-semibold px-2 py-0.5 rounded-knopf flex items-center gap-1.5 "
                  title={activeSpellMods.woundPenaltyReduction > 0 ? `Wundabzug durch Zauber um ${activeSpellMods.woundPenaltyReduction} reduziert (Basis: ${currentWoundPenalty})` : undefined}
                >
                  <AlertTriangle size={12} className="text-schrift shrink-0" />
                  <span>{currentHealthLevelName || 'Verletzt'}</span>
                  <span className="tabular-nums font-black">{woundPenaltyDisplay}</span>
                  {activeSpellMods.woundPenaltyReduction > 0 && (
                    <span className="text-schrift text-[11px] font-bold bg-magie-grund border border-magie rounded-knopf px-1">+{activeSpellMods.woundPenaltyReduction} </span>
                  )}
                </span>
              ) : currentWoundPenalty < 0 && activeSpellMods.woundPenaltyReduction > 0 ? (
                <span
                  className="border border-unverletzt bg-unverletzt-grund text-unverletzt text-xs font-semibold px-2 py-0.5 rounded-knopf flex items-center gap-1 "
                  title={`Wundabzug durch Zauber ignoriert (Basis: ${currentWoundPenalty})`}
                >
                  <Sparkles size={12} className="text-unverletzt shrink-0" />
                  <span>{currentHealthLevelName || 'Verletzt'}</span>
                  <span className="tabular-nums font-black">0</span>
                  <span className="text-[11px] text-unverletzt font-bold">(Schmerz ignoriert)</span>
                </span>
              ) : dyingLevel > 0 ? (
                <span className="border border-schaden bg-schaden-grund text-schaden text-xs font-semibold px-2 py-0.5 rounded-knopf flex items-center gap-1 animate-pulse">
                  <span>Sterbend {dyingLevel}</span>
                </span>
              ) : (
                <span className="border border-unverletzt bg-unverletzt-grund text-leise text-xs font-semibold px-2 py-0.5 rounded-knopf flex items-center gap-1 ">
                  <Check size={12} className="text-leise shrink-0" />
                  <span>{currentHealthLevelName || 'Unverletzt'}</span>
                </span>
              )}
            </div>
          </div>

          {isMinimal ? (
            /* ── Minimalist view: Nur Lebenspunkte, Zustände (KEINE Kästchen, KEINE redundante Wundstufe) ── */
            <div className="space-y-2">
              {/* 1. Lebenspunkte */}
              <div className="space-y-1">
                <div className="flex justify-between items-baseline">
                  <div className="flex items-baseline gap-2">
                    <span className="text-xl sm:text-2xl font-bold tabular-nums text-schrift tracking-tight">
                      {freeLP}
                    </span>
                    <span className="text-leise text-xs sm:text-sm font-medium">
                      / {totalLP} LP
                    </span>
                    {activeTempHP > 0 && (
                      <span className="text-[11px] font-semibold tabular-nums text-temporaer bg-temporaer-grund border border-temporaer px-1.5 py-0.2 rounded-knopf">
                        +{activeTempHP} Temp
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] sm:text-xs text-schrift">
                    {totalDamage > 0 ? (
                      <span>Schaden: <strong className="tabular-nums text-schaden">{totalDamage}</strong></span>
                    ) : (
                      <span className="text-unverletzt font-medium">Vollständig gesund</span>
                    )}
                  </div>
                </div>

                {/* Sleek continuous health bar (smooth meter, NO individual Kästchen) */}
                <div className="h-[18px] w-full bg-erhoeht rounded-full overflow-hidden flex border border-rahmen">
                  <div
                    style={{ width: `${(freeLP / Math.max(1, totalLP)) * 100}%` }}
                    className="bg-unverletzt h-full transition-all duration-300"
                    title={`Freie LP: ${freeLP}`}
                  />
                  {exhaustedLP > 0 && (
                    <div
                      style={{ width: `${(exhaustedLP / Math.max(1, totalLP)) * 100}%` }}
                      className="bg-erschoepft h-full transition-all duration-300"
                      title={`Betäubungsschaden: ${exhaustedLP}`}
                    />
                  )}
                  {channeledLP > 0 && (
                    <div
                      style={{ width: `${(channeledLP / Math.max(1, totalLP)) * 100}%` }}
                      className="bg-kanalisiert h-full transition-all duration-300"
                      title={`Kanalisierter Schaden: ${channeledLP}`}
                    />
                  )}
                  {consumedLP > 0 && (
                    <div
                      style={{ width: `${(consumedLP / Math.max(1, totalLP)) * 100}%` }}
                      className="bg-schaden h-full transition-all duration-300"
                      title={`Echter Schaden: ${consumedLP}`}
                    />
                  )}
                </div>

                {/* Damage breakdown text */}
                <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-leise pt-1">
                  <span className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded-[3px] bg-schaden inline-block" />
                    Echt: <strong className="tabular-nums text-schrift">{consumedLP}</strong>
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded-[3px] bg-erschoepft inline-block" />
                    Betäubung: <strong className="tabular-nums text-schrift">{exhaustedLP}</strong>
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded-[3px] bg-kanalisiert inline-block" />
                    Kanalisiert: <strong className="tabular-nums text-schrift">{channeledLP}</strong>
                  </span>
                  {activeTempHP > 0 && (
                    <span className="flex items-center gap-1">
                      <span className="w-3 h-3 rounded-[3px] bg-temporaer inline-block" />
                      Temp: <strong className="tabular-nums text-temporaer">+{activeTempHP}</strong>
                    </span>
                  )}
                </div>
              </div>

              {/* 2. Zustände */}
              {zustandsbereich}
            </div>
          ) : (
            /* ── Volle Ansicht für Tab Kampf & Magie ── */
            <>
              {/* ── Temporär row (wird nur angezeigt, wenn aktive temporäre LP vorhanden sind) ── */}
              {activeTempHP > 0 && (
                <div className="flex items-center gap-2 sm:gap-3 py-1 px-1.5 bg-erhoeht rounded-knopf border border-rahmen">
                  <div className="w-32 sm:w-36 text-xs font-semibold text-schrift flex items-center gap-1 shrink-0">
                    <span>Temporär:</span>
                    <span className="tabular-nums text-xs font-bold px-1.5 py-0.2 rounded-knopf border text-temporaer bg-temporaer-grund border-temporaer">
                      {activeTempHP}
                    </span>
                  </div>

                  <div className="flex items-center flex-wrap gap-1">
                    {Array.from({ length: activeTempHP }).map((_, i) => (
                      <Feldknopf
                        key={`temp-active-${i}`}
                        onClick={() => {
                          dispatch({ type: 'PLAY_REMOVE_TEMP_HP', payload: { amount: 1 } });
                          toast.success('1 temporären LP entfernt');
                        }}
                        beschriftung={`Temporärer LP #${i + 1} (Aktiv) – Klick zum Entfernen`}
                        className="bg-temporaer border border-temporaer"
                      />
                    ))}
                    {tempHPUsed > 0 &&
                      Array.from({ length: tempHPUsed }).map((_, i) => (
                        <div
                          key={`temp-used-${i}`}
                          title={`Temporärer LP #${i + 1} (Verbraucht)`}
                          className="w-5.5 h-5.5 sm:w-6 sm:h-6 rounded-knopf bg-temporaer-grund border border-temporaer flex items-center justify-center text-[11px] font-bold text-temporaer select-none"
                        >
                          ✕
                        </div>
                      ))}
                    <Knopf nurSymbol onClick={() => {
                        dispatch({ type: 'PLAY_ADD_TEMP_HP', payload: { amount: 1 } });
                        toast.success('+1 temporärer LP');
                      }} title="+1 temporären LP hinzufügen" aria-label="+1 temporären LP hinzufügen">
                      +
                    </Knopf>
                  </div>
                </div>
              )}

              {/* ── Health level rows (5 standard Splittermond levels) ── */}
              <div className="space-y-1.5">
                {(tier?.stufen ?? grwGesundheitsstufen().slice(0, 5)).map(({ name: label, wundabzug: penalty }, level: number) => {
                  const start = level * lpJeStufe;
                  const levelSlots = healthSlots.slice(start, start + lpJeStufe);
                  return (
                    <div key={level} className="flex items-center gap-2 sm:gap-3">
                      <div className="w-32 sm:w-36 text-xs font-semibold text-schrift shrink-0 leading-tight flex items-center justify-between">
                        <span className="whitespace-nowrap">{label}</span>
                        {penalty !== 0 ? (
                          <span className="text-schaden font-bold ml-1 tabular-nums shrink-0">({penalty})</span>
                        ) : (
                          <span className="text-leise tabular-nums text-[11px] ml-1 shrink-0">±0</span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1 sm:gap-1.5">
                        {levelSlots.map((slot, idx) => {
                          const absoluteIdx = start + idx;
                          return renderHealthSlot(slot, absoluteIdx);
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* ── Action Buttons Row: + Schaden & + Heilung (Design von "verzehrt" bzw. grün, ohne Mouse-Over-Animation) ── */}
              <div className="pt-1.5 border-t border-rahmen grid grid-cols-2 gap-1.5 sm:gap-2">
                {/* + Schaden Button (Design von "verzehrt") */}
                <Knopf art="gefahr"
                  onClick={() => setShowTakeDamageModal(true)}
                  className="min-h-11 px-4 rounded-knopf font-bold text-[13px] bg-schaden-grund hover:bg-erhoeht text-schrift border border-schaden flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  title="Schaden erleiden (Modal öffnen)"
                >
                  <Flame size={14} className="text-schaden" />
                  <span>+ Schaden</span>
                </Knopf>

                {/* + Heilung Button (In grün) */}
                <Knopf art="erholung"
                  onClick={() => setShowHealModal(true)}
                  className="min-h-11 px-4 rounded-knopf font-bold text-[13px] bg-unverletzt-grund hover:bg-erhoeht text-schrift border border-unverletzt flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  title="Heilung anwenden (Modal öffnen)"
                >
                  <Heart size={14} className="text-unverletzt" />
                  <span>+ Heilung</span>
                </Knopf>
              </div>
              <Knopf eng className="w-full text-xs" data-testid="aussen-schaden" onClick={() => setAussenOffen(true)}
                title="Feuer, Sturz, Hitze, Kälte, Ersticken, Überanstrengung, Hunger, Gift und Krankheit (GRW S. 174–178)">
                Umwelt, Gift, Krankheit
              </Knopf>

              {/* ── Action Stepper Row 2: Temp LP & LP-Modifikator ── */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <CompoundStepper
                  label={`Temp LP (${activeTempHP})`}
                  variant="teal"
                  amount={tempHPAmount}
                  onAmountChange={setTempHPAmount}
                  onPlus={() => {
                    dispatch({ type: 'PLAY_ADD_TEMP_HP', payload: { amount: tempHPAmount } });
                    toast.success(`+${tempHPAmount} temporäre LP`);
                  }}
                  onMinus={() => {
                    dispatch({ type: 'PLAY_REMOVE_TEMP_HP', payload: { amount: tempHPAmount } });
                    toast.success(`-${tempHPAmount} temporäre LP`);
                  }}
                  minusTitle="Temporäre LP verringern"
                  plusTitle="Temporäre LP hinzufügen"
                />

                <div className="flex items-center justify-between bg-erhoeht border border-rahmen rounded-knopf px-2.5 py-1 min-h-[36px]">
                  <span className="text-schrift text-xs font-semibold truncate">
                    LP-Mod:
                  </span>
                  <input
                    type="number"
                    value={lpModifier}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10) || 0;
                      dispatch({
                        type: 'PLAY_SET_LP_MODIFIER',
                        payload: {
                          modifier: val,
                          newMaxLP: Math.max(1, (derived.LP || 8) + robustBonus + val),
                        },
                      });
                    }}
                    className="w-12 bg-transparent border-0 tabular-nums font-bold text-xs text-schrift text-right focus:outline-none"
                  />
                </div>
              </div>

              {/* ── ZUSTÄNDE: derselbe Bereich wie im Reiter „Spielen“ ── */}
              <div className="mt-2">{zustandsbereich}</div>
            </>
          )}
        </div>

        {/* ── WINDOW 2: FOKUS ── */}
        <div className={`bg-flaeche border border-rahmen rounded-karte ${isMinimal ? 'p-4 space-y-3' : 'p-5 space-y-3.5'}`}>
          {/* Header: FOKUS on left, Verfügbar on right */}
          <div className="flex justify-between items-center pb-1.5 border-b border-rahmen gap-2">
            <h3 className={`text-[17px] font-bold fantasy-font tracking-wide text-gold-hell`}>
              FOKUS
            </h3>
            <span className="text-xs sm:text-sm font-bold text-schrift">
              Verfügbar:{' '}
              <span className={focusAvailable < 0 ? 'text-schaden tabular-nums font-bold' : 'text-unverletzt tabular-nums font-bold'}>
                {focusAvailable}
              </span>{' '}
              / <span className="tabular-nums">{maxFO}</span>
            </span>
          </div>

          {isMinimal ? (
            /* ── Minimalist view: Nur Fokus, Kanalisierte Zauber (KEINE Kästchen) ── */
            <div className="space-y-2">
              {/* 1. Fokus */}
              <div className="space-y-1">
                <div className="flex justify-between items-baseline">
                  <div className="flex items-baseline gap-2">
                    <span className="text-xl sm:text-2xl font-bold tabular-nums text-schrift tracking-tight">
                      {focusAvailable}
                    </span>
                    <span className="text-leise text-xs sm:text-sm font-medium">
                      / {maxFO} FO
                    </span>
                  </div>
                  <div className="text-[11px] sm:text-xs text-schrift">
                    {focusAvailable === maxFO ? (
                      <span className="text-unverletzt font-medium">Voll verfügbar</span>
                    ) : (
                      <span>Gebunden / Verbraucht: <strong className="tabular-nums text-schaden">{maxFO - focusAvailable}</strong></span>
                    )}
                  </div>
                </div>

                {/* Sleek continuous focus bar (smooth meter, NO individual Kästchen) */}
                <div className="h-[18px] w-full bg-erhoeht rounded-full overflow-hidden flex border border-rahmen">
                  <div
                    style={{ width: `${(Math.max(0, focusAvailable) / Math.max(1, maxFO)) * 100}%` }}
                    className="bg-temporaer h-full transition-all duration-300"
                    title={`Freier Fokus: ${focusAvailable}`}
                  />
                  {focus.exhausted > 0 && (
                    <div
                      style={{ width: `${(focus.exhausted / Math.max(1, maxFO)) * 100}%` }}
                      className="bg-erschoepft h-full transition-all duration-300"
                      title={`Erschöpfter Fokus: ${focus.exhausted}`}
                    />
                  )}
                  {focus.channeled + fokusGesperrt > 0 && (
                    <div
                      style={{ width: `${((focus.channeled + fokusGesperrt) / Math.max(1, maxFO)) * 100}%` }}
                      className="bg-kanalisiert h-full transition-all duration-300"
                      title={[`Kanalisierter Fokus: ${focus.channeled + fokusGesperrt}`, zustandsErklaerung('FO', zw)].filter(Boolean).join('\n')}
                    />
                  )}
                  {focus.consumed > 0 && (
                    <div
                      style={{ width: `${(focus.consumed / Math.max(1, maxFO)) * 100}%` }}
                      className="bg-schaden h-full transition-all duration-300"
                      title={`Verzehrter Fokus: ${focus.consumed}`}
                    />
                  )}
                </div>

                {/* Focus breakdown details */}
                <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-leise pt-1">
                  <span className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded-[3px] border border-kanalisiert bg-kanalisiert-grund inline-block" />
                    Frei: <strong className="tabular-nums text-unverletzt">{focusAvailable}</strong>
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded-[3px] bg-erschoepft inline-block" />
                    Erschöpft: <strong className="tabular-nums text-schrift">{focus.exhausted}</strong>
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded-[3px] bg-kanalisiert inline-block" />
                    Kanalisiert: <strong className="tabular-nums text-schrift">{focus.channeled + fokusGesperrt}</strong>
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded-[3px] bg-schaden inline-block" />
                    Verzehrt: <strong className="tabular-nums text-schrift">{focus.consumed}</strong>
                  </span>
                </div>
              </div>

              {/* 2. Kanalisierte Zauber */}
              <div className="pt-1.5 border-t border-rahmen space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase font-bold tracking-wider text-leise fantasy-font">
                    Kanalisierte Zauber
                  </span>
                  <span className="text-[11px] text-leise font-semibold">
                    {channeledSpells.length} aktiv ({totalChanneledFO} K-Fokus)
                  </span>
                </div>
                {channeledSpells.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {channeledSpells.map((s) => {
                      const buff = activeSpellMods.breakdown.find((b) => b.spellName.toLowerCase() === (s.name || '').toLowerCase());
                      return (
                        <span
                          key={s.id}
                          title={`${s.name}: Bindet ${s.channeledFocus} kanalisierten Fokus.${buff ? ` Aktiver Effekt: ${buff.description}.` : ''} Klick auf '×' hebt Zauber auf.`}
                          className="inline-flex items-center gap-1.5 bg-erhoeht hover:bg-rahmen text-schrift border border-kanalisiert hover:border-kanalisiert rounded-full px-2 py-0.5 text-xs font-medium transition-colors"
                        >
                          <span className="font-semibold text-schrift">{s.name}</span>
                          {buff && (
                            <span className="text-[11px] text-schrift font-bold bg-magie-grund px-1.5 py-0.2 rounded-knopf border border-magie">
                              {buff.description}
                            </span>
                          )}
                          <span
                            className="text-schrift tabular-nums font-bold text-[11px] bg-kanalisiert-grund px-1.5 py-0.2 rounded-knopf border border-kanalisiert"
                            title={`Bindet ${s.channeledFocus} K-Fokus`}
                          >
                            K{s.channeledFocus}
                          </span>
                          <Knopf
                            onClick={() => session.handleCancelChanneledSpell(s)}
                            className="ml-0.5 text-xs leading-none"
                            title={`'${s.name}' aufheben (${s.channeledFocus} K-Fokus wird zu erschöpftem Fokus)`}
                          >
                            ×
                          </Knopf>
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-[11px] text-leise italic">Keine kanalisierten Zauber aktiv</div>
                )}
                <KanalHinweis />
              </div>
            </div>
          ) : (
            /* ── Volle Ansicht für Tab Kampf & Magie ── */
            <>
              <KanalHinweis />
              {/* Focus slot visualization */}
              {maxFO > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1 sm:gap-1.5">
                    {Array.from({ length: maxFO }, (_, i) => {
                      let slotType: 'consumed' | 'channeled' | 'exhausted' | 'empty' = 'empty';
                      if (i < focus.consumed) slotType = 'consumed';
                      else if (i < focus.consumed + focus.channeled + fokusGesperrt) slotType = 'channeled';
                      else if (i < focus.consumed + focus.channeled + fokusGesperrt + focus.exhausted) slotType = 'exhausted';
                      return renderFocusSlot(slotType, i);
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-schrift pt-0.5">
                    <span className="flex items-center gap-1">
                      <span className="w-3 h-3 rounded-[3px] bg-schaden inline-block" />
                      Verzehrt
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-3 h-3 rounded-[3px] bg-kanalisiert inline-block" />
                      Kanalisiert
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-3 h-3 rounded-[3px] bg-erschoepft inline-block" />
                      Erschöpft
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-3 h-3 rounded-[3px] border border-kanalisiert bg-kanalisiert-grund inline-block" />
                      Frei
                    </span>
                  </div>
                </div>
              )}

              {/* ── Action Buttons Row: + Fokuskosten & Fokus regenerieren (wie + Schaden / + Heilung) ── */}
              <div className="pt-3 border-t border-rahmen grid grid-cols-2 gap-1.5 sm:gap-2">
                <Knopf
                  onClick={() => setShowFocusCostModal(true)}
                  className="min-h-11 px-4 rounded-knopf font-bold text-[13px] bg-erschoepft-grund hover:bg-erhoeht text-schrift border border-erschoepft flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  title="Fokuskosten buchen (Modal öffnen)"
                >
                  <Zap size={14} className="text-gold" />
                  <span>+ Fokuskosten</span>
                </Knopf>
                <Knopf art="erholung"
                  onClick={() => setShowFocusRegenModal(true)}
                  className="min-h-11 px-4 rounded-knopf font-bold text-[13px] bg-unverletzt-grund hover:bg-erhoeht text-schrift border border-unverletzt flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  title="Fokus regenerieren (Modal öffnen)"
                >
                  <RefreshCw size={14} className="text-unverletzt" />
                  <span>Fokus regenerieren</span>
                </Knopf>
              </div>


              {/* ── KANALISIERTE ZAUBER (Inside Focus window: displays active spells with release action) ── */}
              <div className="border border-rahmen bg-erhoeht rounded-knopf p-2.5 space-y-2 mt-2">
                <div className="flex justify-between items-center">
                  <h4 className="font-bold text-xs uppercase tracking-wider text-gold-hell fantasy-font">
                    KANALISIERTE ZAUBER
                  </h4>
                  {channeledSpells.length > 0 ? (
                    <span className="text-[11px] text-kanalisiert font-semibold">
                      {channeledSpells.length} aktiv ({totalChanneledFO} K-Fokus)
                    </span>
                  ) : (
                    <span className="text-[11px] text-leise font-medium">0 aktiv</span>
                  )}
                </div>

                {/* Active channeled spells chips if any */}
                {channeledSpells.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {channeledSpells.map((s) => {
                      const buff = activeSpellMods.breakdown.find((b) => b.spellName.toLowerCase() === (s.name || '').toLowerCase());
                      return (
                        <span
                          key={s.id}
                          title={`${s.name}: Bindet ${s.channeledFocus} kanalisierten Fokus.${buff ? ` Aktiver Effekt: ${buff.description}.` : ''} Klick auf 'Aufheben' wandelt diesen Fokus in erschöpften Fokus um.`}
                          className="inline-flex items-center gap-1.5 bg-erhoeht hover:bg-rahmen text-schrift border border-kanalisiert hover:border-kanalisiert rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors"
                        >
                          <span className="font-semibold text-schrift">{s.name}</span>
                          {buff && (
                            <span className="text-[11px] text-schrift font-bold bg-magie-grund px-1.5 py-0.2 rounded-knopf border border-magie">
                              {buff.description}
                            </span>
                          )}
                          <span
                            className="text-schrift tabular-nums font-bold text-[11px] bg-kanalisiert-grund px-1.5 py-0.2 rounded-knopf border border-kanalisiert"
                            title={`Bindet ${s.channeledFocus} kanalisierte(n) Fokuspunkt(e)`}
                          >
                            K{s.channeledFocus}
                          </span>
                          <Knopf
                            onClick={() => session.handleCancelChanneledSpell(s)}
                            className="ml-1 text-[11px] font-bold text-leise hover:text-schrift bg-flaeche hover:bg-rahmen px-1.5 py-0.5 rounded-knopf transition-all cursor-pointer flex items-center gap-0.5"
                            title={`'${s.name}' aufheben (${s.channeledFocus} K-Fokus wird zu erschöpftem Fokus)`}
                          >
                            <span>×</span>
                            <span>Aufheben</span>
                          </Knopf>
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-[11px] text-leise italic py-0.5">
                    Keine kanalisierten Zauber aktiv
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── 4. Abgeleitete Werte & Splitterpunkte Row ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        {/* Abgeleitete Werte */}
        <div className="derived-stats-card @container bg-flaeche rounded-karte border border-rahmen p-5 flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center border-b border-rahmen pb-2 mb-3 gap-2">
              <h3 className="font-bold text-[17px] fantasy-font text-gold-hell flex items-center gap-2 shrink-0">
                <Shield size={18} className="text-gold shrink-0" />
                <span>Abgeleitete Werte</span>
              </h3>
              <span className="text-xs text-leise font-medium whitespace-nowrap truncate text-right">Splittermond Kampfwirkung</span>
            </div>

            <div className="grid grid-cols-3 @[480px]:grid-cols-6 gap-2 text-center derived-stats-grid">
              <div
                className="bg-erhoeht rounded-knopf px-2 py-3 border border-rahmen"
                title={[
                  'Geschwindigkeit (GSW)',
                  totalHandicap > 0 ? `reduziert um ${Math.trunc(totalHandicap / 2 + 0.5)} durch halbe Behinderung von ${totalHandicap}` : '',
                  effectiveWoundPenalty < 0 ? `Wundabzug ${effectiveWoundPenalty}` : '',
                  zustandsErklaerung('GSW', zw),
                ].filter(Boolean).join('\n')}
              >
                <span className="text-[11px] uppercase tracking-widest text-leise block mb-1">GSW</span>
                <span className="font-titel text-2xl font-bold text-schrift tabular-nums">
                  {effectiveGSW}
                  {zw.erklaerung.GSW ? (
                    <span className="text-[11px] text-schaden font-bold ml-1 tabular-nums">(Zustand)</span>
                  ) : totalHandicap > 0 && Math.trunc(totalHandicap / 2 + 0.5) > 0 ? (
                    <span className="text-[11px] text-schaden font-bold ml-1 tabular-nums">
                      (-{Math.trunc(totalHandicap / 2 + 0.5)})
                    </span>
                  ) : null}
                </span>
              </div>
              <div className="bg-erhoeht rounded-knopf px-2 py-3 border border-rahmen" title={['Initiative (INI)',
                activeSpellMods.iniBonus !== 0 ? `Zauber ${activeSpellMods.iniBonus} (${activeSpellMods.breakdown.filter((b) => b.ini).map((b) => b.spellName).join(', ')})` : '',
                effectiveWoundPenalty < 0 ? `Wundabzug +${-effectiveWoundPenalty}` : '',
                zustandsErklaerung('INI', zw)].filter(Boolean).join('\n')}>
                <span className="text-[11px] uppercase tracking-widest text-leise block mb-1">INI</span>
                <span className="font-titel text-2xl font-bold text-schrift tabular-nums">
                  {effectiveINI}
                  {zw.plus.INI !== 0 && <span className="text-[11px] text-schaden font-bold ml-1 tabular-nums">({zw.plus.INI > 0 ? '+' : ''}{zw.plus.INI})</span>}
                </span>
              </div>
              <div
                className="bg-erhoeht rounded-knopf px-2 py-3 border border-rahmen"
                title={[
                  gearVtdBonus > 0 || activeSpellMods.vtdBonus > 0
                          ? `VTD: Basis ${derived.VTD - gearVtdBonus} + Ausrüstung +${gearVtdBonus}${activeSpellMods.vtdBonus > 0 ? ` + Zauber +${activeSpellMods.vtdBonus} (${activeSpellMods.breakdown.filter((b) => b.vtd).map((b) => b.spellName).join(', ')})` : ''}`
                          : 'Verteidigung',
                  calc.waffenVtd?.wert ? `Waffe: ${calc.waffenVtd.wert} durch ${calc.waffenVtd.quelle}` : '',
                  zustandsErklaerung('VTD', zw),
                  ...zw.hinweise,
                ].filter(Boolean).join('\n')}
              >
                <span className="text-[11px] uppercase tracking-widest text-leise block mb-1">VTD</span>
                <span className="font-titel text-2xl font-bold text-schrift tabular-nums">
                  {effectiveVTD}
                  {spMarke('VTD')}
                  {zw.plus.VTD !== 0 && <span className="text-[11px] text-schaden font-bold ml-1">({zw.plus.VTD > 0 ? '+' : ''}{zw.plus.VTD})</span>}
                  {zw.hinweise.length > 0 && <span className="text-[11px] text-erschoepft font-bold ml-1">(liegend)</span>}
                  {zw.plus.VTD === 0 && zw.hinweise.length === 0 && (
                    <>
                      {gearVtdBonus > 0 && <span className="text-[11px] text-leise font-bold ml-0.5" title={`+${gearVtdBonus} VTD durch Ausrüstung`}>+{gearVtdBonus}</span>}
                      {activeSpellMods.vtdBonus > 0 && (
                        <span
                          className="text-[11px] text-schrift font-bold ml-0.5 bg-magie-grund px-1 py-0.2 rounded-knopf border border-magie"
                          title={`+${activeSpellMods.vtdBonus} VTD durch aktive Zauber (${activeSpellMods.breakdown.filter((b) => b.vtd).map((b) => b.spellName).join(', ')})`}
                        >
                          +{activeSpellMods.vtdBonus}
                        </span>
                      )}
                    </>
                  )}
                </span>
              </div>
              <div
                className="bg-erhoeht rounded-knopf px-2 py-3 border border-rahmen"
                title={`Schadensreduktion: ${armorSR} Rüstung + ${derived.SR - armorSR} natürlich${activeSpellMods.srBonus > 0 ? ` + ${activeSpellMods.srBonus} Zauber (${activeSpellMods.breakdown.filter((b) => b.sr).map((b) => b.spellName).join(', ')})` : ''}`}
              >
                <span className="text-[11px] uppercase tracking-widest text-leise block mb-1">SR</span>
                <span className="font-titel text-2xl font-bold text-schrift tabular-nums">
                  {effectiveSR}
                  {armorSR > 0 && <span className="text-[11px] text-gold font-bold ml-0.5">({armorSR})</span>}
                  {activeSpellMods.srBonus > 0 && (
                    <span
                      className="text-[11px] text-schrift font-bold ml-0.5 bg-magie-grund px-1 py-0.2 rounded-knopf border border-magie"
                      title={`+${activeSpellMods.srBonus} SR durch aktive Zauber (${activeSpellMods.breakdown.filter((b) => b.sr).map((b) => b.spellName).join(', ')})`}
                    >
                      +{activeSpellMods.srBonus}
                    </span>
                  )}
                </span>
              </div>
              <div className="bg-erhoeht rounded-knopf px-2 py-3 border border-rahmen" title={[activeSpellMods.gwBonus > 0 ? `Geistiger Widerstand (+${activeSpellMods.gwBonus} Zauber)` : 'Geistiger Widerstand', zustandsErklaerung('GW', zw)].filter(Boolean).join('\n')}>
                <span className="text-[11px] uppercase tracking-widest text-leise block mb-1">GW</span>
                <span className="font-titel text-2xl font-bold text-schrift tabular-nums">
                  {effectiveGW}{spMarke('GW')}
                  {zw.plus.GW !== 0 && <span className="text-[11px] text-schaden font-bold ml-1">({zw.plus.GW})</span>}
                  {activeSpellMods.gwBonus > 0 && (
                    <span className="text-[11px] text-schrift font-bold ml-0.5 bg-magie-grund px-1 py-0.2 rounded-knopf border border-magie">
                      +{activeSpellMods.gwBonus}
                    </span>
                  )}
                </span>
              </div>
              <div className="bg-erhoeht rounded-knopf px-2 py-3 border border-rahmen" title={[activeSpellMods.kwBonus > 0 ? `Körperlicher Widerstand (+${activeSpellMods.kwBonus} Zauber)` : 'Körperlicher Widerstand', zustandsErklaerung('KW', zw)].filter(Boolean).join('\n')}>
                <span className="text-[11px] uppercase tracking-widest text-leise block mb-1">KW</span>
                <span className="font-titel text-2xl font-bold text-schrift tabular-nums">
                  {effectiveKW}{spMarke('KW')}
                  {zw.plus.KW !== 0 && <span className="text-[11px] text-schaden font-bold ml-1">({zw.plus.KW})</span>}
                  {activeSpellMods.kwBonus > 0 && (
                    <span className="text-[11px] text-schrift font-bold ml-0.5 bg-magie-grund px-1 py-0.2 rounded-knopf border border-magie">
                      +{activeSpellMods.kwBonus}
                    </span>
                  )}
                </span>
              </div>
            </div>
            {/* Aktive Abwehr und Ausweichsprung (GRW S. 163–164) */}
            {initiativRegel() && (
              <Knopf data-testid="initiative-oeffnen" className="w-full mt-3 text-xs" onClick={() => setInitiativeOffen(true)}>
                <Timer size={14} /> Initiative würfeln …{playState.ueberrascht ? ' (überrascht)' : ''}
              </Knopf>
            )}
            {session.abwehrOptionen().length > 0 && (
              <Knopf data-testid="aktive-abwehr" className="w-full mt-3 text-xs" onClick={() => setAbwehrOffen(true)}>
                <Shield size={14} /> Aktive Abwehr …
              </Knopf>
            )}
          </div>
        </div>

        {/* Splitterpunkte */}
        <div className="bg-flaeche rounded-karte border border-rahmen p-5 flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center border-b border-rahmen pb-2 mb-3 gap-2">
              <h3 className="font-bold text-[17px] fantasy-font text-gold-hell flex items-center gap-1.5 shrink-0">
                <Sparkles size={18} className="text-gold shrink-0" />
                <span>Splitterpunkte</span>
              </h3>
              <span className="text-sm font-bold text-gold tabular-nums whitespace-nowrap shrink-0">
                {splitterPoints} / {maxSplitter} SP
              </span>
            </div>

            {/* Visual tokens */}
            <Rauten wert={splitterPoints} von={maxSplitter} beschriftung={`${splitterPoints} von ${maxSplitter} Splitterpunkten`} className="my-3" />
          </div>

          {/* „Nur gewöhnliche Sterbliche“ (GRW S. 262): keine Splitterpunkte einsetzen oder erlangen */}
          {ohneSplitter ? (
            <p className="text-xs text-leise pt-2 border-t border-rahmen mt-3" data-testid="sp-entfaellt">
              Entfällt: {anpassungsWirkungen(aktiverKatalog()).quellen.splitterpunkte} – Splitterpunkte werden weder eingesetzt noch erlangt (GRW S. 262).
            </p>
          ) : (<>
          {/* Splittergabe Widerstand und neue Spielsitzung (GRW S. 81) */}
          <div className="flex flex-col gap-2 pt-2 border-t border-rahmen mt-3">
            <Splittergaben />
            <Knopf data-testid="sp-neue-sitzung" disabled={splitterPoints === maxSplitter} className="text-xs"
              title="Zu Beginn jeder Spielsitzung wird der Stand der Splitterpunkte auf den Normalwert gesetzt; überzählige Punkte verfallen (GRW S. 81)"
              onClick={() => {
                session.logAndDispatch(
                  { type: 'PLAY_SET_SPLITTER', payload: maxSplitter },
                  {
                    category: 'splitter',
                    title: 'Neue Spielsitzung',
                    description: `Splitterpunkte von ${splitterPoints} auf den Normalwert ${maxSplitter} gesetzt (GRW S. 81)`,
                    badge: { text: `${maxSplitter} SP`, variant: 'gold' },
                  }
                );
                toast.success(`Neue Spielsitzung: ${maxSplitter} Splitterpunkte`);
              }}>
              <RefreshCw size={14} /> Neue Spielsitzung: auf {maxSplitter} SP setzen
            </Knopf>
          </div>

          {/* Einsätze von Meisterschaften mit Splitterpunkt (Willensanstrengung, GRW S. 115) */}
          {einsaetzeImSpiel(meisterschaftsIdsVon(state.masteries)).map((x) => (
            <Knopf key={x.quelle} art="sekundaer" eng className="w-full mt-2 text-xs" data-testid="sp-einsatz" disabled={splitterPoints < x.splitterpunkte}
              onClick={() => {
                const attr = grwFertigkeitsattribute();
                const fert = Object.entries(attr).filter(([, a]) => a?.includes(x.attribut)).map(([n]) => n);
                session.logAndDispatch({ type: 'PLAY_SET_SPLITTER', payload: splitterPoints - x.splitterpunkte },
                  { category: 'splitter', title: `${x.quelle}: Splitterpunkt eingesetzt`, description: `+${x.bonus} auf Fertigkeiten mit ${x.attribut} für ${x.dauerTicks} Ticks`, badge: { text: `-${x.splitterpunkte} SP`, variant: 'gold' } });
                dispatch({ type: 'PLAY_FELDER', payload: { vorgemerkteBoni: [...(playState.vorgemerkteBoni ?? []),
                  { id: `einsatz-${generateId()}`, quelle: x.quelle, wert: x.bonus, dauer: 'szene', fertigkeiten: fert, bedingung: `${x.dauerTicks} Ticks`, ...(x.danach ? { danach: x.danach } : {}) }] } });
              }}>
              {x.quelle}: +{x.bonus} auf Fertigkeiten mit {x.attribut} für {x.dauerTicks} Ticks ({x.splitterpunkte} SP)
            </Knopf>
          ))}

          {/* SP controls */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-rahmen mt-3">
            <Knopf art="primaer"
              disabled={splitterPoints <= 0}
              onClick={() => {
                const newSP = Math.max(0, splitterPoints - 1);
                session.logAndDispatch(
                  { type: 'PLAY_SET_SPLITTER', payload: newSP },
                  {
                    category: 'splitter',
                    title: '1 Splitterpunkt ausgegeben',
                    description: `Splitterpunkte auf ${newSP} SP gesetzt`,
                    badge: { text: '-1 SP', variant: 'gold' },
                  }
                );
                toast.success('1 Splitterpunkt eingesetzt');
              }}
              className="flex-1 text-xs whitespace-nowrap text-center"
            >
              1 SP einsetzen
            </Knopf>
            <div className="flex items-center gap-1 shrink-0">
              <Knopf nurSymbol
                disabled={splitterPoints <= 0}
                onClick={() => {
                  const newSP = Math.max(0, splitterPoints - 1);
                  session.logAndDispatch(
                    { type: 'PLAY_SET_SPLITTER', payload: newSP },
                    {
                      category: 'splitter',
                      title: 'Splitterpunkt -1',
                      badge: { text: '-1 SP', variant: 'gold' },
                    }
                  );
                }}
                className="w-11 h-11 bg-erhoeht hover:bg-rahmen border border-rahmen rounded-knopf flex items-center justify-center font-bold text-schrift disabled:opacity-40 text-xs cursor-pointer"
              >
                -
              </Knopf>
              <Knopf nurSymbol
                onClick={() => {
                  const newSP = splitterPoints + 1;
                  session.logAndDispatch(
                    { type: 'PLAY_SET_SPLITTER', payload: newSP },
                    {
                      category: 'splitter',
                      title: 'Splitterpunkt +1',
                      badge: { text: '+1 SP', variant: 'gold' },
                    }
                  );
                }}
                className="w-11 h-11 bg-erhoeht hover:bg-rahmen border border-rahmen rounded-knopf flex items-center justify-center font-bold text-schrift text-xs cursor-pointer"
              >
                +
              </Knopf>
            </div>
            {(state.weaknessesList ?? []).length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 mt-2 text-xs basis-full min-w-0" data-testid="schwaeche-sp" title="GRW S. 81, 83: Splitterpunkt, wenn eine Schwäche einen tatsächlichen Spielnachteil bringt; auch über den Startwert hinaus">
                <span className="text-leise">Schwäche mit Spielnachteil ausgespielt:</span>
                {(state.weaknessesList ?? []).map((w, i) => (
                  <Knopf key={`${w.name}-${i}`} eng className="text-xs max-w-full whitespace-normal text-left" data-testid="schwaeche-ausgespielt"
                    onClick={() => session.logAndDispatch({ type: 'PLAY_SET_SPLITTER', payload: splitterPoints + 1 },
                      { category: 'splitter', title: `Schwäche ausgespielt: ${w.name}`, description: 'Splitterpunkt für einen tatsächlichen Spielnachteil (GRW S. 83)', badge: { text: '+1 SP', variant: 'gold' } })}>
                    {w.name} +1 SP
                  </Knopf>
                ))}
              </div>
            )}
          </div>
          </>)}
        </div>
      </div>

      {abwehrOffen && (
        <AktiveAbwehr optionen={session.abwehrOptionen()} widerstand={{ VTD: effectiveVTD, KW: effectiveKW, GW: effectiveGW }}
          onWahl={session.openAktiveAbwehr} onClose={() => setAbwehrOffen(false)} />
      )}

      {initiativeOffen && <InitiativWurf initiative={effectiveINI} onClose={() => setInitiativeOffen(false)} />}

      {aussenOffen && <AussenSchaden kw={effectiveKW} onClose={() => setAussenOffen(false)} />}

      {/* ── Take Damage Modal ── */}
      {showTakeDamageModal && (
        <TakeDamageModal
          onClose={() => setShowTakeDamageModal(false)}
          maxLP={lpJeStufe}
          stufen={tier?.stufen}
          derivedSR={effectiveSR}
          armorSR={armorSR || 0}
          currentSplitterPoints={splitterPoints}
          activeTempHP={activeTempHP}
          currentHealthSlots={healthSlots}
          aktiveZustaende={conditions}
          fokusFrei={focusAvailable}
          resistenzen={schadensResistenzen(calc.wirkungen?.liste)}
          ruestungsMerkmale={(state.inventory ?? []).filter((i) => i.equipped && i.type === 'armor').map((i) => i.attributes ?? '')}
          onApplyDamage={({ kind, amount: gesamt, spendSplitter, resonanz: mitResonanz, aufFokus = 0, zuBetaeubung = 0, mondKosten = 0, mondText, selectedConditions, note, unterbrechung }) => {
            const sp = (spendSplitter ? 1 : 0) + mondKosten;
            if (sp > 0 && splitterPoints >= sp) {
              const newSP = splitterPoints - sp;
              const teile = [spendSplitter ? `Schadensminderung${mitResonanz ? ' mit Resonanz' : ''}` : '', mondKosten ? mondText : ''].filter(Boolean).join(', ');
              session.logAndDispatch(
                { type: 'PLAY_SET_SPLITTER', payload: newSP },
                {
                  category: 'splitter',
                  title: `${sp} Splitterpunkt${sp > 1 ? 'e' : ''} eingesetzt (${teile})`,
                  description: `Splitterpunkte auf ${newSP} SP gesetzt (GRW S. 81–83)`,
                  badge: { text: `-${sp} SP`, variant: 'warning' },
                }
              );
            }
            // Geist der Gedanken: Teil des Schadens auf den Fokus (gleiche Art), verstärkt echter Schaden zu Betäubung
            if (aufFokus > 0) {
              session.logAndDispatch(
                { type: 'PLAY_SPEND_FOCUS', payload: { kind, amount: aufFokus } },
                { category: 'focus', title: `${aufFokus} Schaden auf den Fokus umgeleitet`, description: `${mondText} (GRW S. 83)`, badge: { text: `-${aufFokus} FO`, variant: 'warning' } }
              );
            }
            if (zuBetaeubung > 0) {
              session.logAndDispatch(
                { type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'exhausted', amount: zuBetaeubung, maxLP } },
                { category: 'damage', title: `${zuBetaeubung} Betäubungsschaden statt echtem Schaden`, description: `${mondText} (GRW S. 83)`, badge: { text: `-${zuBetaeubung} LP`, variant: 'warning' } }
              );
            }
            const amount = Math.max(0, gesamt - aufFokus - zuBetaeubung);

            if (amount > 0) {
              const kindLabel =
                kind === 'consumed'
                  ? 'echter Schaden'
                  : kind === 'exhausted'
                  ? 'Betäubungsschaden'
                  : 'kanalisierter Schaden';

              session.logAndDispatch(
                { type: 'PLAY_TAKE_DAMAGE', payload: { kind, amount, maxLP } },
                {
                  category: 'damage',
                  title: `${amount} ${kindLabel}`,
                  description: note ? `${amount} ${kindLabel} erlitten (${note})` : `${amount} ${kindLabel} erlitten`,
                  badge: { text: `-${amount} LP`, variant: kind === 'consumed' ? 'danger' : 'warning' },
                }
              );
              toast.success(`${amount} ${kindLabel} erlitten`);
            } else {
              toast.success('Kein Schaden erlitten (vollständig abgewehrt)');
            }

            if (selectedConditions && selectedConditions.length > 0) {
              selectedConditions.forEach((c) => {
                const newCondition: StatusCondition = {
                  id: generateId(),
                  key: c.key,
                  level: c.level,
                };
                session.logAndDispatch(
                  { type: 'PLAY_ADD_CONDITION', payload: newCondition },
                  {
                    category: 'condition',
                    title: `Zustand erhalten: ${c.key}${c.level ? ` ${c.level}` : ''}`,
                    description: `${c.key} hinzugefügt`,
                    badge: { text: `${c.key}${c.level ? ` ${c.level}` : ''}`, variant: 'warning' },
                  }
                );
              });
              toast.success(`${selectedConditions.length} Zustand/Zustände hinzugefügt`);
            }
            // Unterbrechen (GRW S. 167, 198): Entschlossenheit gegen 10 + erlittene Schadenspunkte
            const ub = unterbrechung ? unterbrechenSchwierigkeit(amount) : null;
            if (ub && amount > 0) {
              session.setRollConfig({ skillName: ub.fertigkeit, baseValue: calc.getSkillTotal(ub.fertigkeit) ?? 0, initialSchwierigkeit: ub.schwierigkeit,
                probeOutcomeLabels: { success: 'Die Aktion geht weiter.', failure: 'Die Aktion ist unterbrochen: weiter als Abwartender.' } });
            }
          }}
        />
      )}

      {/* ── Fokuskosten (GRW S. 194–196, 198) ── */}
      {showFocusCostModal && (
        <FocusCostModal
          onClose={() => setShowFocusCostModal(false)}
          maxFO={maxFO}
          focusAvailable={focusAvailable}
          focus={focus}
          onApplyCost={({ exhausted, channeled, consumed, channeledName, title, description }) => {
            const channeledSpell: ChanneledSpell | undefined = channeledName && channeled > 0
              ? { id: generateId(), name: channeledName, channeledFocus: channeled }
              : undefined;
            const summe = Math.max(0, exhausted) + channeled + consumed;
            session.logAndDispatch(
              { type: 'PLAY_CAST_SPELL', payload: { exhaustedFocus: exhausted, channeledFocus: channeled, consumedFocus: consumed, channeledSpell } },
              {
                category: 'focus',
                title,
                description,
                badge: { text: `-${summe} FO`, variant: consumed > 0 ? 'danger' : 'warning' },
              }
            );
            toast.success(title);
          }}
        />
      )}

      {/* ── Fokus regenerieren (GRW S. 174, 196) ── */}
      {showFocusRegenModal && (
        <FocusRegenModal
          onClose={() => setShowFocusRegenModal(false)}
          maxFO={maxFO}
          focusAvailable={focusAvailable}
          focus={focus}
          channeledSpells={channeledSpells ?? []}
          wil={calc.currentAttributes?.WIL ?? 1}
          strengthsList={state.strengthsList}
          masteries={state.masteries}
          onApplyRegen={({ spellsToEnd, exhaustedRegenerated, consumedRegenerated, methode, note }) => {
            spellsToEnd.forEach((s) => session.handleCancelChanneledSpell(s));
            if (exhaustedRegenerated > 0) {
              dispatch({ type: 'PLAY_SPEND_FOCUS', payload: { kind: 'exhausted', amount: -exhaustedRegenerated } });
            }
            if (consumedRegenerated > 0) {
              dispatch({ type: 'PLAY_SPEND_FOCUS', payload: { kind: 'consumed', amount: -consumedRegenerated } });
            }
            const summe = exhaustedRegenerated + consumedRegenerated;
            if (summe > 0) {
              const details = [
                exhaustedRegenerated > 0 ? `${exhaustedRegenerated} erschöpft` : '',
                consumedRegenerated > 0 ? `${consumedRegenerated} verzehrt` : '',
              ].filter(Boolean).join(', ');
              session.logAndDispatch(
                { type: 'PLAY_SPEND_FOCUS', payload: { kind: 'exhausted', amount: 0 } },
                {
                  category: 'focus',
                  title: `+${summe} Fokus regeneriert`,
                  description: `${methode}: ${details}${note ? ` (${note})` : ''}`,
                  badge: { text: `+${summe} FO`, variant: 'success' },
                }
              );
              toast.success(`+${summe} Fokus regeneriert`);
            }
          }}
        />
      )}

      {/* ── Heal Modal (GRW S. 119–120, 173–174) ── */}
      {showHealModal && (
        <HealModal
          onClose={() => setShowHealModal(false)}
          maxLP={lpJeStufe}
          stufen={tier?.stufen}
          currentHealthSlots={healthSlots}
          activeConditions={conditions}
          heilkunde={{
            verbraucht: { schaden: playState.heilkunde?.schaden, zustaende: playState.heilkunde?.zustaende },
            meisterschaften: (() => { const k = aktiverKatalog(); return k ? Object.values(regelIdsErmitteln(k, state).meisterschaften) : []; })(),
            mitUrsache: Object.fromEntries([...(playState.vergiftungen ?? []).flatMap((v) => v.anteile.map((a) => [a.id, v.name])),
              ...(playState.krankheiten ?? []).flatMap((x) => x.anteile.map((a) => [a.id, x.name]))]),
            onAnwenden: (a: HeilkundeAnwendung) => heilkundeAnwenden(a),
          }}
          alchemika={(() => { const g = alchemikaGrenze(calc.currentAttributes?.KON ?? 0); return g ? { genutzt: playState.alchemikaSeitRuhe ?? 0, grenze: g.grenze, quelle: g.quelle } : undefined; })()}
          eigeneTraenke={gepaeckTraenke.eigeneTraenke}
          vorrat={gepaeckTraenke.vorrat}
          onApplyHeal={({ consumedHealed, exhaustedHealed, channeledHealed, kanalisiertFreigegeben = 0, conditionsToRemove, note, healMethod, trankId }) => {
            const totalHealed = consumedHealed + exhaustedHealed + channeledHealed;
            // benutzter Heiltrank: einen aus dem Gepäck abziehen, zählt zur Grenze hilfreicher Alchemika
            if (gepaeckTraenke.benutze(trankId)) dispatch({ type: 'PLAY_FELDER', payload: { alchemikaSeitRuhe: (playState.alchemikaSeitRuhe ?? 0) + 1 } });
            if (kanalisiertFreigegeben > 0) {
              session.logAndDispatch(
                { type: 'PLAY_KANALISIERT_FREIGEBEN', payload: { amount: kanalisiertFreigegeben } },
                {
                  category: 'heal',
                  title: 'Kanalisierter Schaden freigegeben',
                  description: `${kanalisiertFreigegeben} kanalisierte Punkte werden zu Betäubungsschaden (Zustand aufgehoben, GRW S. 173)`,
                  badge: { text: `${kanalisiertFreigegeben} → Betäubung`, variant: 'info' },
                }
              );
            }

            if (consumedHealed > 0) {
              dispatch({
                type: 'PLAY_UNDO_DAMAGE',
                payload: { kind: 'consumed', amount: consumedHealed, maxLP },
              });
            }
            if (exhaustedHealed > 0) {
              dispatch({
                type: 'PLAY_UNDO_DAMAGE',
                payload: { kind: 'exhausted', amount: exhaustedHealed, maxLP },
              });
            }
            if (channeledHealed > 0) {
              dispatch({
                type: 'PLAY_UNDO_DAMAGE',
                payload: { kind: 'channeled', amount: channeledHealed, maxLP },
              });
            }

            if (conditionsToRemove && conditionsToRemove.length > 0) {
              conditionsToRemove.forEach((cId) => {
                const cond = conditions.find((c) => c.id === cId);
                session.logAndDispatch(
                  { type: 'PLAY_REMOVE_CONDITION', payload: { id: cId } },
                  {
                    category: 'condition',
                    title: 'Zustand beendet durch Heilung',
                    description: cond ? `${cond.key} aufgehoben` : 'Zustand aufgehoben',
                    badge: { text: cond ? `${cond.key} weg` : 'Zustand weg', variant: 'success' },
                  }
                );
              });
            }

            if (totalHealed > 0 || (conditionsToRemove && conditionsToRemove.length > 0)) {
              const details: string[] = [];
              if (consumedHealed > 0) details.push(`${consumedHealed} echter Schaden`);
              if (exhaustedHealed > 0) details.push(`${exhaustedHealed} Betäubung`);
              if (channeledHealed > 0) details.push(`${channeledHealed} kanalisiert`);
              if (conditionsToRemove && conditionsToRemove.length > 0) {
                details.push(`${conditionsToRemove.length} Zustand/Zustände beendet`);
              }

              session.logAndDispatch(
                { type: 'PLAY_UNDO_DAMAGE', payload: { kind: 'consumed', amount: 0, maxLP } },
                {
                  category: 'heal',
                  title: totalHealed > 0 ? `+${totalHealed} LP geheilt` : 'Zustände geheilt',
                  description: `${healMethod ?? 'Geheilt'}: ${details.join(', ')}${note ? ` (${note})` : ''}`,
                  badge: { text: totalHealed > 0 ? `+${totalHealed} LP` : 'Geheilt', variant: 'success' },
                }
              );
              toast.success(totalHealed > 0 ? `+${totalHealed} LP geheilt` : 'Zustand beendet');
            }
          }}
        />
      )}
    </div>
  );
};
