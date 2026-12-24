/** Spielbrett: Fenster zum Speichern und Laden (Aufbau der Datei in datei.ts) */
import React, { useState } from 'react';
import { Download, FolderOpen } from 'lucide-react';
import { Dialog, Eingabe, Knopf } from '../../fundament';
import { BRETTNAME_LAENGE, bilderVon, type Brettdatei } from './datei';
import { istStrich, type Feldelement } from './zeichnung';

const anzahl = (n: number, eins: string, viele: string): string => `${n} ${n === 1 ? eins : viele}`;
export const inhaltText = (figuren: number, z: Feldelement[]): string =>
  [anzahl(figuren, 'Figur', 'Figuren'), anzahl(z.length - z.filter(istStrich).length, 'Bild', 'Bilder'), anzahl(z.filter(istStrich).length, 'Strich', 'Striche')].join(', ');

export const Speicherfenster: React.FC<{ name: string; inhalt: string; onSpeichern: (name: string) => void; onSchliessen: () => void }> = ({ name, inhalt, onSpeichern, onSchliessen }) => {
  const [text, setText] = useState(name);
  const fertig = () => onSpeichern(text.trim() || 'Spielbrett');
  return (
    <Dialog titel="Spielbrett speichern" untertitel={inhalt} breite="schmal" onSchliessen={onSchliessen} fuss={<><Knopf onClick={onSchliessen}>Abbrechen</Knopf><Knopf art="primaer" onClick={fertig}><Download size={16} aria-hidden /> Speichern</Knopf></>}>
      <Eingabe beschriftung="Name" value={text} maxLength={BRETTNAME_LAENGE} autoFocus autoComplete="off" onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') fertig(); }} />
      <p className="m-0 text-xs text-leise leading-relaxed">Eine .json-Datei mit allem, was auf dem Brett ist: Rad, Spielfeld, Zeichnung und Bilder. Du kannst sie in jeder Runde und auf jedem Rechner wieder laden.</p>
    </Dialog>
  );
};

interface LadefensterProps {
  d: Brettdatei;
  /** auf dem Brett liegt schon etwas */
  belegt: boolean;
  /** Namen der Mitspieler, die gerade Figuren auf dem Brett haben */
  mitFiguren: string[];
  onLaden: (behalten: boolean) => void; onSpeichern: () => void; onSchliessen: () => void;
}
export const Ladefenster: React.FC<LadefensterProps> = ({ d, belegt, mitFiguren, onLaden, onSpeichern, onSchliessen }) => {
  const [behalten, setBehalten] = useState(mitFiguren.length > 0);
  const wann = d.gespeichert?.toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <Dialog titel={`„${d.name}“ laden?`} untertitel={[inhaltText(d.brett.figuren.length, d.zeichnung), wann && `gespeichert am ${wann}`].filter(Boolean).join(' · ')} breite="schmal" onSchliessen={onSchliessen}
      fuss={<><Knopf onClick={onSchliessen}>Abbrechen</Knopf><Knopf art="primaer" onClick={() => onLaden(behalten)}><FolderOpen size={16} aria-hidden /> Laden</Knopf></>}>
      {belegt && <p className="m-0 rounded-knopf border border-erschoepft bg-erschoepft-grund px-3 py-2 text-schrift">Das jetzige Brett wird bei allen ersetzt. Das lässt sich nicht zurücknehmen.</p>}
      {mitFiguren.length > 0 && (
        <label className="flex items-start gap-2.5 min-h-11 cursor-pointer text-sm text-schrift">
          <input type="checkbox" className="mt-1" checked={behalten} onChange={(e) => setBehalten(e.target.checked)} />
          <span>Figuren der Mitspieler behalten<span className="block text-xs text-leise">{mitFiguren.join(', ')}: Ihre Figuren bleiben, wo sie stehen. Aus der Datei kommen nur deine.</span></span>
        </label>
      )}
      {belegt && <Knopf eng className="self-start" onClick={onSpeichern}><Download size={15} aria-hidden /> Jetziges Brett erst speichern</Knopf>}
      {!!bilderVon(d.zeichnung).length && <p className="m-0 text-xs text-leise">Die Bilder kommen auch in deine Sammlung.</p>}
    </Dialog>
  );
};
