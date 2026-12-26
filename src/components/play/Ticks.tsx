/**
 * Anzeige der Tick-Kosten (Stand 105): was eine Handlung kostet, damit der Spieler es der Spielleitung ansagen kann.
 * Steht eine Figur auf dem Spielbrett für den Helden, rückt sie um diese Ticks weiter (FigurBewegen.tsx); sonst führt die Tickleiste
 * die Spielleitung. Regeln aus dem Paket (regelwerk/tickkosten.ts).
 */
import { nTicks } from '../../regelwerk/tickText';
import React, { useContext, useMemo } from 'react';
import { Clock } from 'lucide-react';
import { tickAenderungen, tickregeln, tickText, zauberTicks, zustandsTicks, type TickKontext, type TickKosten } from '../../regelwerk/tickkosten';
import { CharacterContext } from '../../context/CharacterContext';
import { aktiverKatalog } from '../../regelwerk/bruecke';
import { zauberAnpassungen, zauberdauerAnpassen, zauberTypen } from '../../regelwerk/wirkungen';
import { parseFocusCost } from '../../utils/magicRules';
import { zauberEgRegeln } from '../../regelwerk/zauberEg';
import { ausloesenUnverlangsamt, dauerMal, gelernteMeisterschaften, zauberdauerRegel } from '../../regelwerk/meisterschaftswerte';
import type { Spell } from '../../types';

/** Tick-Zuschlag, Benommen und Meisterschaften des aktiven Helden */
export function useTickKontext(): TickKontext {
  const ctx = useContext(CharacterContext);
  const masteries = ctx?.state?.masteries;
  const conditions = ctx?.state?.playState?.conditions;
  const zuschlag = ctx?.calc?.gearTickModifier ?? 0;
  return useMemo(() => {
    const k = aktiverKatalog();
    return { zuschlag, benommen: zustandsTicks(conditions, k), aenderungen: masteries ? tickAenderungen({ masteries }, k) : [] };
  }, [masteries, conditions, zuschlag]);
}

/**
 * Ticks eines Zaubers des Helden für Listen: Zauberdauer und Auslösen mit den Änderungen, die laut Paket immer gelten
 * (wie im Zauberdialog vorausgewählt), und dem Tick-Zuschlag der Ausrüstung. Lagen und EG kommen erst im Dialog dazu.
 */
export function useZauberTicks(spell: Pick<Spell, 'name' | 'castTime' | 'school' | 'cost'>): TickKosten | null {
  const ctx = useContext(CharacterContext);
  const liste = ctx?.calc?.wirkungen?.liste;
  const zuschlag = ctx?.calc?.gearTickModifier ?? 0;
  const benommen = zustandsTicks(ctx?.state?.playState?.conditions);
  const masteries = ctx?.state?.masteries;
  return useMemo(() => {
    const k = aktiverKatalog();
    const immer = k && liste ? zauberAnpassungen(k, liste, spell.school, parseFocusCost(spell.cost).isChanneled, zauberTypen(k, spell.name)).filter((a) => a.immer && a.art !== 'hinweis') : [];
    const ms = gelernteMeisterschaften(ctx?.state, k);
    const dauer = dauerMal(zauberdauerAnpassen(spell.castTime, immer.flatMap((a) => (a.dauer ? [a.dauer] : []))), zauberdauerRegel(ms, spell.school, spell, k).faktor);
    const r = tickregeln(k);
    const ausl = immer.reduce((n, a) => n + (a.ausloesung ?? 0), 0);
    return zauberTicks(dauer, zuschlag, r?.ausloesen != null && ausl ? Math.max(zauberEgRegeln().ausloesezeit.minimum ?? 1, r.ausloesen + ausl) : undefined, k, benommen, ausloesenUnverlangsamt(ms, spell.school, k));
  }, [masteries, liste, zuschlag, benommen, spell.school, spell.cost, spell.name, spell.castTime]);
}

/** Kleine Marke „⏱ 9 Ticks“; Aufschlüsselung im Tooltip */
export const TickMarke: React.FC<{ kosten: TickKosten | null; testid?: string; className?: string }> = ({ kosten, testid, className }) => {
  if (!kosten) return null;
  const haupt = kosten.gesamt !== null ? `${nTicks(kosten.gesamt)}` : `${kosten.sonst} + ${kosten.schritte.map((s) => s.ticks).join(' + ')} Ticks`;
  return (
    <span data-testid={testid} title={`${tickText(kosten)} (${kosten.quelle})`}
      className={`inline-flex items-center gap-1 rounded-knopf border border-rahmen bg-flaeche px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-schrift whitespace-nowrap ${className ?? ''}`}>
      <Clock size={11} className="text-leise shrink-0" aria-hidden="true" />
      {haupt}
    </span>
  );
};

/** Zeile „Dauer: 7 + 4 = 11 Ticks (Bereitmachen 7, Fernkampfangriff 3 + Tick-Zuschlag 1)“ */
export const TickZeile: React.FC<{ kosten: TickKosten | null; testid?: string; titel?: string }> = ({ kosten, testid, titel = 'Dauer' }) => {
  if (!kosten) return null;
  const teile = kosten.schritte.map((s) => `${s.name}: ${s.teile.join(' + ')}${s.teile.length > 1 ? ` = ${s.ticks}` : ''}`);
  return (
    <span data-testid={testid} title={kosten.quelle} className="inline-flex items-center gap-1 flex-wrap">
      <Clock size={12} className="text-leise shrink-0" aria-hidden="true" />
      <span>{titel}: <strong className="text-schrift tabular-nums">{kosten.gesamt !== null ? nTicks(kosten.gesamt) : `${kosten.sonst} + ${kosten.schritte.map((s) => s.ticks).join(' + ')} Ticks`}</strong></span>
      {(kosten.schritte.length > 1 || kosten.schritte[0]?.teile.length > 1) && <span className="text-leise">({teile.join('; ')})</span>}
      {kosten.varianten?.map((v) => (
        <span key={v.text} className="basis-full text-leise pl-4" data-testid={testid ? `${testid}-variante` : undefined}>{v.text}: <strong className="text-schrift tabular-nums">{nTicks(v.gesamt)}</strong></span>
      ))}
    </span>
  );
};

/** Marke mit den Ticks eines Zaubers des Helden (für Zauberlisten) */
export const ZauberTickMarke: React.FC<{ spell: Pick<Spell, 'name' | 'castTime' | 'school' | 'cost'>; testid?: string }> = ({ spell, testid }) => (
  <TickMarke kosten={useZauberTicks(spell)} testid={testid ?? `zauber-ticks-${spell.name}`} />
);
