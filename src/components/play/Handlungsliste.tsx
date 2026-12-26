/**
 * Alle Handlungen im Kampf wie in der Tabelle des Grundregelwerks (GRW S. 159–166), mit den Ticks des Helden und als Knöpfe (Stand 159):
 * Angriff, Abwehr und Zauber öffnen ihre Fenster, alles andere das Fenster aus Kampfhandlung.tsx, Laufen, Sprinten und Kriechen
 * ziehen die Figur auf dem Spielbrett. Was gerade nicht geht, nennt den Grund.
 */
import React, { useContext, useMemo, useState } from 'react';
import { ChevronRight, Clock } from 'lucide-react';
import { Knopf } from '../../fundament';
import { useExperiment } from '../../fundament/experimente';
import { useHausregeln } from '../../fundament/hausregeln';
import { CharacterContext } from '../../context/CharacterContext';
import { usePlaySessionOptional } from '../../context/PlaySessionContext';
import { beginneBewegung } from '../../features/spielbrett/bewegung';
import { meterText } from '../../features/spielbrett/geometrie';
import { aktiverKatalog } from '../../regelwerk/bruecke';
import { regelIdsErmitteln } from '../../regelwerk/ids';
import { sonderlagen } from '../../regelwerk/kampflage';
import { schildstoss } from '../../regelwerk/spieltisch';
import { handlungFuer, handlungen, meisterschaftsAktionen, tickregeln, type Handlung, type HandlungFuerHeld, type TickKontext } from '../../regelwerk/tickkosten';
import { nTicks } from '../../regelwerk/tickText';
import { useKampflage } from './useKampflage';
import { useTickKontext } from './Ticks';

/** Laufen, Sprinten, Kriechen und die Bewegungen aus Meisterschaften: ohne Strecke auf dem Brett nur zum Ansagen */
const ohneNull = (m: number) => meterText(m).replace(',0', '');

export const Handlungsliste: React.FC<{ kontext?: TickKontext; /** schließt das Fenster, in dem sie steht, wenn eine Bewegung beginnt */ onBewegung?: () => void }> = ({ kontext, onBewegung }) => {
  const eigen = useTickKontext();
  const kx = kontext ?? eigen;
  const ctx = useContext(CharacterContext), session = usePlaySessionOptional(), lage = useKampflage(), haus = useHausregeln(), mitBrett = useExperiment('spielbrett');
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
  const dauer = (h: Handlung): HandlungFuerHeld => {
    const f = handlungFuer(h, kx, r);
    return !!ss && h.schluessel === 'schildstoss' && ssAufschlag > 0 && f.ticks !== null
      ? { ...f, ticks: f.ticks + ssAufschlag, text: nTicks(f.ticks + ssAufschlag), teile: [...f.teile, `falsche Hand ${ssAufschlag}`] } : f;
  };
  /** Zeile: mit `tun` ein Knopf, sonst nur zum Lesen */
  const zeile = (name: string, unter: string, ticks: string, titel: string | undefined, tun?: () => void, grund?: string, gesperrt = false) => {
    const inhalt = <>
      <span className="min-w-0 flex-1"><span className="block">{name}</span><span className="block text-[11px] text-leise font-normal">{[unter, grund].filter(Boolean).join(' · ')}</span></span>
      <span className="tabular-nums font-bold shrink-0 text-right max-w-[45%]" title={titel}>
        {ticks.includes(LANG) ? <><span className="@[300px]:hidden">{ticks.replace(LANG, 'WGS')}</span><span className="hidden @[300px]:inline">{ticks}</span></> : ticks}
      </span>
      {tun && <ChevronRight size={14} className="text-leise shrink-0" aria-hidden="true" />}
    </>;
    return tun ? <Knopf eng disabled={gesperrt} className="@container w-full justify-between text-xs py-1" onClick={tun}>{inhalt}</Knopf>
      : <div className="@container flex items-center justify-between gap-2 min-h-11 px-2 text-xs text-schrift">{inhalt}</div>;
  };
  const bewegung = (id: string) => {
    const b = lage?.bewegungen.find((x) => x.id === id);
    if (!lage || !b) return null;
    const grund = lage.bewegungssperre(b);
    return { b, grund, tun: lage.imKampf ? () => { if (beginneBewegung(b)) onBewegung?.(); } : undefined, weit: `bis ${ohneNull(b.meter)}` };
  };
  return (
    <div className="space-y-3 text-xs">
      {(kx.zuschlag > 0 || kx.benommen > 0) && (
        <p className="text-leise m-0" data-testid="handlungen-zuschlag">
          {kx.zuschlag > 0 && <>Tick-Zuschlag deiner Ausrüstung (+{kx.zuschlag}) ist eingerechnet bei: {[...r.zuschlagArten, ...r.zuschlagHandlungen].join(', ')} ({r.zuschlagQuelle}). </>}
          {kx.benommen > 0 && <>Benommen: jede Handlung dauert {kx.benommen} {kx.benommen === 1 ? 'Tick' : 'Ticks'} länger.</>}
        </p>
      )}
      <div className="columns-1 sm:columns-2 xl:columns-3 gap-3">
        {gruppen.map((g) => {
          const zeilen = l.filter((h) => h.gruppenName === g), wege = zeilen.some((h) => h.schluessel === 'laufen');
          return (
            <div key={g} className="bg-erhoeht border border-rahmen rounded-knopf p-2 mb-3 break-inside-avoid">
              <div className="font-bold text-schrift mb-1.5" title={zeilen[0].quelle}>{g}</div>
              <ul className="space-y-1 m-0 p-0 list-none">
                {zeilen.map((h) => {
                  const f = dauer(h), w = bewegung(h.schluessel), s = lage?.sperre(h.schluessel) ?? null;
                  const titel = f.teile.length ? [h.ticks !== null ? `${h.ticks}` : h.text, ...f.teile].join(' + ') : undefined;
                  return (
                    <li key={h.name} data-testid={`handlung-${h.name}`}>
                      {w ? zeile(h.name, `${f.art} · ${w.weit}`, f.text, titel, w.tun, w.grund ?? undefined, !!w.grund && !haus)
                        : zeile(h.name, f.art, f.text, titel, session && lage && h.schluessel ? () => session.oeffneHandlung(h.schluessel) : undefined, s?.grund, !!s && !(s.regel && haus))}
                      {f.hinweise.map((t) => <div key={t} className="text-leise pl-2" data-testid={`handlung-hinweis-${h.name}`}>{t}</div>)}
                    </li>
                  );
                })}
                {wege && lage?.bewegungen.filter((b) => !zeilen.some((h) => h.schluessel === b.id)).map((b) => {
                  const w = bewegung(b.id)!;
                  return <li key={b.id} data-testid={`handlung-${b.name}`}>{zeile(b.name, b.handlung ? `${b.quelle} · ${w.weit}` : `zu einer anderen Aktion dazu · ${w.weit}`, nTicks(b.ticks), undefined, w.tun, w.grund ?? undefined, !!w.grund && !haus)}</li>;
                })}
              </ul>
              {wege && lage && !lage.imKampf && mitBrett && <p className="m-0 mt-1.5 text-[11px] text-leise">Laufen, Sprinten und Kriechen ziehen deine Figur auf dem Spielbrett, sobald sie dort auf dem Rad steht.</p>}
            </div>
          );
        })}
        {(() => {
          const ma = meisterschaftsAktionen(kx);
          if (!ma.length) return null;
          return (
            <div className="bg-erhoeht border border-rahmen rounded-knopf p-2 mb-3 break-inside-avoid" data-testid="handlungen-meisterschaften">
              <div className="font-bold text-schrift mb-1.5">Aus deinen Meisterschaften</div>
              <ul className="space-y-1 m-0 p-0 list-none">
                {ma.map((h) => {
                  const f = handlungFuer(h, kx, r);
                  return (
                    <li key={`${h.quelle}-${h.name}`} data-testid={`meisterschaft-aktion-${h.name}`}>
                      {zeile(h.name, [h.art, h.quelle !== h.name ? h.quelle : ''].filter(Boolean).join(', '), f.text, f.teile.length ? [String(h.ticks), ...f.teile].join(' + ') : undefined, session ? () => session.oeffneHandlung(h.schluessel) : undefined)}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })()}
      </div>
      {r.sonstiges && (
        <p className="text-leise m-0" data-testid="handlungen-sonstiges" title={r.sonstiges.quelle}>
          Sonstiges (Fertigkeit einsetzen, Tür öffnen …): {r.sonstiges.art}, die Dauer legt die Spielleitung fest. Probe bei sofortigen Aktionen {r.sonstiges.probeSofortig}, bei kontinuierlichen {r.sonstiges.probeKontinuierlich}.
        </p>
      )}
    </div>
  );
};

/** in schmalen Spalten abgekürzt, wie auf den Karten der Waffen */
const LANG = 'Waffengeschwindigkeit';
const OFFEN = 'fokus_handlungen_offen';
/** Die Liste als aufklappbare Karte im Reiter Kampf & Magie; ob sie offen ist, merkt sich der Browser */
export const HandlungenKarte: React.FC<{ kontext?: TickKontext }> = ({ kontext }) => {
  const [offen, setOffen] = useState(() => { try { return localStorage.getItem(OFFEN) === '1'; } catch { return false; } });
  if (!tickregeln() || !handlungen().length) return null;
  const merke = (o: boolean) => { if (o === offen) return; setOffen(o); try { localStorage.setItem(OFFEN, o ? '1' : '0'); } catch { /* gilt dann bis zum Neuladen */ } };
  return (
    <details className="bg-flaeche rounded-karte border border-rahmen p-4 group" data-testid="handlungen-karte" open={offen} onToggle={(e) => merke(e.currentTarget.open)}>
      <summary className="cursor-pointer select-none flex flex-wrap items-center gap-x-2 font-bold text-[15px] fantasy-font text-gold-hell">
        <Clock size={16} className="text-gold" aria-hidden="true" /> Handlungen im Kampf
        <span className="ml-auto text-xs font-text font-normal tracking-normal text-leise">Ticks ansehen, antippen zum Ausführen</span>
      </summary>
      <div className="mt-3"><Handlungsliste kontext={kontext} /></div>
    </details>
  );
};
