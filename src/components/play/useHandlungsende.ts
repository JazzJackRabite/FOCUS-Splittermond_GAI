/**
 * Was eine Handlung des Helden am Ende bewirkt: Atemholen heilt, Aufstehen ändert die Haltung, eine gezogene Waffe ist in der Hand.
 * Mit einer Figur auf dem Rad geschieht das erst nach der Dauer (FigurBewegen.tsx), sonst sofort.
 */
import { useContext } from 'react';
import { CharacterContext } from '../../context/CharacterContext';
import { usePlaySessionOptional } from '../../context/PlaySessionContext';
import type { Wirkung } from '../../features/spielbrett/eigener';
import { atemholen } from '../../regelwerk/kampfhandlungen';
import { generateId } from '../../utils/id';

export interface Handlungsende {
  /** Wirkung in Worten, für Knöpfe und Hinweise; leer, wenn es nichts zu tun gibt */
  text: (w: Wirkung) => string;
  /** ausführen und ins Protokoll schreiben: ein Schritt für „Rückgängig“ */
  anwenden: (w: Wirkung, name: string) => void;
}

export function useHandlungsende(): Handlungsende {
  const held = useContext(CharacterContext), session = usePlaySessionOptional();
  const atem = () => atemholen(held?.calc?.currentAttributes as unknown as Record<string, number> | undefined);
  const gegenstand = (id: string) => (held?.state?.inventory ?? []).find((i) => i.id === id);
  return {
    text: (w) => {
      if (w.art === 'atemholen') { const n = atem()?.menge ?? 0; return `heilt ${n} ${n === 1 ? 'Punkt' : 'Punkte'} Betäubungsschaden`; }
      if (w.art === 'haltung') return w.haltung ? `dann ${w.haltung.toLowerCase()}` : 'dann stehend';
      const g = gegenstand(w.gegenstand);
      return g ? `dann ${g.name} in der Hand` : '';
    },
    anwenden: (w, name) => {
      if (!held || !session) return;
      if (w.art === 'atemholen') {
        const r = atem(); if (!r) return;
        const da = held.state.playState.healthSlots.filter((s) => s.type === 'exhausted').length;
        session.logAndDispatch({ type: 'PLAY_ATEMHOLEN', payload: { menge: r.menge } },
          { category: 'heal', title: name, description: `${r.formel} = ${r.menge} Punkte Betäubungsschaden geheilt (${r.quelle}). Wieder möglich nach einer Verschnaufpause oder Ruhephase.`, badge: { text: `+${held.state.playState.tiergestalt ? r.menge : Math.min(r.menge, da)} LP`, variant: 'success' } });
      } else if (w.art === 'haltung') {
        session.logAndDispatch({ type: 'PLAY_HALTUNG', payload: { haltung: w.haltung, id: generateId() } },
          { category: 'condition', title: name, description: w.haltung ? `Kampfposition ${w.haltung} (GRW S. 170)` : 'steht wieder', badge: { text: w.haltung ?? 'Stehend', variant: w.haltung ? 'warning' : 'success' } });
      } else {
        const g = gegenstand(w.gegenstand); if (!g) return;
        session.logAndDispatch({ type: 'PLAY_FELDER', payload: {} }, { category: 'combat', title: name, description: `${g.name} ist in der Hand` });
        held.dispatch({ type: 'UPDATE_INVENTORY_ITEM', payload: { id: g.id, updates: { equipped: true } } });
      }
    },
  };
}
