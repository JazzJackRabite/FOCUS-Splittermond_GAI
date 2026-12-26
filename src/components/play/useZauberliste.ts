/** Zauber, die der Held wirken kann: gelernte, aus Relikten im Besitz und aus Strukturgebern */
import { useMemo } from 'react';
import { useCharacter } from '../../context/CharacterContext';
import { useRegelwerk } from '../../regelwerk/RegelwerkContext';
import { bausteineAktiv, reliktZauber, zauberZumWirken } from '../../regelwerk/relikte';
import { artefaktRegeln } from '../../regelwerk/handwerk';
import type { InventoryItem, Spell } from '../../types';

export function useZauberliste() {
  const { state } = useCharacter();
  const { katalog } = useRegelwerk();
  // Zauberverankerungen in Relikten im Besitz (GRW S. 255: Probe auf Arkane Kunde, Relikt in der Hand)
  const ausRelikten = useMemo(
    () => reliktZauber(katalog, state.relikte ?? [], state.inventory ?? [], bausteineAktiv(katalog)),
    [katalog, state.relikte, state.inventory],
  );
  // selbst gefertigte Strukturgeber (Werkstatt, GRW S. 254–255): Probe auf Arkane Kunde, einmalige nach dem Wirken verbraucht
  const ausArtefakten = useMemo(() => {
    const fert = artefaktRegeln(katalog)?.ausloesen ?? '';
    if (!katalog || !fert) return [];
    return (state.inventory ?? []).flatMap((i) => (i.artefakt?.zauber ?? []).map((z) => {
      const sp = zauberZumWirken(katalog, z.id, z.grad, fert, i.name);
      return sp ? { item: i, spell: i.artefakt?.art === 'einmalig' ? { ...sp, verbrauchtNachWirken: i.id } : sp } : null;
    }).filter((x): x is { item: InventoryItem; spell: Spell } => !!x));
  }, [katalog, state.inventory]);
  return { gelernt: state.spellsList ?? [], ausRelikten, ausArtefakten };
}
