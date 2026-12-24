/** Kartograph: Karte als eine .json-Datei – Bild, Maßstab, Orte und Linien zusammen */
import { bildPruefen, Bildfehler, type FertigesBild } from './bild';
import { gerundet, karteLesen, type Karte } from './karte';
import { fingerabdruck, type Bilddaten } from './lager';
import { ausBase64, zuBase64 } from '../runde/bilddatei';

const FORMAT = 'focus-karte';
const VERSION = 1;

export class Dateifehler extends Error {}
/** Bild mit 8 MB und eine volle Karte brauchen keine 20 MB */
export const KARTENDATEI_HOECHSTENS = 30 * 1024 * 1024;

export const alsText = (karte: Karte, bild: Bilddaten | null): string =>
  JSON.stringify({ format: FORMAT, version: VERSION, gespeichert: new Date().toISOString(), karte, bild: bild && karte.bild ? { typ: karte.bild.typ, base64: zuBase64(bild.daten) } : null });

export const dateiname = (name: string): string => `Karte_${name.normalize('NFC').replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, '_') || 'ohne_Namen'}.json`;

export function herunterladen(name: string, text: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export async function ausText(text: string): Promise<{ karte: Karte; daten: Bilddaten; vorschau: FertigesBild['vorschau'] }> {
  let x: { format?: unknown; version?: unknown; karte?: unknown; bild?: { base64?: unknown } | null };
  try { x = JSON.parse(text); } catch { throw new Dateifehler('Die Datei ist keine gültige .json-Datei.'); }
  if (x?.format !== FORMAT) throw new Dateifehler('Das ist keine Karte aus dem Kartographen. Helden lädst du unter „Charaktere“.');
  if (typeof x.version !== 'number' || x.version > VERSION) throw new Dateifehler('Die Karte stammt aus einer neueren Fassung von FOCUS. Lade die Seite neu und versuche es noch einmal.');
  const karte = karteLesen(x.karte);
  if (!karte?.bild || typeof x.bild?.base64 !== 'string') throw new Dateifehler('Die Karte ist unvollständig: Das Kartenbild fehlt.');
  let roh: Uint8Array;
  try { roh = ausBase64(x.bild.base64); } catch { throw new Dateifehler('Das Kartenbild in der Datei ist beschädigt.'); }
  try {
    const { vorschau } = await bildPruefen(karte.bild, roh);
    // der Fingerabdruck wird nachgerechnet, nicht geglaubt
    const hash = await fingerabdruck(roh);
    // von Hand geänderte Dateien: nichts liegt neben dem Bild, wo man es nicht mehr findet
    const { bild } = karte, orte = karte.orte.map((o) => { const [x, y] = gerundet([o.x, o.y], bild); return { ...o, x, y }; }), wege = karte.wege.map((w) => ({ ...w, teile: w.teile.map((t) => t.map((p) => gerundet(p, bild))) }));
    return { karte: { ...karte, orte, wege, bild: { ...bild, hash, bytes: roh.length } }, daten: { hash, typ: karte.bild.typ, daten: roh }, vorschau };
  } catch (e) { throw e instanceof Bildfehler ? new Dateifehler(e.message) : e; }
}
