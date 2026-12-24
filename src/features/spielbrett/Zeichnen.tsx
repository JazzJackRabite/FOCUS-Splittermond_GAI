/** Spielbrett: Anzeige der Zeichnung und der laufenden Stifte, dazu die Werkzeugleiste (Aufbau in zeichnung.ts) */
import React, { useEffect, useState } from 'react';
import { Circle, Eraser, Ghost, PaintBucket, Pencil, Slash, Square, Trash2, Undo2 } from 'lucide-react';
import { Knopf, Wahlknopf } from '../../fundament';
import { BREITE, STAERKENAME, STRICHFARBEN, freiPfad, istDing, mass, strichfarbe, type Feldelement, type Staerke, type Strichfarbe, type Werkzeug } from './zeichnung';
import { Dingbild } from './Bildwerkzeuge';
import { GEIST, type Stift } from './runde';

type Form = Pick<Stift, 'art' | 'farbe' | 'staerke' | 'voll' | 'p'>;
const FLAECHE = 0.2;

/** ein Strich in Metern */
const Umriss = React.memo<{ s: Form }>(({ s }) => {
  const f = strichfarbe(s.farbe), [x1, y1, x2, y2] = s.p, breite = BREITE[s.staerke];
  const art = { strokeWidth: breite, strokeLinecap: 'round', strokeLinejoin: 'round', className: `${f.linie} ${s.voll ? f.flaeche : 'fill-none'}`, fillOpacity: s.voll ? FLAECHE : undefined } as const;
  if (s.art === 'geist' || s.art === 'frei' || s.p.length < 4) return <path d={freiPfad(s.p)} {...art} className={`${f.linie} fill-none`} />;
  if (s.art === 'linie') return <line x1={x1} y1={y1} x2={x2} y2={y2} {...art} />;
  if (s.art === 'kreis') return <circle cx={x1} cy={y1} r={Math.hypot(x2 - x1, y2 - y1)} {...art} />;
  return <rect x={Math.min(x1, x2)} y={Math.min(y1, y2)} width={Math.abs(x2 - x1)} height={Math.abs(y2 - y1)} {...art} />;
});
Umriss.displayName = 'Umriss';

/** Eine Ebene des Spielfelds; zeichnet nur neu, wenn sich darin etwas ändert, nicht bei jedem Schritt einer Figur */
export const Zeichenebene = React.memo<{ name: string; elemente: Feldelement[]; laden: Record<string, number>; /** Bilder lassen sich anfassen */ greifbar: boolean }>(({ name, elemente, laden, greifbar }) => (
  <g data-testid={name}>{elemente.map((e) => (istDing(e) ? <Dingbild key={e.id} d={e} laden={laden[e.bild.hash]} greifbar={greifbar && !e.fest} /> : <g key={e.id} data-strich={e.id} className="pointer-events-none"><Umriss s={e} /></g>))}</g>
));
Zeichenebene.displayName = 'Zeichenebene';

/** Geiststift: leuchtet mit breitem, blassem Saum und schwindet nach dem Absetzen */
const Geiststrich: React.FC<{ s: Form; ende?: boolean }> = ({ s, ende }) => {
  const [weg, setWeg] = useState(false);
  useEffect(() => {
    if (!ende) return;
    const t = setTimeout(() => setWeg(true), GEIST.bleibt);
    return () => clearTimeout(t);
  }, [ende]);
  const f = strichfarbe(s.farbe), d = freiPfad(s.p);
  return (
    <g data-testid="geiststrich" className="fill-none transition-opacity ease-out" style={{ opacity: weg ? 0 : 1, transitionDuration: `${GEIST.ausblenden}ms` }} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} className={f.linie} strokeWidth={0.42} strokeOpacity={0.28} />
      <path d={d} className={f.linie} strokeWidth={0.16} strokeOpacity={0.95} />
    </g>
  );
};
export const Laufend: React.FC<{ s: Form; ende?: boolean }> = ({ s, ende }) => (s.art === 'geist' ? <Geiststrich s={s} ende={ende} /> : <Umriss s={s} />);
/** Text am laufenden Stift: das Maß, bei anderen dazu der Name */
export const stiftText = (s: Form, name?: string): string => [name, mass(s.art, s.p)].filter(Boolean).join(' · ');

// ---------------------------------------------------------------- Werkzeugleiste
export interface Zeichenwahl { werkzeug: Werkzeug; farbe: Strichfarbe; staerke: Staerke; voll: boolean }
export const WERKZEUGE: { id: Exclude<Werkzeug, 'auswahl'>; name: string; taste: string; symbol: React.ReactNode; hinweis: string }[] = [
  { id: 'geist', name: 'Geiststift', taste: 'G', symbol: <Ghost size={19} aria-hidden />, hinweis: 'verschwindet nach ein paar Sekunden, geht auch jederzeit mit gedrückter rechter Maustaste' },
  { id: 'stift', name: 'Stift', taste: 'S', symbol: <Pencil size={18} aria-hidden />, hinweis: 'freihand' },
  { id: 'linie', name: 'Linie', taste: 'L', symbol: <Slash size={18} aria-hidden />, hinweis: 'mit Umschalt in Schritten von 45°' },
  { id: 'rechteck', name: 'Rechteck', taste: 'R', symbol: <Square size={18} aria-hidden />, hinweis: 'mit Umschalt quadratisch' },
  { id: 'kreis', name: 'Kreis', taste: 'K', symbol: <Circle size={18} aria-hidden />, hinweis: 'von der Mitte aus, mit Umschalt in halben Metern' },
  { id: 'radierer', name: 'Radierer', taste: 'E', symbol: <Eraser size={19} aria-hidden />, hinweis: 'über Striche fahren, um sie zu löschen' },
];
const Trenner = () => <span className="self-stretch border-l border-rahmen" aria-hidden="true" />;

interface LeisteProps {
  wahl: Zeichenwahl; istHost: boolean; zurueck: number; leer: boolean;
  onWahl: (w: Partial<Zeichenwahl>) => void; onZurueck: () => void; onLeeren: () => void;
}
/** Liegt über den Ablagen, solange gezeichnet wird: So verdeckt sie weder Spielfeld noch Rad */
export const Zeichenleiste: React.FC<LeisteProps> = ({ wahl, istHost, zurueck, leer, onWahl, onZurueck, onLeeren }) => {
  const form = wahl.werkzeug === 'rechteck' || wahl.werkzeug === 'kreis';
  const farbig = wahl.werkzeug !== 'radierer';
  return (
    <div role="toolbar" aria-label="Zeichnen" className="flex flex-wrap items-center gap-1 bg-flaeche border border-rahmen rounded-karte px-1.5 py-0.5 min-h-full">
      {istHost && <>
        {WERKZEUGE.map((w) => <Wahlknopf key={w.id} gewaehlt={wahl.werkzeug === w.id} mittig aria-label={w.name} title={`${w.name} (${w.taste}): ${w.hinweis}`} className="w-11 p-0!" onClick={() => onWahl({ werkzeug: w.id })}>{w.symbol}</Wahlknopf>)}
        <Trenner />
      </>}
      <div role="group" aria-label="Farbe" className="flex gap-0.5">
        {STRICHFARBEN.map((f) => (
          <Wahlknopf key={f.id} gewaehlt={wahl.farbe === f.id} disabled={!farbig} mittig aria-label={f.name} title={f.name} className="w-8 p-0!" onClick={() => onWahl({ farbe: f.id })}>
            <svg width={18} height={18} viewBox="-9 -9 18 18" aria-hidden="true"><circle r={8} className={f.flaeche} /></svg>
          </Wahlknopf>
        ))}
      </div>
      {istHost ? <>
        <Trenner />
        <Knopf nurSymbol disabled={!farbig || wahl.werkzeug === 'geist'} aria-label={`Strichstärke: ${STAERKENAME[wahl.staerke]}`} title={`Strichstärke: ${STAERKENAME[wahl.staerke]}`} onClick={() => onWahl({ staerke: ((wahl.staerke % 3) + 1) as Staerke })}>
          <svg width={20} height={20} viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10H17" stroke="currentColor" strokeLinecap="round" strokeWidth={[1.5, 3.5, 7][wahl.staerke - 1]} /></svg>
        </Knopf>
        <Wahlknopf gewaehlt={wahl.voll} disabled={!form} mittig aria-label="Fläche füllen" title="Fläche füllen (Rechteck und Kreis)" className="w-11 p-0!" onClick={() => onWahl({ voll: !wahl.voll })}><PaintBucket size={18} aria-hidden /></Wahlknopf>
        <Knopf nurSymbol disabled={!zurueck} aria-label="Zeichnen zurücknehmen" title="Zurücknehmen (Strg+Z)" onClick={onZurueck}><Undo2 size={18} aria-hidden /></Knopf>
        <Knopf nurSymbol disabled={leer} aria-label="Zeichnung löschen" title="Ganze Zeichnung löschen (lässt sich zurücknehmen)" onClick={onLeeren}><Trash2 size={18} aria-hidden /></Knopf>
      </> : <p className="m-0 ml-1.5 text-xs text-leise leading-snug flex-1 min-w-[180px]">Der Geiststift verschwindet nach ein paar Sekunden. Schneller geht es mit gedrückter rechter Maustaste.</p>}
    </div>
  );
};
