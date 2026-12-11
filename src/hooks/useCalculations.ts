import { useMemo } from 'react';
import type { CharacterState } from '../types';
import { mitTiergestalt } from '../regelwerk/tiergestalt';
import { calculateCharacter, type CharacterCalculationResult } from '../utils/characterCalculations';
import { useRegelwerk } from '../regelwerk/RegelwerkContext';

export type { CharacterCalculationResult };

/**
 * Hook that computes all derived stats, XP costs, and rules constraints
 * using the central, pure calculateCharacter logic.
 */
export function useCalculations(state: CharacterState): CharacterCalculationResult {
  const { katalog } = useRegelwerk(); // neu rechnen, sobald die Regelpakete geladen oder geändert sind
  // eslint-disable-next-line react-hooks/exhaustive-deps
  // Tiergestalt mit der Optionalregel (GRW S. 218–219): Werte des Tieres im Bogen und in den Würfeldialogen
  return useMemo(() => mitTiergestalt(calculateCharacter(state), state.playState?.tiergestalt), [state, katalog]);
}
