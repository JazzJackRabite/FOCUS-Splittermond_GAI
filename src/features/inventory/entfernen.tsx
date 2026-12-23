/** Gegenstand aus dem Gepäck entfernen: der Hinweis bietet einige Sekunden lang an, ihn zurückzuholen (ein Fehlklick kostet nichts). */
import React from 'react';
import { toast } from 'react-hot-toast';
import { Knopf } from '../../fundament';
import type { CharacterAction, InventoryItem } from '../../types';

export function gegenstandEntfernen(dispatch: (a: CharacterAction) => void, item: InventoryItem): void {
  dispatch({ type: 'REMOVE_INVENTORY_ITEM', payload: { id: item.id } });
  toast.success((t: { id: string }) => (
    <span className="flex flex-wrap items-center gap-2">
      <span>„{item.name}“ entfernt</span>
      <Knopf eng className="text-xs" onClick={() => { dispatch({ type: 'ADD_INVENTORY_ITEM', payload: item }); toast.dismiss(t.id); }}>Zurückholen</Knopf>
    </span>
  ), { duration: 8000 });
}
