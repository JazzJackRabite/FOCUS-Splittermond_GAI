/**
 * Merkmale von Kreaturen mit Wirkung im Spiel (GRW S. 263–265): Risiko- und Sicherheitswurf nur mit Taktiker, Dämmer- und
 * Dunkelsicht, Erschöpfungsresistenz, Schmerzimmunität und -resistenz, Resistenz und Verwundbarkeit gegen Schadensarten,
 * Feigling, Konzentrationsstärke. Werte aus den Einträgen vom Typ `monstermerkmal` (`strukturiert`) und der Regel
 * „Erläuterung der Werteangaben“ (`strukturiert.kreaturen_nur_standardwurf`).
 */
import type { Katalog } from './katalog';
import type { Eintrag } from './typen';
import { aktiverKatalog, norm } from './bruecke';
import { quelleText } from './relikte';
import type { Resistenz } from './spieltisch';

const WERTEANGABEN = 'grw:regel:welt-regeln:erlaeuterung-der-werteangaben';

export interface Merkmal { eintrag: Eintrag; parameter?: string; stufe?: number; text: string }

/** Merkmal aus dem Werteblock („Resistenz gegen Feuerschaden 2“, „Erschöpfungsresistenz 4“, „Furchterregend (15)“) */
export function merkmalLesen(text: string, k: Katalog | null = aktiverKatalog()): Merkmal | null {
  if (!k) return null;
  const t = text.trim();
  let best: Eintrag | null = null;
  for (const e of k.nachTyp('monstermerkmal')) {
    if (norm(t).startsWith(norm(e.name)) && (!best || e.name.length > best.name.length)) best = e;
  }
  if (!best) return null;
  const rest = t.slice(best.name.length).trim();
  const m = rest.match(/^(.*?)\s*\(?(\d+)\)?$/);
  const parameter = (m ? m[1] : rest).trim() || undefined;
  return { eintrag: best, parameter, stufe: m ? Number(m[2]) : undefined, text: t };
}

export interface KreaturWerte {
  /** Grund, warum nur Standardwürfe erlaubt sind; null mit Taktiker oder ohne Regel */
  nurStandardwurf: string | null;
  licht: { stufen: number; nichtAbStufe: number; quellen: string[] } | null;
  keineLichtabzuege: string | null;
  erschoepftSenken: { zustand: string; stufen: number; quelle: string } | null;
  keineWundabzuege: string | null;
  wundabzugMinderung: { wert: number; quelle: string } | null;
  resistenzen: Resistenz[];
  feigling: { fertigkeit: string; schwierigkeiten: number[]; quelle: string } | null;
  konzentration: { fertigkeit: string; wert: number; quelle: string } | null;
  /** Zustände, gegen die das Wesen immun ist (Name des Zustands, Merkmal) */
  immunZustaende: { zustand: string; quelle: string }[];
  /** immun gegen Gift bzw. Fallschaden: Merkmal */
  immunGift: string | null;
  immunFallschaden: string | null;
}

/** Wirkungen der Merkmale einer Kreatur */
export function kreaturWerte(merkmale: string[], k: Katalog | null = aktiverKatalog()): KreaturWerte {
  const w: KreaturWerte = { nurStandardwurf: null, licht: null, keineLichtabzuege: null, erschoepftSenken: null, keineWundabzuege: null, wundabzugMinderung: null,
    resistenzen: [], feigling: null, konzentration: null, immunZustaende: [], immunGift: null, immunFallschaden: null };
  if (!k) return w;
  const gelesen = merkmale.map((m) => merkmalLesen(m, k)).filter((x): x is Merkmal => !!x);
  const st = (m: Merkmal) => (m.eintrag.daten.strukturiert ?? {}) as Record<string, any>;
  const name = (m: Merkmal) => m.eintrag.name;
  const regel = k.get(WERTEANGABEN);
  if ((regel?.daten.strukturiert as { kreaturen_nur_standardwurf?: boolean } | undefined)?.kreaturen_nur_standardwurf && !gelesen.some((m) => st(m).risiko_und_sicherheitswurf)) {
    w.nurStandardwurf = `Kreatur ohne Merkmal mit Risiko- und Sicherheitswurf (${quelleText(k, regel!)})`;
  }
  for (const m of gelesen) {
    const d = st(m);
    if (typeof d.licht_stufen_besser === 'number') w.licht = { stufen: d.licht_stufen_besser, nichtAbStufe: d.nicht_ab_stufe ?? Infinity, quellen: [name(m)] };
    if (d.keine_lichtabzuege) w.keineLichtabzuege = name(m);
    if (d.zustand_stufen_senken && m.stufe) {
      const z = k.get(d.zustand_stufen_senken.zustand)?.name;
      if (z) w.erschoepftSenken = { zustand: z, stufen: m.stufe * (d.zustand_stufen_senken.je_merkmalsstufe ?? 1), quelle: m.text };
    }
    if (d.keine_wundabzuege) w.keineWundabzuege = name(m);
    if (typeof d.wundabzug_minderung === 'number') w.wundabzugMinderung = { wert: d.wundabzug_minderung, quelle: name(m) };
    if (typeof d.schaden_gesenkt_je_merkmalsstufe === 'number' && m.parameter && m.stufe) w.resistenzen.push({ schadensart: m.parameter, wert: m.stufe * d.schaden_gesenkt_je_merkmalsstufe, quelle: m.text });
    if (typeof d.schaden_faktor === 'number' && m.parameter) w.resistenzen.push({ schadensart: m.parameter, wert: 0, faktor: d.schaden_faktor, quelle: m.text });
    if (d.gesundheitsstufe_verloren_probe) {
      const f = k.get(d.gesundheitsstufe_verloren_probe.fertigkeit)?.name;
      if (f) w.feigling = { fertigkeit: f, schwierigkeiten: d.gesundheitsstufe_verloren_probe.schwierigkeiten, quelle: name(m) };
    }
    for (const z of (d.immun_zustaende ?? []) as string[]) { const n = k.get(z)?.name; if (n) w.immunZustaende.push({ zustand: n, quelle: name(m) }); }
    if (d.immun_gift) w.immunGift = name(m);
    if (d.immun_fallschaden) w.immunFallschaden = name(m);
    if (d.konzentration_bonus) {
      const f = k.get(d.konzentration_bonus.fertigkeit)?.name;
      if (f) w.konzentration = { fertigkeit: f, wert: d.konzentration_bonus.wert, quelle: name(m) };
    }
  }
  return w;
}

/** Wundabzug mit Schmerzimmunität bzw. -resistenz */
export function kreaturWundabzug(wundabzug: number, w: KreaturWerte): number {
  if (w.keineWundabzuege) return 0;
  if (w.wundabzugMinderung && wundabzug) return Math.sign(wundabzug) * Math.max(0, Math.abs(wundabzug) - w.wundabzugMinderung.wert);
  return wundabzug;
}

/** Zustände, wie sie zählen: ohne die, gegen die das Wesen immun ist; Erschöpft um die Stufen der Erschöpfungsresistenz gesenkt (Liste bleibt unverändert) */
export function kreaturZustaende<Z extends { key: string; level?: number }>(zustaende: Z[], w: KreaturWerte): Z[] {
  const s = w.erschoepftSenken;
  // Immunität gegen Zustände (Betäubungsimmunität, Körperlos): solche Zustände wirken nicht
  const ohne = (w.immunZustaende ?? []).length ? zustaende.filter((z) => !w.immunZustaende.some((i) => i.zustand === z.key)) : zustaende;
  if (!s) return ohne;
  return ohne.flatMap((z) => (z.key === s.zustand ? ((z.level ?? 1) - s.stufen > 0 ? [{ ...z, level: (z.level ?? 1) - s.stufen }] : []) : [z]));
}

/** Feigling: Schwierigkeit der Probe, wenn das Wesen seine n-te Gesundheitsstufe verliert (ab 1) */
export function feiglingSchwierigkeit(w: KreaturWerte, verloreneStufen: number): number | null {
  const f = w.feigling;
  if (!f || verloreneStufen < 1) return null;
  return f.schwierigkeiten[Math.min(verloreneStufen, f.schwierigkeiten.length) - 1];
}
