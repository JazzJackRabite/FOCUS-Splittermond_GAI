/*
 * Heilkunde im Heildialog (GRW S. 139–140): Schaden versorgen oder Blutend, Sterbend, Verwundet behandeln.
 * Schwierigkeit, Folgen und Tagesgrenzen kommen aus regelwerk/heilkunde.ts (Paket).
 */
import React, { useContext, useMemo, useState } from 'react';
import { CharacterContext } from '../../context/CharacterContext';
import { andereWesenEntfaellt, gelernteMeisterschaften, heilerWerte } from '../../regelwerk/meisterschaftswerte';
import { Knopf, Wahlknopf } from '../../fundament';
import type { StatusCondition } from '../../types';
import type { ProbenErgebnis } from '../../regelwerk/proben';
import { wuerfelAusdruck } from '../../regelwerk/patzer';
import {
  behandelbareZustaende, heilkundeFolge, heilkundeRegeln, istSterbend, schadenSchwierigkeit, schadenVersorgt, zustandBehandelt, zustandSchwierigkeit,
  type AndereWesen,
} from '../../regelwerk/heilkunde';
import { Probe } from './AussenSchaden';

export interface HeilkundeAnwendung {
  art: 'schaden' | 'zustand';
  /** behandelter Zustand (ID des Zustands im Charakter) */
  zustand?: StatusCondition;
  /** neue Stufe des Zustands (0 = aufgehoben) */
  stufeNeu?: number;
  /** Schaden für den Patienten bei Misslingen */
  schaden: number;
  /** zählt für die erlaubten Proben pro Tag */
  zaehlt: boolean;
  ruhephaseBonus?: number;
  /** Heilung fördern: Lebenspunkte zusätzlich in der nächsten Ruhephase (einmal je Ruhephase) */
  foerdern?: number;
  /** Lebenspunkte sofort (herausragend; Sterbend ohne Lebenspunkte: 1) */
  lpSofort?: number;
  text: string;
}

export const HeilkundeProbe: React.FC<{
  conditions: StatusCondition[];
  /** Wundabzug der aktuellen Gesundheitsstufe (negativ) */
  wundabzug: number;
  /** keine Lebenspunkte mehr (alle Stufen verloren) */
  ohneLp: boolean;
  meisterschaften: string[];
  verbraucht: { schaden?: boolean; zustaende?: string[] };
  /** Patient ist kein Wesen der fünf Spielerrassen (Begleiter): seine Typen, z. B. „Tier“ */
  anderesWesen?: string[];
  /** Zustände mit bestehender Ursache (Gift, Krankheit): Zustands-ID → Ursache */
  mitUrsache?: Record<string, string>;
  onAnwenden: (a: HeilkundeAnwendung) => void;
}> = ({ conditions, wundabzug, ohneLp, meisterschaften, verbraucht, anderesWesen, mitUrsache = {}, onAnwenden }) => {
  const r = heilkundeRegeln();
  const behandelbar = useMemo(() => behandelbareZustaende(), []);
  const zustaende = conditions.filter((c) => behandelbar.some((b) => b.name === c.key));
  const [ziel, setZiel] = useState<string>('schaden');
  // Meisterschaften des Heilers: weniger Schaden bei Misslingen, mehr Heilung in der Ruhephase, Zuschlag für andere Wesen entfällt
  const held = useContext(CharacterContext);
  const heiler = useMemo(() => heilerWerte(gelernteMeisterschaften(held?.state)), [held?.state?.masteries]);
  const ohneZuschlag = anderesWesen ? heiler.andereWesen.filter((x) => andereWesenEntfaellt({ ...heiler, andereWesen: [x] }, anderesWesen)) : [];
  const [andere, setAndere] = useState<AndereWesen | undefined>(anderesWesen && !ohneZuschlag.length ? 'verbreitet' : undefined);
  const [probe, setProbe] = useState<ProbenErgebnis | null>(null);
  if (!r) return <p className="text-sm text-leise">Heilkunde nicht im Paket.</p>;

  const zustand = zustaende.find((c) => c.id === ziel);
  const zustandsEintrag = zustand ? behandelbar.find((b) => b.name === zustand.key) : undefined;
  const schwierigkeit = ziel === 'schaden' ? schadenSchwierigkeit(wundabzug, andere) : zustandSchwierigkeit(conditions, andere);
  const gesperrt = ziel === 'schaden' ? !!verbraucht.schaden : !!zustand && (verbraucht.zustaende ?? []).includes(zustand.key);
  // Zustand mit bestehender Ursache (z. B. ein wirkendes Gift): erst die Ursache beseitigen (GRW S. 139–140)
  const ursache = zustand && r.zustaende.ursache_sperrt ? mitUrsache[zustand.id] ?? null : null;
  const folgeRoh = probe ? heilkundeFolge(probe) : null;
  const folge = folgeRoh ? { ...folgeRoh, schaden: Math.max(0, folgeRoh.schaden - heiler.schadenWeniger.wert) } : null;
  const foerdern = folge?.gelungen ? heiler.ruhephasePlus.wert : 0;

  const anwenden = () => {
    if (!probe || !folge) return;
    const basis = { schaden: folge.schaden, zaehlt: folge.zaehlt, ...(foerdern ? { foerdern } : {}) };
    if (ziel === 'schaden') {
      const v = schadenVersorgt(probe);
      onAnwenden({ art: 'schaden', ...basis, ...(v ? { ruhephaseBonus: v.ruhephaseBonus, lpSofort: v.lpSofort || undefined } : {}),
        text: v ? `Wunde versorgt: nächste Ruhephase +${v.ruhephaseBonus} LP${v.lpSofort ? `, sofort ${v.lpSofort} LP` : ''}` : folge.schaden ? `Heilung misslungen: ${folge.schaden} Schaden` : folge.zaehlt ? 'Heilung misslungen' : 'Heilung misslungen (zählt nicht)' });
    } else if (zustand && zustandsEintrag) {
      const b = zustandBehandelt(probe, zustandsEintrag.id, meisterschaften);
      const alt = zustand.level ?? 1;
      const neu = b ? Math.max(0, alt - b.stufen) : alt;
      const lpWurf = b?.lpSofort ? wuerfelAusdruck(b.lpSofort) : 0;
      const sterbendLp = b && istSterbend(zustandsEintrag.id) && ohneLp ? r.zustaende.sterbend_ohne_lp : 0;
      onAnwenden({ art: 'zustand', zustand, stufeNeu: b ? neu : undefined, ...basis, lpSofort: (lpWurf + sterbendLp) || undefined,
        text: b ? `${zustand.key} ${alt} → ${neu ? neu : 'aufgehoben'}${lpWurf ? `, sofort ${lpWurf} LP (${b.lpSofort})` : ''}${sterbendLp ? ', 1 LP in der untersten Stufe' : ''}`
          : folge.schaden ? `Behandlung misslungen: ${folge.schaden} Schaden` : folge.zaehlt ? 'Behandlung misslungen' : 'Behandlung misslungen (zählt nicht)' });
    }
    setProbe(null);
  };

  return (
    <div className="bg-seite border border-rahmen rounded-knopf p-3 space-y-2 text-sm" data-testid="heilkunde-probe">
      <div className="text-xs font-bold text-schrift uppercase tracking-wider">2. Heilkunde-Probe ({r.quelle})</div>
      <div className="flex flex-wrap gap-1">
        <Wahlknopf gewaehlt={ziel === 'schaden'} ton="erholung" className="text-xs" data-testid="heilkunde-ziel-schaden" onClick={() => { setZiel('schaden'); setProbe(null); }}>
          Schaden versorgen
        </Wahlknopf>
        {zustaende.map((c) => (
          <Wahlknopf key={c.id} gewaehlt={ziel === c.id} ton="erholung" className="text-xs" data-testid="heilkunde-ziel-zustand" onClick={() => { setZiel(c.id); setProbe(null); }}>
            {c.key} {c.level ?? 1}{c.note ? ` (${c.note})` : ''}
          </Wahlknopf>
        ))}
      </div>
      {anderesWesen && (
        <div className="flex flex-wrap items-center gap-1 text-xs">
          <span className="text-leise">Wesen:</span>
          {(['verbreitet', 'selten'] as AndereWesen[]).map((a) => (
            <Wahlknopf key={a} gewaehlt={andere === a} className="text-xs" onClick={() => setAndere(a)}>{a === 'verbreitet' ? 'weit verbreitet' : 'selten'} (+{r.andereWesen[a]})</Wahlknopf>
          ))}
          {ohneZuschlag.map((x) => (
            <Wahlknopf key={x.quelle} gewaehlt={!andere} className="text-xs" data-testid="heilkunde-ohne-zuschlag" onClick={() => setAndere(undefined)}>{x.typus === 'alle' ? 'kein Zuschlag' : `Typus ${x.typus}: kein Zuschlag`} ({x.quelle})</Wahlknopf>
          ))}
        </div>
      )}
      {gesperrt ? (
        <p className="text-xs text-leise" data-testid="heilkunde-gesperrt">Heute schon behandelt: nur eine Probe pro Tag{ziel === 'schaden' ? ' und Patient' : ' und Zustand'} (neuer Tag oder Ruhephase in „Rast“).</p>
      ) : ursache ? (
        <p className="text-xs text-leise" data-testid="heilkunde-ursache">Ursache „{ursache}“ zuerst beseitigen, dann lässt sich der Zustand heilen.</p>
      ) : schwierigkeit !== null && (
        <>
          <Probe key={ziel} fertigkeit={r.fertigkeit} schwierigkeit={schwierigkeit} onErgebnis={setProbe} testid="heilkunde" />
          {folge && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-leise">
                {folge.gelungen ? (ziel === 'schaden' ? `Ruhephase +${schadenVersorgt(probe!)?.ruhephaseBonus} LP` : 'Zustand sinkt')
                  : folge.schaden ? `${folge.schaden} Schaden für den Patienten` : folge.zaehlt ? 'misslungen, kein Schaden' : 'misslungen, zählt nicht für die Tagesgrenze'}
                {foerdern > 0 && `; nächste Ruhephase dazu +${foerdern} LP (${heiler.ruhephasePlus.quellen.join(', ')})`}
                {folgeRoh && folgeRoh.schaden > 0 && heiler.schadenWeniger.wert > 0 && ` (${heiler.schadenWeniger.quellen.join(', ')}: ${folgeRoh.schaden} − ${heiler.schadenWeniger.wert})`}
              </span>
              <Knopf art="erholung" eng className="text-xs" data-testid="heilkunde-anwenden" onClick={anwenden}>Ergebnis übernehmen</Knopf>
            </div>
          )}
        </>
      )}
    </div>
  );
};
