/**
 * Kartograph: Kartenzeichen und Nadeln. Alle Zeichen sind eigene Zeichnungen im Stil der Spielfiguren (spielbrett/symbole.tsx):
 * Feld 24 × 24, volle Flächen in einer Farbe, Aussparungen in der Farbe der Nadel. Hier als SVG-Text, weil OpenLayers die
 * Nadeln als Bilder braucht: `§` steht für die Aussparung, `~` für eine Linie in Zeichenfarbe.
 */
import React from 'react';
import { FARBEN, farbe as farbeVon, type FarbId } from '../spielbrett/symbole';

const ZEICHNUNGEN = {
  // ---------------------------------------------------------------- Siedlungen und Bauwerke
  stadt: { name: 'Stadt', gruppe: 'siedlung', bild: '<path d="M1.5 21.5V11l4-3.5 4 3.5v3.2h1V6l2.8-4L16 6v5.2h1.2V8.6h5.3v12.9z"/><path § d="M4 12.6h1.6v2.2H4zM4 16.8h1.6V19H4zM12.4 7.6H14v2.5h-1.6zM12.4 12.2H14v2.5h-1.6zM18.2 11h1.4v2.2h-1.4zM18.2 15h1.4v2.2h-1.4zM12 17.4h2.4v4.1H12z"/>' },
  dorf: { name: 'Dorf', gruppe: 'siedlung', bild: '<path d="M8 4.5l7 6h-1.7v9H2.7v-9H1zM17.6 10.6l5.4 4.6h-1.4v6.3h-6.8V12.9z"/><path § d="M6.6 14h2.8v5.5H6.6zM17.4 17h2v4.5h-2z"/>' },
  burg: { name: 'Burg', gruppe: 'siedlung', bild: '<path d="M2 3.5h2.3v2h2v-2h2.4v5.2h1V7h2v1.7h.6V7h2v1.7h1V3.5h2.4v2h2v-2H22v18H2z"/><path § d="M9.4 21.5v-4.3a2.6 2.6 0 0 1 5.2 0v4.3zM4.4 9.7h1.7v3H4.4zM17.9 9.7h1.7v3h-1.7z"/>' },
  turm: { name: 'Turm', gruppe: 'siedlung', bild: '<path d="M6 2h2.6v2h2V2h2.8v2h2V2H18v6l-1.6 1.6V19H18v2.8H6V19h1.6V9.6L6 8z"/><path § d="M11 10.2h2v3.6h-2zM10.2 21.8v-3a1.8 1.8 0 0 1 3.6 0v3z"/>' },
  hafen: { name: 'Hafen', gruppe: 'siedlung', bild: '<circle ~ stroke-width="2.2" cx="12" cy="4.6" r="2.4"/><path ~ stroke-width="2.6" d="M12 7v13.6M7.6 10.6h8.8"/><path d="M2 13.2l4.6 1.4-1.5 1.5c1.2 2.2 3.8 3.4 6.9 3.6 3.1-.2 5.7-1.4 6.9-3.6l-1.5-1.5 4.6-1.4.2 4.8-1.7-.6c-1.8 3-4.9 4.8-8.5 5.1-3.6-.3-6.7-2.1-8.5-5.1l-1.7.6z"/>' },
  bruecke: { name: 'Brücke', gruppe: 'siedlung', bild: '<path d="M1.5 9.2C5 6.6 8.4 5.4 12 5.4s7 1.2 10.5 3.8V20h-3.6a6.9 6.9 0 0 0-13.8 0H1.5z"/><path ~ stroke-width="1.8" d="M1.5 5.8C5 3.3 8.4 2.2 12 2.2s7 1.1 10.5 3.6"/><path § d="M4.4 10.2h1.3v2.6H4.4zM18.3 10.2h1.3v2.6h-1.3zM11.3 8h1.4v2.7h-1.4z"/>' },
  // ---------------------------------------------------------------- Dienste
  taverne: { name: 'Taverne', gruppe: 'dienst', bild: '<path d="M4 7.6C2.6 5.6 4 3.2 6.2 3.5 7.3 1.6 10 1.5 11.2 3c1.6-1.2 4-.3 4.5 1.5 1.8.2 2.5 1.9 1.7 3.1z"/><path d="M4.5 8.6h12.2v13.2H4.5z"/><path ~ stroke-width="2.3" d="M17 11h2.2c1.2 0 1.9.8 1.9 1.9v3.7c0 1.1-.7 1.9-1.9 1.9H17"/><path § d="M7 11.2h1.5v7.9H7zM9.9 11.2h1.5v7.9H9.9zM12.8 11.2h1.5v7.9h-1.5z"/>' },
  haendler: { name: 'Händler', gruppe: 'dienst', bild: '<path d="M8.5 2h7l-1.7 3.7h-3.6zM10 6.9h4c4.2 2.6 6.7 6.3 6.7 9.8 0 3.6-3.1 5.3-8.7 5.3s-8.7-1.7-8.7-5.3c0-3.5 2.5-7.2 6.7-9.8z"/><path § d="M12 10.3l3.5 4.3-3.5 4.3-3.5-4.3z"/>' },
  schmiede: { name: 'Schmiede', gruppe: 'dienst', bild: '<path d="M1.2 7.5h5V6h16.3v2.3c-3.7.4-6 2.3-6.4 5.2l2.7 2.7V20H7.3v-3.8L10 13.5c-.3-2.4-3.8-3-8.8-6z"/><path d="M8.5 2.4h6.7v2.2H8.5z"/>' },
  tempel: { name: 'Tempel', gruppe: 'dienst', bild: '<path d="M12 1.8l10.2 5.7v2H1.8v-2zM3.5 10.7h3.2v7.6H3.5zM10.4 10.7h3.2v7.6h-3.2zM17.3 10.7h3.2v7.6h-3.2zM1.8 19.5h20.4v2.5H1.8z"/><circle § cx="12" cy="6.3" r="1.5"/>' },
  heiler: { name: 'Heilkundige', gruppe: 'dienst', bild: '<path d="M3 11h18c0 4.2-1.9 7-4.8 8.3l.8 2.7H7l.8-2.7C4.9 18 3 15.2 3 11z"/><path d="M12.8 9.7L18.5 1.3l2.3 1.6-4.7 6.8z"/><path § d="M11 12.6h2v1.8h1.8v2H13v1.8h-2v-1.8H9.2v-2H11z"/>' },
  stall: { name: 'Stall', gruppe: 'dienst', bild: '<path d="M7.2 2.5C4 4.5 2.5 8 2.5 11.8c0 4 1.5 7.3 3 9.7h4.3v-2.7H8.2C6.7 16.8 6 14.3 6 11.8 6 7.9 8.5 5.5 12 5.5s6 2.4 6 6.3c0 2.5-.7 5-2.2 7h-1.6v2.7h4.3c1.5-2.4 3-5.7 3-9.7 0-3.8-1.5-7.3-4.7-9.3C15.4 1.6 13.7 1.3 12 1.3s-3.4.3-4.8 1.2z"/><g §><circle cx="4.3" cy="10.2" r=".9"/><circle cx="6.6" cy="5.7" r=".9"/><circle cx="19.7" cy="10.2" r=".9"/><circle cx="17.4" cy="5.7" r=".9"/><circle cx="5" cy="14.7" r=".9"/><circle cx="19" cy="14.7" r=".9"/></g>' },
  // ---------------------------------------------------------------- Landschaft
  wald: { name: 'Wald', gruppe: 'landschaft', bild: '<path d="M8.5 1.5l4.3 6h-2l3.4 5h-2.2l3.5 5.2h-5.3V22H6.8v-4.3H1.5L5 12.5H2.8l3.4-5h-2z"/><path d="M17.3 7l3.3 4.8h-1.5l2.5 4h-1.5l2.4 3.7h-3.9V22h-2.6v-2.5h1.3l-3.3-4.9h2.2l-2.3-3.5z"/>' },
  berg: { name: 'Berg', gruppe: 'landschaft', bild: '<path d="M8.8 3.5L.8 20.5h22.4l-6.5-11.3-2.5 3.8z"/><path § d="M8.8 6.7l2.2 3.8-1.5.9-1.2-1.2-1 1.5-1-.6z"/>' },
  hoehle: { name: 'Höhle', gruppe: 'landschaft', bild: '<path d="M1.2 21.5c0-4.5.8-9 3.3-12.3L7.8 7l1.7-3.3 4.2-.7 2.8 2.5 3 1.7c2.3 3.5 3.3 8.7 3.3 14.3z"/><path § d="M6.5 21.5c0-6 1.8-10 5.5-10.5l1 1.7 1-1.5c2.5 1.3 3.7 5.3 3.7 10.3z"/>' },
  mine: { name: 'Mine', gruppe: 'landschaft', bild: '<path d="M7.5 1.8C12.8 2 17.9 5 21.2 10.2c.6 1 .8 1.8.9 2.9-3.5-3.6-6.6-5.7-9.5-6.6C9.5 5.5 7 4.5 7.5 1.8z"/><path d="M14.2 7.7l2 2L4.7 21.5c-.6.6-1.5.6-2 0-.6-.5-.6-1.4 0-2z"/><path d="M14.5 21.8l2.2-4.3 3.8-.9 2.5 3-.9 2.2z"/>' },
  quelle: { name: 'Gewässer', gruppe: 'landschaft', bild: '<path d="M12 1.3c3.5 4.7 5.3 7.7 5.3 10.2a5.3 5.3 0 0 1-10.6 0c0-2.5 1.8-5.5 5.3-10.2z"/><path § d="M9.3 11c.2 1.8 1.2 3 2.7 3.3v1.4c-2.4-.3-4-2.1-4.1-4.7z"/><path ~ stroke-width="2.2" d="M2 20.8c1.7-1.5 3.3-1.5 5 0s3.3 1.5 5 0 3.3-1.5 5 0 3.3 1.5 5 0"/>' },
  kraeuter: { name: 'Pflanzen', gruppe: 'landschaft', bild: '<path ~ stroke-width="2" d="M12 22.5V9"/><path d="M12 1.2c2.5 2 3.5 4.3 3.2 6.5-.2 1.7-1.4 3-3.2 3.8-1.8-.8-3-2.1-3.2-3.8-.3-2.2.7-4.5 3.2-6.5zM11.2 16.8C6 17.3 2.8 14.7 1.8 9.3c5 .2 8.5 2.5 9.4 7.5zM12.8 19.8c.8-4.7 4-7.2 9.4-7.3-.6 5-3.7 7.7-9.4 7.3z"/>' },
  // ---------------------------------------------------------------- Abenteuer
  lager: { name: 'Lager', gruppe: 'abenteuer', bild: '<path d="M10.8 5.3L9.2 2.5l1.9-1 .9 1.6.9-1.6 1.9 1-1.6 2.8L23 21.5H1z"/><path § d="M12 10.5l5 11H7z"/><path d="M11.3 15h1.4v6.5h-1.4z"/>' },
  ruine: { name: 'Ruine', gruppe: 'abenteuer', bild: '<path d="M2 21.8V19h1.5V6.5l1.8-1.7 1 2 1.7-.8V19h2.3v-8l1.6-1.2 1.3 1.7V19h2.3V3.2h4.3l-.5 3 1.2 1-.8 2.3V19H22v2.8z"/><path § d="M5 9.5h1.5v2.8H5zM17 8.3h1.2v3H17z"/><path d="M11.3 6.8l1.8-1.5 1.2 1.7-1.5 1.2z"/>' },
  grab: { name: 'Grab', gruppe: 'abenteuer', bild: '<path d="M5.3 19V8.5a6.7 6.7 0 0 1 13.4 0V19zM2.5 20h19v2.3h-19z"/><path § d="M8.5 7.7h7v1.7h-7zM8.5 11h7v1.7h-7zM8.5 14.3h4.2V16H8.5z"/>' },
  portal: { name: 'Portal', gruppe: 'abenteuer', bild: '<path d="M12 1.2c5.3 0 8.2 4.5 8.2 11.3v7H22v2.7H2v-2.7h1.8v-7C3.8 5.7 6.7 1.2 12 1.2z"/><path § d="M12 4.2c3.5 0 5.3 3.2 5.3 8.3v7H6.7v-7c0-5.1 1.8-8.3 5.3-8.3z"/><path ~ stroke-width="1.9" d="M14.7 12.2c0-1.9-1.3-3.2-3-3.2-1.8 0-3 1.3-3 3.3 0 2.3 1.5 3.9 3.7 3.9 1.3 0 2.5-.5 3.2-1.4M11.8 12.3c.5.2.7.7.5 1.2"/>' },
  schatz: { name: 'Schatz', gruppe: 'abenteuer', bild: '<path d="M1.8 10.5C1.8 6.3 3.8 4 7 4h10c3.2 0 5.2 2.3 5.2 6.5zM1.8 11.9h7.7v2.6h5v-2.6h7.7v8.6H1.8z"/><path § d="M5.2 5.5h1.5v5H5.2zM17.3 5.5h1.5v5h-1.5zM5.2 11.9h1.5v8.6H5.2zM17.3 11.9h1.5v8.6h-1.5z"/><path d="M10.7 10h2.6v3.3h-2.6z"/>' },
  auftrag: { name: 'Auftrag', gruppe: 'abenteuer', bild: '<path d="M8.7 1.8h6.6l-1.3 13h-4z"/><circle cx="12" cy="19.2" r="2.9"/>' },
  raetsel: { name: 'Rätsel', gruppe: 'abenteuer', bild: '<path d="M12.2 1.5c4.3 0 7.3 2.4 7.3 6.2 0 2.7-1.4 4.1-3.1 5.4-1.5 1.1-2 1.7-2 3v.7h-4.7V16c0-2.7 1.1-4.1 3-5.4 1.4-1 1.9-1.6 1.9-2.7 0-1.3-1-2.1-2.5-2.1-1.7 0-2.7 1-3 2.9L4.5 8.1C4.9 4 7.8 1.5 12.2 1.5z"/><circle cx="12" cy="20.2" r="2.5"/>' },
  kampf: { name: 'Kampf', gruppe: 'abenteuer', bild: '<path d="M2 1.5l3.7.8 10.5 11.5-2.4 2.2L3 5.2zM22 1.5l-3.7.8L7.8 13.8l2.4 2.2L21 5.2z"/><path d="M4.7 12.8l6.5 6.5-1.6 1.6-2.4-2.3-2.8 2.9c.1.9-.5 1.7-1.5 1.7-1.1 0-1.9-.8-1.9-1.9 0-1 .8-1.6 1.7-1.5l2.9-2.8-2.5-2.6zM19.3 12.8l-6.5 6.5 1.6 1.6 2.4-2.3 2.8 2.9c-.1.9.5 1.7 1.5 1.7 1.1 0 1.9-.8 1.9-1.9 0-1-.8-1.6-1.7-1.5l-2.9-2.8 2.5-2.6z"/>' },
  gefahr: { name: 'Gefahr', gruppe: 'abenteuer', bild: '<path ~ stroke-width="2.8" d="M3 14.8l18 6.7M21 14.8L3 21.5"/><path d="M12 1.2c4.5 0 7.5 2.9 7.5 6.9 0 2.3-1 4-2.7 5.2v2.4c0 .9-.6 1.5-1.5 1.5H8.7c-.9 0-1.5-.6-1.5-1.5v-2.4C5.5 12.1 4.5 10.4 4.5 8.1c0-4 3-6.9 7.5-6.9z"/><circle § cx="9" cy="8.7" r="2"/><circle § cx="15" cy="8.7" r="2"/><path § d="M12 10.8l1.2 2.3h-2.4zM9.8 14.8h1.1v2.4H9.8zM13.1 14.8h1.1v2.4h-1.1z"/>' },
  bestie: { name: 'Bestie', gruppe: 'abenteuer', bild: '<path d="M7.5 1.5c.7 6.5.2 12.8-3.3 20.3C3.3 15 3.8 8.2 7.5 1.5zM13.5 1.2c.9 7.3.3 13.8-3.2 21.3-1.2-7.5-.8-14.3 3.2-21.3zM19.7 2.5c.8 6.3.2 12-3.2 18.7-1-6.2-.6-12.2 3.2-18.7z"/>' },
  ziel: { name: 'Ziel', gruppe: 'abenteuer', bild: '<path d="M4.5 1.5h2.4v21H4.5z"/><path d="M8 3c4.5-2 7.5 2.3 13.5.2-1.5 3-1.5 6 0 9.3C15.5 14.6 12.5 10.5 8 12.5z"/>' },
  stern: { name: 'Wichtig', gruppe: 'abenteuer', bild: '<path d="M12 1.5l3.2 7 7.6.9-5.6 5.2 1.5 7.5L12 18.4l-6.7 3.7 1.5-7.5L1.2 9.4l7.6-.9z"/>' },
  gruppe: { name: 'Gruppe', gruppe: 'abenteuer', bild: '<circle cx="12" cy="6.5" r="3.7"/><path d="M5.7 20.5c0-5.3 2.3-8.8 6.3-8.8s6.3 3.5 6.3 8.8z"/><circle cx="4.3" cy="9.3" r="2.5"/><circle cx="19.7" cy="9.3" r="2.5"/><path d="M.8 19c0-3.8 1.2-6 3.6-6.1.5 0 1 .1 1.4.3-1 1.6-1.5 3.6-1.6 5.8zM23.2 19c0-3.8-1.2-6-3.6-6.1-.5 0-1 .1-1.4.3 1 1.6 1.5 3.6 1.6 5.8z"/>' },
} satisfies Record<string, { name: string; gruppe: string; bild: string }>;

export type ZeichenId = keyof typeof ZEICHNUNGEN;
export const ZEICHENGRUPPEN = [
  { id: 'siedlung', titel: 'Siedlungen und Bauwerke' }, { id: 'dienst', titel: 'Dienste' }, { id: 'landschaft', titel: 'Landschaft' }, { id: 'abenteuer', titel: 'Abenteuer' },
] as const;
export const ZEICHEN = (Object.entries(ZEICHNUNGEN) as [ZeichenId, { name: string; gruppe: (typeof ZEICHENGRUPPEN)[number]['id'] }][]).map(([id, z]) => ({ id, name: z.name, gruppe: z.gruppe }));
export const zeichenName = (id: ZeichenId): string => ZEICHNUNGEN[id].name;
export const istZeichen = (x: unknown): x is ZeichenId => typeof x === 'string' && Object.hasOwn(ZEICHNUNGEN, x);

/** Nadel im Feld 48 × 60, Spitze bei (24, 58) */
const NADEL = 'M24 58C20.5 49.5 4 40 4 23.5a20 20 0 0 1 40 0C44 40 27.5 49.5 24 58z';
export const NADEL_MASS = { breite: 48, hoehe: 60, spitze: 58 };

const inhalt = (id: ZeichenId, aus: string, linie: string) => ZEICHNUNGEN[id].bild
  .replaceAll('§', aus).replaceAll('~', `fill="none" stroke="${linie}" stroke-linecap="round" stroke-linejoin="round"`);
const setzen = (bild: string, farbe: string) => `<g ${farbe} transform="translate(10.2 9.7) scale(1.15)">${bild}</g>`;

/** Kartennadel für Listen, Dialoge und Popups */
export const Nadel: React.FC<{ zeichen: ZeichenId; farbe: FarbId; groesse?: number }> = ({ zeichen, farbe: f, groesse = 32 }) => {
  const { flaeche } = farbeVon(f);
  return (
    <svg width={groesse * 0.8} height={groesse} viewBox="0 0 48 60" aria-hidden="true" className="shrink-0">
      <path d={NADEL} className={`${flaeche} stroke-seite`} strokeWidth={2.5} />
      {/* feste Zeichnungen aus dieser Datei, keine Eingaben */}
      <g dangerouslySetInnerHTML={{ __html: setzen(inhalt(zeichen, `class="${flaeche}"`, 'currentColor'), 'class="fill-seite text-seite"') }} />
    </svg>
  );
};

/** benannte Farben aus fundament.css als Werte – die Karte ist ein Canvas und kennt keine Klassen */
export type Farbwerte = Record<FarbId | 'seite' | 'schrift' | 'gold' | 'leise', string>;
export function farbwerte(): Farbwerte {
  const stil = getComputedStyle(document.documentElement);
  const w = (n: string) => stil.getPropertyValue(`--color-${n}`).trim() || 'currentColor';
  return { ...(Object.fromEntries(FARBEN.map((f) => [f.id, w(`figur-${f.id}`)])) as Record<FarbId, string>), seite: w('seite'), schrift: w('schrift'), gold: w('gold-hell'), leise: w('leise') };
}

export const alsAdresse = (svg: string): string => `data:image/svg+xml,${encodeURIComponent(svg)}`;
/** dieselbe Nadel als Bilddatei; dreifach aufgelöst, damit sie auf scharfen Bildschirmen scharf bleibt */
export function nadelAdresse(zeichen: ZeichenId, f: FarbId, w: Farbwerte, gewaehlt = false): string {
  const rand = gewaehlt ? `<path d="${NADEL}" fill="none" stroke="${w.gold}" stroke-width="7"/>` : '';
  return alsAdresse(`<svg xmlns="http://www.w3.org/2000/svg" width="144" height="180" viewBox="0 0 48 60">${rand}<path d="${NADEL}" fill="${w[f]}" stroke="${w.seite}" stroke-width="2.5"/>${setzen(inhalt(zeichen, `fill="${w[f]}"`, w.seite), `fill="${w.seite}"`)}</svg>`);
}
