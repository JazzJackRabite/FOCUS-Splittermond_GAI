/**
 * Aktive Abwehr und Ausweichsprung aus dem GRW-Paket (GRW S. 163–164, Verteidigungshandlungen).
 * Schwierigkeit, Erhöhung je EG, verwendete Fertigkeiten und Schild-Attribute stehen im Paket (`kampfsituationen`);
 * ohne Paket gibt es keine Aktive Abwehr (keine Zahlen im Code).
 */
import type { Katalog } from './katalog';
import { aktiverKatalog } from './bruecke';
import { waffenMerkmale } from './merkmale';

const ID = 'grw:regel:kampf-regeln:verteidigungshandlungen';

export interface AbwehrRegel {
  schwierigkeit: number;
  bonusBeiGelingen: number;
  bonusJeEg: number;
  schildAttribute: string[];
  /** Fertigkeit für das Ausweichen (VTD) */
  ausweichen: string;
  kw: string;
  gw: string;
  /** Abwehr ohne Waffe (GRW S. 138, Fußnote der Tabelle): Handgemenge mit den Attributen der waffenlosen Angriffe */
  waffenlos?: { fertigkeit: string; name: string; attribute: string[] };
  quelle: string;
}
export interface SprungRegel { fertigkeit: string; schwierigkeit: number; minderungBeiGelingen: number; minderungJeEg: number; quelle: string }

const seite = (k: Katalog) => { const s = k.get(ID)?.quelle.buch_seiten ?? []; return s.length ? `GRW S. ${s.length > 1 ? `${s[0]}–${s[s.length - 1]}` : s[0]}` : 'GRW'; };

export function aktiveAbwehrRegel(k: Katalog | null = aktiverKatalog()): AbwehrRegel | null {
  const a = k?.get(ID)?.daten.kampfsituationen?.aktive_abwehr;
  if (!k || !a || typeof a.schwierigkeit !== 'number') return null;
  const wl = a.waffenlos ? k.get(a.waffenlos.waffe) : undefined;
  return { schwierigkeit: a.schwierigkeit, bonusBeiGelingen: a.bonus_bei_gelingen, bonusJeEg: a.bonus_je_eg, schildAttribute: a.schild_attribute ?? [],
    ausweichen: a.vtd_ausweichen, kw: a.kw, gw: a.gw, quelle: seite(k), ...(wl ? { waffenlos: { fertigkeit: a.waffenlos.fertigkeit as string, name: wl.name, attribute: (wl.daten.attribute ?? []) as string[] } } : {}) };
}

export function ausweichsprungRegel(k: Katalog | null = aktiverKatalog()): SprungRegel | null {
  const a = k?.get(ID)?.daten.kampfsituationen?.ausweichsprung;
  if (!k || !a || typeof a.schwierigkeit !== 'number') return null;
  return { fertigkeit: a.fertigkeit, schwierigkeit: a.schwierigkeit, minderungBeiGelingen: a.minderung_bei_gelingen, minderungJeEg: a.minderung_je_eg, quelle: seite(k) };
}

/** Wogegen verteidigt wird */
export type AbwehrGegen = 'nahkampf' | 'fernkampf' | 'kw' | 'gw' | 'flaechenschaden';

export interface AbwehrOption {
  id: string;
  gegen: AbwehrGegen;
  /** z. B. „Ausweichen (Akrobatik)“, „Langschwert (Klingenwaffen)“, „Schild: Holzschild“ */
  label: string;
  fertigkeit: string;
  wert: number;
  /** Merkmal Defensiv: zusätzliche EG bei gelungener Abwehr (zählen nicht für ein herausragendes Ergebnis) */
  defensivEg: number;
  /** Abwehr mit einem Schild (Schnelle Schildabwehr u. a.) */
  schild?: boolean;
  /** Meisterschaft, aus der die zusätzlichen EG kommen (Antäuschen); ohne Angabe das Merkmal Defensiv */
  egQuelle?: string;
  /** Schadensreduktion nach gelungener Abwehr (Merkmal des Schilds) */
  sr?: { name: string; wert: number; quelle: string };
}

/** Zusätzliche EG durch das Merkmal Defensiv der Waffe oder des Schilds (GRW S. 186) */
export function defensivEg(merkmale: string | undefined, k: Katalog | null = aktiverKatalog()): number {
  return waffenMerkmale(merkmale, k).reduce((n, m) => n + (m.wirkung?.aktive_abwehr_eg_je_stufe ?? 0) * m.stufe, 0);
}

/**
 * Erhöhung des Widerstands (bzw. Schadensminderung beim Ausweichsprung):
 * bei Gelingen ein fester Wert und je EG ein weiterer; Defensiv gibt zusätzliche EG.
 */
export function abwehrErhoehung(
  r: { bonusBeiGelingen: number; bonusJeEg: number } | { minderungBeiGelingen: number; minderungJeEg: number },
  gelungen: boolean, eg: number, zusatzEg = 0,
): number {
  if (!gelungen) return 0;
  const fest = 'bonusBeiGelingen' in r ? r.bonusBeiGelingen : r.minderungBeiGelingen;
  const je = 'bonusJeEg' in r ? r.bonusJeEg : r.minderungJeEg;
  return fest + (Math.max(0, eg) + zusatzEg) * je;
}

/** Anzeige im Würfeldialog */
export interface AbwehrAnzeige {
  /** Abwehr durch Ausweichen (Akrobatik) */
  ausweichen?: boolean;
  /** „VTD“, „KW“, „GW“ oder „Schaden“ (Ausweichsprung) */
  widerstand: string;
  /** aktueller Widerstand (beim Ausweichsprung 0) */
  wert: number;
  defensivEg: number;
  /** woher die zusätzlichen EG kommen, wenn nicht aus dem Merkmal Defensiv */
  egQuelle?: string;
  bonusBeiGelingen: number;
  bonusJeEg: number;
  quelle: string;
  /** verwendete Fertigkeit (für die Folgen eines verheerenden Ergebnisses, GRW S. 138) */
  fertigkeit?: string;
  /** mit einer Nahkampffertigkeit (Waffe oder Schild): verheerend → Patzertabelle */
  nahkampf?: boolean;
  /** Schadensreduktion bei gelungener Abwehr */
  sr?: { name: string; wert: number; quelle: string };
  /** Dauer der Reaktion in Ticks und woher sie kommt (Paket, Meisterschaft) */
  ticks?: { wert: number; quelle: string; /** Zustände (Benommen), kommen nach der Grenze für herausragend dazu */ zusatz?: number };
}
