/** Kartograph: Aussehen von Nadeln, Linien, Messung und Gitter auf der Karte (OpenLayers). Farben kommen aus fundament.css. */
import type { FeatureLike } from 'ol/Feature';
import Feature from 'ol/Feature';
import LineString from 'ol/geom/LineString';
import MultiLineString from 'ol/geom/MultiLineString';
import MultiPoint from 'ol/geom/MultiPoint';
import Point from 'ol/geom/Point';
import CircleStyle from 'ol/style/Circle';
import Fill from 'ol/style/Fill';
import Icon from 'ol/style/Icon';
import RegularShape from 'ol/style/RegularShape';
import Stroke from 'ol/style/Stroke';
import Style from 'ol/style/Style';
import Text from 'ol/style/Text';
import { abstand, laenge, strecke } from './geometrie';
import type { Linienstil, Massstab, Ort, Punkt, Weg } from './karte';
import { PFEIL, pfeillaenge, striche } from './linien';
import { NADEL_MASS, alsAdresse, nadelAdresse, type Farbwerte } from './zeichen';

const SCHRIFT = 'Merriweather, serif';
type XY = number[];

export interface Stilgeber {
  ort: (f: FeatureLike) => Style[];
  weg: (f: FeatureLike, aufloesung: number) => Style[];
  entwurf: (stil: Linienstil) => (f: FeatureLike, aufloesung: number) => Style[];
  messung: (f: FeatureLike, aufloesung: number) => Style[];
  massstab: (f: FeatureLike) => Style[];
  gitter: (f: FeatureLike) => Style[];
  /** Linienpunkt, an dem ein Ort gerade einrastet */
  fang: Style[];
}

export function stilgeber(w: Farbwerte, lies: () => { auswahl: string | null; griffe: boolean; /** Stelle der gewählten Linie unter dem Zeiger */ griffBei: Punkt | null; /** Ort, an dem der Linienpunkt gerade einrastet */ fang: string | null; /** steht an dieser Stelle ein Ort? */ amOrt: (p: number[]) => boolean; /** Strecke (Bildpunkte) und wie lange die Reise dauert */ reisetext: (w: Weg, laenge: number) => string; namen: boolean; massstab: Massstab | null }): Stilgeber {
  const beschriftung = (text: string, mehr: Partial<ConstructorParameters<typeof Text>[0]> = {}) => new Text({
    text, font: `13px ${SCHRIFT}`, fill: new Fill({ color: w.schrift }), stroke: new Stroke({ color: w.seite, width: 4 }), overflow: true, declutterMode: 'declutter', ...mehr,
  });
  const nadeln = new Map<string, Icon>();
  const nadel = (o: Ort, gewaehlt: boolean): Icon => {
    const k = `${o.zeichen}|${o.farbe}|${gewaehlt}`;
    let i = nadeln.get(k);
    if (!i) { i = new Icon({ src: nadelAdresse(o.zeichen, o.farbe, w, gewaehlt), anchor: [0.5, NADEL_MASS.spitze / NADEL_MASS.hoehe], scale: gewaehlt ? 0.3 : 0.26, declutterMode: 'obstacle' }); nadeln.set(k, i); }
    return i;
  };
  const stroke = (color: string, s: { breite: number; folge?: number[]; versatz?: number; rund: boolean }) =>
    new Stroke({ color, width: s.breite, lineDash: s.folge, lineDashOffset: s.versatz, lineCap: s.rund ? 'round' : 'butt', lineJoin: 'round' });

  const pfeile = new Map<string, string>();
  const pfeilbild = (f: Linienstil['farbe']): string => {
    let x = pfeile.get(f);
    if (!x) { x = alsAdresse(`<svg xmlns="http://www.w3.org/2000/svg" width="${PFEIL.breite * 3}" height="${PFEIL.hoehe * 3}" viewBox="0 0 ${PFEIL.breite} ${PFEIL.hoehe}"><path d="${PFEIL.form}" fill="${w[f]}" stroke="${w.seite}" stroke-width="2.2" stroke-linejoin="round"/></svg>`); pfeile.set(f, x); }
    return x;
  };

  const linie = (stil: Linienstil, teile: XY[][], aufloesung: number): Style[] => {
    const l = pfeillaenge(stil.staerke), kuerzen = l * PFEIL.linie * aufloesung;
    // unter der Pfeilspitze endet die Linie, sonst schaut sie vorn heraus
    const kurz = stil.pfeil === 'ohne' ? null : new MultiLineString(teile.map((t) => gekuerzt(t, stil.pfeil === 'beide' ? kuerzen : 0, kuerzen)).filter((t) => t.length > 1));
    const out = striche(stil.signatur, stil.staerke).map((s) => new Style({ stroke: stroke(s.rand ? w.seite : w[stil.farbe], s), ...(kurz ? { geometry: kurz } : {}) }));
    if (!kurz) return out;
    const spitze = (ende: XY, davor: XY) => new Style({
      geometry: new Point(ende),
      image: new Icon({ src: pfeilbild(stil.farbe), anchor: [0.5, PFEIL.spitze / PFEIL.hoehe], scale: l / PFEIL.hoehe / 3, rotation: Math.PI / 2 - Math.atan2(ende[1] - davor[1], ende[0] - davor[0]), declutterMode: 'none' }),
    });
    for (const t of teile) {
      if (t.length < 2) continue;
      const anders = (p: XY, liste: XY[]) => liste.find((q) => abstand(p, q) > 1e-6);
      const vorEnde = anders(t[t.length - 1], [...t].reverse()), nachAnfang = anders(t[0], t);
      if (vorEnde) out.push(spitze(t[t.length - 1], vorEnde));
      if (stil.pfeil === 'beide' && nachAnfang) out.push(spitze(t[0], nachAnfang));
    }
    return out;
  };
  const fangring = [
    new CircleStyle({ radius: 11, stroke: new Stroke({ color: w.seite, width: 6 }), declutterMode: 'none' }), new CircleStyle({ radius: 11, stroke: new Stroke({ color: w.gold, width: 3 }), declutterMode: 'none' }),
  ];
  const griff = new CircleStyle({ radius: 6, fill: new Fill({ color: w.schrift }), stroke: new Stroke({ color: w.seite, width: 2.5 }), declutterMode: 'none' });
  const griffHier = new CircleStyle({ radius: 7, fill: new Fill({ color: w.gold }), stroke: new Stroke({ color: w.seite, width: 2.5 }), declutterMode: 'none' });
  const teileVon = (f: FeatureLike): XY[][] => {
    const g = f.getGeometry();
    return g instanceof MultiLineString ? g.getCoordinates() : g instanceof LineString ? [g.getCoordinates()] : [];
  };
  const punkt = (p: XY | XY[], r = 4.5) => new Style({
    geometry: Array.isArray(p[0]) ? undefined : new Point(p as XY),
    image: new CircleStyle({ radius: r, fill: new Fill({ color: w.schrift }), stroke: new Stroke({ color: w.seite, width: 2 }), declutterMode: 'none' }),
  });

  // Entfernungen beim Messen und an Linien mit Reise: jeder Abschnitt für sich, am Ende alles zusammen
  const schild = (p: XY, text: string | string[], gross: boolean, offsetY: number, fest = false) => new Style({ geometry: new Point(p), zIndex: gross ? 2e7 : 1, text: new Text({ text, offsetY, font: `${gross ? 'bold 14px' : '12px'} ${SCHRIFT}`, fill: new Fill({ color: w.schrift }), backgroundFill: new Fill({ color: w.seite }), padding: [4, 7, 3, 7], overflow: true, declutterMode: fest ? 'obstacle' : 'declutter' }) });
  const strecken = (t: XY[], m: Massstab, aufloesung: number): Style[] =>
    (t.length > 2 ? t.slice(1).flatMap((p, i) => (abstand(t[i], p) / aufloesung > 70 ? [schild([(t[i][0] + p[0]) / 2, (t[i][1] + p[1]) / 2], strecke(abstand(t[i], p), m), false, 0)] : [])) : []);
  /** steht am Ende eine Nadel, kommt das Schild unter deren Namen statt auf die Nadel; `fest`: auch dann zu sehen, wenn es etwas verdeckt */
  const summe = (p: XY, text: string, fest: boolean, name = ''): Style =>
    schild(p, name ? [name, `italic 12px ${SCHRIFT}`, '\n', '', text, `bold 14px ${SCHRIFT}`] : text, true, (lies().amOrt(p) ? 40 : -24) + (name ? (lies().amOrt(p) ? 8 : -8) : 0), fest);

  return {
    ort(f) {
      const o = f.get('daten') as Ort | undefined;
      if (!o) return [];
      const { auswahl, fang, namen } = lies(), gewaehlt = auswahl === o.id;
      // was weiter südlich steht, liegt davor; das Gewählte immer oben
      const z = gewaehlt ? 1e7 : 1e6 - o.y;
      const out = [new Style({ image: nadel(o, gewaehlt), zIndex: z })];
      if (fang === o.id) out.push(...fangring.map((image) => new Style({ image, zIndex: 1e7 })));
      if (namen || gewaehlt || fang === o.id) out.push(new Style({ text: beschriftung(o.name, { offsetY: fang === o.id ? 24 : gewaehlt ? 17 : 16 }), zIndex: z }));
      return out;
    },
    weg(f, aufloesung) {
      const d = f.get('daten') as Weg | undefined;
      if (!d) return [];
      const { auswahl, griffe, griffBei, massstab, namen, reisetext } = lies(), gewaehlt = auswahl === d.id;
      const teile = teileVon(f);
      const out = linie(d, teile, aufloesung);
      if (gewaehlt) out.unshift(new Style({ stroke: new Stroke({ color: w.gold, width: Math.max(...striche(d.signatur, d.staerke).map((s) => s.breite)) + 7, lineCap: 'round', lineJoin: 'round' }) }));
      // Punkte, an denen man die gewählte Linie ziehen kann
      if (gewaehlt && griffe) {
        out.push(new Style({ geometry: new MultiPoint(teile.flat()), image: griff }));
        // hier greift man: ein vorhandener Punkt oder die Stelle, an der ein neuer entsteht
        if (griffBei) out.push(new Style({ geometry: new Point(griffBei), image: griffHier }));
      }
      const reist = !!d.reise && !!massstab;
      if ((namen || gewaehlt) && !reist) {
        const laengster = teile.reduce((a, b) => (laenge(b) > laenge(a) ? b : a), teile[0] ?? []);
        if (laengster.length > 1) out.push(new Style({ geometry: new Point(mitte(laengster)), text: beschriftung(d.name, { offsetY: gewaehlt && griffe ? -19 : -14, font: `italic 12px ${SCHRIFT}` }) }));
      }
      // mit Reise: an jedem Ende (Hauptweg und Abzweige), wie weit und wie lange; der Name steht mit im Schild des Hauptwegs
      if (reist) teile.forEach((t, i) => { out.push(...strecken(t, massstab, aufloesung), summe(t[t.length - 1], reisetext(d, laenge(t)), gewaehlt, i === 0 && (namen || gewaehlt) ? d.name : '')); });
      return out;
    },
    entwurf: (stil) => (f, aufloesung) => {
      const g = f.getGeometry();
      if (g instanceof Point) return [punkt(g.getCoordinates())];
      const teile = teileVon(f);
      return [...linie(stil, teile, aufloesung), ...teile.flat().slice(0, -1).map((p) => punkt(p, 3.5))];
    },
    messung(f, aufloesung) {
      const g = f.getGeometry();
      if (g instanceof Point) return [punkt(g.getCoordinates())];
      const [t] = teileVon(f);
      if (!t) return [];
      const { massstab } = lies();
      const out = [
        new Style({ stroke: new Stroke({ color: w.seite, width: 5.5, lineCap: 'round', lineJoin: 'round' }) }),
        new Style({ stroke: new Stroke({ color: w.schrift, width: 2.4, lineDash: [8, 7], lineCap: 'round', lineJoin: 'round' }) }),
        ...t.map((p) => punkt(p, 4)),
      ];
      if (!massstab) return out;
      out.push(...strecken(t, massstab, aufloesung));
      if (laenge(t) > 0) out.push(summe(t[t.length - 1], strecke(laenge(t), massstab), true));
      return out;
    },
    massstab(f) {
      const [t] = teileVon(f);
      if (!t || t.length < 2) return [];
      const enden = (p: XY) => new Style({ geometry: new Point(p), image: new RegularShape({ points: 2, radius: 13, fill: new Fill({ color: w.gold }), stroke: new Stroke({ color: w.gold, width: 3.5 }), declutterMode: 'none' }) });
      return [
        new Style({ stroke: new Stroke({ color: w.seite, width: 7, lineCap: 'butt' }) }), new Style({ stroke: new Stroke({ color: w.gold, width: 3.5, lineCap: 'butt' }) }),
        ...t.map(enden),
        new Style({ geometry: new Point(mitte(t)), text: new Text({ text: `${Math.round(laenge(t)).toLocaleString('de-DE')} Bildpunkte`, offsetY: -36, font: `13px ${SCHRIFT}`, fill: new Fill({ color: w.schrift }), backgroundFill: new Fill({ color: w.seite }), padding: [4, 7, 3, 7], overflow: true }) }),
      ];
    },
    fang: [...fangring, griff].map((image) => new Style({ image })),
    gitter(f) {
      const ost = f.get('achse') === 'o';
      const [von, bis] = (f.getGeometry() as LineString).getCoordinates();
      return [
        new Style({ stroke: new Stroke({ color: w.seite, width: 1, lineDash: [6, 5] }) }),
        // Ostwerte am oberen, Nordwerte am linken Rand des Ausschnitts
        new Style({ geometry: new Point(ost ? bis : von), text: beschriftung(String(f.get('text')), { font: `11px ${SCHRIFT}`, declutterMode: 'none', textAlign: 'left', offsetX: 4, offsetY: ost ? 9 : -8 }) }),
      ];
    },
  };
}

/** Linie ohne ein Stück am Anfang und am Ende; bleibt nichts übrig, kommt sie leer zurück */
export function gekuerzt(t: readonly XY[], anfang: number, ende: number): XY[] {
  const vorn = (punkte: XY[], weg: number): XY[] => {
    let rest = weg;
    for (let i = 1; i < punkte.length; i++) {
      const a = abstand(punkte[i - 1], punkte[i]);
      if (a > rest) return [[punkte[i - 1][0] + (punkte[i][0] - punkte[i - 1][0]) * rest / a, punkte[i - 1][1] + (punkte[i][1] - punkte[i - 1][1]) * rest / a], ...punkte.slice(i)];
      rest -= a;
    }
    return [];
  };
  return vorn(vorn([...t], anfang).reverse(), ende).reverse();
}

/** Punkt auf halber Länge */
export function mitte(t: readonly XY[]): XY {
  let rest = laenge(t) / 2;
  for (let i = 1; i < t.length; i++) {
    const a = abstand(t[i - 1], t[i]);
    if (a >= rest && a > 0) return [t[i - 1][0] + (t[i][0] - t[i - 1][0]) * rest / a, t[i - 1][1] + (t[i][1] - t[i - 1][1]) * rest / a];
    rest -= a;
  }
  return t[t.length - 1] ?? [0, 0];
}

export const gitterlinie = (von: XY, bis: XY, achse: 'o' | 'n', text: string): Feature<LineString> => { const f = new Feature(new LineString([von, bis])); f.set('achse', achse); f.set('text', text); return f; };
