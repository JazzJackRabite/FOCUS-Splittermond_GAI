/**
 * Überlandreise (GRW S. 151–156): Zone (bestimmt Wildnisführung, Lagerbereitung, Versorgung und Gewaltmarsch), Tagesleistung,
 * Reisekosten mit Vermögen und Selbstversorgung, Ereigniswurf, Tag der Rast gegen Erschöpfung durch Reisen.
 * Alle Werte aus dem Paket (regelwerk/reisen.ts, regelwerk/anwendungen.ts).
 */
import React, { useContext, useMemo, useState } from 'react';
import { Knopf, Wahlknopf } from '../../fundament';
import { CharacterContext } from '../../context/CharacterContext';
import { usePlaySessionOptional } from '../../context/PlaySessionContext';
import { aktiverKatalog } from '../../regelwerk/bruecke';
import { regelIdsErmitteln } from '../../regelwerk/ids';
import { zonenAnwendungen } from '../../regelwerk/anwendungen';
import { gelernteMeisterschaften, reiseProzent } from '../../regelwerk/meisterschaftswerte';
import { ereignis, reisekosten, reiseregeln, selbstversorgungAusMeisterschaften, tagesleistung, vermoegenStufe, zone as zoneNach } from '../../regelwerk/reisen';
import type { Umgebung as UmgebungT } from '../../regelwerk/kampflage';

const zahl = (n: number) => String(n).replace('.', ',');
const feld = 'w-16 bg-flaeche border border-rahmen rounded-knopf px-2 py-0.5 text-schrift';

export const Reise: React.FC<{ umgebung: UmgebungT; setze: (n: Partial<UmgebungT>) => void }> = ({ umgebung, setze }) => {
  const ctx = useContext(CharacterContext);
  const session = usePlaySessionOptional();
  const r = useMemo(() => reiseregeln(), []);
  const anw = useMemo(() => zonenAnwendungen(), []);
  const [reisender, setReisender] = useState(0);
  const [gewaltmarsch, setGewaltmarsch] = useState(false);
  const [abzug, setAbzug] = useState('');
  const [tage, setTage] = useState('1');
  const [reisende, setReisende] = useState('1');
  const [pferd, setPferd] = useState(false);
  const [jagd, setJagd] = useState<string | null>(null);
  const [natur, setNatur] = useState<string | null>(null);
  const [wurf, setWurf] = useState<{ w: number; k: string } | null>(null);
  const [abseits, setAbseits] = useState(true);
  if (!r || !ctx) return null;
  const z = zoneNach(umgebung.zone);
  const g = r.tagesleistung[reisender] ?? r.tagesleistung[0];
  const [fJagd, fNatur] = r.selbstversorgungFertigkeiten;
  const eigen = (f?: string) => (f ? ctx.calc?.getSkillValue(f) ?? 0 : 0);
  const k = aktiverKatalog();
  const schneller = reiseProzent(gelernteMeisterschaften(ctx.state, k));
  const msIds = k ? Object.values(regelIdsErmitteln(k, ctx.state).meisterschaften) : [];
  const kosten = reisekosten({
    reisende: Number(reisende) || 0, tage: Number(tage) || 0, mitPferd: pferd, see: !!g?.see,
    jagd: jagd === null ? eigen(fJagd) : Number(jagd) || 0, natur: natur === null ? eigen(fNatur) : Number(natur) || 0,
    prozentJePunkt: selbstversorgungAusMeisterschaften(msIds), vermoegen: vermoegenStufe(ctx.state.resourcesList ?? []),
  });
  const rast = (ctx.state.playState.conditions ?? []).filter((c) => c.rastTage);

  return (
    <div className="space-y-1.5" data-testid="reise" title={`Überlandreisen (${r.quelle})`}>
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-leise">Reise:</span>
        <Wahlknopf gewaehlt={!z} className="text-xs" onClick={() => { setze({ zone: undefined }); setWurf(null); }}>keine</Wahlknopf>
        {r.zonen.map((x, i) => (
          <Wahlknopf key={x.name} gewaehlt={z?.name === x.name} className="text-xs" data-testid={`zone-${i}`} onClick={() => { setze({ zone: x.name }); setWurf(null); }}>{x.name}</Wahlknopf>
        ))}
      </div>
      {z && (
        <div className="rounded-knopf border border-rahmen p-2 space-y-2" data-testid="reise-zone">
          <div>Schwierigkeit {z.schwierigkeit} · Versorgung {z.versorgung} · Tagesleistung {z.tagesleistung_km >= 0 ? '+' : ''}{z.tagesleistung_km} km</div>
          {session && anw.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {anw.map((a) => (
                <Knopf key={`${a.fertigkeit}/${a.titel}`} eng className="text-xs" data-testid="reise-probe" onClick={() => session.openAnwendung(a.fertigkeit, a.titel)}>
                  {a.titel} ({a.fertigkeit})
                </Knopf>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Knopf eng className="text-xs" data-testid="reise-ereignis" onClick={() => {
              const w = 1 + Math.floor(Math.random() * 10);
              const kat = ereignis(z, w) ?? '–';
              setWurf({ w, k: kat });
              session?.logEintrag({ category: 'misc', title: `Reiseereignis (${z.name})`, description: `1W10 = ${w}: ${kat} (${r.quelle})` });
            }}>Ereignis würfeln (1W10)</Knopf>
            {wurf && <span data-testid="reise-ereignis-ergebnis" className="font-bold">{wurf.w}: {wurf.k}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select value={reisender} onChange={(e) => setReisender(Number(e.target.value))} data-testid="reise-reisender"
              className="bg-flaeche border border-rahmen rounded-knopf px-2 py-0.5 text-schrift">
              {r.tagesleistung.map((t, i) => <option key={t.reisender} value={i}>{t.reisender} ({t.km} km)</option>)}
            </select>
            {r.gewaltmarsch && !g?.see && (
              <label className="flex items-center gap-1"><input type="checkbox" checked={gewaltmarsch} onChange={(e) => setGewaltmarsch(e.target.checked)} data-testid="reise-gewaltmarsch" /> Gewaltmarsch (+{r.gewaltmarsch.strecke_prozent} %)</label>
            )}
            {r.schlechteUmstaende && (
              <label className="flex items-center gap-1 text-leise">schlechte Umstände −
                <input type="number" min={0} max={r.schlechteUmstaende.max} value={abzug} onChange={(e) => setAbzug(e.target.value)} className={feld} /> km
              </label>
            )}
            <span className="font-bold" data-testid="reise-tagesleistung">{zahl(tagesleistung(g, z, { gewaltmarsch, abzugKm: Number(abzug) || 0, prozent: abseits ? schneller.wert : 0 }))} km am Tag</span>
            {schneller.wert > 0 && !g?.see && (
              <label className="flex items-center gap-1"><input type="checkbox" checked={abseits} onChange={(e) => setAbseits(e.target.checked)} data-testid="reise-abseits" /> abseits ausgebauter Straßen: +{schneller.wert} % ({schneller.quellen.join(', ')})</label>
            )}
          </div>
          {kosten && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1 text-leise">Tage <input type="number" min={0} value={tage} onChange={(e) => setTage(e.target.value)} className={feld} data-testid="reise-tage" /></label>
              <label className="flex items-center gap-1 text-leise">Reisende <input type="number" min={0} value={reisende} onChange={(e) => setReisende(e.target.value)} className={feld} data-testid="reise-reisende" /></label>
              {!g?.see && <label className="flex items-center gap-1"><input type="checkbox" checked={pferd} onChange={(e) => setPferd(e.target.checked)} /> mit Pferd</label>}
              {!g?.see && fJagd && fNatur && (
                <>
                  <label className="flex items-center gap-1 text-leise" title="höchste Fertigkeitspunkte der Gruppe">{fJagd}
                    <input type="number" min={0} value={jagd ?? String(eigen(fJagd))} onChange={(e) => setJagd(e.target.value)} className={feld} data-testid="reise-jagd" /></label>
                  <label className="flex items-center gap-1 text-leise" title="höchste Fertigkeitspunkte der Gruppe">{fNatur}
                    <input type="number" min={0} value={natur ?? String(eigen(fNatur))} onChange={(e) => setNatur(e.target.value)} className={feld} data-testid="reise-natur" /></label>
                </>
              )}
              <span className="font-bold" data-testid="reise-kosten">
                Kosten: {kosten.nachSelbstversorgung} {kosten.einheit}{kosten.abzugProzent ? ` (statt ${kosten.grund}, −${kosten.abzugProzent} % Selbstversorgung)` : ''}
              </span>
              {kosten.durchVermoegenGedeckt && <span data-testid="reise-vermoegen">Deine eigenen Kosten deckt dein Vermögen.</span>}
            </div>
          )}
        </div>
      )}
      {rast.length > 0 && r.rastTageJeStufe && (
        <div className="flex flex-wrap items-center gap-2">
          <span>Erschöpfung durch Reisen: {rast.map((c) => `${c.key} ${c.level ?? 1}`).join(', ')} ({r.rastTageJeStufe} Tag Rast je Stufe)</span>
          <Knopf eng className="text-xs" art="erholung" data-testid="reise-rasttag" onClick={() => session
            ? session.logAndDispatch({ type: 'PLAY_RASTTAG' }, { category: 'condition', title: 'Ein Tag Rast', description: `Erschöpfung durch Reisen −1 Stufe (${r.quelle})` })
            : ctx.dispatch({ type: 'PLAY_RASTTAG' })}>Ein Tag Rast</Knopf>
        </div>
      )}
    </div>
  );
};
