/** Kartograph: Dialoge für Ort, Linie, Maßstab, Kartenbild, Name und Teilen */
import React, { useId, useRef, useState } from 'react';
import { ImageUp } from 'lucide-react';
import { Auswahl, Dialog, Eingabe, Knopf, Textfeld, Wahlknopf } from '../../fundament';
import { NAME_HOECHSTENS } from '../runde/kern';
import { FARBEN, type FarbId } from '../spielbrett/symbole';
import { Bildfehler, bildAusDatei, type FertigesBild } from './bild';
import { EINHEITEN, abstand, ausKm, entfernung, gesamtlaenge, koordinatenStellen, massstabAus, strecke, zahlLesen, zuKm } from './geometrie';
import { NAME_LAENGE, PFEILE, SIGNATUREN, STAERKEN, TEXT_LAENGE, gerundet, type Einheit, type Karte, type Kartenbild, type Linienstil, type Massstab, type Ort, type Pfeil, type Punkt, type Staerke } from './karte';
import { Linienprobe } from './linien';
import { Nadel, ZEICHEN, ZEICHENGRUPPEN, zeichenName } from './zeichen';

/** Am Handy nicht von selbst ins Eingabefeld: Die Bildschirmtastatur verdeckt sonst den halben Dialog */
const mitMaus = (): boolean => typeof window.matchMedia !== 'function' || window.matchMedia('(pointer: fine)').matches;

const Farbwahl: React.FC<{ farbe: FarbId; onFarbe: (f: FarbId) => void }> = ({ farbe, onFarbe }) => (
  <fieldset className="m-0 p-0 border-0 min-w-0">
    <legend className="text-xs text-leise mb-1.5">Farbe</legend>
    <div className="flex flex-wrap gap-1.5">
      {FARBEN.map((f) => (
        <Wahlknopf key={f.id} gewaehlt={farbe === f.id} mittig onClick={() => onFarbe(f.id)} aria-label={f.name} title={f.name} className="w-11 sm:w-auto sm:px-3">
          <span className={`w-5 h-5 rounded-full ${f.grund}`} aria-hidden="true" /><span className="hidden sm:inline text-xs">{f.name}</span>
        </Wahlknopf>
      ))}
    </div>
  </fieldset>
);

// ---------------------------------------------------------------- Ort
export type Ortwahl = Pick<Ort, 'name' | 'beschreibung' | 'zeichen' | 'farbe' | 'x' | 'y'>;
export const OrtDialog: React.FC<{ ort: Ortwahl; neu: boolean; bild: Kartenbild; massstab: Massstab | null; onFertig: (o: Ortwahl) => void; onSchliessen: () => void }> = ({ ort, neu, bild, massstab, onFertig, onSchliessen }) => {
  const [o, setO] = useState(ort);
  // Koordinaten als Text, damit man sie tippen kann; ohne Änderung bleibt die genaue Stelle
  const st = massstab ? koordinatenStellen(massstab) : 0;
  const alsWert = (px: number) => (massstab ? ausKm(px * massstab.kmJePixel, massstab.einheit) : px).toLocaleString('de-DE', { maximumFractionDigits: st, useGrouping: false });
  const [ost, setOst] = useState(alsWert(ort.x));
  const [nord, setNord] = useState(alsWert(ort.y));
  const alsPixel = (text: string, bisher: number, bis: number): number | null => {
    if (text === alsWert(bisher)) return bisher;
    const w = zahlLesen(text);
    if (w === null) return null;
    const px = massstab ? zuKm(w, massstab.einheit) / massstab.kmJePixel : w;
    return px >= -0.05 && px <= bis + 0.05 ? px : null;
  };
  const x = alsPixel(ost, ort.x, bild.breite), y = alsPixel(nord, ort.y, bild.hoehe);
  const einheit = massstab ? EINHEITEN[massstab.einheit].kurz : 'Bildpunkte';
  const fertig = () => { if (x === null || y === null) return; const [a, b] = gerundet([x, y], bild); onFertig({ ...o, name: o.name.trim() || zeichenName(o.zeichen), x: a, y: b }); };
  return (
    <Dialog
      titel={neu ? 'Ort eintragen' : 'Ort ändern'} breite="breit" onSchliessen={onSchliessen}
      fuss={<><Knopf onClick={onSchliessen}>Abbrechen</Knopf><Knopf art="primaer" disabled={x === null || y === null} onClick={fertig}>{neu ? 'Eintragen' : 'Übernehmen'}</Knopf></>}
    >
      <div className="flex items-start gap-4">
        <Nadel zeichen={o.zeichen} farbe={o.farbe} groesse={84} />
        <div className="flex-1 min-w-0 flex flex-col gap-3.5">
          <Eingabe beschriftung="Name" value={o.name} maxLength={NAME_LAENGE} placeholder={zeichenName(o.zeichen)} autoFocus={neu && mitMaus()} onChange={(e) => setO({ ...o, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') fertig(); }} />
          <Farbwahl farbe={o.farbe} onFarbe={(farbe) => setO({ ...o, farbe })} />
        </div>
      </div>
      <Textfeld beschriftung="Beschreibung (freiwillig)" value={o.beschreibung} maxLength={TEXT_LAENGE} onChange={(e) => setO({ ...o, beschreibung: e.target.value })} />
      {ZEICHENGRUPPEN.map((g) => (
        <fieldset key={g.id} className="m-0 p-0 border-0 min-w-0">
          <legend className="text-xs text-leise mb-1.5">{g.titel}</legend>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-1.5">
            {ZEICHEN.filter((z) => z.gruppe === g.id).map((z) => (
              <Wahlknopf key={z.id} gewaehlt={o.zeichen === z.id} mittig onClick={() => setO({ ...o, zeichen: z.id })} className="flex-col! gap-1 px-1">
                <Nadel zeichen={z.id} farbe={o.farbe} groesse={42} /><span className="text-[11px] leading-tight">{z.name}</span>
              </Wahlknopf>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="grid grid-cols-2 gap-3.5">
        <Eingabe beschriftung={`Ost in ${einheit}`} inputMode="decimal" value={ost} aria-invalid={x === null} onChange={(e) => setOst(e.target.value)} />
        <Eingabe beschriftung={`Nord in ${einheit}`} inputMode="decimal" value={nord} aria-invalid={y === null} onChange={(e) => setNord(e.target.value)} />
      </div>
      {(x === null || y === null) && <p role="alert" className="m-0 text-xs text-schrift">Diese Stelle liegt nicht auf der Karte. Sie reicht bis Ost {alsWert(bild.breite)} und Nord {alsWert(bild.hoehe)}.</p>}
    </Dialog>
  );
};

// ---------------------------------------------------------------- Linie
export type Wegwahl = Linienstil & { name: string; beschreibung: string };
export const WegDialog: React.FC<{ weg: Wegwahl; teile: Punkt[][]; neu: boolean; massstab: Massstab | null; onFertig: (w: Wegwahl) => void; onSchliessen: () => void }> = ({ weg, teile, neu, massstab, onFertig, onSchliessen }) => {
  const [w, setW] = useState(weg);
  const fertig = () => onFertig({ ...w, name: w.name.trim() || 'Weg' });
  return (
    <Dialog
      titel={neu ? 'Linie eintragen' : 'Linie ändern'} breite="breit" onSchliessen={onSchliessen}
      untertitel={massstab ? `Länge ${strecke(gesamtlaenge(teile), massstab)}` : undefined}
      fuss={<><Knopf onClick={onSchliessen}>{neu ? 'Verwerfen' : 'Abbrechen'}</Knopf><Knopf art="primaer" onClick={fertig}>{neu ? 'Eintragen' : 'Übernehmen'}</Knopf></>}
    >
      <Eingabe beschriftung="Name" value={w.name} maxLength={NAME_LAENGE} placeholder="Weg" autoFocus={neu && mitMaus()} onChange={(e) => setW({ ...w, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') fertig(); }} />
      <Farbwahl farbe={w.farbe} onFarbe={(farbe) => setW({ ...w, farbe })} />
      <fieldset className="m-0 p-0 border-0 min-w-0">
        <legend className="text-xs text-leise mb-1.5">Signatur</legend>
        <div className="grid grid-cols-3 gap-1.5">
          {SIGNATUREN.map((s) => (
            <Wahlknopf key={s.id} gewaehlt={w.signatur === s.id} mittig onClick={() => setW({ ...w, signatur: s.id })} className="flex-col! gap-1">
              <Linienprobe stil={{ ...w, signatur: s.id }} breite={110} hoehe={30} /><span className="text-[11px]">{s.name}</span>
            </Wahlknopf>
          ))}
        </div>
      </fieldset>
      <div className="grid sm:grid-cols-2 gap-3.5">
        <Auswahl beschriftung="Pfeilspitzen" value={w.pfeil} onChange={(e) => setW({ ...w, pfeil: e.target.value as Pfeil })}>{PFEILE.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Auswahl>
        <Auswahl beschriftung="Stärke" value={w.staerke} onChange={(e) => setW({ ...w, staerke: e.target.value as Staerke })}>{STAERKEN.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Auswahl>
      </div>
      <Textfeld beschriftung="Beschreibung (freiwillig)" value={w.beschreibung} maxLength={TEXT_LAENGE} onChange={(e) => setW({ ...w, beschreibung: e.target.value })} />
    </Dialog>
  );
};

// ---------------------------------------------------------------- Maßstab
export const MassstabDialog: React.FC<{ linie: [Punkt, Punkt]; karte: Karte; onFertig: (m: Massstab) => void; onSchliessen: () => void }> = ({ linie, karte, onFertig, onSchliessen }) => {
  const pixel = abstand(...linie);
  const [einheit, setEinheit] = useState<Einheit>(karte.massstab?.einheit ?? 'km');
  const [wert, setWert] = useState('');
  const w = zahlLesen(wert);
  const m = w !== null && w > 0 ? massstabAus(pixel, w, einheit) : null;
  // ein Bildpunkt daneben an beiden Enden
  const ungenau = (2 / pixel) * 100;
  return (
    <Dialog
      titel="Maßstab einstellen" breite="schmal" onSchliessen={onSchliessen}
      fuss={<><Knopf onClick={onSchliessen}>Abbrechen</Knopf><Knopf art="primaer" disabled={!m} onClick={() => { if (m) onFertig(m); }}>OK</Knopf></>}
    >
      <p className="m-0 text-sm text-schrift leading-relaxed">Wie lang ist die gezogene Linie in Wirklichkeit?</p>
      <div className="grid grid-cols-2 gap-3.5">
        <Eingabe beschriftung="Entfernung" inputMode="decimal" autoFocus value={wert} placeholder="z. B. 100" onChange={(e) => setWert(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && m) onFertig(m); }} />
        <Auswahl beschriftung="Einheit" value={einheit} onChange={(e) => setEinheit(e.target.value as Einheit)}>{(['km', 'meilen'] as const).map((x) => <option key={x} value={x}>{EINHEITEN[x].name}</option>)}</Auswahl>
      </div>
      {m && karte.bild && (
        <p className="m-0 text-sm text-schrift leading-relaxed" aria-live="polite" data-testid="massstab-kontrolle">
          Die ganze Karte wäre damit <strong>{entfernung(karte.bild.breite * m.kmJePixel, einheit)}</strong> breit und <strong>{entfernung(karte.bild.hoehe * m.kmJePixel, einheit)}</strong> hoch.
        </p>
      )}
      {wert.trim() !== '' && !m && <p role="alert" className="m-0 text-xs text-schrift">Trag eine Zahl größer als null ein, zum Beispiel 100 oder 2,5.</p>}
      {ungenau > 2 && <p className="m-0 text-xs text-leise leading-relaxed">Die Linie ist kurz ({Math.round(pixel)} Bildpunkte): Entfernungen können um etwa {Math.round(ungenau)} % abweichen. Zoome für mehr Genauigkeit näher heran oder zieh eine längere Linie.</p>}
      {karte.massstab && (karte.orte.length > 0 || karte.wege.length > 0) && <p className="m-0 text-xs text-leise leading-relaxed">Orte und Linien bleiben an ihrer Stelle, nur die Entfernungen ändern sich.</p>}
    </Dialog>
  );
};

// ---------------------------------------------------------------- Kartenbild
/** Neue Karte anlegen oder das Bild einer vorhandenen austauschen */
export const BildDialog: React.FC<{ karte?: Karte; onFertig: (name: string, b: FertigesBild) => Promise<void>; onSchliessen: () => void }> = ({ karte, onFertig, onSchliessen }) => {
  const [name, setName] = useState(karte?.name ?? '');
  const [b, setB] = useState<FertigesBild | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [darueber, setDarueber] = useState(false);
  const wahl = useRef<HTMLInputElement>(null);
  const wahlId = useId();
  const nimm = async (datei: File | undefined) => {
    if (!datei || laeuft) return;
    setLaeuft(true); setFehler(null); setB(null);
    try {
      setB(await bildAusDatei(datei));
      if (!name.trim()) setName(datei.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, NAME_LAENGE));
    } catch (e) { setFehler(e instanceof Bildfehler ? e.message : 'Das Bild ließ sich nicht verarbeiten. Vielleicht reicht der Speicher dieses Geräts nicht.'); }
    setLaeuft(false);
  };
  const fertig = async () => { if (!b || laeuft) return; setLaeuft(true); await onFertig(name.trim() || 'Karte', b); };
  const verzerrt = b && karte?.bild && Math.abs(b.bild.breite / b.bild.hoehe / (karte.bild.breite / karte.bild.hoehe) - 1) > 0.01;
  return (
    <Dialog
      titel={karte ? 'Kartenbild austauschen' : 'Neue Karte'} onSchliessen={onSchliessen}
      untertitel={karte ? 'Für dieselbe Karte in besserer Auflösung. Orte, Linien und Maßstab wandern mit.' : 'Das Bild bleibt in diesem Browser.'}
      fuss={<><Knopf onClick={onSchliessen}>Abbrechen</Knopf><Knopf art="primaer" disabled={!b || laeuft} onClick={() => void fertig()}>{karte ? 'Austauschen' : 'Karte anlegen'}</Knopf></>}
    >
      <div
        className={`rounded-karte border-2 border-dashed p-4 flex flex-col items-center gap-3 text-center ${darueber ? 'border-gold bg-erhoeht' : 'border-rahmen'}`}
        onDragOver={(e) => { e.preventDefault(); setDarueber(true); }} onDragLeave={() => setDarueber(false)} onDrop={(e) => { e.preventDefault(); setDarueber(false); void nimm(e.dataTransfer.files[0]); }}
      >
        {b?.vorschau ? <img src={b.vorschau} alt="Vorschau der Karte" className="max-h-52 rounded-knopf border border-rahmen" /> : <ImageUp size={36} className="text-leise" aria-hidden />}
        <label htmlFor={wahlId} className="sr-only">Bilddatei der Karte</label>
        <input id={wahlId} ref={wahl} type="file" accept="image/png,image/jpeg,image/webp,image/avif" className="sr-only" tabIndex={-1} onChange={(e) => { void nimm(e.target.files?.[0]); e.target.value = ''; }} />
        <Knopf art={b ? 'neutral' : 'sekundaer'} disabled={laeuft} onClick={() => wahl.current?.click()}>{b ? 'Anderes Bild wählen' : 'Bilddatei wählen'}</Knopf>
        <p className="m-0 text-xs text-leise" role="status">
          {laeuft ? 'Bild wird gelesen …' : b ? `${b.bild.breite.toLocaleString('de-DE')} × ${b.bild.hoehe.toLocaleString('de-DE')} Bildpunkte, ${(b.bild.bytes / 1048576).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB${b.verkleinert ? ' (verkleinert, das Original war zu groß)' : ''}` : 'PNG, JPG oder WebP. Du kannst die Datei auch hierher ziehen.'}
        </p>
      </div>
      {fehler && <p role="alert" className="m-0 p-3 rounded-knopf border border-schaden bg-schaden-grund text-schrift text-sm">{fehler}</p>}
      {verzerrt && <p role="alert" className="m-0 p-3 rounded-knopf border border-erschoepft bg-erschoepft-grund text-schrift text-sm">Dieses Bild hat ein anderes Seitenverhältnis als das bisherige. Orte und Linien können danach daneben liegen, und der Maßstab stimmt nur noch waagerecht.</p>}
      {!karte && <Eingabe beschriftung="Name der Karte" value={name} maxLength={NAME_LAENGE} placeholder="z. B. Lorakis" onChange={(e) => setName(e.target.value)} />}
    </Dialog>
  );
};

// ---------------------------------------------------------------- Name und Teilen
export const NameDialog: React.FC<{ name: string; onFertig: (name: string) => void; onSchliessen: () => void }> = ({ name: bisher, onFertig, onSchliessen }) => {
  const [name, setName] = useState(bisher);
  const fertig = () => { if (name.trim()) onFertig(name.trim()); };
  return (
    <Dialog titel="Karte umbenennen" breite="schmal" onSchliessen={onSchliessen} fuss={<><Knopf onClick={onSchliessen}>Abbrechen</Knopf><Knopf art="primaer" disabled={!name.trim()} onClick={fertig}>Übernehmen</Knopf></>}>
      <Eingabe beschriftung="Name der Karte" value={name} maxLength={NAME_LAENGE} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') fertig(); }} />
    </Dialog>
  );
};

export const TeilenDialog: React.FC<{ name: string; karte: Karte; onFertig: (name: string) => void; onSchliessen: () => void }> = ({ name: bisher, karte, onFertig, onSchliessen }) => {
  const [name, setName] = useState(bisher);
  const fertig = () => { if (name.trim()) onFertig(name.trim()); };
  return (
    <Dialog titel="Karte teilen" breite="schmal" onSchliessen={onSchliessen} fuss={<><Knopf onClick={onSchliessen}>Abbrechen</Knopf><Knopf art="primaer" disabled={!name.trim()} onClick={fertig}>Runde eröffnen</Knopf></>}>
      <p className="m-0 text-sm text-schrift leading-relaxed">Du bekommst einen Code, den du den anderen gibst. Sie sehen „{karte.name}“ mit allen Orten und Linien und können eigene eintragen. Ändern und löschen können sie nur Eigenes, du alles. Ein Rechtsklick auf die Karte lässt die Stelle bei allen aufleuchten, mit gedrückter rechter Taste zeichnest du etwas, das gleich wieder verschwindet.</p>
      <Eingabe beschriftung="Dein Name am Tisch" value={name} maxLength={NAME_HOECHSTENS} autoComplete="off" autoFocus={!bisher} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') fertig(); }} />
      <p className="m-0 text-xs text-leise leading-relaxed">Kartenbild, Orte und Namen gehen verschlüsselt über einen öffentlichen Vermittlungsdienst, der sie nicht lesen kann. Teile Karten aus Büchern nur in deiner eigenen Runde.</p>
    </Dialog>
  );
};
