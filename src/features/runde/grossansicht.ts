/** Spielbrett und Kartograph brauchen Platz: ganze Fensterbreite und eine Großansicht ohne Kopfzeile und Reiter */
import { useEffect, useState } from 'react';

/** FOCUS ist sonst auf Lesebreite begrenzt (index.html); solange die Ansicht offen ist, gilt die ganze Breite */
export function useVolleBreite(): void {
  useEffect(() => {
    const seite = document.getElementById('root');
    if (!seite) return;
    seite.style.maxWidth = '98%';
    return () => { seite.style.maxWidth = ''; };
  }, []);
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
