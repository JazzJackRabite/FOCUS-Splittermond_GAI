/**
 * Kartograph: die Karte selbst (OpenLayers). Zeigt Bild, Orte, Linien, Messung und Gitter und meldet, was mit dem gewählten
 * Werkzeug geschieht. Der Inhalt kommt von außen; hier wird nichts gespeichert.
 *
 * Kartenkoordinaten sind die Bildpunkte aus karte.ts (Nullpunkt unten links), als eigenes Bezugssystem angemeldet.
 */
import React, { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react';
import Collection from 'ol/Collection';
import Feature from 'ol/Feature';
import OlKarte from 'ol/Map';
import type MapBrowserEvent from 'ol/MapBrowserEvent';
import Overlay, { type Positioning } from 'ol/Overlay';
import View from 'ol/View';
import { unByKey } from 'ol/Observable';
import LineString from 'ol/geom/LineString';
import MultiLineString from 'ol/geom/MultiLineString';
import Point from 'ol/geom/Point';
import DoubleClickZoom from 'ol/interaction/DoubleClickZoom';
import Draw from 'ol/interaction/Draw';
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
import { gitter as gitterlinien, koordinaten, leiste } from './geometrie';
import { gerundet, type Karte, type Kartenbild, type Linienstil, type Massstab, type Punkt } from './karte';
import { gitterlinie, stilgeber } from './kartenstil';
import type { Zeig } from './runde';
import { zeigerFuer } from './zeiger';
import { farbwerte } from './zeichen';

export type Werkzeug = 'hand' | 'marker' | 'messen' | 'weg' | 'zeigen' | 'massstab' | 'bearbeiten';
export interface Auswahl { art: 'ort' | 'weg'; id: string; /** angeklickte Stelle einer Linie */ bei?: Punkt }

export interface Flaechengriff {
  /** Karte auf diese Stelle schieben und bei Bedarf näher heran */
  zeige: (p: Punkt[]) => void;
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
const zeichnet = (w: Werkzeug) => w === 'messen' || w === 'weg';

/** React-Inhalt an einer Stelle der Karte */
const Auflage: React.FC<{ map: OlKarte; bei: Punkt; lage: Positioning; versatz?: number[]; insBild?: boolean; durchlaessig?: boolean; children: React.ReactNode }> = ({ map, bei, lage, versatz, insBild, durchlaessig, children }) => {
  const [el] = useState(() => document.createElement('div'));
  const [auflage] = useState(() => new Overlay({ element: el, positioning: lage, offset: versatz, stopEvent: !durchlaessig }));
  useLayoutEffect(() => { map.addOverlay(auflage); return () => { map.removeOverlay(auflage); }; }, [map, auflage]);
  const [x, y] = bei;
  // erst nach dem Zeichnen: Zum Hereinrücken muss die Größe feststehen
  useEffect(() => {
    auflage.setPosition([x, y]);
    if (!insBild) return;
    const hinein = () => auflage.panIntoView({ animation: { duration: 220 }, margin: 14 });
    // fährt die Karte gerade zu dieser Stelle, erst danach
    if (!map.getView().getAnimating()) { hinein(); return; }
    const k = map.once('moveend', hinein);
    return () => unByKey(k);
  }, [map, auflage, x, y, insBild]);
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
  const stile = useMemo(() => stilgeber(farben, () => ({ auswahl: p.current.auswahl?.id ?? null, namen: p.current.namen, massstab: p.current.karte.massstab })), [farben]);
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
  const bearbeitet = useRef<Feature | null>(null);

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
  useEffect(() => { ebenen.orte.changed(); ebenen.wege.changed(); }, [auswahl?.id, namen, ebenen]);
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
    const dazu = (i: PointerInteraction | Draw | Modify) => { map.addInteraction(i); abbau.push(() => { map.removeInteraction(i); }); };
    const nurOrteUndWege = { hitTolerance: TREFFER, layerFilter: (l: unknown) => l === ebenen.orte || l === ebenen.wege };
    const treffer = (pixel: number[]): Feature | null => {
      const alle = map.getFeaturesAtPixel(pixel, nurOrteUndWege) as Feature[];
      // Nadeln vor Linien
      return alle.find((f) => quellen.orte.hasFeature(f)) ?? alle[0] ?? null;
    };

    if (werkzeug === 'hand') {
      const klick = map.on('click', (e: MapBrowserEvent) => {
        const f = treffer(e.pixel);
        if (!f) { p.current.onAuswahl(null); return; }
        const id = String(f.getId());
        if (quellen.orte.hasFeature(f)) p.current.onAuswahl({ art: 'ort', id });
        else p.current.onAuswahl({ art: 'weg', id, bei: gerundet(f.getGeometry()!.getClosestPoint(e.coordinate), bild) });
      });
      const ueber = map.on('pointermove', (e: MapBrowserEvent) => {
        if (e.dragging) { el.style.cursor = 'grabbing'; return; }
        const f = treffer(e.pixel);
        el.style.cursor = !f ? zeiger : f.getId() === p.current.auswahl?.id && p.current.darfVerschieben && quellen.orte.hasFeature(f) ? 'move' : 'pointer';
      });
      abbau.push(() => unByKey([klick, ueber]));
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
      abbau.push(() => { zeichnung.current = null; p.current.onEntwurf(null); });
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
        dazu(new Modify({ features: new Collection([f]), pixelTolerance: 12, style: stile.ecke, deleteCondition: (e) => e.type === 'singleclick' }));
        abbau.push(() => {
          bearbeitet.current = null;
          const w = f.get('daten') as { teile: Punkt[][] } | undefined;
          if (w) f.setGeometry(new MultiLineString(w.teile));
        });
      }
    }
    return () => { abbau.forEach((x) => x()); el.style.cursor = ''; };
  }, [map, werkzeug, bild, ebenen, quellen, stile, farben]);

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

  useImperativeHandle(ref, () => ({
    zeige: (punkte) => {
      if (!map || !punkte.length) return;
      const v = map.getView();
      v.cancelAnimations();
      const x = punkte.map((q) => q[0]), y = punkte.map((q) => q[1]);
      const rahmen = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
      // Orte: hinschieben und höchstens so nah heran, dass die Umgebung zu sehen bleibt
      if (punkte.length === 1) v.animate({ center: punkte[0], resolution: Math.min(v.getResolution() ?? 1, Math.max(bild.breite, bild.hoehe) / 1400), duration: 350 });
      else v.fit(rahmen, { padding: [90, 60, 60, 60], duration: 350, minResolution: 0.5 });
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
      {map && popup && popupBei && !zieht && <Auflage key={`${auswahl?.id}`} map={map} bei={popupBei} lage="bottom-center" versatz={[0, auswahl?.art === 'ort' ? -56 : -12]} insBild>{popup}</Auflage>}
      {map && zeigt.map((z) => (
        <Auflage key={z.id} map={map} bei={[z.x, z.y]} lage="center-center" durchlaessig>
          <div className="relative flex items-center justify-center w-16 h-16 pointer-events-none" role="status">
            <span className="absolute inset-0 rounded-full border-4 border-gold animate-ping motion-reduce:animate-none" />
            <span className="w-5 h-5 rounded-full bg-gold border-2 border-seite" />
            <span className="absolute top-full text-xs whitespace-nowrap bg-seite text-schrift rounded-knopf px-2 py-0.5">{z.name}</span>
          </div>
        </Auflage>
      ))}
      {children}
    </div>
  );
});
Kartenflaeche.displayName = 'Kartenflaeche';
