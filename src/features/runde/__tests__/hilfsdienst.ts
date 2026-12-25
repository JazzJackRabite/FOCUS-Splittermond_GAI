/** Kleiner MQTT-Dienst im Speicher für die Tests: verteilt Nachrichten zwischen Verbindungen derselben Adresse */
import { paket, paketleser, senden, themaUndInhalt } from '../vermittlung';

const textAb = (b: Uint8Array, i: number): [Uint8Array, number] => { const n = (b[i] << 8) | b[i + 1]; return [b.slice(i + 2, i + 2 + n), i + 2 + n]; };
const lesbar = (b: Uint8Array) => new TextDecoder().decode(b);

/** Schlüsselpaar einer Runde, wie es im Merkzettel des Browsers steht */
export const schluesselpaarVon = (r: object): string => (r as { schluesselpaar: { text: string } }).schluesselpaar.text;

export class Hilfsdienst {
  verbindungen = new Set<FalscherSocket>();
  /** alles, was der Dienst zu sehen bekommt */
  mitschnitt: { thema: string; inhalt: Uint8Array }[] = [];
  aus = false;
  /** weist eine Verbindung ab, nachdem sie sich vorgestellt hat */
  lehntAb?: (v: FalscherSocket) => boolean;
  verteile(thema: string, inhalt: Uint8Array) {
    this.mitschnitt.push({ thema, inhalt });
    for (const v of this.verbindungen) if (v.themen.has(thema)) v.gib(senden(thema, inhalt));
  }
  ausfall() { this.aus = true; for (const v of [...this.verbindungen]) v.abriss(); }
}
export const dienste = new Map<string, Hilfsdienst>();

export class FalscherSocket {
  readyState = 0;
  binaryType = '';
  bufferedAmount = 0;
  onopen: (() => void) | null = null; onclose: (() => void) | null = null; onerror: (() => void) | null = null;
  onmessage: ((e: { data: ArrayBuffer }) => void) | null = null;
  themen = new Set<string>();
  /** über welche Verbindung welches Thema gesendet wurde */
  gesendet: string[] = [];
  abschied: { thema: string; inhalt: Uint8Array } | null = null;
  private lies = paketleser();
  private dienst: Hilfsdienst | undefined;
  constructor(adresse: string) {
    this.dienst = dienste.get(adresse);
    setTimeout(() => {
      if (!this.dienst || this.dienst.aus) { this.readyState = 3; this.onerror?.(); return; }
      this.readyState = 1; this.dienst.verbindungen.add(this); this.onopen?.();
    }, 0);
  }
  /** Pakete kommen in Stücken an, wie im echten Netz möglich */
  gib(b: Uint8Array) { for (const teil of [b.slice(0, 3), b.slice(3)]) if (teil.length) setTimeout(() => { if (this.readyState === 1) this.onmessage?.({ data: teil.slice().buffer as ArrayBuffer }); }, 0); }
  send(b: Uint8Array) {
    for (const p of this.lies(new Uint8Array(b))) {
      const art = p.kopf >> 4;
      if (art === 1) {
        let i = 10, t: Uint8Array, m: Uint8Array;
        // ohne Abschiedsnachricht: Verbindung nur für Bilder
        if (p.rumpf[7] & 4) { [, i] = textAb(p.rumpf, i); [t, i] = textAb(p.rumpf, i); [m, i] = textAb(p.rumpf, i); this.abschied = { thema: lesbar(t), inhalt: m }; }
        if (this.dienst?.lehntAb?.(this)) { this.abriss(); return; }
        this.gib(paket(0x20, new Uint8Array([0, 0])));
      } else if (art === 8) {
        const antwort = [p.rumpf[0], p.rumpf[1]];
        for (let i = 2; i < p.rumpf.length;) { let t: Uint8Array; [t, i] = textAb(p.rumpf, i); i++; this.themen.add(lesbar(t)); antwort.push(0); }
        this.gib(paket(0x90, new Uint8Array(antwort)));
      } else if (art === 10) { for (let i = 2; i < p.rumpf.length;) { let t: Uint8Array; [t, i] = textAb(p.rumpf, i); this.themen.delete(lesbar(t)); } } else if (art === 3) { const { thema, inhalt } = themaUndInhalt(p.rumpf); this.gesendet.push(thema); this.dienst?.verteile(thema, inhalt); } else if (art === 14) this.abschied = null;
    }
  }
  close() { if (this.readyState < 2) this.abriss(); }
  abriss() {
    this.readyState = 3;
    this.dienst?.verbindungen.delete(this);
    if (this.abschied && !this.dienst?.aus) this.dienst?.verteile(this.abschied.thema, this.abschied.inhalt);
    this.abschied = null;
    this.onclose?.();
  }
}
