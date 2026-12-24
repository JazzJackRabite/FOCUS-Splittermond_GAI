/**
 * Spielbrett: Bilder und Sammlung in diesem Browser (IndexedDB; für localStorage sind Bilder zu groß). Nichts davon geht an
 * einen Server. Ohne IndexedDB (privates Fenster, Tests) bleibt alles nur bis zum Neuladen erhalten.
 * Bilder liegen unter ihrem Fingerabdruck: Dasselbe Bild liegt nur einmal da und wird in der nächsten Runde nicht neu übertragen.
 */
import { useEffect, useSyncExternalStore } from 'react';
import type { Bilddaten } from '../runde/bilddatei';
import { bildangabeLesen, type Bildangabe } from './bilder';

/** Eintrag der Sammlung des Hosts; `b`: zuletzt benutzte Breite in Metern, `vorschau`: kleines Bild als data-Adresse */
export interface Stueck { hash: string; bild: Bildangabe; name: string; b: number | null; boden: boolean; vorschau: string; zuletzt: number }
interface BildSatz extends Bilddaten { zuletzt: number }

const DB = 'fokus-spielbrett';
/** so viele Bilder, die weder in der Sammlung noch auf dem Feld liegen, bleiben für die nächste Runde da */
const UEBRIGE = 40;
/** … und so viele, wenn sie nur im Arbeitsspeicher liegen */
const UEBRIGE_FLUECHTIG = 8;
/** hier merkt sich der Host seine Zeichnung (runde.ts); was darin vorkommt, wird noch gebraucht */
export const ZEICHNUNG_SPEICHER = 'fokus_spielbrett_zeichnung';
type Fach = 'bilder' | 'sammlung';
const fluechtig: { bilder: Map<string, BildSatz>; sammlung: Map<string, Stueck> } = { bilder: new Map(), sammlung: new Map() };

let offen: Promise<IDBDatabase | null> | null = null;
function oeffne(): Promise<IDBDatabase | null> {
  offen ??= new Promise((fertig) => {
    try {
      if (typeof indexedDB === 'undefined') { fertig(null); return; }
      const r = indexedDB.open(DB, 2);
      r.onupgradeneeded = (e) => {
        if (e.oldVersion < 1) { r.result.createObjectStore('bilder', { keyPath: 'hash' }); r.result.createObjectStore('sammlung', { keyPath: 'hash' }); }
        // nach Alter durchsehen, ohne die Bilder selbst zu laden
        r.transaction!.objectStore('bilder').createIndex('zuletzt', 'zuletzt');
      };
      r.onsuccess = () => {
        r.result.onversionchange = () => { r.result.close(); offen = null; };
        r.result.onclose = () => { offen = null; };
        fertig(r.result);
      };
      r.onerror = () => fertig(null);
      r.onblocked = () => fertig(null);
    } catch { fertig(null); }
  });
  return offen;
}
async function anfrage<T>(fach: Fach, modus: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<{ da: boolean; wert: T | undefined }> {
  const db = await oeffne();
  if (!db) return { da: false, wert: undefined };
  return new Promise((fertig) => {
    try {
      const tx = db.transaction(fach, modus), r = f(tx.objectStore(fach));
      tx.oncomplete = () => fertig({ da: true, wert: r.result as T });
      tx.onerror = tx.onabort = () => fertig({ da: false, wert: undefined });
    } catch { fertig({ da: false, wert: undefined }); }
  });
}

// ---------------------------------------------------------------- Bilder
const hoerer = new Set<() => void>();
let stand = 0;
const melde = () => { stand++; hoerer.forEach((h) => h()); };
const abonniere = (h: () => void) => { hoerer.add(h); return () => { hoerer.delete(h); }; };

export async function bildHolen(hash: string): Promise<Bilddaten | null> {
  return fluechtig.bilder.get(hash) ?? (await anfrage<BildSatz>('bilder', 'readonly', (s) => s.get(hash))).wert ?? null;
}
/** false: nur bis zum Neuladen, der Speicher des Browsers ist voll oder gesperrt */
export async function bildSpeichern(b: Bilddaten): Promise<boolean> {
  const satz: BildSatz = { ...b, zuletzt: Date.now() };
  const { da } = await anfrage('bilder', 'readwrite', (s) => s.put(satz));
  if (!da) fluechtig.bilder.set(b.hash, satz);
  adressen.delete(b.hash);
  melde();
  return da;
}
/**
 * Was niemand mehr braucht, geht: nicht in der Sammlung, nicht unter `gebraucht`, nicht unter den zuletzt gespeicherten. Läuft auch
 * bei Mitspielern nach jedem neuen Bild: Sonst könnte ein Host ihren Speicher mit immer neuen Bildern füllen.
 */
export async function aufraeumen(gebraucht: Iterable<string>): Promise<void> {
  const bleibt = new Set([...gebraucht, ...(await sammlungLesen()).map((s) => s.hash)]);
  try { for (const [h] of (localStorage.getItem(ZEICHNUNG_SPEICHER) ?? '').matchAll(/[0-9a-f]{64}/g)) bleibt.add(h); } catch { /* gesperrt */ }
  const weg = [...adressen].filter(([h, a]) => !bleibt.has(h) && typeof a === 'string');
  for (const [h, a] of weg) { URL.revokeObjectURL(a as string); adressen.delete(h); }
  // wird eines davon inzwischen doch gezeigt, holt es sich eine neue Adresse
  if (weg.length) melde();
  const lose = [...fluechtig.bilder.values()].filter((b) => !bleibt.has(b.hash)).sort((x, y) => y.zuletzt - x.zuletzt);
  for (const b of lose.slice(UEBRIGE_FLUECHTIG)) fluechtig.bilder.delete(b.hash);
  const db = await oeffne();
  if (!db) return;
  await new Promise<void>((fertig) => {
    try {
      const tx = db.transaction('bilder', 'readwrite'), fach = tx.objectStore('bilder'), r = fach.index('zuletzt').openKeyCursor(null, 'prev');
      let uebrig = 0;
      r.onsuccess = () => {
        const z = r.result;
        if (!z) return;
        if (!bleibt.has(String(z.primaryKey)) && ++uebrig > UEBRIGE) fach.delete(z.primaryKey);
        z.continue();
      };
      tx.oncomplete = tx.onerror = tx.onabort = () => fertig();
    } catch { fertig(); }
  });
}

/** Adressen für die Anzeige; `null`: gesucht und nicht da, bis ein neues Bild ankommt */
const adressen = new Map<string, string | null | Promise<void>>();
export function useBildadresse(hash: string): string | null {
  useSyncExternalStore(abonniere, () => stand, () => stand);
  const a = adressen.get(hash);
  useEffect(() => {
    if (adressen.has(hash)) return;
    adressen.set(hash, bildHolen(hash).then((b) => { adressen.set(hash, b ? URL.createObjectURL(new Blob([b.daten as BlobPart], { type: b.typ })) : null); melde(); }));
  });
  return typeof a === 'string' ? a : null;
}

// ---------------------------------------------------------------- Sammlung
const stueckLesen = (x: unknown): Stueck | null => {
  const s = x as Partial<Stueck> | null, bild = bildangabeLesen(s?.bild);
  return s && bild ? { hash: bild.hash, bild, name: String(s.name ?? 'Bild'), b: typeof s.b === 'number' ? s.b : null, boden: s.boden === true, vorschau: String(s.vorschau ?? ''), zuletzt: Number(s.zuletzt) || 0 } : null;
};
export async function sammlungLesen(): Promise<Stueck[]> {
  const { wert } = await anfrage<unknown[]>('sammlung', 'readonly', (s) => s.getAll());
  const alle = new Map((wert ?? []).flatMap((x) => { const s = stueckLesen(x); return s ? [[s.hash, s] as const] : []; }));
  for (const [h, s] of fluechtig.sammlung) alle.set(h, s);
  return [...alle.values()].sort((a, b) => b.zuletzt - a.zuletzt);
}
let sammlung: Stueck[] = [];
let gelesen = false;
export async function sammlungLaden(): Promise<void> { sammlung = await sammlungLesen(); gelesen = true; melde(); }
export async function stueckSpeichern(s: Stueck): Promise<void> {
  const { da } = await anfrage('sammlung', 'readwrite', (x) => x.put(s));
  if (da) fluechtig.sammlung.delete(s.hash); else fluechtig.sammlung.set(s.hash, s);
  await sammlungLaden();
}
/** nimmt es nur aus der Sammlung: Was auf dem Feld liegt, bleibt dort */
export async function stueckLoeschen(hash: string): Promise<void> {
  fluechtig.sammlung.delete(hash);
  await anfrage('sammlung', 'readwrite', (s) => s.delete(hash));
  await sammlungLaden();
}
/** zuletzt Benutztes zuerst; null: wird noch gelesen */
export function useSammlung(): Stueck[] | null {
  useEffect(() => { if (!gelesen) void sammlungLaden(); }, []);
  const s = useSyncExternalStore(abonniere, () => sammlung, () => sammlung);
  return gelesen ? s : null;
}
