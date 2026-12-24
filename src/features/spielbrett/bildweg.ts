/**
 * Spielbrett: Bilder zu den anderen bringen. Sie gehen in Blöcken über einen eigenen Kanal, den nur abonniert, wem etwas
 * fehlt; verlorene Blöcke werden nachgefordert, am Ende muss der Fingerabdruck stimmen. Immer ein Bild nach dem anderen, das
 * kleinste zuerst. Der Host gibt nur heraus, was gerade auf dem Feld liegt.
 */
import { alsBlock, blockLesen, fingerabdruck, type Bilddaten } from '../runde/bilddatei';
import { warte } from '../runde/kern';
import type { Leitung } from '../runde/vermittlung';
import type { Bildangabe } from './bilder';

/** Block und Takt wie gemessen für den Kartographen (kartograph/runde.ts): dichter verwirft der Ersatzdienst Nachrichten */
export const BILDWEG = { block: 96 * 1024, abstand: 120, nachfragen: 4_000 };
/** so oft bekommt dieselbe Person dasselbe Bild höchstens ganz: genug für alle Fehlversuche, aber nicht endlos */
const JE_PERSON = 6;
export interface Bildquelle { holen: (hash: string) => Promise<Bilddaten | null>; speichern: (b: Bilddaten) => Promise<unknown>; pruefen: (b: Bildangabe, daten: Uint8Array) => Promise<void>; /** Platz schaffen, nachdem etwas dazugekommen ist */ aufraeumen?: (gebraucht: string[]) => Promise<void> }
interface Umgebung {
  leitung: () => Leitung | null;
  /** Bilder, die auf dem Feld liegen */
  gebraucht: () => Bildangabe[];
  anHost: (x: Record<string, unknown>) => void;
  anAlle: (x: Record<string, unknown>) => void;
  /** Anteil je Bild, das noch unterwegs ist (0 bis 1); −1: kommt nicht */
  zeige: (laden: Record<string, number>) => void;
}
const anzahlVon = (b: Bildangabe) => Math.ceil(b.bytes / BILDWEG.block);

export class Bildweg {
  private lauf = 0;
  // Host
  private wunsch = new Map<string, Set<number>>();
  private sendet = false;
  /** Blöcke, die jemand von einem Bild schon angefordert hat */
  private geholt = new Map<string, number>();
  // Gast
  private da = new Set<string>();
  private kommtNicht = new Set<string>();
  private abruf: { bild: Bildangabe; teile: (Uint8Array | undefined)[]; zuletzt: number; fehlversuche: number } | null = null;
  private sucht = false;
  private nochmal = false;

  constructor(private um: Umgebung, private quelle: Bildquelle) {}

  /** Runde beginnt, endet oder verbindet sich neu */
  neu(ganz: boolean): void {
    this.wunsch.clear();
    this.geholt.clear();
    this.kommtNicht.clear();
    if (this.abruf) this.abruf.zuletzt = 0;
    if (ganz) { this.lauf++; this.da.clear(); this.abruf = null; this.sucht = false; }
  }

  // -------------------------------------------------------------- Host
  gewuenscht(hash: unknown, fehlt: unknown, wer = ''): void {
    const bild = this.um.gebraucht().find((b) => b.hash === hash);
    if (!bild) return;
    const n = anzahlVon(bild), schon = `${wer} ${bild.hash}`, bisher = this.geholt.get(schon) ?? 0;
    if (bisher >= n * JE_PERSON) return;
    const offen = this.wunsch.get(bild.hash) ?? new Set<number>();
    const nummern = Array.isArray(fehlt) ? [...new Set(fehlt)].filter((i): i is number => Number.isInteger(i) && i >= 0 && i < n) : Array.from({ length: n }, (_, i) => i);
    this.geholt.set(schon, bisher + nummern.length);
    for (const i of nummern) offen.add(i);
    if (offen.size) this.wunsch.set(bild.hash, offen);
    void this.sende();
  }
  private async sende(): Promise<void> {
    if (this.sendet) return;
    this.sendet = true;
    const { lauf } = this;
    while (lauf === this.lauf && this.wunsch.size) {
      const [hash, offen] = this.wunsch.entries().next().value!;
      const bild = this.um.gebraucht().find((b) => b.hash === hash), roh = bild && (await this.quelle.holen(hash))?.daten;
      if (bild && !roh) this.um.anAlle({ t: 'bildfehlt', hash });
      while (bild && roh && offen.size && lauf === this.lauf && this.wunsch.get(hash) === offen) {
        const l = this.um.leitung();
        if (!l) break;
        // im Hintergrund weckt der Browser nur etwa einmal je Sekunde: dann mehrere auf einmal
        for (let k = typeof document !== 'undefined' && document.visibilityState === 'hidden' ? 8 : 1; k > 0 && offen.size && !l.voll(); k--) {
          const i = Math.min(...offen);
          offen.delete(i);
          l.sendeBytes('bild', alsBlock(hash, i, anzahlVon(bild), roh.subarray(i * BILDWEG.block, (i + 1) * BILDWEG.block)));
        }
        await warte(BILDWEG.abstand);
      }
      if (this.wunsch.get(hash) === offen) this.wunsch.delete(hash);
    }
    this.sendet = false;
    if (lauf !== this.lauf && this.wunsch.size) void this.sende();
  }

  // -------------------------------------------------------------- Gast
  /** nach jeder Änderung am Feld: Fehlt ein Bild, wird es geholt */
  async pruefe(): Promise<void> {
    if (this.sucht) { this.nochmal = true; return; }
    this.sucht = true;
    const { lauf } = this;
    const noetig = this.um.gebraucht().sort((a, b) => a.bytes - b.bytes);
    if (this.abruf && !noetig.some((b) => b.hash === this.abruf!.bild.hash)) this.abruf = null;
    for (const bild of noetig) {
      if (this.abruf) break;
      if (this.da.has(bild.hash) || this.kommtNicht.has(bild.hash)) continue;
      const schon = await this.quelle.holen(bild.hash);
      if (lauf !== this.lauf) return;
      if (schon) this.da.add(bild.hash); else { this.abruf = { bild, teile: Array.from<Uint8Array | undefined>({ length: anzahlVon(bild) }), zuletzt: 0, fehlversuche: 0 }; this.frage(); }
    }
    this.sucht = false;
    // währenddessen kam etwas dazu
    if (this.nochmal) { this.nochmal = false; await this.pruefe(); return; }
    if (!this.abruf) this.um.leitung()?.hoere('bild', false);
    this.zeige();
  }
  takt(jetzt: number): void { if (this.abruf && jetzt - this.abruf.zuletzt > BILDWEG.nachfragen) this.frage(); }
  fehlt(hash: unknown): void {
    if (typeof hash !== 'string' || this.abruf?.bild.hash !== hash) return;
    this.kommtNicht.add(hash);
    this.abruf = null;
    void this.pruefe();
  }
  bytes(b: Uint8Array): void {
    const a = this.abruf, t = blockLesen(b);
    if (!a || !t || t.anzahl !== a.teile.length || t.nr >= t.anzahl || a.teile[t.nr] || !a.bild.hash.startsWith(t.anfang)) return;
    a.teile[t.nr] = t.daten;
    a.zuletzt = Date.now();
    this.zeige();
    if (a.teile.every(Boolean)) void this.fertig(a);
  }
  private frage(): void {
    const a = this.abruf, l = this.um.leitung();
    if (!a || !l) return;
    l.hoere('bild', true);
    a.zuletzt = Date.now();
    const fehlt = a.teile.flatMap((t, i) => (t ? [] : [i]));
    this.um.anHost({ t: 'bild?', hash: a.bild.hash, fehlt: fehlt.length === a.teile.length ? null : fehlt });
  }
  private async fertig(a: NonNullable<Bildweg['abruf']>): Promise<void> {
    a.zuletzt = Infinity;
    const roh = new Uint8Array(a.teile.reduce((n, t) => n + t!.length, 0));
    let i = 0;
    for (const t of a.teile) { roh.set(t!, i); i += t!.length; }
    let gut = false;
    try { if ((await fingerabdruck(roh)) === a.bild.hash) { await this.quelle.pruefen(a.bild, roh); gut = true; } } catch { /* unten */ }
    if (this.abruf !== a) return;
    if (gut) { await this.quelle.speichern({ hash: a.bild.hash, typ: a.bild.typ, daten: roh }); this.da.add(a.bild.hash); void this.quelle.aufraeumen?.(this.um.gebraucht().map((b) => b.hash)); } else if (++a.fehlversuche < 3) { a.teile.fill(undefined); this.frage(); return; } else this.kommtNicht.add(a.bild.hash);
    if (this.abruf !== a) return;
    this.abruf = null;
    await this.pruefe();
  }
  private zeige(): void {
    const laden: Record<string, number> = {};
    for (const b of this.um.gebraucht()) if (!this.da.has(b.hash)) laden[b.hash] = this.kommtNicht.has(b.hash) ? -1 : this.abruf?.bild.hash === b.hash ? this.abruf.teile.filter(Boolean).length / this.abruf.teile.length : 0;
    this.um.zeige(laden);
  }
}
