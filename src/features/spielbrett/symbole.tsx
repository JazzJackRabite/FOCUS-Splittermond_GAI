/**
 * Spielbrett: Symbole und Farben der Figuren.
 * Alle Symbole sind eigene Zeichnungen im selben Stil: Feld 24 × 24, volle Flächen in einer Farbe, Aussparungen in der
 * Farbe der Scheibe (Klasse des umgebenden Elements setzt `color`, die Aussparung kommt über `aus`).
 */
import React from 'react';

export type FarbId = 'rubin' | 'bernstein' | 'smaragd' | 'saphir' | 'amethyst';

/** Die fünf Figurenfarben (Werte in fundament.css); Klassen ausgeschrieben, damit Tailwind sie findet */
export const FARBEN: { id: FarbId; name: string; flaeche: string; grund: string }[] = [
  { id: 'rubin', name: 'Rubin', flaeche: 'fill-figur-rubin', grund: 'bg-figur-rubin' },
  { id: 'bernstein', name: 'Bernstein', flaeche: 'fill-figur-bernstein', grund: 'bg-figur-bernstein' },
  { id: 'smaragd', name: 'Smaragd', flaeche: 'fill-figur-smaragd', grund: 'bg-figur-smaragd' },
  { id: 'saphir', name: 'Saphir', flaeche: 'fill-figur-saphir', grund: 'bg-figur-saphir' },
  { id: 'amethyst', name: 'Amethyst', flaeche: 'fill-figur-amethyst', grund: 'bg-figur-amethyst' },
];

type Zeichnung = (aus: string) => React.ReactNode;
interface Symbol { name: string; gruppe: 'held' | 'monster'; bild: Zeichnung }

/** Linie in Zeichenfarbe */
const L = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const ZEICHNUNGEN = {
  // ---------------------------------------------------------------- Heldinnen und Helden
  krieger: { name: 'Krieger', gruppe: 'held', bild: () => (<>
    <path d="M12 1l3 3.7V14H9V4.7z" />
    <path d="M5.2 14h13.6v2.7H5.2zM10.6 16.7h2.8v3.2h-2.8z" /><circle cx="12" cy="21" r="2" />
  </>) },
  waechter: { name: 'Schildträger', gruppe: 'held', bild: (aus) => (<>
    <path d="M12 2l8.5 2.8v6.4c0 5.2-3.3 8.8-8.5 10.8-5.2-2-8.5-5.6-8.5-10.8V4.8z" />
    <path className={aus} d="M12 6.3l5 3.6v2.9l-5-3.6-5 3.6V9.9zM12 11.8l4.3 3.1c-.5 1-1.2 1.9-2 2.7L12 15.9l-2.3 1.7c-.8-.8-1.5-1.7-2-2.7z" />
  </>) },
  axt: { name: 'Axtkämpfer', gruppe: 'held', bild: () => (<>
    <path d="M10.9 3.2h2.2v18.6h-2.2z" />
    <path d="M13.9 5.2c2-.2 3.8-1.2 5-2.9 2.6 3.9 2.6 8.3 0 12.2-1.2-1.7-3-2.7-5-2.9z" />
    <path d="M10.1 5.2c-2-.2-3.8-1.2-5-2.9-2.6 3.9-2.6 8.3 0 12.2 1.2-1.7 3-2.7 5-2.9z" />
  </>) },
  waldlaeufer: { name: 'Waldläufer', gruppe: 'held', bild: () => (<>
    <path {...L} strokeWidth={2.5} d="M7.5 2.5C16.5 3.5 20.5 7.5 21.5 16.5" />
    <path {...L} strokeWidth={1.2} d="M7.5 2.5L6.8 17.2L21.5 16.5" />
    <path {...L} strokeWidth={1.7} d="M3.8 20.2L18.5 5.5" /><path d="M22 2l-1.7 6-4.3-4.3z" />
    <path d="M1.5 19.2l3.3-1 1 1-1 3.3-1.5-1.3z" />
  </>) },
  dieb: { name: 'Dieb', gruppe: 'held', bild: (aus) => (<>
    <path d="M12 1.8c5.2 2.6 8.2 7.2 8.2 12.4 0 3-.7 5.6-2 7.8H5.8c-1.3-2.2-2-4.8-2-7.8C3.8 9 6.8 4.4 12 1.8z" />
    <path className={aus} d="M12 8c3.2 1.5 5 3.9 5 6.8 0 2-.5 3.7-1.5 5.2h-7C7.5 18.5 7 16.8 7 14.8 7 11.9 8.8 9.5 12 8z" />
    <path d="M8.3 13.6l3 1.3c-.2 1.1-.8 1.7-1.6 1.7-.9 0-1.5-1.2-1.4-3zM15.7 13.6l-3 1.3c.2 1.1.8 1.7 1.6 1.7.9 0 1.5-1.2 1.4-3z" />
  </>) },
  magier: { name: 'Magier', gruppe: 'held', bild: (aus) => (<>
    <path d="M14.5 1.8c-3.7 1-6.5 5.7-8 14.2h11c-.8-4-1.7-7-2.9-9.2l2.9.6c-.6-2.3-1.6-4.2-3-5.6z" />
    <path d="M12 17c5.5 0 10 1 10 2.5S17.5 22 12 22 2 21 2 19.5 6.5 17 12 17z" />
    <path className={aus} d="M11.7 8.6l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z" />
  </>) },
  flamme: { name: 'Feuermagier', gruppe: 'held', bild: (aus) => (<>
    <path d="M12.5 1.5c.8 4 6.9 6.3 6.9 13 0 4.5-3.2 7.7-7.4 7.7s-7.4-3.1-7.4-7.4c0-3.1 1.5-5.3 3.2-7 .2 1.8.8 3 1.9 3.6C9.5 7.5 10.3 4 12.5 1.5z" />
    <path className={aus} d="M12.3 12.2c.5 1.9 2.9 2.7 2.9 5.2 0 1.8-1.4 3-3.2 3s-3.2-1.2-3.2-3c0-2.2 2.3-3 3.5-5.2z" />
  </>) },
  priester: { name: 'Geweihter', gruppe: 'held', bild: () => (<>
    <circle cx="12" cy="12" r="4.6" />
    {[0, 45, 90, 135, 180, 225, 270, 315].map((w) => <path key={w} transform={`rotate(${w} 12 12)`} d="M12 1.5l1.7 4.7h-3.4z" />)}
  </>) },
  heiler: { name: 'Heiler', gruppe: 'held', bild: (aus) => (<>
    <path d="M12 21.5C5.5 16.5 2.2 12.9 2.2 8.7c0-3.1 2.3-5.4 5.2-5.4 1.9 0 3.6 1 4.6 2.6 1-1.6 2.7-2.6 4.6-2.6 2.9 0 5.2 2.3 5.2 5.4 0 4.2-3.3 7.8-9.8 12.8z" />
    <path className={aus} d="M10.9 8h2.2v2.6h2.6v2.2h-2.6v2.6h-2.2v-2.6H8.3v-2.2h2.6z" />
  </>) },
  barde: { name: 'Barde', gruppe: 'held', bild: () => (<>
    <path {...L} strokeWidth={2.6} d="M6 3c-3.4 3.3-3.2 8.2-.4 11.2 1.7 1.8 3 2.8 3 5.3M18 3c3.4 3.3 3.2 8.2.4 11.2-1.7 1.8-3 2.8-3 5.3" />
    <path {...L} d="M5 6.5h14" /><path d="M7.2 18.5h9.6V22H7.2z" />
    <path {...L} strokeWidth={1.3} d="M9.2 7v11.5M12 7v11.5M14.8 7v11.5" />
  </>) },
  druide: { name: 'Druide', gruppe: 'held', bild: (aus) => (<>
    <path d="M20.8 2.5C10 2.5 3.6 7 3.6 14c0 1.6.4 3 1.1 4.1l-2.5 2.7 1.6 1.5 2.6-2.7C7.6 20.4 9 20.8 10.6 20.8 17.6 20.8 21.5 13.5 20.8 2.5z" />
    <path className={aus} d="M6.4 18.4l-1-1 4.3-4.7-.2-4.2 1.7-.5.1 3 3.4-3.6 1 1-3.2 3.7 3.2-.2-.3 1.7-4.5.2z" />
  </>) },
  alchemist: { name: 'Alchemist', gruppe: 'held', bild: (aus) => (<>
    <path d="M8 1.8h8v2.3h-1.3v5l5.7 9.8c.9 1.6-.1 3.3-1.9 3.3h-13c-1.8 0-2.8-1.7-1.9-3.3l5.7-9.8v-5H8z" />
    <path className={aus} d="M11.1 4.1h1.8v5.5l2.2 3.9H8.9l2.2-3.9z" />
    <circle className={aus} cx="10" cy="17.5" r="1.3" /><circle className={aus} cx="14" cy="18.7" r=".9" />
  </>) },
  gelehrter: { name: 'Gelehrter', gruppe: 'held', bild: () => (<>
    <path d="M11.2 5.6C8.8 3.9 5.6 3.3 1.8 3.7v14.5c3.8-.4 7 .2 9.4 1.9zM12.8 5.6c2.4-1.7 5.6-2.3 9.4-1.9v14.5c-3.8-.4-7 .2-9.4 1.9z" />
  </>) },
  tierfuehrer: { name: 'Tierführer', gruppe: 'held', bild: () => (<>
    <path d="M12 11.2c3.2 0 6.3 3.7 6.3 7 0 2-1.4 3.2-3.1 3.2-1.3 0-2-.6-3.2-.6s-1.9.6-3.2.6c-1.7 0-3.1-1.2-3.1-3.2 0-3.3 3.1-7 6.3-7z" />
    <ellipse cx="8.7" cy="6" rx="2.1" ry="3" transform="rotate(-8 8.7 6)" /><ellipse cx="15.3" cy="6" rx="2.1" ry="3" transform="rotate(8 15.3 6)" />
    <ellipse cx="4" cy="11.3" rx="1.9" ry="2.7" transform="rotate(-24 4 11.3)" /><ellipse cx="20" cy="11.3" rx="1.9" ry="2.7" transform="rotate(24 20 11.3)" />
  </>) },
  schmied: { name: 'Handwerker', gruppe: 'held', bild: () => (<>
    <path d="M10.8 9.5h2.4V22h-2.4z" /><path d="M4 3.2h12.5c2.4 0 4.2 1.7 4.7 4.6h-4.7v2.7H4z" />
  </>) },
  anfuehrer: { name: 'Adliger', gruppe: 'held', bild: (aus) => (<>
    <path d="M2.5 6.5l4.8 4.4L12 3.5l4.7 7.4 4.8-4.4-1.9 13.2H4.4z" />
    <path className={aus} d="M5.7 15.8h12.6l-.2 1.5H5.9z" />
    <circle cx="2.7" cy="5.6" r="1.5" /><circle cx="12" cy="3" r="1.5" /><circle cx="21.3" cy="5.6" r="1.5" />
  </>) },
  // ---------------------------------------------------------------- Monster
  drache: { name: 'Drache', gruppe: 'monster', bild: (aus) => (<>
    <path d="M22.3 14.2l-5.2-4.6-2.6-1.2C13.8 5 11.3 2.7 6.5 1.8c1.2 1.3 1.9 2.6 2.1 3.9C6.7 4.9 4.7 4.7 2.3 5.2c1.7.7 2.9 1.7 3.5 3-1.4.1-2.9.7-4.4 2 1.6 0 2.9.4 3.7 1.2-1.1.7-2.1 1.9-2.8 3.7 1.3-.6 2.4-.7 3.3-.4C5.2 16.5 5.1 19 5.9 22h9.6c-1.6-1.3-2.6-2.7-2.9-4.3l6 1.1 1.3-1.7 1.6-.1z" />
    <path className={aus} d="M11.8 10.5l4 1.5c-.6 1.1-1.5 1.5-2.5 1.2-1-.3-1.5-1.2-1.5-2.7zM13.6 16.3l6.3-.6-.5 1.1-1.3-.1-.7.9-.9-1-1 .7-.8-.9z" />
  </>) },
  wolf: { name: 'Wolf', gruppe: 'monster', bild: (aus) => (<>
    <path d="M3.2 1.8l5.6 4.4h6.4l5.6-4.4.7 9.7-3.9 5.7-3.7 4.9h-3.8l-3.7-4.9-3.9-5.7z" />
    <path className={aus} d="M6.4 11l4 1.8-.7 1.5-2.5-.6zM17.6 11l-4 1.8.7 1.5 2.5-.6zM10.2 18h3.6L12 20.3z" />
  </>) },
  schaedel: { name: 'Untoter', gruppe: 'monster', bild: (aus) => (<>
    <path d="M12 2c5.3 0 9.2 3.7 9.2 8.6 0 2.9-1.3 5.1-3.5 6.5V20c0 1.1-.8 2-1.9 2H8.2c-1.1 0-1.9-.9-1.9-2v-2.9c-2.2-1.4-3.5-3.6-3.5-6.5C2.8 5.7 6.7 2 12 2z" />
    <circle className={aus} cx="8.2" cy="11" r="2.5" /><circle className={aus} cx="15.8" cy="11" r="2.5" />
    <path className={aus} d="M12 13.5l1.4 2.7h-2.8zM9.3 18.4h1.3V22H9.3zM13.4 18.4h1.3V22h-1.3z" />
  </>) },
  geist: { name: 'Geist', gruppe: 'monster', bild: (aus) => (<>
    <path d="M12 1.8c4.6 0 7.7 3.4 7.7 8.2v12l-2.9-2.3-2.4 2.3-2.4-2.3L9.6 22l-2.4-2.3L4.3 22V10c0-4.8 3.1-8.2 7.7-8.2z" />
    <ellipse className={aus} cx="9.2" cy="9.7" rx="1.6" ry="2.2" /><ellipse className={aus} cx="14.8" cy="9.7" rx="1.6" ry="2.2" />
    <ellipse className={aus} cx="12" cy="14.7" rx="1.5" ry="1.8" />
  </>) },
  spinne: { name: 'Spinne', gruppe: 'monster', bild: () => (<>
    <ellipse cx="12" cy="15.3" rx="4.2" ry="5" /><circle cx="12" cy="8.3" r="2.9" />
    <path {...L} strokeWidth={1.7} d="M9.7 9L6.3 7.3 5.2 2.5M14.3 9l3.4-1.7 1.1-4.8M9 11.5l-5-1.2-2.2 3M15 11.5l5-1.2 2.2 3M8.5 14.5l-4.3.8-2 4M15.5 14.5l4.3.8 2 4M9.3 18l-2.5 1.3-.6 3M14.7 18l2.5 1.3.6 3" />
  </>) },
  schlange: { name: 'Schlange', gruppe: 'monster', bild: (aus) => (<>
    <path {...L} strokeWidth={3.8} d="M14.5 6.5c-4.8-1.3-9.3.2-9.3 3.3 0 4.3 13.3 1.8 13.3 6.3 0 3.4-7.2 4.6-14.3 3" />
    <path d="M12.5 3.3c3.7-1.5 7.8-.6 9.7 2.6-1.6 3-5.4 4.6-9.2 3.9z" /><circle className={aus} cx="17" cy="5.3" r="1" />
  </>) },
  daemon: { name: 'Dämon', gruppe: 'monster', bild: (aus) => (<>
    <path d="M2 1.5c.3 3 1.6 5 4 6C4.9 9 4.3 10.7 4.3 12.5c0 4.2 3.3 7.5 7.7 10 4.4-2.5 7.7-5.8 7.7-10 0-1.8-.6-3.5-1.7-5 2.4-1 3.7-3 4-6-1.9 2-4 3-6.3 3.3C14.6 4.3 13.3 4 12 4s-2.6.3-3.7.8C6 4.5 3.9 3.5 2 1.5z" />
    <path className={aus} d="M6.8 10.3l4.2 2.2c-.5 1.3-1.4 1.9-2.4 1.7-1.2-.3-1.8-1.7-1.8-3.9zM17.2 10.3L13 12.5c.5 1.3 1.4 1.9 2.4 1.7 1.2-.3 1.8-1.7 1.8-3.9zM8.7 16.5h6.6L12 18.7z" />
  </>) },
  golem: { name: 'Steinwesen', gruppe: 'monster', bild: (aus) => (<>
    <path d="M8.8 1.5l5.8-.3 2.2 2.6-.9 3.4H8.3L7 4.2zM5.3 7.9l13.2.2 2 4-2.7 4.7-5.7 1.1-5.9-1.2-2.7-4.9zM2.7 8.5l1 3.7-.3 5.1-2.4-1L.5 11zM21.3 8.7l2.2 2.7-.6 5-2.3 1.1.1-5zM6.1 17.5l5 1-.2 3.9H4.7zM18 17.5l-5 1 .2 3.9h6.2z" />
    <path className={aus} d="M9.2 3.7l1.9.3-.2 1.2-1.5-.2zM14.6 3.7l-1.9.3.2 1.2 1.5-.2zM11.3 9.4l1.7.2-.8 2.2 1.5.4-2.6 3.7.6-2.9-1.5-.3z" />
  </>) },
  krake: { name: 'Krake', gruppe: 'monster', bild: (aus) => (<>
    <path d="M12 1.8c4.2 0 6.9 2.9 6.9 6.9 0 2.3-.9 4-2.3 5.3H7.4C6 12.7 5.1 11 5.1 8.7c0-4 2.7-6.9 6.9-6.9z" />
    <path {...L} strokeWidth={2.3} d="M7.8 13c0 3.2-2.2 4.7-5.3 3.8M10.5 13.5c.3 4.3-1.7 7-5 7.5M13.5 13.5c-.3 4.3 1.7 7 5 7.5M16.2 13c0 3.2 2.2 4.7 5.3 3.8" />
    <circle className={aus} cx="9.5" cy="9.3" r="1.5" /><circle className={aus} cx="14.5" cy="9.3" r="1.5" />
  </>) },
  vogel: { name: 'Raubvogel', gruppe: 'monster', bild: () => (<>
    <path d="M12 7.5c.8-1.7 1.9-2.3 3.2-1.9l1.6.9-1.7.6c-.1 1-.3 1.7-.6 2.3 2.9-.4 5.9-2.5 8.3-6.7.3 7.3-2.6 11.5-7.5 12.9l2.7 5.9-4.2-2.3L12 22l-1.8-2.8L6 21.5l2.7-5.9C3.8 14.2.9 10 1.2 2.7 3.6 6.9 6.6 9 9.5 9.4c.9.1 1.9-.6 2.5-1.9z" />
  </>) },
  fee: { name: 'Fee', gruppe: 'monster', bild: (aus) => (<>
    <path d="M11 12.5C9.5 6.5 6 3 1.5 3.2c-.2 5 2 8.8 6.5 9.8-3 .8-4.3 3-3.7 6 3.3.8 5.9-1.3 6.7-6.5zM13 12.5c1.5-6 5-9.5 9.5-9.3.2 5-2 8.8-6.5 9.8 3 .8 4.3 3 3.7 6-3.3.8-5.9-1.3-6.7-6.5z" />
    <circle className={aus} cx="5.3" cy="7" r="1.2" /><circle className={aus} cx="18.7" cy="7" r="1.2" />
    <path d="M11.1 8.5h1.8v11.3L12 22l-.9-2.2z" /><circle cx="12" cy="7" r="1.7" />
  </>) },
  auge: { name: 'Schrecken', gruppe: 'monster', bild: (aus) => (<>
    <path d="M12 5.8c4.5 0 8 2.2 10.5 6.5C20 16.6 16.5 18.8 12 18.8S4 16.6 1.5 12.3C4 8 7.5 5.8 12 5.8z" />
    <circle className={aus} cx="12" cy="12.3" r="4.5" /><path d="M12 8.6c1 1.2 1.5 2.4 1.5 3.7S13 14.8 12 16c-1-1.2-1.5-2.4-1.5-3.7S11 9.8 12 8.6z" />
    <path {...L} strokeWidth={1.8} d="M12 1.8v2M5.8 3.3l1 1.9M18.2 3.3l-1 1.9M12 20.8v1.7M6.3 19.7l-.8 1.5M17.7 19.7l.8 1.5" />
  </>) },
} satisfies Record<string, Symbol>;

export type SymbolId = keyof typeof ZEICHNUNGEN;
export const SYMBOLE = (Object.entries(ZEICHNUNGEN) as [SymbolId, Symbol][]).map(([id, s]) => ({ id, name: s.name, gruppe: s.gruppe }));
export const symbolName = (id: SymbolId): string => ZEICHNUNGEN[id].name;
export const istSymbol = (x: unknown): x is SymbolId => typeof x === 'string' && Object.hasOwn(ZEICHNUNGEN, x);
export const istFarbe = (x: unknown): x is FarbId => FARBEN.some((f) => f.id === x);
export const farbe = (id: FarbId) => FARBEN.find((f) => f.id === id) ?? FARBEN[0];

/** Runde Spielfigur, Mittelpunkt (0, 0) und Halbmesser r – zum Einsetzen in ein SVG; `tot`: durchgestrichen */
export const Figurscheibe: React.FC<{ symbol: SymbolId; farbe: FarbId; r: number; tot?: boolean }> = ({ symbol, farbe: f, r, tot }) => {
  const m = (r * 1.28) / 24;
  const flaeche = farbe(f).flaeche;
  return (
    <>
      <circle r={r} className={`${flaeche} stroke-seite`} strokeWidth={r * 0.09} />
      <circle r={r * 0.87} fill="none" className="stroke-seite" strokeOpacity={0.35} strokeWidth={r * 0.045} />
      <g className="fill-seite text-seite" transform={`scale(${m}) translate(-12 -12)`}>{ZEICHNUNGEN[symbol].bild(flaeche)}</g>
      {/* heller Strich mit dunklem Saum: auf jeder Farbe und über dem dunklen Symbol zu sehen */}
      {tot && [['stroke-seite', 0.27], ['stroke-schrift', 0.13]].map(([strich, b]) => (
        <line key={strich} data-tot={strich === 'stroke-schrift' || undefined} x1={-r * 0.74} y1={r * 0.74} x2={r * 0.74} y2={-r * 0.74} strokeWidth={r * Number(b)} strokeLinecap="round" className={String(strich)} />
      ))}
    </>
  );
};

/** Dieselbe Figur als eigenständiges Bild (Auswahl, Listen) */
export const Figurbild: React.FC<{ symbol: SymbolId; farbe: FarbId; groesse?: number; tot?: boolean }> = ({ symbol, farbe: f, groesse = 32, tot }) => (
  <svg width={groesse} height={groesse} viewBox="-26 -26 52 52" aria-hidden="true" className="shrink-0"><Figurscheibe symbol={symbol} farbe={f} r={24} tot={tot} /></svg>
);
