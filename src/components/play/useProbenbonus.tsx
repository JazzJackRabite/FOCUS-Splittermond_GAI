/**
 * Splittergabe Probenbonus (GRW S. 81) im Angriffs- und Zauberdialog: Wert aus dem Paket; mit Resonanz verstärkt ein
 * Gefährte sie mit einem eigenen Splitterpunkt (Wert aus dem Paket, GRW S. 82). Liefert den Wert und den Schalter dafür.
 */
import React, { useContext, useState } from 'react';
import { Wahlknopf } from '../../fundament';
import { CharacterContext } from '../../context/CharacterContext';
import { resonanzFuer } from '../../regelwerk/resonanz';
import { splittergabe } from '../../regelwerk/schadenUndHeilung';

export function useProbenbonus(held = true, gesperrt = false): { punkte: number; mitResonanz: boolean; schalter: React.ReactNode } {
  const ctx = useContext(CharacterContext);
  const res = held ? resonanzFuer(ctx?.calc?.heldengrad?.nr ?? 1) : null;
  const basis = splittergabe('Probenbonus')?.punkte ?? 0;
  const [mitResonanz, setMitResonanz] = useState(false);
  const punkte = mitResonanz && res ? res.verstaerkung.probenbonus : basis;
  const schalter = res && !gesperrt ? (
    <Wahlknopf gewaehlt={mitResonanz} className="text-xs" data-testid="sp-resonanz" onClick={() => setMitResonanz((x) => !x)}
      title={`Ein Gefährte verstärkt die Splittergabe mit einem eigenen Splitterpunkt (Resonanz, ${res.quelle})`}>
      Resonanz: +{res.verstaerkung.probenbonus}
    </Wahlknopf>
  ) : null;
  return { punkte, mitResonanz, schalter };
}
