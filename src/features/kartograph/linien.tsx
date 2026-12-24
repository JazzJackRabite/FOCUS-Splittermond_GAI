/** Kartograph: Aufbau der Signaturen – dieselben Striche für die Karte (OpenLayers) und die Vorschau in den Dialogen (SVG) */
import React from 'react';
import type { FarbId } from '../spielbrett/symbole';
import { STAERKEN, type Linienstil, type Signatur, type Staerke } from './karte';

/** ein Strich; mehrere übereinander ergeben die Signatur. `rand`: dunkle Kontur, damit die Linie auf jeder Karte zu sehen ist */
export interface Strich { rand: boolean; breite: number; folge?: number[]; versatz?: number; rund: boolean }
export const breiteVon = (s: Staerke): number => STAERKEN.find((x) => x.id === s)!.breite;
const KONTUR = 2.6;

export function striche(signatur: Signatur, staerke: Staerke): Strich[] {
  const b = breiteVon(staerke);
  const doppelt = (folge?: number[]): Strich[] => [{ rand: true, breite: b + KONTUR, folge, rund: true }, { rand: false, breite: b, folge, rund: true }];
  switch (signatur) {
    case 'linie': return doppelt();
    case 'gestrichelt': return doppelt([b * 2 + 5, b * 2 + 6]);
    case 'gepunktet': return doppelt([0.1, b * 2 + 3]);
  }
}
/** Länge der Pfeilspitze */
export const pfeillaenge = (s: Staerke): number => breiteVon(s) * 2.6 + 9;
/** Pfeilspitze im Feld 24 × 30, Spitze oben bei (12, 1); so weit reicht die Linie noch hinein */
export const PFEIL = { form: 'M12 1L22.5 28.5 12 23 1.5 28.5z', breite: 24, hoehe: 30, spitze: 1, linie: 0.62 };

/** ausgeschrieben, damit Tailwind die Klassen findet */
const FARBKLASSE: Record<FarbId, string> = { rubin: 'text-figur-rubin', bernstein: 'text-figur-bernstein', smaragd: 'text-figur-smaragd', saphir: 'text-figur-saphir', amethyst: 'text-figur-amethyst' };

/** Vorschau einer Linie auf hellem Grund, wie sie auf den meisten Karten liegt */
export const Linienprobe: React.FC<{ stil: Linienstil; breite?: number; hoehe?: number; className?: string }> = ({ stil, breite = 84, hoehe = 26, className }) => {
  const l = pfeillaenge(stil.staerke), y = hoehe / 2;
  const links = stil.pfeil === 'beide' ? 5 + l * PFEIL.linie : 9, rechts = stil.pfeil === 'ohne' ? breite - 9 : breite - 5 - l * PFEIL.linie;
  const spitze = (x: number, um: 1 | -1) => <path key={um} d={PFEIL.form} transform={`translate(${x} ${y}) rotate(${um * 90}) scale(${l / PFEIL.hoehe}) translate(${-PFEIL.breite / 2} ${-PFEIL.spitze})`} fill="currentColor" className="stroke-seite" strokeWidth={2.2} strokeLinejoin="round" />;
  return (
    <svg width={breite} height={hoehe} viewBox={`0 0 ${breite} ${hoehe}`} aria-hidden="true" className={`shrink-0 rounded-knopf bg-leise ${FARBKLASSE[stil.farbe]} ${className ?? ''}`}>
      {striche(stil.signatur, stil.staerke).map((s, i) => (
        <path key={i} d={`M${links} ${y}H${rechts}`} fill="none" stroke={s.rand ? undefined : 'currentColor'} className={s.rand ? 'stroke-seite' : undefined} strokeWidth={s.breite} strokeLinecap={s.rund ? 'round' : 'butt'} strokeDasharray={s.folge?.join(' ')} strokeDashoffset={s.versatz} />
      ))}
      {stil.pfeil !== 'ohne' && spitze(breite - 5, 1)}
      {stil.pfeil === 'beide' && spitze(5, -1)}
    </svg>
  );
};
