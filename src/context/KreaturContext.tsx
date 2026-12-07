/** Merkmale der Kreatur, die gerade würfelt (Begleiter): Wurfarten, Licht, Konzentration (regelwerk/kreaturmerkmale.ts) */
import { createContext } from 'react';
import type { KreaturWerte } from '../regelwerk/kreaturmerkmale';

export const KreaturContext = createContext<KreaturWerte | null>(null);
