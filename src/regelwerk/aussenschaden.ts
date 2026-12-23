/**
 * Schaden von außen (GRW S. 174–178, 191): Brand-, Fall-, Hitze- und Kälteschaden, Ersticken, Überanstrengung,
 * Verhungern, Gifte mit Gegengift, Krankheiten mit Phasen, Ausdauertrunk. Alle Zahlen kommen aus dem Paket.
 */
import { nTicks } from './tickText';
import type { Katalog } from './katalog';
import { aktiverKatalog } from './bruecke';
import { erfolgsgrade, type ProbenErgebnis } from './proben';

const QUELLEN_ID = 'grw:regel:kampf-regeln:sonstige-schadensquellen';
const GIFTARTEN_ID = 'grw:regel:giftregeln:giftarten';
const GIFTWIRKUNG_ID = 'grw:regel:giftregeln:wirkung';
const KRANKHEIT_ID = 'grw:regel:krankheitsregeln:krankheiten';

export interface Zustandsangabe { name: string; stufe?: number; ursache?: string; dauer_ticks?: number }
export interface Minderungsprobe { fertigkeit: string; schwierigkeit: number; minderung: number; je_eg: number }
export interface QuellenStufe { stufe: number; name?: string; ab_m?: number; temperatur?: string; schaden: string; intervall?: string; zustaende: Zustandsangabe[] }
export interface Umweltquelle { stufen: QuellenStufe[]; probe?: Minderungsprobe; kleidung?: { name: string; stufe: number }[]; [k: string]: unknown }
export interface Schadensquellen {
  brand: Umweltquelle & { brennende_konstruktion_stufe: number; nasse_kleidung_stufe: number; beruehrung_mindestens_ticks: number };
  fall: Umweltquelle & { freiwillig_stufe: number; freiwillig_bis_m: number };
  hitze: Umweltquelle;
  kaelte: Umweltquelle;
  ersticken: { sekunden_je_kon: number; probe_alle_sekunden: number; fertigkeit: string; schwierigkeit: number; steigerung: number; taetigkeit_teiler: number; folge: Zustandsangabe };
  ueberanstrengung: { stunden_je_kon: number; mindestens: number; fertigkeit: string; schwierigkeit: number; steigerung: number; misslungen: { zustand: string; stufe: number; je_negativem_eg: number; betaeubung: number } };
  verhungern: { tage_je_kon: number; eingeschraenkt_faktor: number; folge: Zustandsangabe };
}

export function schadensquellen(k: Katalog | null = aktiverKatalog()): Schadensquellen | null {
  const s = k?.get(QUELLEN_ID)?.daten.strukturiert;
  return s?.brand && s?.fall && s?.hitze && s?.kaelte ? (s as Schadensquellen) : null;
}

/** Stufe der Quelle nach Änderungen (Kleidung, freiwilliger Sprung …), begrenzt auf die Tabelle; unter Stufe 1: kein Schaden */
export function quellenStufe(q: Umweltquelle, stufe: number, aenderung = 0): QuellenStufe | null {
  const n = stufe + aenderung;
  const max = Math.max(...q.stufen.map((s) => s.stufe));
  return n < 1 ? null : q.stufen.find((s) => s.stufe === Math.min(n, max)) ?? null;
}

/** Fallstufe aus der Höhe: höchste Stufe, deren Mindesthöhe erreicht ist */
export function fallStufe(q: Umweltquelle, hoeheM: number): number {
  let st = 0;
  for (const s of q.stufen) if (s.ab_m !== undefined && hoeheM >= s.ab_m) st = Math.max(st, s.stufe);
  return st;
}

/** Schadensminderung durch eine gelungene Probe: Minderung + je EG (misslungen: keine) */
export function probenMinderung(p: Minderungsprobe, e: ProbenErgebnis): number {
  return e.gelungen ? p.minderung + Math.max(0, e.eg) * p.je_eg : 0;
}

// ---------------------------------------------------------------- Gifte
export interface Gift { id: string; name: string; art: string; grad: number; zustaende: Zustandsangabe[]; dauer: string; dauerTicks?: number }
export interface GiftRegeln { jeGrad: number; festesErgebnis: number; stufeBasis: number; stufeJeEg: number; wirkungNachTicks: Record<string, number> }

export function giftRegeln(k: Katalog | null = aktiverKatalog()): GiftRegeln | null {
  const w = k?.get(GIFTWIRKUNG_ID)?.daten.strukturiert;
  const a = k?.get(GIFTARTEN_ID)?.daten.strukturiert;
  if (typeof w?.fertigkeitswert_je_grad !== 'number') return null;
  return { jeGrad: w.fertigkeitswert_je_grad, festesErgebnis: w.festes_ergebnis, stufeBasis: w.stufe_basis, stufeJeEg: w.stufe_je_eg, wirkungNachTicks: a?.wirkung_nach_ticks ?? {} };
}

export function gifte(k: Katalog | null = aktiverKatalog()): Gift[] {
  if (!k) return [];
  return k.nachTyp('gift').filter((e) => Array.isArray(e.daten.zustaende) && typeof e.daten.grad === 'number')
    .map((e) => ({ id: e.id, name: e.name, art: e.daten.art, grad: e.daten.grad, zustaende: e.daten.zustaende, dauer: e.daten.dauer ?? '', dauerTicks: e.daten.dauer_ticks }));
}

/**
 * Giftprobe (GRW S. 175–176): vierfacher Grad + Wurf (oder festes Ergebnis) gegen den Körperlichen Widerstand;
 * Zustände mit Stufen: Stufe 1 plus 1 je EG.
 */
export function giftProbe(grad: number, wurf: number | null, kw: number, zustaende: Zustandsangabe[], k: Katalog | null = aktiverKatalog()):
  { wert: number; wirkt: boolean; eg: number; zustaende: Zustandsangabe[] } | null {
  const r = giftRegeln(k);
  if (!r) return null;
  const wert = r.jeGrad * grad + (wurf ?? r.festesErgebnis);
  const e = erfolgsgrade(wert, kw, false, false, k);
  const stufe = r.stufeBasis + Math.max(0, e.eg) * r.stufeJeEg;
  return { wert, wirkt: e.gelungen, eg: e.eg, zustaende: e.gelungen ? zustaende.map((z) => (z.stufe !== undefined || stufigeZustaende(k).has(z.name) ? { ...z, stufe: (z.stufe ?? 0) > 0 ? Math.max(z.stufe!, stufe) : stufe } : z)) : [] };
}

/** Zustände mit Stufen laut Paket */
export function stufigeZustaende(k: Katalog | null = aktiverKatalog()): Set<string> {
  return new Set((k?.nachTyp('zustand') ?? []).filter((e) => e.daten.hat_stufe === true).map((e) => e.name));
}

/** Gegengifte und andere Alchemika mit Spielwirkung (GRW S. 191) */
export function gegengifte(k: Katalog | null = aktiverKatalog()): { id: string; name: string; bisGrad: number }[] {
  return (k?.nachTyp('alchemikum') ?? []).filter((e) => typeof e.daten.strukturiert?.gegengift_bis_grad === 'number')
    .map((e) => ({ id: e.id, name: e.name, bisGrad: e.daten.strukturiert.gegengift_bis_grad })).sort((a, b) => a.bisGrad - b.bisGrad);
}

export function zustandsHeilmittel(k: Katalog | null = aktiverKatalog()): { id: string; name: string; zustand: string; stufen: number }[] {
  return (k?.nachTyp('alchemikum') ?? []).filter((e) => e.daten.strukturiert?.heilt_zustand)
    .map((e) => ({ id: e.id, name: e.name, zustand: e.daten.strukturiert.heilt_zustand.name, stufen: e.daten.strukturiert.heilt_zustand.stufen }));
}

// ---------------------------------------------------------------- Krankheiten
export interface KrankheitsPhase { phase: number; startphase?: boolean; text: string; zustaende: Zustandsangabe[]; lp_kanalisiert?: number; kw_aenderung?: number }
export interface Krankheit { name: string; buch_seite: number; grad: number; infektionsart: string; auskurieren: { fertigkeit: string; schwierigkeit: number }; intervall_ruhephasen: number; phasen: KrankheitsPhase[]; besonderheiten?: string }
export interface KrankheitsRegeln { jeGrad: number; hoechstdauerWochenJeGrad: number; verlauf: { bis_eg: number | null; phasen: number }[]; zweiteProbeSchlechtestens: number; krankheiten: Krankheit[] }

export function krankheitsRegeln(k: Katalog | null = aktiverKatalog()): KrankheitsRegeln | null {
  const s = k?.get(KRANKHEIT_ID)?.daten.strukturiert;
  if (typeof s?.infektion_je_grad !== 'number' || !Array.isArray(s.krankheiten)) return null;
  return { jeGrad: s.infektion_je_grad, hoechstdauerWochenJeGrad: s.hoechstdauer_wochen_je_grad, verlauf: s.auskurieren_verlauf, zweiteProbeSchlechtestens: s.zweite_probe_am_tag_schlechtestens_phasen, krankheiten: s.krankheiten };
}

/** Infektionswurf: vierfacher Grad + 2W10 gegen den Körperlichen Widerstand */
export function infektion(grad: number, wurf: number, kw: number, k: Katalog | null = aktiverKatalog()): { wert: number; infiziert: boolean } | null {
  const r = krankheitsRegeln(k);
  if (!r) return null;
  const wert = r.jeGrad * grad + wurf;
  return { wert, infiziert: wert >= kw };
}

/** Phasenänderung nach der Auskurierenprobe (positiv: schlimmer); die zweite Probe am Tag macht es nicht schlimmer */
export function auskurieren(e: ProbenErgebnis, zweiteProbeAmTag = false, k: Katalog | null = aktiverKatalog()): number | null {
  const r = krankheitsRegeln(k);
  if (!r) return null;
  const z = r.verlauf.find((v) => v.bis_eg === null || e.eg <= v.bis_eg);
  if (!z) return null;
  return zweiteProbeAmTag ? Math.min(z.phasen, r.zweiteProbeSchlechtestens) : z.phasen;
}

export function startphase(kr: Krankheit): number {
  return kr.phasen.find((p) => p.startphase)?.phase ?? kr.phasen[0]?.phase ?? 1;
}

// ---------------------------------------------------------------- Zustände eintragen und wieder entfernen
export interface ZustandsCond { id: string; key: string; level?: number; note?: string }
export interface ZustandsAnteil { id: string; stufe?: number }

/**
 * Zustände eintragen: Stufen gleicher Zustände addieren sich (GRW S. 168), Sterbend und stufenlose Zustände stehen einzeln.
 * `einmalig`: ein Zustand derselben Quelle (gleiche Notiz) wird nicht noch einmal vergeben (Hitze, Kälte: GRW S. 174–175).
 * Liefert die Anteile, damit Gegengift oder Phasenwechsel genau diese Stufen wieder entfernen können.
 */
export function zustaendeHinzu<C extends ZustandsCond>(conds: C[], neu: Zustandsangabe[], note: string, neueId: () => string, einmalig = false):
  { conds: C[]; anteile: ZustandsAnteil[] } {
  let out = [...conds];
  const anteile: ZustandsAnteil[] = [];
  for (const z of neu) {
    const n = z.ursache ? `${note} (${z.ursache})` : note;
    const nn = z.dauer_ticks ? `${n}, ${nTicks(z.dauer_ticks)}` : n;
    if (einmalig && out.some((c) => c.key === z.name && c.note === nn)) continue;
    const vorhanden = z.stufe !== undefined && z.name !== 'Sterbend' ? out.find((c) => c.key === z.name) : undefined;
    if (vorhanden) {
      out = out.map((c) => (c === vorhanden ? { ...c, level: (c.level ?? 1) + z.stufe! } : c));
      anteile.push({ id: vorhanden.id, stufe: z.stufe });
    } else if (z.stufe === undefined && out.some((c) => c.key === z.name)) {
      continue;
    } else {
      const id = neueId();
      out.push({ id, key: z.name, ...(z.stufe !== undefined ? { level: z.stufe } : {}), note: nn } as C);
      anteile.push({ id, ...(z.stufe !== undefined ? { stufe: z.stufe } : {}) });
    }
  }
  return { conds: out, anteile };
}

/** eingetragene Anteile wieder abziehen: Stufen senken, Zustand ohne Stufe oder bei 0 entfernen */
export function zustaendeEntfernen<C extends ZustandsCond>(conds: C[], anteile: ZustandsAnteil[]): C[] {
  let out = [...conds];
  for (const a of anteile) {
    out = out.flatMap((c) => {
      if (c.id !== a.id) return [c];
      if (a.stufe === undefined || c.level === undefined) return [];
      const rest = c.level - a.stufe;
      return rest > 0 ? [{ ...c, level: rest }] : [];
    });
  }
  return out;
}
