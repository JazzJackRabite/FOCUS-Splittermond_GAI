/**
 * Kartograph: die Karten dieses Browsers und die gerade geöffnete. Änderungen werden von selbst gespeichert. In einer Runde
 * führt der Host seine geöffnete Karte weiter (runde.ts); Karten aus fremden Runden kommen hier nicht vor.
 */
import { useSyncExternalStore } from 'react';
import { neueKennung } from '../runde/vermittlung';
import type { FertigesBild } from './bild';
import { alsText, ausText, dateiname, herunterladen } from './datei';
import { ALLEIN, LEERE_KARTE, anwenden, type Aktion, type Karte } from './karte';
import { bildHolen, bildSpeichern, karteHolen, karteLoeschen, karteSpeichern, kartenliste, type Kartenkarte } from './lager';

export interface WerkstattStand {
  /** null: wird noch gelesen */
  liste: Kartenkarte[] | null;
  offen: Karte | null;
  /** false: Der Browser speichert nicht dauerhaft (privates Fenster, Speicher voll) */
  dauerhaft: boolean;
}

const TAB = 'fokus_kartograph_offen';
const SPEICHERN_NACH_MS = 400;

export class Werkstatt {
  private stand: WerkstattStand = { liste: null, offen: null, dauerhaft: true };
  private hoerer = new Set<() => void>();
  private wartend = new Map<string, Karte>();
  private uhr: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    if (typeof window === 'undefined') return;
    const jetzt = () => { if (document.visibilityState === 'hidden') void this.sichern(); };
    document.addEventListener('visibilitychange', jetzt);
    window.addEventListener('pagehide', () => { void this.sichern(); });
  }

  abonniere = (h: () => void): (() => void) => { this.hoerer.add(h); return () => { this.hoerer.delete(h); }; };
  lies = (): WerkstattStand => this.stand;
  private setze(teil: Partial<WerkstattStand>): void { this.stand = { ...this.stand, ...teil }; this.hoerer.forEach((h) => h()); }

  async listeLaden(): Promise<void> { await this.sichern(); this.setze({ liste: await kartenliste() }); }

  /** neueste Fassung, auch wenn sie noch nicht gespeichert ist */
  async holen(id: string): Promise<Karte | null> { return this.wartend.get(id) ?? (this.stand.offen?.id === id ? this.stand.offen : null) ?? karteHolen(id); }

  async oeffne(id: string): Promise<Karte | null> {
    const k = await this.holen(id);
    if (k) this.zeige(k);
    return k;
  }
  /** nach dem Neuladen der Seite dieselbe Karte wieder zeigen */
  async nimmWiederAuf(): Promise<void> {
    let id: string | null = null;
    try { id = sessionStorage.getItem(TAB); } catch { /* dann die Liste */ }
    if (id && !this.stand.offen) await this.oeffne(id);
  }
  private zeige(k: Karte | null): void {
    try { if (k) sessionStorage.setItem(TAB, k.id); else sessionStorage.removeItem(TAB); } catch { /* gilt dann bis zum Neuladen */ }
    this.setze({ offen: k });
  }
  schliesse(): void { this.zeige(null); void this.listeLaden(); }

  private async aufnehmen(k: Karte, b: Pick<FertigesBild, 'daten' | 'vorschau'>): Promise<Karte> {
    const a = await bildSpeichern(b.daten);
    const d = await karteSpeichern(k, b.vorschau);
    this.setze({ dauerhaft: a && d });
    this.zeige(k);
    return k;
  }
  neu(name: string, b: FertigesBild): Promise<Karte> { return this.aufnehmen({ ...LEERE_KARTE, id: neueKennung(), name, bild: b.bild }, b); }

  /** Karte aus einer Datei: kommt immer als eigene Karte dazu und überschreibt nichts */
  async laden(text: string): Promise<Karte> {
    const { karte, daten, vorschau } = await ausText(text);
    const namen = new Set((await kartenliste()).map((k) => k.name));
    let { name } = karte;
    for (let n = 2; namen.has(name); n++) name = `${karte.name.replace(/ \(\d+\)$/, '').slice(0, 54)} (${n})`;
    return this.aufnehmen({ ...karte, id: neueKennung(), name }, { daten, vorschau });
  }

  async speichernUnter(k: Karte): Promise<void> { herunterladen(dateiname(k.name), alsText(k, k.bild && await bildHolen(k.bild.hash))); }

  /** anderes Bild derselben Karte ablegen; die Aktion `bild` trägt es danach ein */
  async bildAblegen(k: Karte, b: FertigesBild): Promise<void> {
    const a = await bildSpeichern(b.daten);
    await karteSpeichern(k, b.vorschau);
    if (!a) this.setze({ dauerhaft: false });
  }

  async loesche(id: string): Promise<void> {
    this.wartend.delete(id);
    if (this.stand.offen?.id === id) this.zeige(null);
    await karteLoeschen(id);
    await this.listeLaden();
  }

  /** Änderung ohne Runde */
  fuehreAus(a: Aktion): boolean {
    const alt = this.stand.offen;
    if (!alt) return false;
    const neu = anwenden(alt, a, ALLEIN);
    if (neu === alt) return false;
    this.uebernimm(neu);
    return true;
  }
  private meldung: ReturnType<typeof setTimeout> | undefined;
  /** geänderte Karte zeigen, falls sie offen ist, und gleich darauf speichern. `gebuendelt`: Änderungen anderer, höchstens eine Meldung je Bild */
  uebernimm(k: Karte, gebuendelt = false): void {
    if (this.stand.offen?.id === k.id) {
      if (gebuendelt) { this.stand = { ...this.stand, offen: k }; this.meldung ??= setTimeout(() => { this.meldung = undefined; this.setze({}); }, 16); } else this.setze({ offen: k });
    }
    this.wartend.set(k.id, k);
    clearTimeout(this.uhr);
    this.uhr = setTimeout(() => { void this.sichern(); }, SPEICHERN_NACH_MS);
  }
  async sichern(): Promise<void> {
    clearTimeout(this.uhr);
    const alle = [...this.wartend.values()];
    this.wartend.clear();
    for (const k of alle) { const d = await karteSpeichern(k); if (d !== this.stand.dauerhaft) this.setze({ dauerhaft: d }); }
  }
}

export const werkstatt = new Werkstatt();
export const useWerkstatt = (): WerkstattStand => useSyncExternalStore(werkstatt.abonniere, werkstatt.lies, werkstatt.lies);
