/**
 * Spielbrett: Bewegungshandlung der eigenen Figur, die gerade gezogen wird (Laufen, Sprinten, Kriechen, freie Bewegung).
 *
 * Beim ersten Loslassen rückt die Figur auf dem Spielfeld und auf dem Rad weiter; was von der Strecke übrig ist, lässt sich danach
 * noch ziehen, etwa um eine Ecke. Ohne gewählte Bewegung bleibt Ziehen frei wie zuvor. Nur in diesem Browser: An den Tisch gehen
 * dieselben Züge wie von Hand (`gehen`, `vor`). Regeln und Zahlen: regelwerk/kampfhandlungen.ts.
 */
import { useSyncExternalStore } from 'react';
import type { Bewegungsart } from '../../regelwerk/kampfhandlungen';
import { eigeneFigur, wegLaenge, type Figurenzug } from './eigener';
import { abstand, type Punkt } from './geometrie';

export type Bewegungswahl = Pick<Bewegungsart, 'id' | 'name' | 'meter' | 'ticks' | 'teilstrecken' | 'keineReaktionen' | 'handlung' | 'hinweise'>;
export interface Bewegung {
  nr: number;
  figur: string;
  art: Bewegungswahl;
  /** beginnt dort, wo die Figur stand */
  weg: Punkt[];
  /** der erste Zug: Rückgängig nimmt ihn samt allen weiteren Stücken des Wegs zurück */
  zug: Figurenzug | null;
}

let jetzt: Bewegung | null = null, nr = 0;
const hoerer = new Set<() => void>(), oeffner = new Set<() => void>();
const setze = (b: Bewegung | null) => { if (b !== jetzt) { jetzt = b; hoerer.forEach((h) => h()); } };

/** So viel der Strecke ist noch übrig, auf Zentimeter */
export const rest = (b: Bewegung): number => Math.max(0, Math.round((b.art.meter - wegLaenge(b.weg)) * 100) / 100);
/** Unter 10 cm lohnt kein weiteres Stück */
export const RESTLOS = 0.1;

/** Bewegung wählen und das Spielbrett zeigen; false: Der Held hat dort keine Figur */
export function beginneBewegung(art: Bewegungswahl): boolean {
  const f = eigeneFigur();
  if (!f) return false;
  setze({ nr: ++nr, figur: f.id, art, weg: [{ x: f.x, y: f.y }], zug: null });
  oeffner.forEach((o) => o());
  return true;
}
export const beendeBewegung = (): void => setze(null);
export const setzeWeg = (weg: Punkt[], zug: Figurenzug | null): void => { if (jetzt) setze({ ...jetzt, weg, zug }); };
export const useBewegung = (): Bewegung | null => useSyncExternalStore((h) => { hoerer.add(h); return () => { hoerer.delete(h); }; }, () => jetzt, () => null);

/** Für die App: wechselt zum Reiter Spielbrett, sobald irgendwo eine Bewegung gewählt wird */
export const beiBewegung = (oeffnen: () => void): (() => void) => { oeffner.add(oeffnen); return () => { oeffner.delete(oeffnen); }; };

/** Punkt in dieser Richtung, höchstens so weit entfernt */
export function hoechstens(von: Punkt, nach: Punkt, weit: number): Punkt {
  const d = abstand(von, nach);
  return d <= weit || !d ? nach : { x: von.x + ((nach.x - von.x) * weit) / d, y: von.y + ((nach.y - von.y) * weit) / d };
}
