/**
 * Erschaffung abschließen: prüft Vollständigkeit und Regeln, fragt nach und schaltet Steigern und Spielen frei.
 * Beim ersten Abschluss kommt das Startvermögen laut Ressource Vermögen in den Geldbeutel (GRW-Paket, Tabelle der Ressource).
 */
import { toast } from 'react-hot-toast';
import { aktiverKatalog } from '../../regelwerk/bruecke';
import { pruefeErschaffungImEditor } from '../../regelwerk/erschaffungEditor';
import { erschaffungsVermoegen, startvermoegen } from '../../regelwerk/grwListen';
import { anpassungsWirkungen } from '../../regelwerk/systemanpassungen';
import { regelverstoss } from '../../fundament/hausregeln';
import { anzahl } from '../../utils/worte';
import type { CharacterCalculationResult } from '../../utils/characterCalculations';
import type { AppMode, CharacterAction, CharacterState, Money } from '../../types';
import type { ConfirmDialogState } from '../../hooks/useModals';

/** Startvermögen, solange der Geldbeutel unberührt ist (Grundwert 5 Lunare, nichts gekauft, nichts gesteigert); sonst null */
export function startgeld(state: CharacterState, xpSpent: number): { geld: Money; text: string } | null {
  const m = state.money;
  const unberuehrt = !(state.inventory ?? []).length && xpSpent === 0 && (!m || ((m.solare ?? 0) === 0 && (m.lunare ?? 0) === 5 && (m.telare ?? 0) === 0));
  return unberuehrt ? startvermoegen(erschaffungsVermoegen(state.resourcesList ?? [])) : null;
}

export function erschaffungAbschliessen(o: {
  state: CharacterState; calc: Pick<CharacterCalculationResult, 'creationMissing' | 'xpSpent'>; ziel: AppMode;
  dispatch: (a: CharacterAction) => void; frage: (d: ConfirmDialogState | null) => void;
}): void {
  const { state, calc, ziel, dispatch, frage } = o;
  if (calc.creationMissing.length) {
    toast.error(`Noch nicht vollständig: ${calc.creationMissing.join(', ')}.`, { duration: 7000 });
    return;
  }
  // Regelprüfung der Erschaffung (GRW S. 22–30): offene Fehler sperren den Abschluss (mit Hausregeln nur Warnung)
  const offen = (pruefeErschaffungImEditor(state)?.befunde ?? []).filter((b) => b[0] === 'fehler');
  if (offen.length && regelverstoss(`Die Regelprüfung der Erschaffung meldet noch ${anzahl(offen.length, 'Punkt', 'Punkte')}, z. B.: ${offen[0][1]}`)) return;
  const start = startgeld(state, calc.xpSpent);
  const ohneMondzeichen = !state.moonSign && !anpassungsWirkungen(aktiverKatalog()).ohne_mondzeichen;
  frage({
    title: 'Charaktererschaffung abschließen?',
    jaText: 'Abschließen',
    message: [
      ohneMondzeichen ? 'Es ist noch kein Mondzeichen gewählt.' : '',
      'Danach kannst du deinen Charakter steigern und spielen. Zurück zur Erschaffung geht jederzeit.',
      start ? `In den Geldbeutel kommt das Startvermögen: ${start.text}.` : '',
    ].filter(Boolean).join(' '),
    onConfirm: () => {
      if (start) dispatch({ type: 'SET_MONEY', payload: start.geld });
      dispatch({ type: 'SET_CREATION_FINALIZED', payload: true });
      dispatch({ type: 'SET_MODE', payload: ziel });
      frage(null);
      toast.success('Charaktererschaffung abgeschlossen! Steigerung und Spielen freigeschaltet.');
    },
  });
}
