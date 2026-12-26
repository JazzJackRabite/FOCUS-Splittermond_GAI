/**
 * Ergebnisse der Aktiven Abwehr (GRW S. 138; Werte aus dem Paket, `regelwerk/spieltisch.ts`): knapp misslungen +1 mit
 * Betäubungsschaden, herausragend 1 Tick weniger, verheerend je Fertigkeit (Sturz, Malus bis Tagesende, Patzertabelle,
 * Erschöpft bis zur Ruhephase).
 */
import React, { useContext, useMemo, useState } from 'react';
import { Knopf } from '../../fundament';
import { CharacterContext } from '../../context/CharacterContext';
import { usePlaySessionOptional } from '../../context/PlaySessionContext';
import { abwehrFolgen } from '../../regelwerk/spieltisch';
import { istVerheerend, kampfPatzertabelle, wuerfelAusdruck, type PatzerErgebnis } from '../../regelwerk/patzer';
import { probenregeln } from '../../regelwerk/proben';
import { nTicks } from '../../regelwerk/tickText';
import { KAMPFPOSITION_LIEGEND } from '../../regelwerk/zustaende';
import type { AbwehrAnzeige } from '../../regelwerk/abwehr';
import { generateId } from '../../utils/id';
import { PatzerWurf } from './PatzerWurf';

export type AbwehrStufe = 'verheerend' | 'misslungen' | 'knapp' | 'gelungen' | 'herausragend';

/** Einstufung einer Aktiven Abwehr nach dem Ergebnis der Probe */
export function abwehrStufe(differenz: number, eg: number, patzer: boolean): AbwehrStufe {
  const gelungen = differenz >= 0 && !patzer;
  if (gelungen) return eg >= (probenregeln().stufen[0]?.egMin ?? Infinity) ? 'herausragend' : 'gelungen';
  if (istVerheerend(eg, patzer)) return 'verheerend';
  return eg === 0 ? 'knapp' : 'misslungen';
}

/** Zusätzliche Erhöhung des Widerstands bei knapp misslungener Abwehr (0 sonst) */
export function knappBonus(stufe: AbwehrStufe): number {
  return stufe === 'knapp' ? (abwehrFolgen()?.knappMisslungen?.bonus ?? 0) : 0;
}

/** Dauer der Reaktion. Herausragend: höchstens die Ticks aus dem Paket; Benommen kommt danach dazu (GRW S. 168) */
export function abwehrDauer(abwehr: AbwehrAnzeige, stufe: AbwehrStufe): number | null {
  const f = abwehrFolgen();
  if (!abwehr.ticks || !f) return null;
  return (stufe === 'herausragend' ? Math.min(abwehr.ticks.wert, f.herausragendTicks) : abwehr.ticks.wert) + (abwehr.ticks.zusatz ?? 0);
}

export const AbwehrFolgen: React.FC<{ abwehr: AbwehrAnzeige; stufe: AbwehrStufe;
  /** Ergebnis der Patzertabelle, für die Ticks der Figur auf dem Spielbrett */ onPatzer?: (p: PatzerErgebnis) => void; mitFigur?: boolean }> = ({ abwehr, stufe, onPatzer, mitFigur }) => {
  const ctx = useContext(CharacterContext);
  const session = usePlaySessionOptional();
  const f = abwehrFolgen();
  const [erledigt, setErledigt] = useState(false);
  const [patzer, setPatzer] = useState<PatzerErgebnis | null>(null);
  const tabelle = useMemo(() => kampfPatzertabelle(), []);
  if (!f || !ctx || abwehr.widerstand === 'Schaden') return null;
  const maxLP = ctx.calc.maxLP;
  const ps = ctx.state.playState;
  const log = (titel: string, text: string, badge?: string) => ({ category: 'damage' as const, title: titel, description: `${text} (${f.quelle})`, badge: badge ? { text: badge, variant: 'danger' as const } : undefined });
  const gespart = abwehr.ticks && stufe === 'herausragend' ? Math.max(0, abwehr.ticks.wert - f.herausragendTicks) : 0;
  const ticks = abwehrDauer(abwehr, stufe);

  const v = stufe === 'verheerend' ? (abwehr.nahkampf ? f.verheerend.nahkampf : f.verheerend[abwehr.fertigkeit ?? '']) : undefined;
  const anwenden = () => {
    if (!session || !v) return;
    if (v.schaden) {
      const n = wuerfelAusdruck(v.schaden);
      session.logAndDispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', amount: n, maxLP } }, log('Aktive Abwehr verheerend', `${v.schaden} = ${n} Schaden${v.zustand ? `, ${v.zustand}` : ''}`, `−${n} LP`));
      if (v.zustand === 'liegend') ctx.dispatch({ type: 'PLAY_ADD_CONDITION', payload: { id: generateId(), key: KAMPFPOSITION_LIEGEND, note: 'Aktive Abwehr verheerend' } });
    } else if (v.malusAlleProben) {
      session.logAndDispatch({ type: 'PLAY_FELDER', payload: { tagesmali: [...(ps.tagesmali ?? []), { id: generateId(), quelle: `${abwehr.fertigkeit} verheerend`, wert: v.malusAlleProben }] } },
        log('Aktive Abwehr verheerend', `${v.malusAlleProben} auf alle Proben bis Tagesende`));
    } else if (v.zustand) {
      session.logAndDispatch({ type: 'PLAY_ADD_CONDITION', payload: { id: generateId(), key: v.zustand, level: v.stufe, note: 'Aktive Abwehr verheerend, bis zur Ruhephase', bisRuhephase: v.bis === 'ruhephase' } },
        log('Aktive Abwehr verheerend', `${v.zustand}${v.stufe ? ` ${v.stufe}` : ''} bis zur Ruhephase`));
    }
    setErledigt(true);
  };
  const knapp = () => {
    if (!session || !f.knappMisslungen) return;
    const n = wuerfelAusdruck(f.knappMisslungen.betaeubung);
    session.logAndDispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'exhausted', amount: n, maxLP } }, log('Aktive Abwehr knapp misslungen', `+${f.knappMisslungen.bonus} auf den Widerstand, ${f.knappMisslungen.betaeubung} = ${n} Betäubungsschaden`, `−${n} LP`));
    setErledigt(true);
  };

  return (
    <div className="mt-1 text-xs font-medium space-y-1" data-testid="abwehr-folgen">
      {ticks !== null && <div className="text-leise" data-testid="abwehr-ticks">Dauer: {nTicks(ticks)}{gespart > 0 ? ` (herausragend: ${gespart} ${gespart === 1 ? 'Tick' : 'Ticks'} gespart)` : ''}{abwehr.ticks && abwehr.ticks.quelle !== f.quelle ? ` (${abwehr.ticks.quelle})` : ''}</div>}
      {abwehr.sr && (stufe === 'gelungen' || stufe === 'herausragend') && <div data-testid="abwehr-sr" title={abwehr.sr.quelle}>{abwehr.sr.name}: SR +{abwehr.sr.wert} gegen diesen Angriff (im Schadensdialog anklicken)</div>}
      {stufe === 'knapp' && f.knappMisslungen && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span>Knapp misslungen: +{f.knappMisslungen.bonus}, aber {f.knappMisslungen.betaeubung} Betäubungsschaden.</span>
          {session && <Knopf eng art="gefahr" className="text-xs" data-testid="abwehr-knapp-knopf" disabled={erledigt} onClick={knapp}>Betäubungsschaden würfeln</Knopf>}
        </div>
      )}
      {stufe === 'verheerend' && v && (
        <div className="space-y-1">
          <span className="block">Verheerend: {v.patzertabelle ? 'auf der Patzertabelle würfeln' : v.schaden ? `${v.schaden} Schaden${v.zustand ? `, ${v.zustand}` : ''}` : v.malusAlleProben ? `${v.malusAlleProben} auf alle Proben bis Tagesende` : `${v.zustand} ${v.stufe ?? ''} bis zur Ruhephase`}.</span>
          {v.patzertabelle && tabelle
            ? <>
                <PatzerWurf tabelle={tabelle} titel="Patzertabelle im Kampf" ergebnis={patzer} onErgebnis={(p) => { setPatzer(p); onPatzer?.(p); }} mitFigur={mitFigur} />
                {patzer && session && <Knopf eng art="gefahr" className="text-xs" data-testid="abwehr-patzer-anwenden" disabled={erledigt} onClick={() => { session.patzerAnwenden(patzer); setErledigt(true); }}>Folgen anwenden</Knopf>}
              </>
            : session && <Knopf eng art="gefahr" className="text-xs" data-testid="abwehr-verheerend-knopf" disabled={erledigt} onClick={anwenden}>Folgen anwenden</Knopf>}
        </div>
      )}
    </div>
  );
};
