/** Initiative des Helden mit Zaubern, Zuständen und Wundabzug (kleiner ist besser): im Reiter Spielen und auf dem Spielbrett */
import { useContext, useMemo } from 'react';
import { CharacterContext } from '../../context/CharacterContext';
import { zustaendeFuerAbzuege } from '../../regelwerk/staerkenfelder';
import { mitZustaenden, zustandswerte } from '../../regelwerk/zustandswerte';
import { getActiveSpellModifiers, zauberHoechstbonus } from '../../utils/magicRules';

/** Wundabzüge gelten auch für die Initiative (GRW S. 157, 172); null ohne Helden */
export function useInitiative(): number | null {
  const ctx = useContext(CharacterContext);
  const state = ctx?.state, calc = ctx?.calc;
  return useMemo(() => {
    if (!state || !calc?.derived) return null;
    const ps = state.playState, zauber = getActiveSpellModifiers(ps?.channeledSpells ?? [], zauberHoechstbonus(calc));
    // Blutiges Antlitz, geheime Gabe: ein Gefährte trägt die eigenen Wundabzüge bzw. man trägt die eines Gefährten (GRW S. 83)
    const wunden = (ps?.wundabzugGetragen ? 0 : Math.min(0, (calc.currentWoundPenalty ?? 0) + zauber.woundPenaltyReduction)) + Math.min(0, ps?.wundabzugUebernommen ?? 0);
    return mitZustaenden('INI', calc.derived.INI + zauber.iniBonus, zustandswerte(zustaendeFuerAbzuege(state, ps?.conditions ?? []))) - wunden;
  }, [state, calc]);
}
