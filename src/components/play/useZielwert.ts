import { useState } from 'react';

const zahlAus = (text: string): number | null => {
  const n = Number(text);
  return text.trim() !== '' && Number.isInteger(n) && n >= 1 ? n : null;
};

/**
 * Wert, gegen den gewürfelt wird (Verteidigung des Ziels, Schwierigkeit eines Zaubers). Er ist vorgegeben oder man trägt ihn ein; einen
 * Standardwert gibt es nicht. Das Feld darf leer sein, dann ist `fehlt` gesetzt und der Würfelknopf gesperrt.
 * `wert` ist die letzte gültige Zahl: Wer nach dem Wurf das Feld leert, um einen anderen Wert einzutragen, behält bis dahin das Ergebnis.
 */
export function useZielwert(vorgabe?: number) {
  const [text, setText] = useState(vorgabe === undefined ? '' : String(vorgabe));
  const [wert, setWert] = useState<number | null>(vorgabe ?? null);
  const setze = (neu: string) => {
    setText(neu);
    const n = zahlAus(neu);
    if (n !== null) setWert(n);
  };
  return {
    text,
    wert,
    fehlt: zahlAus(text) === null,
    setze,
    /** schrittweise ändern; ohne eingetragenen Wert gibt es nichts zu ändern */
    aendere: (um: number) => { const n = zahlAus(text); if (n !== null) setze(String(Math.max(1, n + um))); },
    /** nach dem Wurf beim Verlassen des Feldes: den letzten gültigen Wert wieder zeigen */
    wiederherstellen: () => { if (wert !== null) setText(String(wert)); },
  };
}
