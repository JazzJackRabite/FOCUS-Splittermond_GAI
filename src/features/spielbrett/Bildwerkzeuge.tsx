/** Spielbrett: Bilder auf dem Feld, Rahmen mit Griffen, Leiste und Übersicht der Sammlung, Karte in der Seitenspalte */
import React, { useEffect, useState } from 'react';
import { ArrowDownToLine, ArrowUpToLine, Copy, ImageUp, LayoutGrid, Lock, LockOpen, Pencil, Ruler, Trash2, X } from 'lucide-react';
import { Abschnittstitel, Dialog, Eingabe, Karte, Knopf, Marke, Wahlknopf } from '../../fundament';
import { BREITE_MAX, BREITE_MIN, NAME_LAENGE, eckenVon, hoeheVon, klemme, winkel, type Ding } from './bilder';
import { stueckLoeschen, stueckSpeichern, useBildadresse, useSammlung, type Stueck } from './bildlager';
import { meterText, type Punkt } from './geometrie';

/** so heißt ein Bild der Sammlung beim Ziehen aufs Feld */
export const ZIEHTYP = 'application/x-focus-bild';
export const masse = (d: Ding): string => `${meterText(d.b).replace(' m', '')} × ${meterText(hoeheVon(d))}`;

// ---------------------------------------------------------------- Auf dem Feld
/** ein Bild in Metern; solange es unterwegs ist, steht ein Platzhalter in richtiger Größe da */
export const Dingbild = React.memo<{ d: Ding; /** Anteil der Übertragung, −1: kommt nicht */ laden?: number; greifbar: boolean }>(({ d, laden, greifbar }) => {
  const adresse = useBildadresse(d.bild.hash), h = hoeheVon(d);
  const schrift = klemme(0.12, Math.min(d.b / 9, h / 3), 5);
  return (
    <g data-ding={greifbar ? d.id : undefined} transform={`translate(${d.x} ${d.y}) rotate(${d.w})`} className={greifbar ? 'cursor-move' : 'pointer-events-none'}>
      {adresse ? <image href={adresse} x={-d.b / 2} y={-h / 2} width={d.b} height={h} preserveAspectRatio="none" /> : <>
        <rect x={-d.b / 2} y={-h / 2} width={d.b} height={h} className="fill-erhoeht stroke-rahmen" fillOpacity={0.7} strokeWidth={0.04} strokeDasharray="0.2 0.15" />
        <text textAnchor="middle" dominantBaseline="central" fontSize={schrift} className="fill-leise">{laden === -1 ? 'Bild fehlt' : laden === undefined ? '…' : `${Math.round(laden * 100)} %`}</text>
      </>}
    </g>
  );
});
Dingbild.displayName = 'Dingbild';

const Griff: React.FC<{ p: Punkt; name: string; klasse: string }> = ({ p, name, klasse }) => (
  <g data-griff={name} transform={`translate(${p.x} ${p.y})`} className={klasse}><circle r={13} fill="transparent" /><circle r={6.5} strokeWidth={2} className="fill-seite stroke-gold-hell" /></g>
);
/** Rahmen des gewählten Bilds in Bildpunkten: Ecken vergrößern, der Griff darüber dreht. Festgesetzt: nur der Umriss. */
export const Rahmen: React.FC<{ d: Ding; alsBild: (p: Punkt) => Punkt; text: string }> = ({ d, alsBild, text }) => {
  const [a, b, c, e] = eckenVon(d).map(alsBild), m = alsBild(d);
  const oben = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, weit = Math.hypot(oben.x - m.x, oben.y - m.y) || 1;
  const griff = { x: oben.x + ((oben.x - m.x) / weit) * 26, y: oben.y + ((oben.y - m.y) / weit) * 26 };
  const umriss = `M${[a, b, c, e].map((p) => `${p.x} ${p.y}`).join('L')}Z`;
  const unten = [a, b, c, e].reduce((x, y) => (y.y > x.y ? y : x)), breite = text.length * 7.8 + 18;
  return (
    <g data-testid="bildrahmen">
      {/* dunkler Saum, damit der Rahmen auch auf hellem Boden zu sehen ist */}
      <path d={umriss} strokeWidth={5} strokeOpacity={0.6} className="fill-none stroke-seite pointer-events-none" />
      <path d={umriss} strokeWidth={2} strokeDasharray={d.fest ? '5 5' : undefined} className="fill-none stroke-gold-hell pointer-events-none" />
      {!d.fest && <>
        <line x1={oben.x} y1={oben.y} x2={griff.x} y2={griff.y} strokeWidth={5} strokeOpacity={0.6} className="stroke-seite pointer-events-none" />
        <line x1={oben.x} y1={oben.y} x2={griff.x} y2={griff.y} strokeWidth={2} className="stroke-gold-hell pointer-events-none" />
        <Griff p={a} name="-1,-1" klasse="cursor-nwse-resize" /><Griff p={b} name="1,-1" klasse="cursor-nesw-resize" /><Griff p={c} name="1,1" klasse="cursor-nwse-resize" /><Griff p={e} name="-1,1" klasse="cursor-nesw-resize" />
        <Griff p={griff} name="dreh" klasse="cursor-grab" />
      </>}
      <g transform={`translate(${m.x} ${unten.y + 22})`} className="pointer-events-none">
        <rect x={-breite / 2} y={-12} width={breite} height={24} rx={7} className="fill-seite stroke-leise" strokeWidth={1} /><text textAnchor="middle" dy={4.5} fontSize={13} className="fill-schrift">{text}</text>
      </g>
    </g>
  );
};

// ---------------------------------------------------------------- Seitenspalte
const Zahl: React.FC<{ beschriftung: string; wert: number; min: number; max: number; stellen: number; onWert: (x: number) => void }> = ({ beschriftung, wert, min, max, stellen, onWert }) => {
  const fertig = String(Math.round(wert * 10 ** stellen) / 10 ** stellen).replace('.', ',');
  const [text, setText] = useState(fertig);
  useEffect(() => setText(fertig), [fertig]);
  const nimm = () => { const x = Number(text.replace(',', '.')); if (text.trim() && Number.isFinite(x) && x >= min && x <= max) onWert(x); else setText(fertig); };
  return <Eingabe beschriftung={beschriftung} inputMode="decimal" value={text} autoComplete="off" onChange={(e) => setText(e.target.value)} onBlur={nimm} onKeyDown={(e) => { if (e.key === 'Enter') nimm(); }} />;
};

export const Bildchen: React.FC<{ hash: string; vorschau?: string }> = ({ hash, vorschau }) => {
  const adresse = useBildadresse(hash), quelle = vorschau || adresse;
  return <span className="w-9 h-9 shrink-0 rounded-knopf bg-seite border border-rahmen flex items-center justify-center overflow-hidden">{quelle && <img src={quelle} alt="" draggable={false} className="max-w-full max-h-full object-contain" />}</span>;
};

interface BildkarteProps { d: Ding; misst: boolean; onAendern: (d: Ding) => void; onMessen: () => void; onOrdnen: (oben: boolean) => void; onDoppelt: () => void; onWeg: () => void }
export const Bildkarte: React.FC<BildkarteProps> = ({ d, misst, onAendern, onMessen, onOrdnen, onDoppelt, onWeg }) => (
  <Karte className="p-3.5 flex flex-col gap-3 shrink-0" aria-label="Gewähltes Bild">
    <div className="flex items-center gap-2.5">
      <Bildchen hash={d.bild.hash} />
      <div className="min-w-0 flex-1"><div className="font-bold text-sm text-schrift truncate" title={d.name}>{d.name}</div><div className="text-xs text-leise">{masse(d)}</div></div>
      <Knopf nurSymbol aria-label="Bild entfernen" title="Vom Feld nehmen (Entf); in der Sammlung bleibt es" onClick={onWeg}><Trash2 size={16} aria-hidden /></Knopf>
    </div>
    <Knopf art={d.fest ? 'neutral' : 'sekundaer'} title={d.fest ? 'Wieder beweglich machen' : 'Nicht mehr versehentlich verschieben: Klicks gehen hindurch'} onClick={() => onAendern({ ...d, fest: d.fest ? undefined : true })}>
      {d.fest ? <LockOpen size={16} aria-hidden /> : <Lock size={16} aria-hidden />} {d.fest ? 'Lösen' : 'Festsetzen'}
    </Knopf>
    {!d.fest && <>
      <div className="grid grid-cols-3 gap-2">
        <Zahl beschriftung="Breite (m)" wert={d.b} min={BREITE_MIN} max={BREITE_MAX} stellen={2} onWert={(b) => onAendern({ ...d, b })} />
        <Zahl beschriftung="Höhe (m)" wert={hoeheVon(d)} min={0.01} max={BREITE_MAX * 20} stellen={2} onWert={(h) => onAendern({ ...d, b: klemme(BREITE_MIN, (h * d.bild.breite) / d.bild.hoehe, BREITE_MAX) })} />
        <Zahl beschriftung="Drehung (°)" wert={d.w} min={-360} max={360} stellen={1} onWert={(w) => onAendern({ ...d, w: winkel(w) })} />
      </div>
      <Knopf aria-pressed={misst} art={misst ? 'primaer' : 'neutral'} title="Eine bekannte Strecke im Bild nachziehen, zum Beispiel ein Kästchen, und ihre Länge angeben" onClick={onMessen}><Ruler size={16} aria-hidden /> {misst ? 'Strecke im Bild ziehen …' : 'Maßstab einstellen'}</Knopf>
      <div className="flex gap-2" role="group" aria-label="Ebene">
        <Wahlknopf gewaehlt={!!d.boden} mittig className="flex-1 text-xs" title="Liegt unter dem Raster und allem anderen" onClick={() => onAendern({ ...d, boden: true })}>Boden</Wahlknopf>
        <Wahlknopf gewaehlt={!d.boden} mittig className="flex-1 text-xs" title="Liegt über Boden und Raster, unter den Figuren" onClick={() => onAendern({ ...d, boden: undefined })}>Gegenstand</Wahlknopf>
      </div>
      <div className="flex gap-2">
        <Knopf nurSymbol className="flex-1" aria-label="Nach oben legen" title="In der Ebene ganz nach oben" onClick={() => onOrdnen(true)}><ArrowUpToLine size={16} aria-hidden /></Knopf>
        <Knopf nurSymbol className="flex-1" aria-label="Nach unten legen" title="In der Ebene ganz nach unten" onClick={() => onOrdnen(false)}><ArrowDownToLine size={16} aria-hidden /></Knopf>
        <Knopf nurSymbol className="flex-1" aria-label="Verdoppeln" title="Verdoppeln (Strg+D)" onClick={onDoppelt}><Copy size={16} aria-hidden /></Knopf>
      </div>
    </>}
  </Karte>
);

/** Alles, was liegt: So erreicht man auch Festgesetztes */
export const Bilderliste: React.FC<{ dinge: Ding[]; gewaehlt: string | null; onWaehlen: (id: string | null) => void }> = ({ dinge, gewaehlt, onWaehlen }) => (
  <Karte className="p-3.5 flex flex-col gap-2 shrink-0">
    <Abschnittstitel als="h3">Bilder</Abschnittstitel>
    <div className="flex flex-col gap-1">
      {[...dinge].reverse().map((d) => (
        <Wahlknopf key={d.id} gewaehlt={gewaehlt === d.id} onClick={() => onWaehlen(gewaehlt === d.id ? null : d.id)} className="flex-row! items-center gap-2 py-1">
          <Bildchen hash={d.bild.hash} />
          <span className="min-w-0 flex-1 text-xs"><span className="block truncate">{d.name}</span><span className="block text-[11px] text-leise">{d.boden ? 'Boden · ' : ''}{masse(d)}</span></span>
          {d.fest && <Lock size={14} className="text-leise" aria-label="festgesetzt" />}
        </Wahlknopf>
      ))}
    </div>
  </Karte>
);

// ---------------------------------------------------------------- Sammlung
export interface SammlungProps { onHochladen: () => void; onLegen: (s: Stueck) => void }
/** Streifen über den Ablagen: Bilder aufs Feld ziehen oder anklicken */
export const Bilderleiste: React.FC<SammlungProps & { onAlle: () => void; onSchliessen: () => void }> = ({ onHochladen, onLegen, onAlle, onSchliessen }) => {
  const sammlung = useSammlung();
  return (
    <div role="toolbar" aria-label="Bilder" className="flex items-center gap-1.5 bg-flaeche border border-rahmen rounded-karte px-1.5 py-0.5 min-h-full min-w-0">
      <Knopf eng className="shrink-0" onClick={onHochladen} title="Bilder vom Rechner; auch Ziehen aufs Feld und Strg+V gehen"><ImageUp size={16} aria-hidden /> Hochladen</Knopf>
      <div className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto custom-scrollbar">
        {sammlung?.slice(0, 40).map((s) => (
          <Wahlknopf
            key={s.hash} gewaehlt={false} mittig draggable aria-label={`${s.name} aufs Feld legen`} title={`${s.name}: aufs Feld ziehen oder anklicken`} className="w-11 h-11 p-0.5! shrink-0 cursor-grab"
            onDragStart={(e) => { e.dataTransfer.setData(ZIEHTYP, s.hash); e.dataTransfer.effectAllowed = 'copy'; }} onClick={() => onLegen(s)}
          ><img src={s.vorschau} alt="" draggable={false} className="max-w-full max-h-9 object-contain" /></Wahlknopf>
        ))}
        {sammlung?.length === 0 && <p className="m-0 text-xs text-leise leading-snug">Noch leer. Zieh Bilder vom Rechner aufs Spielfeld, füge sie mit Strg+V ein oder lade sie hoch.</p>}
      </div>
      {!!sammlung?.length && <Knopf nurSymbol className="shrink-0" aria-label="Alle Bilder" title="Alle Bilder: suchen, umbenennen, löschen" onClick={onAlle}><LayoutGrid size={17} aria-hidden /></Knopf>}
      <Knopf nurSymbol className="shrink-0" aria-label="Bilder schließen" title="Schließen (Esc)" onClick={onSchliessen}><X size={17} aria-hidden /></Knopf>
    </div>
  );
};

export const Sammlungsdialog: React.FC<SammlungProps & { onSchliessen: () => void }> = ({ onHochladen, onLegen, onSchliessen }) => {
  const sammlung = useSammlung() ?? [];
  const [suche, setSuche] = useState('');
  const [name, setName] = useState<{ hash: string; text: string } | null>(null);
  const [weg, setWeg] = useState<string | null>(null);
  const gefunden = sammlung.filter((s) => s.name.toLowerCase().includes(suche.trim().toLowerCase()));
  const benenne = (s: Stueck) => { const t = name?.text.trim(); if (t) void stueckSpeichern({ ...s, name: t.slice(0, NAME_LAENGE) }); setName(null); };
  return (
    <Dialog titel="Deine Bilder" untertitel="Sie liegen nur in diesem Browser. Leerst du seine Daten, sind sie weg." breite="breit" onSchliessen={onSchliessen} fuss={<><Knopf onClick={onHochladen}><ImageUp size={16} aria-hidden /> Hochladen</Knopf><Knopf art="primaer" className="ml-auto" onClick={onSchliessen}>Fertig</Knopf></>}>
      <Eingabe beschriftung="Suchen" value={suche} autoComplete="off" onChange={(e) => setSuche(e.target.value)} />
      <ul className="m-0 p-0 list-none grid grid-cols-[repeat(auto-fill,minmax(136px,1fr))] gap-2.5" aria-label="Bilder der Sammlung">
        {gefunden.map((s) => (
          <li key={s.hash} className="flex flex-col gap-1.5 min-w-0">
            <Wahlknopf gewaehlt={false} mittig className="h-28 p-1.5!" aria-label={`${s.name} aufs Feld legen`} title="Aufs Feld legen" onClick={() => { onLegen(s); onSchliessen(); }}><img src={s.vorschau} alt="" className="max-w-full max-h-24 object-contain" /></Wahlknopf>
            {name?.hash === s.hash
              ? <Eingabe beschriftung="Name" beschriftungVerborgen value={name.text} maxLength={NAME_LAENGE} autoFocus onChange={(e) => setName({ hash: s.hash, text: e.target.value })} onBlur={() => benenne(s)} onKeyDown={(e) => { if (e.key === 'Enter') benenne(s); }} />
              : <div className="flex items-center gap-1"><span className="flex-1 min-w-0 text-xs text-schrift truncate" title={s.name}>{s.name}</span>{s.boden && <Marke klein>Boden</Marke>}</div>}
            <div className="flex gap-1.5">
              {weg === s.hash
                ? <><Knopf art="gefahr" eng className="flex-1" onClick={() => { void stueckLoeschen(s.hash); setWeg(null); }}>Löschen</Knopf><Knopf nurSymbol aria-label="Doch behalten" title="Doch behalten" onClick={() => setWeg(null)}><X size={15} aria-hidden /></Knopf></>
                : <><Knopf nurSymbol className="flex-1" aria-label={`${s.name} umbenennen`} title="Umbenennen" onClick={() => setName({ hash: s.hash, text: s.name })}><Pencil size={15} aria-hidden /></Knopf><Knopf nurSymbol className="flex-1" aria-label={`${s.name} löschen`} title="Aus der Sammlung löschen; auf dem Feld bleibt es liegen" onClick={() => setWeg(s.hash)}><Trash2 size={15} aria-hidden /></Knopf></>}
            </div>
          </li>
        ))}
      </ul>
      {!gefunden.length && <p className="m-0 text-sm text-leise">{sammlung.length ? 'Nichts gefunden.' : 'Noch keine Bilder.'}</p>}
    </Dialog>
  );
};

/** nach dem Ziehen einer Strecke: Wie lang ist sie in Wirklichkeit? */
export const Streckendialog: React.FC<{ ist: number; onFertig: (soll: number) => void; onSchliessen: () => void }> = ({ ist, onFertig, onSchliessen }) => {
  const [text, setText] = useState('2');
  const soll = Number(text.replace(',', '.')), gut = Number.isFinite(soll) && soll > 0 && soll <= 1000;
  return (
    <Dialog titel="Wie lang ist die Strecke?" untertitel={`Bisher ${meterText(ist)}. Das ganze Bild wird passend vergrößert oder verkleinert.`} breite="schmal" onSchliessen={onSchliessen} fuss={<><Knopf onClick={onSchliessen}>Abbrechen</Knopf><Knopf art="primaer" className="ml-auto" disabled={!gut} onClick={() => onFertig(soll)}>Übernehmen</Knopf></>}>
      <Eingabe beschriftung="Länge in Metern" inputMode="decimal" value={text} autoFocus autoComplete="off" onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && gut) onFertig(soll); }} />
    </Dialog>
  );
};
