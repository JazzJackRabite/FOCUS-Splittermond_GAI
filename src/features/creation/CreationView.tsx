import { attributKuerzel } from '../../utils/worte';
import { erschaffungAbschliessen } from './abschluss';
import { Knopf, Wahlknopf } from '../../fundament';
import { regelverstoss, useHausregeln } from '../../fundament/hausregeln';
import React, { useState, useCallback } from 'react';
import { toast } from 'react-hot-toast';
import { ChevronsDownUp } from 'lucide-react';
import { getStrengthDescription, matchSchool, getResolvedStrengths, getResolvedResources, getResolvedWeaknesses } from '../../utils/gameResourceManager';
import { getSkillXpCost, getAttrXpCost } from '../../utils/costCalculations';
import { useCharacter } from '../../context/CharacterContext';
import { useAttributeHandlers } from '../../hooks/useAttributeHandlers';
import { useItemHandlers } from '../../hooks/useItemHandlers';
import { useMasteryHandlers } from '../../hooks/useMasteryHandlers';
import { useSpellHandlers } from '../../hooks/useSpellHandlers';
import { StatusWidget } from '../../components/character/StatusWidget';
import { AttributeRow } from '../../components/attributes/AttributeRow';
import { SkillRow } from '../../components/skills/SkillRow';
import { calculateItemCost } from '../../utils/costCalculations';
import { ItemList } from '../../components/items/ItemList';
import { PointDisplay } from '../../components/ui/PointDisplay';
import { StatDisplay } from '../../components/ui/StatDisplay';
import { SourceBadge } from '../../components/ui/SourceBadge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { AddItemModal } from '../../components/modals/AddItemModal';
import { SpellModal } from '../../components/modals/SpellModal';
import { MasteryModal } from '../../components/modals/MasteryModal';
import { XpAddModal } from '../../components/modals/XpAddModal';
import { AdvancementLog } from '../../components/advancement/AdvancementLog';
import { ErschaffungRegelwerk } from '../../components/creation/ErschaffungRegelwerk';
import type { ConfirmDialogState } from '../../hooks/useModals';
import type { RaceData } from '../../types';
import { anpassungsWirkungen } from '../../regelwerk/systemanpassungen';
import { MeisterschaftsWahl } from '../../components/skills/MeisterschaftsWahl';
import { aktiverKatalog } from '../../regelwerk/bruecke';
import { gratisStaerkeDerKultur, grwAttribute, grwFertigkeitsKategorien, grwFertigkeitsattribute, grwHeimatregionen, grwMondzeichen, grwRassen, grwSprachen, grwStaerken } from '../../regelwerk/grwListen';

// ---------------------------------------------------------------------------

function buildRacialStrengths(newRace: string) {
  const raceEntry = grwRassen()[newRace as keyof ReturnType<typeof grwRassen>] as RaceData | undefined;
  const racialStrengthNames = raceEntry?.strengths ?? [];
  return racialStrengthNames.map((rName) => {
    const data = grwStaerken().find((sd) => sd.name === rName);
    return {
      name: rName,
      level: 1,
      isFree: true,
      isRacial: true,
      source: 'creation',
      desc: getStrengthDescription(rName, data ? data.desc : 'Rassenbonus'),
      pointCost: 0,
      sourceRef: 'GRW',
      page: data ? data.page : undefined,
    };
  });
}

// ---------------------------------------------------------------------------

export function CreationView() {
  const { state, dispatch, calc } = useCharacter();

  const {
    mode, name, race, moonSign, homeRegion,
    attrBase, raceBonusAttrs, attrIncrements,
    skillsBase, skillsXp, masteries, strengthsList, resourcesList,
    weaknessesList, languagesList, spellsList,
  } = state;

  const {
    getAttrValue, currentAttributes, xpAvailable, xpSpent, heldengrad,
    derived, robustBonus, maxLP, creationUsage,
    getFreeSlotsForSkill, getUsedFreeTiers,
    detailedFreeSpellSlots, totalFreeSpellSlots,
    totalFreeSlotsAvailable,
    groupedMasteries, groupedSpells, getSkillValue, getSkillTotal,
  } = calc;

  // ---- local modal state ----
  const [showStrengthModal, setShowStrengthModal] = useState(false);
  const [showResourceModal, setShowResourceModal] = useState(false);
  const [showWeaknessModal, setShowWeaknessModal] = useState(false);
  const [showLanguageModal, setShowLanguageModal] = useState(false);
  const [showSpellModal, setShowSpellModal] = useState(false);
  const [masteryModalOpen, setMasteryModalOpen] = useState(false);
  const [showXpModal, setShowXpModal] = useState(false);
  const [activeSkillForMastery, setActiveSkillForMastery] = useState<{ name: string; val: number } | null>(null);
  const [activeSkillForSpell, setActiveSkillForSpell] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  // ---- skill/filter state ----
  const [expandedSkills, setExpandedSkills] = useState<Record<string, boolean>>({});
  const [skillFilter, setSkillFilter] = useState<string | null>(null);

  // ---- handlers ----
  const { modAttrBase, modAttrXP, toggleRaceBonus } = useAttributeHandlers({
    state: { attrBase, attrIncrements, raceBonusAttrs, mode, race },
    calc: { creationUsage, heldengrad, xpAvailable },
    dispatch,
  });

  const hausregeln = useHausregeln();

  const modSkill = useCallback((key: string, delta: number) => {
    if (mode === 'creation') {
      const newVal = (skillsBase[key] ?? 0) + delta;
      if (newVal < 0) return;
      if (newVal > creationUsage.skillMax && regelverstoss(`Fertigkeiten lassen sich bei der Erschaffung höchstens auf ${creationUsage.skillMax} setzen.`)) return;
      if (delta > 0 && creationUsage.skill >= creationUsage.skillLimit && regelverstoss(`Alle ${creationUsage.skillLimit} Fertigkeitspunkte sind verteilt.`)) return;
    } else {
      const totalVal = (skillsBase[key] ?? 0) + (skillsXp[key] ?? 0);
      if (delta > 0) {
        if (totalVal >= heldengrad.maxSkill && regelverstoss('Höher lässt sich die Fertigkeit auf diesem Heldengrad nicht steigern.')) return;
        const cost = getSkillXpCost(totalVal + 1);
        if (xpAvailable < cost && regelverstoss('Nicht genügend EP!')) return;
      } else {
        if ((skillsXp[key] ?? 0) <= 0) return;
      }
    }
    dispatch({ type: 'MOD_SKILL', payload: { key, delta } });
  }, [mode, skillsBase, skillsXp, creationUsage.skill, heldengrad.maxSkill, xpAvailable, dispatch]);

  const handleRaceChange = useCallback((newRace: string) => {
    if (mode === 'xp') return;
    // Stärken aus eingetragenen Kultur- und Abstammungsmodulen gehören zum Modul und bleiben beim Rassenwechsel
    const ausModulen = [state.erschaffung?.kultur, state.erschaffung?.abstammung].map((m) => m?.angewendet?.staerke?.name).filter(Boolean);
    const hasPurchasedStrengths = strengthsList.some((s) => !s.isRacial && !s.isFree && !ausModulen.includes(s.name));
    const doChange = () => {
      const racialStrengths = buildRacialStrengths(newRace);
      const regionStrengthName = homeRegion ? `${gratisStaerkeDerKultur()} (${homeRegion})` : '';
      const keptStrengths = strengthsList.filter((s) => s.name === regionStrengthName || (!s.isRacial && ausModulen.includes(s.name)));
      dispatch({ type: 'SET_RACE', payload: { race: newRace, racialStrengths, keptStrengths } });
      toast.success(`Rasse zu ${newRace} geändert`);
    };
    if (hasPurchasedStrengths && newRace !== race) {
      setConfirmDialog({
        title: 'Rasse wechseln?',
        jaText: `Zu ${newRace} wechseln`,
        message: `Möchtest du wirklich zu ${newRace} wechseln? Die selbst gewählten Stärken gehen dabei verloren.`,
        onConfirm: () => { doChange(); setConfirmDialog(null); },
      });
    } else {
      doChange();
    }
  }, [mode, strengthsList, race, homeRegion, state.erschaffung, dispatch]);

  const { addListEntry, removeListEntry } = useItemHandlers({
    state: { mode, strengthsList, resourcesList, weaknessesList, languagesList, spellsList, schwaechenHg: state.schwaechenHg },
    calc: { creationUsage, xpAvailable, heldengradNr: heldengrad.nr },
    dispatch,
  });

  const { addMastery, removeMastery, removeMasteryById } = useMasteryHandlers({
    xpAvailable,
    activeSkillForMastery,
    mode,
    masteries,
    dispatch,
  });

  const { addSpell, removeSpellByObj, contextSpells } = useSpellHandlers({
    xpAvailable,
    spellsList,
    activeSkillForSpell,
    skillsBase,
    skillsXp,
    mode,
    dispatch,
  });

  // ---- skill filter ----
  const toggleSkill = (skillName: string) => {
    setExpandedSkills((prev) => ({ ...prev, [skillName]: !prev[skillName] }));
  };
  const collapseAllSkills = () => setExpandedSkills({});
  const hasExpandedSkills = Object.values(expandedSkills).some((v) => v);

  const filteredSkills = React.useMemo(() => {
    if (skillFilter === null) {
      return [...grwFertigkeitsKategorien().GENERAL, ...grwFertigkeitsKategorien().COMBAT, ...grwFertigkeitsKategorien().MAGIC];
    }
    return grwFertigkeitsKategorien()[skillFilter as keyof ReturnType<typeof grwFertigkeitsKategorien>] ?? grwFertigkeitsKategorien().GENERAL;
  }, [skillFilter]);

  // ---- budgets ----
  const strengthBudget = mode === 'creation' ? creationUsage.strengthLimit - creationUsage.strength : xpAvailable;
  const resourceBudget = mode === 'creation' ? creationUsage.resourceLimit - creationUsage.resource : xpAvailable;
  const spellBudget = xpAvailable;

  const raceEntry = grwRassen()[race as keyof ReturnType<typeof grwRassen>] as RaceData | undefined;
  const raceData = raceEntry ?? { gk: 5, mods: {}, freeMods: 0, strengths: [], traits: [] };

  const canUndoAdvancement = (state.advancementHistory?.length ?? 0) > 0;
  const handleUndoAdvancement = () => {
    if (!canUndoAdvancement) return;
    dispatch({ type: 'UNDO_LAST_ADVANCEMENT' });
    toast.success('Letztes Ereignis rückgängig gemacht');
  };

  const handleToggleCreationMode = () => {
    if (mode === 'creation') {
      erschaffungAbschliessen({ state, calc, ziel: 'xp', dispatch, frage: setConfirmDialog });
    } else {
      setConfirmDialog({
        title: 'Zurück zur Erschaffung?',
        jaText: 'Erschaffung bearbeiten',
        message: 'Du kannst die Erschaffung wieder bearbeiten. Steigern und Spielen sind gesperrt, bis du sie erneut abschließt; Steigerungen und Spielstand bleiben erhalten.',
        onConfirm: () => {
          dispatch({ type: 'SET_CREATION_FINALIZED', payload: false });
          dispatch({ type: 'SET_MODE', payload: 'creation' });
          setConfirmDialog(null);
        },
      });
    }
  };

  // Systemanpassung „Nur gewöhnliche Sterbliche“: der Schritt „Mondsplitter und Schwächen“ entfällt (nur in der Erschaffung)
  const schwaechenEntfallen = mode === 'creation' && /Schwächen/.test(anpassungsWirkungen(aktiverKatalog()).erschaffungsschritt_entfaellt ?? '');

  return (
    <>
      {confirmDialog && (
        <ConfirmDialog
          title={confirmDialog.title}
          message={confirmDialog.message}
          onConfirm={confirmDialog.onConfirm}
          jaText={confirmDialog.jaText}
          onCancel={() => setConfirmDialog(null)}
        />
      )}

      {/* MODALS */}
      {showStrengthModal && (
        <AddItemModal
          title="Stärke" items={getResolvedStrengths()} onClose={() => setShowStrengthModal(false)}
          onAdd={(n, l, d, c, s, p, f) => addListEntry('strength', n, l, d, c, s, p, f)}
          mode={mode} type="strength" budget={strengthBudget} existingItems={strengthsList}
        />
      )}
      {showResourceModal && (
        <AddItemModal
          title="Ressource" items={getResolvedResources().list} onClose={() => setShowResourceModal(false)}
          onAdd={(n, l, d, c, s, p, f, z, b) => addListEntry('resource', n, l, d, c, s, p, f, z, b)}
          mode={mode} type="resource" budget={resourceBudget} existingItems={resourcesList}
        />
      )}
      {showWeaknessModal && (
        <AddItemModal
          title="Schwäche" items={getResolvedWeaknesses().list} onClose={() => setShowWeaknessModal(false)}
          onAdd={(n, l, d, c, s, p, f) => addListEntry('weakness', n, l, d, c, s, p, f)}
          mode={mode} type="weakness" budget={0} existingItems={weaknessesList}
        />
      )}
      {showLanguageModal && (
        <AddItemModal
          title="Sprache" items={grwSprachen()} onClose={() => setShowLanguageModal(false)}
          onAdd={(n, l, d, c, s, p, f) => addListEntry('language', n, l, d, c, s, p, f)}
          mode={mode} type="language" budget={xpAvailable} existingItems={languagesList}
        />
      )}
      {showSpellModal && activeSkillForSpell && (
        <SpellModal
          availableSpells={contextSpells} onClose={() => setShowSpellModal(false)}
          onAdd={addSpell} budget={spellBudget} freeSlots={detailedFreeSpellSlots}
          schoolName={activeSkillForSpell}
          exakterGrad={mode === 'creation'}
        />
      )}
      {masteryModalOpen && activeSkillForMastery && (
        <MasteryModal
          skillName={activeSkillForMastery.name}
          skillVal={activeSkillForMastery.val}
          currentFreeTiers={getUsedFreeTiers(activeSkillForMastery.name)}
          onClose={() => setMasteryModalOpen(false)}
          onAdd={addMastery}
          existingMasteries={masteries[activeSkillForMastery.name] ?? []}
          allCharacterMasteries={Object.values(masteries).flat()}
          skills={Object.fromEntries(Object.keys(grwFertigkeitsattribute()).map((s) => [s, getSkillValue(s)]))}
          resources={resourcesList}
          culture={homeRegion}
          race={race}
          creationMode={mode === 'creation'}
          creationBudget={3 - creationUsage.creationMasteries}
          spells={spellsList}
          strengths={strengthsList}
          heldengrad={heldengrad.nr}
        />
      )}
      {showXpModal && (
        <XpAddModal
          onClose={() => setShowXpModal(false)}
          onAdd={(val, note) => {
            dispatch({ type: 'ADD_XP_WITH_NOTE', payload: { amount: val, note } });
          }}
        />
      )}

      <div className="p-4 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 flex-grow relative z-10 w-full">
        {/* LEFT COLUMN */}
        <div className="lg:col-span-5 space-y-8">
          <StatusWidget
            mode={mode} creationUsage={creationUsage} xpAvailable={xpAvailable}
            xpTotal={state.xpTotal}
            heldengrad={heldengrad}
            freeMasteries={totalFreeSlotsAvailable} freeSpells={totalFreeSpellSlots}
            onUndo={handleUndoAdvancement}
            canUndo={canUndoAdvancement}
            onAddXp={() => setShowXpModal(true)}
            onToggleCreationMode={handleToggleCreationMode}
          />

          {/* Character Info */}
          <div className="bg-flaeche p-5 rounded-karte border border-rahmen relative">
            <h3 className="font-bold text-[17px] mb-4 border-b border-gold pb-2 fantasy-font text-gold-hell">Charakter</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-xs uppercase text-leise font-bold mb-1">Name</label>
                <input aria-label="Name"
                  type="text" value={name} onChange={(e) => dispatch({ type: 'SET_NAME', payload: e.target.value })}
                  disabled={mode !== 'creation'}
                  className={`w-full border border-rahmen rounded-knopf px-2 focus:outline-none focus:border-rahmen font-bold text-2xl py-1 text-schrift ${
                    mode !== 'creation' ? 'bg-erhoeht text-leise cursor-not-allowed' : 'bg-flaeche'
                  }`}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs uppercase text-leise mb-1 font-bold">Heimatregion</label>
                  <select aria-label="Heimatregion"
                    value={homeRegion}
                    onChange={(e) => {
                      const newRegion = e.target.value;
                      if (newRegion) {
                        const gratisName = `${gratisStaerkeDerKultur()} (${newRegion})`;
                        const alreadyHas = strengthsList.some((s) => s.name === gratisName);
                        if (!alreadyHas) toast.success(`${gratisName} hinzugefügt`);
                      }
                      dispatch({ type: 'SET_HOME_REGION', payload: newRegion });
                    }}
                    className={`w-full border border-rahmen rounded-knopf px-2 focus:outline-none focus:border-rahmen text-sm text-schrift py-1 ${
                      mode !== 'creation' ? 'bg-erhoeht text-leise cursor-not-allowed' : 'bg-flaeche'
                    }`}
                    disabled={mode !== 'creation'}
                  >
                    <option value="">-- Wählen --</option>
                    {[...grwHeimatregionen(), ...(homeRegion && !grwHeimatregionen().includes(homeRegion) ? [homeRegion] : [])].map((reg) => <option key={reg} value={reg}>{reg}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs uppercase text-leise mb-1 font-bold">Mondzeichen</label>
                  {anpassungsWirkungen(aktiverKatalog()).ohne_mondzeichen ? (
                    <p className="text-xs text-leise py-1" data-testid="mondzeichen-entfaellt">
                      Entfällt ({anpassungsWirkungen(aktiverKatalog()).quellen.ohne_mondzeichen}, GRW S. 262).
                    </p>
                  ) : (
                  <select aria-label="Mondzeichen"
                    value={moonSign}
                    onChange={(e) => dispatch({ type: 'SET_MOON_SIGN', payload: e.target.value })}
                    className={`w-full border border-rahmen rounded-knopf px-2 focus:outline-none focus:border-rahmen text-sm text-schrift py-1 ${
                      mode !== 'creation' ? 'bg-erhoeht text-leise cursor-not-allowed' : 'bg-flaeche'
                    }`}
                    disabled={mode !== 'creation'}
                  >
                    <option value="">-- Wählen --</option>
                    {grwMondzeichen().map((sign) => <option key={sign} value={sign}>{sign}</option>)}
                  </select>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs uppercase text-leise font-bold mb-2">Rasse</label>
                <div className={`flex flex-wrap gap-2 ${mode !== 'creation' ? 'opacity-50 pointer-events-none' : ''}`}>
                  {Object.keys(grwRassen()).map((r) => (
                    <Wahlknopf gewaehlt={race === r} mittig key={r} onClick={() => handleRaceChange(r)} disabled={mode !== 'creation'} className="text-sm">{r}</Wahlknopf>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-6 bg-erhoeht p-3 rounded-knopf border border-dashed border-rahmen text-sm text-schrift">
              <div className="flex justify-between mb-2 border-b border-rahmen pb-1">
                <span><strong>GK:</strong> {raceData.gk}</span>
                <span>
                  <strong>Mods:</strong>{' '}
                  {Object.entries(raceData.mods).map(([k, v]) => `${attributKuerzel(k)} ${(v as number) > 0 ? '+' + v : v}`).join(', ') || '-'}
                </span>
              </div>
              <div className={`mb-2 ${mode !== 'creation' ? 'opacity-50 pointer-events-none' : ''}`}>
                <strong className="block mb-1 text-schrift">Wählbare Boni: {raceData.freeMods}</strong>
                <div className="flex flex-wrap gap-1">
                  {Object.keys(grwAttribute()).map((attr) => {
                    const isSelected = raceBonusAttrs.includes(attr);
                    if (race === 'Varg' && attr === 'STA') return null;
                    return (
                      <Wahlknopf gewaehlt={isSelected} mittig key={attr} onClick={() => toggleRaceBonus(attr)} disabled={mode !== 'creation'} className="text-[11px] uppercase font-bold">{attributKuerzel(attr)}</Wahlknopf>
                    );
                  })}
                </div>
              </div>
              <div>
                <strong className="block mb-1 text-schrift">Stärken:</strong>
                <ul className="list-disc list-inside text-xs pl-1">
                  {raceData.strengths.map((s) => <li key={s}>{s.replace(/ \(1\)$/, '')}</li>)}
                </ul>
              </div>
            </div>
          </div>

          {/* Kultur & Abstammung nach Regelwerk (nur mit geladenen Regelpaketen) */}
          <ErschaffungRegelwerk />

          {/* Attributes */}
          <div className="bg-flaeche p-5 rounded-karte border border-rahmen relative overflow-hidden">
            <div className="flex justify-between items-center border-b border-gold pb-2 mb-4">
              <h3 className="font-bold text-[17px] fantasy-font text-gold-hell">Attribute</h3>
              <PointDisplay current={creationUsage.attr} max={creationUsage.attrLimit} label="Punkte" mode={mode} />
            </div>
            <div className="space-y-1">
              {Object.keys(grwAttribute()).map((key) => {
                const base = attrBase[key as keyof typeof attrBase] ?? 0;
                const total = getAttrValue(key);
                const raceMod = (raceData.mods[key] as number | undefined) ?? 0;
                const bonus = raceBonusAttrs.includes(key) ? 1 : 0;
                const startValue = base + raceMod + bonus;
                const currentInc = attrIncrements[key as keyof typeof attrIncrements] ?? 0;
                const nextCost = getAttrXpCost(currentInc);
                const canDecrease = mode === 'creation' ? base > creationUsage.attrMin : currentInc > 0;
                return (
                  <AttributeRow
                    key={key} attrKey={key} total={total} startValue={startValue}
                    onIncrease={() => mode === 'creation' ? modAttrBase(key, 1) : modAttrXP(key, 1)}
                    onDecrease={() => mode === 'creation' ? modAttrBase(key, -1) : modAttrXP(key, -1)}
                    canIncrease={hausregeln || (mode === 'creation' ? base < creationUsage.attrMax && creationUsage.attr < creationUsage.attrLimit : currentInc < heldengrad.maxAttrMod && xpAvailable >= nextCost)}
                    canDecrease={canDecrease}
                    cost={mode === 'xp' && currentInc < heldengrad.maxAttrMod ? nextCost : 0}
                    mode={mode}
                    sperrgrund={mode === 'xp' ? (currentInc >= heldengrad.maxAttrMod ? `${heldengrad.name}: jedes Attribut höchstens um ${heldengrad.maxAttrMod} steigern` : `Nicht genug EP (${nextCost} nötig)`) : (base >= creationUsage.attrMax ? `Bei der Erschaffung höchstens ${creationUsage.attrMax} Punkte je Attribut` : `Alle ${creationUsage.attrLimit} Attributpunkte sind verteilt`)}
                  />
                );
              })}
            </div>
          </div>

          {/* Derived Stats */}
          <div className="bg-flaeche p-5 rounded-karte border border-rahmen relative print:break-inside-avoid">
            <h3 className="font-bold text-[17px] mb-4 border-b border-gold pb-2 fantasy-font text-gold-hell">Abgeleitete Werte</h3>
            <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
              <StatDisplay label="GSW" value={derived.GSW} subLabel="Geschw." />
              <StatDisplay label="INI" value={derived.INI} subLabel="Initiative" />
              <StatDisplay
                label="LP"
                value={maxLP}
                subLabel="Lebenspunkte"
                bonus={robustBonus > 0 ? robustBonus : undefined}
                tooltip={[
                  `Basis-LP (GK + KON): ${derived.LP}`,
                  robustBonus > 0 ? `Robust-Bonus: +${robustBonus}` : 'Kein Robust-Bonus',
                  state.playState.lpModifier ? `LP-Modifikator: ${state.playState.lpModifier > 0 ? '+' : ''}${state.playState.lpModifier}` : undefined,
                  `Gesamt: ${maxLP}`,
                ].filter(Boolean).join('\n')}
              />
              <StatDisplay label="FO" value={calc.maxFO} subLabel="Fokus" bonus={calc.maxFO > derived.FO ? calc.maxFO - derived.FO : undefined} />
              <StatDisplay label="VTD" value={derived.VTD} subLabel="Verteidigung" />
              <StatDisplay label="SR" value={derived.SR} subLabel="Schadensred." />
              <StatDisplay label="GW" value={derived.GW} subLabel="Geist. Wid." />
              <StatDisplay label="KW" value={derived.KW} subLabel="Körp. Wid." />
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div className="lg:col-span-7 space-y-8">
          {/* Skills */}
          <div className="bg-flaeche p-3 sm:p-5 rounded-karte border border-rahmen relative">
            <div className="flex justify-between items-center border-b border-gold pb-2 mb-4 flex-wrap gap-2">
              <h3 className="font-bold text-[17px] fantasy-font text-gold-hell">Fertigkeiten</h3>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <PointDisplay current={creationUsage.skill} max={creationUsage.skillLimit} label="Punkte" mode={mode} />
                <div className="flex flex-wrap gap-1 no-print items-center">
                  {[
                    { k: 'ALL', l: 'Alle' },
                    { k: 'GENERAL', l: 'Allgemein' },
                    { k: 'COMBAT', l: 'Kampf' },
                    { k: 'MAGIC', l: 'Magie' },
                  ].map((cat) => {
                    const isSelected = cat.k === 'ALL' ? skillFilter === null : skillFilter === cat.k;
                    return (
                      <Wahlknopf gewaehlt={isSelected} mittig key={cat.k} onClick={() => setSkillFilter(cat.k === 'ALL' ? null : (skillFilter === cat.k ? null : cat.k))} className="text-xs font-bold">
                        {cat.l}
                      </Wahlknopf>
                    );
                  })}
                  {hasExpandedSkills && (
                    <Knopf nurSymbol onClick={collapseAllSkills} title="Alle einklappen" className="ml-1" aria-label="Alle einklappen">
                      <ChevronsDownUp size={16} />
                    </Knopf>
                  )}
                </div>
              </div>
            </div>
            <div className="space-y-1 lg:h-[640px] lg:overflow-y-auto lg:pr-2 custom-scrollbar">
              {filteredSkills.map((skill) => {
                const val = getSkillValue(skill);
                const totalValue = getSkillTotal(skill);
                const cost = getSkillXpCost(val + 1);
                const currentMasteries = masteries[skill] ?? [];
                const currentSpells = spellsList.filter((s) => s.school === skill || matchSchool(s.school, skill));
                const freeSlots = getFreeSlotsForSkill(skill);
                const freeSpellSlotsCount = (detailedFreeSpellSlots[skill] ?? []).length;
                const attrs = grwFertigkeitsattribute()[skill];
                return (
                  <SkillRow
                    key={skill} name={skill} val={val} totalValue={totalValue}
                    onIncrease={() => modSkill(skill, 1)} onDecrease={() => modSkill(skill, -1)}
                    canIncrease={hausregeln || (mode === 'creation' ? val < creationUsage.skillMax && creationUsage.skill < creationUsage.skillLimit : val < heldengrad.maxSkill && xpAvailable >= cost)}
                    canDecrease={mode === 'creation' ? (skillsBase[skill] ?? 0) > 0 : (skillsXp[skill] ?? 0) > 0}
                    cost={mode === 'xp' && val < heldengrad.maxSkill ? cost : 0}
                    sperrgrund={mode === 'xp' ? (val >= heldengrad.maxSkill ? `${heldengrad.name}: höchstens ${heldengrad.maxSkill} Fertigkeitspunkte` : `Nicht genug EP (${cost} nötig)`) : (val >= creationUsage.skillMax ? `Bei der Erschaffung höchstens ${creationUsage.skillMax} Punkte je Fertigkeit` : `Alle ${creationUsage.skillLimit} Fertigkeitspunkte sind verteilt`)}
                    masteries={currentMasteries}
                    onAddMastery={() => { setActiveSkillForMastery({ name: skill, val }); setMasteryModalOpen(true); }}
                    onRemoveMastery={(idx) => removeMastery(skill, idx)}
                    onRemoveMasteryById={(id) => removeMasteryById(skill, id)}
                    freeSlots={freeSlots}
                    onAddSpell={() => { setActiveSkillForSpell(skill); setShowSpellModal(true); }}
                    spells={currentSpells}
                    onRemoveSpell={removeSpellByObj}
                    freeSpellSlotsCount={freeSpellSlotsCount}
                    attrs={attrs}
                    currentAttributes={currentAttributes}
                    isOpen={!!expandedSkills[skill]}
                    onToggle={() => toggleSkill(skill)}
                    creationMode={mode === 'creation'}
                    creationBudget={3 - creationUsage.creationMasteries}
                    mode={mode}
                  />
                );
              })}
            </div>
          </div>

          {/* Strengths & Weaknesses */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 xl:gap-8">
            <div className="bg-flaeche p-5 rounded-karte border border-rahmen relative flex flex-col">
              <div className="flex flex-wrap justify-between items-center gap-x-2 gap-y-1 border-b border-gold pb-2 mb-2">
                <h3 className="font-bold text-[17px] fantasy-font text-gold-hell">Stärken</h3>
                <Knopf art="sekundaer" onClick={() => setShowStrengthModal(true)} className="text-xs font-bold shrink-0">+ Hinzufügen</Knopf>
              </div>
              <PointDisplay current={creationUsage.strength} max={creationUsage.strengthLimit} label="Erschaffung" mode={mode} />
              <div className="flex-grow">
                <ItemList items={strengthsList} onDelete={(idx) => removeListEntry('strength', idx)} typeLabel="Stärken" showCosts mode={mode} />
              </div>
            </div>
            <div className="bg-flaeche p-5 rounded-karte border border-rahmen relative flex flex-col">
              <div className="flex flex-wrap justify-between items-center gap-x-2 gap-y-1 border-b border-gold pb-2 mb-2">
                <h3 className="font-bold text-[17px] fantasy-font text-gold-hell">Schwächen</h3>
                {!schwaechenEntfallen && <Knopf art="sekundaer" onClick={() => setShowWeaknessModal(true)} className="text-xs font-bold shrink-0">+ Hinzufügen</Knopf>}
              </div>
              {schwaechenEntfallen && (
                <p className="text-xs text-leise" data-testid="schwaechen-entfallen">
                  Der Erschaffungsschritt „{anpassungsWirkungen(aktiverKatalog()).erschaffungsschritt_entfaellt}“ entfällt ({anpassungsWirkungen(aktiverKatalog()).quellen.erschaffungsschritt_entfaellt}, GRW S. 262).
                </p>
              )}
              <div className="flex-grow">
                <ItemList items={weaknessesList} onDelete={(idx) => removeListEntry('weakness', idx)} typeLabel="Schwächen" showCosts={false} mode={mode} />
              </div>
            </div>
          </div>

          {/* Resources & Languages */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 xl:gap-8">
            <div className="bg-flaeche p-5 rounded-karte border border-rahmen relative flex flex-col">
              <div className="flex flex-wrap justify-between items-center gap-x-2 gap-y-1 border-b border-gold pb-2 mb-2">
                <h3 className="font-bold text-[17px] fantasy-font text-gold-hell">Ressourcen</h3>
                <Knopf art="sekundaer" onClick={() => setShowResourceModal(true)} className="text-xs font-bold shrink-0">+ Hinzufügen</Knopf>
              </div>
              <PointDisplay current={creationUsage.resource} max={creationUsage.resourceLimit} label="Erschaffung" mode={mode} />
              <div className="flex-grow">
                <ItemList items={resourcesList} onDelete={(idx) => removeListEntry('resource', idx)} typeLabel="Ressourcen" showCosts mode={mode} />
              </div>
            </div>
            <div className="bg-flaeche p-5 rounded-karte border border-rahmen relative flex flex-col">
              <div className="flex flex-wrap justify-between items-center gap-x-2 gap-y-1 border-b border-gold pb-2 mb-2">
                <h3 className="font-bold text-[17px] fantasy-font text-gold-hell">Sprachen</h3>
                <Knopf art="sekundaer" onClick={() => setShowLanguageModal(true)} className="text-xs font-bold shrink-0">+ Hinzufügen</Knopf>
              </div>
              <div className="flex-grow">
                <ItemList items={languagesList} onDelete={(idx) => removeListEntry('language', idx)} typeLabel="Sprachen" showCosts mode={mode} />
              </div>
            </div>
          </div>

          {/* Learned Skills (Masteries + Spells) */}
          <div className="bg-flaeche p-5 rounded-karte border border-rahmen relative">
            <div className="flex justify-between items-center border-b border-gold pb-2 mb-4">
              <h3 className="font-bold text-[17px] fantasy-font text-gold-hell">Gelernte Fähigkeiten</h3>
            </div>
            <div className="space-y-6">
              {groupedMasteries.length > 0 && (
                <div>
                  <h4 className="font-bold text-lg text-gold-hell border-b border-rahmen pb-1 mb-2">Meisterschaften</h4>
                  <div className="space-y-4">
                    {groupedMasteries.map((group, i) => (
                      <div key={`mgroup-${i}`} className="bg-seite rounded-knopf border border-rahmen overflow-hidden">
                        <div className="bg-flaeche px-3 py-1 font-bold text-schrift border-b border-rahmen text-sm">{group.skill}</div>
                        <div className="p-2 space-y-1">
                          {group.items.map((m, idx) => {
                            const canDeleteMastery =
                              mode === 'creation' ||
                              (mode === 'xp' && !m.isCreationBonus && m.source !== 'Erschaffung');
                            return (
                              <div key={idx} className="flex justify-between items-center gap-2 min-h-11 text-xs border-b border-rahmen last:border-0 py-1 last:pb-0">
                                <div className="min-w-0">
                                  <span className="font-bold text-schrift">
                                    {m.name} {!/\(S\d+\)/.test(m.name) && `(S${m.tier})`}
                                  </span>
                                  <SourceBadge
                                    source={m.source}
                                    page={m.page}
                                    tooltipData={{
                                      title: m.name,
                                      description: m.userNote
                                        ? [m.desc, `${m.userNote}`].filter(Boolean).join('\n\n')
                                        : m.desc,
                                    }}
                                  />
                                  <div className="mt-1">
                                    <MeisterschaftsWahl m={m} skill={m.skill ?? group.skill}
                                      vergeben={group.items.filter((x) => x.name === m.name && x.id !== m.id).map((x) => x.userNote ?? '')} />
                                  </div>
                                </div>
                                <div className="text-leise no-print flex items-center gap-2 shrink-0">
                                  <span className="whitespace-nowrap">{m.cost} EP</span>
                                  {canDeleteMastery ? (
                                    <Knopf art="gefahr" nurSymbol onClick={() => removeMasteryById(m.skill ?? '', m.id)} title="Entfernen" aria-label="Entfernen">×</Knopf>
                                  ) : (
                                    <span className="w-11 shrink-0" aria-hidden="true" />
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {groupedSpells.length > 0 && (
                <div>
                  <h4 className="font-bold text-lg text-gold-hell border-b border-rahmen pb-1 mb-2">Zauber</h4>
                  <div className="space-y-4">
                    {groupedSpells.map((group, i) => (
                      <div key={`sgroup-${i}`} className="bg-seite rounded-knopf border border-rahmen overflow-hidden">
                        <div className="bg-flaeche px-3 py-1 font-bold text-schrift border-b border-rahmen text-sm">{group.skill}</div>
                        <div className="p-2 space-y-1">
                          {group.items.map((s, idx) => {
                            const canDeleteSpell = mode === 'creation' || s.sourceMode === 'xp';
                            const spellEpCost = s.isFree
                              ? 0
                              : (s.xpCost !== undefined
                                  ? s.xpCost
                                  : (typeof s.cost === 'number' ? s.cost : calculateItemCost('spell', s.grade)));
                            return (
                              <div key={idx} className="flex justify-between items-center gap-2 min-h-11 text-xs border-b border-rahmen last:border-0 py-1 last:pb-0">
                                <div className="min-w-0">
                                  <span className="font-bold text-schrift">{s.name} (Grad {s.grade})</span>
                                  <SourceBadge source={s.source} page={s.page} tooltipData={{ title: s.name, description: s.description }} />
                                </div>
                                <div className="text-leise no-print flex items-center gap-2 shrink-0">
                                  <span className="whitespace-nowrap" title={s.isFree ? 'Gratis-Zauber (0 EP)' : `${spellEpCost} EP`}>{spellEpCost} EP</span>
                                  {canDeleteSpell ? (
                                    <Knopf art="gefahr" nurSymbol onClick={() => removeSpellByObj(s)} title="Entfernen" aria-label="Entfernen">×</Knopf>
                                  ) : (
                                    <span className="w-11 shrink-0" aria-hidden="true" />
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* FULL WIDTH ADVANCEMENT PROTOCOL (XP MODE ONLY) */}
        {mode === 'xp' && (
          <div className="lg:col-span-12 w-full">
            <AdvancementLog
              entries={state.advancementLog ?? []}
              xpTotal={state.xpTotal}
              xpSpent={xpSpent}
              xpAvailable={xpAvailable}
              onUndo={handleUndoAdvancement}
              canUndo={canUndoAdvancement}
              onAddXpWithNote={(amount, note) => {
                dispatch({ type: 'ADD_XP_WITH_NOTE', payload: { amount, note } });
              }}
              onEditTotalXp={(newTotal, note) => {
                dispatch({ type: 'EDIT_XP_TOTAL_WITH_NOTE', payload: { newTotal, note } });
              }}
              onAddCustomLog={(entry) => {
                dispatch({ type: 'ADD_ADVANCEMENT_LOG', payload: entry });
              }}
              onDeleteLogEntry={(id) => {
                dispatch({ type: 'REMOVE_ADVANCEMENT_LOG_ENTRY', payload: id });
              }}
            />
          </div>
        )}
      </div>
    </>
  );
}
