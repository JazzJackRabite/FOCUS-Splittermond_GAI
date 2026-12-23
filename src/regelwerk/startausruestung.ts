/**
 * Startausrüstung (GRW S. 26): Grundausstattung für eine Reise, Handwerkszeug bis zu einem Höchstwert, eine Waffe bis zu einem
 * Höchstwert; verfügbares Geld der Ressource Vermögen beim Plündern der Reserven (GRW S. 77).
 * Werte aus dem Paket: Regel „Startausrüstung“ (`strukturiert`, Datenseite Werkzeuge/regelpakete/startausruestung.json),
 * Ressource Vermögen (`tabelle`, `strukturiert.reserven`).
 */
import type { Katalog } from './katalog';
import { aktiverKatalog } from './bruecke';
import { quelleText } from './relikte';
import { alsAusruestung, type AusruestungsItem } from './ausruestung';
import { preisInTelare } from './geld';
import type { InventoryItem } from '../types';

const REGEL = 'grw:regel:erschaffung-regeln:startausruestung';
const VERMOEGEN = 'grw:ressource:vermoegen';

interface Teil { id?: string; name?: string; anzahl?: number }
interface Struktur {
  grundausstattung?: (Teil & { wahl?: Teil[][] })[];
  handwerkszeug_hoechstens_lunare?: number;
  waffe_hoechstens_lunare?: number;
  weitere_waffe_bei_waffe_als_handwerkszeug?: boolean;
}

export interface GrundTeil { name: string; anzahl: number; item: AusruestungsItem | null }

function teil(k: Katalog, t: Teil): GrundTeil {
  const e = t.id ? k.get(t.id) : undefined;
  const item = e ? alsAusruestung(e, 'GRW') : null;
  return { name: item?.name ?? t.name ?? '', anzahl: t.anzahl ?? 1, item };
}

export interface Startausruestung {
  /** feste Teile der Grundausstattung */
  fest: GrundTeil[];
  /** Wahlmöglichkeiten: je Wahl die Teile */
  wahl: GrundTeil[][];
  handwerkszeugTelare: number | null;
  waffeTelare: number | null;
  weitereWaffe: boolean;
  quelle: string;
}

/** Startausrüstung aus dem Paket; null ohne Paket */
export function startausruestung(k: Katalog | null = aktiverKatalog()): Startausruestung | null {
  const e = k?.get(REGEL);
  const s = e?.daten.strukturiert as Struktur | undefined;
  if (!k || !e || !s?.grundausstattung) return null;
  const fest: GrundTeil[] = [];
  let wahl: GrundTeil[][] = [];
  for (const g of s.grundausstattung) {
    if (g.wahl) wahl = g.wahl.map((w) => w.map((x) => teil(k, x)));
    else fest.push(teil(k, g));
  }
  const lun = (n?: number) => (typeof n === 'number' ? preisInTelare(`${n} L`) : null);
  return { fest, wahl, handwerkszeugTelare: lun(s.handwerkszeug_hoechstens_lunare), waffeTelare: lun(s.waffe_hoechstens_lunare),
    weitereWaffe: !!s.weitere_waffe_bei_waffe_als_handwerkszeug, quelle: quelleText(k, e) };
}

/**
 * Last, die nach der Optionalregel zur Traglast nicht zählt (GRW S. 181): die Grundausstattung und die getragene Rüstung.
 * Grundausstattung sind die Reisesachen aus dem Paket (in der dort genannten Anzahl, von den Wahlmöglichkeiten eine) und was
 * der Spieler als Handwerkszeug oder freie Waffe zur Startausrüstung zählt. Ein Schild wird geführt, nicht getragen: er zählt.
 */
export function freieLast(inventar: InventoryItem[], k: Katalog | null = aktiverKatalog()): number {
  const s = startausruestung(k);
  const da = (t: GrundTeil) => inventar.some((i) => i.name === t.name);
  const frei = new Map<string, number>();
  const wahl = s?.wahl.find((w) => w.some(da)) ?? [];
  for (const t of [...(s?.fest ?? []), ...wahl]) frei.set(t.name, (frei.get(t.name) ?? 0) + t.anzahl);
  let summe = 0;
  for (const i of inventar) {
    const anzahl = Number(i.quantity) || 1;
    let ohne = 0;
    if (i.type === 'armor' && i.equipped) ohne = 1;
    else if (i.startausruestung === 'handwerkszeug') ohne = anzahl;
    else if (i.startausruestung === 'waffe') ohne = 1;
    else if (frei.has(i.name)) {
      ohne = Math.min(anzahl, frei.get(i.name)!);
      frei.set(i.name, frei.get(i.name)! - ohne);
    }
    summe += ohne * (Number(i.weight) || 0);
  }
  return summe;
}

export interface Reserven { text: string; telare: number; monate: number; stufenTiefer: number; jeJahr: number; quelle: string }

/** Verfügbares Geld beim Plündern der Reserven (Spalte „Verfügbares Geld“ der Vermögenstabelle) */
export function verfuegbaresGeld(stufe: number, k: Katalog | null = aktiverKatalog()): Reserven | null {
  const e = k?.get(VERMOEGEN);
  const t = e?.daten.tabelle as { spalten?: string[]; zeilen?: { punkte?: number; werte: string[] }[] } | undefined;
  const r = (e?.daten.strukturiert as { reserven?: { monate: number; lebensstil_stufen_tiefer: number; je_jahr: number } } | undefined)?.reserven;
  const spalte = t?.spalten?.findIndex((x) => /verfügbar/i.test(x)) ?? -1;
  const zeile = t?.zeilen?.find((z) => z.punkte === stufe);
  if (!k || !e || !t || !r || spalte < 0 || !zeile) return null;
  const text = zeile.werte[spalte] ?? '';
  return { text, telare: preisInTelare(text) ?? 0, monate: r.monate, stufenTiefer: r.lebensstil_stufen_tiefer, jeJahr: r.je_jahr, quelle: quelleText(k, e) };
}
