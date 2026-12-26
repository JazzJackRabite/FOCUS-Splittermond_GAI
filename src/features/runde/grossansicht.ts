/** Spielbrett und Kartograph brauchen Platz: Großansicht ohne Kopfzeile und Reiter, für die Karte dazu die ganze Fensterbreite */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** FOCUS hat sonst unten Abstand (index.html); solange die Ansicht offen ist, endet die Seite mit ihr, damit nichts rollt */
export function useSeiteBuendig(): void {
  useEffect(() => {
    const seite = document.getElementById('root');
    if (!seite) return;
    seite.style.marginBottom = '0'; document.body.style.paddingBottom = '0';
    return () => { seite.style.marginBottom = ''; document.body.style.paddingBottom = ''; };
  }, []);
}

/** Dazu die ganze Fensterbreite statt der Lesebreite aus index.html */
export function useVolleBreite(): void {
  useSeiteBuendig();
  useEffect(() => {
    const seite = document.getElementById('root');
    if (!seite) return;
    seite.style.maxWidth = '98%';
    return () => { seite.style.maxWidth = ''; };
  }, []);
}

/**
 * Misst, wie weit eine Ansicht unter dem Seitenanfang beginnt, und schreibt es als `--oben` an das Element: Kopfzeile und
 * Reiter sind je nach Fensterbreite ein- oder mehrzeilig. In der Großansicht steht die Ansicht oben, dann gilt das Maß nicht.
 */
export function useAbstandOben(gross: boolean): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || gross) return;
    const messen = () => el.style.setProperty('--oben', `${Math.round(el.getBoundingClientRect().top + window.scrollY)}px`);
    messen();
    window.addEventListener('resize', messen);
    const o = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(messen);
    o?.observe(document.body);
    return () => { window.removeEventListener('resize', messen); o?.disconnect(); };
  }, [gross]);
  return ref;
}

/** Klassen für den Rahmen einer Ansicht in der Großansicht: über dem ganzen Fenster, unter den Dialogen */
export const GROSS_KLASSE = 'fixed inset-0 z-40 bg-seite p-2.5 overflow-y-auto';

/** Großansicht an oder aus, gemerkt für diesen Tab */
export function useGrossansicht(schluessel: string): [boolean, () => void] {
  const [gross, setGross] = useState(() => { try { return sessionStorage.getItem(schluessel) === '1'; } catch { return false; } });
  useEffect(() => {
    document.body.style.overflow = gross ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [gross]);
  return [gross, () => { setGross(!gross); try { sessionStorage.setItem(schluessel, gross ? '0' : '1'); } catch { /* gilt dann bis zum Neuladen */ } }];
}

/** Seitenleiste eingeklappt oder nicht, gemerkt für diesen Tab */
export function useSeitenleiste(schluessel: string): [boolean, () => void] {
  const [zu, setZu] = useState(() => { try { return sessionStorage.getItem(schluessel) === '1'; } catch { return false; } });
  return [zu, () => { setZu(!zu); try { sessionStorage.setItem(schluessel, zu ? '0' : '1'); } catch { /* gilt dann bis zum Neuladen */ } }];
}
