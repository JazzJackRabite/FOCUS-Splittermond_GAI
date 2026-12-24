/** Bilddateien lesen und prüfen: gemeinsam für Kartograph (Kartenbild) und Spielbrett (Bilder auf dem Feld) */
export type Bildtyp = 'image/png' | 'image/jpeg' | 'image/webp';
export const BILDTYPEN: Bildtyp[] = ['image/png', 'image/jpeg', 'image/webp'];
/** Ein Bild, wie es in Nachrichten und Speicher steht; die Daten selbst liegen unter dem Fingerabdruck im Lager */
export interface Bildangabe { hash: string; typ: Bildtyp; breite: number; hoehe: number; bytes: number }
export interface Bilddaten { hash: string; typ: Bildtyp; daten: Uint8Array }

/** größere Dateien werden gleich abgelehnt: Das Entpacken allein bringt schwache Geräte zum Absturz */
export const DATEI_HOECHSTENS = 150 * 1024 * 1024;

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

export function gezeichnet(i: HTMLImageElement, breite: number, hoehe: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = breite; c.height = hoehe;
  const x = c.getContext('2d');
  if (!x) throw new Bildfehler('Dieser Browser kann das Bild nicht umrechnen.');
  x.imageSmoothingQuality = 'high';
  x.drawImage(i, 0, 0, breite, hoehe);
  return c;
}

export async function fingerabdruck(daten: Uint8Array): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', daten as BufferSource))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** für gespeicherte Dateien: Bilder als Text */
export const zuBase64 = (b: Uint8Array): string => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
export const ausBase64 = (s: string): Uint8Array => { const r = atob(s); const b = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) b[i] = r.charCodeAt(i); return b; };

// ---------------------------------------------------------------- Übertragung in Blöcken
const zahl32 = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const alsZahl32 = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const KOPF = 16;
/** Block mit Kopf: Nummer, Anzahl und Anfang des Fingerabdrucks, damit jeder weiß, wozu er gehört */
export function alsBlock(hash: string, nr: number, anzahl: number, inhalt: Uint8Array): Uint8Array {
  const out = new Uint8Array(KOPF + inhalt.length);
  out.set([...alsZahl32(nr), ...alsZahl32(anzahl), ...Array.from({ length: 8 }, (_, i) => parseInt(hash.slice(i * 2, i * 2 + 2), 16))]);
  out.set(inhalt, KOPF);
  return out;
}
export function blockLesen(b: Uint8Array): { anfang: string; nr: number; anzahl: number; daten: Uint8Array } | null {
  if (b.length <= KOPF) return null;
  return { nr: zahl32(b, 0), anzahl: zahl32(b, 4), anfang: [...b.subarray(8, KOPF)].map((x) => x.toString(16).padStart(2, '0')).join(''), daten: b.slice(KOPF) };
}
