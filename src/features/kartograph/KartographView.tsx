/**
 * Splittermond Kartograph (Experiment, src/fundament/experimente.ts), geöffnet über die Weltkugel in der Kopfzeile. Vollständig
 * getrennt vom Helden: liest und ändert nichts am Charakter. Karten bleiben im Browser (lager.ts), geteilt wird nur in einer
 * Runde (runde.ts). Diese Datei wird samt OpenLayers erst geladen, wenn jemand den Kartographen öffnet.
 */
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { FileUp, Plus, Trash2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { Abschnittstitel, Eingabe, Karte as Flaeche, Knopf, Marke, Wahlknopf } from '../../fundament';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { NAME_HOECHSTENS } from '../runde/kern';
import { codeAnzeige, codeVollstaendig } from '../runde/vermittlung';
import { Dateifehler, KARTENDATEI_HOECHSTENS } from './datei';
import { BildDialog } from './Dialoge';
import type { Karte } from './karte';
import { Kartentisch } from './Kartentisch';
import { beiNeuemBild, bildHolen, bilderStandLesen, type Kartenkarte } from './lager';
import { kartenrunde, useKartenrunde, type KartenStand } from './runde';
import { useWerkstatt, werkstatt } from './werkstatt';

/** Adresse des Kartenbilds für die Anzeige; null, solange es noch nicht da ist */
function useBildadresse(karte: Karte | null): string | null {
  const stand = useSyncExternalStore(beiNeuemBild, bilderStandLesen, bilderStandLesen);
  const hash = karte?.bild?.hash ?? null;
  const [da, setDa] = useState<{ hash: string; adresse: string } | null>(null);
  const fertig = da !== null && da.hash === hash;
  useEffect(() => {
    if (!hash || fertig) return;
    let gilt = true;
    void bildHolen(hash).then((b) => { if (gilt && b) setDa({ hash, adresse: URL.createObjectURL(new Blob([b.daten as BlobPart], { type: b.typ })) }); });
    return () => { gilt = false; };
  }, [hash, stand, fertig]);
  useEffect(() => () => { if (da) URL.revokeObjectURL(da.adresse); }, [da]);
  return fertig ? da.adresse : null;
}

const Hinweis: React.FC<{ text: string | null }> = ({ text }) => (text ? <p role="alert" className="m-0 p-3 rounded-knopf border border-erschoepft bg-erschoepft-grund text-schrift text-sm">{text}</p> : null);

const datum = (ms: number) => new Date(ms).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });

const Start: React.FC<{ liste: Kartenkarte[] | null; runde: KartenStand; onOeffnen: (id: string) => void; onNeu: () => void; onLaden: () => void }> = ({ liste, runde, onOeffnen, onNeu, onLaden }) => {
  const [ablage] = useState(kartenrunde.ablageLesen);
  const [name, setName] = useState(ablage.name ?? '');
  const [code, setCode] = useState('');
  const [weg, setWeg] = useState<Kartenkarte | null>(null);
  const laeuft = runde.phase === 'verbindet';
  const hostet = runde.rolle === 'host' && (runde.phase === 'laeuft' || runde.phase === 'getrennt');
  const ohneName = !name.trim();
  const beitreten = () => { if (!laeuft && !ohneName && codeVollstaendig(code)) void kartenrunde.trittBei(code, name); };
  const hostKarte = ablage.host && liste?.find((k) => k.id === ablage.host?.karte);
  return (
    <div className="p-3 sm:p-6 max-w-5xl mx-auto w-full flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <Abschnittstitel>Splittermond Kartograph</Abschnittstitel><Marke klein>Experimentell</Marke>
        <p className="m-0 w-full text-sm text-schrift leading-relaxed">Lade eine Karte als Bild hoch, stell den Maßstab ein und trag Orte und Wege ein. Mit einem Code sieht eure Runde dieselbe Karte.</p>
      </div>
      <Hinweis text={runde.hinweis} />
      {hostet && (
        <div className="flex flex-wrap items-center gap-3 p-3 rounded-knopf border border-unverletzt bg-unverletzt-grund text-schrift text-sm" role="status">
          <span className="flex-1 min-w-48">Runde {runde.code} läuft weiter, die anderen sehen „{runde.karte.name}“. Öffnest du eine andere Karte, wechselt sie bei allen.</span>
          <Knopf onClick={() => onOeffnen(runde.karte.id)}>Zurück zur Karte</Knopf>
        </div>
      )}

      <Flaeche className="flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <Abschnittstitel als="h3" className="mr-auto">Deine Karten</Abschnittstitel>
          <Knopf title="Gespeicherte Karte aus einer .json-Datei" onClick={onLaden}><FileUp size={16} aria-hidden /> Karte importieren</Knopf>
          <Knopf art="primaer" title="Neue Karte aus einem Bild anlegen" onClick={onNeu}><Plus size={16} aria-hidden /> Neue Karte</Knopf>
        </div>
        {liste === null ? <p className="m-0 text-sm text-leise" role="status">Karten werden gelesen …</p> : liste.length === 0 ? (
          <p className="m-0 text-sm text-leise leading-relaxed">Noch keine Karte. Eine neue Karte beginnt mit einem Bild als PNG, JPG oder WebP, am besten mit Maßstabsleiste.</p>
        ) : (
          <ul className="m-0 p-0 list-none grid grid-cols-1 min-[480px]:grid-cols-2 md:grid-cols-3 gap-3" aria-label="Deine Karten">
            {liste.map((k) => (
              <li key={k.id} className="relative">
                <Wahlknopf gewaehlt={hostet && runde.karte.id === k.id} onClick={() => onOeffnen(k.id)} className="w-full h-full gap-2" aria-label={`${k.name} öffnen`}>
                  <span className="block w-full h-32 rounded-knopf bg-erhoeht overflow-hidden">{k.vorschau && <img src={k.vorschau} alt="" className="w-full h-full object-cover" />}</span>
                  <span className="block w-full pr-12 min-w-0"><span className="block truncate font-bold text-sm">{k.name}</span><span className="block text-[11px] text-leise">{k.orte} {k.orte === 1 ? 'Ort' : 'Orte'}, {k.wege} {k.wege === 1 ? 'Linie' : 'Linien'} · {datum(k.geaendert)}</span></span>
                </Wahlknopf>
                {!(hostet && runde.karte.id === k.id) && <Knopf nurSymbol className="absolute right-1.5 bottom-1.5" aria-label={`${k.name} löschen`} title="Karte löschen" onClick={() => setWeg(k)}><Trash2 size={16} aria-hidden /></Knopf>}
              </li>
            ))}
          </ul>
        )}
        {liste && liste.length > 0 && <p className="m-0 text-xs text-leise leading-relaxed">Die Karten liegen nur in diesem Browser. Leerst du seine Daten, sind sie weg: Wichtige Karten sicherst du über „Speichern“ als Datei.</p>}
      </Flaeche>

      {!hostet && (
        <Flaeche className="flex flex-col gap-3">
          <Abschnittstitel als="h3">Beitreten</Abschnittstitel>
          <div className="grid sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
            <Eingabe beschriftung="Dein Name am Tisch" value={name} maxLength={NAME_HOECHSTENS} autoComplete="off" disabled={laeuft} onChange={(e) => setName(e.target.value)} />
            <Eingabe
              beschriftung="Code der Karte" value={code} placeholder="ABCD-2345" autoComplete="off" autoCapitalize="characters" spellCheck={false} disabled={laeuft}
              className="font-bold tracking-[0.15em]" onChange={(e) => setCode(codeAnzeige(e.target.value))} onKeyDown={(e) => { if (e.key === 'Enter') beitreten(); }}
            />
            <Knopf art="sekundaer" disabled={laeuft || ohneName || !codeVollstaendig(code)} onClick={beitreten}>Beitreten</Knopf>
          </div>
          {(ablage.gast || hostKarte) && !laeuft && (
            <div className="flex flex-wrap gap-2">
              {ablage.gast && <Knopf onClick={() => void kartenrunde.setzeFort('gast')}>Zurück in Runde {ablage.gast.code}</Knopf>}
              {hostKarte && ablage.host && <Knopf onClick={() => { onOeffnen(hostKarte.id); void kartenrunde.setzeFort('host'); }}>Eigene Runde {ablage.host.code} fortsetzen („{hostKarte.name}“)</Knopf>}
            </div>
          )}
          {laeuft && (
            <div className="flex items-center justify-center gap-3 text-sm text-schrift" role="status">
              {runde.rolle === 'host' ? 'Runde wird eröffnet …' : `Runde ${runde.code} wird gesucht …`}
              <Knopf onClick={() => kartenrunde.trenne()}>Abbrechen</Knopf>
            </div>
          )}
        </Flaeche>
      )}
      {weg && <ConfirmDialog title="Karte löschen?" message={`„${weg.name}“ wird mit allen Orten und Linien aus diesem Browser gelöscht. Das lässt sich nicht rückgängig machen.`} jaText="Löschen" onCancel={() => setWeg(null)} onConfirm={() => { const { id } = weg; setWeg(null); void werkstatt.loesche(id); }} />}
    </div>
  );
};

export const KartographView: React.FC = () => {
  const runde = useKartenrunde();
  const { liste, offen, dauerhaft } = useWerkstatt();
  const [neu, setNeu] = useState(false);
  const [wechsel, setWechsel] = useState<Karte | null>(null);
  const datei = useRef<HTMLInputElement>(null);
  const inRunde = runde.phase === 'laeuft' || runde.phase === 'getrennt';
  const istGast = inRunde && runde.rolle === 'gast';
  const istHost = inRunde && runde.rolle === 'host';
  const karte = istGast ? (runde.karte.bild ? runde.karte : null) : offen;
  const adresse = useBildadresse(karte);

  useEffect(() => { void werkstatt.nimmWiederAuf(); void werkstatt.listeLaden(); }, []);
  // Meldung aus einer Runde, die schon vorbei ist: Der Kartentisch ist dann vielleicht noch offen (Host)
  useEffect(() => { if (runde.hinweis && runde.phase === 'aus' && offen) { toast.error(runde.hinweis); kartenrunde.hinweisWeg(); } }, [runde.hinweis, runde.phase, offen]);

  /** als Host wechselt mit der geöffneten Karte auch die geteilte */
  const zeigen = async (k: Karte) => { if (istHost && k.id !== runde.karte.id) { setWechsel(k); return; } await werkstatt.oeffne(k.id); };
  const oeffnen = async (id: string) => {
    const k = await werkstatt.holen(id);
    if (k) await zeigen(k); else toast.error('Diese Karte lässt sich nicht mehr öffnen.');
  };
  const laden = async (f: File | undefined) => {
    if (!f) return;
    try {
      const vorher = offen;
      if (f.size > KARTENDATEI_HOECHSTENS) throw new Dateifehler('Die Datei ist zu groß für eine Karte (höchstens 30 MB).');
      const k = await werkstatt.laden(await f.text());
      toast.success(`„${k.name}“ importiert`);
      if (istHost) { if (vorher) await werkstatt.oeffne(vorher.id); else werkstatt.schliesse(); setWechsel(k); }
      void werkstatt.listeLaden();
    } catch (e) { toast.error(e instanceof Dateifehler ? e.message : 'Die Datei ließ sich nicht laden.'); }
  };

  return (
    <>
      <input ref={datei} type="file" accept=".json,application/json" className="hidden" aria-label="Kartendatei" onChange={(e) => { void laden(e.target.files?.[0]); e.target.value = ''; }} />
      {istGast && !karte ? (
        <div className="p-6 max-w-xl mx-auto flex flex-col items-center gap-3 text-sm text-schrift">
          <Hinweis text={runde.hinweis} />
          <span role="status">Karte wird geholt …</span>
          <Knopf onClick={() => kartenrunde.verlasse()}>Runde verlassen</Knopf>
        </div>
      ) : karte?.bild ? (
        <Kartentisch key={`${karte.id}-${istGast}`} karte={karte} adresse={adresse} runde={runde} dauerhaft={dauerhaft} onZurueck={() => werkstatt.schliesse()} onLaden={() => datei.current?.click()} />
      ) : (
        <Start liste={liste} runde={runde} onOeffnen={(id) => void oeffnen(id)} onNeu={() => setNeu(true)} onLaden={() => datei.current?.click()} />
      )}
      {neu && <BildDialog onSchliessen={() => setNeu(false)} onFertig={async (name, b) => { const k = await werkstatt.neu(name, b); setNeu(false); if (istHost) kartenrunde.wechsle(k); }} />}
      {wechsel && (
        <ConfirmDialog
          title="Karte wechseln?" message={`Alle in der Runde sehen dann „${wechsel.name}“ statt „${runde.karte.name}“.`} jaText="Wechseln" onCancel={() => setWechsel(null)}
          onConfirm={() => { const k = wechsel; setWechsel(null); void werkstatt.oeffne(k.id).then((x) => { if (x) kartenrunde.wechsle(x); }); }}
        />
      )}
    </>
  );
};
export default KartographView;
