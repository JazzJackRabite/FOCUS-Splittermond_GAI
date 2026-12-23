/** Heiltränke im Gepäck des Helden für den Heildialog (Held und Begleiter): Vorrat, selbst gebraute Tränke, Verbrauch beim Benutzen. */
import { useMemo } from 'react';
import { toast } from 'react-hot-toast';
import { useCharacter } from '../../context/CharacterContext';
import { usePlaySessionOptional } from '../../context/PlaySessionContext';
import { eigeneHeiltraenke, heiltraenke, type Heiltrank } from '../../regelwerk/schadenUndHeilung';
import type { InventoryItem } from '../../types';

const passt = (i: InventoryItem, t: Heiltrank) => (`gepaeck:${i.id}` === t.id || (i.name === t.name && !i.heilungLp)) && (i.quantity ?? 1) > 0;

export function useGepaeckTraenke(): { eigeneTraenke: Heiltrank[]; vorrat: Record<string, number>; benutze: (trankId: string | undefined) => Heiltrank | undefined;
  /** Anzahl eines Alchemikums im Gepäck (nach Name) */ anzahlVon: (name: string) => number; /** zieht eines ab, falls vorhanden */ nimm: (name: string) => boolean } {
  const { state, dispatch } = useCharacter();
  const spiel = usePlaySessionOptional();
  const inventar = state.inventory;
  const eigeneTraenke = useMemo(() => eigeneHeiltraenke(inventar ?? []), [inventar]);
  const vorrat = useMemo(() => Object.fromEntries([...eigeneTraenke, ...heiltraenke()]
    .map((t) => [t.id, (inventar ?? []).filter((i) => passt(i, t)).reduce((n, i) => n + (i.quantity ?? 1), 0)])), [inventar, eigeneTraenke]);
  /** zieht einen benutzten Trank aus dem Gepäck ab (falls vorhanden) und liefert ihn */
  const benutze = (trankId: string | undefined): Heiltrank | undefined => {
    const trank = trankId ? [...eigeneTraenke, ...heiltraenke()].find((t) => t.id === trankId) : undefined;
    const item = trank ? (inventar ?? []).find((i) => passt(i, trank)) : undefined;
    if (trank && item) {
      const rest = (item.quantity ?? 1) - 1;
      spiel?.gepaeckSichern?.(item, 1);
      dispatch(rest > 0
        ? { type: 'UPDATE_INVENTORY_ITEM', payload: { id: item.id, updates: { quantity: rest } } }
        : { type: 'REMOVE_INVENTORY_ITEM', payload: { id: item.id } });
      toast.success(`${trank.name} benutzt (noch ${rest} im Gepäck)`);
    }
    return trank;
  };
  const imGepaeck = (name: string) => (inventar ?? []).filter((i) => i.type === 'alchemika' && i.name === name && (i.quantity ?? 1) > 0);
  const anzahlVon = (name: string) => imGepaeck(name).reduce((n, i) => n + (i.quantity ?? 1), 0);
  const nimm = (name: string): boolean => {
    const item = imGepaeck(name)[0];
    if (!item) return false;
    const rest = (item.quantity ?? 1) - 1;
    spiel?.gepaeckSichern?.(item, 1);
    dispatch(rest > 0
      ? { type: 'UPDATE_INVENTORY_ITEM', payload: { id: item.id, updates: { quantity: rest } } }
      : { type: 'REMOVE_INVENTORY_ITEM', payload: { id: item.id } });
    toast.success(`${name} benutzt (noch ${anzahlVon(name) - 1} im Gepäck)`);
    return true;
  };
  return { eigeneTraenke, vorrat, benutze, anzahlVon, nimm };
}
