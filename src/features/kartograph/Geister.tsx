/**
 * Kartograph: der Geiststift, derselbe wie auf dem Spielbrett (Aussehen und Dauer von dort). Alle sehen ihn live und mit Namen, nach dem
 * Absetzen geht er von selbst wieder weg. Gezeichnet wird mit dem Werkzeug oder jederzeit mit gedrückter rechter Maustaste; wer dabei nicht zieht, pingt.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type OlKarte from 'ol/Map';
import type MapBrowserEvent from 'ol/MapBrowserEvent';
import PointerInteraction from 'ol/interaction/Pointer';
import { unByKey } from 'ol/Observable';
import { neueKennung } from '../runde/vermittlung';
import { GEIST } from '../spielbrett/runde';
import { freiPfad, strichfarbe, type Strichfarbe } from '../spielbrett/zeichnung';
import { gerundet, type Kartenbild } from './karte';
import type { Geist } from './runde';

/** wie auf dem Spielbrett: höchstens so oft senden, und wer stillhält, soll bei den anderen nicht verschwinden */
const SENDEN_ALLE_MS = 120, PULS_MS = 2_000;
/** Zahlen (x, y) je Strich; danach geht es in einem neuen weiter, der Anfang schwindet schon */
const STRICH_HOECHSTENS = 900;

/** Bis die rechte Maustaste losgelassen ist, öffnet sich kein Kontextmenü, auch wenn sie neben der Karte losgelassen wird (Windows zeigt es erst dann) */
function ohneMenue(): void {
  const halt = (e: Event) => e.preventDefault();
  window.addEventListener('contextmenu', halt, true);
  const fertig = () => { setTimeout(() => window.removeEventListener('contextmenu', halt, true), 60); window.removeEventListener('pointerup', fertig, true); window.removeEventListener('pointercancel', fertig, true); };
  window.addEventListener('pointerup', fertig, true);
  window.addEventListener('pointercancel', fertig, true);
}

/** Lage der Karte auf dem Bildschirm: Kartenstelle oben links, Bildpunkte je Bildschirmpunkt */
interface Sicht { x: number; y: number; a: number }

/** breiter, blasser Saum und heller Kern; schwindet nach dem Absetzen */
const Strich: React.FC<{ g: Geist; sicht: Sicht }> = ({ g, sicht }) => {
  const [weg, setWeg] = useState(false);
  useEffect(() => {
    if (!g.ende) return;
    const t = setTimeout(() => setWeg(true), GEIST.bleibt);
    return () => clearTimeout(t);
  }, [g.ende]);
  const d = useMemo(() => freiPfad(g.p.map((v, i) => (i % 2 ? sicht.y - v : v - sicht.x) / sicht.a)), [g.p, sicht]);
  const f = strichfarbe(g.farbe).linie;
  return (
    <g data-testid="geiststrich" className="fill-none transition-opacity ease-out" style={{ opacity: weg ? 0 : 1, transitionDuration: `${GEIST.ausblenden}ms` }} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} className={f} strokeWidth={16} strokeOpacity={0.28} />
      <path d={d} className={f} strokeWidth={6} strokeOpacity={0.95} />
    </g>
  );
};

export const Geister: React.FC<{
  map: OlKarte;
  bild: Kartenbild;
  /** Striche der anderen und eigene, die gerade verblassen */
  geister: Record<string, Geist>;
  farbe: Strichfarbe;
  /** das Werkzeug ist in der Hand: auch die linke Taste und der Finger zeichnen */
  werkzeug: boolean;
  /** Zwischenstand; gesendet werden nur die Zahlen ab `ab`. null: abgebrochen */
  onGeist: (id: string, g: Pick<Geist, 'farbe' | 'p' | 'ende'> | null, ab: number) => boolean;
  onPing: (stelle: { clientX: number; clientY: number }) => void;
}> = (props) => {
  const { map, bild, geister } = props;
  const p = useRef(props);
  p.current = props;
  const [eigener, setEigener] = useState<{ id: string; g: Geist } | null>(null);

  useEffect(() => {
    let zug: { id: string; farbe: Strichfarbe; p: number[]; letzter: number[]; gesendet: number } | null = null, druck: { clientX: number; clientY: number } | null = null;
    let spaeter = 0, puls = 0, zuletzt = 0;
    const stelle = (pixel: number[]) => gerundet(map.getCoordinateFromPixel(pixel), bild);
    const zeige = () => setEigener(zug && { id: zug.id, g: { von: '', name: '', farbe: zug.farbe, p: zug.p } });
    const sende = (ende = false) => {
      if (!zug) return;
      window.clearTimeout(spaeter); spaeter = 0; zuletzt = performance.now();
      // zu viele auf einmal: Der Strich hört auf, statt nur hier zu sehen zu sein
      if (!p.current.onGeist(zug.id, { farbe: zug.farbe, p: zug.p, ...(ende ? { ende: true as const } : {}) }, zug.gesendet)) { fertig(); return; }
      zug.gesendet = zug.p.length;
    };
    const sendeBald = () => { if (!spaeter) spaeter = window.setTimeout(sende, Math.max(0, SENDEN_ALLE_MS - (performance.now() - zuletzt))); };
    const beginne = (pixel: number[]) => { zug = { id: neueKennung(), farbe: p.current.farbe, p: [...stelle(pixel)], letzter: pixel, gesendet: 0 }; };
    const fertig = () => { window.clearTimeout(spaeter); window.clearInterval(puls); spaeter = puls = 0; zug = null; druck = null; window.removeEventListener('keydown', taste, true); zeige(); };
    const brichAb = () => { if (zug) p.current.onGeist(zug.id, null, 0); fertig(); };
    const taste = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); brichAb(); } };
    const griff = new PointerInteraction({
      handleDownEvent: (e: MapBrowserEvent) => {
        const o = e.originalEvent as PointerEvent;
        if (o.isPrimary === false || !(o.button === 2 || (p.current.werkzeug && o.button === 0))) return false;
        if (o.button === 2) ohneMenue();
        druck = { clientX: o.clientX, clientY: o.clientY };
        return true;
      },
      handleDragEvent: (e: MapBrowserEvent) => {
        if (!druck) return;
        // zweiter Finger: Karte vergrößern statt zeichnen
        if ((e.activePointers?.length ?? 1) > 1) { brichAb(); return; }
        const o = e.originalEvent as PointerEvent;
        if (!zug) {
          beginne(map.getEventPixel(druck as MouseEvent));
          window.addEventListener('keydown', taste, true);
          puls = window.setInterval(sende, PULS_MS);
        }
        // alle Zwischenpunkte, die der Browser zu einem Ereignis zusammengefasst hat: schnelle Bögen bleiben rund
        const alle = o.getCoalescedEvents?.() ?? [], neu: number[] = [];
        let { letzter } = zug!;
        for (const t of alle.length ? alle : [o]) {
          const q = map.getEventPixel(t);
          if (Math.hypot(q[0] - letzter[0], q[1] - letzter[1]) < 2) continue;
          neu.push(...stelle(q)); letzter = q;
        }
        if (!neu.length) return;
        zug = { ...zug!, p: [...zug!.p, ...neu], letzter };
        if (zug.p.length > STRICH_HOECHSTENS) { sende(true); if (!zug) return; beginne(letzter); }
        zeige();
        sendeBald();
      },
      handleUpEvent: () => {
        const stehen = druck;
        if (zug) sende(true); else if (stehen) p.current.onPing(stehen);
        fertig();
        return false;
      },
    });
    map.addInteraction(griff);
    return () => { if (zug) brichAb(); map.removeInteraction(griff); };
  }, [map, bild]);

  const alle = Object.entries(eigener ? { ...geister, [eigener.id]: eigener.g } : geister), da = alle.length > 0;
  const [sicht, setSicht] = useState<Sicht | null>(null);
  useEffect(() => {
    if (!da) return;
    const lies = () => {
      const o = map.getCoordinateFromPixel([0, 0]), a = map.getView().getResolution();
      if (o && a) setSicht((s) => (s && s.x === o[0] && s.y === o[1] && s.a === a ? s : { x: o[0], y: o[1], a }));
    };
    lies();
    const k = map.on('postrender', lies);
    return () => unByKey(k);
  }, [map, da]);
  if (!da || !sicht) return null;
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
      <svg className="absolute inset-0 w-full h-full">{alle.map(([id, g]) => <Strich key={id} g={g} sicht={sicht} />)}</svg>
      {alle.map(([id, g]) => g.name && !g.ende && g.p.length > 1 && (
        <span key={id} className="absolute text-xs whitespace-nowrap bg-seite text-schrift rounded-knopf px-2 py-0.5 -translate-x-1/2 -translate-y-full -mt-3" style={{ left: (g.p[g.p.length - 2] - sicht.x) / sicht.a, top: (sicht.y - g.p[g.p.length - 1]) / sicht.a }}>{g.name}</span>
      ))}
    </div>
  );
};
