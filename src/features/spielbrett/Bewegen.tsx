/**
 * Menü der eigenen Figur auf dem Spielbrett (Stand 159): Bewegen mit Strecke und Ticks, Haltung, Angriff, Zauber und Abwehr. Die Fenster
 * sind dieselben wie in Kampf & Magie und liegen über dem Brett. Dazu die Leiste, solange eine Bewegung gezogen wird.
 */
import React, { useContext, useEffect } from 'react';
import { Footprints, Shield, Swords, Wand2, List } from 'lucide-react';
import { Auswahl, Knopf, Marke } from '../../fundament';
import { regelverstoss, useHausregeln } from '../../fundament/hausregeln';
import { toast } from 'react-hot-toast';
import { FigurHaken, meldeZug, useFigurBewegen } from '../../components/play/FigurBewegen';
import { useKampflage } from '../../components/play/useKampflage';
import { CharacterContext } from '../../context/CharacterContext';
import { usePlaySessionOptional } from '../../context/PlaySessionContext';
import { aufstehenAus, istFreieBewegung } from '../../regelwerk/kampfhandlungen';
import { gelaendeTeiler, type Gelaende } from '../../regelwerk/spieltisch';
import { nTicks } from '../../regelwerk/tickText';
import { RESTLOS, beendeBewegung, beginneBewegung, hoechstens, rest, setzeWeg, type Bewegung } from './bewegung';
import { gehe, setzeVorbereitung, useEigeneFigur } from './eigener';
import { abstand, meterText, type Punkt } from './geometrie';

const kurz = (m: number) => meterText(m).replace(',0', '');

/** Gelände halbiert oder drittelt die Geschwindigkeit (GRW S. 160): dieselbe Angabe wie unter „Umgebung“ in Spielen */
const Gelaendewahl: React.FC = () => {
  const held = useContext(CharacterContext), u = held?.state?.playState?.umgebung;
  if (!held || !gelaendeTeiler('schwierig')) return null;
  const setze = (g: string) => {
    const neu = { ...u, gelaende: (g || undefined) as Gelaende | undefined };
    held.dispatch({ type: 'PLAY_FELDER', payload: { umgebung: Object.values(neu).some((x) => x !== undefined) ? neu : undefined } });
  };
  return (
    <Auswahl beschriftung="Gelände" value={u?.gelaende ?? ''} onChange={(e) => setze(e.target.value)} title="Schwieriges Gelände halbiert, sehr schwieriges drittelt die Geschwindigkeit (GRW S. 160)">
      <option value="">normal</option><option value="schwierig">schwierig: halb so weit</option><option value="sehr_schwierig">sehr schwierig: ein Drittel</option>
    </Auswahl>
  );
};

/** Knöpfe zum eigenen Charakter: nur, wenn seine Figur auf dem Rad steht oder dort wartet */
export const Handlungsmenue: React.FC<{ bewegung: Bewegung | null }> = ({ bewegung }) => {
  const lage = useKampflage(), session = usePlaySessionOptional(), haus = useHausregeln();
  if (!lage?.imKampf || !session) return null;
  const auf = aufstehenAus(lage.haltung), sperre = lage.sperre('fallenlassen'), zaeh = lage.sperre('loesen');
  return (
    <div className="flex flex-col gap-2.5" data-testid="handlungsmenue">
      <div className="flex flex-col gap-1.5" role="group" aria-label="Bewegen">
        <span className="text-xs text-leise flex items-center gap-1.5"><Footprints size={14} aria-hidden /> Bewegen{lage.haltung && <Marke klein ton="erschoepft">{lage.haltung}</Marke>}</span>
        <div className="grid grid-cols-2 gap-1.5">
          {lage.bewegungen.map((b) => {
            const grund = lage.bewegungssperre(b), an = bewegung?.art.id === b.id;
            return (
              <Knopf key={b.id} eng art={an ? 'sekundaer' : 'neutral'} aria-pressed={an} disabled={!!grund && !haus} title={grund ?? b.hinweise.join(' ')} className="flex-col gap-0! py-1 text-xs leading-tight"
                onClick={() => { if (an) { beendeBewegung(); return; } if (grund && regelverstoss(`${grund}.`)) return; beginneBewegung(b); }}>
                <span>{istFreieBewegung(b.id) ? 'Frei' : b.name}</span><span className="text-[11px] text-leise font-normal tabular-nums">{b.ticks ? `${nTicks(b.ticks)} · ` : ''}{kurz(b.meter)}</span>
              </Knopf>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {auf ? <Knopf eng className="text-xs" art="sekundaer" disabled={!!sperre?.regel && !haus} title={sperre?.grund} onClick={() => session.oeffneHandlung(auf)}>Aufstehen …</Knopf>
            : <Knopf eng className="text-xs" disabled={!!sperre && !(sperre.regel && haus)} title={sperre?.grund} onClick={() => session.oeffneHandlung('fallenlassen')}>Fallenlassen …</Knopf>}
          <Knopf eng className="text-xs" disabled={!!zaeh && !haus} title={zaeh?.grund ?? 'Aus dem Kampf lösen: 2 m weg, ohne Gelegenheitsangriff'} onClick={() => session.oeffneHandlung('loesen')}>Lösen …</Knopf>
        </div>
        <Gelaendewahl />
      </div>
      <div className="flex flex-col gap-1.5" role="group" aria-label="Handeln">
        <span className="text-xs text-leise">Handeln</span>
        <div className="grid grid-cols-2 gap-1.5">
          <Knopf eng className="text-xs" onClick={() => session.oeffneHandlung('nahkampfangriff')}><Swords size={14} aria-hidden /> Nahkampf</Knopf>
          <Knopf eng className="text-xs" disabled={!lage.fern.length} title={lage.sperre('fernkampfangriff')?.grund} onClick={() => session.oeffneHandlung('fernkampfangriff')}><Swords size={14} aria-hidden /> Fernkampf</Knopf>
          <Knopf eng className="text-xs" onClick={() => session.oeffneHandlung('zauber_ausloesen')}><Wand2 size={14} aria-hidden /> Zaubern</Knopf>
          <Knopf eng className="text-xs" onClick={() => session.oeffneHandlung('aktive_abwehr')}><Shield size={14} aria-hidden /> Abwehren</Knopf>
        </div>
        <Knopf eng className="text-xs" onClick={() => session.oeffneHandlung('alle')}><List size={14} aria-hidden /> Alle Handlungen</Knopf>
      </div>
    </div>
  );
};

/**
 * Leiste über dem Brett, solange eine Bewegung gewählt ist: was sie kostet, wie weit es noch geht. `ziehe` bekommt der Aufrufer für
 * das Loslassen auf dem Spielfeld; je Bewegung neu aufgebaut (key), damit nichts von der vorigen stehen bleibt.
 */
export const Bewegungsleiste: React.FC<{ b: Bewegung; ziehe: React.RefObject<((p: Punkt) => void) | null> }> = ({ b, ziehe }) => {
  const { figur, vorbereitung } = useEigeneFigur(), session = usePlaySessionOptional(), haus = useHausregeln();
  const f = useFigurBewegen({ ticks: b.art.handlung ? b.art.ticks : 0, aktiv: b.art.handlung });
  const uebrig = rest(b), ende = b.weg[b.weg.length - 1], gezogen = b.weg.length > 1;
  // jemand anderes hat sie bewegt, sie ist weg, oder der Zug ist zurückgenommen: Dann gilt diese Bewegung nicht mehr
  const passt = !!figur && figur.id === b.figur && abstand(figur, ende) < 0.02 && (!b.zug || figur.ort === b.zug.nach);
  useEffect(() => { if (!passt) beendeBewegung(); }, [passt]);

  ziehe.current = (p) => {
    let nach = p;
    if (abstand(ende, p) > uebrig + 0.005) {
      if (!haus) nach = hoechstens(ende, p, uebrig);
      else regelverstoss(`${b.art.name}: weiter als ${kurz(b.art.meter)}.`);
    }
    const weit = abstand(ende, nach);
    if (weit < 0.05) return;
    nach = { x: Math.round(nach.x * 100) / 100, y: Math.round(nach.y * 100) / 100 };
    const weg = [...b.weg, nach], lauf = { weg, teile: b.art.teilstrecken, ...(b.art.keineReaktionen ? { ohneReaktion: true as const } : {}) };
    if (b.zug) {
      // nächstes Stück derselben Bewegung: keine Ticks mehr, Rückgängig nimmt weiter alles auf einmal zurück
      if (!gehe(nach)) { toast.error('Die Figur ließ sich nicht bewegen.'); return; }
      if (b.zug.feld) b.zug.feld.nach = nach;
      if (vorbereitung?.lauf && figur) setzeVorbereitung(figur.id, { ...vorbereitung, lauf });
      setzeWeg(weg, b.zug);
    } else {
      const zug = (b.art.handlung ? f.bewege({ feld: nach, laufend: { id: b.art.id, name: b.art.name, lauf } }) : null) ?? gehe(nach);
      if (!zug) { toast.error('Die Figur ließ sich nicht bewegen.'); return; }
      session?.figurSichern?.(zug);
      session?.logEintrag?.({ category: 'combat', title: b.art.name, description: `${meterText(weit)} von höchstens ${kurz(b.art.meter)}${zug.von !== zug.nach ? `, ${nTicks(f.ticks ?? 0)}` : ''}` });
      if (!b.art.handlung) meldeZug(zug, `${b.art.name}, ${meterText(weit)}`);
      setzeWeg(weg, zug);
    }
    if (uebrig - weit < RESTLOS) beendeBewegung();
  };

  return (
    <div data-testid="bewegungsleiste" role="status" className="pointer-events-auto max-w-[min(100%,820px)] flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 px-3 py-1.5 rounded-karte border border-gold bg-flaeche text-xs text-schrift shadow-lg">
      <span><strong>{b.art.name}</strong>: {gezogen ? `noch ${meterText(uebrig)}, weiterziehen oder fertig` : `Zieh ${figur?.name ?? 'deine Figur'} bis zu ${kurz(b.art.meter)} weit`}</span>
      {!gezogen && b.art.handlung && <FigurHaken f={f} lage="zug" />}
      <Knopf eng className="text-xs" onClick={beendeBewegung}>{gezogen ? 'Fertig' : 'Abbrechen'}</Knopf>
      {!gezogen && b.art.hinweise.length > 0 && <span className="basis-full text-center text-[11px] text-leise">{b.art.hinweise.join(' ')}</span>}
    </div>
  );
};
