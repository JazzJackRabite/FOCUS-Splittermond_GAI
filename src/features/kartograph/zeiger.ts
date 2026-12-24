/** Kartograph: Mauszeiger je Werkzeug – ein Fadenkreuz an der wirksamen Stelle, daneben das Werkzeug */
import type { Werkzeug } from './Kartenflaeche';
import { alsAdresse, type Farbwerte } from './zeichen';

const BILD: Partial<Record<Werkzeug, string>> = {
  massstab: '<path d="M1 11L11 1l8 8L9 19z"/><path d="M4 8l2.5 2.5M7 5l1.8 1.8M10 2l2.5 2.5M4 14l0 0" stroke-width="1.6"/>',
  messen: '<circle cx="4" cy="15" r="2.5"/><circle cx="16" cy="4" r="2.5"/><path d="M6 13L14 6" stroke-dasharray="3 2"/>',
  geist: '<path d="M3 18.5V9a7 7 0 0 1 14 0v9.5l-3.5-2.5-3.5 2.5-3.5-2.5z"/><circle cx="7.5" cy="9" r="1"/><circle cx="12.5" cy="9" r="1"/>',
  marker: '<path d="M10 19c-1.5-3.5-7-6.5-7-11.5a7 7 0 0 1 14 0c0 5-5.5 8-7 11.5z"/><path d="M10 4.5v6M7 7.5h6" stroke-width="1.8"/>',
  weg: '<path d="M2 18l1.2-5L14 2.2l3.8 3.8L7 16.8z"/><path d="M11.5 4.7l3.8 3.8" stroke-width="1.6"/>',
};

export function zeigerFuer(werkzeug: Werkzeug, w: Farbwerte): string {
  const bild = BILD[werkzeug];
  if (!bild) return 'grab';
  // helle Kontur, dunkler Kern: auf hellen wie auf dunklen Karten zu sehen
  const kreuz = 'M9 1v5M9 12v5M1 9h5M12 9h5';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36" stroke-linecap="round" stroke-linejoin="round">
<path d="${kreuz}" fill="none" stroke="${w.schrift}" stroke-width="4"/><path d="${kreuz}" fill="none" stroke="${w.seite}" stroke-width="1.7"/>
<g transform="translate(14 14)" fill="${w.gold}" stroke="${w.seite}" stroke-width="2">${bild}</g></svg>`;
  return `url("${alsAdresse(svg)}") 9 9, crosshair`;
}
