/**
 * Spielbrett: Bild aus einer Datei oder der Zwischenablage übernehmen. Durchsichtiges bleibt durchsichtig. Größere Dateien werden
 * als WebP gepackt, damit sie schnell bei allen sind; dabei ist kein Unterschied zu sehen.
 */
import { BYTES_HOECHSTENS, type Bildangabe } from './bilder';
import { Bildfehler, DATEI_HOECHSTENS, bildLaden, bildtyp, fingerabdruck, gezeichnet, type Bilddaten, type Bildtyp } from '../runde/bilddatei';

/** bis hierhin bleibt eine Datei, wie sie ist */
const UNVERAENDERT = 1.5 * 1024 * 1024;
const SEITE = { durchsichtig: 4096, deckend: 8192 };
/** ab dieser langen Seite gilt ein deckendes Bild als Boden (Dungeon, Gelände) */
const BODEN_AB = 900;
const VORSCHAU = 96;

export interface Aufgenommen { bild: Bildangabe; daten: Bilddaten; vorschau: string; boden: boolean }

const alsBlob = (c: HTMLCanvasElement, typ: string, guete?: number) => new Promise<Blob | null>((r) => { c.toBlob(r, typ, guete); });
/** Safari schreibt kein WebP: dann PNG mit Durchsicht, sonst JPEG */
async function gepackt(c: HTMLCanvasElement, guete: number, durchsichtig: boolean): Promise<Blob | null> {
  const w = await alsBlob(c, 'image/webp', guete);
  return w?.type === 'image/webp' ? w : alsBlob(c, durchsichtig ? 'image/png' : 'image/jpeg', guete);
}
function hatDurchsicht(i: HTMLImageElement): boolean {
  const c = gezeichnet(i, 64, 64), d = c.getContext('2d')!.getImageData(0, 0, 64, 64).data;
  let n = 0;
  for (let k = 3; k < d.length; k += 4) if (d[k] < 245) n++;
  return n > 8;
}

export async function bildAufnehmen(datei: Blob): Promise<Aufgenommen> {
  if (datei.size > DATEI_HOECHSTENS) throw new Bildfehler('Die Datei ist zu groß (höchstens 150 MB).');
  let typ = bildtyp(new Uint8Array(await datei.slice(0, 16).arrayBuffer()));
  // GIF, AVIF und Ähnliches öffnet der Browser, gespeichert wird es als WebP. SVG nicht: Es kann Programme enthalten.
  if (!typ && (!/^image\//.test(datei.type) || /svg/.test(datei.type))) throw new Bildfehler('Das ist kein Bild. Geeignet sind PNG, JPG und WebP.');
  const adresse = URL.createObjectURL(typ ? new Blob([datei], { type: typ }) : datei);
  try {
    const i = await bildLaden(adresse), { naturalWidth: b0, naturalHeight: h0 } = i;
    if (b0 < 4 || h0 < 4) throw new Bildfehler('Das Bild ist zu klein.');
    const durchsichtig = typ !== 'image/jpeg' && hatDurchsicht(i), seite = durchsichtig ? SEITE.durchsichtig : SEITE.deckend;
    const passt = !!typ && Math.max(b0, h0) <= seite && datei.size <= BYTES_HOECHSTENS;
    let inhalt: Blob = datei, breite = b0, hoehe = h0;
    if (!passt || datei.size > UNVERAENDERT) {
      let f = Math.min(1, seite / Math.max(b0, h0)), guete = 0.92, p: Blob | null = null, b = b0, h = h0;
      for (let versuch = 0; versuch < 9; versuch++) {
        b = Math.max(1, Math.round(b0 * f)); h = Math.max(1, Math.round(h0 * f));
        p = await gepackt(gezeichnet(i, b, h), guete, durchsichtig);
        if (p && p.size <= BYTES_HOECHSTENS) break;
        if (p && p.type !== 'image/png' && guete > 0.76) guete -= 0.08; else f *= 0.8;
      }
      // lohnt sich das Umpacken nicht, bleibt das Original
      if (p && p.size <= BYTES_HOECHSTENS && (!passt || p.size < datei.size * 0.8)) { inhalt = p; typ = p.type as Bildtyp; breite = b; hoehe = h; } else if (!passt) throw new Bildfehler('Das Bild ist zu groß für dieses Gerät. Verkleinere es zuerst in einem Bildprogramm.');
    }
    const roh = new Uint8Array(await inhalt.arrayBuffer()), hash = await fingerabdruck(roh), f = Math.min(1, VORSCHAU / Math.max(b0, h0));
    return {
      bild: { hash, typ: typ!, breite, hoehe, bytes: roh.length }, daten: { hash, typ: typ!, daten: roh }, boden: !durchsichtig && Math.max(b0, h0) >= BODEN_AB,
      vorschau: gezeichnet(i, Math.max(1, Math.round(b0 * f)), Math.max(1, Math.round(h0 * f))).toDataURL('image/webp', 0.85),
    };
  } finally { URL.revokeObjectURL(adresse); }
}

/** kleines Bild für die Sammlung, aus schon geprüften Bilddaten */
export async function vorschauVon({ typ, daten: roh }: Bilddaten): Promise<string> {
  const adresse = URL.createObjectURL(new Blob([roh as BlobPart], { type: typ }));
  try {
    const i = await bildLaden(adresse), f = Math.min(1, VORSCHAU / Math.max(i.naturalWidth, i.naturalHeight));
    return gezeichnet(i, Math.max(1, Math.round(i.naturalWidth * f)), Math.max(1, Math.round(i.naturalHeight * f))).toDataURL('image/webp', 0.85);
  } finally { URL.revokeObjectURL(adresse); }
}

/** Bilddaten aus der Runde: Typ aus dem Inhalt und Maße vom Browser müssen zur Angabe passen */
export async function bildPruefen(b: Bildangabe, daten: Uint8Array): Promise<void> {
  if (bildtyp(daten) !== b.typ) throw new Bildfehler('Das Bild ist beschädigt.');
  const adresse = URL.createObjectURL(new Blob([daten as BlobPart], { type: b.typ }));
  try {
    const i = await bildLaden(adresse);
    if (i.naturalWidth !== b.breite || i.naturalHeight !== b.hoehe) throw new Bildfehler('Das Bild passt nicht zu seiner Angabe.');
  } finally { URL.revokeObjectURL(adresse); }
}
