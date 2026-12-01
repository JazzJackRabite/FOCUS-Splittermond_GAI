import { grwSchwellen } from '../regelwerk/grwListen';

/**
 * Lassen sich die freien Meisterschaften (je erreichter Schwelle eine, für diese oder eine niedrigere Schwelle;
 * GRW S. 92) bei diesem Wert unterbringen? Die Schwellenwerte kommen aus dem Paket; ohne Paket gibt es keine Plätze.
 */
export const validateFreeMasteryAssignment = (
  skillVal: number,
  freeMasteriesTiers: number[],
  schwellen: Record<number, number> = grwSchwellen(),
): boolean => {
  const slots = Object.entries(schwellen)
    .filter(([, punkte]) => typeof punkte === 'number' && punkte > 0 && skillVal >= punkte)
    .map(([schwelle]) => Number(schwelle))
    .sort((a, b) => b - a);
  const needed = [...freeMasteriesTiers].sort((a, b) => b - a);
  for (const mTier of needed) {
    const slotIndex = slots.findIndex((s) => s >= mTier);
    if (slotIndex === -1) return false;
    slots.splice(slotIndex, 1);
  }
  return true;
};
