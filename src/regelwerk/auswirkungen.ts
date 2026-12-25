/**
 * Auswirkungen der allgemeinen Fertigkeiten je Ergebnis (GRW S. 106–139): Text aus dem Paket (`auswirkungen`) und feste Folgen
 * (`auswirkungen_strukturiert`, Datenseite Werkzeuge/regelpakete/auswirkungen_folgen.json mit Belegsätzen).
 */
import type { Katalog } from './katalog';
import { aktiverKatalog, norm } from './bruecke';
import { grwFertigkeiten } from './grwListen';
import { quelleText } from './relikte';
import { probenregeln } from './proben';
import { istVerheerend } from './patzer';

export type ErgebnisStufe = 'Verheerend' | 'Misslungen' | 'Knapp misslungen' | 'Gelungen' | 'Herausragend';

export interface AuswirkungsFolge {
  art: 'schaden' | 'zustand' | 'folgeprobe' | 'wiederholung' | 'bonus' | 'gilt_als_gelungen' | 'fortschritt' | 'ergebnis' | 'scheitern';
  wert?: number; wuerfel?: string; je_negativem_eg?: number; schadensart?: 'echt' | 'betaeubung';
  /** fortschritt/ergebnis (Abläufe einzelner Anwendungen): Grundwert, je EG (bei ergebnis je `je_eg_schritt` EG), Höchstwert, Einheit, Text */
  je_eg?: number; basis?: number; je_eg_schritt?: number; max?: number; einheit?: string; text?: string;
  /** Faktor auf das ganze Ergebnis durch eine Meisterschaft (Publikumsliebling ×2, Effizienter Jäger ×1,5) */
  faktor?: number;
  /** Zustand durch Reisen: baut sich nur über Tage der Rast ab (GRW S. 151) */
  rast_tage?: boolean;
  /** Wert mit dem Aufwandsfaktor der Anwendung (Darbietung: einfache Aufführung halbiert, komplexe verdoppelt) */
  mit_aufwand?: boolean;
  /** Werte durch eine Meisterschaft ersetzbar (Schwarzmarkt) */
  meisterschaft_ersatz?: boolean;
  /** Ergebnis „alles“ (Investition verheerend: ganz verloren) */
  alles?: boolean;
  /** Ergebnis gilt für den nächsten Initiativwurf (Hinterhalt nicht bemerkt, GRW S. 158) */
  ueberrascht?: boolean;
  zustand?: string; stufe?: number;
  fertigkeit?: string; schwierigkeit?: number; einmalig?: boolean; bei_erfolg_gelungen?: boolean;
  malus?: number; kumulativ?: boolean; warten_ticks?: number;
  dauer?: 'einmalig' | 'naechste' | 'szene' | 'stunde' | 'tag' | '24h' | 'bis_aufgehoben';
  fertigkeiten?: string[];
  bedingung?: string; beleg: string;
}

/** Folge mit aufgelösten Namen (Fertigkeiten, Zustände) für die Anzeige */
export interface Folge extends AuswirkungsFolge {
  /** Fertigkeit der Folgeprobe (Name) */
  folgeFertigkeit?: string;
  /** Fertigkeiten des Bonus (Namen); leer = eine passende Probe nach Wahl */
  bonusFertigkeiten?: string[];
  /** Zustand (Name) oder 'liegend' */
  zustandName?: string;
}

/** Einstufung des Ergebnisses einer einfachen Probe */
export function ergebnisStufe(differenz: number, eg: number, patzer: boolean): ErgebnisStufe {
  if (differenz >= 0 && !patzer) return eg >= (probenregeln().stufen[0]?.egMin ?? Infinity) ? 'Herausragend' : 'Gelungen';
  if (istVerheerend(eg, patzer)) return 'Verheerend';
  return eg === 0 ? 'Knapp misslungen' : 'Misslungen';
}

/** Auswirkung einer Fertigkeit für eine Ergebnisstufe: Text, Folgen, Fundstelle; null ohne Paket oder Kasten */
export function auswirkung(fertigkeit: string, stufe: ErgebnisStufe, k: Katalog | null = aktiverKatalog()): { text: string; folgen: Folge[]; quelle: string } | null {
  if (!k) return null;
  const e = k.nachTyp('fertigkeit').find((x) => norm(x.name) === norm(fertigkeit));
  const texte = e?.daten.auswirkungen as Record<string, string> | undefined;
  if (!e || !texte?.[stufe]) return null;
  const roh = ((e.daten.auswirkungen_strukturiert as Record<string, AuswirkungsFolge[]> | undefined)?.[stufe]) ?? [];
  return { text: texte[stufe], folgen: folgenAufloesen(k, fertigkeit, roh), quelle: quelleText(k, e) };
}

/** Folgen mit Namen in der Schreibweise des Editors („Geschichte & Mythen“) */
export function folgenAufloesen(k: Katalog, fertigkeit: string, roh: AuswirkungsFolge[]): Folge[] {
  const alle = Object.values(grwFertigkeiten(k)).flat();
  const anzeige = (n: string | undefined) => (n ? alle.find((x) => norm(x) === norm(n)) ?? n : undefined);
  const name = (id?: string) => (id === 'gleich' ? fertigkeit : id && id.includes(':') ? anzeige(k.get(id)?.name) : undefined);
  return roh.map((f) => ({
    ...f,
    folgeFertigkeit: f.fertigkeit ? name(f.fertigkeit) : undefined,
    bonusFertigkeiten: f.fertigkeiten ? f.fertigkeiten.filter((x) => x !== 'alle').map((x) => name(x)).filter((x): x is string => !!x) : undefined,
    zustandName: f.zustand ? (f.zustand.includes(':') ? k.get(f.zustand)?.name : f.zustand) : undefined,
  }));
}

/** Betrag einer Folge mit „je negativem Erfolgsgrad“ */
export function folgeBetrag(f: AuswirkungsFolge, eg: number): number {
  return (f.wert ?? 0) + (f.je_negativem_eg ? f.je_negativem_eg * Math.abs(Math.min(0, eg)) : 0);
}

/** Schwierigkeit einer Folgeprobe (erhöht um die negativen EG, wo vorgesehen) */
export function folgeSchwierigkeit(f: AuswirkungsFolge, eg: number): number {
  return (f.schwierigkeit ?? 0) + (f.je_negativem_eg ? f.je_negativem_eg * Math.abs(Math.min(0, eg)) : 0);
}
