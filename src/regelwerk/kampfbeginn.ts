/**
 * Initiativwurf (GRW S. 157), Überraschung (S. 158) und Zusammenarbeit im Kampf (S. 167). Zahlen aus dem Paket
 * (`strukturiert.initiative_wurf`, `ueberrascht`, `hilfsangriff`, bei Meisterschaften `zusammenarbeit_kampf`; Datenseite kernregeln.py).
 * Das Tool sagt nur das Startfeld bzw. den Beitrag an; die Tickleiste führt die Spielleitung.
 */
import type { Katalog } from './katalog';
import { aktiverKatalog } from './bruecke';
import { quelleText } from './relikte';
import type { CharakterWirkung } from './wirkungen';

const ID = {
  beginn: 'grw:regel:kampf-regeln:kampfbeginn-und-initiative',
  hinterhalt: 'grw:regel:kampf-regeln:hinterhalt-und-ueberraschung',
  zusammen: 'grw:regel:kampf-regeln:zusammenarbeit-im-kampf',
} as const;
const zahl = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);
const st = (id: string, k: Katalog | null) => k?.get(id)?.daten.strukturiert;
const q = (id: string, k: Katalog | null) => { const e = k?.get(id); return k && e ? quelleText(k, e) : 'GRW'; };

export interface InitiativRegel {
  /** Würfel, deren Ergebnis von der Initiative abgezogen wird */
  anzahl: number;
  seiten: number;
  quelle: string;
  /** Ticks, die ein Überraschter zu seiner Initiative addiert */
  ueberraschtTicks: number | null;
  ueberraschtQuelle: string;
}

/** Regel für den Initiativwurf; null ohne Paketwerte */
export function initiativRegel(k: Katalog | null = aktiverKatalog()): InitiativRegel | null {
  const w = st(ID.beginn, k)?.initiative_wurf;
  const a = zahl(w?.anzahl), s = zahl(w?.seiten);
  if (!a || !s) return null;
  return { anzahl: a, seiten: s, quelle: q(ID.beginn, k), ueberraschtTicks: zahl(st(ID.hinterhalt, k)?.ueberrascht?.initiative_ticks) ?? null, ueberraschtQuelle: q(ID.hinterhalt, k) };
}

/** Summe der Würfel des Initiativwurfs */
export function initiativWuerfel(r: InitiativRegel, rnd: () => number = Math.random): number {
  let s = 0;
  for (let i = 0; i < r.anzahl; i++) s += Math.floor(rnd() * r.seiten) + 1;
  return s;
}

/** Startfeld: Initiative − Wurf, dazu Änderungen (Überrascht +, Boni auf die Initiative −); darf negativ sein */
export function startfeld(initiative: number, wurf: number, aenderungen: number[] = []): number {
  return aenderungen.reduce((s, x) => s + x, initiative - wurf);
}

/** Initiative aus einem Wertekasten („7-1W6“, „–1-1W6“); null, wenn keine Zahl vorn steht */
export function initiativeAusText(text: string | number | undefined | null): number | null {
  const m = String(text ?? '').replace(/[−–]/g, '-').match(/^\s*(-?\d+)/);
  return m ? Number(m[1]) : null;
}

/** Wirkungen auf die Initiative, die nur in einer Lage gelten (z. B. im Wasser): im Dialog wählbar. `wert` negativ = früher dran */
export function initiativeInLage(liste: CharakterWirkung[] | undefined): { id: string; name: string; wert: number; bedingung: string }[] {
  return (liste ?? []).filter((c) => c.status === 'bedingt' && c.wirkung.bezug === 'INI' && typeof c.wirkung.wert === 'number')
    .map((c) => ({
      id: c.quelle, name: c.quelleName, bedingung: String(c.wirkung.bedingung ?? ''),
      wert: (c.wirkung.art === 'wert_gesenkt' || c.wirkung.art === 'bonus' ? -1 : 1) * (c.wirkung.wert as number),
    }));
}

export interface HelferRegel {
  ticks: number;
  /** Änderung der Verteidigung des Ziels beim Hilfsangriff */
  verteidigung: number;
  bonus: number;
  jeEg: number;
  quelle: string;
}

/** Zusammenarbeit im Kampf: Hilfsangriff; null ohne Paketwerte */
export function helferRegel(k: Katalog | null = aktiverKatalog()): HelferRegel | null {
  const h = st(ID.zusammen, k)?.hilfsangriff;
  const t = zahl(h?.ticks), v = zahl(h?.verteidigung), b = zahl(h?.bonus), j = zahl(h?.je_eg);
  return t === undefined || v === undefined || b === undefined || j === undefined ? null : { ticks: t, verteidigung: v, bonus: b, jeEg: j, quelle: q(ID.zusammen, k) };
}

/** Beitrag des Hilfsangriffs für den Hauptangreifer: gelungen +1 (+1 je EG), misslungen −1 (−1 je negativem EG) */
export function beitragImKampf(gelungen: boolean, eg: number, r: HelferRegel): number {
  return gelungen ? r.bonus + Math.max(0, eg) * r.jeEg : -(r.bonus + Math.max(0, -eg) * r.jeEg);
}

export interface HelferMeisterschaften {
  /** andere Fertigkeit statt der Kampffertigkeit */
  fertigkeit?: { name: string; quelle: string };
  /** anderer Widerstand statt der gesenkten Verteidigung */
  widerstand?: { wert: 'GW' | 'KW'; aenderung: number; quelle: string };
}

/** Meisterschaften, die beim Helfen eine andere Fertigkeit oder einen anderen Widerstand erlauben */
export function helferMeisterschaften(meisterschaftIds: string[], k: Katalog | null = aktiverKatalog()): HelferMeisterschaften {
  const out: HelferMeisterschaften = {};
  for (const id of meisterschaftIds) {
    const z = st(id, k)?.zusammenarbeit_kampf;
    if (!z) continue;
    const quelle = k?.get(id)?.name ?? '';
    const f = typeof z.fertigkeit === 'string' ? k?.get(z.fertigkeit)?.name : undefined;
    if (f) out.fertigkeit = { name: f, quelle };
    if (z.widerstand === 'GW' || z.widerstand === 'KW') out.widerstand = { wert: z.widerstand, aenderung: zahl(z.verteidigung) ?? 0, quelle };
  }
  return out;
}
