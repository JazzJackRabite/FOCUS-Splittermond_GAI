/** Kartograph: geöffnete Karte mit Werkzeugen, Orteliste und – in einer Runde – den Leuten am Tisch */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, FileUp, Footprints, Ghost, Grid3x3, Hand, ImageUp, LogOut, Map as MapSymbol, MapPin, Maximize2, Minimize2, Pencil, Radar, Route, Ruler, Share2, Tag, Trash2, Undo2, Waypoints, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { Abschnittstitel, Karte as Flaeche, Knopf, Marke, Wahlknopf } from '../../fundament';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { GROSS_KLASSE, useAbstandOben, useGrossansicht, useVolleBreite } from '../runde/grossansicht';
import { ZU_VIELE } from '../runde/grenzen';
import { neueKennung } from '../runde/vermittlung';
import { FARBEN, type FarbId } from '../spielbrett/symbole';
import { STRICHFARBEN, istStrichfarbe, type Strichfarbe } from '../spielbrett/zeichnung';
import { BildDialog, MassstabDialog, NameDialog, OrtDialog, TeilenDialog, WegDialog, type Ortwahl, type Wegwahl } from './Dialoge';
import { gesamtlaenge, koordinaten, laenge, strecke } from './geometrie';
import { ALLEIN, PUNKTE_HOECHSTENS, TEILE_HOECHSTENS, eintrag, gehoert, platzFuer, punktzahl, type Aktion, type Karte, type Linienstil, type Ort, type Punkt, type Reise, type Urheber, type Weg } from './karte';
import { Kartenflaeche, type Auswahl, type Flaechengriff, type Werkzeug } from './Kartenflaeche';
import { mitte } from './kartenstil';
import { Orteliste } from './Orteliste';
import { letzteReise } from './reise';
import { ReiseDialog, Reisezeit } from './Reisezeit';
import { sichtbar, useVerborgene } from './sichtbar';
import { kartenrunde, type KartenStand } from './runde';
import { werkstatt } from './werkstatt';
import type { ZeichenId } from './zeichen';

type Offen =
  | { art: 'ort'; ort: Ortwahl; id?: string }
  | { art: 'reise'; id: string }
  | { art: 'weg'; weg: Wegwahl; teile: Punkt[][]; id?: string; reise?: Reise }
  | { art: 'massstab'; linie: [Punkt, Punkt] }
  | { art: 'bild' } | { art: 'name' } | { art: 'teilen' }
  | { art: 'frage'; title: string; message: string; jaText: string; ja: () => void };

const ANSICHT = 'fokus_kartograph_ansicht';
/** zuletzt benutzte Farben und Signaturen, Namen und Gitter an oder aus */
interface Ansicht { namen: boolean; gitter: boolean; /** Farbe des Geiststifts; ohne: nach dem Platz in der Runde */ geist?: Strichfarbe; zeichen: ZeichenId; farbe: FarbId; stil: Linienstil }
const VORGABE: Ansicht = { namen: true, gitter: false, zeichen: 'stadt', farbe: 'saphir', stil: { farbe: 'rubin', signatur: 'linie', pfeil: 'ohne', staerke: 'mittel' } };
const ansichtLesen = (): Ansicht => { try { const x = JSON.parse(localStorage.getItem(ANSICHT) ?? '{}') as Partial<Ansicht>; return { ...VORGABE, namen: x.namen !== false, gitter: x.gitter === true, ...(istStrichfarbe(x.geist) ? { geist: x.geist } : {}) }; } catch { return VORGABE; } };

const WERKZEUGE: { id: Werkzeug; name: string; symbol: React.ReactNode; hinweis: string }[] = [
  { id: 'hand', name: 'Auswählen und verschieben', symbol: <Hand size={19} aria-hidden />, hinweis: '' },
  { id: 'marker', name: 'Marker setzen', symbol: <MapPin size={19} aria-hidden />, hinweis: 'Klick auf die Stelle, an der der Marker stehen soll.' },
  { id: 'messen', name: 'Strecke messen', symbol: <Waypoints size={19} aria-hidden />, hinweis: 'Klick die Punkte der Strecke nacheinander an, Doppelklick beendet.' },
  { id: 'weg', name: 'Linie zeichnen', symbol: <Route size={19} aria-hidden />, hinweis: 'Klick die Punkte der Linie nacheinander an, Doppelklick beendet.' },
  { id: 'geist', name: 'Geiststift', symbol: <Ghost size={19} aria-hidden />, hinweis: 'Zieh einen Strich: Alle sehen ihn live, nach ein paar Sekunden verschwindet er.' },
];

export const Kartentisch: React.FC<{ karte: Karte; adresse: string | null; runde: KartenStand; dauerhaft: boolean; onZurueck: () => void; onLaden: () => void }> = ({ karte, adresse, runde, dauerhaft, onZurueck, onLaden }) => {
  const inRunde = runde.phase === 'laeuft' || runde.phase === 'getrennt';
  const istGast = inRunde && runde.rolle === 'gast';
  const istHost = inRunde && runde.rolle === 'host';
  const wer = inRunde && runde.ich ? runde.ich : ALLEIN;
  const bereit = !istGast || runde.phase === 'laeuft';
  const bild = karte.bild!;
  const { massstab } = karte;

  const flaeche = useRef<Flaechengriff>(null);
  const [werkzeug, setWerkzeugRoh] = useState<Werkzeug>('hand');
  const [auswahl, setAuswahl] = useState<Auswahl | null>(null);
  const [offen, setOffen] = useState<Offen | null>(null);
  const [entwurf, setEntwurf] = useState<Punkt[] | null>(null);
  const [messung, setMessung] = useState<Punkt[] | null>(null);
  /** nächste gezeichnete Linie wird ein weiterer Teil dieser */
  const [teilVon, setTeilVon] = useState<string | null>(null);
  const [gross, groesseWechseln] = useGrossansicht('fokus_kartograph_gross');
  const rahmen = useAbstandOben(gross);
  useVolleBreite();
  const [ansicht, setAnsicht] = useState(ansichtLesen);
  const merke = (teil: Partial<Ansicht>) => setAnsicht((a) => { const neu = { ...a, ...teil }; try { localStorage.setItem(ANSICHT, JSON.stringify({ namen: neu.namen, gitter: neu.gitter, geist: neu.geist })); } catch { /* egal */ } return neu; });

  const tu = useCallback((a: Aktion): boolean => {
    const klappt = inRunde ? kartenrunde.fuehreAus(a) : werkstatt.fuehreAus(a);
    if (!klappt) toast.error(a.art === 'weg' ? 'Das geht nicht: Vielleicht haben die Linien dieser Karte zusammen schon zu viele Punkte.' : 'Das geht hier gerade nicht.');
    return klappt;
  }, [inRunde]);
  const darf = useCallback((e: Ort | Weg) => bereit && gehoert(e, wer), [bereit, wer]);
  const darfKarte = !istGast;

  // jede Person beginnt mit einer anderen Farbe, wie auf dem Spielbrett
  const geistfarbe = ansicht.geist ?? FARBEN[Math.max(0, runde.spieler.findIndex((s) => s.id === runde.ich?.id)) % FARBEN.length].id;

  const setWerkzeug = (w: Werkzeug) => {
    setWerkzeugRoh(w);
    if (w !== 'weg') setTeilVon(null);
    if (w !== 'messen') setMessung(null);
    if (w !== 'hand') setAuswahl(null);
  };
  const zurHand = () => setWerkzeug('hand');

  const gewaehlt = auswahl && eintrag(karte, auswahl.id);
  const zuPlanen = offen?.art === 'reise' ? karte.wege.find((w) => w.id === offen.id) : undefined;
  const { verborgen, umschalten, einblenden } = useVerborgene(karte);
  const gepingt = runde.zeigt.map((z) => z.ort).join();
  /** Ausgeblendetes zeigt sich, solange es angewählt ist, einen Abzweig bekommt oder jemand darauf pingt */
  const zuSehen = useMemo(() => sichtbar(karte, verborgen, [auswahl?.id, teilVon, ...gepingt.split(',')]), [karte, verborgen, auswahl?.id, teilVon, gepingt]);
  const auge = useCallback((id: string) => { umschalten(id); if (!verborgen.has(id)) setAuswahl((a) => (a?.id === id ? null : a)); }, [umschalten, verborgen]);
  // was jemand anderes gelöscht hat, ist nicht mehr gewählt
  useEffect(() => { if (auswahl && !gewaehlt) setAuswahl(null); }, [auswahl, gewaehlt]);
  useEffect(() => { if (runde.hinweis && inRunde) { toast.error(runde.hinweis, { duration: Math.max(4_000, runde.hinweis.length * 80) }); kartenrunde.hinweisWeg(); } }, [runde.hinweis, inRunde]);
  // Verbindung weg: angefangene Werkzeuge ablegen, sonst geht die Eingabe ins Leere
  useEffect(() => { if (!bereit) { setWerkzeugRoh('hand'); setTeilVon(null); } }, [bereit]);

  // ---------------------------------------------------------------- Tastatur
  const zeichnet = werkzeug === 'messen' || werkzeug === 'weg';
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (offen || document.querySelector('[role="dialog"]') || (e.target as Element).closest?.('input, textarea, select')) return;
      if (e.key === 'Escape') {
        if (zeichnet && entwurf) flaeche.current?.verwerfen(); else if (werkzeug !== 'hand') zurHand(); else setAuswahl(null);
      } else if (zeichnet && entwurf && e.key === 'Enter' && !(e.target as Element).closest?.('button')) flaeche.current?.abschliessen();
      else if (e.key.toLowerCase() === 'g' && bereit && !entwurf && !e.ctrlKey && !e.metaKey && !e.altKey) setWerkzeug(werkzeug === 'geist' ? 'hand' : 'geist');
      else if (zeichnet && entwurf && e.key === 'Backspace') { e.preventDefault(); flaeche.current?.zurueck(); }
    };
    document.addEventListener('keydown', taste);
    return () => document.removeEventListener('keydown', taste);
  });

  // ---------------------------------------------------------------- Was auf der Karte geschieht
  const linieFertig = (punkte: Punkt[]) => {
    const w = teilVon ? karte.wege.find((x) => x.id === teilVon) : null;
    if (w) {
      if (w.teile.length >= TEILE_HOECHSTENS || punktzahl(w.teile) + punkte.length > PUNKTE_HOECHSTENS) toast.error('Diese Linie hat schon zu viele Punkte.');
      else tu({ art: 'weg', weg: { ...w, teile: [...w.teile, punkte] } });
      zurHand();
      setAuswahl({ art: 'weg', id: w.id, bei: punkte[punkte.length - 1] });
      return;
    }
    if (punkte.length > PUNKTE_HOECHSTENS) { toast.error(`Eine Linie kann höchstens ${PUNKTE_HOECHSTENS} Punkte haben.`); return; }
    setOffen({ art: 'weg', teile: [punkte], weg: { ...ansicht.stil, name: '', beschreibung: '' } });
  };
  const ortSpeichern = (o: Ortwahl, id?: string) => {
    const alt = id ? karte.orte.find((x) => x.id === id) : undefined;
    const ort: Ort = { ...alt, ...o, id: id ?? neueKennung() };
    setOffen(null);
    merke({ zeichen: o.zeichen, farbe: o.farbe });
    if (tu({ art: 'ort', ort })) { zurHand(); setAuswahl({ art: 'ort', id: ort.id }); }
  };
  const wegSpeichern = (w: Wegwahl, teile: Punkt[][], id?: string, reise?: Reise) => {
    const alt = id ? karte.wege.find((x) => x.id === id) : undefined;
    const weg: Weg = { ...(alt ?? { teile, ...(reise ? { reise } : {}) }), ...w, id: id ?? neueKennung() };
    setOffen(null);
    merke({ stil: { farbe: w.farbe, signatur: w.signatur, pfeil: w.pfeil, staerke: w.staerke } });
    if (tu({ art: 'weg', weg })) { zurHand(); setAuswahl({ art: 'weg', id: weg.id }); }
  };
  const aendern = useCallback((e: Ort | Weg) => setOffen('teile' in e
    ? { art: 'weg', id: e.id, teile: e.teile, weg: { name: e.name, beschreibung: e.beschreibung, farbe: e.farbe, signatur: e.signatur, pfeil: e.pfeil, staerke: e.staerke } }
    : { art: 'ort', id: e.id, ort: { name: e.name, beschreibung: e.beschreibung, zeichen: e.zeichen, farbe: e.farbe, x: e.x, y: e.y } }), []);
  const planen = useCallback((w: Weg) => setOffen({ art: 'reise', id: w.id }), []);
  const allesVon = useCallback((von: Urheber) => {
    const orte = karte.orte.filter((o) => o.von?.id === von.id).length, wege = karte.wege.filter((w) => w.von?.id === von.id).length;
    const was = [orte && `${orte} ${orte === 1 ? 'Ort' : 'Orte'}`, wege && `${wege} ${wege === 1 ? 'Linie' : 'Linien'}`].filter(Boolean).join(' und ');
    setOffen({
      art: 'frage', title: `Alles von ${von.name} löschen?`, jaText: 'Löschen', message: `${was} von ${von.name} ${orte + wege === 1 ? 'verschwindet' : 'verschwinden'} von der Karte. Das lässt sich nicht rückgängig machen.`,
      ja: () => { tu({ art: 'loescheVon', von: von.id }); setAuswahl(null); },
    });
  }, [karte.orte, karte.wege, tu]);
  const loeschen = useCallback((e: Ort | Weg) => setOffen({
    art: 'frage', title: 'teile' in e ? 'Linie löschen?' : 'Ort löschen?', jaText: 'Löschen', message: `„${e.name}“ verschwindet ${inRunde ? 'bei allen ' : ''}von der Karte.`,
    ja: () => { tu({ art: 'loesche', id: e.id }); setAuswahl(null); },
  }), [inRunde, tu]);
  const ausListe = useCallback((art: 'ort' | 'weg', id: string) => {
    setWerkzeugRoh('hand'); setTeilVon(null); setMessung(null);
    const e = eintrag(karte, id), bei = e && flaeche.current?.zeige(e);
    setAuswahl({ art, id, ...(art === 'weg' ? { bei } : {}) });
  }, [karte]);
  const pinge = useCallback((id: string) => { if (!kartenrunde.pinge(id)) toast.error(ZU_VIELE.ping, { id: 'zu-viele' }); }, []);

  // ---------------------------------------------------------------- Popup
  const popupBei: Punkt | null = useMemo(() => {
    if (!gewaehlt || werkzeug !== 'hand') return null;
    if (!('teile' in gewaehlt)) return [gewaehlt.x, gewaehlt.y];
    if (auswahl?.bei) return auswahl.bei;
    const [x, y] = mitte(gewaehlt.teile.reduce((a, b) => (laenge(b) > laenge(a) ? b : a)));
    return [x, y];
  }, [gewaehlt, werkzeug, auswahl?.bei]);
  // Linien haben drei Knöpfe: am Handy nur die Symbole, sonst verdeckt das Fenster die Punkte, die man ziehen will
  const knopftext = gewaehlt && 'teile' in gewaehlt ? 'max-sm:sr-only' : '';
  const popup = gewaehlt && (
    <div className={`w-64 ${'teile' in gewaehlt ? 'sm:w-80' : ''} max-w-[72vw] bg-flaeche text-schrift border border-gold rounded-karte shadow-2xl p-3 flex flex-col gap-2`} role="region" aria-label={gewaehlt.name} data-testid="popup">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0 pt-1.5"><h3 className="m-0 font-titel font-bold text-[15px] leading-snug text-gold-hell break-words">{gewaehlt.name}</h3></div>
        <Knopf nurSymbol aria-label="Schließen" title="Schließen" onClick={() => setAuswahl(null)}><X size={16} aria-hidden /></Knopf>
      </div>
      {gewaehlt.beschreibung && <p className="m-0 text-xs leading-relaxed whitespace-pre-line break-words max-h-40 overflow-y-auto">{gewaehlt.beschreibung}</p>}
      {'teile' in gewaehlt ? massstab && <>
        <p className="m-0 text-xs text-leise">Länge: <span className="text-schrift">{strecke(gesamtlaenge(gewaehlt.teile), massstab)}</span>{gewaehlt.teile.length > 1 ? ` in ${gewaehlt.teile.length} Teilen` : ''}</p>
        <Reisezeit km={gesamtlaenge(gewaehlt.teile) * massstab.kmJePixel} knapp reise={gewaehlt.reise} />
        {darf(gewaehlt) && <Wahlknopf gewaehlt={!!gewaehlt.reise} mittig className="text-xs gap-2" title="Reiseoptionen für diese Linie; Strecken und Reisezeit stehen danach dauerhaft daran" onClick={() => planen(gewaehlt)}><Footprints size={14} aria-hidden /> Reise planen</Wahlknopf>}
      </> : <p className="m-0 text-[11px] text-leise tabular-nums">{koordinaten([gewaehlt.x, gewaehlt.y], massstab)}</p>}
      {gewaehlt.von && <p className="m-0 text-[11px] text-leise">Eingetragen von {gewaehlt.von.name}</p>}
      {'teile' in gewaehlt && darf(gewaehlt) && <p className="m-0 text-[11px] text-leise max-sm:hidden">An der Linie ziehen oder klicken fügt einen Punkt ein, Punkte ziehen verschiebt sie, Doppelklick löscht.</p>}
      {inRunde && !('teile' in gewaehlt) && <Knopf eng className="text-xs" disabled={!bereit} title="Der Ort pulsiert kurz bei allen in der Runde" onClick={() => pinge(gewaehlt.id)}><Radar size={14} aria-hidden /> Pingen</Knopf>}
      {darf(gewaehlt) && (
        <div className="flex flex-wrap gap-1.5">
          <Knopf eng className="flex-1 text-xs" onClick={() => aendern(gewaehlt)}><Pencil size={14} aria-hidden /> <span className={knopftext}>Ändern</span></Knopf>
          <Knopf eng className="flex-1 text-xs" onClick={() => loeschen(gewaehlt)}><Trash2 size={14} aria-hidden /> <span className={knopftext}>Löschen</span></Knopf>
          {'teile' in gewaehlt && <>
            <Knopf eng className="flex-1 text-xs whitespace-nowrap" title="Weiteren Teil zeichnen, z. B. einen Abzweig" onClick={() => { const { id } = gewaehlt; setWerkzeug('weg'); setTeilVon(id); }}><Route size={14} aria-hidden /> <span className={knopftext}>Abzweig</span></Knopf>
          </>}
        </div>
      )}
    </div>
  );

  // ---------------------------------------------------------------- Kopfzeile
  const kopieren = () => {
    const klappt = navigator.clipboard?.writeText(runde.code);
    if (!klappt) { toast.error(`Kopieren geht hier nicht. Der Code ist ${runde.code}.`); return; }
    klappt.then(() => toast.success('Code kopiert'), () => toast.error(`Kopieren geht hier nicht. Der Code ist ${runde.code}.`));
  };
  const verlassen = () => setOffen({
    art: 'frage', ...(istHost
      ? { title: 'Runde beenden?', message: 'Die anderen sehen die Karte dann nicht mehr. Sie bleibt mit allem, was eingetragen wurde, bei dir gespeichert.', jaText: 'Runde beenden' }
      : { title: 'Runde verlassen?', message: 'Was du eingetragen hast, bleibt auf der Karte des Hosts. Mit dem Code kannst du wieder beitreten, solange die Runde läuft.', jaText: 'Verlassen' }),
    ja: () => { setWerkzeugRoh('hand'); setAuswahl(null); kartenrunde.verlasse(); },
  });

  const stil = (teilVon && karte.wege.find((w) => w.id === teilVon)) || ansicht.stil;
  const punkte = entwurf ?? messung;
  const km = massstab && punkte && punkte.length > 1 ? laenge(punkte) * massstab.kmJePixel : null;
  const hinweis = werkzeug === 'massstab' ? 'Zieh mit gedrückter Maustaste eine waagerechte Linie, am besten genau entlang der Maßstabsleiste auf der Karte.'
    : teilVon ? 'Zeichne den weiteren Teil. Er gehört dann zur selben Linie.' : WERKZEUGE.find((w) => w.id === werkzeug)!.hinweis;
  const voll = (werkzeug === 'marker' && !platzFuer(karte, 'ort', wer)) || (werkzeug === 'weg' && !teilVon && !platzFuer(karte, 'weg', wer, 2));
  const werkzeugKlasse = 'w-11 p-0!';
  // niedrige Fenster (kleine Laptops): Platz für eine zweite Spalte Werkzeuge, damit die Karte ganz hineinpasst; der Host hat zwei mehr
  const niedrig = darfKarte
    ? 'lg:[@media(max-height:744px)]:grid-cols-[94px_272px_minmax(0,1fr)] lg:[@media(max-height:744px)]:min-h-[340px]'
    : 'lg:[@media(max-height:744px)]:min-h-[352px]';

  return (
    <div className={`${gross ? GROSS_KLASSE : 'p-2 lg:p-3 w-full'} flex flex-col gap-2.5 sm:gap-3`}>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
        {!istGast && <Knopf eng onClick={onZurueck} title="Alle Karten"><MapSymbol size={16} aria-hidden /><span className="max-sm:sr-only">Karten</span></Knopf>}
        <Abschnittstitel className="min-w-0 truncate max-w-[60vw] sm:max-w-xs">{karte.name}</Abschnittstitel>
        {darfKarte && <Knopf nurSymbol aria-label="Karte umbenennen" title="Karte umbenennen" onClick={() => setOffen({ art: 'name' })}><Pencil size={15} aria-hidden /></Knopf>}
        <span className="hidden md:inline-flex"><Marke klein>Experimentell</Marke></span>
        {inRunde && <>
          <span className="flex items-center gap-2">
            <span className="text-xs text-leise max-sm:sr-only">Code</span>
            <strong className="font-titel text-xl tracking-[0.08em] text-schrift whitespace-nowrap" data-testid="kartencode">{runde.code}</strong>
            <Knopf nurSymbol aria-label="Code kopieren" title="Code kopieren" onClick={kopieren}><Copy size={16} aria-hidden /></Knopf>
          </span>
          <span role="status">
            <Marke ton={runde.phase === 'laeuft' ? 'unverletzt' : 'erschoepft'} umbrechen>
              {runde.phase === 'laeuft' ? (istHost ? 'Du hostest' : 'Verbunden') : istHost ? 'Verbindung unterbrochen – wird wiederhergestellt' : 'Host nicht erreichbar – wird weiter gesucht'}
            </Marke>
          </span>
        </>}
        <div className="ml-auto flex flex-wrap gap-1.5 sm:gap-2">
          {!istGast && <>
            <Knopf eng className="max-sm:w-11" title="Karte als .json-Datei speichern" onClick={() => void werkstatt.speichernUnter(karte)}><Download size={16} aria-hidden /><span className="max-sm:sr-only">Speichern</span></Knopf>
            <Knopf eng className="max-sm:w-11" title="Karte aus einer .json-Datei importieren" onClick={onLaden}><FileUp size={16} aria-hidden /><span className="max-sm:sr-only">Importieren</span></Knopf>
          </>}
          <Knopf nurSymbol aria-pressed={gross} aria-label="Großansicht" title={gross ? 'Verkleinern' : 'Großansicht: ohne Kopfzeile und Reiter'} onClick={groesseWechseln}>{gross ? <Minimize2 size={16} aria-hidden /> : <Maximize2 size={16} aria-hidden />}</Knopf>
          {inRunde
            ? <Knopf eng className="max-sm:w-11" title={istHost ? 'Runde beenden' : 'Runde verlassen'} onClick={verlassen}><LogOut size={16} aria-hidden /><span className="max-sm:sr-only">{istHost ? 'Beenden' : 'Verlassen'}</span></Knopf>
            : <Knopf art="primaer" eng disabled={runde.phase === 'verbindet'} onClick={() => setOffen({ art: 'teilen' })}><Share2 size={16} aria-hidden /> {runde.phase === 'verbindet' ? 'Wird geteilt …' : 'Teilen'}</Knopf>}
        </div>
      </div>
      {!dauerhaft && !istGast && <p role="alert" className="m-0 p-3 rounded-knopf border border-erschoepft bg-erschoepft-grund text-schrift text-sm">Dieser Browser speichert die Karte nicht dauerhaft (privates Fenster oder Speicher voll). Sichere sie über „Speichern“ als Datei.</p>}

      <div ref={rahmen} className={`grid gap-2.5 sm:gap-3 lg:grid-cols-[44px_272px_minmax(0,1fr)] ${gross ? 'lg:flex-1 lg:min-h-[420px]' : `lg:h-[calc(100dvh-var(--oben,228px)-20px)] lg:min-h-[460px] ${niedrig}`}`}>
        <div role="toolbar" aria-label="Werkzeuge" className="flex flex-wrap lg:flex-col lg:content-start gap-1.5 min-h-0">
          {WERKZEUGE.map((w) => (
            <Wahlknopf key={w.id} gewaehlt={werkzeug === w.id && !teilVon} mittig aria-label={w.name} title={w.id === 'geist' ? 'Geiststift (G): zeigen, ohne etwas zu hinterlassen' : w.name} disabled={!bereit && w.id !== 'hand' && w.id !== 'messen'} className={werkzeugKlasse} onClick={() => { setTeilVon(null); setWerkzeug(werkzeug === w.id ? 'hand' : w.id); }}>{w.symbol}</Wahlknopf>
          ))}
          {darfKarte && <>
            <span className="hidden lg:block border-rahmen border-t self-stretch" aria-hidden="true" />
            <Wahlknopf gewaehlt={werkzeug === 'massstab'} mittig aria-label="Maßstab einstellen" title="Maßstab einstellen" className={werkzeugKlasse} onClick={() => setWerkzeug(werkzeug === 'massstab' ? 'hand' : 'massstab')}><Ruler size={19} aria-hidden /></Wahlknopf>
            <Knopf nurSymbol aria-label="Kartenbild austauschen" title="Kartenbild austauschen" onClick={() => setOffen({ art: 'bild' })}><ImageUp size={18} aria-hidden /></Knopf>
          </>}
          <span className="hidden lg:block border-rahmen border-t self-stretch" aria-hidden="true" />
          <Wahlknopf gewaehlt={ansicht.namen} mittig aria-label="Namen zeigen" title="Namen zeigen" className={werkzeugKlasse} onClick={() => merke({ namen: !ansicht.namen })}><Tag size={18} aria-hidden /></Wahlknopf>
          <Wahlknopf gewaehlt={ansicht.gitter && !!massstab} disabled={!massstab} mittig aria-label="Koordinatengitter zeigen" title={massstab ? 'Koordinatengitter zeigen' : 'Koordinatengitter: braucht zuerst einen Maßstab'} className={werkzeugKlasse} onClick={() => merke({ gitter: !ansicht.gitter })}><Grid3x3 size={18} aria-hidden /></Wahlknopf>
        </div>

        <div className="order-3 lg:order-none flex flex-col gap-2.5 sm:gap-3 min-h-0">
          <Orteliste karte={karte} auswahl={auswahl?.id ?? null} darf={darf} onWaehlen={ausListe} onAendern={aendern} onLoeschen={loeschen} onPing={inRunde && bereit ? pinge : undefined} verborgen={verborgen} onAuge={auge} onEinblenden={einblenden} onReise={massstab ? planen : undefined} onAllesVon={darfKarte ? allesVon : undefined} />
          {inRunde && (
            <Flaeche className="p-3! flex flex-col gap-2 shrink-0">
              <Abschnittstitel als="h3" className="text-sm!">Am Tisch</Abschnittstitel>
              <ul className="m-0 p-0 list-none flex flex-wrap gap-1.5">
                {runde.spieler.map((s) => <li key={s.id}><Marke klein ton={s.da ? 'unverletzt' : 'neutral'}>{s.name}{s.host ? ' · Host' : ''}{s.id === runde.ich?.id ? ' · du' : ''}{s.da ? '' : ' · weg'}</Marke></li>)}
              </ul>
              <p className="m-0 text-xs text-leise leading-relaxed">Rechtsklick pingt eine Stelle bei allen, mit gedrückter rechter Taste zeichnest du mit dem Geiststift. Mit dem Finger: lange drücken oder das Werkzeug nehmen.</p>
              {istHost && runde.spieler.length === 1 && <p className="m-0 text-xs text-leise leading-relaxed">Gib den Code weiter: Einstellungen → Allgemein → Experimentelle Inhalte → Kartograph, dann auf die Weltkugel und unter „Beitreten“ eintragen.</p>}
            </Flaeche>
          )}
        </div>

        <div className="relative h-[62vh] min-h-[340px] lg:h-auto lg:min-h-0">
          {adresse ? (
            <Kartenflaeche
              ref={flaeche} karte={zuSehen} bild={bild} adresse={adresse} werkzeug={werkzeug} stil={stil} auswahl={auswahl} darfVerschieben={!!gewaehlt && darf(gewaehlt)}
              namen={ansicht.namen} gitter={ansicht.gitter} zeigt={runde.zeigt} messung={messung} massstabslinie={offen?.art === 'massstab' ? offen.linie : null}
              onAuswahl={setAuswahl} onEntwurf={setEntwurf} onMessung={setMessung} onLinie={linieFertig} onPing={([x, y], ort) => { if (!kartenrunde.zeigeAuf(x, y, ort)) toast.error(ZU_VIELE.ping, { id: 'zu-viele' }); }}
              geister={runde.geister} geistfarbe={geistfarbe} onGeist={(id, g, ab) => { const gut = kartenrunde.zeigeGeist(id, g, ab); if (!gut) toast.error(ZU_VIELE.strich, { id: 'zu-viele' }); return gut; }}
              onOrt={([x, y]) => { if (!voll) setOffen({ art: 'ort', ort: { name: '', beschreibung: '', zeichen: ansicht.zeichen, farbe: ansicht.farbe, x, y } }); }}
              onVerschoben={(id, [x, y]) => { const o = karte.orte.find((e) => e.id === id); if (o) tu({ art: 'ort', ort: { ...o, x, y } }); }}
              onPunkte={(id, teile) => {
                const w = karte.wege.find((e) => e.id === id);
                if (!teile.length) { toast.error('Eine Linie braucht mindestens zwei Punkte. Die ganze Linie entfernst du mit „Löschen“.'); return false; }
                if (punktzahl(teile) > PUNKTE_HOECHSTENS) { toast.error(`Eine Linie kann höchstens ${PUNKTE_HOECHSTENS} Punkte haben.`); return false; }
                if (!w || !tu({ art: 'weg', weg: { ...w, teile } })) return false;
                // das Infofenster bleibt beim Bearbeiten, wo es ist, statt der Mitte der Linie zu folgen
                if (popupBei && !auswahl?.bei) setAuswahl({ art: 'weg', id, bei: popupBei });
                return true;
              }}
              onMassstab={(a, b) => { if (b[0] - a[0] < 5) toast.error('Die Linie ist zu kurz. Zieh sie mit gedrückter Maustaste nach rechts oder links.'); else setOffen({ art: 'massstab', linie: [a, b] }); }}
              popup={popup} popupBei={popupBei}
            >
              {(werkzeug !== 'hand' || (!massstab && darfKarte && !gewaehlt)) && (
                <div className="absolute left-2 top-2 right-16 z-10 pointer-events-none">
                  <div className="inline-flex flex-col gap-2 max-w-md bg-flaeche border border-rahmen rounded-karte p-2.5 text-xs text-schrift shadow-2xl pointer-events-auto" data-testid="hilfe">
                    {werkzeug === 'hand' ? <p className="m-0">Für Entfernungen fehlt noch der Maßstab.</p>
                      : voll ? <p className="m-0">Mehr passt nicht auf diese Karte.</p>
                        : km !== null && zeichnet ? <p className="m-0 text-sm" aria-live="polite" data-testid="messergebnis">{werkzeug === 'messen' ? 'Strecke' : 'Länge'}: <strong>{strecke(laenge(punkte!), massstab!)}</strong></p>
                          : <p className="m-0 leading-relaxed">{werkzeug === 'messen' && !massstab ? 'Ohne Maßstab gibt es keine Entfernung.' : hinweis}{werkzeug === 'geist' && <span className="max-sm:hidden"> Ohne Werkzeug geht es jederzeit mit gedrückter rechter Maustaste.</span>}</p>}
                    {werkzeug === 'messen' && km !== null && !entwurf && <Reisezeit km={km} />}
                    {werkzeug === 'geist' && (
                      <div role="group" aria-label="Farbe des Geiststifts" className="flex gap-0.5">
                        {STRICHFARBEN.map((f) => (
                          <Wahlknopf key={f.id} gewaehlt={geistfarbe === f.id} mittig aria-label={f.name} title={f.name} className="w-9 p-0!" onClick={() => merke({ geist: f.id })}>
                            <svg width={18} height={18} viewBox="-9 -9 18 18" aria-hidden="true"><circle r={8} className={f.flaeche} /></svg>
                          </Wahlknopf>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      {entwurf && <>
                        <Knopf eng art="sekundaer" onClick={() => flaeche.current?.abschliessen()}><Check size={15} aria-hidden /> Fertig</Knopf>
                        <Knopf eng className="max-sm:w-11" title="Letzten Punkt zurücknehmen" onClick={() => flaeche.current?.zurueck()}><Undo2 size={15} aria-hidden /><span className="max-sm:sr-only">Punkt zurück</span></Knopf>
                      </>}
                      {!massstab && !entwurf && darfKarte && (werkzeug === 'hand' || werkzeug === 'messen') && <Knopf eng art="sekundaer" onClick={() => setWerkzeug('massstab')}><Ruler size={15} aria-hidden /> Maßstab einstellen</Knopf>}
                      {messung && !entwurf && bereit && <Knopf eng onClick={() => { const p = messung; setMessung(null); setTeilVon(null); setOffen({ art: 'weg', teile: [p], weg: { ...ansicht.stil, name: '', beschreibung: '' }, reise: letzteReise() }); }}><Route size={15} aria-hidden /> Als Linie eintragen</Knopf>}
                      {werkzeug !== 'hand' && <Knopf eng className="max-sm:w-11" title="Werkzeug weglegen" onClick={zurHand}><X size={15} aria-hidden /><span className="max-sm:sr-only">Beenden</span></Knopf>}
                    </div>
                  </div>
                </div>
              )}
            </Kartenflaeche>
          ) : (
            <div className="absolute inset-0 rounded-karte border border-rahmen bg-erhoeht flex flex-col items-center justify-center gap-3 p-6 text-center" role="status">
              <p className="m-0 text-sm text-schrift">{runde.bildfortschritt ? 'Kartenbild wird übertragen …' : 'Karte wird geladen …'}</p>
              {runde.bildfortschritt && <>
                <div role="progressbar" aria-label="Übertragung des Kartenbilds" aria-valuemin={0} aria-valuemax={runde.bildfortschritt.von} aria-valuenow={runde.bildfortschritt.geladen} className="w-56 h-2 rounded-full bg-seite overflow-hidden">
                  <div className="h-full bg-gold transition-[width]" style={{ width: `${(runde.bildfortschritt.geladen / runde.bildfortschritt.von) * 100}%` }} />
                </div>
                <p className="m-0 text-xs text-leise tabular-nums">{Math.round((runde.bildfortschritt.geladen / runde.bildfortschritt.von) * 100)} % von {(runde.bildfortschritt.von / 1048576).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB</p>
              </>}
            </div>
          )}
        </div>
      </div>

      {offen?.art === 'ort' && <OrtDialog ort={offen.ort} neu={!offen.id} bild={bild} massstab={massstab} onFertig={(o) => ortSpeichern(o, offen.id)} onSchliessen={() => setOffen(null)} />}
      {offen?.art === 'weg' && <WegDialog weg={offen.weg} teile={offen.teile} neu={!offen.id} massstab={massstab} onFertig={(w) => wegSpeichern(w, offen.teile, offen.id, offen.reise)} onSchliessen={() => setOffen(null)} />}
      {offen?.art === 'reise' && massstab && zuPlanen && (
        <ReiseDialog
          key={zuPlanen.id} name={zuPlanen.name} km={gesamtlaenge(zuPlanen.teile) * massstab.kmJePixel} massstab={massstab} reise={zuPlanen.reise} onSchliessen={() => setOffen(null)}
          onFertig={(reise) => { const { reise: _alt, ...ohne } = zuPlanen; setOffen(null); tu({ art: 'weg', weg: reise ? { ...ohne, reise } : ohne }); }}
        />
      )}
      {offen?.art === 'massstab' && <MassstabDialog linie={offen.linie} karte={karte} onFertig={(m) => { setOffen(null); if (tu({ art: 'massstab', massstab: m })) { zurHand(); toast.success('Maßstab eingestellt'); } }} onSchliessen={() => setOffen(null)} />}
      {offen?.art === 'bild' && <BildDialog karte={karte} onSchliessen={() => setOffen(null)} onFertig={async (_n, b) => { await werkstatt.bildAblegen(karte, b); tu({ art: 'bild', bild: b.bild }); setOffen(null); }} />}
      {offen?.art === 'name' && <NameDialog name={karte.name} onSchliessen={() => setOffen(null)} onFertig={(name) => { setOffen(null); if (name !== karte.name) tu({ art: 'name', name }); }} />}
      {offen?.art === 'teilen' && <TeilenDialog name={kartenrunde.ablageLesen().name ?? ''} karte={karte} onSchliessen={() => setOffen(null)} onFertig={(name) => { setOffen(null); void kartenrunde.teile(karte, name); }} />}
      {offen?.art === 'frage' && <ConfirmDialog title={offen.title} message={offen.message} jaText={offen.jaText} onCancel={() => setOffen(null)} onConfirm={() => { const { ja } = offen; setOffen(null); ja(); }} />}
    </div>
  );
};
