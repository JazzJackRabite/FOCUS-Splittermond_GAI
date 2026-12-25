/**
 * Kartograph: die Karte selbst (OpenLayers). Zeigt Bild, Orte, Linien, Messung und Gitter und meldet, was mit dem gewählten
 * Werkzeug geschieht. Der Inhalt kommt von außen; hier wird nichts gespeichert.
 *
 * Kartenkoordinaten sind die Bildpunkte aus karte.ts (Nullpunkt unten links), als eigenes Bezugssystem angemeldet.
 */
import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize, Radar, ZoomIn, ZoomOut } from 'lucide-react';
import Feature from 'ol/Feature';
import OlKarte from 'ol/Map';
import type MapBrowserEvent from 'ol/MapBrowserEvent';
import Overlay, { type Positioning } from 'ol/Overlay';
import View from 'ol/View';
import type { EventsKey } from 'ol/events';
import { unByKey } from 'ol/Observable';
import LineString from 'ol/geom/LineString';
import MultiLineString from 'ol/geom/MultiLineString';
import Point from 'ol/geom/Point';
import { noModifierKeys, primaryAction } from 'ol/events/condition';
import DoubleClickZoom from 'ol/interaction/DoubleClickZoom';
import Draw from 'ol/interaction/Draw';
import Interaction from 'ol/interaction/Interaction';
import PointerInteraction from 'ol/interaction/Pointer';
import { defaults as grundbedienung } from 'ol/interaction/defaults';
import ImageLayer from 'ol/layer/Image';
import VectorLayer from 'ol/layer/Vector';
import Projection from 'ol/proj/Projection';
import Static from 'ol/source/ImageStatic';
import VectorSource from 'ol/source/Vector';
import { Knopf } from '../../fundament';
import { FANG, abstand, fensterplatz, gefangen, gitter as gitterlinien, knotenBei, koordinaten, laenge, leiste, ohnePunkt, stelleAuf, strecke } from './geometrie';
import { gerundet, type Karte, type Kartenbild, type Linienstil, type Massstab, type Ort, type Punkt, type Weg } from './karte';
import { gitterlinie, mitte, stilgeber } from './kartenstil';
import { reiseErgebnis } from './reise';
import { Geister } from './Geister';
import type { Strichfarbe } from '../spielbrett/zeichnung';
import type { Geist, Zeig } from './runde';
import { useRegelwerk } from '../../regelwerk/RegelwerkContext';
import { zeigerFuer } from './zeiger';
import { Nadel, farbwerte } from './zeichen';

export type Werkzeug = 'hand' | 'marker' | 'messen' | 'weg' | 'geist' | 'massstab';
export interface Auswahl { art: 'ort' | 'weg'; id: string; /** angeklickte Stelle einer Linie */ bei?: Punkt }

export interface Flaechengriff {
  /** Liegt das außerhalb des Ausschnitts, die Karte dorthin schieben, sonst nichts bewegen; zurück kommt die Stelle für das Infofenster */
  zeige: (e: Ort | Weg) => Punkt | undefined;
  /** laufende Zeichnung: letzten Punkt zurücknehmen, abschließen, verwerfen */
  zurueck: () => void;
  abschliessen: () => void;
  verwerfen: () => void;
}

interface Props {
  karte: Karte;
  bild: Kartenbild;
  adresse: string;
  werkzeug: Werkzeug;
  /** Aussehen der Linie, die gerade gezeichnet wird */
  stil: Linienstil;
  auswahl: Auswahl | null;
  darfVerschieben: boolean;
  namen: boolean;
  gitter: boolean;
  zeigt: Zeig[];
  /** abgeschlossene Messung bleibt stehen, bis hier null kommt */
  messung: Punkt[] | null;
  /** gezogene Maßstabslinie, solange der Dialog offen ist */
  massstabslinie: [Punkt, Punkt] | null;
  onAuswahl: (a: Auswahl | null) => void;
  onOrt: (p: Punkt) => void;
  onVerschoben: (id: string, p: Punkt) => void;
  /** Punkte der gewählten Linie geändert; keine Teile: Es bliebe keine Linie übrig. false: ging nicht */
  onPunkte: (id: string, teile: Punkt[][]) => boolean;
  onLinie: (punkte: Punkt[]) => void;
  /** Punkte während des Zeichnens, einschließlich der Stelle unter dem Zeiger */
  onEntwurf: (punkte: Punkt[] | null) => void;
  onMessung: (punkte: Punkt[] | null) => void;
  onMassstab: (a: Punkt, b: Punkt) => void;
  /** Rechtsklick oder langer Druck mit dem Finger: auf diese Stelle oder diesen Ort zeigen */
  onPing: (p: Punkt, ort?: string) => void;
  /** Geiststift (Geister.tsx) */
  geister: Record<string, Geist>;
  geistfarbe: Strichfarbe;
  onGeist: (id: string, g: Pick<Geist, 'farbe' | 'p' | 'ende'> | null, ab: number) => boolean;
  popup: React.ReactNode;
  popupBei: Punkt | null;
  children?: React.ReactNode;
}

const TREFFER = 7;
const ohneDoppelte = (p: Punkt[]): Punkt[] => p.filter((q, i) => i === 0 || q[0] !== p[i - 1][0] || q[1] !== p[i - 1][1]);
/**
 * Erst nach dem Klick des Browsers: Am Handy trifft er sonst den Dialog, der sich unter dem Finger gerade geöffnet hat
 */
const nachKlick = (f: () => void) => { setTimeout(f, 80); };
/** So nah am Punkt einer Linie greift man ihn */
const ECKE = 11;
/** So schnell hintereinander gelten zwei Klicks auf einen Punkt als Doppelklick (wie Windows); OpenLayers lässt nur 250 ms */
const DOPPELKLICK_MS = 500;
/** [Teil, Punkt] der Linie, der dieser Stelle am nächsten liegt */
const eckeBei = (map: OlKarte, f: Feature, pixel: number[], hoechstens: number): [number, number] | null => {
  let ecke: [number, number] | null = null, nah = hoechstens;
  (f.getGeometry() as MultiLineString).getCoordinates().forEach((t, i) => t.forEach((q, k) => {
    const [x, y] = map.getPixelFromCoordinate(q), a = Math.hypot(x - pixel[0], y - pixel[1]);
    if (a <= nah) { nah = a; ecke = [i, k]; }
  }));
  return ecke;
};
/** mit dem Finger: Infofenster weiter weg, sonst trifft er es statt des Punkts */
const grob = () => typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
const zeichnet = (w: Werkzeug) => w === 'messen' || w === 'weg';

/**
 * Hülle für React-Inhalt auf der Karte. Element und Auflage entstehen zusammen: Im Entwicklungsmodus ruft React den Anfangswert zweimal
 * auf, und eine zweite Auflage mit demselben Element nähme es der ersten weg – das Fenster wäre leer (so in der Vorschau von AI Studio).
 */
const useAuflage = (optionen: { positioning: Positioning; stopEvent?: boolean }) =>
  useState(() => { const el = document.createElement('div'); return { el, auflage: new Overlay({ element: el, ...optionen }) }; })[0];

/** React-Inhalt an einer Stelle der Karte */
export const Auflage: React.FC<{ map: OlKarte; bei: Punkt; lage: Positioning; children: React.ReactNode }> = ({ map, bei, lage, children }) => {
  const { el, auflage } = useAuflage({ positioning: lage, stopEvent: false });
  useLayoutEffect(() => { map.addOverlay(auflage); return () => { map.removeOverlay(auflage); }; }, [map, auflage]);
  const [x, y] = bei;
  useEffect(() => { auflage.setPosition([x, y]); }, [auflage, x, y]);
  return createPortal(children, el);
};

/** Infofenster des Gewählten. Es sucht sich einen Platz in der Fläche; die Karte bleibt beim Anwählen stehen. */
const Infofenster: React.FC<{ map: OlKarte; bei: Punkt; nadel: boolean; meiden: Punkt[]; children: React.ReactNode }> = ({ map, bei, nadel, meiden, children }) => {
  const { el, auflage } = useAuflage({ positioning: 'top-left' });
  const punkte = useRef(meiden);
  punkte.current = meiden;
  useLayoutEffect(() => { map.addOverlay(auflage); return () => { map.removeOverlay(auflage); }; }, [map, auflage]);
  const [x, y] = bei;
  useLayoutEffect(() => {
    let wartet: EventsKey | null = null;
    const setze = () => {
      wartet = null;
      auflage.setPosition([x, y]);
      const flaeche = map.getSize(), stelle = map.getPixelFromCoordinate([x, y]);
      if (!flaeche || !stelle) { wartet = map.once('postrender', setze) as EventsKey; return; }
      const [links, oben] = fensterplatz({
        flaeche, fenster: [el.offsetWidth, el.offsetHeight], bei: stelle, meiden: punkte.current.map((q) => map.getPixelFromCoordinate(q)), frei: grob() ? 26 : 10,
        luft: nadel ? { oben: 58, unten: 30, seite: 32 } : grob() ? { oben: 30, unten: 30, seite: 30 } : { oben: 16, unten: 16, seite: 16 },
      });
      auflage.setOffset([links - stelle[0], oben - stelle[1]]);
      el.style.visibility = '';
    };
    const spaeter = (wann: 'moveend' | 'postrender') => { if (!wartet) wartet = map.once(wann, setze) as EventsKey; };
    // fährt die Karte gerade dorthin, erst nach der Ankunft zeigen
    if (map.getView().getAnimating()) { el.style.visibility = 'hidden'; spaeter('moveend'); } else setze();
    // anderer Inhalt oder andere Fenstergröße: neuer Platz
    const b = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { if (!wartet) setze(); });
    b?.observe(el);
    const groesse = map.on('change:size', () => spaeter('postrender'));
    return () => { b?.disconnect(); unByKey(groesse); if (wartet) unByKey(wartet); };
  }, [map, auflage, el, x, y, nadel]);
  return createPortal(children, el);
};

/** Maßstabsleiste und Koordinaten; eigener Baustein, damit nicht bei jeder Mausbewegung die ganze Ansicht neu entsteht */
const Fusszeile: React.FC<{ map: OlKarte; bild: Kartenbild; massstab: Massstab | null }> = ({ map, bild, massstab }) => {
  const [stand, setStand] = useState<{ p: number[]; zeiger: boolean; aufloesung: number }>({ p: [0, 0], zeiger: false, aufloesung: 1 });
  useEffect(() => {
    let zeiger: number[] | null = null;
    const neu = () => { const v = map.getView(); setStand({ p: zeiger ?? v.getCenter() ?? [0, 0], zeiger: !!zeiger, aufloesung: v.getResolution() ?? 1 }); };
    const bewegt = map.on('pointermove', (e) => {
      const [x, y] = e.coordinate;
      // am Finger ist nichts abzulesen, und neben dem Bild gibt es keine Koordinaten: dann gilt die Mitte
      zeiger = (e.originalEvent as PointerEvent).pointerType === 'touch' || x < 0 || y < 0 || x > bild.breite || y > bild.hoehe ? null : e.coordinate;
      neu();
    });
    const sicht = [map.getView().on('change:resolution', neu), map.getView().on('change:center', neu)];
    const weg = () => { zeiger = null; neu(); };
    const el = map.getViewport()!;
    el.addEventListener('pointerleave', weg);
    neu();
    return () => { unByKey([bewegt, ...sicht]); el.removeEventListener('pointerleave', weg); };
  }, [map, bild.breite, bild.hoehe]);
  const l = massstab && leiste(massstab, stand.aufloesung, 120);
  return (
    <div className="absolute left-2 right-2 bottom-2 z-10 flex items-end justify-between gap-2 pointer-events-none text-[11px] sm:text-xs">
      {l ? (
        <div className="bg-seite text-schrift rounded-knopf px-2 py-1 text-center" data-testid="massstabsleiste">
          <div className="border-schrift border-2 border-t-0 h-1.5" style={{ width: `${l.breite}px` }} />{l.text}
        </div>
      ) : <div className="bg-seite text-leise rounded-knopf px-2 py-1">Noch kein Maßstab</div>}
      <div className="bg-seite text-schrift rounded-knopf px-2 py-1 tabular-nums text-right" data-testid="koordinaten">{!stand.zeiger && <span className="text-leise">Mitte </span>}{koordinaten(stand.p, massstab)}</div>
    </div>
  );
};

export const Kartenflaeche = React.forwardRef<Flaechengriff, Props>((props, ref) => {
  const { karte, bild, adresse, werkzeug, auswahl, darfVerschieben, namen, gitter, zeigt, messung, massstabslinie, popup, popupBei, children } = props;
  const ziel = useRef<HTMLDivElement>(null);
  const p = useRef(props);
  p.current = props;
  const farben = useMemo(farbwerte, []);
  /** für die Reisezeiten an den Linien: das Regelpaket kann nach der Karte fertig werden */
  const { katalog } = useRegelwerk();
  /** Stelle der gewählten Linie unter dem Zeiger */
  const griffBei = useRef<Punkt | null>(null);
  /** Ort, an dem der Linienpunkt unter dem Zeiger gerade einrastet */
  const fang = useRef<string | null>(null);
  const stile = useMemo(() => stilgeber(farben, () => ({ auswahl: p.current.auswahl?.id ?? null, griffe: p.current.darfVerschieben, griffBei: griffBei.current, fang: fang.current, namen: p.current.namen, massstab: p.current.karte.massstab,
    amOrt: ([x, y]) => p.current.karte.orte.some((o) => o.x === x && o.y === y),
    reisetext: (w, l) => { const m = p.current.karte.massstab!, r = w.reise && reiseErgebnis(l * m.kmJePixel, w.reise); return [strecke(l, m), r?.dauer].filter(Boolean).join(' · '); },
  })), [farben]);
  const [map, setMap] = useState<OlKarte | null>(null);
  const [zieht, setZieht] = useState(false);
  const quellen = useMemo(() => ({ orte: new VectorSource(), wege: new VectorSource(), messung: new VectorSource(), massstab: new VectorSource(), gitter: new VectorSource(), fang: new VectorSource() }), []);
  const ebenen = useMemo(() => {
    const e = {
      gitter: new VectorLayer({ source: quellen.gitter, style: stile.gitter, visible: false, updateWhileInteracting: true }),
      wege: new VectorLayer({ source: quellen.wege, style: stile.weg, declutter: 'namen', updateWhileInteracting: true, updateWhileAnimating: true }),
      messung: new VectorLayer({ source: quellen.messung, style: stile.messung, declutter: 'messung' }),
      orte: new VectorLayer({ source: quellen.orte, style: stile.ort, declutter: 'namen', updateWhileInteracting: true, updateWhileAnimating: true }),
      massstab: new VectorLayer({ source: quellen.massstab, style: stile.massstab }),
      fang: new VectorLayer({ source: quellen.fang, style: stile.fang, updateWhileInteracting: true }),
    };
    return e;
  }, [quellen, stile]);
  const zeichnung = useRef<Draw | null>(null);
  /** Ring um den Linienpunkt, an dem gerade etwas einrastet */
  const ring = useMemo(() => (q: Punkt | null) => {
    const da = quellen.fang.getFeatures()[0]?.getGeometry() as Point | undefined, alt = da?.getCoordinates();
    if (q?.[0] !== alt?.[0] || q?.[1] !== alt?.[1]) { quellen.fang.clear(); if (q) quellen.fang.addFeature(new Feature(new Point(q))); }
  }, [quellen]);
  /**
   * Rastet hier ein Linienpunkt an einem Ort oder am Punkt einer anderen Linie ein? Der nächste gewinnt und leuchtet auf. null: nein.
   * `eigene`: die Linie, die gerade bearbeitet wird; an sich selbst rastet sie nicht ein.
   */
  const fange = useMemo(() => (m: OlKarte, pixel: readonly number[] | null, eigene = ''): Punkt | null => {
    const { orte, wege } = p.current.karte;
    let o = pixel && gefangen(pixel, orte.map((e) => ({ id: e.id, p: [e.x, e.y] as Punkt, stelle: m.getPixelFromCoordinate([e.x, e.y]) })));
    let q = pixel && knotenBei(wege.filter((w) => w.id !== eigene), m.getCoordinateFromPixel([...pixel]), FANG * (m.getView().getResolution() ?? 1));
    if (o && q) { const bis = (z: Punkt) => abstand(m.getPixelFromCoordinate(z), pixel!); if (bis(q) < bis(o.p)) o = null; else q = null; }
    if (fang.current !== (o?.id ?? null)) { fang.current = o?.id ?? null; ebenen.orte.changed(); }
    ring(q);
    return o ? o.p : q;
  }, [ebenen, ring]);
  const bearbeitet = useRef<Feature | null>(null);
  /** Der letzte Druck galt einem Punkt der gewählten Linie; der Klick danach wählt nichts an und nichts ab */
  const gegriffen = useRef(false);
  /** Der Finger hat gerade durch langes Drücken gepingt; das Loslassen wählt nichts an und nichts ab */
  const gepingt = useRef(false);

  /** Umgekehrt: Rastet ein Ort hier an einem Linienpunkt ein? Dort erscheint dann ein Ring. null: nein */
  const fangeOrt = useMemo(() => (m: OlKarte, stelle: readonly number[] | null): Punkt | null => {
    const q = stelle && knotenBei(p.current.karte.wege, stelle, FANG * (m.getView().getResolution() ?? 1));
    ring(q);
    return q;
  }, [ring]);

  // ---------------------------------------------------------------- Karte anlegen (einmal je Bild)
  useEffect(() => {
    const flaeche = [0, 0, bild.breite, bild.hoehe];
    const bezug = new Projection({ code: `focus-karte-${bild.hash.slice(0, 8)}`, units: 'pixels', extent: flaeche });
    const m = new OlKarte({
      // so weit darf die Hand beim Klicken wackeln; mit dem einen Punkt von OpenLayers wird aus fast jedem Doppelklick ein Ziehen
      moveTolerance: 4, target: ziel.current!, controls: [], interactions: grundbedienung({ altShiftDragRotate: false, pinchRotate: false }),
      layers: [new ImageLayer({ source: new Static({ url: adresse, projection: bezug, imageExtent: flaeche }) }), ...Object.values(ebenen)],
      view: new View({
        projection: bezug, center: [bild.breite / 2, bild.hoehe / 2], extent: flaeche, constrainOnlyCenter: true, enableRotation: false,
        maxResolution: Math.max(bild.breite, bild.hoehe) / 260, minResolution: 1 / 8, resolution: Math.max(bild.breite, bild.hoehe) / 600,
      }),
    });
    const einpassen = () => { const g = m.getSize(); if (g && g[0] > 0) m.getView().fit(flaeche, { size: g, padding: [6, 6, 6, 6] }); };
    einpassen();
    if (!m.getSize()?.[0]) m.once('change:size', einpassen);
    setMap(m);
    return () => { m.setLayers([]); m.setTarget(undefined); m.dispose(); setMap(null); };
  }, [bild.hash, bild.breite, bild.hoehe, adresse, ebenen]);

  // ---------------------------------------------------------------- Inhalt abgleichen
  useEffect(() => {
    const gleiche = <T extends { id: string }>(quelle: VectorSource, liste: T[], form: (f: Feature, e: T) => void) => {
      const da = new Set(liste.map((e) => e.id));
      for (const f of quelle.getFeatures()) if (!da.has(String(f.getId()))) quelle.removeFeature(f);
      for (const e of liste) {
        let f = quelle.getFeatureById(e.id) as Feature | null;
        if (f?.get('daten') === e) continue;
        const neu = !f;
        f ??= new Feature();
        // was gerade bearbeitet wird, ändert niemand unter der Hand
        if (f !== bearbeitet.current) form(f, e);
        f.set('daten', e);
        if (neu) { f.setId(e.id); quelle.addFeature(f); }
      }
    };
    gleiche(quellen.orte, karte.orte, (f, o) => f.setGeometry(new Point([o.x, o.y])));
    gleiche(quellen.wege, karte.wege, (f, w) => f.setGeometry(new MultiLineString(w.teile)));
  }, [karte.orte, karte.wege, quellen]);
  useEffect(() => { ebenen.orte.changed(); ebenen.wege.changed(); }, [auswahl?.id, darfVerschieben, namen, ebenen]);
  useEffect(() => { ebenen.messung.changed(); ebenen.wege.changed(); }, [karte.massstab, karte.orte, katalog, ebenen]);
  useEffect(() => { if (!messung) quellen.messung.clear(); }, [messung, quellen]);
  useEffect(() => { quellen.massstab.clear(); if (massstabslinie) quellen.massstab.addFeature(new Feature(new LineString(massstabslinie))); }, [massstabslinie, quellen]);

  // ---------------------------------------------------------------- Gitter
  useEffect(() => {
    ebenen.gitter.setVisible(gitter && !!karte.massstab);
    if (!map || !gitter || !karte.massstab) return;
    const m = karte.massstab;
    const neu = () => {
      const v = map.getView(), g = map.getSize();
      if (!g) return;
      quellen.gitter.clear(true);
      quellen.gitter.addFeatures(gitterlinien(m, bild, v.getResolution() ?? 1, v.calculateExtent(g)).map((l) => gitterlinie(l.von, l.bis, l.achse, l.text)));
    };
    neu();
    const k = [map.getView().on('change:center', neu), map.getView().on('change:resolution', neu)];
    const groesse = map.on('change:size', neu);
    return () => { unByKey([...k, groesse]); };
  }, [map, gitter, karte.massstab, bild, ebenen, quellen]);

  // ---------------------------------------------------------------- Werkzeuge
  useEffect(() => {
    if (!map) return;
    const el = ziel.current!;
    const zeiger = zeigerFuer(werkzeug, farben);
    el.style.cursor = zeiger;
    const doppelklick = map.getInteractions().getArray().find((i) => i instanceof DoubleClickZoom);
    doppelklick?.setActive(werkzeug === 'hand');
    const abbau: (() => void)[] = [() => { doppelklick?.setActive(true); }];
    const dazu = (i: Interaction) => { map.addInteraction(i); abbau.push(() => { map.removeInteraction(i); }); };
    const nurOrteUndWege = { hitTolerance: TREFFER, layerFilter: (l: unknown) => l === ebenen.orte || l === ebenen.wege };
    const treffer = (pixel: number[]): Feature | null => {
      const alle = map.getFeaturesAtPixel(pixel, nurOrteUndWege) as Feature[];
      // Nadeln vor Linien
      return alle.find((f) => quellen.orte.hasFeature(f)) ?? alle[0] ?? null;
    };

    if (werkzeug === 'hand') {
      const klick = map.on('click', (e: MapBrowserEvent) => {
        if (gegriffen.current || gepingt.current) return;
        const f = treffer(e.pixel);
        if (!f) { p.current.onAuswahl(null); return; }
        const id = String(f.getId());
        if (quellen.orte.hasFeature(f)) p.current.onAuswahl({ art: 'ort', id });
        else p.current.onAuswahl({ art: 'weg', id, bei: gerundet(f.getGeometry()!.getClosestPoint(e.coordinate), bild) });
      });
      const ueber = map.on('pointermove', (e: MapBrowserEvent) => {
        // mit der rechten Taste zeichnet der Geiststift, die Karte bleibt stehen
        if (e.dragging) { el.style.cursor = (e.originalEvent as PointerEvent).buttons === 2 ? zeigerFuer('geist', farben) : 'grabbing'; return; }
        const f = treffer(e.pixel);
        const meins = f && f.getId() === p.current.auswahl?.id && p.current.darfVerschieben;
        el.style.cursor = !f ? zeiger : meins && (quellen.orte.hasFeature(f) || eckeBei(map, f, e.pixel, ECKE)) ? 'move' : 'pointer';
      });
      // zweimal auf einen Eintrag geklickt heißt anwählen, nicht hineinzoomen
      const doppelt = map.on('dblclick', (e: MapBrowserEvent) => { if (gegriffen.current || treffer(e.pixel)) e.stopPropagation(); });
      abbau.push(() => unByKey([klick, ueber, doppelt]));
    } else if (werkzeug === 'marker') {
      const klick = map.on('click', (e: MapBrowserEvent) => {
        const [x, y] = e.coordinate;
        if (x < 0 || y < 0 || x > bild.breite || y > bild.hoehe) return;
        const q = fangeOrt(map, [x, y]) ?? gerundet([x, y], bild);
        nachKlick(() => p.current.onOrt(q));
      });
      const ueber = map.on('pointermove', (e: MapBrowserEvent) => { if (!e.dragging) fangeOrt(map, e.coordinate); });
      abbau.push(() => { unByKey([klick, ueber]); fangeOrt(map, null); });
    } else if (zeichnet(werkzeug)) {
      const d = new Draw({ type: 'LineString', stopClick: true, /* die rechte Taste pingt */ condition: (e) => noModifierKeys(e) && primaryAction(e), style: werkzeug === 'messen' ? stile.messung : (f, a) => stile.entwurf(p.current.stil)(f, a), ...(werkzeug === 'messen' ? { source: quellen.messung } : {}) });
      zeichnung.current = d;
      const lies = (g: LineString) => ohneDoppelte(g.getCoordinates().map((q) => gerundet(q, bild)));
      d.on('drawstart', (e) => {
        if (werkzeug === 'messen') { quellen.messung.clear(); p.current.onMessung(null); }
        const g = e.feature.getGeometry() as LineString;
        g.on('change', () => p.current.onEntwurf(lies(g)));
      });
      d.on('drawabort', () => p.current.onEntwurf(null));
      d.on('drawend', (e) => {
        const punkte = lies(e.feature.getGeometry() as LineString);
        p.current.onEntwurf(null);
        if (punkte.length < 2) { setTimeout(() => quellen.messung.clear()); return; }
        if (werkzeug === 'messen') p.current.onMessung(punkte); else nachKlick(() => p.current.onLinie(punkte));
      });
      dazu(d);
      // zuletzt angemeldet, also zuerst gefragt: Das Zeichnen sieht nur noch die Stelle des Orts
      const einrasten = new Interaction({
        handleEvent: (e) => {
          if (!(e.originalEvent instanceof PointerEvent)) return true;
          const q = fange(map, e.pixel);
          if (q) { e.coordinate = q; e.pixel = map.getPixelFromCoordinate(q); }
          return true;
        },
      });
      dazu(einrasten);
      abbau.push(() => { zeichnung.current = null; p.current.onEntwurf(null); fange(map, null); });
    } else if (werkzeug === 'massstab') {
      let start: number[] | null = null;
      const linie = new Feature<LineString>();
      dazu(new PointerInteraction({
        handleDownEvent: (e) => {
          const o = e.originalEvent as PointerEvent;
          if (o.button !== 0 || o.isPrimary === false) return false;
          start = gerundet(e.coordinate, bild);
          linie.setGeometry(new LineString([start, start]));
          quellen.massstab.clear();
          quellen.massstab.addFeature(linie);
          return true;
        },
        // nur nach links und rechts: Die Höhe bleibt die des ersten Punkts
        handleDragEvent: (e) => { if (start) linie.setGeometry(new LineString([start, [gerundet([e.coordinate[0], start[1]], bild)[0], start[1]]])); },
        handleUpEvent: () => {
          const g = linie.getGeometry()?.getCoordinates() as Punkt[] | undefined;
          start = null;
          quellen.massstab.clear();
          if (g) { const [a, b] = g[0][0] <= g[1][0] ? g : [g[1], g[0]]; nachKlick(() => p.current.onMassstab(a, b)); }
          return false;
        },
      }));
    }
    return () => { abbau.forEach((x) => x()); el.style.cursor = ''; };
  }, [map, werkzeug, bild, ebenen, quellen, stile, farben, fange, fangeOrt]);

  /** auf der Nadel den Ort, sonst die Stelle */
  const pinge = useCallback((e: { clientX: number; clientY: number }) => {
    if (!map) return;
    const pixel = map.getEventPixel(e as MouseEvent), ort = map.getFeaturesAtPixel(pixel, { hitTolerance: TREFFER, layerFilter: (l) => l === ebenen.orte })[0] as Feature | undefined;
    const [x, y] = map.getCoordinateFromPixel(pixel);
    if (ort) p.current.onPing((ort.getGeometry() as Point).getCoordinates() as Punkt, String(ort.getId()));
    else if (x >= 0 && y >= 0 && x <= bild.breite && y <= bild.hoehe) p.current.onPing(gerundet([x, y], bild));
  }, [map, bild, ebenen]);
  // ---------------------------------------------------------------- Pingen: am Finger langes Drücken; den Rechtsklick übernimmt der Geiststift
  useEffect(() => {
    if (!map) return;
    const el = map.getViewport()!;
    let finger = false, uhr = 0, start = [0, 0];
    const imFenster = (e: Event) => !!(e.target as Element).closest('.ol-overlaycontainer-stopevent');
    const halt = () => { window.clearTimeout(uhr); uhr = 0; };
    const runter = (e: PointerEvent) => {
      halt();
      finger = e.pointerType === 'touch';
      gepingt.current = false;
      if (!finger || !e.isPrimary || werkzeug !== 'hand' || imFenster(e)) return;
      start = [e.clientX, e.clientY];
      // wer einen Linienpunkt festhält, will ihn verschieben
      uhr = window.setTimeout(() => { if (!gegriffen.current) { gepingt.current = true; pinge({ clientX: start[0], clientY: start[1] }); } }, 550);
    };
    const bewegt = (e: PointerEvent) => { if (uhr && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 10) halt(); };
    // das Menü des Browsers bleibt zu; Strg und Klick ist am Mac der Rechtsklick
    const menue = (e: MouseEvent) => { if (imFenster(e)) return; e.preventDefault(); if (!finger && e.button === 0 && e.ctrlKey) pinge(e); };
    el.addEventListener('pointerdown', runter);
    el.addEventListener('pointermove', bewegt);
    el.addEventListener('contextmenu', menue);
    window.addEventListener('pointerup', halt);
    window.addEventListener('pointercancel', halt);
    return () => {
      halt();
      el.removeEventListener('pointerdown', runter); el.removeEventListener('pointermove', bewegt); el.removeEventListener('contextmenu', menue);
      window.removeEventListener('pointerup', halt); window.removeEventListener('pointercancel', halt);
    };
  }, [map, werkzeug, pinge]);

  // ---------------------------------------------------------------- Gewählten Marker verschieben
  const gewaehlterOrt = auswahl?.art === 'ort' && werkzeug === 'hand' && darfVerschieben ? auswahl.id : null;
  useEffect(() => {
    const f = gewaehlterOrt && (quellen.orte.getFeatureById(gewaehlterOrt) as Feature | null);
    if (!map || !f) return;
    let versatz = [0, 0], start: number[] = [0, 0], spiel = 0, jetzt: Punkt | null = null;
    const griff = new PointerInteraction({
      handleDownEvent: (e) => {
        const o = e.originalEvent as PointerEvent;
        if (o.button !== 0 || o.isPrimary === false) return false;
        if (!map.getFeaturesAtPixel(e.pixel, { hitTolerance: TREFFER, layerFilter: (l) => l === ebenen.orte }).some((x) => x === f)) return false;
        const [x, y] = (f.getGeometry() as Point).getCoordinates();
        versatz = [x - e.coordinate[0], y - e.coordinate[1]];
        start = e.pixel;
        spiel = o.pointerType === 'touch' ? 10 : 4;
        jetzt = null;
        return true;
      },
      handleDragEvent: (e) => {
        if (!jetzt) {
          if (Math.hypot(e.pixel[0] - start[0], e.pixel[1] - start[1]) <= spiel) return;
          setZieht(true);
          bearbeitet.current = f;
        }
        const frei = [e.coordinate[0] + versatz[0], e.coordinate[1] + versatz[1]];
        jetzt = fangeOrt(map, frei) ?? gerundet(frei, bild);
        f.setGeometry(new Point(jetzt));
      },
      handleUpEvent: () => {
        const q = jetzt, alt = f.get('daten') as Ort;
        bearbeitet.current = null;
        fangeOrt(map, null);
        setZieht(false);
        if (q && (q[0] !== alt.x || q[1] !== alt.y)) p.current.onVerschoben(gewaehlterOrt, q);
        return false;
      },
    });
    map.addInteraction(griff);
    return () => {
      map.removeInteraction(griff); fangeOrt(map, null); setZieht(false);
      if (bearbeitet.current === f) { bearbeitet.current = null; const o = f.get('daten') as Ort | undefined; if (o) f.setGeometry(new Point([o.x, o.y])); }
    };
  }, [map, gewaehlterOrt, bild, quellen, ebenen, fangeOrt]);

  // ---------------------------------------------------------------- Gewählte Linie bearbeiten: Punkte einfügen, verschieben, löschen
  const gewaehlteLinie = auswahl?.art === 'weg' && werkzeug === 'hand' && darfVerschieben ? auswahl.id : null;
  useEffect(() => {
    const f = gewaehlteLinie && (quellen.wege.getFeatureById(gewaehlteLinie) as Feature | null);
    if (!map || !f) return;
    const seit = performance.now();
    let teile: Punkt[][] = [], ecken: [number, number][] = [], versatz = [0, 0], jetzt: Punkt | null = null, start: number[] = [0, 0], spiel = 0;
    /** hier entsteht ein neuer Punkt, sobald losgelassen oder gezogen wird */
    let neu: { teil: number; vor: number; bei: Punkt } | null = null;
    /** letzter Klick auf einen Punkt; der zweite kurz darauf löscht ihn */
    let klick = { zeit: 0, x: NaN, y: NaN };
    const linie = () => (f.getGeometry() as MultiLineString).getCoordinates() as Punkt[][];
    const zuruecksetzen = () => { const w = f.get('daten') as Weg | undefined; if (w) f.setGeometry(new MultiLineString(w.teile)); };
    const zeichne = (q: Punkt | null) => { if (q?.[0] === griffBei.current?.[0] && q?.[1] === griffBei.current?.[1]) return; griffBei.current = q; ebenen.wege.changed(); };
    /** worauf man hier an der Linie greift: ein Punkt oder eine Stelle dazwischen; eine Nadel auf der Linie geht vor */
    const greife = (pixel: number[], koordinate: number[], finger: boolean): { ecke?: [number, number]; neu?: NonNullable<typeof neu> } => {
      const ecke = eckeBei(map, f, pixel, finger ? 2 * ECKE : ECKE);
      if (ecke) return { ecke };
      if (map.hasFeatureAtPixel(pixel, { layerFilter: (l) => l === ebenen.orte })) return {};
      return { neu: stelleAuf(linie(), koordinate, (finger ? 14 : 8) * (map.getView().getResolution() ?? 1)) ?? undefined };
    };
    const einfuegen = (n: NonNullable<typeof neu>) => { teile[n.teil].splice(n.vor, 0, gerundet(n.bei, bild)); };
    const griff = new PointerInteraction({
      handleMoveEvent: (e) => {
        if ((e.originalEvent as PointerEvent).pointerType === 'touch') return;
        const g = greife(e.pixel, e.coordinate, false);
        zeichne(g.ecke ? linie()[g.ecke[0]][g.ecke[1]] : g.neu?.bei ?? null);
      },
      handleDownEvent: (e) => {
        gegriffen.current = false;
        const o = e.originalEvent as PointerEvent;
        if (o.button !== 0 || o.isPrimary === false) return false;
        const finger = o.pointerType === 'touch', g = greife(e.pixel, e.coordinate, finger);
        if (!g.ecke && !g.neu) return false;
        teile = linie();
        neu = g.neu ?? null;
        const [x, y] = g.ecke ? teile[g.ecke[0]][g.ecke[1]] : neu!.bei;
        // Teile, die sich genau hier treffen, bleiben beisammen
        ecken = neu ? [[neu.teil, neu.vor]] : teile.flatMap((t, i) => t.flatMap((q, k) => (q[0] === x && q[1] === y ? [[i, k] as [number, number]] : [])));
        versatz = [x - e.coordinate[0], y - e.coordinate[1]];
        jetzt = null;
        start = e.pixel;
        spiel = finger ? 10 : 4;
        gegriffen.current = true;
        bearbeitet.current = f;
        return true;
      },
      handleDragEvent: (e) => {
        if (!jetzt) {
          if (Math.hypot(e.pixel[0] - start[0], e.pixel[1] - start[1]) <= spiel) return;
          if (neu) einfuegen(neu);
          setZieht(true);
        }
        const frei = [e.coordinate[0] + versatz[0], e.coordinate[1] + versatz[1]];
        const q = jetzt = fange(map, map.getPixelFromCoordinate(frei), gewaehlteLinie) ?? gerundet(frei, bild);
        ecken.forEach(([i, k]) => { teile[i][k] = q; });
        (f.getGeometry() as MultiLineString).setCoordinates(teile);
        zeichne(q);
      },
      handleUpEvent: () => {
        fange(map, null);
        bearbeitet.current = null;
        const letzter = klick, zeit = performance.now();
        klick = { zeit: 0, x: NaN, y: NaN };
        if (jetzt) {
          const fertig = teile.map(ohneDoppelte);
          if (fertig.some((t) => t.length < 2) || !p.current.onPunkte(gewaehlteLinie, fertig)) zuruecksetzen();
          setZieht(false);
          return false;
        }
        // was jemand anderes inzwischen an der Linie geändert hat, gilt
        zuruecksetzen();
        if (neu) {
          // der zweite Klick des Doppelklicks, der die Linie eben erst angewählt hat, fügt nichts ein
          if (zeit - seit > DOPPELKLICK_MS) { einfuegen(neu); p.current.onPunkte(gewaehlteLinie, teile); }
          return false;
        }
        const [x, y] = teile[ecken[0][0]][ecken[0][1]];
        if (zeit - letzter.zeit < DOPPELKLICK_MS && letzter.x === x && letzter.y === y) p.current.onPunkte(gewaehlteLinie, ohnePunkt(teile, [x, y]));
        else klick = { zeit, x, y };
        zeichne(null);
        return false;
      },
    });
    const weg = () => zeichne(null), el = map.getViewport()!;
    el.addEventListener('pointerleave', weg);
    map.addInteraction(griff);
    return () => { el.removeEventListener('pointerleave', weg); map.removeInteraction(griff); weg(); fange(map, null); gegriffen.current = false; if (bearbeitet.current === f) { bearbeitet.current = null; zuruecksetzen(); } setZieht(false); };
  }, [map, gewaehlteLinie, bild, quellen, ebenen, fange]);

  // ---------------------------------------------------------------- Wer auf etwas außerhalb des Ausschnitts zeigt, wird genannt
  const [fern, setFern] = useState<string[]>([]);
  useEffect(() => {
    if (!map || !zeigt.length) { setFern((a) => (a.length ? [] : a)); return; }
    const neu = () => { const g = map.getSize(); if (!g) return; const [l, u, r, o] = map.getView().calculateExtent(g); setFern(zeigt.filter((z) => !z.ich && (z.x < l || z.x > r || z.y < u || z.y > o)).map((z) => z.id)); };
    neu();
    const k = map.on('moveend', neu);
    return () => unByKey(k);
  }, [map, zeigt]);

  // die Punkte der gewählten Linie soll das Infofenster möglichst nicht verdecken
  const griffpunkte = useMemo(() => karte.wege.find((w) => w.id === gewaehlteLinie)?.teile.flat() ?? [], [karte.wege, gewaehlteLinie]);

  const zeigePunkt = (bei: Punkt) => { const v = map?.getView(); v?.cancelAnimations(); v?.animate({ center: bei, duration: 350 }); };
  useImperativeHandle(ref, () => ({
    zeige: (e) => {
      const g = map?.getSize();
      if (!map || !g) return undefined;
      const v = map.getView(), a = v.getResolution() ?? 1, [l, u, r, o] = v.calculateExtent(g);
      const zuSehen = ([x, y]: readonly number[]) => x >= l + 24 * a && x <= r - 24 * a && y >= u + 24 * a && y <= o - 50 * a;
      if ('teile' in e) {
        const m = gerundet(mitte(e.teile.reduce((x, y) => (laenge(y) > laenge(x) ? y : x))), bild);
        const nah = gerundet(new MultiLineString(e.teile).getClosestPoint(v.getCenter() ?? m), bild);
        const da = [m, nah].find(zuSehen);
        if (!da) zeigePunkt(m);
        return da ?? m;
      }
      if (!zuSehen([e.x, e.y])) zeigePunkt([e.x, e.y]);
      return [e.x, e.y];
    },
    zurueck: () => zeichnung.current?.removeLastPoint(),
    abschliessen: () => { zeichnung.current?.finishDrawing(); },
    verwerfen: () => zeichnung.current?.abortDrawing(),
  }), [map, bild]);

  // laufende Fahrten (auch das Ausrollen nach dem Schieben) zuerst anhalten, sonst wirken beide zugleich
  const zoom = (faktor: number) => { const v = map?.getView(); if (!v) return; v.cancelAnimations(); v.animate({ resolution: v.getConstrainedResolution((v.getResolution() ?? 1) * faktor), duration: 180 }); };

  return (
    <div className="relative w-full h-full overflow-hidden rounded-karte border border-rahmen bg-erhoeht">
      <div
        ref={ziel} tabIndex={0} role="application" data-testid="kartenflaeche" data-werkzeug={werkzeug}
        aria-label={`Karte ${karte.name}. Pfeiltasten verschieben, Plus und Minus vergrößern und verkleinern. Alle Orte stehen auch in der Liste.`}
        className="absolute inset-0 touch-none outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold-hell"
      />
      <div className="absolute right-2 top-2 z-10 flex flex-col gap-1.5">
        <Knopf nurSymbol aria-label="Vergrößern" title="Vergrößern" onClick={() => zoom(0.5)}><ZoomIn size={18} aria-hidden /></Knopf>
        <Knopf nurSymbol aria-label="Verkleinern" title="Verkleinern" onClick={() => zoom(2)}><ZoomOut size={18} aria-hidden /></Knopf>
        <Knopf nurSymbol aria-label="Ganze Karte" title="Ganze Karte" onClick={() => { const v = map?.getView(); v?.cancelAnimations(); v?.fit([0, 0, bild.breite, bild.hoehe], { padding: [6, 6, 6, 6], duration: 250 }); }}><Maximize size={17} aria-hidden /></Knopf>
      </div>
      {map && <Geister map={map} bild={bild} geister={props.geister} farbe={props.geistfarbe} werkzeug={werkzeug === 'geist'} onGeist={props.onGeist} onPing={pinge} />}
      {map && <Fusszeile map={map} bild={bild} massstab={karte.massstab} />}
      {map && popup && popupBei && !zieht && (
        <Infofenster key={`${auswahl?.id}`} map={map} bei={popupBei} nadel={auswahl?.art === 'ort'} meiden={griffpunkte}>{popup}</Infofenster>
      )}
      {map && zeigt.map((z) => {
        const o = z.ort && karte.orte.find((e) => e.id === z.ort);
        return o ? (
          <Auflage key={z.id} map={map} bei={[o.x, o.y]} lage="bottom-center">
            <div className="relative pointer-events-none" role="status" data-testid="ping">
              {/* so groß wie die Nadel auf der Karte (kartenstil.ts), die Spitze genau auf dem Ort */}
              <span className="absolute left-1/2 top-[18px] w-14 h-14 -translate-x-1/2 -translate-y-1/2" aria-hidden="true">
                <span className="absolute inset-0 rounded-full border-4 border-gold animate-ping motion-reduce:animate-none" />
                <span className="absolute inset-0 rounded-full border-4 border-gold animate-ping [animation-delay:500ms] motion-reduce:hidden" />
              </span>
              <span className="block origin-bottom animate-[nadelpuls_0.9s_ease-in-out_infinite] motion-reduce:animate-none"><Nadel zeichen={o.zeichen} farbe={o.farbe} groesse={auswahl?.id === o.id ? 54 : 47} /></span>
              <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-5 text-xs whitespace-nowrap bg-seite text-schrift rounded-knopf px-2 py-0.5">{z.name}<span className="sr-only">: {o.name}</span></span>
            </div>
          </Auflage>
        ) : (
        <Auflage key={z.id} map={map} bei={[z.x, z.y]} lage="center-center">
          <div className="relative flex items-center justify-center w-16 h-16 pointer-events-none" role="status">
            <span className="absolute inset-0 rounded-full border-[6px] border-gold animate-ping motion-reduce:animate-none" />
            <span className="absolute inset-0 rounded-full border-[6px] border-gold animate-ping [animation-delay:500ms] motion-reduce:hidden" />
            <span className="w-6 h-6 rounded-full bg-gold border-2 border-seite animate-[nadelpuls_0.9s_ease-in-out_infinite] motion-reduce:animate-none" />
            <span className="absolute top-full text-xs whitespace-nowrap bg-seite text-schrift rounded-knopf px-2 py-0.5">{z.name}</span>
          </div>
        </Auflage>
        );
      })}
      {fern.length > 0 && (
        <div className="absolute inset-x-2 bottom-12 z-10 flex flex-col items-center gap-1.5 pointer-events-none">
          {zeigt.filter((z) => fern.includes(z.id)).map((z) => {
            const o = karte.orte.find((e) => e.id === z.ort);
            return <Knopf key={z.id} eng art="primaer" className="pointer-events-auto max-w-full shadow-2xl" onClick={() => zeigePunkt([z.x, z.y])}><Radar size={15} aria-hidden /><span className="truncate">{o ? `${z.name} pingt „${o.name}“` : `${z.name} zeigt dir etwas`} · hinspringen</span></Knopf>;
          })}
        </div>
      )}
      {children}
    </div>
  );
});
Kartenflaeche.displayName = 'Kartenflaeche';
