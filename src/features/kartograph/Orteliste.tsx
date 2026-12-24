/** Kartograph: Liste der Orte und Linien neben der Karte – suchen, hinspringen, ändern, löschen */
import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, Footprints, Pencil, Radar, Trash2 } from 'lucide-react';
import { Eingabe, Karte as Flaeche, Knopf, Rollbereich, Wahlknopf } from '../../fundament';
import { gesamtlaenge, strecke } from './geometrie';
import { useRegelwerk } from '../../regelwerk/RegelwerkContext';
import type { Karte, Ort, Weg } from './karte';
import { reiseErgebnis } from './reise';
import { Linienprobe } from './linien';
import { Nadel, zeichenName } from './zeichen';

type Art = 'ort' | 'weg';
const nachName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'de', { numeric: true });

const Zeile: React.FC<{ bild: React.ReactNode; name: string; unten: string; gewaehlt: boolean; darf: boolean; onWaehlen: () => void; onAendern: () => void; onLoeschen: () => void; verborgen: boolean; onAuge: () => void; mehr?: React.ReactNode }> = ({ bild, name, unten, gewaehlt, darf, onWaehlen, onAendern, onLoeschen, verborgen, onAuge, mehr }) => (
  <li className="flex flex-col gap-1">
    <div className="flex items-stretch gap-1">
      <Wahlknopf gewaehlt={gewaehlt} onClick={onWaehlen} className="flex-row! items-center gap-2 py-1.5 flex-1 min-w-0">
        <span className={verborgen ? 'opacity-40' : undefined}>{bild}</span>
        <span className="min-w-0 flex-1 text-xs"><span className={`block truncate font-bold ${verborgen ? 'text-leise' : ''}`}>{name}{verborgen && <span className="sr-only"> (ausgeblendet)</span>}</span>{unten && <span className="text-[11px] leading-tight text-leise line-clamp-2">{unten}</span>}</span>
      </Wahlknopf>
      <Knopf nurSymbol className="shrink-0" aria-label={`${name} ${verborgen ? 'einblenden' : 'ausblenden'}`} title={verborgen ? 'Auf deiner Karte einblenden' : 'Auf deiner Karte ausblenden'} onClick={onAuge}>{verborgen ? <EyeOff size={15} className="text-leise" aria-hidden /> : <Eye size={15} aria-hidden />}</Knopf>
    </div>
    {gewaehlt && darf && (
      <div className="flex gap-1.5">
        <Knopf eng className="flex-1 text-xs" onClick={onAendern} aria-label={`${name} ändern`}><Pencil size={14} aria-hidden /> Ändern</Knopf>
        <Knopf eng className="flex-1 text-xs" onClick={onLoeschen} aria-label={`${name} löschen`}><Trash2 size={14} aria-hidden /> Löschen</Knopf>
      </div>
    )}
    {gewaehlt && mehr}
  </li>
);

export const Orteliste = React.memo<{
  karte: Karte;
  auswahl: string | null;
  darf: (e: Ort | Weg) => boolean;
  onWaehlen: (art: Art, id: string) => void;
  onAendern: (e: Ort | Weg) => void;
  onLoeschen: (e: Ort | Weg) => void;
  /** nur in einer Runde: Ort bei allen pulsieren lassen */
  onPing?: (id: string) => void;
  /** auf der eigenen Karte ausgeblendet */
  verborgen: ReadonlySet<string>;
  onAuge: (id: string) => void;
  onEinblenden: (ids: string[]) => void;
  /** nur mit Maßstab: Reiseoptionen einer Linie */
  onReise?: (w: Weg) => void;
}>(({ karte, auswahl, darf, onWaehlen, onAendern, onLoeschen, onPing, verborgen, onAuge, onEinblenden, onReise }) => {
  useRegelwerk(); // Reisezeiten, sobald das Regelpaket da ist
  const [wahl, setArt] = useState<Art>('ort');
  const [suche, setSuche] = useState('');
  // was auf der Karte angeklickt wurde, ist auch in der Liste zu sehen
  const [zuletzt, setZuletzt] = useState(auswahl);
  if (auswahl !== zuletzt) {
    setZuletzt(auswahl);
    if (auswahl && karte.wege.some((w) => w.id === auswahl)) setArt('weg'); else if (auswahl) setArt('ort');
  }
  const passt = useMemo(() => {
    const s = suche.trim().toLocaleLowerCase('de');
    return (...texte: string[]) => !s || texte.some((t) => t.toLocaleLowerCase('de').includes(s));
  }, [suche]);
  const orte = useMemo(() => karte.orte.filter((o) => passt(o.name, o.beschreibung, zeichenName(o.zeichen), o.von?.name ?? '')).sort(nachName), [karte.orte, passt]);
  const wege = useMemo(() => karte.wege.filter((w) => passt(w.name, w.beschreibung, w.von?.name ?? '')).sort(nachName), [karte.wege, passt]);
  const zeilen = wahl === 'ort' ? orte : wege;
  const alle = wahl === 'ort' ? karte.orte.length : karte.wege.length;
  const zu = (wahl === 'ort' ? karte.orte : karte.wege).filter((e) => verborgen.has(e.id));
  const von = (e: Ort | Weg) => (e.von ? `von ${e.von.name}` : '');
  return (
    <Flaeche className="p-3! flex flex-col gap-2.5 min-h-0 lg:flex-1" aria-label="Orte und Linien">
      <div className="grid grid-cols-2 gap-1.5">
        <Wahlknopf gewaehlt={wahl === 'ort'} mittig onClick={() => setArt('ort')} className="text-xs">Orte ({karte.orte.length})</Wahlknopf>
        <Wahlknopf gewaehlt={wahl === 'weg'} mittig onClick={() => setArt('weg')} className="text-xs">Linien ({karte.wege.length})</Wahlknopf>
      </div>
      {alle > 5 && <Eingabe beschriftung={wahl === 'ort' ? 'Orte suchen' : 'Linien suchen'} beschriftungVerborgen type="search" placeholder="Suchen" value={suche} onChange={(e) => setSuche(e.target.value)} />}
      {zeilen.length === 0 ? (
        <p className="m-0 text-xs text-leise leading-relaxed">{alle > 0 ? 'Nichts gefunden.' : wahl === 'ort' ? 'Noch keine Orte. Wähle das Marker-Werkzeug und klick auf die Karte.' : 'Noch keine Linien. Wähle das Linien-Werkzeug und klick die Punkte nacheinander an.'}</p>
      ) : (
        <Rollbereich beschriftung={wahl === 'ort' ? 'Orteliste' : 'Linienliste'} className="max-h-80 lg:max-h-none lg:flex-1 min-h-0">
          <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
            {zeilen.map((e) => (
              <Zeile
                key={e.id} name={e.name} gewaehlt={auswahl === e.id} darf={darf(e)} verborgen={verborgen.has(e.id)} onAuge={() => onAuge(e.id)}
                bild={'teile' in e ? <Linienprobe stil={{ ...e, staerke: 'duenn' }} breite={52} hoehe={24} /> : <Nadel zeichen={e.zeichen} farbe={e.farbe} groesse={34} />}
                unten={['teile' in e && karte.massstab ? strecke(gesamtlaenge(e.teile), karte.massstab) : '', 'teile' in e && karte.massstab && e.reise ? reiseErgebnis(gesamtlaenge(e.teile) * karte.massstab.kmJePixel, e.reise)?.dauer ?? '' : '', e.beschreibung.split('\n')[0], von(e)].filter(Boolean).join(' · ')}
                onWaehlen={() => onWaehlen(wahl, e.id)} onAendern={() => onAendern(e)} onLoeschen={() => onLoeschen(e)}
                mehr={'teile' in e ? onReise && darf(e) && <Wahlknopf gewaehlt={!!e.reise} mittig className="text-xs gap-2" onClick={() => onReise(e)}><Footprints size={14} aria-hidden /> Reise planen</Wahlknopf> : onPing && <Knopf eng className="text-xs" onClick={() => onPing(e.id)} aria-label={`${e.name} pingen`} title="Der Ort pulsiert kurz bei allen in der Runde"><Radar size={14} aria-hidden /> Pingen</Knopf>}
              />
            ))}
          </ul>
        </Rollbereich>
      )}
      {zu.length > 0 && <Knopf eng className="text-xs" onClick={() => onEinblenden(zu.map((e) => e.id))}><Eye size={14} aria-hidden /> Alle einblenden ({zu.length})</Knopf>}
    </Flaeche>
  );
});
Orteliste.displayName = 'Orteliste';
