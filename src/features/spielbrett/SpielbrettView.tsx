/**
 * Reiter „Spielbrett“ (Experiment, src/fundament/experimente.ts): Rad der Zeit und Spielfeld für die ganze Runde.
 * Gebaut für den Rechner: Das Brett ist so breit wie die anderen Reiter und füllt das Fenster in der Höhe, daneben eine Spalte mit eigener Rolle.
 * Eine Figur kann für den eigenen Charakter stehen (eigener.ts): Dann lässt sich hier seine Initiative würfeln, seine Handlungen
 * rücken sie weiter, und ihr Menü bewegt sie mit Strecke und Ticks (Bewegen.tsx). Vom Charakter geht nichts an die Runde außer dem Namen der Figur.
 */
import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Copy, Dices, Download, FolderOpen, Images, LogOut, Maximize2, Minimize2, PanelRightClose, PanelRightOpen, Pencil, Plus, Swords, Trash2, Undo2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { Abschnittstitel, Auswahl, Eingabe, Karte, Knopf, Marke, Rollbereich, Wahlknopf } from '../../fundament';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { VorbereitungHinweis, meldeZug } from '../../components/play/FigurBewegen';
import { InitiativWurf } from '../../components/play/InitiativWurf';
import { useInitiative } from '../../components/play/useInitiative';
import { CharacterContext } from '../../context/CharacterContext';
import { usePlaySessionOptional } from '../../context/PlaySessionContext';
import { FELDER, FIGUREN_HOST, FIGUREN_JE_GAST, NAME_HOECHSTENS, feldNach, figurenAuf, namenFuer, ortName, platzFuer, type Figur, type Ort } from './brett';
import { FigurDialog, type Figurwahl, type Heldenwahl } from './FigurDialog';
import { aussehenVon, eigeneFigur, gemerkteInitiative, loese, stelleAuf, useEigeneFigur, vergissInitiative, verknuepfe } from './eigener';
import { Brettflaeche } from './Brettflaeche';
import { Bewegungsleiste, Handlungsmenue } from './Bewegen';
import { beendeBewegung, rest, useBewegung, type Bewegung } from './bewegung';
import { ablageLesen, runde, useBewegt, useRunde, type RundeStand } from './runde';
import { FARBEN, Figurbild, type FarbId } from './symbole';
import { WERKZEUGE, type Zeichenwahl } from './Zeichnen';
import { Bilderleiste, Bilderliste, Bildkarte, Sammlungsdialog, Streckendialog } from './Bildwerkzeuge';
import { ersteBreite, nachStrecke, type Ding } from './bilder';
import { bildAufnehmen, bildPruefen, vorschauVon } from './bildaufnahme';
import { alsDatei, bilderAuspacken, bilderVon, dateiOeffnen, dateiname, Dateifehler, zuordnen, type Brettdatei } from './datei';
import { Ladefenster, Speicherfenster, inhaltText } from './Dateifenster';
import { herunterladen } from '../../utils/herunterladen';
import { aufraeumen, bildHolen, bildSpeichern, sammlungLesen, stueckSpeichern, type Stueck } from './bildlager';
import { abstand, type Punkt } from './geometrie';
import { useHausregeln } from '../../fundament/hausregeln';
import { istDing } from './zeichnung';
import { Bildfehler } from '../runde/bilddatei';
import { ZU_VIELE } from '../runde/grenzen';
import { codeAnzeige, codeVollstaendig, neueKennung } from '../runde/vermittlung';
import { GROSS_KLASSE, useAbstandOben, useGrossansicht, useSeiteBuendig, useSeitenleiste } from '../runde/grossansicht';

const VOLL = 'Mehr Bilder passen nicht aufs Feld. Nimm zuerst eines weg.';
const ExperimentMarke = () => <Marke klein>Experimentell</Marke>;

// ---------------------------------------------------------------- Startseite
const Start: React.FC<{ stand: RundeStand }> = ({ stand }) => {
  const [ablage] = useState(ablageLesen);
  const [name, setName] = useState(ablage.name ?? '');
  const [code, setCode] = useState('');
  const laeuft = stand.phase === 'verbindet';
  const ohneName = !name.trim();
  const beitreten = () => { if (!laeuft && !ohneName && codeVollstaendig(code)) void runde.trittBei(code, name); };
  return (
    <div className="p-3 sm:p-6 max-w-4xl mx-auto w-full flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <Abschnittstitel>Spielbrett</Abschnittstitel><ExperimentMarke />
        <p className="m-0 w-full text-sm text-schrift leading-relaxed">Rad der Zeit und Spielfeld für eure Runde: Jeder sieht am eigenen Rechner dieselben Figuren und bewegt seine eigenen, der Host bewegt alle.</p>
      </div>
      {stand.hinweis && <p role="alert" className="m-0 p-3 rounded-knopf border border-erschoepft bg-erschoepft-grund text-schrift text-sm">{stand.hinweis}</p>}
      <Karte>
        <div className="sm:max-w-xs"><Eingabe beschriftung="Dein Name am Tisch" value={name} maxLength={NAME_HOECHSTENS} autoComplete="off" disabled={laeuft} onChange={(e) => setName(e.target.value)} /></div>
      </Karte>
      <div className="grid md:grid-cols-2 gap-4">
        <Karte className="flex flex-col gap-3">
          <Abschnittstitel als="h3">Hosten</Abschnittstitel>
          <p className="m-0 text-sm text-leise leading-relaxed">Du eröffnest die Runde und bekommst einen Code, den du den anderen gibst.</p>
          <Knopf art="primaer" className="mt-auto" disabled={laeuft || ohneName} onClick={() => void runde.hoste(name)}>Runde hosten</Knopf>
          {ablage.host && <>
            <Knopf disabled={laeuft} onClick={() => void runde.setzeFort('host')}>Runde {ablage.host.code} fortsetzen</Knopf>
            <p className="m-0 text-xs text-leise">Eine neue Runde ersetzt die gespeicherte.</p>
          </>}
        </Karte>
        <Karte className="flex flex-col gap-3">
          <Abschnittstitel als="h3">Beitreten</Abschnittstitel>
          <Eingabe
            beschriftung="Code der Runde" value={code} placeholder="ABCD-2345" autoComplete="off" autoCapitalize="characters" spellCheck={false} disabled={laeuft}
            className="font-bold tracking-[0.15em]" onChange={(e) => setCode(codeAnzeige(e.target.value))} onKeyDown={(e) => { if (e.key === 'Enter') beitreten(); }}
          />
          <Knopf art="sekundaer" className="mt-auto" disabled={laeuft || ohneName || !codeVollstaendig(code)} onClick={beitreten}>Beitreten</Knopf>
          {ablage.gast && <Knopf disabled={laeuft} onClick={() => void runde.setzeFort('gast')}>Zurück in Runde {ablage.gast.code}</Knopf>}
        </Karte>
      </div>
      {laeuft && (
        <div className="flex items-center justify-center gap-3 text-sm text-schrift" role="status">
          {stand.rolle === 'host' ? 'Runde wird eröffnet …' : `Runde ${stand.code} wird gesucht …`}
          <Knopf onClick={() => runde.trenne()}>Abbrechen</Knopf>
        </div>
      )}
      {ohneName && !laeuft && <p className="m-0 text-xs text-leise">Trag zuerst deinen Namen ein, damit die anderen dich erkennen.</p>}
      <p className="m-0 text-xs text-leise leading-relaxed">
        FOCUS verbindet euch über einen öffentlichen Vermittlungsdienst im Internet. Übertragen werden nur Brett, Figuren, Zeichnung, Bilder und Namen am Tisch, verschlüsselt mit eurem Code; der Dienst kann
        sie nicht lesen. Deine Helden bleiben in diesem Browser.
      </p>
    </div>
  );
};

// ---------------------------------------------------------------- Gewählte Figur
const ORTE: Ort[] = ['vorrat', 'abwarten', 'bereithalten', ...Array.from({ length: FELDER }, (_, n) => n)];

const Steuerung: React.FC<{ figur: Figur; besitzer: string; /** wer sie außer dem Host bewegt */ mitHost?: string; darf: boolean;
  /** steht für den eigenen Charakter */ meiner?: { name: string; /** null: hat noch keine Werte */ onInitiative: (() => void) | null; bewegung: Bewegung | null };
  onAendern: () => void; onWeg: () => void }> = ({ figur, besitzer, mitHost, darf, meiner, onAendern, onWeg }) => {
  const [ticks, setTicks] = useState('');
  const aufRad = typeof figur.ort === 'number';
  const n = Math.round(Number(ticks));
  const gueltig = ticks !== '' && Number.isFinite(n) && n > 0 && n < 1000;
  const vor = (t: number) => runde.fuehreAus({ art: 'vor', id: figur.id, ticks: t });
  return (
    <Karte className="p-3.5 flex flex-col gap-3 shrink-0" aria-label="Gewählte Figur">
      <div className="flex items-center gap-3">
        <Figurbild symbol={figur.symbol} farbe={figur.farbe} groesse={44} tot={figur.tot} />
        <div className="min-w-0 flex-1">
          <div className="font-bold text-sm text-schrift truncate">{figur.name}</div>
          <div className="text-xs text-leise" aria-live="polite">{ortName(figur.ort)} · {besitzer}{figur.tot ? ' · tot' : ''}</div>
        </div>
        {darf && <>
          <Knopf nurSymbol aria-label="Figur ändern" title="Figur ändern" onClick={onAendern}><Pencil size={16} aria-hidden /></Knopf>
          <Knopf nurSymbol aria-label="Figur entfernen" title="Figur entfernen" onClick={onWeg}><Trash2 size={16} aria-hidden /></Knopf>
        </>}
      </div>
      {darf && meiner && (
        <div className="flex flex-col gap-2" data-testid="mein-charakter">
          <span><Marke klein umbrechen ton="unverletzt">Mein Charakter{meiner.name && meiner.name !== figur.name ? `: ${meiner.name}` : ''}</Marke></span>
          {meiner.onInitiative && <Knopf art={figur.ort === 'vorrat' ? 'primaer' : 'neutral'} onClick={meiner.onInitiative}><Dices size={16} aria-hidden /> Initiative würfeln</Knopf>}
          <VorbereitungHinweis />
          {meiner.onInitiative && <Handlungsmenue bewegung={meiner.bewegung} />}
        </div>
      )}
      {darf ? <>
        {aufRad && (
          <div className="flex items-end gap-2">
            <Knopf nurSymbol aria-label="1 Tick zurück" title="1 Tick zurück" onClick={() => vor(-1)}><ArrowLeft size={16} aria-hidden /></Knopf>
            <Knopf nurSymbol aria-label="1 Tick weiter" title="1 Tick weiter" onClick={() => vor(1)}><ArrowRight size={16} aria-hidden /></Knopf>
            <form className="flex items-end gap-2 flex-1 min-w-0" onSubmit={(e) => { e.preventDefault(); if (gueltig && vor(n)) setTicks(''); }}>
              <div className="w-16 shrink-0"><Eingabe beschriftung="Ticks" type="number" inputMode="numeric" min={1} max={999} value={ticks} onChange={(e) => setTicks(e.target.value)} /></div>
              <Knopf type="submit" art="sekundaer" eng className="flex-1 min-w-0" disabled={!gueltig} title="Um so viele Ticks weiterrücken">Weiter</Knopf>
            </form>
          </div>
        )}
        <Auswahl beschriftung="Setzen auf" value={String(figur.ort)} onChange={(e) => { const o = ORTE.find((x) => String(x) === e.target.value); if (o !== undefined) runde.fuehreAus({ art: 'zug', id: figur.id, nach: o }); }}>
          {ORTE.map((o) => <option key={String(o)} value={String(o)}>{ortName(o)}</option>)}
        </Auswahl>
        <label className="self-start flex items-center gap-2 min-h-11 -my-2 text-sm text-schrift cursor-pointer select-none">
          <input type="checkbox" className="w-4 h-4 shrink-0" checked={!!figur.tot} onChange={(e) => runde.fuehreAus({ art: 'tot', id: figur.id, tot: e.target.checked })} />Tot
        </label>
      </> : <p className="m-0 text-xs text-leise">{mitHost ? `Diese Figur bewegen nur ${mitHost} und der Host.` : 'Diese Figur bewegt nur der Host.'}</p>}
    </Karte>
  );
};

// ---------------------------------------------------------------- Laufende Runde
type BrettProps = React.ComponentProps<typeof Brettflaeche>;
/** Nur das Brett zeichnet sich bei jeder Bewegung der anderen neu, nicht die ganze Ansicht */
const Brett: React.FC<Omit<BrettProps, 'brett' | 'gezogen' | 'zeichnung' | 'stifte' | 'bilder'> & { bilder: Omit<BrettProps['bilder'], 'geschoben' | 'laden'> }> = ({ bilder, ...rest }) => {
  const { brett, gezogen, zeichnung, stifte, geschoben, laden } = useBewegt();
  return <Brettflaeche {...rest} brett={brett} gezogen={gezogen} zeichnung={zeichnung} stifte={stifte} bilder={{ ...bilder, geschoben, laden }} />;
};

const Tisch: React.FC<{ stand: RundeStand }> = ({ stand }) => {
  const { brett, spieler, rolle, phase } = stand;
  const ich = stand.ich!;
  const istHost = rolle === 'host';
  const platz = stand.ich ? platzFuer(brett, stand.ich) : 0, jeder = istHost ? FIGUREN_HOST : FIGUREN_JE_GAST;
  // zurück aus einem anderen Reiter: Das Menü der eigenen Figur ist gleich da, sobald sie auf dem Rad steht
  const [gewaehlt, setFigurGewaehlt] = useState<string | null>(() => { const f = eigeneFigur(); return f && f.ort !== 'vorrat' ? f.id : null; });
  const [bildGewaehlt, setBildGewaehlt] = useState<string | null>(null);
  // entweder eine Figur oder ein Bild
  const setGewaehlt = (id: string | null) => { setFigurGewaehlt(id); setBildGewaehlt(null); };
  const waehleBild = (id: string | null) => { setBildGewaehlt(id); if (id) setFigurGewaehlt(null); setMisst(false); };
  const [dialog, setDialog] = useState<{ figur?: Figur } | null>(null);
  const [frage, setFrage] = useState<{ title: string; message: string; jaText: string; ja: () => void } | null>(null);
  // jede Person beginnt mit einer anderen Farbe
  const [farbe, setFarbe] = useState<FarbId>(() => FARBEN[Math.max(0, spieler.findIndex((s) => s.id === ich.id)) % FARBEN.length].id);
  const [wahl, setWahl] = useState<Zeichenwahl>({ werkzeug: 'auswahl', farbe: istHost ? 'kreide' : farbe, staerke: 2, voll: false });
  /** Werkzeug, mit dem der Zeichenknopf weitermacht */
  const zuletzt = useRef<Zeichenwahl['werkzeug']>(istHost ? 'stift' : 'geist');
  const waehle = (w: Partial<Zeichenwahl>) => { if (w.werkzeug && w.werkzeug !== 'auswahl') { zuletzt.current = w.werkzeug; setBilderOffen(false); setBildGewaehlt(null); setMisst(false); } setWahl((x) => ({ ...x, ...w })); };
  const figur = brett.figuren.find((f) => f.id === gewaehlt) ?? null;
  // der gerade geladene Charakter und seine Figur in dieser Runde
  const charakter = useContext(CharacterContext)?.state, initiative = useInitiative(), { figur: eigene, imKampf } = useEigeneFigur(), session = usePlaySessionOptional();
  const [wuerfelt, setWuerfelt] = useState(false);
  // Laufen, Sprinten … der eigenen Figur: Loslassen auf dem Spielfeld zählt dann als dieser Zug
  const gewaehlteBewegung = useBewegung(), haus = useHausregeln(), ziehe = useRef<((p: Punkt) => void) | null>(null);
  const bewegung = gewaehlteBewegung && eigene?.id === gewaehlteBewegung.figur ? gewaehlteBewegung : null;
  const brettrahmen = useRef<HTMLDivElement>(null);
  // auf dem Handy liegt das Menü der Figur unter dem Brett: Zum Ziehen muss es wieder zu sehen sein
  useEffect(() => { if (bewegung) { setGewaehlt(bewegung.figur); brettrahmen.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); } }, [bewegung?.nr]);
  // im Raum geht es dann nur noch um diese Bewegung: weder zeichnen noch Bilder schieben
  useEffect(() => { if (bewegung) { setWahl((x) => ({ ...x, werkzeug: 'auswahl' })); setMisst(false); } }, [bewegung?.nr]);
  const heldFuer = (f?: Figur): Heldenwahl | undefined => {
    if (!charakter || (f && f.besitzer !== ich.id)) return undefined;
    const start = gemerkteInitiative();
    return { name: charakter.name ?? '', verbunden: !!f && eigene?.id === f.id, andere: eigene && eigene.id !== f?.id ? eigene.name : null, aussehen: aussehenVon(), start: start === null || (f && f.ort !== 'vorrat') ? null : feldNach(0, start) };
  };
  const heldSetzen = (id: string, w: Figurwahl) => {
    if (w.held === undefined) return;
    if (!w.held) { if (eigene?.id === id) loese(id); return; }
    verknuepfe(id, w);
    // vorher schon Initiative gewürfelt: Sie steht gleich auf ihrem Startfeld
    const start = gemerkteInitiative(), da = runde.lies().brett.figuren.find((f) => f.id === id);
    if (start === null || da?.ort !== 'vorrat') return;
    const zug = stelleAuf(start);
    vergissInitiative();
    if (zug) meldeZug(zug, `beginnt auf ${ortName(zug.nach)}`);
  };

  // ---------------------------------------------------------------- Bilder (nur Host)
  const [bilderOffen, setBilderOffen] = useState(false);
  const [alleOffen, setAlleOffen] = useState(false);
  const [misst, setMisst] = useState(false);
  const [strecke, setStrecke] = useState<[Punkt, Punkt] | null>(null);
  const ausschnitt = useRef({ x: 0, y: 0, b: 24, h: 14 });
  const datei = useRef<HTMLInputElement>(null);
  const dinge = useMemo(() => stand.zeichnung.filter(istDing), [stand.zeichnung]);
  const bild = istHost ? dinge.find((d) => d.id === bildGewaehlt) ?? null : null;
  /** ein Bild der Sammlung aufs Feld: an diese Stelle oder in die Mitte des Ausschnitts */
  const lege = (s: Stueck, p?: Punkt) => {
    const id = neueKennung(), a = ausschnitt.current;
    if (!runde.legeBild({ id, bild: s.bild, name: s.name, x: p?.x ?? a.x, y: p?.y ?? a.y, b: s.b ?? ersteBreite(s.bild, s.boden, a), w: 0, ...(s.boden ? { boden: true as const } : {}) })) { toast.error(VOLL); return; }
    waehle({ werkzeug: 'auswahl' });
    waehleBild(id);
    void stueckSpeichern({ ...s, zuletzt: Date.now() });
  };
  const nimmAuf = async (alle: File[], p?: Punkt) => {
    if (!istHost) { toast.error('Bilder und gespeicherte Bretter legt nur der Host.'); return; }
    const brettDatei = alle.find((f) => /\.json$/i.test(f.name)), dateien = alle.filter((f) => !/\.json$/i.test(f.name));
    if (brettDatei) void oeffne(brettDatei);
    if (!dateien.length) return;
    const schon = await sammlungLesen(), neu: Stueck[] = [];
    const meldung = toast.loading(dateien.length > 1 ? `${dateien.length} Bilder werden vorbereitet …` : 'Bild wird vorbereitet …');
    for (const f of dateien) {
      try {
        const { bild: b, daten, vorschau, boden } = await bildAufnehmen(f);
        if (!(await bildSpeichern(daten))) toast.error('Der Speicher des Browsers ist voll oder gesperrt: Das Bild bleibt nur bis zum Neuladen.', { id: 'bildspeicher' });
        const alt = schon.find((x) => x.hash === b.hash);
        const s: Stueck = alt ?? { hash: b.hash, bild: b, name: f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_]+/g, ' ').trim().slice(0, 60) || 'Bild', b: null, boden, vorschau, zuletzt: Date.now() };
        await stueckSpeichern({ ...s, zuletzt: Date.now() });
        neu.push(s);
      } catch (e) { toast.error(e instanceof Bildfehler ? `${f.name ? `${f.name}: ` : ''}${e.message}` : 'Das Bild ließ sich nicht übernehmen.'); }
    }
    toast.dismiss(meldung);
    setBilderOffen(true);
    // aufs Feld gezogen oder ein einzelnes hochgeladen: gleich legen, mehrere etwas versetzt
    if (p || neu.length === 1) neu.forEach((s, i) => lege(s, p && { x: p.x + i * 0.6, y: p.y + i * 0.6 }));
    else if (neu.length) toast.success(`${neu.length} Bilder liegen in der Leiste bereit.`);
  };
  const aendereBild = (d: Ding, gruppe?: string) => {
    runde.setzeBild(d, gruppe);
    // Größe und Ebene merken: Das nächste Mal liegt es gleich richtig
    void sammlungLesen().then((alle) => { const s = alle.find((x) => x.hash === d.bild.hash); if (s && (s.b !== d.b || s.boden !== !!d.boden)) void stueckSpeichern({ ...s, b: d.b, boden: !!d.boden }); });
  };
  const verdopple = (d: Ding) => { const id = neueKennung(), { nr: _nr, art: _art, fest: _fest, ...rest } = d; if (runde.legeBild({ ...rest, id, x: d.x + 0.5, y: d.y + 0.5 })) waehleBild(id); else toast.error(VOLL); };
  const entferneBild = (d: Ding) => { runde.loescheBild(d.id); waehleBild(null); };
  useEffect(() => { void aufraeumen(runde.lies().zeichnung.flatMap((e) => (istDing(e) ? [e.bild.hash] : []))); }, []);

  // ---------------------------------------------------------------- Speichern und Laden (nur Host)
  const [brettname, setBrettname] = useState('Spielbrett');
  const [speichert, setSpeichert] = useState(false);
  const [geoeffnet, setGeoeffnet] = useState<Brettdatei | null>(null);
  const brettwahl = useRef<HTMLInputElement>(null);
  const belegt = brett.figuren.length > 0 || stand.zeichnung.length > 0;
  const speichere = async (name: string) => {
    setSpeichert(false); setBrettname(name);
    const { datei: inhalt, fehlt } = await alsDatei(name, { brett, zeichnung: stand.zeichnung, spieler, ich }, bildHolen);
    herunterladen(dateiname(name), inhalt);
    if (fehlt) toast.error(fehlt === 1 ? 'Ein Bild ist in diesem Browser nicht mehr da und fehlt in der Datei.' : `${fehlt} Bilder sind in diesem Browser nicht mehr da und fehlen in der Datei.`); else toast.success(`„${name}“ ist gespeichert.`);
  };
  const oeffne = async (f: File) => { try { setGeoeffnet(await dateiOeffnen(f)); } catch (e) { toast.error(e instanceof Dateifehler ? e.message : 'Die Datei ließ sich nicht lesen.'); } };
  const lade = async (d: Brettdatei, behalten: boolean) => {
    setGeoeffnet(null);
    const meldung = toast.loading('Spielbrett wird geladen …');
    const { zeichnung, fehlt } = await bilderAuspacken(d, { holen: bildHolen, speichern: bildSpeichern, pruefen: bildPruefen });
    // jetzt erst zuordnen: In der Zwischenzeit kann sich am Tisch etwas geändert haben
    const jetzt = runde.lies();
    const { brett: neu, personen } = jetzt.ich ? zuordnen(d, { brett: jetzt.brett, spieler: jetzt.spieler, ich: jetzt.ich }, behalten) : { brett: null, personen: [] };
    toast.dismiss(meldung);
    if (!neu || !runde.ladeBrett(neu, zeichnung, personen)) return;
    waehle({ werkzeug: 'auswahl' }); setGewaehlt(null); setBrettname(d.name);
    if (fehlt) toast.error(fehlt === 1 ? 'Ein Bild fehlt in der Datei oder ist beschädigt.' : `${fehlt} Bilder fehlen in der Datei oder sind beschädigt.`); else toast.success(`„${d.name}“ ist geladen.`);
    const schon = new Set((await sammlungLesen()).map((s) => s.hash)), gelegt = zeichnung.filter(istDing);
    for (const b of bilderVon(zeichnung)) {
      const da = schon.has(b.hash) ? null : await bildHolen(b.hash), ding = gelegt.find((x) => x.bild.hash === b.hash);
      if (da && ding) await stueckSpeichern({ hash: b.hash, bild: b, name: ding.name, b: ding.b, boden: !!ding.boden, vorschau: await vorschauVon(da).catch(() => ''), zuletzt: Date.now() });
    }
  };
  const mitFiguren = spieler.filter((s) => !s.host && brett.figuren.some((f) => f.besitzer === s.id)).map((s) => s.name);

  const bereit = istHost || phase === 'laeuft';
  const voll = !bereit || platz ? '' : brett.figuren.filter((f) => f.besitzer === stand.ich?.id).length >= jeder
    ? `Mehr als ${jeder} eigene Figuren gehen nicht. Nimm zuerst eine weg.` : 'Das Brett ist voll.';
  const darf = (f: Figur) => bereit && (istHost || f.besitzer === ich.id);
  const nameVon = (id: string) => (id === ich.id ? 'du' : spieler.find((s) => s.id === id)?.name ?? 'niemand in der Runde');

  const [gross, groesseWechseln] = useGrossansicht('fokus_spielbrett_gross');
  const [zu, leisteWechseln] = useSeitenleiste('fokus_spielbrett_leiste_zu');
  const leistenknopf = useRef<HTMLButtonElement>(null), umgeklappt = useRef(false);
  const klappen = () => { umgeklappt.current = true; leisteWechseln(); };
  // wer mit der Tastatur klappt, steht danach auf dem Gegenstück
  useEffect(() => { if (umgeklappt.current) leistenknopf.current?.focus({ preventScroll: true }); }, [zu]);
  const rahmen = useAbstandOben(gross);
  useSeiteBuendig();

  // Tasten wie in Zeichenprogrammen; nicht, solange jemand tippt oder ein Fenster offen ist
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (e.defaultPrevented || (e.target as Element | null)?.closest?.('input, select, textarea, [contenteditable]') || document.querySelector('[role=dialog], [role=alertdialog]')) return;
      const malt = wahl.werkzeug !== 'auswahl', strg = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey;
      // nur solange gezeichnet oder mit Bildern gearbeitet wird: Figuren nimmt Strg+Z nicht zurück
      if (strg && e.key.toLowerCase() === 'z' && istHost && (malt || bilderOffen || bild)) { e.preventDefault(); runde.zeichnungZurueck(); return; }
      if (strg && e.key.toLowerCase() === 'd' && bild) { e.preventDefault(); verdopple(bild); return; }
      if (bild && !malt && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [0, 0];
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); entferneBild(bild); return; }
        if (x || y) { e.preventDefault(); const weit = e.shiftKey ? 1 : 0.1; if (!bild.fest) runde.setzeBild({ ...bild, x: bild.x + x * weit, y: bild.y + y * weit }, `pfeil-${bild.id}`); return; }
        if (e.key === 'Escape') { if (misst) setMisst(false); else waehleBild(null); return; }
      }
      if (e.key === 'Escape' && bewegung) { beendeBewegung(); return; }
      if (e.key === 'Escape' && !malt && bilderOffen) { setBilderOffen(false); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const w = WERKZEUGE.find((x) => x.taste === e.key.toUpperCase());
      if (e.key === 'Escape' || e.key.toUpperCase() === 'V') { if (malt) waehle({ werkzeug: 'auswahl' }); } else if (w && (istHost || w.id === 'geist')) { e.preventDefault(); waehle({ werkzeug: w.id }); }
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [wahl.werkzeug, istHost, bild, bilderOffen, misst, bewegung]);

  // Bild aus der Zwischenablage; und eine Datei, die danebenfällt, soll FOCUS nicht verlassen
  const aufnehmen = useRef(nimmAuf);
  aufnehmen.current = nimmAuf;
  useEffect(() => {
    const einfuegen = (e: ClipboardEvent) => {
      if ((e.target as Element | null)?.closest?.('input, select, textarea') || document.querySelector('[role=dialog]')) return;
      const dateien = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
      if (dateien.length && istHost) { e.preventDefault(); void aufnehmen.current(dateien, { ...ausschnitt.current }); }
    };
    const halt = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); };
    window.addEventListener('paste', einfuegen);
    window.addEventListener('dragover', halt);
    window.addEventListener('drop', halt);
    return () => { window.removeEventListener('paste', einfuegen); window.removeEventListener('dragover', halt); window.removeEventListener('drop', halt); };
  }, [istHost]);

  useEffect(() => { if (stand.hinweis) { toast.error(stand.hinweis, { duration: Math.max(4_000, stand.hinweis.length * 80) }); runde.hinweisWeg(); } }, [stand.hinweis]);

  const kopieren = () => {
    const klappt = navigator.clipboard?.writeText(stand.code);
    if (!klappt) { toast.error(`Kopieren geht hier nicht. Der Code ist ${stand.code}.`); return; }
    klappt.then(() => toast.success('Code kopiert'), () => toast.error(`Kopieren geht hier nicht. Der Code ist ${stand.code}.`));
  };

  const fertig = (w: Figurwahl) => {
    const alt = dialog?.figur;
    setDialog(null);
    if (alt) { runde.fuehreAus({ art: 'aendern', id: alt.id, symbol: w.symbol, farbe: w.farbe, name: namenOder(w, alt), besitzer: w.besitzer }); heldSetzen(alt.id, w); return; }
    setFarbe(w.farbe);
    const neu = namenFuer(brett, w.name, w.symbol, w.anzahl).map((name) => ({ id: neueKennung(), symbol: w.symbol, farbe: w.farbe, name }));
    if (runde.fuehreAus({ art: 'aufstellen', figuren: neu }) && neu.length === 1) { setGewaehlt(neu[0].id); heldSetzen(neu[0].id, w); }
  };
  const namenOder = (w: Figurwahl, alt: Figur) => w.name.trim() || namenFuer({ ...brett, figuren: brett.figuren.filter((f) => f.id !== alt.id) }, '', w.symbol, 1)[0];

  const verlassen = () => setFrage(istHost
    ? { title: 'Runde beenden?', message: 'Das Brett mit Zeichnung und Bildern verschwindet bei allen und wird gelöscht; deine Bildersammlung bleibt. Willst du es behalten, speichere es vorher. Für eine Pause schließ einfach die Seite: Die Runde lässt sich später unter „Hosten“ fortsetzen.', jaText: 'Runde beenden', ja: () => runde.verlasse() }
    : { title: 'Runde verlassen?', message: 'Deine Figuren bleiben stehen, der Host kann sie weiter bewegen. Trittst du in diesem Browser wieder bei, gehören sie weiter dir.', jaText: 'Verlassen', ja: () => runde.verlasse() });

  const reihen = ([...(Array.from({ length: FELDER }, (_, n) => n) as Ort[]), 'abwarten', 'bereithalten', 'vorrat'] as Ort[]).flatMap((o) => figurenAuf(brett, o));

  return (
    <div className={gross ? GROSS_KLASSE : 'p-2 lg:p-3 w-full'}>
      {/* so breit wie die anderen Reiter; in der Großansicht wächst das Brett nur bis zum 1,65-Fachen seiner Höhe, dazu 312 px für die Spalte. Ohne Spalte nimmt es sich die ganze Breite */}
      <div ref={rahmen} className={`flex flex-col lg:flex-row gap-3 ${gross ? `lg:h-full ${zu ? '' : 'lg:mx-auto lg:max-w-[calc((100vh-20px)*1.65+312px)]'}` : 'lg:h-[calc(100vh-var(--oben,172px)-20px)] lg:min-h-[460px] lg:max-h-[1130px]'}`}>
        <div ref={brettrahmen} className="relative lg:flex-1 min-w-0 h-[78vh] lg:h-auto">
          <Brett
            nameVon={nameVon} gewaehlt={gewaehlt} onWaehlen={setGewaehlt} darfZiehen={darf} istMeine={(f) => f.besitzer === ich.id} eigeneZeigen={!istHost}
            onZug={(id, nach) => { if (!runde.fuehreAus({ art: 'zug', id, nach })) runde.zeigeZiehen(id); }}
            onOrdnen={(id, stelle) => { if (!runde.fuehreAus({ art: 'ordnen', id, stelle })) runde.zeigeZiehen(id); }}
            onTicks={(id, ticks) => runde.fuehreAus({ art: 'vor', id, ticks })}
            onGehen={(id, p) => {
              if (bewegung?.figur === id && ziehe.current) { runde.zeigeZiehen(id); ziehe.current(p); return; }
              if (!runde.fuehreAus({ art: 'gehen', id, ...p })) runde.zeigeZiehen(id);
            }}
            reichweite={bewegung && { id: bewegung.figur, nr: bewegung.nr, von: bewegung.weg[bewegung.weg.length - 1], weit: rest(bewegung), fest: !haus }}
            onZiehen={(id, ziel) => runde.zeigeZiehen(id, ziel)}
            szene={stand.szene}
            zeichnen={{
              ich: ich.id, wahl, istHost, bereit, zurueck: stand.zurueck, onWahl: waehle, onZurueck: () => runde.zeichnungZurueck(), onLeeren: () => runde.zeichnungLeeren(),
              onUmschalten: () => waehle({ werkzeug: wahl.werkzeug === 'auswahl' ? zuletzt.current : 'auswahl' }),
              onStrich: (s) => { if (!runde.zeichne(s)) { runde.zeigeStift(s.id, null); toast.error('Die Zeichnung ist voll. Lösche zuerst etwas.'); } },
              onRadieren: (ids, gruppe) => runde.radiere(ids, gruppe), onStift: (id, s, ab) => { const gut = runde.zeigeStift(id, s, ab); if (!gut) toast.error(ZU_VIELE.strich, { id: 'zu-viele' }); return gut; },
            }}
            bilder={{
              darf: istHost, gewaehlt: bild?.id ?? null, onWaehlen: waehleBild, onAendern: aendereBild, onLive: (d) => runde.zeigeBild(d),
              misst: misst && !!bild, onGemessen: (a, b) => { setMisst(false); setStrecke([a, b]); }, ausschnitt,
              onDateien: (d, p) => void nimmAuf(d, p), onAusSammlung: (hash, p) => void sammlungLesen().then((alle) => { const s = alle.find((x) => x.hash === hash); if (s && istHost) lege(s, p); }),
              leiste: istHost && bilderOffen ? <Bilderleiste onHochladen={() => datei.current?.click()} onLegen={(s) => lege(s)} onAlle={() => setAlleOffen(true)} onSchliessen={() => setBilderOffen(false)} /> : null,
            }}
          />
          {bewegung && <div className="absolute inset-x-0 top-1 px-2 sm:px-16 flex justify-center pointer-events-none z-10"><Bewegungsleiste key={bewegung.nr} b={bewegung} ziehe={ziehe} /></div>}
          {/* die Ecke neben der Rundung des Rads ist frei */}
          {zu && (
            <div className="hidden lg:flex absolute top-0 right-0 flex-col items-end gap-1.5">
              <Knopf ref={leistenknopf} nurSymbol aria-label="Seitenleiste ausklappen" aria-expanded={false} title="Seitenleiste ausklappen" onClick={klappen}><PanelRightOpen size={16} aria-hidden /></Knopf>
              {phase !== 'laeuft' && <span role="status"><Marke klein ton="erschoepft">{istHost ? 'Verbindung unterbrochen' : 'Host nicht erreichbar'}</Marke></span>}
              {/* ohne Leiste fehlt das Menü der Figur: das Nötigste zur eigenen steht hier */}
              {figur && eigene?.id === figur.id && bereit && initiative !== null && <Knopf eng onClick={() => setWuerfelt(true)}><Dices size={15} aria-hidden /> Initiative</Knopf>}
              {figur && eigene?.id === figur.id && imKampf && initiative !== null && session && <Knopf eng onClick={() => session.oeffneHandlung('alle')}><Swords size={15} aria-hidden /> Handeln</Knopf>}
            </div>
          )}
        </div>

        <div className={`${zu ? 'lg:hidden' : ''} lg:w-[300px] shrink-0 flex flex-col gap-3 min-w-0 lg:overflow-y-auto lg:pr-1.5`}>
          <Karte className="p-3.5 flex flex-col gap-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs text-leise">Code der Runde</div>
                <strong className="font-titel text-[22px] tracking-[0.06em] text-schrift whitespace-nowrap" data-testid="rundencode">{stand.code}</strong>
              </div>
              <div className="flex gap-1.5 shrink-0">
                <Knopf nurSymbol aria-label="Code kopieren" title="Code kopieren" onClick={kopieren}><Copy size={16} aria-hidden /></Knopf>
                <span className="hidden lg:block"><Knopf ref={zu ? undefined : leistenknopf} nurSymbol aria-label="Seitenleiste einklappen" aria-expanded title="Seitenleiste einklappen: Das Brett bekommt die ganze Breite" onClick={klappen}><PanelRightClose size={16} aria-hidden /></Knopf></span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span role="status">
                <Marke klein ton={phase === 'laeuft' ? 'unverletzt' : 'erschoepft'} umbrechen>
                  {phase === 'laeuft' ? (istHost ? 'Du hostest' : 'Verbunden') : istHost ? 'Verbindung unterbrochen – wird wiederhergestellt' : 'Host nicht erreichbar – wird weiter gesucht'}
                </Marke>
              </span>
              <ExperimentMarke />
            </div>
            <div className="flex gap-2">
              <Knopf eng className="flex-1" aria-pressed={gross} onClick={groesseWechseln}>{gross ? <Minimize2 size={15} aria-hidden /> : <Maximize2 size={15} aria-hidden />} {gross ? 'Normalansicht' : 'Großansicht'}</Knopf>
              <Knopf eng className="flex-1" title={istHost ? 'Runde beenden' : 'Runde verlassen'} onClick={verlassen}><LogOut size={15} aria-hidden /> {istHost ? 'Beenden' : 'Verlassen'}</Knopf>
            </div>
            {istHost && (
              <div className="flex gap-2">
                <Knopf eng className="flex-1" disabled={!belegt} title="Das ganze Spielbrett als .json-Datei speichern" onClick={() => setSpeichert(true)}><Download size={15} aria-hidden /> Speichern</Knopf>
                <Knopf eng className="flex-1" title="Ein gespeichertes Spielbrett (.json) laden" onClick={() => brettwahl.current?.click()}><FolderOpen size={15} aria-hidden /> Laden</Knopf>
              </div>
            )}
          </Karte>
          <div className="flex gap-2 shrink-0">
            <Knopf art="primaer" className="flex-1" disabled={!bereit || !platz} title={voll || undefined} onClick={() => setDialog({})}><Plus size={16} aria-hidden /> Figur aufstellen</Knopf>
            {istHost && <Knopf aria-pressed={bilderOffen} art={bilderOffen ? 'sekundaer' : 'neutral'} title="Bilder auf dem Feld: Dungeons, Gegenstände" onClick={() => { if (!bilderOffen) waehle({ werkzeug: 'auswahl' }); setBilderOffen(!bilderOffen); }}><Images size={16} aria-hidden /> Bilder</Knopf>}
          </div>
          {voll && <p className="m-0 text-xs text-leise">{voll}</p>}
          {bild && <Bildkarte
            key={bild.id} d={bild} misst={misst} onAendern={(d) => aendereBild(d)} onMessen={() => setMisst(!misst)} onOrdnen={(oben) => runde.ordneBild(bild.id, oben)}
            onDoppelt={() => verdopple(bild)} onWeg={() => entferneBild(bild)}
          />}
          {figur && <Steuerung
            key={figur.id} figur={figur} besitzer={nameVon(figur.besitzer)} mitHost={spieler.find((s) => s.id === figur.besitzer && !s.host)?.name} darf={darf(figur)}
            meiner={eigene?.id === figur.id ? { name: charakter?.name ?? '', onInitiative: initiative === null ? null : () => setWuerfelt(true), bewegung } : undefined} onAendern={() => setDialog({ figur })}
            onWeg={() => setFrage({ title: 'Figur entfernen?', message: `${figur.name} verschwindet bei allen vom Brett.`, jaText: 'Entfernen', ja: () => { runde.fuehreAus({ art: 'weg', id: figur.id }); setGewaehlt(null); } })}
          />}

          <Karte className="p-3.5 flex flex-col gap-2 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <Abschnittstitel als="h3">Figuren</Abschnittstitel>
              {istHost && brett.figuren.some((f) => f.ort !== 'vorrat') && (
                <Knopf eng onClick={() => setFrage({ title: 'Neuer Kampf?', message: 'Alle Figuren kommen vom Rad zurück in den Vorrat, der Verlauf wird geleert. Auf dem Spielfeld bleiben sie stehen.', jaText: 'Zurücksetzen', ja: () => runde.fuehreAus({ art: 'neuerKampf' }) })}><Undo2 size={15} aria-hidden /> Neuer Kampf</Knopf>
              )}
            </div>
            {reihen.length === 0 ? <p className="m-0 text-xs text-leise">Noch steht niemand auf dem Brett.</p> : (
              <Rollbereich beschriftung="Figuren auf dem Brett" className="max-h-72 lg:max-h-none lg:overflow-visible lg:pr-0 flex flex-col gap-1">
                {reihen.map((f) => (
                  <Wahlknopf key={f.id} gewaehlt={gewaehlt === f.id} onClick={() => setGewaehlt(gewaehlt === f.id ? null : f.id)} className="flex-row! items-center gap-2 py-1 shrink-0">
                    <Figurbild symbol={f.symbol} farbe={f.farbe} groesse={28} tot={f.tot} />
                    <span className="min-w-0 flex-1 text-xs"><span className="block truncate">{f.name}</span><span className="block text-[11px] text-leise truncate">{nameVon(f.besitzer)}{f.tot ? ' · tot' : ''}</span></span>
                    <span className="text-[11px] text-leise whitespace-nowrap">{ortName(f.ort)}</span>
                  </Wahlknopf>
                ))}
              </Rollbereich>
            )}
          </Karte>

          {istHost && dinge.length > 0 && <Bilderliste dinge={dinge} gewaehlt={bild?.id ?? null} onWaehlen={waehleBild} />}

          <Karte className="p-3.5 flex flex-col gap-2 shrink-0">
            <Abschnittstitel als="h3">Am Tisch</Abschnittstitel>
            <ul className="m-0 p-0 list-none flex flex-wrap gap-1.5">
              {spieler.map((s) => <li key={s.id}><Marke klein ton={s.da ? 'unverletzt' : 'neutral'}>{s.name}{s.host ? ' · Host' : ''}{s.id === ich.id ? ' · du' : ''}{s.da ? '' : ' · weg'}</Marke></li>)}
            </ul>
            {istHost && spieler.length === 1 && <p className="m-0 text-xs text-leise">Gib den Code weiter: Einstellungen → Allgemein → Experimentelle Inhalte → Spielbrett, dann unter „Beitreten“ eintragen.</p>}
          </Karte>

          {brett.verlauf.length > 0 && (
            <Karte className="p-3.5 flex flex-col gap-2 shrink-0">
              <Abschnittstitel als="h3">Letzte Züge</Abschnittstitel>
              <ol className="m-0 p-0 list-none flex flex-col gap-1 text-xs text-schrift">
                {brett.verlauf.slice(-6).reverse().map((z) => <li key={z.nr}>{z.figur}: {z.stelle ? `${ortName(z.nach)}, jetzt ${z.stelle}. in der Reihe` : `${ortName(z.von)} → ${ortName(z.nach)}`} <span className="text-leise">({z.wer})</span></li>)}
              </ol>
            </Karte>
          )}
        </div>
      </div>

      <input ref={datei} type="file" accept="image/*" multiple className="hidden" aria-label="Bilddateien" onChange={(e) => { const d = [...(e.target.files ?? [])]; e.target.value = ''; if (d.length) void nimmAuf(d); }} />
      <input ref={brettwahl} type="file" accept=".json,application/json" className="hidden" aria-label="Spielbrettdatei" onChange={(e) => { const f = e.target.files?.[0]; if (f) void oeffne(f); e.target.value = ''; }} />
      {geoeffnet && !speichert && <Ladefenster d={geoeffnet} belegt={belegt} mitFiguren={mitFiguren} onLaden={(behalten) => void lade(geoeffnet, behalten)} onSpeichern={() => setSpeichert(true)} onSchliessen={() => setGeoeffnet(null)} />}
      {speichert && <Speicherfenster name={brettname} inhalt={inhaltText(brett.figuren.length, stand.zeichnung)} onSpeichern={(n) => void speichere(n)} onSchliessen={() => setSpeichert(false)} />}
      {alleOffen && <Sammlungsdialog onHochladen={() => datei.current?.click()} onLegen={(s) => lege(s)} onSchliessen={() => setAlleOffen(false)} />}
      {strecke && bild && <Streckendialog ist={abstand(...strecke)} onSchliessen={() => setStrecke(null)} onFertig={(soll) => { aendereBild(nachStrecke(bild, ...strecke, soll)); setStrecke(null); }} />}
      {dialog && <FigurDialog figur={dialog.figur} spieler={istHost ? spieler : undefined} frei={platz} farbe={farbe} held={heldFuer(dialog.figur)} onFertig={fertig} onSchliessen={() => setDialog(null)} />}
      {wuerfelt && initiative !== null && <InitiativWurf initiative={initiative} onClose={() => setWuerfelt(false)} />}
      {frage && <ConfirmDialog title={frage.title} message={frage.message} jaText={frage.jaText} onCancel={() => setFrage(null)} onConfirm={() => { const { ja } = frage; setFrage(null); ja(); }} />}
    </div>
  );
};

export const SpielbrettView: React.FC = () => {
  const stand = useRunde();
  return stand.ich && stand.phase !== 'aus' && stand.phase !== 'verbindet' ? <Tisch stand={stand} /> : <Start stand={stand} />;
};
