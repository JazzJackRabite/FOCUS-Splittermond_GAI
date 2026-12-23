/** Kleine Texthilfen der Oberfläche. */

/** „1 Zustand“ / „2 Zustände“ statt „2 Zustand/Zustände“ */
export const anzahl = (n: number, einzahl: string, mehrzahl: string): string => `${n} ${Math.abs(n) === 1 ? einzahl : mehrzahl}`;

/** Kürzel eines Attributs zum Anzeigen: gespeichert wird STA, im Regelwerk heißt es STÄ */
export const attributKuerzel = (a: string): string => (a === 'STA' ? 'STÄ' : a);
