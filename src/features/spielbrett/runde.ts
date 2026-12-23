/**
 * Spielbrett: die laufende Runde. Eröffnen, Beitreten und Wiederfinden stehen im gemeinsamen Kern (features/runde/kern.ts).
 * Hier: Jeder Stand enthält das ganze Brett; eine verlorene Nachricht holt deshalb die nächste nach. Dazu die Bewegung beim
 * Ziehen, die alle live sehen.
 *
 * Für später (Kampf & Magie, Spielen): `runde.fuehreAus({ art: 'vor', id, ticks })` rückt eine Figur um Ticks weiter.
 */
import { useSyncExternalStore } from 'react';
import { LEERES_BRETT, aktionLesen, anwenden, brettLesen, istKoordinate, istOrt, meter, type Aktion, type Brett, type Ort } from './brett';
import { Kern, ZEITEN, type KernStand, type Lose, type Merkzettel, type Rolle } from '../runde/kern';

export { ZEITEN };
export type { Mitspieler } from '../runde/kern';
/** Wohin eine Figur gerade gezogen wird: ein Punkt auf dem Spielfeld (Meter) oder ein Ort auf dem Rad */
export type Zugziel = { x: number; y: number } | { ort: Ort; /** auf dem eigenen Feld: neue Stelle in der Reihenfolge */ stelle?: number };
/** Figur, die gerade jemand anderes zieht */
export type Gezogen = Zugziel & { von: string; zeit: number };
export interface RundeStand extends KernStand { brett: Brett; gezogen: Record<string, Gezogen> }
const AUS: RundeStand = { phase: 'aus', rolle: null, code: '', ich: null, brett: LEERES_BRETT, spieler: [], gezogen: {}, hinweis: null };

export class Runde extends Kern<Brett, Aktion, RundeStand> {
  constructor(adressen?: string[]) {
    super({
      bereich: 'spielbrett', ablage: 'fokus_spielbrett', leer: LEERES_BRETT, aktionLesen, anwenden,
      gehoertEtwas: (b, id) => b.figuren.some((f) => f.besitzer === id),
      texte: {
        unsicher: 'Das Spielbrett braucht eine sichere Verbindung (https). Unter dieser Adresse kann der Browser nicht verschlüsseln.',
        nichtGefunden: (code) => `Keine offene Runde mit dem Code ${code} gefunden. Stimmt der Code, und hat der Host das Spielbrett offen?`,
        verloren: 'Ein Zug ist beim Host nicht angekommen und wurde zurückgenommen.',
      },
    }, AUS, adressen);
  }

  protected inhalt = (): Brett => this.stand.brett;
  protected zeige(brett: Brett): void { this.setze({ brett, gezogen: this.nurUnbewegte(this.stand.brett, brett) }); }
  protected hostNeu(): void { this.hostMerken(); }
  protected zettelInhalt = (): Partial<Merkzettel> => ({ brett: this.stand.brett });
  protected anfang = (rolle: Rolle, zettel: Merkzettel): Brett => (rolle === 'host' ? brettLesen(zettel.brett) : null) ?? LEERES_BRETT;

  protected sendeStand(): void {
    if (this.stand.rolle !== 'host' || !this.leitung) return;
    this.zuletztGesendet = Date.now();
    this.leitung.sende('alle', { t: 'stand', von: this.stand.ich!.id, brett: this.stand.brett, spieler: this.stand.spieler, bis: this.bis });
  }
  protected gastStand(n: Lose): void {
    const brett = brettLesen(n.brett);
    if (!brett) return;
    this.bestaetigt(n);
    this.vomHost = brett;
    this.zeige(this.vorschau());
  }

  protected beiJedemTakt(jetzt: number): void {
    const frisch = Object.entries(this.stand.gezogen).filter(([, g]) => jetzt - g.zeit <= 6_000);
    if (frisch.length < Object.keys(this.stand.gezogen).length) this.setze({ gezogen: Object.fromEntries(frisch) });
  }
  protected beiGetrennt(): void { this.setze({ gezogen: {} }); }

  /** Zwischenstand beim Ziehen, damit alle die Bewegung sehen; ohne Ziel: abgebrochen */
  zeigeZiehen(id: string, ziel?: Zugziel): void {
    if (!this.stand.ich || this.stand.phase !== 'laeuft') return;
    this.leitung?.sende('alle', { t: 'zieh', von: this.stand.ich.id, id, ...(!ziel ? {} : 'ort' in ziel ? ziel : { x: meter(ziel.x), y: meter(ziel.y) }) });
  }
  protected anAlle(n: Lose): void {
    if (n.t !== 'zieh') return;
    const figur = this.stand.brett.figuren.find((f) => f.id === n.id);
    const wer = this.stand.spieler.find((s) => s.id === n.von);
    if (!figur || !wer || !(wer.host || figur.besitzer === wer.id)) return;
    const { [figur.id]: _weg, ...rest } = this.stand.gezogen;
    const ziel: Zugziel | null = istOrt(n.ort) ? { ort: n.ort, ...(Number.isSafeInteger(n.stelle) ? { stelle: n.stelle as number } : {}) } : istKoordinate(n.x) && istKoordinate(n.y) ? { x: n.x, y: n.y } : null;
    this.setze({ gezogen: ziel ? { ...rest, [figur.id]: { ...ziel, von: wer.id, zeit: Date.now() } } : rest });
  }
  /** Wer abgesetzt ist, wird nicht mehr gezogen */
  private nurUnbewegte(vorher: Brett, nachher: Brett): Record<string, Gezogen> {
    if (!Object.keys(this.stand.gezogen).length) return this.stand.gezogen;
    const alt = new Map(vorher.figuren.map((f) => [f.id, f]));
    const gleich = new Set(nachher.figuren.filter((f) => { const a = alt.get(f.id); return a && a.folge === f.folge && a.x === f.x && a.y === f.y; }).map((f) => f.id));
    return Object.fromEntries(Object.entries(this.stand.gezogen).filter(([id]) => gleich.has(id)));
  }
}

/** Die Runde dieses Tabs; läuft weiter, wenn man in FOCUS den Reiter wechselt */
export const runde = new Runde();
export const ablageLesen = runde.ablageLesen;
export const useRunde = (): RundeStand => useSyncExternalStore(runde.abonniere, runde.lies, runde.lies);
