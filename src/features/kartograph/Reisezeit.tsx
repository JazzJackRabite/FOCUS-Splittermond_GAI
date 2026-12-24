/** Kartograph: Wie lange dauert diese Strecke? Als Zeile, mit Auswahl beim Messen, und als Fenster „Reise planen“ für eine Linie */
import React, { useState, useSyncExternalStore } from 'react';
import { Auswahl, Dialog, Eingabe, Knopf, Wahlknopf } from '../../fundament';
import { useRegelwerk } from '../../regelwerk/RegelwerkContext';
import { NAME_LAENGE, type Massstab, type Reise } from './karte';
import { entfernung, zahlLesen } from './geometrie';
import { EIGENE, beiReisewechsel, ergebnisText, letzteReise, merkeReise, reiseErgebnis } from './reise';

const zahl = (n: number) => n.toLocaleString('de-DE');
const gross = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const Reisezeit: React.FC<{ km: number; /** nur das Ergebnis, ohne Auswahl */ knapp?: boolean; /** Optionen einer Linie; ohne: die zuletzt gewählten */ reise?: Reise }> = ({ km, knapp, reise }) => {
  useRegelwerk(); // neu rechnen, sobald das Regelpaket da ist
  const letzte = useSyncExternalStore(beiReisewechsel, letzteReise, letzteReise);
  const e = reiseErgebnis(km, reise ?? letzte);
  if (!e) return null;
  if (knapp || !e.regeln) return <p className="m-0 text-xs text-leise" title={e.regeln?.quelle}>Reisezeit: <span className="text-schrift">{ergebnisText(e)}</span>, {e.text}</p>;
  return (
    <div className="flex flex-col gap-2" data-testid="reisezeit">
      <div className="grid gap-2 sm:grid-cols-2">
        <Auswahl beschriftung="Unterwegs als" value={e.art.reisender} onChange={(x) => merkeReise({ reisender: x.target.value })}>
          {e.regeln.tagesleistung.map((t) => <option key={t.reisender} value={t.reisender}>{gross(t.reisender)}</option>)}
        </Auswahl>
        <Auswahl beschriftung="Zone" value={e.zone?.name ?? ''} disabled={e.see} onChange={(x) => merkeReise({ zone: x.target.value })}>
          <option value="">Ohne Zone</option>
          {e.regeln.zonen.map((x) => <option key={x.name} value={x.name}>{x.name}</option>)}
        </Auswahl>
      </div>
      <p className="m-0 text-xs text-schrift">Reisezeit: <strong>{ergebnisText(e)}</strong> <span className="text-leise">({e.regeln.quelle})</span></p>
    </div>
  );
};

/** „Reise planen“: eigene Reiseoptionen für eine Linie. `null` an onFertig: keine Reise mehr */
export const ReiseDialog: React.FC<{ name: string; km: number; massstab: Massstab; reise?: Reise; onFertig: (r: Reise | null) => void; onSchliessen: () => void }> = ({ name, km, massstab, reise, onFertig, onSchliessen }) => {
  useRegelwerk();
  const [w, setW] = useState<Reise>(() => reise ?? letzteReise());
  const [eigene, setEigene] = useState(!!reise?.km);
  const [kmText, setKm] = useState(reise?.km ? zahl(reise.km) : '');
  const [abzugText, setAbzug] = useState(reise?.abzug ? zahl(reise.abzug) : '');
  // ohne Reiseregeln bleibt nur die eigene Angabe
  const regeln = reiseErgebnis(1, { reisender: '', zone: '' })?.regeln ?? null, selbst = eigene || !regeln;
  const amTag = zahlLesen(kmText), abzug = zahlLesen(abzugText);
  const fertig: Reise = {
    reisender: selbst ? w.reisender.trim() : w.reisender, zone: w.zone,
    ...(selbst && amTag ? { km: amTag } : {}), ...(w.gewaltmarsch ? { gewaltmarsch: true as const } : {}), ...(abzug && abzug > 0 ? { abzug } : {}),
  };
  const e = selbst && !(amTag && amTag > 0) ? null : reiseErgebnis(km, fertig);
  const zone = (n: number) => (n ? ` (${n > 0 ? '+' : '−'}${zahl(Math.abs(n))} km)` : '');
  const uebernehmen = () => { if (!e) return; if (!selbst) merkeReise({ reisender: e.art.reisender, zone: fertig.zone }); onFertig(selbst ? fertig : { ...fertig, reisender: e.art.reisender }); };
  return (
    <Dialog
      titel="Reise planen" untertitel={`${name}, ${entfernung(km, massstab.einheit)}`} breite="schmal" onSchliessen={onSchliessen}
      fuss={<>{reise && <Knopf className="mr-auto" onClick={() => onFertig(null)}>Reise entfernen</Knopf>}<Knopf onClick={onSchliessen}>Abbrechen</Knopf><Knopf art="primaer" disabled={!e} onClick={uebernehmen}>Übernehmen</Knopf></>}
    >
      {regeln && (
        <Auswahl beschriftung="Unterwegs als" value={eigene ? EIGENE : reiseErgebnis(1, { reisender: w.reisender, zone: '' })!.art.reisender} onChange={(x) => { const eig = x.target.value === EIGENE; setEigene(eig); setW({ ...w, reisender: eig ? '' : x.target.value }); }}>
          {regeln.tagesleistung.map((t) => <option key={t.reisender} value={t.reisender}>{gross(t.reisender)} ({zahl(t.km)} km)</option>)}
          <option value={EIGENE}>{EIGENE} …</option>
        </Auswahl>
      )}
      {selbst && (
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <Eingabe beschriftung="Wer oder womit (freiwillig)" value={w.reisender} maxLength={NAME_LAENGE} placeholder="z. B. Luftschiff" onChange={(x) => setW({ ...w, reisender: x.target.value })} />
          <Eingabe beschriftung="km am Tag" inputMode="decimal" className="w-24" value={kmText} placeholder="z. B. 60" onChange={(x) => setKm(x.target.value)} onKeyDown={(x) => { if (x.key === 'Enter') uebernehmen(); }} />
        </div>
      )}
      {regeln && (
        <Auswahl beschriftung="Zone" value={w.zone && regeln.zonen.some((z) => z.name === w.zone) ? w.zone : ''} disabled={!!e?.see} onChange={(x) => setW({ ...w, zone: x.target.value })}>
          <option value="">Ohne Zone</option>
          {regeln.zonen.map((x) => <option key={x.name} value={x.name}>{x.name}{zone(x.tagesleistung_km)}</option>)}
        </Auswahl>
      )}
      <div className="grid grid-cols-[1fr_auto] gap-3 items-end">
        {regeln?.gewaltmarsch
          ? <Wahlknopf gewaehlt={!!w.gewaltmarsch && !e?.see} disabled={!!e?.see} mittig className="text-xs" onClick={() => setW({ ...w, gewaltmarsch: w.gewaltmarsch ? undefined : true })}>Gewaltmarsch (+{regeln.gewaltmarsch.strecke_prozent} %)</Wahlknopf>
          : <span />}
        <Eingabe beschriftung="Schlechte Umstände: km weniger" inputMode="decimal" className="w-24" value={abzugText} placeholder={regeln?.schlechteUmstaende ? `${zahl(regeln.schlechteUmstaende.min)}–${zahl(regeln.schlechteUmstaende.max)}` : '0'} onChange={(x) => setAbzug(x.target.value)} />
      </div>
      <p className="m-0 text-sm text-schrift" aria-live="polite" data-testid="reiseergebnis">
        {e ? <>Reisezeit: <strong>{ergebnisText(e)}</strong>{e.regeln && !selbst && <span className="text-xs text-leise"> ({e.regeln.quelle})</span>}</> : <span className="text-leise">Trag ein, wie viele Kilometer am Tag zu schaffen sind.</span>}
      </p>
      <p className="m-0 text-xs text-leise leading-relaxed">Abschnitte, Gesamtstrecke und Reisezeit stehen danach dauerhaft an der Linie.</p>
    </Dialog>
  );
};
