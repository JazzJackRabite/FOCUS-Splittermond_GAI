/**
 * Kartograph: Karten und Bilder im Browser (IndexedDB – für localStorage sind Bilder zu groß). Nichts davon geht an einen
 * Server. Ohne IndexedDB (privates Fenster, gesperrte Website-Daten, Tests) bleibt alles nur bis zum Neuladen erhalten.
 *
 * Bilder liegen unter ihrem Fingerabdruck (SHA-256): Dasselbe Bild in zwei Karten liegt nur einmal da, und ein Bild aus
 * einer Runde muss beim nächsten Beitritt nicht noch einmal übertragen werden.
 */
import { karteLesen, type Bildtyp, type Karte } from './karte';

export interface Bilddaten { hash: string; typ: Bildtyp; daten: Uint8Array }
/** Eintrag der Kartenliste; `vorschau`: kleines Bild als data-Adresse */
export interface Kartenkarte { id: string; name: string; geaendert: number; orte: number; wege: number; vorschau: string | null; bildHash: string | null }

const DB = 'fokus-kartograph';
interface KartenSatz { id: string; karte: Karte; geaendert: number; vorschau: string | null }
/** `zuletzt`: wann ein Bild aus einer fremden Runde zuletzt gebraucht wurde; eigene Bilder hängen an ihren Karten */
interface BildSatz extends Bilddaten { zuletzt: number }

const fluechtig = { karten: new Map<string, KartenSatz>(), bilder: new Map<string, BildSatz>() };
/** so viele Bilder aus fremden Runden bleiben liegen */
const FREMDE_BILDER = 3;

let offen: Promise<IDBDatabase | null> | null = null;
function oeffne(): Promise<IDBDatabase | null> {
  offen ??= new Promise((fertig) => {
    try {
      if (typeof indexedDB === 'undefined') { fertig(null); return; }
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('karten', { keyPath: 'id' }); r.result.createObjectStore('bilder', { keyPath: 'hash' }); };
      r.onsuccess = () => {
        // eine neuere Fassung in einem anderen Tab darf aktualisieren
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

type Fach = 'karten' | 'bilder';
/** Ergebnis und ob es wirklich im Browser steht */
async function anfrage<T>(fach: Fach, modus: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<{ da: boolean; wert: T | undefined }> {
  const db = await oeffne();
  if (!db) return { da: false, wert: undefined };
  return new Promise((fertig) => {
    try {
      const tx = db.transaction(fach, modus);
      const r = f(tx.objectStore(fach));
      tx.oncomplete = () => fertig({ da: true, wert: r.result as T });
      tx.onerror = tx.onabort = () => fertig({ da: false, wert: undefined });
    } catch { fertig({ da: false, wert: undefined }); }
  });
}

// ---------------------------------------------------------------- Karten
export async function kartenliste(): Promise<Kartenkarte[]> {
  const { wert } = await anfrage<KartenSatz[]>('karten', 'readonly', (s) => s.getAll());
  const saetze = new Map((wert ?? []).map((k) => [k.id, k]));
  for (const [id, k] of fluechtig.karten) if (!saetze.has(id)) saetze.set(id, k);
  return [...saetze.values()].flatMap((s): Kartenkarte[] => {
    const k = karteLesen(s.karte);
    return k ? [{ id: k.id, name: k.name, geaendert: s.geaendert, orte: k.orte.length, wege: k.wege.length, vorschau: s.vorschau, bildHash: k.bild?.hash ?? null }] : [];
  }).sort((a, b) => b.geaendert - a.geaendert);
}

export async function karteHolen(id: string): Promise<Karte | null> {
  const { wert } = await anfrage<KartenSatz>('karten', 'readonly', (s) => s.get(id));
  const satz = fluechtig.karten.get(id);
  return karteLesen((satz && (!wert || satz.geaendert > wert.geaendert) ? satz : wert)?.karte);
}

/** true: dauerhaft gespeichert; false: nur bis zum Neuladen. Ohne `vorschau` bleibt die bisherige. */
export async function karteSpeichern(karte: Karte, vorschau?: string | null): Promise<boolean> {
  const alt = vorschau === undefined ? fluechtig.karten.get(karte.id) ?? (await anfrage<KartenSatz>('karten', 'readonly', (s) => s.get(karte.id))).wert : undefined;
  const satz: KartenSatz = { id: karte.id, karte, geaendert: Date.now(), vorschau: vorschau === undefined ? alt?.vorschau ?? null : vorschau };
  const { da } = await anfrage('karten', 'readwrite', (s) => s.put(satz));
  if (da) fluechtig.karten.delete(karte.id); else fluechtig.karten.set(karte.id, satz);
  return da;
}

export async function karteLoeschen(id: string): Promise<void> {
  fluechtig.karten.delete(id);
  await anfrage('karten', 'readwrite', (s) => s.delete(id));
  await aufraeumen();
}

// ---------------------------------------------------------------- Bilder
const hoerer = new Set<() => void>();
let bilderStand = 0;
/** meldet, wenn ein Bild dazugekommen ist (die Ansicht wartet beim Beitreten darauf) */
export const beiNeuemBild = (h: () => void): (() => void) => { hoerer.add(h); return () => { hoerer.delete(h); }; };
export const bilderStandLesen = (): number => bilderStand;

export async function bildHolen(hash: string): Promise<Bilddaten | null> {
  const f = fluechtig.bilder.get(hash);
  if (f) return f;
  return (await anfrage<BildSatz>('bilder', 'readonly', (s) => s.get(hash))).wert ?? null;
}

export async function bildSpeichern(b: Bilddaten): Promise<boolean> {
  const satz: BildSatz = { ...b, zuletzt: Date.now() };
  const { da } = await anfrage('bilder', 'readwrite', (s) => s.put(satz));
  if (!da) fluechtig.bilder.set(b.hash, satz);
  bilderStand++;
  hoerer.forEach((h) => h());
  return da;
}

/** Bilder, zu denen es keine Karte mehr gibt: die zuletzt gebrauchten bleiben für den nächsten Beitritt liegen */
export async function aufraeumen(): Promise<void> {
  const gebraucht = new Set((await kartenliste()).map((k) => k.bildHash));
  const { wert: schluessel } = await anfrage<string[]>('bilder', 'readonly', (s) => s.getAllKeys());
  const alle = [...(schluessel ?? []), ...fluechtig.bilder.keys()].filter((h) => !gebraucht.has(h));
  if (alle.length <= FREMDE_BILDER) return;
  const mitZeit = await Promise.all(alle.map(async (h) => ({ h, zuletzt: fluechtig.bilder.get(h)?.zuletzt ?? (await anfrage<BildSatz>('bilder', 'readonly', (s) => s.get(h))).wert?.zuletzt ?? 0 })));
  for (const { h } of mitZeit.sort((a, b) => b.zuletzt - a.zuletzt).slice(FREMDE_BILDER)) { fluechtig.bilder.delete(h); await anfrage('bilder', 'readwrite', (s) => s.delete(h)); }
}

export async function fingerabdruck(daten: Uint8Array): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', daten as BufferSource))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
