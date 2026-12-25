import { attributKuerzel } from '../../utils/worte';
import React from 'react';
import { Knopf } from '../../fundament';
import DiceIcon from '../ui/DiceIcon';
import { useCharacter } from '../../context/CharacterContext';
import { usePlaySession } from '../../context/PlaySessionContext';
import { PlaySharedVitals } from './PlaySharedVitals';
import { RastMitBegleitern } from '../begleiter/rast';
import { WirkungenKarte } from './WirkungenKarte';
import { Tiergestalt } from './Tiergestalt';
import { SourceBadge } from '../ui/SourceBadge';

import { isSkillAffectedByBehinderung } from '../../utils/conditionModifiers';
import {
  getMasteryDetails,
  getStrengthDetails,
  getWeaknessDetails,
  getLanguageDetails,
} from '../../utils/gameResourceManager';
import { ohneNatuerlicheHeilung } from '../../regelwerk/zustaende';
import { grwAttribute, grwFertigkeitsKategorien } from '../../regelwerk/grwListen';
import { handlungFuer, meisterschaftsAktionen, tickregeln } from '../../regelwerk/tickkosten';
import { useTickKontext } from './Ticks';

export const PlayTab: React.FC = () => {
  const { state, calc, dispatch } = useCharacter();
  const session = usePlaySession();
  // Aktionen aus Meisterschaften mit fester Dauer (Sammeln, Scharfe Zunge …): Ticks neben der Meisterschaft
  const tickKx = useTickKontext();
  const aktionen = meisterschaftsAktionen(tickKx);

  const {
    masteries,
    strengthsList,
    weaknessesList,
    languagesList = [],
  } = state;

  const {
    currentAttributes,
    getSkillTotal,
    getSkillBonus,
    totalHandicap = 0,
  } = calc;

  return (
    <div className="p-4 md:p-6 space-y-5 w-full">
      {/* ── SHARED VITALS: Live-Status, Lebenspunkte, Fokus, Abgeleitete Werte, Splitterpunkte ── */}
      <PlaySharedVitals isMinimal={true} />

      {/* ── SPIELEN & ABENTEUER CONTENT GRID ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* ── Linke Hauptspalte: Allgemeine Fertigkeiten & Stärken, Schwächen, Sprachen ── */}
        <div className="lg:col-span-2 space-y-5">
          {/* ── Allgemeine Fertigkeiten ── */}
          <div className="bg-flaeche rounded-karte border border-rahmen p-5">
            <div className="flex justify-between items-center border-b border-gold pb-2 mb-3">
              <h3 className="font-bold text-[17px] fantasy-font text-gold-hell">
                Allgemeine Fertigkeiten
              </h3>
              <span className="text-xs text-leise font-medium">Klick zum Würfeln (2W10 + Wert)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-2">
              {grwFertigkeitsKategorien().GENERAL.map((skill) => {
                const total = getSkillTotal(skill);
                const skillMasteries = masteries[skill] ?? [];
                const isAffected = isSkillAffectedByBehinderung(skill);
                const beh = isAffected ? totalHandicap : 0;
                return (
                  <div key={skill} className="flex flex-col">
                    <Knopf
                      onClick={() => session.openRollForSkill(skill)}
                      title={
                        beh > 0
                          ? `${skill}: Basiswert ${total}, Behinderung −${beh} (effektiv ${Number(total) - beh})`
                          : `${skill} würfeln`
                      }
                      className="flex justify-between items-center bg-erhoeht hover:bg-rahmen rounded-knopf min-h-11 px-3 py-2 text-sm font-bold text-schrift transition-all border border-rahmen hover:border-gold cursor-pointer w-full"
                    >
                      <span className="flex items-center gap-1 truncate mr-1">
                        <DiceIcon size={14} stroke="var(--color-leise)" /> {skill}
                      </span>
                      <span className="flex items-center gap-1 shrink-0 tabular-nums">
                        {getSkillBonus(skill) !== 0 && (
                          <span
                            data-testid={`wirkungsbonus-${skill}`}
                            className="text-[11px] font-bold tabular-nums px-1 rounded-knopf bg-unverletzt-grund text-schrift"
                            title={`Enthält ${getSkillBonus(skill) > 0 ? '+' : ''}${getSkillBonus(skill)} aus: ${(calc.wirkungen?.fertigkeitsBoni[skill]?.quellen ?? []).map(q => q.name).join(', ')}`}
                          >
                            {getSkillBonus(skill) > 0 ? '+' : ''}{getSkillBonus(skill)}
                          </span>
                        )}
                        {beh > 0 && (
                          <span
                            className="text-xs font-bold tabular-nums px-1.5 py-0.5 rounded-knopf bg-schaden-grund text-schrift border border-schaden tracking-tight"
                            title={`Behinderung: −${beh} (Effektiver Wert: ${Number(total) - beh})`}
                          >
                            −{beh}
                          </span>
                        )}
                        <span className="font-titel font-bold text-lg">{total}</span>
                      </span>
                    </Knopf>
                    {skillMasteries.length > 0 && (
                      <ul className="ml-2 mt-1 space-y-1">
                        {skillMasteries.map((m) => {
                          const details = getMasteryDetails(skill, m.name, m.desc);
                          const desc = m.userNote
                            ? `${details.desc}\n\n${m.userNote}`
                            : details.desc;
                          return (
                            <li
                              key={m.id}
                              className="text-xs text-schrift flex items-center justify-between gap-1 py-0.5 border-b border-rahmen last:border-0"
                            >
                              <span className="break-words hyphens-auto min-w-0" title={m.name}>
                                · {m.name}
                                {m.tier > 1 && !/\(S\d\)/.test(m.name) ? ` (T${m.tier})` : ''}
                              </span>
                              {aktionen.filter((h) => h.quelle === m.name.replace(/\s*\(S\d\)\s*$/, '')).map((h) => (
                                <span key={h.name} className="shrink-0 text-leise tabular-nums" data-testid={`meisterschaft-ticks-${h.name}`} title={`${h.name}: ${h.art}`}>
                                  ⏱ {handlungFuer(h, tickKx, tickregeln()).text}
                                </span>
                              ))}
                              <SourceBadge
                                source={m.source || details.source || 'GRW'}
                                page={m.page || details.page}
                                tooltipData={{ title: m.name, description: desc }}
                              />
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── Stärken, Schwächen & Sprachen ── */}
          {(strengthsList.length > 0 || weaknessesList.length > 0 || languagesList.length > 0) && (
            <div className="bg-flaeche rounded-karte border border-rahmen p-5">
              <h3 className="font-bold text-[17px] fantasy-font text-gold-hell mb-3.5">
                Stärken, Schwächen &amp; Sprachen
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {/* Stärken */}
                <div>
                  <h4 className="font-bold text-sm text-gold-hell mb-2">Stärken</h4>
                  {strengthsList.length === 0 ? (
                    <p className="text-sm text-leise italic">Keine Stärken.</p>
                  ) : (
                    <ul className="space-y-1">
                      {strengthsList.map((s) => {
                        const details = getStrengthDetails(s.name, s.desc);
                        const src =
                          !s.sourceRef ||
                          s.sourceRef === 'Regelwerk' ||
                          s.sourceRef === 'creation' ||
                          s.sourceRef === 'xp' ||
                          s.sourceRef === 'Erschaffung'
                            ? details.source
                            : s.sourceRef;
                        const page = s.page || details.page;
                        return (
                          <li
                            key={s.name}
                            className="flex justify-between items-center text-sm bg-erhoeht rounded-knopf px-2.5 py-1 border border-rahmen"
                          >
                            <div className="flex items-center gap-x-2 flex-wrap min-w-0">
                              <span className="font-semibold text-schrift break-words hyphens-auto min-w-0">{s.name}</span>
                              {s.level > 1 && (
                                <span className="text-xs text-leise font-medium shrink-0">Stufe {s.level}</span>
                              )}
                            </div>
                            <SourceBadge
                              source={src}
                              page={page}
                              tooltipData={{ title: s.name, description: details.desc }}
                            />
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {/* Schwächen */}
                <div>
                  <h4 className="font-bold text-sm text-gold-hell mb-2">Schwächen</h4>
                  {weaknessesList.length === 0 ? (
                    <p className="text-sm text-leise italic">Keine Schwächen.</p>
                  ) : (
                    <ul className="space-y-1">
                      {weaknessesList.map((s) => {
                        const details = getWeaknessDetails(s.name, s.desc);
                        const src =
                          !s.sourceRef ||
                          s.sourceRef === 'Regelwerk' ||
                          s.sourceRef === 'creation' ||
                          s.sourceRef === 'xp' ||
                          s.sourceRef === 'Erschaffung'
                            ? details.source
                            : s.sourceRef;
                        const page = s.page || details.page;
                        return (
                          <li
                            key={s.name}
                            className="flex justify-between items-center text-sm bg-erhoeht rounded-knopf px-2.5 py-1 border border-rahmen"
                          >
                            <div className="flex items-center gap-x-2 flex-wrap min-w-0">
                              <span className="font-semibold text-schrift break-words hyphens-auto min-w-0">{s.name}</span>
                              {s.level > 1 && (
                                <span className="text-xs text-leise font-medium shrink-0">Stufe {s.level}</span>
                              )}
                            </div>
                            <SourceBadge
                              source={src}
                              page={page}
                              tooltipData={{ title: s.name, description: details.desc }}
                            />
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {/* Sprachen */}
                <div>
                  <h4 className="font-bold text-sm text-gold-hell mb-2">Sprachen</h4>
                  {languagesList.length === 0 ? (
                    <p className="text-sm text-leise italic">Keine Sprachen.</p>
                  ) : (
                    <ul className="space-y-1">
                      {languagesList.map((s) => {
                        const details = getLanguageDetails(s.name, s.desc);
                        const src =
                          !s.sourceRef ||
                          s.sourceRef === 'Regelwerk' ||
                          s.sourceRef === 'creation' ||
                          s.sourceRef === 'xp' ||
                          s.sourceRef === 'Erschaffung'
                            ? details.source
                            : s.sourceRef;
                        const page = s.page || details.page;
                        return (
                          <li
                            key={s.name}
                            className="flex justify-between items-center text-sm bg-erhoeht rounded-knopf px-2.5 py-1 border border-rahmen"
                          >
                            <div className="flex items-center gap-x-2 flex-wrap min-w-0">
                              <span className="font-semibold text-schrift break-words hyphens-auto min-w-0">{s.name}</span>
                              {s.level > 1 && (
                                <span className="text-xs text-leise font-medium shrink-0">Stufe {s.level}</span>
                              )}
                              {s.desc === 'Muttersprache' && (
                                <span className="text-[11px] text-leise font-bold bg-erhoeht border border-rahmen px-1.5 py-0.5 rounded-full">
                                  Muttersprache
                                </span>
                              )}
                            </div>
                            <SourceBadge
                              source={src}
                              page={page}
                              tooltipData={{ title: s.name, description: details.desc }}
                            />
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ── Attribute (würfelbar 2W10 + Attr) ── */}
          <div className="bg-flaeche rounded-karte border border-rahmen p-5">
            <div className="flex justify-between items-center border-b border-gold pb-2 mb-3">
              <h3 className="font-bold text-[17px] fantasy-font text-gold-hell">
                Attribute
              </h3>
              <span className="text-xs text-leise font-medium">Attributsprobe</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {Object.entries(grwAttribute()).map(([key, label]) => (
                <Knopf
                  key={key}
                  onClick={() => session.openRollForAttr(key)}
                  className="min-h-11 flex justify-between items-center bg-erhoeht hover:bg-rahmen rounded-knopf px-3 py-2 text-sm font-bold text-schrift transition-all border border-rahmen hover:border-gold cursor-pointer"
                  title={`${label}: Klick für Attributsprobe (2W10 + ${attributKuerzel(key)})`}
                >
                  <span className="flex items-center gap-1.5">
                    <DiceIcon size={14} stroke="var(--color-leise)" /> {attributKuerzel(key)}
                  </span>
                  <span className="text-lg tabular-nums">{currentAttributes[key] ?? 0}</span>
                </Knopf>
              ))}
            </div>
          </div>
        </div>

        {/* ── Rechte Spalte: Regeneration & Pausen, Wirkungen, Tiergestalt ── */}
        <div className="lg:col-span-1 space-y-6">
          {/* ── Regeneration & Pausen ── */}
          <RastMitBegleitern
            kon={currentAttributes.KON ?? 1}
            wil={currentAttributes.WIL ?? 1}
            strengthsList={strengthsList}
            weaknessesList={weaknessesList}
            masteries={masteries}
            moonSign={state.moonSign}
            onVerschnaufpause={session.handleVerschnaufpause}
            onRuhephase={session.handleRuhephase}
            ruhephasenHeute={state.playState.ruhephasenTag ?? 0}
            onNeuerTag={() => dispatch({ type: 'PLAY_NEUER_TAG' })}
            ohneHeilung={ohneNatuerlicheHeilung(state.playState.conditions ?? [])}
            ruhephaseHinweise={[
              ...((state.playState.heilkunde?.ruhephaseBonus ?? 0) > 0 ? [`Heilkunde: +${state.playState.heilkunde!.ruhephaseBonus} LP durch versorgte Wunden (GRW S. 139).`] : []),
              ...((state.playState.channeledSpells ?? []).length > 0 ? [`Kanalisierte Zauber enden: ${(state.playState.channeledSpells ?? []).map((z) => z.name).join(', ')} (GRW S. 14).`] : []),
            ]}
          />

          {/* ── Wirkungen aus Stärken und Meisterschaften (nur mit Regelpaketen) ── */}
          <WirkungenKarte />

          {/* ── Tiergestalt (GRW S. 218) ── */}
          <Tiergestalt />
        </div>
      </div>
    </div>
  );
};
