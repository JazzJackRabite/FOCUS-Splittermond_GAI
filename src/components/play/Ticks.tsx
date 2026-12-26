/**
 * Anzeige der Tick-Kosten (Stand 105): was eine Handlung kostet, damit der Spieler es der Spielleitung ansagen kann.
 * Steht eine Figur auf dem Spielbrett für den Helden, rückt sie um diese Ticks weiter (FigurBewegen.tsx); sonst führt die Tickleiste
 * die Spielleitung. Regeln aus dem Paket (regelwerk/tickkosten.ts).
 */
import { nTicks } from '../../regelwerk/tickText';
import React, { useContext, useMemo } from 'react';
import { Clock } from 'lucide-react';
import { handlungen, handlungFuer, meisterschaftsAktionen, tickAenderungen, tickregeln, tickText, zauberTicks, zustandsTicks, type TickKontext, type TickKosten } from '../../regelwerk/tickkosten';
import { CharacterContext } from '../../context/CharacterContext';
import { aktiverKatalog } from '../../regelwerk/bruecke';
import { zauberAnpassungen, zauberdauerAnpassen, zauberTypen } from '../../regelwerk/wirkungen';
import { parseFocusCost } from '../../utils/magicRules';
import { zauberEgRegeln } from '../../regelwerk/zauberEg';
import { schildstoss } from '../../regelwerk/spieltisch';
import { sonderlagen } from '../../regelwerk/kampflage';
import { regelIdsErmitteln } from '../../regelwerk/ids';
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

/** Übersicht aller Handlungen im Kampf mit ihren Ticks (Tick-Zuschlag, Benommen und Meisterschaften eingerechnet, wo sie gelten) */
export const HandlungenKarte: React.FC<{ kontext?: TickKontext }> = ({ kontext }) => {
  const eigen = useTickKontext();
  const kx = kontext ?? eigen;
  const ctx = useContext(CharacterContext);
  const r = tickregeln();
  const l = handlungen();
  // Schildstoß: WGS wie mit der falschen Hand, außer mit den Meisterschaften aus dem Paket (GRW S. 161)
  const ss = schildstoss();
  const ssAufschlag = useMemo(() => {
    const k = aktiverKatalog();
    if (!ss?.falscheHand || !k) return 0;
    const ids = ctx?.state ? Object.values(regelIdsErmitteln(k, ctx.state).meisterschaften) : [];
    return ss.ohneFalscheHandMit.some((m) => ids.includes(m)) ? 0 : (sonderlagen(k).falscheHand?.wgs ?? 0);
  }, [ss, ctx?.state]);
  if (!r || !l.length) return null;
  const gruppen = [...new Set(l.map((h) => h.gruppenName))];
  return (
    <details className="bg-flaeche rounded-karte border border-rahmen p-4 group" data-testid="handlungen-karte">
      <summary className="cursor-pointer select-none flex flex-wrap items-center gap-x-2 font-bold text-[15px] fantasy-font text-gold-hell">
        <Clock size={16} className="text-gold" aria-hidden="true" /> Handlungen im Kampf: Ticks
        <span className="ml-auto text-xs font-text font-normal tracking-normal text-leise">Kosten zum Ansagen an die Spielleitung</span>
      </summary>
      <div className="mt-3 space-y-3 text-xs">
        {(kx.zuschlag > 0 || kx.benommen > 0) && (
          <p className="text-leise" data-testid="handlungen-zuschlag">
            {kx.zuschlag > 0 && <>Tick-Zuschlag deiner Ausrüstung (+{kx.zuschlag}) ist eingerechnet bei: {[...r.zuschlagArten, ...r.zuschlagHandlungen].join(', ')} ({r.zuschlagQuelle}). </>}
            {kx.benommen > 0 && <>Benommen: jede Handlung dauert {kx.benommen} {kx.benommen === 1 ? 'Tick' : 'Ticks'} länger.</>}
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
                    const f0 = handlungFuer(h, kx, r);
                    const istSchildstoss = !!ss && h.gruppe === 'nahkampf' && h.ticks === ss.ticks && ssAufschlag > 0 && f0.ticks !== null;
                    const f = istSchildstoss ? { ...f0, ticks: f0.ticks! + ssAufschlag, text: nTicks(f0.ticks! + ssAufschlag), teile: [...f0.teile, `falsche Hand ${ssAufschlag}`] } : f0;
                    return (
                      <li key={h.name} data-testid={`handlung-${h.name}`}>
                        <div className="flex justify-between gap-2">
                          <span className="min-w-0">{h.name} <span className="text-leise">· {f.art}</span></span>
                          <span className="tabular-nums font-bold text-schrift shrink-0 text-right" title={f.teile.length ? [h.ticks !== null ? `${h.ticks}` : h.text, ...f.teile].join(' + ') : undefined}>{f.text}</span>
                        </div>
                        {f.hinweise.map((t) => <div key={t} className="text-leise pl-2" data-testid={`handlung-hinweis-${h.name}`}>{t}</div>)}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
        {(() => {
          const ma = meisterschaftsAktionen(kx);
          if (!ma.length) return null;
          return (
            <div className="bg-erhoeht border border-rahmen rounded-knopf p-2" data-testid="handlungen-meisterschaften">
              <div className="font-bold text-schrift mb-1">Aus deinen Meisterschaften</div>
              <ul className="space-y-0.5">
                {ma.map((h) => {
                  const f = handlungFuer(h, kx, r);
                  return (
                    <li key={`${h.quelle}-${h.name}`} className="flex justify-between gap-2" data-testid={`meisterschaft-aktion-${h.name}`}>
                      <span className="min-w-0">{h.name} <span className="text-leise">· {[h.art, h.quelle !== h.name ? h.quelle : ''].filter(Boolean).join(', ')}</span></span>
                      <span className="tabular-nums font-bold text-schrift shrink-0" title={f.teile.length ? [String(h.ticks), ...f.teile].join(' + ') : undefined}>{f.text}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })()}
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
