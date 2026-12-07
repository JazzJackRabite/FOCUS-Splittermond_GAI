/**
 * Systemanpassungen (GRW S. 262): Spielvarianten, die die Gruppe gemeinsam wählt.
 * Datenseite: Werkzeuge/regelpakete/kernregeln.py (`strukturiert.anpassungen`, mit Belegsätzen).
 * Jede Systemanpassung hat `aenderungen` (Pfade in den Daten anderer Regeln; hier als Überlagerung des Katalogs angewandt, so dass alle
 * Module, die aktiverKatalog() lesen, die geänderten Werte sehen) und `wirkungen` (Felder, die einzelne Module lesen).
 * Ohne Paket: keine Anpassungen.
 */
import type { Katalog } from './katalog';
import type { Eintrag } from './typen';

export const SYSTEMANPASSUNGEN_ID = 'grw:regel:welt-regeln:systemanpassungen';

type Pfadteil = string | Record<string, unknown>;
export interface Aenderung { eintrag: string; pfad: Pfadteil[]; setzen?: unknown; entfernen?: boolean; teilen?: number; vom_vorgaenger?: string }
export interface Wirkungen {
  splitterpunkte?: number;
  ohne_mondzeichen?: boolean;
  erschaffungsschritt_entfaellt?: string;
  zustaende_ohne_selbstende?: string[];
  heiltrank_preisfaktor?: number;
  heilungsmagie_nur_mit_erlaubnis?: boolean;
  wundfieber?: { wie: string; seite?: number; phase: number; zusatz: string };
  gegner_fokus_faktor?: number;
  freie_magieschule_punkte?: number;
  magie_umwelt_entfaellt?: boolean;
  patzer_stufen_senken?: number;
}
export interface Systemanpassung {
  schluessel: string; name: string; kombiniert?: string[];
  wirkungen: Wirkungen; aenderungen: Aenderung[]; belege: { id: string; text: string }[];
}

const tiefeKopie = <T>(x: T): T => (typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x)));

/** Alle Anpassungen aus dem Paket (in der Reihenfolge des Buchs) */
export function systemanpassungen(k: Katalog | null): Systemanpassung[] {
  const l = k?.get(SYSTEMANPASSUNGEN_ID)?.daten.strukturiert?.anpassungen;
  return Array.isArray(l) ? l : [];
}

/** Gewählte Anpassungen, kombinierte aufgelöst („Kein Erbarmen“ = beide Teile), unbekannte Schlüssel entfallen */
export function aufgeloest(k: Katalog | null, schluessel: string[] = []): Systemanpassung[] {
  const alle = systemanpassungen(k); const out: Systemanpassung[] = [];
  const nimm = (s: string, tiefe = 0) => {
    const a = alle.find((x) => x.schluessel === s);
    if (!a || tiefe > 3) return;
    if (a.kombiniert?.length) { for (const t of a.kombiniert) nimm(t, tiefe + 1); return; }
    if (!out.includes(a)) out.push(a);
  };
  for (const s of schluessel) nimm(s);
  return out;
}

// ---------------------------------------------------------------- Änderungen an den Daten
const passt = (x: unknown, auswahl: Record<string, unknown>) =>
  !!x && typeof x === 'object' && Object.entries(auswahl).every(([f, w]) => (x as Record<string, unknown>)[f] === w);

/** Stellen (Behälter, Schlüssel), auf die ein Pfad zeigt: Zeichenkette = Feld, '*' = alle Listenelemente, {feld: wert} = passende Listenelemente */
function stellen(wurzel: unknown, pfad: Pfadteil[]): [Record<string | number, unknown>, string | number][] {
  let s: [Record<string | number, unknown>, string | number][] = [[{ w: wurzel }, 'w']];
  for (const teil of pfad) {
    const neu: typeof s = [];
    for (const [c, key] of s) {
      const v = c[key];
      if (v === null || v === undefined) continue;
      if (typeof teil === 'string' && teil !== '*') { if (typeof v === 'object') neu.push([v as Record<string, unknown>, teil]); }
      else if (Array.isArray(v)) v.forEach((x, i) => { if (teil === '*' || passt(x, teil as Record<string, unknown>)) neu.push([v as unknown as Record<number, unknown>, i]); });
    }
    s = neu;
  }
  return s;
}

/** Eine Änderung auf die Daten eines Eintrags anwenden (verändert `daten`) */
export function aenderungAnwenden(daten: unknown, ae: Aenderung): void {
  const ziel = stellen(daten, ae.pfad);
  if (ae.entfernen) {
    // je Liste von hinten entfernen, damit die Stellen gültig bleiben
    const nachListe = new Map<unknown, number[]>();
    for (const [c, i] of ziel) nachListe.set(c, [...(nachListe.get(c) ?? []), i as number]);
    for (const [c, idx] of nachListe) for (const i of idx.sort((a, b) => b - a)) (c as unknown as unknown[]).splice(i, 1);
    return;
  }
  for (const [c, key] of ziel) {
    if (ae.setzen !== undefined) c[key] = tiefeKopie(ae.setzen);
    else if (typeof ae.teilen === 'number' && typeof c[key] === 'number') c[key] = Math.trunc((c[key] as number) / ae.teilen + 0.5); // kaufmännisch (GRW S. 11)
    else if (ae.vom_vorgaenger && Array.isArray(c[key])) {
      // jedes Element übernimmt den Wert seines Vorgängers („wandern jeweils eine Stufe nach unten“); das erste bleibt
      const l = c[key] as Record<string, unknown>[]; const alt = l.map((x) => x[ae.vom_vorgaenger!]);
      l.forEach((x, i) => { if (i > 0) x[ae.vom_vorgaenger!] = alt[i - 1]; });
    }
  }
}

const BASIS = Symbol('basisKatalog');
const AKTIV = Symbol('anpassungen');
type Ueberlagert = Katalog & { [BASIS]?: Katalog; [AKTIV]?: Systemanpassung[] };

/**
 * Katalog mit angewandten Anpassungen: eigener Satz Einträge (nur die geänderten kopiert), alles andere vom Original.
 * Ohne gewählte (bekannte) Systemanpassung: der Katalog selbst.
 */
export function mitAnpassungen(k: Katalog, schluessel: string[]): Katalog {
  const basis = ohneAnpassungen(k);
  const anp = aufgeloest(basis, schluessel);
  if (!anp.length) return basis;
  const eintraege: Record<string, Eintrag> = { ...basis.eintraege };
  const kopiert = new Set<string>();
  for (const a of anp) for (const ae of a.aenderungen ?? []) {
    const id = basis.alias[ae.eintrag] ?? ae.eintrag;
    if (!eintraege[id]) continue;
    if (!kopiert.has(id)) { eintraege[id] = tiefeKopie(eintraege[id]); kopiert.add(id); }
    aenderungAnwenden(eintraege[id].daten, ae);
  }
  const ov = Object.create(basis) as Ueberlagert;
  Object.defineProperty(ov, 'eintraege', { value: eintraege, writable: false, enumerable: true });
  ov[BASIS] = basis; ov[AKTIV] = anp;
  return ov;
}

/** Original ohne Anpassungen (für Werte, die die Systemanpassung nicht betrifft, z. B. freie Zauber der Erschaffung) */
export function ohneAnpassungen<K extends Katalog | null>(k: K): K {
  return ((k as Ueberlagert | null)?.[BASIS] ?? k) as K;
}

/** Im Katalog angewandte Anpassungen */
export function aktiveAnpassungen(k: Katalog | null): Systemanpassung[] {
  return (k as Ueberlagert | null)?.[AKTIV] ?? [];
}

/** Wirkungen aller angewandten Anpassungen zusammengefasst, mit den Namen der Anpassungen je Feld */
export function anpassungsWirkungen(k: Katalog | null): Wirkungen & { quellen: Partial<Record<keyof Wirkungen, string>> } {
  const out: Wirkungen & { quellen: Partial<Record<keyof Wirkungen, string>> } = { quellen: {} };
  for (const a of aktiveAnpassungen(k)) for (const [f, w] of Object.entries(a.wirkungen ?? {})) {
    (out as unknown as Record<string, unknown>)[f] = w; out.quellen[f as keyof Wirkungen] = a.name;
  }
  return out;
}
