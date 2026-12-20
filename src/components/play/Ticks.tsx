/**
 * Anzeige der Tick-Kosten (Stand 105): was eine Handlung kostet, damit der Spieler es der Spielleitung ansagen kann.
 * Die Tickleiste selbst führt die Spielleitung. Regeln aus dem Paket (regelwerk/tickkosten.ts).
 */
import React, { useContext, useMemo } from 'react';
import { Clock } from 'lucide-react';
import { handlungen, handlungsTicks, tickregeln, tickText, zauberTicks, zuschlagGilt, type TickKosten } from '../../regelwerk/tickkosten';
import { CharacterContext } from '../../context/CharacterContext';
import { aktiverKatalog } from '../../regelwerk/bruecke';
import { zauberAnpassungen, zauberdauerAnpassen, zauberTypen } from '../../regelwerk/wirkungen';
import { parseFocusCost } from '../../utils/magicRules';
import { zauberEgRegeln } from '../../regelwerk/zauberEg';
import type { Spell } from '../../types';

/**
 * Ticks eines Zaubers des Helden für Listen: Zauberdauer und Auslösen mit den Anpassungen, die laut Paket immer gelten
 * (wie im Zauberdialog vorausgewählt), und dem Tick-Zuschlag der Ausrüstung. Lagen und EG kommen erst im Dialog dazu.
 */
export function useZauberTicks(spell: Pick<Spell, 'name' | 'castTime' | 'school' | 'cost'>): TickKosten | null {
  const ctx = useContext(CharacterContext);
  const liste = ctx?.calc?.wirkungen?.liste;
  const zuschlag = ctx?.calc?.gearTickModifier ?? 0;
  return useMemo(() => {
    const k = aktiverKatalog();
    const immer = k && liste ? zauberAnpassungen(k, liste, spell.school, parseFocusCost(spell.cost).isChanneled, zauberTypen(k, spell.name)).filter((a) => a.immer && a.art !== 'hinweis') : [];
    const dauer = zauberdauerAnpassen(spell.castTime, immer.flatMap((a) => (a.dauer ? [a.dauer] : [])));
    const r = tickregeln(k);
    const ausl = immer.reduce((n, a) => n + (a.ausloesung ?? 0), 0);
    return zauberTicks(dauer, zuschlag, r?.ausloesen != null && ausl ? Math.max(zauberEgRegeln().ausloesezeit.minimum ?? 1, r.ausloesen + ausl) : undefined, k);
  }, [liste, zuschlag, spell.school, spell.cost, spell.name, spell.castTime]);
}

/** Kleine Marke „⏱ 9 Ticks“; Aufschlüsselung im Tooltip */
export const TickMarke: React.FC<{ kosten: TickKosten | null; testid?: string; className?: string }> = ({ kosten, testid, className }) => {
  if (!kosten) return null;
  const haupt = kosten.gesamt !== null ? `${kosten.gesamt} ${kosten.gesamt === 1 ? 'Tick' : 'Ticks'}` : `${kosten.sonst} + ${kosten.schritte.map((s) => s.ticks).join(' + ')} Ticks`;
  return (
    <span data-testid={testid} title={`${tickText(kosten)} (${kosten.quelle})`}
      className={`inline-flex items-center gap-1 rounded-knopf border border-rahmen bg-flaeche px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-schrift whitespace-nowrap ${className ?? ''}`}>
      <Clock size={11} className="text-gold shrink-0" aria-hidden="true" />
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
      <Clock size={12} className="text-gold shrink-0" aria-hidden="true" />
      <span>{titel}: <strong className="text-schrift tabular-nums">{kosten.gesamt !== null ? `${kosten.gesamt} Ticks` : `${kosten.sonst} + ${kosten.schritte.map((s) => s.ticks).join(' + ')} Ticks`}</strong></span>
      {(kosten.schritte.length > 1 || kosten.schritte[0]?.teile.length > 1) && <span className="text-leise">({teile.join('; ')})</span>}
    </span>
  );
};

/** Übersicht aller Handlungen im Kampf mit ihren Ticks (Tick-Zuschlag eingerechnet, wo er gilt) */
export const HandlungenKarte: React.FC<{ zuschlag: number }> = ({ zuschlag }) => {
  const r = tickregeln();
  const l = handlungen();
  if (!r || !l.length) return null;
  const gruppen = [...new Set(l.map((h) => h.gruppenName))];
  return (
    <details className="bg-flaeche rounded-karte border border-rahmen p-4 group" data-testid="handlungen-karte">
      <summary className="cursor-pointer select-none flex items-center gap-2 font-bold text-[15px] fantasy-font text-gold-hell">
        <Clock size={16} className="text-gold" aria-hidden="true" /> Handlungen im Kampf: Ticks
        <span className="ml-auto text-xs font-sans font-medium text-leise">der Spielleitung ansagen</span>
      </summary>
      <div className="mt-3 space-y-3 text-xs">
        {zuschlag > 0 && (
          <p className="text-leise" data-testid="handlungen-zuschlag">
            Tick-Zuschlag deiner Ausrüstung (+{zuschlag}) ist eingerechnet bei: {[...r.zuschlagArten, ...r.zuschlagHandlungen].join(', ')} ({r.zuschlagQuelle}).
          </p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {gruppen.map((g) => {
            const zeilen = l.filter((h) => h.gruppenName === g);
            return (
              <div key={g} className="bg-erhoeht border border-rahmen rounded-knopf p-2">
                <div className="font-bold text-schrift mb-1" title={zeilen[0].quelle}>{g}</div>
                <ul className="space-y-0.5">
                  {zeilen.map((h) => {
                    const t = handlungsTicks(h, zuschlag, r);
                    const z = zuschlag > 0 && zuschlagGilt(h, r);
                    return (
                      <li key={h.name} className="flex justify-between gap-2" data-testid={`handlung-${h.name}`}>
                        <span className="min-w-0">{h.name} <span className="text-leise">· {h.art}</span></span>
                        <span className="tabular-nums font-bold text-schrift shrink-0 text-right" title={z ? `${h.ticks} + Tick-Zuschlag ${zuschlag}` : undefined}>
                          {t !== null ? `${t} Ticks` : z ? `${h.text} + ${zuschlag}` : h.text}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
        {r.sonstiges && (
          <p className="text-leise" data-testid="handlungen-sonstiges" title={r.sonstiges.quelle}>
            Sonstiges (Fertigkeit einsetzen, Tür öffnen …): {r.sonstiges.art}, die Dauer legt die Spielleitung fest. Probe bei sofortigen Aktionen {r.sonstiges.probeSofortig}, bei kontinuierlichen {r.sonstiges.probeKontinuierlich}.
          </p>
        )}
      </div>
    </details>
  );
};

/** Marke mit den Ticks eines Zaubers des Helden (für Zauberlisten) */
export const ZauberTickMarke: React.FC<{ spell: Pick<Spell, 'name' | 'castTime' | 'school' | 'cost'>; testid?: string }> = ({ spell, testid }) => (
  <TickMarke kosten={useZauberTicks(spell)} testid={testid ?? `zauber-ticks-${spell.name}`} />
);
