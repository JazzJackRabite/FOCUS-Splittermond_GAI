/**
 * Häkchen „Figur auf dem Spielbrett bewegen“ in jedem Fenster, das Ticks kostet (Wunsch von Johann, 26.12.2026).
 *
 * Es erscheint nur, wenn der Charakter eine Figur auf dem Rad hat (features/spielbrett/eigener.ts), und ist dann gesetzt. Die
 * Ticks sind ausgerechnet und lassen sich ändern. Schließt das Fenster ab, rückt die Figur weiter. Zauber und Schüsse
 * bestehen aus einer kontinuierlichen und einer sofortigen Handlung (GRW S. 166–167): Der erste Schritt lässt sich einzeln
 * ziehen, danach kostet der Abschluss nur noch den Rest. Verkürzt das Mondzeichen eine Kampfhandlung, steht die Gabe daneben.
 */
import React, { useContext, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { Knopf, Wahlknopf } from '../../fundament';
import { CharacterContext } from '../../context/CharacterContext';
import { usePlaySessionOptional } from '../../context/PlaySessionContext';
import { FELDER, feldNach, ortName, type Figur } from '../../features/spielbrett/brett';
import { aktuellesFeld, bewege, brichAb, nimmZugZurueck, setzeVorbereitung, useEigeneFigur, type Figurenzug, type Vorbereitung } from '../../features/spielbrett/eigener';
import { kampfhandlungKuerzer, type Kuerzung } from '../../regelwerk/grwListen';
import { gelernteMeisterschaften, vorbereitungBleibt } from '../../regelwerk/meisterschaftswerte';
import { nTicks } from '../../regelwerk/tickText';
import type { TickKosten } from '../../regelwerk/tickkosten';

const FEHLT = 'Die Figur ließ sich nicht bewegen: Der Host ist gerade nicht erreichbar.';

/** Meldung nach einem Zug, mit Knopf zum Zurücknehmen */
export function meldeZug(zug: Figurenzug, text: string): void {
  toast.success((t: { id: string }) => (
    <span className="flex flex-wrap items-center gap-2">
      <span>{zug.name}: {text}</span>
      <Knopf eng className="text-xs" onClick={() => { if (!nimmZugZurueck(zug)) toast('Die Figur steht inzwischen woanders und bleibt dort.'); toast.dismiss(t.id); }}>Figur zurück</Knopf>
    </span>
  ), { id: 'figurenzug', duration: 7000 });
}

export interface FigurVorgang {
  /** false: gilt hier nicht (Begleiter) */
  aktiv?: boolean;
  /** Kosten mit ihren Schritten; bei mehreren lässt sich der vordere Teil einzeln ziehen */
  kosten?: TickKosten | null;
  /** Dauer ohne Schritte; null oder weggelassen: legt die Spielleitung fest */
  ticks?: number | null;
  /** weniger Ticks durch das Ergebnis (herausragend) */
  weniger?: number;
  /** Ticks aus der Patzertabelle */
  patzer?: number;
  /** andere Dauern zum Antippen */
  varianten?: { text: string; ticks: number }[];
  /** Reaktion: bricht eine Vorbereitung in der Regel ab und zählt dann vom aktuellen Tick aus (GRW S. 158) */
  reaktion?: boolean;
  /** Reaktion ist diese Aktive Abwehr (Meisterschaften, mit denen sie die Vorbereitung nicht abbricht) */
  abwehr?: 'ausweichen';
  /** Zauber oder Waffe dieses Fensters: ob dafür schon etwas vorbereitet ist */
  fuer?: Omit<Vorbereitung, 'ticks'>;
}

export interface FigurHakenStand {
  figur: Figur | null;
  an: boolean; setAn: (an: boolean) => void;
  feld: string; setTicks: (t: string) => void;
  ticks: number | null;
  /** Feld, von dem aus gezählt wird; null: das der Figur */
  ab: string | null; setAb: (ab: string) => void;
  ziel: number | null;
  vorbereitung: Vorbereitung | null;
  /** Vorbereitung für genau diesen Zauber oder diese Waffe */
  passt: boolean;
  bleibt: boolean; setBleibt: (b: boolean) => void;
  /** Meisterschaft, durch die die Vorbereitung bei dieser Reaktion bestehen bleibt */
  bleibtDurch: string | null;
  /** vorderer Teil, der sich jetzt einzeln ziehen lässt */
  erst: { name: string; ticks: number } | null;
  /** Gaben des Mondzeichens, die diese Handlung verkürzen, mit den Ticks, die es hier bringt */
  gaben: (Kuerzung & { bringt: number; bezahlbar: boolean })[];
  gabe: (Kuerzung & { bringt: number }) | null; setGabe: (stufe: string | null) => void;
  vorgang: FigurVorgang;
  /** beim Abschließen des Fensters; tut nichts, wenn das Häkchen fehlt oder keine Ticks feststehen */
  bewege: () => void;
  /** nur den vorderen Teil ziehen; true: gezogen */
  beginne: () => boolean;
}

const ganz = (t: string): number | null => { const n = Number(t); return t.trim() !== '' && Number.isSafeInteger(n) && n >= 0 && n < 1000 ? n : null; };

export function useFigurBewegen(vorgang: FigurVorgang): FigurHakenStand {
  const { aktiv = true, kosten, weniger = 0, patzer = 0, reaktion, fuer } = vorgang;
  const session = usePlaySessionOptional();
  const held = useContext(CharacterContext);
  const { figur: eigene, imKampf, vorbereitung, brett } = useEigeneFigur();
  const figur = aktiv && imKampf ? eigene : null;
  const [an, setAn] = useState(true);
  const [eigen, setTicks] = useState<string | null>(null);
  const [abEigen, setAb] = useState<string | null>(null);
  const [bleibtEigen, setBleibt] = useState<boolean | null>(null);
  const [gabenStufe, setGabe] = useState<string | null>(null);

  const masteries = held?.state?.masteries, vArt = vorbereitung?.art, abwehr = vorgang.abwehr;
  const bleibtDurch = useMemo(() => (figur && reaktion && vArt && masteries ? vorbereitungBleibt(gelernteMeisterschaften(held?.state), vArt, abwehr) : null), [!figur, reaktion, vArt, abwehr, masteries]);
  const bleibt = bleibtEigen ?? !!bleibtDurch;
  const passt = !!fuer && !!vorbereitung && vorbereitung.art === fuer.art && vorbereitung.id === fuer.id;
  const schritte = kosten?.schritte ?? [];
  const letzter = schritte.length ? schritte[schritte.length - 1].ticks : 0;
  const vorne = schritte.slice(0, -1);
  const vornTicks = vorne.reduce((n, s) => n + s.ticks, 0), gezogen = passt ? vorbereitung!.ticks : 0;
  const grund = schritte.length ? Math.max(0, vornTicks - gezogen) + letzter : vorgang.ticks ?? null;
  const berechnet = grund === null ? (patzer || null) : Math.max(0, grund - weniger) + patzer;
  const feld = eigen ?? (berechnet === null ? '' : String(berechnet));
  const ticks = ganz(feld);

  // Der Blitz und Ähnliches: verkürzt eine einzelne Handlung, also den Schritt, bei dem es am meisten bringt
  let schon = gezogen;
  const vorneOffen = vorne.map((s) => { const weg = Math.min(schon, s.ticks); schon -= weg; return s.ticks - weg; });
  const einzeln = eigen !== null ? [ticks ?? 0] : schritte.length ? [...vorneOffen, letzter - weniger] : [(grund ?? 0) - weniger];
  const bringt = (k: Kuerzung, handlungen: number[]) => Math.max(0, ...handlungen.map((t) => Math.min(k.ticks, t - k.mindestens)));
  const sp = held?.state?.playState?.splitterPoints ?? 0;
  const gaben = figur && session ? kampfhandlungKuerzer(held?.state?.moonSign, held?.calc?.heldengrad?.nr ?? 1)
    .map((k) => ({ ...k, bringt: bringt(k, einzeln), bezahlbar: sp >= k.kosten })).filter((k, i, alle) => k.bringt > Math.max(0, ...alle.slice(0, i).map((x) => x.bringt))) : []; // teurer nur, wenn es mehr bringt
  const gabe = gaben.find((k) => k.stufe === gabenStufe && k.bezahlbar) ?? null;
  const netto = ticks === null ? null : ticks - (gabe?.bringt ?? 0);

  // Wer wartet oder seine Vorbereitung durch eine Reaktion verliert, zählt vom aktuellen Tick aus
  const vomTick = !!figur && (typeof figur.ort !== 'number' || (!!reaktion && !!vorbereitung && !bleibt));
  const ab = vomTick ? abEigen ?? String(aktuellesFeld(brett) ?? 0) : null;
  const start = ab === null ? (figur && typeof figur.ort === 'number' ? figur.ort : null) : ((n) => (n !== null && n < FELDER ? n : null))(ganz(ab));
  const ziel = figur && an && netto !== null && start !== null && (netto > 0 || vomTick) ? feldNach(start, netto) : null;
  const erst = figur && an && fuer && vornTicks > gezogen ? { name: vorne.filter((s) => s.ticks > 0).map((s) => s.name).join(' und '), ticks: vornTicks - gezogen } : null;

  const ziehe = (n: number, gespart: number, danach: Vorbereitung | null | undefined, text: (zug: Figurenzug) => string): boolean => {
    const zug = bewege(n - gespart, { ...(vomTick && start !== null ? { ab: start } : {}), danach });
    if (!zug) { toast.error(FEHLT); return false; }
    session?.figurSichern?.(zug);
    if (gabe && gespart > 0) {
      session?.logAndDispatch({ type: 'PLAY_SPLITTER_AUSGEBEN', payload: gabe.kosten },
        { category: 'splitter', title: `Mondzeichen ${gabe.name}`, description: `Kampfhandlung ${nTicks(gespart)} kürzer · ${sp - gabe.kosten} SP übrig`, badge: { text: `-${gabe.kosten} SP`, variant: 'gold' } });
      setGabe(null);
    }
    meldeZug(zug, text(zug));
    return true;
  };
  return {
    figur, an, setAn, feld, setTicks, ticks, ab, setAb, ziel, vorbereitung, passt, bleibt, setBleibt, bleibtDurch, erst, gaben, gabe, setGabe, vorgang,
    bewege: () => {
      if (ziel !== null) ziehe(ticks!, gabe?.bringt ?? 0, reaktion && bleibt ? undefined : null, (z) => `${nTicks(netto!)}, ${ortName(z.von)} → ${ortName(z.nach)}`);
      // von Hand gezogen: Gezaubert oder geschossen ist trotzdem
      else if (figur && passt) setzeVorbereitung(figur.id, null);
    },
    beginne: () => !!erst && start !== null && ziehe(erst.ticks, gabe ? bringt(gabe, vorneOffen) : 0, { ...fuer!, ticks: gezogen + erst.ticks }, (z) => `${erst.name} (${fuer!.name}) bis ${ortName(z.nach)}`),
  };
}

const ZAHL = 'w-14 px-2 py-1 rounded-knopf border border-rahmen bg-seite text-schrift tabular-nums text-center';

export const FigurHaken: React.FC<{
  f: FigurHakenStand;
  /** über der Fußzeile eines Fensters (`leiste`) oder darin (`fuss`) statt als Kasten: So steht es immer im Blick */
  lage?: 'kasten' | 'leiste' | 'fuss';
  /** schließt das Fenster, nachdem der vordere Teil gezogen ist */
  onBegonnen?: () => void;
  children?: React.ReactNode;
}> = ({ f, lage = 'kasten', onBegonnen, children }) => {
  const { figur, an, vorbereitung: v, vorgang } = f;
  if (!figur) return null;
  return (
    <div data-testid="figur-haken" className={`text-xs text-schrift text-left flex flex-wrap items-center gap-x-3 gap-y-1.5 shrink-0 ${{ leiste: 'px-3.5 sm:px-4 py-2 border-t border-rahmen bg-erhoeht', fuss: 'w-full', kasten: 'p-3 rounded-knopf border border-rahmen bg-erhoeht' }[lage]}`}>
      <label className="flex items-center gap-2 min-h-11 sm:min-h-8 text-sm cursor-pointer select-none">
        <input type="checkbox" className="w-4 h-4 shrink-0" checked={an} onChange={(e) => f.setAn(e.target.checked)} />Figur auf dem Spielbrett bewegen
      </label>
      {an && <>
        <label className="flex items-center gap-1.5">um
          <input type="number" inputMode="numeric" min={0} max={999} value={f.feld} onChange={(e) => f.setTicks(e.target.value)} className={ZAHL} data-testid="figur-ticks" />Ticks
        </label>
        {f.ab !== null && (
          <label className="flex items-center gap-1.5" title={typeof figur.ort === 'number' ? 'Eine Reaktion bricht die Vorbereitung ab und zählt vom aktuellen Tick aus (GRW S. 158)' : 'Wer wartet, steigt auf dem aktuellen Tickfeld wieder ein (GRW S. 158)'}>vom aktuellen Feld
            <input type="number" inputMode="numeric" min={0} max={FELDER - 1} value={f.ab} onChange={(e) => f.setAb(e.target.value)} className={ZAHL} data-testid="figur-ab" />
          </label>
        )}
        <span className="text-leise" data-testid="figur-ziel" aria-live="polite">
          {f.ziel !== null ? `${figur.name}: ${ortName(figur.ort)} → ${f.ziel}${f.gabe ? ` (${nTicks(f.ticks! - f.gabe.bringt)})` : ''}` : f.ticks === null ? 'Ohne Ticks bleibt sie stehen.' : f.ticks === 0 ? `${figur.name} bleibt stehen.` : `Feld 0 bis ${FELDER - 1}`}
        </span>
        {!!vorgang.patzer && f.ticks !== null && <span className="text-leise">davon {nTicks(vorgang.patzer)} durch den Patzer</span>}
        {vorgang.varianten?.map((x) => (
          <Wahlknopf key={x.text} gewaehlt={f.ticks === x.ticks} className="text-xs" onClick={() => f.setTicks(String(x.ticks))}>{x.text}: {nTicks(x.ticks)}</Wahlknopf>
        ))}
        {f.gaben.map((k) => (
          <Wahlknopf key={k.stufe} gewaehlt={f.gabe?.stufe === k.stufe} disabled={!k.bezahlbar} className="text-xs" title={k.bezahlbar ? k.text : `Nicht genug Splitterpunkte. ${k.text}`} data-testid={`figur-gabe-${k.stufe === 'Gabe' ? 'einfach' : 'verstaerkt'}`}
            onClick={() => f.setGabe(f.gabe?.stufe === k.stufe ? null : k.stufe)}>{k.name}{k.stufe === 'Gabe' ? '' : ' verstärkt'}: {nTicks(k.bringt)} kürzer ({k.kosten} SP)</Wahlknopf>
        ))}
        {v && f.passt && <span className="basis-full text-leise" data-testid="figur-vorbereitet">Schon vorbereitet: {nTicks(v.ticks)} sind gezogen und hier abgerechnet.</span>}
        {v && !f.passt && vorgang.reaktion && (
          <label className="basis-full flex items-center gap-2 cursor-pointer select-none">
            <input type="checkbox" className="w-4 h-4 shrink-0" checked={f.bleibt} onChange={(e) => f.setBleibt(e.target.checked)} data-testid="figur-bleibt" />
            {v.name} bleibt vorbereitet ({f.bleibtDurch ?? 'sonst bricht die Reaktion das ab, GRW S. 158'})
          </label>
        )}
        {f.erst && onBegonnen && (
          <Knopf eng className="text-xs" data-testid="figur-beginnen" title="Die Figur rückt nur um diesen Teil weiter. Ist sie wieder dran, öffnest du das Fenster noch einmal und würfelst; dann kostet es nur noch den Rest."
            onClick={() => { if (f.beginne()) onBegonnen(); }}>Erst nur: {f.erst.name} ({nTicks(f.erst.ticks)})</Knopf>
        )}
      </>}
      {children}
    </div>
  );
};

/** Für Knöpfe ohne eigenes Fenster (Löschen): Häkchen daneben, der Knopf bekommt `bewege` */
export const MitFigur: React.FC<{ vorgang: FigurVorgang; children: (bewege: () => void) => React.ReactNode }> = ({ vorgang, children }) => {
  const f = useFigurBewegen(vorgang);
  return <>{children(f.bewege)}<FigurHaken f={f} /></>;
};

/** Was gerade vorbereitet ist, mit Abbrechen (danach wartet die Figur ab, GRW S. 167) */
export const VorbereitungHinweis: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { figur, bereit, vorbereitung: v } = useEigeneFigur();
  if (!figur || !v) return null;
  return (
    <div data-testid="figur-vorbereitung" className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-schrift ${className}`}>
      <span><strong>{v.name}</strong> ist vorbereitet ({nTicks(v.ticks)} gezogen). {v.art === 'zauber' ? 'Zum Auslösen den Zauber öffnen.' : 'Zum Angreifen die Waffe öffnen.'}</span>
      <Knopf eng className="text-xs" disabled={!bereit} title="Die Figur kommt aufs Abwartefeld (GRW S. 167)"
        onClick={() => { const zug = brichAb(); if (zug) meldeZug(zug, `${v.name} abgebrochen, ${ortName(zug.nach)}`); else toast.error(FEHLT); }}>Abbrechen</Knopf>
    </div>
  );
};
