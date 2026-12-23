/**
 * Kartograph: Kartenbild aus einer Datei übernehmen. Passt es, bleibt es unverändert; zu große Bilder werden verkleinert,
 * damit sie auch am Handy laufen und sich in der Runde in wenigen Sekunden übertragen lassen (gemessen am 23.12.2026:
 * 6 MB in 4 bis 9 Sekunden).
 */
import type { Bildtyp, Kartenbild } from './karte';
import { BILDTYPEN } from './karte';
import { fingerabdruck, type Bilddaten } from './lager';

/** längste Seite in Bildpunkten */
export const SEITE_HOECHSTENS = 8192;
export const BYTES_HOECHSTENS = 8 * 1024 * 1024;
/** größere Dateien lehnt der Dialog gleich ab: Das Entpacken allein bringt schwache Geräte zum Absturz */
export const DATEI_HOECHSTENS = 150 * 1024 * 1024;
const VORSCHAU_SEITE = 320;

export class Bildfehler extends Error {}

/** Ersten Bytes statt Dateiendung oder Typangabe trauen */
export function bildtyp(b: Uint8Array): Bildtyp | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  const s = String.fromCharCode(...b.slice(0, 4), ...b.slice(8, 12));
  return s === 'RIFFWEBP' ? 'image/webp' : null;
}

export function bildLaden(adresse: string): Promise<HTMLImageElement> {
  return new Promise((fertig, fehler) => {
    const i = new Image();
    i.onload = () => fertig(i);
    i.onerror = () => fehler(new Bildfehler('Die Datei lässt sich nicht als Bild öffnen.'));
    i.src = adresse;
  });
}

function gezeichnet(i: HTMLImageElement, breite: number, hoehe: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = breite; c.height = hoehe;
  const x = c.getContext('2d');
  if (!x) throw new Bildfehler('Dieser Browser kann das Bild nicht umrechnen.');
  x.imageSmoothingQuality = 'high';
  x.drawImage(i, 0, 0, breite, hoehe);
  return c;
}
/** WebP, wo der Browser es schreiben kann (Safari kann es nicht), sonst JPEG */
async function gepackt(c: HTMLCanvasElement, guete: number): Promise<Blob | null> {
  const als = (typ: string) => new Promise<Blob | null>((r) => { c.toBlob(r, typ, guete); });
  const w = await als('image/webp');
  return w?.type === 'image/webp' ? w : als('image/jpeg');
}

export interface FertigesBild { bild: Kartenbild; daten: Bilddaten; vorschau: string | null; verkleinert: boolean }

export async function bildAusDatei(datei: Blob): Promise<FertigesBild> {
  if (datei.size > DATEI_HOECHSTENS) throw new Bildfehler('Die Datei ist zu groß (höchstens 150 MB).');
  const kopf = new Uint8Array(await datei.slice(0, 16).arrayBuffer());
  let typ = bildtyp(kopf);
  // AVIF und Ähnliches kann der Browser oft öffnen; gespeichert wird es dann als WebP oder JPEG. SVG nicht: Es kann Programme enthalten.
  if (!typ && (!/^image\//.test(datei.type) || /svg/.test(datei.type))) throw new Bildfehler('Das ist kein Bild, das der Kartograph lesen kann. Geeignet sind PNG, JPG und WebP.');
  const adresse = URL.createObjectURL(typ ? new Blob([datei], { type: typ }) : datei);
  try {
    const i = await bildLaden(adresse);
    const { naturalWidth: b0, naturalHeight: h0 } = i;
    if (b0 < 50 || h0 < 50) throw new Bildfehler('Das Bild ist zu klein für eine Karte.');
    let breite = b0, hoehe = h0;
    let inhalt: Blob = datei;
    const unveraendert = typ && Math.max(b0, h0) <= SEITE_HOECHSTENS && datei.size <= BYTES_HOECHSTENS;
    if (!unveraendert) {
      let faktor = Math.min(1, SEITE_HOECHSTENS / Math.max(b0, h0)), guete = 0.9;
      let p: Blob | null = null;
      for (let versuch = 0; versuch < 8; versuch++) {
        breite = Math.max(1, Math.round(b0 * faktor)); hoehe = Math.max(1, Math.round(h0 * faktor));
        p = await gepackt(gezeichnet(i, breite, hoehe), guete);
        if (p && p.size <= BYTES_HOECHSTENS) break;
        // zuerst etwas stärker packen, dann verkleinern; kein Ergebnis heißt: zu viele Bildpunkte für dieses Gerät
        if (p && guete > 0.75) guete -= 0.08; else faktor *= 0.8;
      }
      if (!p || p.size > BYTES_HOECHSTENS) throw new Bildfehler('Das Bild ist zu groß für dieses Gerät. Verkleinere es zuerst in einem Bildprogramm.');
      inhalt = p;
      typ = p.type as Bildtyp;
    }
    const roh = new Uint8Array(await inhalt.arrayBuffer());
    const hash = await fingerabdruck(roh);
    return { bild: { hash, typ: typ!, breite, hoehe, bytes: roh.length }, daten: { hash, typ: typ!, daten: roh }, vorschau: vorschauAus(i), verkleinert: breite < b0 };
  } finally { URL.revokeObjectURL(adresse); }
}

function vorschauAus(i: HTMLImageElement): string | null {
  try {
    const f = Math.min(1, VORSCHAU_SEITE / Math.max(i.naturalWidth, i.naturalHeight));
    return gezeichnet(i, Math.max(1, Math.round(i.naturalWidth * f)), Math.max(1, Math.round(i.naturalHeight * f))).toDataURL('image/jpeg', 0.72);
  } catch { return null; }
}

/** Bilddaten von außen (Runde, Datei): Typ aus dem Inhalt, Maße vom Browser – beides muss zur Angabe passen */
export async function bildPruefen(b: Kartenbild, daten: Uint8Array): Promise<{ vorschau: string | null }> {
  if (!BILDTYPEN.includes(b.typ) || bildtyp(daten) !== b.typ) throw new Bildfehler('Das Kartenbild ist beschädigt.');
  const adresse = URL.createObjectURL(new Blob([daten as BlobPart], { type: b.typ }));
  try {
    const i = await bildLaden(adresse);
    if (i.naturalWidth !== b.breite || i.naturalHeight !== b.hoehe) throw new Bildfehler('Das Kartenbild passt nicht zur Karte.');
    return { vorschau: vorschauAus(i) };
  } finally { URL.revokeObjectURL(adresse); }
}
