/**
 * Experimentelle Inhalte (FUNDAMENT.md, Grundsatz 10): unfertige Funktionen, die nur sieht, wer sie einschaltet.
 * Einstellungen → Allgemein: ein Hauptschalter (Standard: aus), darunter je Experiment ein eigener Haken (Standard: aus).
 * Diese Liste ist die einzige Stelle, an der ein Experiment angemeldet wird. Ist es fertig, wird der Eintrag gelöscht
 * und die Funktion gilt für alle; wird es verworfen, geht beides.
 */
import { useSyncExternalStore } from 'react';

export type ExperimentId = 'spielbrett' | 'kartograph';

export interface Experiment { id: ExperimentId; name: string; beschreibung: string; /** Tag, an dem das Experiment begonnen hat */ seit: string }

export const EXPERIMENTE: Experiment[] = [
  {
    id: 'spielbrett',
    name: 'Spielbrett',
    beschreibung: 'Rad der Zeit und Spielfeld für die ganze Runde: Einer hostet, die anderen treten mit einem Code bei. Eigener Reiter ganz rechts, für den Rechner gemacht. Eine Figur kann für deinen Charakter stehen: Dann rücken seine Handlungen sie weiter, und Laufen, Sprinten oder Kriechen ziehst du mit Reichweite und Ticks.',
    seit: '2026-12-23',
  },
  {
    id: 'kartograph',
    name: 'Splittermond Kartograph',
    beschreibung: 'Eigene Karte hochladen, Maßstab einstellen, Strecken messen, Orte und Wege eintragen und mit einem Code gemeinsam nutzen. Weltkugel oben zwischen „Charaktere“ und Einstellungen.',
    seit: '2026-12-23',
  },
];

const SCHLUESSEL = 'fokus_experimente';
interface Stand { an: boolean; aktiv: ExperimentId[] }
const AUS: Stand = { an: false, aktiv: [] };
const hoerer = new Set<() => void>();
let stand: Stand | null = null;

function lesen(): Stand {
  if (!stand) {
    try {
      const x = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? 'null') as Partial<Stand> | null;
      const bekannt = EXPERIMENTE.map((e) => e.id);
      stand = x ? { an: x.an === true, aktiv: Array.isArray(x.aktiv) ? bekannt.filter((id) => x.aktiv!.includes(id)) : [] } : AUS;
    } catch { stand = AUS; }
  }
  return stand;
}

function schreiben(neu: Stand): void {
  stand = neu;
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify(neu)); } catch { /* gilt dann nur bis zum Neuladen */ }
  hoerer.forEach((h) => h());
}

/** Hauptschalter. Beim Ausschalten bleibt die Auswahl der einzelnen Experimente erhalten. */
export const setzeExperimente = (an: boolean): void => schreiben({ ...lesen(), an });
export const setzeExperiment = (id: ExperimentId, an: boolean): void =>
  schreiben({ ...lesen(), aktiv: [...lesen().aktiv.filter((x) => x !== id), ...(an ? [id] : [])] });

/** Läuft das Experiment? Nur, wenn Hauptschalter und eigener Haken gesetzt sind. */
export const experimentAktiv = (id: ExperimentId): boolean => lesen().an && lesen().aktiv.includes(id);

const anmelden = (h: () => void) => { hoerer.add(h); return () => { hoerer.delete(h); }; };
/** Für die Einstellungen: Hauptschalter und gewählte Experimente */
export const useExperimente = (): Stand => useSyncExternalStore(anmelden, lesen, () => AUS);
/** Für Ansichten: läuft dieses Experiment? */
export const useExperiment = (id: ExperimentId): boolean => useSyncExternalStore(anmelden, () => experimentAktiv(id), () => false);
