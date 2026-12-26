/** Geschwindigkeit und Widerstände des Helden mit Zaubern, Zuständen, Wundabzug, Gelände und Splittergabe: für die Anzeige, die Abwehr und das Spielbrett */
import { useContext, useMemo } from 'react';
import { CharacterContext } from '../../context/CharacterContext';
import { gswImGelaende } from '../../regelwerk/spieltisch';
import { zustaendeFuerAbzuege } from '../../regelwerk/staerkenfelder';
import { mitZustaenden, zustandswerte } from '../../regelwerk/zustandswerte';
import { getActiveSpellModifiers, zauberHoechstbonus } from '../../utils/magicRules';

export interface Kampfwerte { GSW: number; VTD: number; KW: number; GW: number }

/** null ohne Helden */
export function useKampfwerte(): Kampfwerte | null {
  const ctx = useContext(CharacterContext);
  const state = ctx?.state, calc = ctx?.calc;
  return useMemo(() => {
    if (!state || !calc?.derived) return null;
    const ps = state.playState, d = calc.derived, zauber = getActiveSpellModifiers(ps?.channeledSpells ?? [], zauberHoechstbonus(calc));
    const zw = zustandswerte(zustaendeFuerAbzuege(state, ps?.conditions ?? []));
    // Blutiges Antlitz, geheime Gabe: ein Gefährte trägt die eigenen Wundabzüge bzw. man trägt die eines Gefährten (GRW S. 83)
    const wunden = (ps?.wundabzugGetragen ? 0 : Math.min(0, (calc.currentWoundPenalty ?? 0) + zauber.woundPenaltyReduction)) + Math.min(0, ps?.wundabzugUebernommen ?? 0);
    // Splittergabe Widerstand gegen eine Probe (GRW S. 81), solange sie gilt
    const sp = (w: 'VTD' | 'KW' | 'GW') => (ps?.widerstandBonus?.wert === w ? ps.widerstandBonus.punkte : 0);
    return {
      // Wundabzüge senken die Geschwindigkeit (GRW S. 172), Gelände halbiert bzw. drittelt sie (S. 160). Zu- und Abschläge kommen
      // vor dem Halbieren durch Zustände wie Lahm (Kernregel Rundung, GRW S. 11)
      GSW: gswImGelaende(Math.max(0, mitZustaenden('GSW', d.GSW + zauber.gswBonus + wunden, zw)), ps?.umgebung?.gelaende),
      VTD: mitZustaenden('VTD', d.VTD + zauber.vtdBonus, zw) + sp('VTD'),
      GW: mitZustaenden('GW', (d.GW || 0) + zauber.gwBonus, zw) + sp('GW'),
      KW: mitZustaenden('KW', (d.KW || 0) + zauber.kwBonus, zw) + sp('KW'),
    };
  }, [state, calc]);
}
