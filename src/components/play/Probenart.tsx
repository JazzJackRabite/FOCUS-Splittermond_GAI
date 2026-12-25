/**
 * Probenarten im Würfeldialog (GRW S. 17–21): Orientierungswerte der Schwierigkeit, vergleichende Probe,
 * Helfende bei der Zusammenarbeit und erweiterte Probe mit Fortschrittspunkten (auch vergleichend).
 * Alle Zahlen kommen aus dem Paket (regelwerk/proben.ts); ohne Paketwerte fehlt die jeweilige Probenart.
 */
import { anzahl } from '../../utils/worte';
import React, { useContext, useEffect, useState } from 'react';
import { Knopf, Wahlknopf } from '../../fundament';
import { CharacterContext } from '../../context/CharacterContext';
import type { ErweiterteProbe } from '../../types';
import { generateId } from '../../utils/id';
import {
  erfolgsgrade, erweiterteProbeEintragen, erweiterteRegeln, fortschritt, helferBeitrag, schwierigkeitsstufen,
  vergleich, vergleichsRegeln, zusammenarbeitRegeln,
} from '../../regelwerk/proben';
import { anwendung, anwendungsFortschritt, misserfolgErsatz, scheiternMitErsatz } from '../../regelwerk/anwendungen';
import { meisterschaftsIdsVon } from '../../regelwerk/merkmale';
import { ergebnisStufe } from '../../regelwerk/auswirkungen';

export type ProbenArt = 'einfach' | 'vergleichend' | 'helfend' | 'erweitert';

/** wirksame Schwierigkeit: beim Helfen gesenkt, bei der vergleichenden Probe das Ergebnis des Kontrahenten */
export function wirksameSchwierigkeit(art: ProbenArt, s: number | null): number | null {
  if (s === null) return null;
  if (art === 'helfend') return s + (zusammenarbeitRegeln()?.helferSchwierigkeit ?? 0);
  return s;
}

const zahlStr = (n: number) => (n > 0 ? `+${n}` : `${n}`);

function useErweiterte() {
  const ctx = useContext(CharacterContext);
  const liste: ErweiterteProbe[] = ctx?.state?.playState?.erweiterteProben ?? [];
  const setze = (neu: ErweiterteProbe[]) => ctx?.dispatch({ type: 'PLAY_FELDER', payload: { erweiterteProben: neu.length ? neu : undefined } });
  return { liste, setze };
}

interface WahlProps {
  art: ProbenArt;
  setArt: (a: ProbenArt) => void;
  schwierigkeit: number | null;
  setSchwierigkeit: (n: number) => void;
  fertigkeit: string;
  attributsumme?: number;
  vorhabenId: string | null;
  setVorhabenId: (id: string | null) => void;
  /** erweiterte Proben nur für den Helden (Spielzustand des Charakters) */
  mitVorhaben: boolean;
  /** gewählte Anwendung mit eigenem Ablauf und daraus berechnete Fortschrittspunkte */
  anwendungTitel?: string | null;
  zielVorschlag?: number | null;
  /** Zeitraum je Einzelprobe aus der Anwendung (GRW S. 19) */
  zeitraumVorschlag?: string | null;
}

export const ProbenartWahl: React.FC<WahlProps> = ({ art, setArt, schwierigkeit, setSchwierigkeit, fertigkeit, attributsumme, vorhabenId, setVorhabenId, mitVorhaben, anwendungTitel, zielVorschlag, zeitraumVorschlag }) => {
  const stufen = schwierigkeitsstufen();
  const vr = vergleichsRegeln(), zr = zusammenarbeitRegeln(), er = erweiterteRegeln();
  const { liste, setze } = useErweiterte();
  const eigene = liste.filter((p) => p.fertigkeit === fertigkeit && !p.projekt);
  const [ziel, setZiel] = useState('');
  useEffect(() => { if (zielVorschlag) setZiel(String(zielVorschlag)); }, [zielVorschlag]);
  const [zeitraum, setZeitraum] = useState('');
  useEffect(() => { setZeitraum(zeitraumVorschlag ?? ''); }, [zeitraumVorschlag]);
  const arten: { id: ProbenArt; text: string; da: boolean; titel: string }[] = [
    { id: 'einfach', text: 'Einfach', da: true, titel: 'Einzelne Probe gegen die Schwierigkeit' },
    { id: 'vergleichend', text: 'Vergleichend', da: !!vr, titel: 'Vergleichende Probe (GRW S. 20): Ergebnis des Kontrahenten eintragen' },
    { id: 'helfend', text: 'Ich helfe', da: !!zr, titel: `Zusammenarbeit (GRW S. 21): Hilfsprobe mit Schwierigkeit ${zr ? zahlStr(zr.helferSchwierigkeit) : ''}` },
    { id: 'erweitert', text: 'Erweitert', da: !!er && mitVorhaben, titel: 'Erweiterte Probe (GRW S. 19): Fortschrittspunkte sammeln' },
  ];
  const vorhaben = eigene.find((p) => p.id === vorhabenId) ?? null;
  // Apnoe: beim Tauchen so viele Einzelproben mehr wie Punkte in Konstitution (GRW S. 129)
  const ctx = useContext(CharacterContext);
  const plusAttr = anwendungTitel ? anwendung(fertigkeit, anwendungTitel, undefined, meisterschaftsIdsVon(ctx?.state?.masteries ?? {}))?.probe.proben_plus_attribut : undefined;
  const mehrProben = plusAttr ? Number((ctx?.calc?.currentAttributes as Record<string, number> | undefined)?.[plusAttr === 'STÄ' ? 'STA' : plusAttr]) || 0 : 0;
  const anlegen = () => {
    const z = parseInt(ziel, 10);
    if (!(z > 0) || schwierigkeit === null) return;
    const p: ErweiterteProbe = { id: generateId(), fertigkeit, schwierigkeit, zielFp: z, fp: 0, proben: 0, ...(anwendungTitel ? { anwendung: anwendungTitel } : {}), ...(zeitraum.trim() ? { zeitraum: zeitraum.trim() } : {}), ...(er?.hoechstzahlAusAttributen && attributsumme ? { hoechstzahl: attributsumme } : {}) };
    setze([...liste, p]);
    setVorhabenId(p.id);
    setZiel('');
  };
  const aendern = (id: string, f: (p: ErweiterteProbe) => ErweiterteProbe) => setze(liste.map((p) => (p.id === id ? f(p) : p)));

  return (
    <div className="mb-4 space-y-2" data-testid="probenart">
      {stufen.length > 0 && art !== 'vergleichend' && (
        <div className="flex flex-wrap gap-1" title="Orientierungswerte der Schwierigkeit (GRW S. 17); jeder andere Wert ist erlaubt">
          {stufen.map((s) => (
            <Wahlknopf key={s.wert} gewaehlt={schwierigkeit === s.wert} className="text-xs" onClick={() => setSchwierigkeit(s.wert)}>
              {s.wert} {s.name}
            </Wahlknopf>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-1">
        {arten.filter((a) => a.da).map((a) => (
          <Wahlknopf key={a.id} gewaehlt={art === a.id} className="text-xs" title={a.titel} data-testid={`probenart-${a.id}`} onClick={() => setArt(a.id)}>{a.text}</Wahlknopf>
        ))}
      </div>
      {art === 'helfend' && zr && schwierigkeit !== null && (
        <div className="text-xs text-leise">Hilfsprobe gegen {schwierigkeit + zr.helferSchwierigkeit} (Schwierigkeit {schwierigkeit} {zahlStr(zr.helferSchwierigkeit)})</div>
      )}
      {art === 'vergleichend' && vr && (
        <div className="text-xs text-leise">Das Ergebnis des Gegenübers oben unter „Ergebnis Kontrahent“ eintragen. Patzer/Triumph: {zahlStr(-vr.patzerMalus)}/{zahlStr(vr.triumphBonus)} auf das Ergebnis statt EG.</div>
      )}
      {art === 'erweitert' && er && (
        <div className="rounded-knopf border border-rahmen p-2 space-y-2 text-sm">
          {eigene.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {eigene.map((p) => (
                <Wahlknopf key={p.id} gewaehlt={p.id === vorhabenId} className="text-xs" data-testid="erweitert-vorhaben"
                  onClick={() => { setVorhabenId(p.id); setSchwierigkeit(p.schwierigkeit); }}>
                  {p.anwendung ? `${p.anwendung} ` : ''}gg. {p.schwierigkeit}: {p.fp}/{p.zielFp} FP
                </Wahlknopf>
              ))}
            </div>
          )}
          {vorhaben ? (
            <div className="space-y-1" data-testid="erweitert-stand">
              <div className="text-schrift font-bold">
                {vorhaben.fp}/{vorhaben.zielFp} FP · Probe {vorhaben.proben}{vorhaben.hoechstzahl ? `/${vorhaben.hoechstzahl}` : ''}
                {vorhaben.gescheitert ? ' · gescheitert' : vorhaben.fp >= vorhaben.zielFp ? ' · geschafft' : vorhaben.hoechstzahl && vorhaben.proben >= vorhaben.hoechstzahl ? ' · keine Probe mehr' : ''}
              </div>
              {vorhaben.zeitraum && <div className="text-xs text-leise" data-testid="erweitert-zeit">Je Probe {vorhaben.zeitraum}; bisher {vorhaben.proben} × {vorhaben.zeitraum}</div>}
              <label className="flex items-center gap-2 text-xs text-leise" title="Vergleichende erweiterte Probe (GRW S. 20–21): Fortschrittspunkte des Kontrahenten">
                FP des Kontrahenten
                <input type="number" value={vorhaben.gegnerFp ?? ''} placeholder="—" data-testid="erweitert-gegner"
                  onChange={(e) => { const n = parseInt(e.target.value, 10); aendern(vorhaben.id, (p) => ({ ...p, gegnerFp: isNaN(n) ? undefined : n })); }}
                  className="w-16 bg-flaeche border border-rahmen rounded-knopf px-2 py-0.5 text-schrift" />
              </label>
              <div className="flex gap-2">
                <Knopf eng className="text-xs" onClick={() => setVorhabenId(null)}>Neue erweiterte Probe</Knopf>
                <Knopf eng art="gefahr" className="text-xs" onClick={() => { setze(liste.filter((p) => p.id !== vorhaben.id)); setVorhabenId(null); }}>Beenden</Knopf>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs text-leise">Benötigte FP</label>
              <input type="number" min={1} value={ziel} onChange={(e) => setZiel(e.target.value)} data-testid="erweitert-ziel"
                className="w-16 bg-flaeche border border-rahmen rounded-knopf px-2 py-0.5 text-schrift" />
              <label className="text-xs text-leise" title="Zeitraum je Einzelprobe (GRW S. 19)">je Probe</label>
              <input value={zeitraum} onChange={(e) => setZeitraum(e.target.value)} placeholder="z. B. 1 Stunde" data-testid="erweitert-zeitraum"
                className="w-28 bg-flaeche border border-rahmen rounded-knopf px-2 py-0.5 text-schrift" />
              <Knopf eng className="text-xs" disabled={schwierigkeit === null || !(parseInt(ziel, 10) > 0)} onClick={anlegen} data-testid="erweitert-anlegen">
                Anlegen{schwierigkeit !== null ? ` (gg. ${schwierigkeit})` : ''}
              </Knopf>
              {er.hoechstzahlAusAttributen && attributsumme ? <span className="text-xs text-leise" data-testid="erweitert-hoechstens">höchstens {attributsumme + mehrProben} Proben</span> : null}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface ErgebnisProps {
  art: ProbenArt;
  total: number;
  schwierigkeit: number | null;
  patzer: boolean;
  triumph: boolean;
  vorhabenId: string | null;
  /** Kennung des Wurfs: jede Einzelprobe wird nur einmal eingetragen */
  wurf: object;
  beiSieg?: { label: string; aktion: () => void };
}

export const ProbenartErgebnis: React.FC<ErgebnisProps> = ({ art, total, schwierigkeit, patzer, triumph, vorhabenId, wurf, beiSieg }) => {
  const { liste, setze } = useErweiterte();
  const ctx = useContext(CharacterContext);
  const [eingetragen, setEingetragen] = useState<object | null>(null);
  if (schwierigkeit === null || art === 'einfach') return null;
  if (art === 'vergleichend') {
    const v = vergleich(total, schwierigkeit, patzer, triumph);
    if (!v) return null;
    const gl = vergleichsRegeln()?.gleichstand ?? [];
    return (
      <div data-testid="vergleich-ergebnis" className="mt-3 pt-3 border-t border-rahmen space-y-1">
        <div className="text-2xl font-bold text-schrift">
          {v.ausgang === 'sieg' ? 'Gewonnen' : v.ausgang === 'niederlage' ? 'Verloren' : 'Gleichstand'}
        </div>
        <div className="text-sm text-schrift">
          {v.wert} gegen {schwierigkeit}{v.wert !== total ? ` (Wurf ${total}, ${patzer ? 'Patzer' : 'Triumph'})` : ''}
          {v.ausgang !== 'gleichstand' && ` · ${v.ausgang === 'sieg' ? 'eigene' : 'gegnerische'} EG: ${v.eg}`}
        </div>
        {v.ausgang === 'gleichstand' && gl.length > 0 && <div className="text-xs text-leise">Bei Gleichstand entscheidet: {gl.join(', dann ')}.</div>}
        {v.ausgang === 'sieg' && beiSieg && <Knopf eng data-testid="bei-sieg" onClick={beiSieg.aktion}>{beiSieg.label}</Knopf>}
      </div>
    );
  }
  const e = erfolgsgrade(total, schwierigkeit, patzer, triumph);
  if (art === 'helfend') {
    const b = helferBeitrag(e);
    if (b === null) return null;
    return (
      <div data-testid="hilfe-ergebnis" className="mt-3 pt-3 border-t border-rahmen">
        <div className="text-lg font-bold text-schrift">Beitrag für den Hauptverantwortlichen: {zahlStr(b)}</div>
      </div>
    );
  }
  const p = liste.find((x) => x.id === vorhabenId);
  const f0 = fortschritt(e);
  // Anwendung mit eigenem Fortschritt (GRW S. 106–139); beim Verlust aller Punkte gilt die allgemeine Regel
  const aw = p?.anwendung ? anwendung(p.fertigkeit, p.anwendung, undefined, meisterschaftsIdsVon(ctx?.state?.masteries ?? {})) : null;
  const awFolgen = aw ? aw.folgen[ergebnisStufe(e.differenz, e.eg, e.patzer)] ?? [] : [];
  // Falle entschärfen: Misserfolg lässt die Probe scheitern, außer eine Meisterschaft mildert ihn (GRW S. 128)
  const ersatz = aw?.probe?.misserfolg_meisterschaft_feld ? misserfolgErsatz(aw.probe.misserfolg_meisterschaft_feld, [...meisterschaftsIdsVon(ctx?.state?.masteries ?? {})]) : null;
  const sch = p ? scheiternMitErsatz(awFolgen, p.fp, ersatz) : { scheitert: false, delta: null, quelle: null };
  const awDelta = sch.delta !== null ? sch.delta : aw && f0 && !f0.allesVerloren ? anwendungsFortschritt(awFolgen, e.eg) : null;
  const f = f0 && awDelta !== null ? { ...f0, delta: awDelta } : f0;
  if (!p || !f) return <div className="mt-3 text-xs text-leise">Für die erweiterte Probe zuerst eine Probe anlegen oder wählen.</div>;
  const schonEingetragen = eingetragen === wurf;
  return (
    <div data-testid="erweitert-ergebnis" className="mt-3 pt-3 border-t border-rahmen space-y-1">
      <div className="text-lg font-bold text-schrift">{f.allesVerloren ? 'Verheerend: alle Fortschrittspunkte verloren' : sch.scheitert && !sch.quelle ? 'Misserfolg: die Probe scheitert' : `Fortschritt: ${zahlStr(f.delta)} FP`}</div>
      {sch.quelle && <div className="text-xs text-leise" data-testid="misserfolg-ersatz">{sch.quelle}: nur {Math.abs(sch.delta ?? 0)} FP verloren{sch.scheitert ? ' – keine Punkte mehr, die Probe scheitert' : ', die Probe läuft weiter'}.</div>}
      {!schonEingetragen && !p.gescheitert && (
        <Knopf eng data-testid="erweitert-eintragen" onClick={() => { setze(liste.map((x) => (x.id === p.id ? erweiterteProbeEintragen(x, e, undefined, awDelta, sch.scheitert) : x))); setEingetragen(wurf); }}>
          Eintragen ({sch.scheitert ? 'gescheitert' : `${p.fp} → ${f.allesVerloren ? 0 : Math.max(0, p.fp + f.delta)} FP`})
        </Knopf>
      )}
      {schonEingetragen && <div className="text-xs text-leise">Eingetragen: {p.fp}/{p.zielFp} FP nach {anzahl(p.proben, 'Probe', 'Proben')}{p.gegnerFp !== undefined ? `, Kontrahent ${p.gegnerFp} FP` : ''}.</div>}
    </div>
  );
};
