/** Kartograph: was jemand auf seiner eigenen Karte ausgeblendet hat, je Karte in diesem Browser gemerkt. Datei und Runde wissen davon nichts. */
import { useCallback, useState } from 'react';
import { istId } from '../runde/kern';
import type { Karte } from './karte';

const SCHLUESSEL = 'fokus_kartograph_verborgen';
/** so viele Karten merkt sich der Browser; die am längsten nicht geänderten fallen heraus */
const KARTEN_HOECHSTENS = 50;

function alle(): [string, string[]][] {
  try {
    const x = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? '[]') as unknown;
    return (Array.isArray(x) ? x : []).filter((e): e is [string, string[]] => Array.isArray(e) && istId(e[0]) && Array.isArray(e[1])).map(([k, ids]) => [k, ids.filter(istId)]);
  } catch { return []; }
}
export const verborgeneLesen = (karte: string): ReadonlySet<string> => new Set(alle().find(([k]) => k === karte)?.[1]);
export function verborgeneMerken(karte: string, ids: ReadonlySet<string>): void {
  const rest = alle().filter(([k]) => k !== karte);
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify([...(ids.size ? [[karte, [...ids]]] : []), ...rest].slice(0, KARTEN_HOECHSTENS))); } catch { /* gilt dann bis zum Neuladen */ }
}

/** Ohne das Ausgeblendete; `trotzdem` ist auch dann zu sehen (gerade angewählt oder angepingt) */
export function sichtbar(k: Karte, verborgen: ReadonlySet<string>, trotzdem: readonly (string | null | undefined)[]): Karte {
  const zu = (e: { id: string }) => verborgen.has(e.id) && !trotzdem.includes(e.id);
  return k.orte.some(zu) || k.wege.some(zu) ? { ...k, orte: k.orte.filter((o) => !zu(o)), wege: k.wege.filter((w) => !zu(w)) } : k;
}

/** Ausgeblendetes einer Karte: Menge, Umschalter für einen Eintrag, mehrere wieder einblenden */
export function useVerborgene(karte: Karte) {
  const [verborgen, setVerborgen] = useState(() => verborgeneLesen(karte.id));
  const setze = useCallback((ids: Iterable<string>) => {
    const da = new Set([...karte.orte, ...karte.wege].map((e) => e.id)), neu = new Set([...ids].filter((i) => da.has(i)));
    verborgeneMerken(karte.id, neu);
    setVerborgen(neu);
  }, [karte]);
  const umschalten = useCallback((id: string) => setze(verborgen.has(id) ? [...verborgen].filter((i) => i !== id) : [...verborgen, id]), [verborgen, setze]);
  const einblenden = useCallback((ids: readonly string[]) => setze([...verborgen].filter((i) => !ids.includes(i))), [verborgen, setze]);
  return { verborgen, umschalten, einblenden };
}
