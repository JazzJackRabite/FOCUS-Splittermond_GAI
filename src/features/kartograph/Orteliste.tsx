/** Kartograph: Liste der Orte und Linien neben der Karte – suchen, hinspringen, ändern, löschen */
import React, { useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, Footprints, Pencil, Radar, Trash2 } from 'lucide-react';
import { Eingabe, Karte as Flaeche, Knopf, Rollbereich, Wahlknopf } from '../../fundament';
import { gesamtlaenge, strecke } from './geometrie';
import { useRegelwerk } from '../../regelwerk/RegelwerkContext';
import type { Karte, Massstab, Ort, Urheber, Weg } from './karte';
import { reiseErgebnis } from './reise';
import { Linienprobe } from './linien';
import { Nadel, zeichenName } from './zeichen';

type Art = 'ort' | 'weg';
const vergleich = new Intl.Collator('de', { numeric: true });
const nachName = (a: { name: string }, b: { name: string }) => vergleich.compare(a.name, b.name);

interface Griffe {
  onWaehlen: (art: Art, id: string) => void;
  onAendern: (e: Ort | Weg) => void;
  onLoeschen: (e: Ort | Weg) => void;
  /** nur in einer Runde: Ort bei allen pulsieren lassen */
  onPing?: (id: string) => void;
  onAuge: (id: string) => void;
  /** nur mit Maßstab: Reiseoptionen einer Linie */
  onReise?: (w: Weg) => void;
  /** nur für den Besitzer der Karte: alles löschen, was diese Person eingetragen hat */
  onAllesVon?: (von: Urheber) => void;
}
/** Eine Zeile zeichnet sich nur neu, wenn sich ihr Eintrag ändert: Bei einigen Hundert kostet jede Änderung sonst spürbar Zeit. */
const Zeile = React.memo<Griffe & { e: Ort | Weg; massstab: Massstab | null; gewaehlt: boolean; darf: boolean; verborgen: boolean }>(({ e, massstab, gewaehlt, darf, verborgen, onWaehlen, onAendern, onLoeschen, onPing, onAuge, onReise, onAllesVon }) => {
  useRegelwerk(); // Reisezeiten, sobald das Regelpaket da ist
  const weg = 'teile' in e ? e : null, { name, von } = e;
  const l = weg && massstab ? gesamtlaenge(weg.teile) : 0;
  const unten = [weg && massstab && strecke(l, massstab), weg?.reise && massstab && reiseErgebnis(l * massstab.kmJePixel, weg.reise)?.dauer, e.beschreibung.split('\n')[0], von && `von ${von.name}`].filter(Boolean).join(' · ');
  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-stretch gap-1">
        <Wahlknopf gewaehlt={gewaehlt} onClick={() => onWaehlen(weg ? 'weg' : 'ort', e.id)} className="flex-row! items-center gap-2 py-1.5 flex-1 min-w-0">
          <span className={verborgen ? 'opacity-40' : undefined}>{'teile' in e ? <Linienprobe stil={{ ...e, staerke: 'duenn' }} breite={52} hoehe={24} /> : <Nadel zeichen={e.zeichen} farbe={e.farbe} groesse={34} />}</span>
          <span className="min-w-0 flex-1 text-xs"><span className={`block truncate font-bold ${verborgen ? 'text-leise' : ''}`}>{name}{verborgen && <span className="sr-only"> (ausgeblendet)</span>}</span>{unten && <span className="text-[11px] leading-tight text-leise line-clamp-2">{unten}</span>}</span>
        </Wahlknopf>
        <Knopf nurSymbol className="shrink-0" aria-label={`${name} ${verborgen ? 'einblenden' : 'ausblenden'}`} title={verborgen ? 'Auf deiner Karte einblenden' : 'Auf deiner Karte ausblenden'} onClick={() => onAuge(e.id)}>{verborgen ? <EyeOff size={15} className="text-leise" aria-hidden /> : <Eye size={15} aria-hidden />}</Knopf>
      </div>
      {gewaehlt && <>
        {darf && (
          <div className="flex gap-1.5">
            <Knopf eng className="flex-1 text-xs" onClick={() => onAendern(e)} aria-label={`${name} ändern`}><Pencil size={14} aria-hidden /> Ändern</Knopf>
            <Knopf eng className="flex-1 text-xs" onClick={() => onLoeschen(e)} aria-label={`${name} löschen`}><Trash2 size={14} aria-hidden /> Löschen</Knopf>
          </div>
        )}
        {weg && onReise && darf && <Wahlknopf gewaehlt={!!weg.reise} mittig className="text-xs gap-2" onClick={() => onReise(weg)}><Footprints size={14} aria-hidden /> Reise planen</Wahlknopf>}
        {!weg && onPing && <Knopf eng className="text-xs" onClick={() => onPing(e.id)} aria-label={`${name} pingen`} title="Der Ort pulsiert kurz bei allen in der Runde"><Radar size={14} aria-hidden /> Pingen</Knopf>}
        {von && onAllesVon && <Knopf eng className="text-xs" onClick={() => onAllesVon(von)}><Trash2 size={14} aria-hidden /> Alles von {von.name} löschen</Knopf>}
      </>}
    </li>
  );
});
Zeile.displayName = 'Zeile';

export const Orteliste = React.memo<Griffe & {
  karte: Karte;
  auswahl: string | null;
  darf: (e: Ort | Weg) => boolean;
  /** auf der eigenen Karte ausgeblendet */
  verborgen: ReadonlySet<string>;
  onEinblenden: (ids: string[]) => void;
}>(({ karte, auswahl, darf, verborgen, onEinblenden, ...griffe }) => {
  // die Zeilen bekommen immer dieselben Funktionen, sonst zeichneten sich alle bei jeder Änderung der Karte neu
  const jetzt = useRef<Griffe>(griffe);
  jetzt.current = griffe;
  const pingen = !!griffe.onPing, reisen = !!griffe.onReise, raeumen = !!griffe.onAllesVon;
  const fest = useMemo((): Griffe => ({
    onWaehlen: (art, id) => jetzt.current.onWaehlen(art, id), onAendern: (e) => jetzt.current.onAendern(e), onLoeschen: (e) => jetzt.current.onLoeschen(e), onAuge: (id) => jetzt.current.onAuge(id),
    ...(pingen ? { onPing: (id) => jetzt.current.onPing?.(id) } : {}), ...(reisen ? { onReise: (w) => jetzt.current.onReise?.(w) } : {}), ...(raeumen ? { onAllesVon: (v) => jetzt.current.onAllesVon?.(v) } : {}),
  }), [pingen, reisen, raeumen]);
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
            {zeilen.map((e) => <Zeile key={e.id} e={e} massstab={karte.massstab} gewaehlt={auswahl === e.id} darf={darf(e)} verborgen={verborgen.has(e.id)} {...fest} />)}
          </ul>
        </Rollbereich>
      )}
      {zu.length > 0 && <Knopf eng className="text-xs" onClick={() => onEinblenden(zu.map((e) => e.id))}><Eye size={14} aria-hidden /> Alle einblenden ({zu.length})</Knopf>}
    </Flaeche>
  );
});
Orteliste.displayName = 'Orteliste';
