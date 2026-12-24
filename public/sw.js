/*
 * FOKUS – Service Worker für den Start ohne Netz.
 * Speichert die Dateien der App (Seite, Skripte, Stile, Schriften), sobald sie einmal mit Netz geladen wurden.
 * Immer zuerst aus dem Netz (so kommen Aktualisierungen sofort an), ohne Netz aus dem Zwischenspeicher. Ausnahme: Dateien
 * unter assets/ tragen eine Prüfsumme im Namen und ändern sich nie, sie kommen gleich aus dem Zwischenspeicher. So findet
 * ein noch offenes Fenster seine Teile (PDF, Kartograph) auch dann, wenn auf dem Server schon eine neue Fassung liegt.
 * Regelpakete und Grimoires laufen NICHT hierüber: Das Grundregelwerk speichert der Editor selbst in IndexedDB
 * (regelwerk/paketSpeicher.ts) und meldet dann „Grundregelwerk ohne Netz“; Grimoires liegen ohnehin nur im Browser.
 */
const SPEICHER = 'fokus-app-v3';
/** so lange bleiben Dateien früherer Fassungen für noch offene Fenster liegen */
const AUFHEBEN_MS = 14 * 24 * 60 * 60 * 1000;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== SPEICHER) await caches.delete(k);
    await self.clients.claim();
  })());
});

/** gehört die Adresse in den Zwischenspeicher? (nur eigene Dateien außer Regelpaketen) */
function speichern(adresse) {
  const url = new URL(adresse);
  return url.origin === self.location.origin && !url.pathname.includes('/regelpakete/');
}

/** Dateien des Baus mit Prüfsumme im Namen */
const unveraenderlich = (adresse) => new URL(adresse).pathname.includes('/assets/');
/** keine Fehlerseite unter dem Namen eines Skripts speichern */
const brauchbar = (adresse, antwort) => antwort.ok && !(unveraenderlich(adresse) && /text\/html/.test(antwort.headers.get('content-type') ?? ''));

// Beim ersten Besuch lädt die Seite ihre Dateien, bevor der Service Worker sie übernimmt; sie schickt die Liste nach.
self.addEventListener('message', (e) => {
  if (!e.data || e.data.art !== 'speichern' || !Array.isArray(e.data.adressen)) return;
  e.waitUntil((async () => {
    const speicher = await caches.open(SPEICHER);
    for (const a of e.data.adressen) {
      if (typeof a !== 'string' || !speichern(a) || await speicher.match(a, { ignoreVary: true })) continue;
      try { const antwort = await fetch(a); if (brauchbar(a, antwort)) await speicher.put(a, antwort); } catch { /* ohne Netz: später */ }
    }
    // Aufräumen: Dateien früherer Fassungen, die nicht mehr in der Liste stehen und alt genug sind
    const aktuell = new Set(Array.isArray(e.data.dateien) ? e.data.dateien : []);
    if (!aktuell.size) return;
    for (const r of await speicher.keys()) {
      if (!unveraenderlich(r.url) || aktuell.has(r.url)) continue;
      const vom = Date.parse((await speicher.match(r))?.headers.get('date') ?? '');
      if (!(Date.now() - vom < AUFHEBEN_MS)) await speicher.delete(r);
    }
  })());
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || !speichern(r.url)) return;
  e.respondWith((async () => {
    const speicher = await caches.open(SPEICHER);
    if (unveraenderlich(r.url)) {
      const da = await speicher.match(r, { ignoreVary: true });
      if (da) return da;
    }
    try {
      const antwort = await fetch(r);
      if (brauchbar(r.url, antwort)) speicher.put(r, antwort.clone()).catch(() => {});
      return antwort;
    } catch (fehler) {
      // ignoreVary: manche Server schicken „Vary: Origin“; die gespeicherte Anfrage hatte womöglich eine andere Herkunftsangabe
      const alt = await speicher.match(r, { ignoreSearch: r.mode === 'navigate', ignoreVary: true });
      if (alt) return alt;
      // Seitenaufruf unter einer anderen Adresse innerhalb der App: die gespeicherte Startseite
      if (r.mode === 'navigate') {
        const start = await speicher.match(new URL('./', self.registration.scope).href, { ignoreVary: true });
        if (start) return start;
      }
      throw fehler;
    }
  })());
});
