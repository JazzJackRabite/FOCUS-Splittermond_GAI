/**
 * Kartograph: die Karte selbst (OpenLayers). Zeigt Bild, Orte, Linien, Messung und Gitter und meldet, was mit dem gewählten
 * Werkzeug geschieht. Der Inhalt kommt von außen; hier wird nichts gespeichert.
 *
 * Kartenkoordinaten sind die Bildpunkte aus karte.ts (Nullpunkt unten links), als eigenes Bezugssystem angemeldet.
 */
import React, { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize, Radar, ZoomIn, ZoomOut } from 'lucide-react';
import Collection from 'ol/Collection';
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
import DoubleClickZoom from 'ol/interaction/DoubleClickZoom';
import Draw from 'ol/interaction/Draw';
import Interaction from 'ol/interaction/Interaction';
import Modify from 'ol/interaction/Modify';
import PointerInteraction from 'ol/interaction/Pointer';
import Translate from 'ol/interaction/Translate';
import { defaults as grundbedienung } from 'ol/interaction/defaults';
import ImageLayer from 'ol/layer/Image';
import VectorLayer from 'ol/layer/Vector';
import Projection from 'ol/proj/Projection';
import Static from 'ol/source/ImageStatic';
import VectorSource from 'ol/source/Vector';
import { Knopf } from '../../fundament';
import { fensterplatz, gefangen, gitter as gitterlinien, koordinaten, laenge, leiste, ohnePunkt, zwischenpunkte } from './geometrie';
import { gerundet, type Karte, type Kartenbild, type Linienstil, type Massstab, type Ort, type Punkt, type Weg } from './karte';
import { gitterlinie, mitte, stilgeber } from './kartenstil';
import type { Zeig } from './runde';
import { zeigerFuer } from './zeiger';
import { Nadel, farbwerte } from './zeichen';

export type Werkzeug = 'hand' | 'marker' | 'messen' | 'weg' | 'zeigen' | 'massstab' | 'bearbeiten';
export interface Auswahl { art: 'ort' | 'weg'; id: string; /** angeklickte Stelle einer Linie */ bei?: Punkt }

export interface Flaechengriff {
  /** Liegt das außerhalb des Ausschnitts, die Karte dorthin schieben, sonst nichts bewegen; zurück kommt die Stelle für das Infofenster */
  zeige: (e: Ort | Weg) => Punkt | undefined;
  /** laufende Zeichnung: letzten Punkt zurücknehmen, abschließen, verwerfen */
  zurueck: () => void;
  abschliessen: () => void;
  verwerfen: () => void;
  /** Stand der bearbeiteten Linie */
  bearbeitet: () => Punkt[][] | null;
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
  /** Punkt der gewählten Linie verschoben, jetzt bei `bei`, oder (ohne `bei`) eingefügt oder gelöscht; false: ging nicht */
  onPunkte: (id: string, teile: Punkt[][], bei?: Punkt) => boolean;
  onLinie: (punkte: Punkt[]) => void;
  /** Punkte während des Zeichnens, einschließlich der Stelle unter dem Zeiger */
  onEntwurf: (punkte: Punkt[] | null) => void;
  onMessung: (punkte: Punkt[] | null) => void;
  onMassstab: (a: Punkt, b: Punkt) => void;
  onZeigen: (p: Punkt) => void;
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
/** So schnell hintereinander gelten zwei Klicks auf einen Punkt als Doppelklick; OpenLayers lässt nur 250 ms */
const DOPPELKLICK_MS = 450;
/** [Teil, Punkt] der Linie, der dieser Stelle am nächsten liegt */
const eckeBei = (map: OlKarte, f: Feature, pixel: number[], hoechstens: number): [number, number] | null => {
  let ecke: [number, number] | null = null, nah = hoechstens;
  (f.getGeometry() as MultiLineString).getCoordinates().forEach((t, i) => t.forEach((q, k) => {
    const [x, y] = map.getPixelFromCoordinate(q), a = Math.hypot(x - pixel[0], y - pixel[1]);
    if (a <= nah) { nah = a; ecke = [i, k]; }
  }));
  return ecke;
};
/** das + der Linie an dieser Stelle; dort lässt sich ein Punkt einfügen */
const plusBei = (map: OlKarte, f: Feature, pixel: number[], hoechstens: number) => zwischenpunkte((f.getGeometry() as MultiLineString).getCoordinates(), map.getView().getResolution() ?? 1)
  .map((z) => { const [x, y] = map.getPixelFromCoordinate(z.bei); return { ...z, a: Math.hypot(x - pixel[0], y - pixel[1]) }; })
  .filter((z) => z.a <= hoechstens).sort((x, y) => x.a - y.a)[0];
/** mit dem Finger: Infofenster weiter weg, sonst trifft er es statt des Punkts */
const grob = () => typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
const zeichnet = (w: Werkzeug) => w === 'messen' || w === 'weg';

/** React-Inhalt an einer Stelle der Karte */
const Auflage: React.FC<{ map: OlKarte; bei: Punkt; lage: Positioning; children: React.ReactNode }> = ({ map, bei, lage, children }) => {
  const [el] = useState(() => document.createElement('div'));
  const [auflage] = useState(() => new Overlay({ element: el, positioning: lage, stopEvent: false }));
  useLayoutEffect(() => { map.addOverlay(auflage); return () => { map.removeOverlay(auflage); }; }, [map, auflage]);
  const [x, y] = bei;
  useEffect(() => { auflage.setPosition([x, y]); }, [auflage, x, y]);
  return createPortal(children, el);
};

/** Infofenster des Gewählten. Es sucht sich einen Platz in der Fläche; die Karte bleibt beim Anwählen stehen. */
const Infofenster: React.FC<{ map: OlKarte; bei: Punkt; nadel: boolean; meiden: Punkt[]; children: React.ReactNode }> = ({ map, bei, nadel, meiden, children }) => {
  const [el] = useState(() => document.createElement('div'));
  const [auflage] = useState(() => new Overlay({ element: el, positioning: 'top-left' }));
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
  /** Ort, an dem der Linienpunkt unter dem Zeiger gerade einrastet */
  const fang = useRef<string | null>(null);
  const stile = useMemo(() => stilgeber(farben, () => ({ auswahl: p.current.auswahl?.id ?? null, griffe: p.current.darfVerschieben, fang: fang.current, namen: p.current.namen, massstab: p.current.karte.massstab })), [farben]);
  const [map, setMap] = useState<OlKarte | null>(null);
  const [zieht, setZieht] = useState(false);
  const quellen = useMemo(() => ({ orte: new VectorSource(), wege: new VectorSource(), messung: new VectorSource(), massstab: new VectorSource(), gitter: new VectorSource() }), []);
  const ebenen = useMemo(() => {
    const e = {
      gitter: new VectorLayer({ source: quellen.gitter, style: stile.gitter, visible: false, updateWhileInteracting: true }),
      wege: new VectorLayer({ source: quellen.wege, style: stile.weg, declutter: 'namen', updateWhileInteracting: true, updateWhileAnimating: true }),
      messung: new VectorLayer({ source: quellen.messung, style: stile.messung, declutter: 'messung' }),
      orte: new VectorLayer({ source: quellen.orte, style: stile.ort, declutter: 'namen', updateWhileInteracting: true, updateWhileAnimating: true }),
      massstab: new VectorLayer({ source: quellen.massstab, style: stile.massstab }),
    };
    return e;
  }, [quellen, stile]);
  const zeichnung = useRef<Draw | null>(null);
  /** Rastet hier ein Linienpunkt an einem Ort ein? Der Ort leuchtet dann auf. null: nein */
  const fange = useMemo(() => (m: OlKarte, pixel: readonly number[] | null): Punkt | null => {
    const o = pixel && gefangen(pixel, p.current.karte.orte.map((e) => ({ id: e.id, p: [e.x, e.y] as Punkt, stelle: m.getPixelFromCoordinate([e.x, e.y]) })));
    if (fang.current !== (o?.id ?? null)) { fang.current = o?.id ?? null; ebenen.orte.changed(); }
    return o ? o.p : null;
  }, [ebenen]);
  const bearbeitet = useRef<Feature | null>(null);
  /** Der letzte Druck galt einem Punkt oder einem + der gewählten Linie; der Klick danach wählt nichts an und nichts ab */
  const gegriffen = useRef(false);

  // ---------------------------------------------------------------- Karte anlegen (einmal je Bild)
  useEffect(() => {
    const flaeche = [0, 0, bild.breite, bild.hoehe];
    const bezug = new Projection({ code: `focus-karte-${bild.hash.slice(0, 8)}`, units: 'pixels', extent: flaeche });
    const m = new OlKarte({
      target: ziel.current!, controls: [], interactions: grundbedienung({ altShiftDragRotate: false, pinchRotate: false }),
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
  useEffect(() => { ebenen.messung.changed(); }, [karte.massstab, ebenen]);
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
        if (gegriffen.current) return;
        const f = treffer(e.pixel);
        if (!f) { p.current.onAuswahl(null); return; }
        const id = String(f.getId());
        if (quellen.orte.hasFeature(f)) p.current.onAuswahl({ art: 'ort', id });
        else p.current.onAuswahl({ art: 'weg', id, bei: gerundet(f.getGeometry()!.getClosestPoint(e.coordinate), bild) });
      });
      const ueber = map.on('pointermove', (e: MapBrowserEvent) => {
        if (e.dragging) { el.style.cursor = 'grabbing'; return; }
        const f = treffer(e.pixel);
        const meins = f && f.getId() === p.current.auswahl?.id && p.current.darfVerschieben;
        el.style.cursor = !f ? zeiger : meins && (quellen.orte.hasFeature(f) || eckeBei(map, f, e.pixel, ECKE)) ? 'move' : meins && plusBei(map, f, e.pixel, ECKE) ? 'copy' : 'pointer';
      });
      // zweimal auf einen Eintrag geklickt heißt anwählen, nicht hineinzoomen
      const doppelt = map.on('dblclick', (e: MapBrowserEvent) => { if (gegriffen.current || treffer(e.pixel)) e.stopPropagation(); });
      abbau.push(() => unByKey([klick, ueber, doppelt]));
    } else if (werkzeug === 'marker' || werkzeug === 'zeigen') {
      const klick = map.on('click', (e: MapBrowserEvent) => {
        const [x, y] = e.coordinate;
        if (x < 0 || y < 0 || x > bild.breite || y > bild.hoehe) return;
        const q = gerundet([x, y], bild);
        if (werkzeug === 'marker') nachKlick(() => p.current.onOrt(q)); else p.current.onZeigen(q);
      });
      abbau.push(() => unByKey(klick));
    } else if (zeichnet(werkzeug)) {
      const d = new Draw({ type: 'LineString', stopClick: true, style: werkzeug === 'messen' ? stile.messung : (f, a) => stile.entwurf(p.current.stil)(f, a), ...(werkzeug === 'messen' ? { source: quellen.messung } : {}) });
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
    } else if (werkzeug === 'bearbeiten') {
      const f = p.current.auswahl && (quellen.wege.getFeatureById(p.current.auswahl.id) as Feature | null);
      if (f) {
        bearbeitet.current = f;
        // Punkt antippen entfernt ihn; Ziehen verschiebt, Ziehen an der Linie fügt einen ein
        abbau.push(() => fange(map, null));
        const umbau = new Modify({ features: new Collection([f]), pixelTolerance: 12, style: stile.ecke, deleteCondition: (e) => (e.type === 'singleclick' || e.type === 'dblclick') && !gegriffen.current });
        let imZug = false;
        umbau.on('modifystart', () => { imZug = true; });
        umbau.on('modifyend', () => { imZug = false; fange(map, null); });
        dazu(umbau);
        // nur beim Ziehen einrasten: Ein Klick soll den Punkt treffen, auf dem der Zeiger steht
        dazu(new Interaction({
          handleEvent: (e) => {
            const q = imZug && e.type === 'pointerdrag' ? fange(map, e.pixel) : null;
            if (q) { e.coordinate = q; e.pixel = map.getPixelFromCoordinate(q); }
            return true;
          },
        }));
        abbau.push(() => {
          bearbeitet.current = null;
          const w = f.get('daten') as { teile: Punkt[][] } | undefined;
          if (w) f.setGeometry(new MultiLineString(w.teile));
        });
      }
    }
    return () => { abbau.forEach((x) => x()); el.style.cursor = ''; };
  }, [map, werkzeug, bild, ebenen, quellen, stile, farben, fange]);

  // ---------------------------------------------------------------- Gewählten Marker verschieben
  const gewaehlterOrt = auswahl?.art === 'ort' && werkzeug === 'hand' && darfVerschieben ? auswahl.id : null;
  useEffect(() => {
    const f = gewaehlterOrt && (quellen.orte.getFeatureById(gewaehlterOrt) as Feature | null);
    if (!map || !f) return;
    const t = new Translate({ features: new Collection([f]), hitTolerance: TREFFER });
    t.on('translatestart', () => setZieht(true));
    t.on('translateend', () => {
      setZieht(false);
      const q = gerundet((f.getGeometry() as Point).getCoordinates(), bild);
      const alt = f.get('daten') as { x: number; y: number };
      if (q[0] === alt.x && q[1] === alt.y) return;
      f.setGeometry(new Point(q));
      p.current.onVerschoben(gewaehlterOrt, q);
    });
    map.addInteraction(t);
    return () => { map.removeInteraction(t); setZieht(false); };
  }, [map, gewaehlterOrt, bild, quellen]);

  // ---------------------------------------------------------------- Punkte der gewählten Linie verschieben und einfügen
  const gewaehlteLinie = auswahl?.art === 'weg' && (werkzeug === 'hand' || werkzeug === 'bearbeiten') && darfVerschieben ? auswahl.id : null;
  // „Punkte bearbeiten“: Hier kommt nur das + dazu, gespeichert wird erst mit „Übernehmen“
  const entwurf = werkzeug === 'bearbeiten';
  useEffect(() => {
    const f = gewaehlteLinie && (quellen.wege.getFeatureById(gewaehlteLinie) as Feature | null);
    if (!map || !f) return;
    let teile: Punkt[][] = [], ecken: [number, number][] = [], versatz = [0, 0], jetzt: Punkt | null = null, eingefuegt = false;
    /** letzter Klick auf einen Punkt; nach dem + zählt erst der übernächste, sonst löschte ein Doppelklick auf das + den Punkt gleich wieder */
    let klick = { zeit: 0, x: NaN, y: NaN }, gesetzt = -Infinity;
    const zuruecksetzen = () => { const w = f.get('daten') as Weg | undefined; if (w) f.setGeometry(new MultiLineString(w.teile)); };
    const griff = new PointerInteraction({
      handleDownEvent: (e) => {
        gegriffen.current = false;
        const o = e.originalEvent as PointerEvent;
        if (o.button !== 0 || o.isPrimary === false) return false;
        const nah = o.pointerType === 'touch' ? 2 * ECKE : ECKE, ecke = eckeBei(map, f, e.pixel, nah), plus = ecke ? undefined : plusBei(map, f, e.pixel, nah);
        if (!plus && (!ecke || entwurf)) return false;
        teile = (f.getGeometry() as MultiLineString).getCoordinates() as Punkt[][];
        if (plus) {
          teile[plus.teil].splice(plus.vor, 0, gerundet(plus.bei, bild));
          ecken = [[plus.teil, plus.vor]];
          (f.getGeometry() as MultiLineString).setCoordinates(teile);
        } else {
          const [x, y] = teile[ecke![0]][ecke![1]];
          // Teile, die sich genau hier treffen, bleiben beisammen
          ecken = teile.flatMap((t, i) => t.flatMap((q, k) => (q[0] === x && q[1] === y ? [[i, k] as [number, number]] : [])));
        }
        const [x, y] = teile[ecken[0][0]][ecken[0][1]];
        versatz = [x - e.coordinate[0], y - e.coordinate[1]];
        jetzt = null;
        eingefuegt = !!plus;
        gegriffen.current = true;
        bearbeitet.current = f;
        return true;
      },
      handleDragEvent: (e) => {
        if (!jetzt && !entwurf) setZieht(true);
        const frei = [e.coordinate[0] + versatz[0], e.coordinate[1] + versatz[1]];
        const q = jetzt = fange(map, map.getPixelFromCoordinate(frei)) ?? gerundet(frei, bild);
        ecken.forEach(([i, k]) => { teile[i][k] = q; });
        (f.getGeometry() as MultiLineString).setCoordinates(teile);
      },
      handleUpEvent: () => {
        fange(map, null);
        if (entwurf) return false;
        bearbeitet.current = null;
        const zeit = performance.now(), [x, y] = teile[ecken[0][0]][ecken[0][1]];
        if (eingefuegt) gesetzt = zeit;
        if (!jetzt && !eingefuegt && zeit - gesetzt > DOPPELKLICK_MS) {
          const doppelt = zeit - klick.zeit < DOPPELKLICK_MS && klick.x === x && klick.y === y;
          klick = doppelt ? { zeit: 0, x: NaN, y: NaN } : { zeit, x, y };
          if (!doppelt || !p.current.onPunkte(gewaehlteLinie, ohnePunkt(teile, [x, y]))) zuruecksetzen();
          return false;
        }
        const neu = teile.map(ohneDoppelte);
        if (!(jetzt || eingefuegt) || neu.some((t) => t.length < 2) || !p.current.onPunkte(gewaehlteLinie, neu, jetzt ?? undefined)) zuruecksetzen();
        setZieht(false);
        return false;
      },
    });
    map.addInteraction(griff);
    return () => { map.removeInteraction(griff); fange(map, null); gegriffen.current = false; if (!entwurf && bearbeitet.current === f) { bearbeitet.current = null; zuruecksetzen(); } setZieht(false); };
  }, [map, gewaehlteLinie, entwurf, bild, quellen, fange]);

  // ---------------------------------------------------------------- Wer auf etwas außerhalb des Ausschnitts zeigt, wird genannt
  const [fern, setFern] = useState<string[]>([]);
  useEffect(() => {
    if (!map || !zeigt.length) { setFern((a) => (a.length ? [] : a)); return; }
    const neu = () => { const g = map.getSize(); if (!g) return; const [l, u, r, o] = map.getView().calculateExtent(g); setFern(zeigt.filter((z) => !z.ich && (z.x < l || z.x > r || z.y < u || z.y > o)).map((z) => z.id)); };
    neu();
    const k = map.on('moveend', neu);
    return () => unByKey(k);
  }, [map, zeigt]);

  // Punkte und + der gewählten Linie soll das Infofenster möglichst nicht verdecken
  const griffpunkte = useMemo(() => { const t = karte.wege.find((w) => w.id === gewaehlteLinie)?.teile ?? []; return [...t.flat(), ...zwischenpunkte(t, 0).map((z) => z.bei)]; }, [karte.wege, gewaehlteLinie]);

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
    bearbeitet: () => {
      const g = bearbeitet.current?.getGeometry();
      return g instanceof MultiLineString ? g.getCoordinates().map((t) => ohneDoppelte(t.map((q) => gerundet(q, bild)))).filter((t) => t.length > 1) : null;
    },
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
            <span className="absolute inset-0 rounded-full border-4 border-gold animate-ping motion-reduce:animate-none" />
            <span className="w-5 h-5 rounded-full bg-gold border-2 border-seite" />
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
