/** Angriffsfenster für eine Waffe des Helden öffnen: eine Stelle für den Reiter Kampf & Magie, die Handlungsliste und das Spielbrett */
import { useContext } from 'react';
import { CharacterContext } from '../../context/CharacterContext';
import { usePlaySession } from '../../context/PlaySessionContext';
import { mindestFehlbetrag, waffeImPaket, waffenlosImPaket } from '../../regelwerk/ausruestung';
import { aktiverKatalog } from '../../regelwerk/bruecke';
import { falscheHandAufschlag, istZweihaendig } from '../../regelwerk/kampflage';
import type { InventoryItem } from '../../types';
import type { AttackTargetConfig } from './AttackModal';

export type Angriffsvorgabe = AttackTargetConfig['vorgabe'];
const fertigkeitVon = (w: InventoryItem) => w.weaponSkill || 'Klingenwaffen';

export function useAngreifen() {
  const held = useContext(CharacterContext), session = usePlaySession(), k = aktiverKatalog();
  /** WGS-Aufschlag mit der falschen Hand oder als zweite Waffe (GRW S. 171) */
  const aufschlag = (w: InventoryItem): number => (w.falscheHand && !istZweihaendig(w.attributes, k) ? falscheHandAufschlag(held?.state?.masteries, fertigkeitVon(w), k)?.wgs ?? 0 : 0);
  return {
    aufschlag,
    /** Waffengeschwindigkeit, wie das Fenster sie bekommt: mit falscher Hand und fehlenden Mindestattributen (GRW S. 171, 186) */
    wgs: (w: InventoryItem): number => (Number(w.wgs) || 7) + aufschlag(w) + mindestFehlbetrag(waffeImPaket(w)?.mindestattribute, held?.calc?.currentAttributes as unknown as Record<string, number>),
    waffenlosWgs: Number(waffenlosImPaket(k)?.wgs) || null,
    mitWaffe: (w: InventoryItem, vorgabe?: Angriffsvorgabe) => { const n = aufschlag(w); session.openRollForWeapon(w.name, fertigkeitVon(w), 0, n ? { ...w, wgs: (Number(w.wgs) || 7) + n } : w, vorgabe); },
    waffenlos: (vorgabe?: Angriffsvorgabe) => { const w = waffenlosImPaket(k); session.openRollForWeapon('Waffenlos', 'Handgemenge', 0, { id: 'waffenlos', damage: w?.damage || '', wgs: Number(w?.wgs) || undefined, attributes: w?.attributes ?? '' }, vorgabe); },
  };
}
