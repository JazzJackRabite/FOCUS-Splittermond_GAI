/**
 * Was der Held gerade tun kann: Haltung, gezogene Waffen, Bewegungen mit ihrer Strecke und der Grund, warum eine Handlung nicht geht.
 * Grundlage für die Handlungsliste (Kampfhandlung.tsx) und das Menü der Figur auf dem Spielbrett.
 */
import { useContext, useMemo } from 'react';
import { CharacterContext } from '../../context/CharacterContext';
import { useEigeneFigur } from '../../features/spielbrett/eigener';
import { aktiverKatalog } from '../../regelwerk/bruecke';
import { aufstehenAus, bewegungGesperrt, bewegungsarten, haltungVon, istFreieBewegung, type Bewegungsart } from '../../regelwerk/kampfhandlungen';
import { bewegungZuPferd } from '../../regelwerk/beritten';
import { gswImGelaende } from '../../regelwerk/spieltisch';
import { sonderlagen } from '../../regelwerk/kampflage';
import { gelernteMeisterschaften } from '../../regelwerk/meisterschaftswerte';
import { isMeleeWeapon } from '../../utils/combatRules';
import type { InventoryItem } from '../../types';
import { useKampfwerte } from './useKampfwerte';
import { useTickKontext } from './Ticks';

const REAKTIONEN = new Set(['fallenlassen', 'gelegenheitsangriff', 'aktive_abwehr', 'ausweichsprung', 'umklammerung_loesen']);
const BEWEGUNGEN = new Set(['aufstehen_liegend', 'aufstehen_kniend', 'loesen', 'fallenlassen', 'kriechen', 'laufen', 'sprinten']);

export interface Kampflage {
  haltung: string | null;
  nah: InventoryItem[]; fern: InventoryItem[]; schilde: InventoryItem[];
  bewegungen: Bewegungsart[];
  /** Figur auf dem Rad oder im Abwartefeld */
  imKampf: boolean;
  /** Grund, warum diese Handlung jetzt nicht geht; null: geht. Regelverstöße sind mit Hausregeln erlaubt (`regel`) */
  sperre: (schluessel: string) => { grund: string; regel: boolean } | null;
  /** dasselbe für eine Bewegung, auch aus Meisterschaften */
  bewegungssperre: (b: Bewegungsart) => string | null;
}

export function useKampflage(): Kampflage | null {
  const ctx = useContext(CharacterContext), kx = useTickKontext(), werte = useKampfwerte(), { imKampf, vorbereitung } = useEigeneFigur();
  const state = ctx?.state;
  return useMemo(() => {
    if (!state || !werte) return null;
    const k = aktiverKatalog(), ps = state.playState, inv = state.inventory ?? [], an = inv.filter((i) => i.equipped);
    const waffen = an.filter((i) => i.type === 'weapon'), nah = waffen.filter((w) => isMeleeWeapon(w.weaponSkill || 'Klingenwaffen', w.category));
    const haltung = haltungVon(ps, k), fest = bewegungGesperrt(ps?.conditions, k), ringend = sonderlagen(k).umklammerung?.zustand;
    const ohneReaktion = vorbereitung?.lauf?.ohneReaktion && !vorbereitung.abgebrochen ? vorbereitung.name : null;
    const regel = (grund: string) => ({ grund, regel: true }), leer = (grund: string) => ({ grund, regel: false });
    // im Sattel: Geschwindigkeit des Reittiers, Sprinten mit einer Probe
    const pferd = bewegungZuPferd(ps?.beritten, k);
    const wege = bewegungsarten(pferd ? gswImGelaende(pferd.gsw, ps?.umgebung?.gelaende) : werte.GSW, kx, gelernteMeisterschaften(state, k), inv, k)
      .map((b) => (pferd && b.id === 'sprinten' ? { ...b, hinweise: [pferd.sprinten, ...b.hinweise] } : b));
    const lage: Kampflage = {
      haltung, nah, fern: waffen.filter((w) => !nah.includes(w)), schilde: an.filter((i) => i.type === 'shield'),
      bewegungen: wege, imKampf,
      sperre: (s) => {
        if (fest && BEWEGUNGEN.has(s)) return regel(`${fest}: keine Bewegungshandlungen`);
        if (ohneReaktion && REAKTIONEN.has(s)) return regel(`${ohneReaktion}: bis sie fertig ist, keine Reaktionen`);
        switch (s) {
          case 'aufstehen_liegend': case 'aufstehen_kniend': return aufstehenAus(haltung, k) === s ? null : leer(haltung ? `jetzt ${haltung.toLowerCase()}` : 'du stehst schon');
          case 'fallenlassen': return haltung && aufstehenAus(haltung, k) === 'aufstehen_liegend' ? leer('du liegst schon') : null;
          case 'schildstoss': return lage.schilde.length ? null : leer('kein Schild angelegt');
          case 'bereitmachen': case 'zielen': case 'fernkampfangriff': return lage.fern.length ? null : leer('keine Fernkampfwaffe gezogen');
          case 'umklammerung_befreien': return ps?.conditions?.some((c) => c.key === ringend) ? null : leer(`nur bei ${ringend ?? 'Umklammerung'}`);
          case 'gegenstand_fallenlassen': return waffen.length ? null : leer('keine Waffe in der Hand');
          case 'atemholen': return ps?.atemGeholt ? regel('erst nach einer Verschnaufpause oder Ruhephase wieder') : null;
          default: return null;
        }
      },
      bewegungssperre: (b) => {
        if (fest) return `${fest}: keine Bewegung`;
        if (b.meter <= 0) return 'Geschwindigkeit 0';
        if (ps?.beritten && b.id === 'kriechen') return 'im Sattel';
        // Auslegung: Der Regeltext sagt nur, dass Kriechende liegen und wie lange Aufstehen dauert (GRW S. 159)
        return haltung && b.handlung && b.id !== 'kriechen' && !istFreieBewegung(b.id) ? `${haltung}: erst aufstehen` : null;
      },
    };
    return lage;
  }, [state, werte, kx, imKampf, vorbereitung]);
}
