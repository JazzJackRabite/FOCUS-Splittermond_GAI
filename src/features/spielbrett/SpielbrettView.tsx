/**
 * Reiter „Spielbrett“ (Experiment, src/fundament/experimente.ts): Rad der Zeit und Spielfeld für die ganze Runde.
 * Gebaut für den Rechner: Das Brett ist so breit wie die anderen Reiter und füllt das Fenster in der Höhe, daneben eine Spalte mit eigener Rolle.
 * Vollständig getrennt vom Helden: liest und ändert nichts am Charakter.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Copy, LogOut, Maximize2, Minimize2, Pencil, Plus, Trash2, Undo2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { Abschnittstitel, Auswahl, Eingabe, Karte, Knopf, Marke, Rollbereich, Wahlknopf } from '../../fundament';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { FELDER, FIGUREN_HOECHSTENS, NAME_HOECHSTENS, figurenAuf, namenFuer, ortName, type Figur, type Ort } from './brett';
import { FigurDialog, type Figurwahl } from './FigurDialog';
import { Brettflaeche } from './Brettflaeche';
import { ablageLesen, runde, useRunde, type RundeStand } from './runde';
import { FARBEN, Figurbild, type FarbId } from './symbole';
import { WERKZEUGE, type Zeichenwahl } from './Zeichnen';
import { codeAnzeige, codeVollstaendig, neueKennung } from '../runde/vermittlung';
import { GROSS_KLASSE, useAbstandOben, useGrossansicht, useSeiteBuendig } from '../runde/grossansicht';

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
        FOCUS verbindet euch über einen öffentlichen Vermittlungsdienst im Internet. Übertragen werden nur Brett, Figuren, Zeichnung und Namen am Tisch, verschlüsselt mit eurem Code; der Dienst kann
        sie nicht lesen. Deine Helden bleiben in diesem Browser.
      </p>
    </div>
  );
};

// ---------------------------------------------------------------- Gewählte Figur
const ORTE: Ort[] = ['vorrat', 'abwarten', 'bereithalten', ...Array.from({ length: FELDER }, (_, n) => n)];

const Steuerung: React.FC<{ figur: Figur; besitzer: string; /** wer sie außer dem Host bewegt */ mitHost?: string; darf: boolean; onAendern: () => void; onWeg: () => void }> = ({ figur, besitzer, mitHost, darf, onAendern, onWeg }) => {
  const [ticks, setTicks] = useState('');
  const aufRad = typeof figur.ort === 'number';
  const n = Math.round(Number(ticks));
  const gueltig = ticks !== '' && Number.isFinite(n) && n > 0 && n < 1000;
  const vor = (t: number) => runde.fuehreAus({ art: 'vor', id: figur.id, ticks: t });
  return (
    <Karte className="p-3.5 flex flex-col gap-3 shrink-0" aria-label="Gewählte Figur">
      <div className="flex items-center gap-3">
        <Figurbild symbol={figur.symbol} farbe={figur.farbe} groesse={44} />
        <div className="min-w-0 flex-1">
          <div className="font-bold text-sm text-schrift truncate">{figur.name}</div>
          <div className="text-xs text-leise" aria-live="polite">{ortName(figur.ort)} · {besitzer}</div>
        </div>
        {darf && <>
          <Knopf nurSymbol aria-label="Figur ändern" title="Figur ändern" onClick={onAendern}><Pencil size={16} aria-hidden /></Knopf>
          <Knopf nurSymbol aria-label="Figur entfernen" title="Figur entfernen" onClick={onWeg}><Trash2 size={16} aria-hidden /></Knopf>
        </>}
      </div>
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
      </> : <p className="m-0 text-xs text-leise">{mitHost ? `Diese Figur bewegen nur ${mitHost} und der Host.` : 'Diese Figur bewegt nur der Host.'}</p>}
    </Karte>
  );
};

// ---------------------------------------------------------------- Laufende Runde
const Tisch: React.FC<{ stand: RundeStand }> = ({ stand }) => {
  const { brett, spieler, rolle, phase } = stand;
  const ich = stand.ich!;
  const istHost = rolle === 'host';
  const [gewaehlt, setGewaehlt] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ figur?: Figur } | null>(null);
  const [frage, setFrage] = useState<{ title: string; message: string; jaText: string; ja: () => void } | null>(null);
  // jede Person beginnt mit einer anderen Farbe
  const [farbe, setFarbe] = useState<FarbId>(() => FARBEN[Math.max(0, spieler.findIndex((s) => s.id === ich.id)) % FARBEN.length].id);
  const [wahl, setWahl] = useState<Zeichenwahl>({ werkzeug: 'auswahl', farbe: istHost ? 'kreide' : farbe, staerke: 2, voll: false });
  /** Werkzeug, mit dem der Zeichenknopf weitermacht */
  const zuletzt = useRef<Zeichenwahl['werkzeug']>(istHost ? 'stift' : 'geist');
  const waehle = (w: Partial<Zeichenwahl>) => { if (w.werkzeug && w.werkzeug !== 'auswahl') zuletzt.current = w.werkzeug; setWahl((x) => ({ ...x, ...w })); };
  const figur = brett.figuren.find((f) => f.id === gewaehlt) ?? null;
  const bereit = istHost || phase === 'laeuft';
  const darf = (f: Figur) => bereit && (istHost || f.besitzer === ich.id);
  const nameVon = (id: string) => (id === ich.id ? 'du' : spieler.find((s) => s.id === id)?.name ?? 'niemand in der Runde');

  const [gross, groesseWechseln] = useGrossansicht('fokus_spielbrett_gross');
  const rahmen = useAbstandOben(gross);
  useSeiteBuendig();

  // Tasten wie in Zeichenprogrammen; nicht, solange jemand tippt oder ein Fenster offen ist
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (e.defaultPrevented || (e.target as Element | null)?.closest?.('input, select, textarea, [contenteditable]') || document.querySelector('[role=dialog], [role=alertdialog]')) return;
      const malt = wahl.werkzeug !== 'auswahl';
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && malt && istHost) { e.preventDefault(); runde.zeichnungZurueck(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const w = WERKZEUGE.find((x) => x.taste === e.key.toUpperCase());
      if (e.key === 'Escape' || e.key.toUpperCase() === 'V') { if (malt) waehle({ werkzeug: 'auswahl' }); } else if (w && (istHost || w.id === 'geist')) { e.preventDefault(); waehle({ werkzeug: w.id }); }
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [wahl.werkzeug, istHost]);

  useEffect(() => { if (stand.hinweis) { toast.error(stand.hinweis); runde.hinweisWeg(); } }, [stand.hinweis]);

  const kopieren = () => {
    const klappt = navigator.clipboard?.writeText(stand.code);
    if (!klappt) { toast.error(`Kopieren geht hier nicht. Der Code ist ${stand.code}.`); return; }
    klappt.then(() => toast.success('Code kopiert'), () => toast.error(`Kopieren geht hier nicht. Der Code ist ${stand.code}.`));
  };

  const fertig = (w: Figurwahl) => {
    const alt = dialog?.figur;
    setDialog(null);
    if (alt) { runde.fuehreAus({ art: 'aendern', id: alt.id, symbol: w.symbol, farbe: w.farbe, name: namenOder(w, alt), besitzer: w.besitzer }); return; }
    setFarbe(w.farbe);
    const neu = namenFuer(brett, w.name, w.symbol, w.anzahl).map((name) => ({ id: neueKennung(), symbol: w.symbol, farbe: w.farbe, name }));
    if (runde.fuehreAus({ art: 'aufstellen', figuren: neu }) && neu.length === 1) setGewaehlt(neu[0].id);
  };
  const namenOder = (w: Figurwahl, alt: Figur) => w.name.trim() || namenFuer({ ...brett, figuren: brett.figuren.filter((f) => f.id !== alt.id) }, '', w.symbol, 1)[0];

  const verlassen = () => setFrage(istHost
    ? { title: 'Runde beenden?', message: 'Das Brett mit der Zeichnung verschwindet bei allen und wird gelöscht. Willst du nur Pause machen, schließ einfach die Seite: Die Runde lässt sich später unter „Hosten“ fortsetzen.', jaText: 'Runde beenden', ja: () => runde.verlasse() }
    : { title: 'Runde verlassen?', message: 'Deine Figuren bleiben stehen, der Host kann sie weiter bewegen. Trittst du in diesem Browser wieder bei, gehören sie weiter dir.', jaText: 'Verlassen', ja: () => runde.verlasse() });

  const reihen = ([...(Array.from({ length: FELDER }, (_, n) => n) as Ort[]), 'abwarten', 'bereithalten', 'vorrat'] as Ort[]).flatMap((o) => figurenAuf(brett, o));

  return (
    <div className={gross ? GROSS_KLASSE : 'p-2 lg:p-3 w-full'}>
      {/* so breit wie die anderen Reiter; in der Großansicht wächst das Brett nur bis zum 1,65-Fachen seiner Höhe, dazu 312 px für die Spalte */}
      <div ref={rahmen} className={`flex flex-col lg:flex-row gap-3 ${gross ? 'lg:h-full lg:mx-auto lg:max-w-[calc((100vh-20px)*1.65+312px)]' : 'lg:h-[calc(100vh-var(--oben,172px)-20px)] lg:min-h-[460px] lg:max-h-[1130px]'}`}>
        <div className="lg:flex-1 min-w-0 h-[78vh] lg:h-auto">
          <Brettflaeche
            brett={brett} gezogen={stand.gezogen} nameVon={nameVon} gewaehlt={gewaehlt} onWaehlen={setGewaehlt} darfZiehen={darf} istMeine={(f) => f.besitzer === ich.id} eigeneZeigen={!istHost}
            onZug={(id, nach) => { if (!runde.fuehreAus({ art: 'zug', id, nach })) runde.zeigeZiehen(id); }}
            onOrdnen={(id, stelle) => { if (!runde.fuehreAus({ art: 'ordnen', id, stelle })) runde.zeigeZiehen(id); }}
            onTicks={(id, ticks) => runde.fuehreAus({ art: 'vor', id, ticks })}
            onGehen={(id, p) => { if (!runde.fuehreAus({ art: 'gehen', id, ...p })) runde.zeigeZiehen(id); }}
            onZiehen={(id, ziel) => runde.zeigeZiehen(id, ziel)}
            zeichnung={stand.zeichnung} stifte={stand.stifte}
            zeichnen={{
              ich: ich.id, wahl, istHost, bereit, zurueck: stand.zurueck, onWahl: waehle, onZurueck: () => runde.zeichnungZurueck(), onLeeren: () => runde.zeichnungLeeren(),
              onUmschalten: () => waehle({ werkzeug: wahl.werkzeug === 'auswahl' ? zuletzt.current : 'auswahl' }),
              onStrich: (s) => { if (!runde.zeichne(s)) { runde.zeigeStift(s.id, null); toast.error('Die Zeichnung ist voll. Lösche zuerst etwas.'); } },
              onRadieren: (ids, gruppe) => runde.radiere(ids, gruppe), onStift: (id, s, ab) => runde.zeigeStift(id, s, ab),
            }}
          />
        </div>

        <div className="lg:w-[300px] shrink-0 flex flex-col gap-3 min-w-0 lg:overflow-y-auto lg:pr-1.5">
          <Karte className="p-3.5 flex flex-col gap-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs text-leise">Code der Runde</div>
                <strong className="font-titel text-[22px] tracking-[0.06em] text-schrift whitespace-nowrap" data-testid="rundencode">{stand.code}</strong>
              </div>
              <Knopf nurSymbol aria-label="Code kopieren" title="Code kopieren" onClick={kopieren}><Copy size={16} aria-hidden /></Knopf>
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
          </Karte>
          <Knopf art="primaer" className="shrink-0" disabled={!bereit || brett.figuren.length >= FIGUREN_HOECHSTENS} onClick={() => setDialog({})}><Plus size={16} aria-hidden /> Figur aufstellen</Knopf>
          {figur && <Steuerung
            key={figur.id} figur={figur} besitzer={nameVon(figur.besitzer)} mitHost={spieler.find((s) => s.id === figur.besitzer && !s.host)?.name} darf={darf(figur)} onAendern={() => setDialog({ figur })}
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
                    <Figurbild symbol={f.symbol} farbe={f.farbe} groesse={28} />
                    <span className="min-w-0 flex-1 text-xs"><span className="block truncate">{f.name}</span><span className="block text-[11px] text-leise truncate">{nameVon(f.besitzer)}</span></span>
                    <span className="text-[11px] text-leise whitespace-nowrap">{ortName(f.ort)}</span>
                  </Wahlknopf>
                ))}
              </Rollbereich>
            )}
          </Karte>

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

      {dialog && <FigurDialog figur={dialog.figur} spieler={istHost ? spieler : undefined} frei={FIGUREN_HOECHSTENS - brett.figuren.length} farbe={farbe} onFertig={fertig} onSchliessen={() => setDialog(null)} />}
      {frage && <ConfirmDialog title={frage.title} message={frage.message} jaText={frage.jaText} onCancel={() => setFrage(null)} onConfirm={() => { const { ja } = frage; setFrage(null); ja(); }} />}
    </div>
  );
};

export const SpielbrettView: React.FC = () => {
  const stand = useRunde();
  return stand.ich && stand.phase !== 'aus' && stand.phase !== 'verbindet' ? <Tisch stand={stand} /> : <Start stand={stand} />;
};
