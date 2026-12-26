import { useEffect, useRef } from 'react';
import { toast } from 'react-hot-toast';
import { useRegelwerk } from './RegelwerkContext';
import { namenAbgleichen } from './ids';
import { listenAuffrischen } from '../utils/gameResourceManager';
import type { Katalog } from './katalog';
import type { CharacterAction, CharacterState } from '../types';

/**
 * Hält Kennungen und Namen des Charakters zu den geladenen Regelpaketen passend: gleich nach jeder Wahl, nach dem Laden eines
 * Charakters und wenn sich die Pakete ändern. Dann werden auch die mitgespeicherten Texte und Werte (Kosten, Dauer …) erneuert.
 */
export function useNamensAbgleich(state: CharacterState, dispatch: React.Dispatch<CharacterAction>): void {
  const { katalog } = useRegelwerk();
  const aufgefrischt = useRef<Katalog | null>(null);
  useEffect(() => {
    if (!katalog) return;
    const { aenderung, umbenannt } = namenAbgleichen(katalog, state);
    let neu: Partial<CharacterState> = aenderung;
    if (aufgefrischt.current !== katalog) {
      aufgefrischt.current = katalog;
      neu = { ...aenderung, ...listenAuffrischen({ ...state, ...aenderung }) };
    }
    if (Object.keys(neu).length) dispatch({ type: 'REGEL_NAMEN_ABGLEICHEN', payload: neu });
    if (umbenannt.length) toast.success(`Nach den Regelpaketen aktualisiert: ${umbenannt.map(u => `„${u.alt}“ → „${u.neu}“`).join(', ')}`, { duration: 8000, id: 'namensabgleich' });
    // nur die Teile, in denen Kennungen stehen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [katalog, state.regelIds, state.strengthsList, state.weaknessesList, state.resourcesList, state.masteries, state.spellsList, state.inventory,
    state.playState.channeledSpells, state.playState.conditions, state.begleiter, state.relikte, state.erschaffung]);
}
