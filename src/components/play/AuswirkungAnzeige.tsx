/**
 * Auswirkung einer Fertigkeitsprobe nach dem Wurf (GRW S. 106–139): Text der Stufe aus dem Paket und Knöpfe für die festen Folgen
 * (Schaden, Zustand, Folgeprobe, erneuter Versuch mit Malus, Bonus oder Malus merken).
 */
import { nTicks } from '../../regelwerk/tickText';
import React, { useContext, useState } from 'react';
import { Knopf } from '../../fundament';
import { CharacterContext } from '../../context/CharacterContext';
import { usePlaySessionOptional } from '../../context/PlaySessionContext';
import { auswirkung, ergebnisStufe, folgeBetrag, folgeSchwierigkeit, type Folge } from '../../regelwerk/auswirkungen';
import { anwendung, anwendungsFolgen, ergebnisWert, mitAufwand } from '../../regelwerk/anwendungen';
import { meisterschaftsIdsVon } from '../../regelwerk/merkmale';
import { wuerfelAusdruck } from '../../regelwerk/patzer';
import { KAMPFPOSITION_LIEGEND } from '../../regelwerk/zustaende';
import { generateId } from '../../utils/id';
import { DAUER } from './SituativeBoni';

export const AuswirkungAnzeige: React.FC<{
  fertigkeit: string;
  differenz: number;
  eg: number;
  patzer: boolean;
  /** erneuter Versuch: Malus auf den Zusatz-Modifikator und Wurf zurücksetzen */
  onWiederholen?: (malus: number, kumulativ: boolean) => void;
  /** gewählte Anwendung mit eigenem Ablauf (GRW S. 106–139): ihr Text und ihre Folgen statt der allgemeinen */
  anwendungTitel?: string | null;
  /** erweiterte Probe: Fortschritt trägt das Ergebnis der Probenart ein */
  erweitert?: boolean;
  /** Faktor für Geld und Bonus nach dem Aufwand (Darbietung) */
  aufwandFaktor?: number;
  /** Ersatzwerte für Ergebnisse durch eine Meisterschaft (Schwarzmarkt) */
  ergebnisErsatz?: { basis: number; je_eg: number } | null;
  /** bevor eine Folgeprobe dieses Fenster ersetzt */
  vorFolgeprobe?: () => void;
}> = ({ fertigkeit, differenz, eg, patzer, onWiederholen, anwendungTitel, erweitert, aufwandFaktor = 1, ergebnisErsatz, vorFolgeprobe }) => {
  const ctx = useContext(CharacterContext);
  const session = usePlaySessionOptional();
  const [erledigt, setErledigt] = useState<Set<number>>(new Set());
  const [gewuerfelt, setGewuerfelt] = useState<Record<number, number>>({});
  const stufe = ergebnisStufe(differenz, eg, patzer);
  const aw = anwendung(fertigkeit, anwendungTitel, undefined, ctx ? meisterschaftsIdsVon(ctx.state.masteries ?? {}) : []);
  const awText = aw?.texte[stufe];
  const awFolgen = aw ? anwendungsFolgen(fertigkeit, aw, stufe) : [];
  const allgemein = auswirkung(fertigkeit, stufe);
  // Anwendung mit Text oder Folgen für diese Stufe ersetzt die allgemeine Auswirkung; sonst gilt diese (nicht bei erweiterten Proben)
  const a = aw && (awText || awFolgen.length)
    ? { text: awText ?? (aw.meisterschaft ? '' : allgemein?.text ?? ''), folgen: awFolgen.filter((f) => f.art !== 'fortschritt'), quelle: `${aw.titel}, ${aw.quelle}` }
    : erweitert || aw?.aus ? null : allgemein;
  if (!a) return null;
  const fertig = (i: number) => setErledigt((s) => new Set(s).add(i));
  const log = (titel: string, text: string) => ({ category: 'roll' as const, title: titel, description: `${text} (${a.quelle})` });

  const knopf = (f: Folge, i: number): React.ReactNode => {
    if (!session || !ctx) return null;
    const aus = erledigt.has(i);
    switch (f.art) {
      case 'schaden': {
        const text = f.wuerfel ? f.wuerfel : `${folgeBetrag(f, eg)}`;
        if (!f.wuerfel && folgeBetrag(f, eg) <= 0) return null;
        return <Knopf eng art="gefahr" className="text-xs" disabled={aus} data-testid="auswirkung-schaden" onClick={() => {
          const n = f.wuerfel ? wuerfelAusdruck(f.wuerfel) : folgeBetrag(f, eg);
          session.logAndDispatch({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: f.schadensart === 'betaeubung' ? 'exhausted' : 'consumed', amount: n, maxLP: ctx.calc.maxLP } },
            { ...log(`${fertigkeit}: ${stufe.toLowerCase()}`, `${text}${f.wuerfel ? ` = ${n}` : ''} ${f.schadensart === 'betaeubung' ? 'Betäubungsschaden' : 'Schaden'}`), category: 'damage', badge: { text: `−${n} LP`, variant: 'danger' } });
          fertig(i);
        }}>{text} {f.schadensart === 'betaeubung' ? 'Betäubungsschaden' : 'Schaden'} anwenden</Knopf>;
      }
      case 'zustand': {
        // Stufe, ggf. + 1 je negativem EG (Gewaltmarsch, GRW S. 151)
        const zStufe = f.je_negativem_eg ? (f.stufe ?? 1) + f.je_negativem_eg * Math.abs(Math.min(0, eg)) : f.stufe;
        return <Knopf eng art="gefahr" className="text-xs" disabled={aus} data-testid="auswirkung-zustand" onClick={() => {
          const key = f.zustand === 'liegend' ? KAMPFPOSITION_LIEGEND : f.zustandName!;
          session.logAndDispatch({ type: 'PLAY_ADD_CONDITION', payload: { id: generateId(), key, level: zStufe, note: `${fertigkeit}: ${stufe.toLowerCase()}${f.rast_tage ? ', durch Reisen: 1 Tag Rast je Stufe' : ''}`, ...(f.rast_tage ? { rastTage: true } : {}) } },
            { ...log(`${fertigkeit}: ${stufe.toLowerCase()}`, `${key}${zStufe ? ` ${zStufe}` : ''}`), category: 'condition' });
          fertig(i);
        }}>{f.zustand === 'liegend' ? 'Liegend' : f.zustandName}{zStufe ? ` ${zStufe}` : ''} anwenden{f.rast_tage ? ' (Reise)' : ''}</Knopf>;
      }
      case 'folgeprobe': {
        const sw = folgeSchwierigkeit(f, eg);
        return f.folgeFertigkeit ? <Knopf eng className="text-xs" data-testid="auswirkung-folgeprobe" onClick={() => { vorFolgeprobe?.(); session.openFolgeprobe(f.folgeFertigkeit!, sw); }}>
          {f.folgeFertigkeit} gegen {sw}{f.einmalig ? ' (einmal)' : ''}</Knopf> : null;
      }
      case 'wiederholung':
        return onWiederholen ? <Knopf eng className="text-xs" data-testid="auswirkung-wiederholen" onClick={() => onWiederholen(f.malus ?? 0, !!f.kumulativ)}>
          Erneut versuchen ({f.malus}{f.kumulativ ? ', kumulativ' : ''}{f.warten_ticks ? `, nach ${nTicks(f.warten_ticks)}` : ''})</Knopf> : null;
      case 'bonus': {
        const roh = f.je_negativem_eg ? folgeBetrag(f, eg) : (f.wert ?? 0);
        const wert = f.mit_aufwand ? mitAufwand(roh, aufwandFaktor) : roh;
        if (!wert) return null;
        const fs = f.bonusFertigkeiten ?? [];
        return <Knopf eng art={wert > 0 ? 'erholung' : 'gefahr'} className="text-xs" disabled={aus} data-testid="auswirkung-bonus" onClick={() => {
          ctx.dispatch({ type: 'PLAY_FELDER', payload: { vorgemerkteBoni: [...(ctx.state.playState.vorgemerkteBoni ?? []),
            { id: generateId(), quelle: `${fertigkeit} ${stufe.toLowerCase()}`, wert, dauer: f.dauer ?? 'einmalig', fertigkeiten: fs, bedingung: f.bedingung }] } });
          fertig(i);
        }}>{wert > 0 ? `+${wert}` : wert} merken ({fs.length ? fs.join(', ') : 'passende Probe'}; {DAUER[f.dauer ?? 'einmalig']})</Knopf>;
      }
      case 'ergebnis': {
        if (f.wuerfel) {
          // Würfel je EG (Darbietung: W10 Kupfermünzen pro Erfolgsgrad), mit Aufwandsfaktor kaufmännisch gerundet
          const n = Math.max(0, eg) * (f.je_eg ?? 1);
          if (!n) return null;
          const ausdruck = `${n}${f.wuerfel}`;
          const fk = (f.mit_aufwand ? aufwandFaktor : 1) * (f.faktor ?? 1);
          const g = gewuerfelt[i];
          return g !== undefined
            ? <span className="font-bold" data-testid="auswirkung-ergebnis">{f.text}: {g} {f.einheit} ({ausdruck}{fk !== 1 ? ` ×${String(fk).replace('.', ',')}` : ''})</span>
            : <Knopf eng className="text-xs" data-testid="auswirkung-ergebnis-wurf" onClick={() => {
              const w = wuerfelAusdruck(ausdruck);
              setGewuerfelt((s) => ({ ...s, [i]: fk !== 1 ? mitAufwand(w, fk) : w }));
            }}>{f.text}: {ausdruck} {f.einheit} würfeln</Knopf>;
        }
        if (f.alles) return <span className="font-bold" data-testid="auswirkung-ergebnis">{f.text}: {f.einheit}</span>;
        const fe = f.meisterschaft_ersatz && ergebnisErsatz ? { ...f, basis: ergebnisErsatz.basis, je_eg: ergebnisErsatz.je_eg } : f;
        const w = f.mit_aufwand ? mitAufwand(ergebnisWert(fe, eg), aufwandFaktor) : ergebnisWert(fe, eg);
        const anzeige = <span className="font-bold" data-testid="auswirkung-ergebnis">{f.text}: {f.ueberrascht && w > 0 ? '+' : ''}{String(w).replace('.', ',')} {f.einheit}</span>;
        if (!f.ueberrascht) return anzeige;
        const gemerkt = !!ctx.state.playState.ueberrascht;
        return <span className="flex flex-wrap items-center gap-2">{anzeige}
          <Knopf eng className="text-xs" disabled={gemerkt} data-testid="auswirkung-ueberrascht" onClick={() => ctx.dispatch({ type: 'PLAY_FELDER', payload: { ueberrascht: true } })}>
            {gemerkt ? 'Für den Initiativwurf gemerkt' : 'Für den Initiativwurf merken'}</Knopf></span>;
      }
      default: return null;
    }
  };

  const gelingt = a.folgen.some((f) => f.art === 'gilt_als_gelungen');
  return (
    <div className="mt-2 rounded-knopf border border-rahmen bg-erhoeht px-3 py-2 text-xs text-schrift space-y-1.5" data-testid="auswirkung">
      <div><span className="font-bold">{stufe}:</span> {a.text} <span className="text-leise">({a.quelle})</span></div>
      {gelingt && <div className="font-bold" data-testid="auswirkung-gelingt">Das Vorhaben gelingt trotzdem.</div>}
      <div className="flex flex-wrap gap-1.5">{a.folgen.map((f, i) => <React.Fragment key={i}>{knopf(f, i)}</React.Fragment>)}</div>
    </div>
  );
};
