/**
 * Anwendung mit festem Ablauf im Würfeldialog (GRW S. 106–139): Schwierigkeit nach Tabelle, Sprungweite, Anlauf, benötigte
 * Fortschrittspunkte aus Höhe oder Strecke, Qualität eines Artefakts, Luft anhalten; Einstellung des Gegenübers bei sozialen
 * Fertigkeiten (GRW S. 145). Alle Zahlen aus dem Paket (regelwerk/anwendungen.ts).
 */
import React, { useContext, useEffect, useMemo, useState } from 'react';
import { Wahlknopf } from '../../fundament';
import { staerkenFeld } from '../../regelwerk/staerkenfelder';
import { CharacterContext } from '../../context/CharacterContext';
import { aktiverKatalog } from '../../regelwerk/bruecke';
import { meisterschaftsIdsVon } from '../../regelwerk/merkmale';
import { regelIdsErmitteln } from '../../regelwerk/ids';
import {
  anlaufBonus, anwendungen, artefaktSchwierigkeit, einstellungen, einstellungQuelle, einstellungVerbessert, istSozialeFertigkeit, luftAnhalten,
  sprungSchwierigkeit, zielFpFuer, zonenSchwierigkeit, teilnehmerSchwierigkeit, meisterschaftsFeld, gruppenModifikator, ergebnisErsatz,
} from '../../regelwerk/anwendungen';
import { reiseregeln, zone as zoneNach } from '../../regelwerk/reisen';
import type { ProbenArt } from './Probenart';

const zahl = (n: number) => String(n).replace('.', ',');
const vz = (n: number) => (n > 0 ? `+${n}` : `${n}`);

export interface AnwendungsBonus { wert: number; labels: string[] }

export const AnwendungWahl: React.FC<{
  fertigkeit: string;
  schwierigkeit: number | null;
  titel: string | null;
  setTitel: (t: string | null) => void;
  setSchwierigkeit: (n: number) => void;
  setArt: (a: ProbenArt) => void;
  onBonus: (b: AnwendungsBonus) => void;
  onZielFp: (n: number | null) => void;
  /** beim Öffnen gewählte Anwendung (aus der Reise-Karte) */
  initialTitel?: string;
  /** Faktor für Geld und Bonus nach dem Aufwand (Darbietung) */
  onAufwand?: (faktor: number) => void;
  /** Ersatzwerte des Ergebnisses durch eine Meisterschaft (Schwarzmarkt) */
  onErsatz?: (e: { basis: number; je_eg: number } | null) => void;
  /** Zeitraum je Einzelprobe einer erweiterten Probe */
  onZeitraum?: (z: string | null) => void;
}> = ({ fertigkeit, schwierigkeit, titel, setTitel, setSchwierigkeit, setArt, onBonus, onZielFp, initialTitel, onAufwand, onErsatz, onZeitraum }) => {
  const ctx = useContext(CharacterContext);
  // Abläufe mit den Meisterschaften des Helden (Kletteraffe: 5 m je Fortschrittspunkt)
  const liste = useMemo(() => anwendungen(fertigkeit, undefined, meisterschaftsIdsVon(ctx?.state?.masteries ?? {})), [fertigkeit, ctx?.state?.masteries]);
  const sozial = useMemo(() => istSozialeFertigkeit(fertigkeit), [fertigkeit]);
  const alleStufen = useMemo(() => einstellungen(), []);
  const [weite, setWeite] = useState('');
  const [anlauf, setAnlauf] = useState('');
  const [strecke, setStrecke] = useState('');
  const [qualitaet, setQualitaet] = useState('');
  const [luftProbe, setLuftProbe] = useState(1);
  const [einstellung, setEinstellung] = useState<string>('');
  const [tag, setTag] = useState(1);
  const reise = useMemo(() => reiseregeln(), []);
  const aktZone = zoneNach(ctx?.state?.playState?.umgebung?.zone);
  const [zoneWahl, setZoneWahl] = useState<string | null>(aktZone?.name ?? null);
  const gewZone = zoneNach(zoneWahl ?? undefined) ?? aktZone;
  const [teilnehmer, setTeilnehmer] = useState('');
  const [gruppe, setGruppe] = useState('');
  const [aufwand, setAufwand] = useState(-1);
  const a = liste.find((x) => x.titel === titel) ?? null;
  const p = a?.probe;
  // Einstellung bei sozialen Fertigkeiten und wo die Anwendung sie vorsieht (Publikum einer Darbietung)
  const stufen = sozial || p?.einstellung ? alleStufen : [];
  const k = aktiverKatalog();
  const msIds = k && ctx ? Object.values(regelIdsErmitteln(k, ctx.state).meisterschaften) : [];
  const gm = p?.meisterschaft_feld ? meisterschaftsFeld(p.meisterschaft_feld, msIds) : null;
  const aus = ctx?.calc?.currentAttributes?.AUS ?? 0;
  const gruppenWert = gm && gruppe !== '' ? gruppenModifikator(gm, Number(gruppe) || 0, aus) : 0;
  const ersatz = p?.ergebnis_meisterschaft_feld ? ergebnisErsatz(p.ergebnis_meisterschaft_feld, msIds) : null;
  const [ersatzAn, setErsatzAn] = useState(false);

  const anlaufWert = p ? anlaufBonus(p, Number(anlauf) || 0) : 0;
  // Attraktivität, Diplomat: Einstellung gilt eine Stufe besser (Paket: einstellung_besser)
  const rIds = k && ctx ? regelIdsErmitteln(k, ctx.state) : null;
  const typusStaerke = ctx?.state ? staerkenFeld(ctx.state, 'einstellung_besser_typus').quellen[0] : undefined;
  const [typusPasst, setTypusPasst] = useState(false);
  const verb = einstellung && rIds ? einstellungVerbessert(einstellung, fertigkeit, [...Object.values(rIds.staerken), ...Object.values(rIds.meisterschaften)], undefined, typusPasst) : null;
  const ein = stufen.find((s) => s.name === (verb?.stufe ?? einstellung));
  useEffect(() => {
    const labels: string[] = [];
    if (anlaufWert) labels.push(`Anlauf ${anlauf} m (${vz(anlaufWert)})`);
    if (ein) labels.push(`Einstellung: ${ein.name} (${vz(ein.wert)})${verb?.quellen.length ? ` – besser durch ${verb.quellen.join(', ')}` : ''}`);
    if (gm && gruppenWert) labels.push(`${gm.name}: ${gruppe} weitere (${vz(gruppenWert)})`);
    onBonus({ wert: anlaufWert + (ein?.wert ?? 0) + gruppenWert, labels });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anlaufWert, ein?.name, gruppenWert]);

  const gk = ctx?.calc?.groessenklasse ?? null;
  const kon = ctx?.calc?.currentAttributes?.KON ?? 0;
  const hatMeisterschaft = (id?: string) => !id || msIds.includes(id);

  const waehle = (t: string | null) => {
    setTitel(t); setWeite(''); setAnlauf(''); setStrecke(''); setQualitaet(''); setLuftProbe(1); setTag(1); setTeilnehmer(''); setGruppe(''); setErsatzAn(false); onErsatz?.(null); onZielFp(null);
    const n0 = liste.find((x) => x.titel === t);
    const std = n0?.probe.aufwand?.findIndex((x) => x.faktor === 1) ?? -1;
    setAufwand(std); onAufwand?.(n0?.probe.aufwand?.[std]?.faktor ?? 1);
    onZeitraum?.(n0?.probe.art === 'erweitert' && n0.probe.dauer ? n0.probe.dauer.replace(/ je Probe$/, '') : null);
    const n = liste.find((x) => x.titel === t);
    if (!n) { setArt('einfach'); return; }
    setArt(n.probe.art);
    if (n.probe.schwierigkeiten?.length === 1) setSchwierigkeit(n.probe.schwierigkeiten[0].wert);
    if (n.probe.luft) setSchwierigkeit(n.probe.luft.start);
    // Zone der Reise (Umgebung) bestimmt die Schwierigkeit, wo die Anwendung das vorsieht
    const zs = zonenSchwierigkeit(n.probe, aktZone);
    if (zs !== null) setSchwierigkeit(zs);
  };
  useEffect(() => { if (initialTitel && liste.some((x) => x.titel === initialTitel)) waehle(initialTitel); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Zone erst nach dem Öffnen bekannt (oder geändert): Schwierigkeit nachziehen, solange keine andere Zone gewählt ist
  useEffect(() => {
    if (!p?.zone || !aktZone || (zoneWahl && zoneWahl !== aktZone.name)) return;
    setZoneWahl(aktZone.name);
    const s = zonenSchwierigkeit(p, aktZone, tag);
    if (s !== null) setSchwierigkeit(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aktZone?.name, titel]);
  const feld = 'w-16 bg-flaeche border border-rahmen rounded-knopf px-2 py-0.5 text-schrift';
  const luft = p ? luftAnhalten(p, kon, luftProbe) : null;
  const gesperrt = a ? !hatMeisterschaft(a.meisterschaft) : false;

  if (!liste.length && !stufen.length) return null;
  return (
    <div className="mb-4 space-y-2" data-testid="anwendung">
      {liste.length > 0 && (
        <div>
          <label className="block text-xs uppercase text-leise font-bold mb-1">Anwendung</label>
          <div className="flex flex-wrap gap-1">
            <Wahlknopf gewaehlt={!titel} className="text-xs" onClick={() => waehle(null)}>Allgemein</Wahlknopf>
            {liste.map((x, i) => (
              <Wahlknopf key={x.titel} gewaehlt={titel === x.titel} className="text-xs" data-testid={`anwendung-${i}`} onClick={() => waehle(x.titel)}
                title={x.wie ? `Wie ${x.wie}` : undefined}>{x.titel}</Wahlknopf>
            ))}
          </div>
        </div>
      )}
      {a && p && (
        <div className="rounded-knopf border border-rahmen p-2 space-y-2 text-xs" data-testid="anwendung-ablauf">
          <div className="text-leise">{a.probeText ?? p.beleg} <span>({a.wie ? `wie ${a.wie}; ` : ''}{a.quelle})</span></div>
          {a.geaendertDurch?.length ? <div className="text-schrift" data-testid="anwendung-meisterschaft">Werte mit {a.geaendertDurch.join(', ')}</div> : null}
          {gesperrt && <div className="text-schrift font-bold" data-testid="anwendung-gesperrt">Nur mit der Meisterschaft {a.meisterschaftName ?? a.meisterschaft}.</div>}
          {p.schwierigkeiten && p.schwierigkeiten.length > 1 && (
            <div className="flex flex-wrap gap-1">
              {p.schwierigkeiten.map((s) => (
                <Wahlknopf key={s.name} gewaehlt={schwierigkeit === s.wert} className="text-xs" data-testid="anwendung-schwierigkeit" onClick={() => { setSchwierigkeit(s.wert); if (s.fp) onZielFp(s.fp); }}>
                  {s.wert} {s.name}{s.fp ? ` · ${s.fp} FP` : ''}
                </Wahlknopf>
              ))}
            </div>
          )}
          {p.zone && reise && (
            <div className="space-y-1">
              <div className="flex flex-wrap gap-1">
                {reise.zonen.map((z) => (
                  <Wahlknopf key={z.name} gewaehlt={gewZone?.name === z.name} className="text-xs" data-testid="anwendung-zone"
                    onClick={() => { setZoneWahl(z.name); const s = zonenSchwierigkeit(p, z, tag); if (s !== null) setSchwierigkeit(s); }}>
                    {z.name} {zonenSchwierigkeit(p, z, tag)}
                  </Wahlknopf>
                ))}
              </div>
              {p.je_weiterem_tag !== undefined && (
                <label className="flex flex-wrap items-center gap-2 text-leise">
                  Gewaltmarschtag
                  <input type="number" min={1} value={tag} data-testid="anwendung-tag" className={feld}
                    onChange={(e) => { const n = Math.max(1, parseInt(e.target.value, 10) || 1); setTag(n); const s = zonenSchwierigkeit(p, gewZone, n); if (s !== null) setSchwierigkeit(s); }} />
                  <span>+{p.je_weiterem_tag} je weiterem Tag{gewZone ? ` (Zone ${gewZone.name})` : ''}</span>
                </label>
              )}
              {!gewZone && <div className="text-leise">Zone der Reise unter „Umgebung“ wählen, dann steht die Schwierigkeit gleich fest.</div>}
            </div>
          )}
          {p.teilnehmer && (
            <label className="flex items-center gap-2 text-leise">
              {p.teilnehmer.name}
              <input type="number" min={0} value={teilnehmer} data-testid="anwendung-teilnehmer" className={feld}
                onChange={(e) => { setTeilnehmer(e.target.value); const s = teilnehmerSchwierigkeit(p, Number(e.target.value) || 0); if (s !== null && e.target.value !== '') setSchwierigkeit(s); }} />
              <span>Schwierigkeit {p.teilnehmer.basis} + {p.teilnehmer.je} je {p.teilnehmer.name.replace(/e$/, 'em')}</span>
            </label>
          )}
          {gm && (
            <label className="flex items-center gap-2 text-leise" data-testid="anwendung-gruppe">
              Weitere Teilnehmer ({gm.name})
              <input type="number" min={0} value={gruppe} className={feld} data-testid="anwendung-gruppe-zahl" onChange={(e) => setGruppe(e.target.value)} />
              <span>allein {vz(gm.allein_bonus)}; bis {gm.teilnehmer_je_ausstrahlung * aus} ohne Malus (AUS {aus}), darüber −{gm.malus_je_weiterem} je weiterem</span>
            </label>
          )}
          {ersatz && (
            <label className="flex items-center gap-2" data-testid="anwendung-ersatz">
              <input type="checkbox" checked={ersatzAn} onChange={(e) => { setErsatzAn(e.target.checked); onErsatz?.(e.target.checked ? ersatz : null); }} data-testid="anwendung-ersatz-an" />
              {ersatz.name}: Ergebnis {ersatz.basis} % + {ersatz.je_eg} % je EG
            </label>
          )}
          {p.aufwand && (
            <div className="flex flex-wrap gap-1">
              {p.aufwand.map((x, i) => (
                <Wahlknopf key={x.name} gewaehlt={aufwand === i} className="text-xs" data-testid="anwendung-aufwand" onClick={() => { setAufwand(i); onAufwand?.(x.faktor); }}>
                  {x.name}{x.faktor !== 1 ? ` (Geld und Bonus ×${String(x.faktor).replace('.', ',')})` : ''}
                </Wahlknopf>
              ))}
            </div>
          )}
          {p.weite && (
            <label className="flex items-center gap-2 text-leise">
              Weite in m
              <input type="number" min={0} step={p.weite.schritt_m} value={weite} data-testid="anwendung-weite" className={feld}
                onChange={(e) => { setWeite(e.target.value); const s = gk !== null ? sprungSchwierigkeit(p, Number(e.target.value), gk) : null; if (s !== null && e.target.value !== '') setSchwierigkeit(s); }} />
              {gk !== null ? <span>frei: {zahl(gk / 2)} m (halbe Größenklasse {gk})</span> : <span>Größenklasse unbekannt</span>}
            </label>
          )}
          {p.anlauf && (
            <label className="flex items-center gap-2 text-leise">
              Anlauf in m
              <input type="number" min={0} value={anlauf} data-testid="anwendung-anlauf" className={feld} onChange={(e) => setAnlauf(e.target.value)} />
              {anlaufWert ? <span className="text-schrift font-bold">{vz(anlaufWert)}</span> : <span>höchstens {vz(p.anlauf.max)}</span>}
            </label>
          )}
          {p.fp_je && (
            <label className="flex items-center gap-2 text-leise">
              Strecke in {p.fp_je.einheit}
              <input type="number" min={0} value={strecke} data-testid="anwendung-strecke" className={feld}
                onChange={(e) => { setStrecke(e.target.value); onZielFp(zielFpFuer(p, Number(e.target.value))); }} />
              <span>1 FP je {zahl(p.fp_je.menge)} {p.fp_je.einheit}{zielFpFuer(p, Number(strecke)) ? ` → ${zielFpFuer(p, Number(strecke))} FP` : ''}</span>
            </label>
          )}
          {p.qualitaet && (
            <label className="flex items-center gap-2 text-leise">
              Qualität des Artefakts
              <input type="number" min={0} value={qualitaet} disabled={gesperrt} data-testid="anwendung-qualitaet" className={feld}
                onChange={(e) => { setQualitaet(e.target.value); const s = artefaktSchwierigkeit(p, Number(e.target.value)); if (s !== null && e.target.value !== '') setSchwierigkeit(s); }} />
              <span>Schwierigkeit {p.qualitaet.basis} + {p.qualitaet.je_qualitaet} × Qualität</span>
            </label>
          )}
          {luft && (
            <div className="flex items-center gap-2 text-leise flex-wrap" data-testid="anwendung-luft">
              <span>Ohne Probe: {luft.sekunden} Sekunden (KON {kon}); danach alle {luft.intervall} Sekunden eine Probe.</span>
              <label className="flex items-center gap-1">Probe Nr.
                <input type="number" min={1} value={luftProbe} className={feld}
                  onChange={(e) => { const n = Math.max(1, parseInt(e.target.value, 10) || 1); setLuftProbe(n); const l = luftAnhalten(p, kon, n); if (l) setSchwierigkeit(l.schwierigkeit); }} />
              </label>
              <span>gegen {luft.schwierigkeit}</span>
            </div>
          )}
          {p.dauer && <div className="text-leise">Dauer: {p.dauer}</div>}
        </div>
      )}
      {stufen.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-leise" title={`Einstellung des Gegenübers (${einstellungQuelle()}); bestimmt oder modifiziert häufig, aber nicht immer die Probe`}>
          <label className="flex flex-wrap items-center gap-2">
            Einstellung des Gegenübers
          <select value={einstellung} onChange={(e) => setEinstellung(e.target.value)} data-testid="einstellung"
            className="bg-flaeche border border-rahmen rounded-knopf px-2 py-0.5 text-schrift">
            <option value="">—</option>
            {stufen.map((s) => <option key={s.name} value={s.name}>{s.name} ({s.wert === 0 ? '±0' : vz(s.wert)})</option>)}
          </select>
          </label>
          {typusStaerke && einstellung && (
            <Wahlknopf gewaehlt={typusPasst} ton="erholung" className="text-xs" data-testid="einstellung-typus" onClick={() => setTypusPasst(!typusPasst)}>{typusStaerke}: Gegenüber gehört zum gewählten Typus</Wahlknopf>
          )}
          {verb?.quellen.length ? <span className="text-schrift" data-testid="einstellung-besser">gilt als {verb.stufe} ({verb.quellen.join(', ')})</span> : null}
        </div>
      )}
    </div>
  );
};
