/**
 * Probenregeln aus dem GRW-Paket (GRW S. 16–20): Würfelarten, Patzer, Triumph, Erfolgsgrade und ihre Einstufung.
 * Gemeinsam für Fertigkeitsproben, Angriffe und Zauber. Ohne Paket gibt es weder Erfolgsgrade noch Patzer oder Triumph.
 */
import type { Katalog } from './katalog';
import { aktiverKatalog } from './bruecke';

const EG_ID = 'grw:regel:proben-regeln:erfolgsgrade-eg';
const PATZER_ID = 'grw:regel:proben-regeln:patzer';
const TRIUMPH_ID = 'grw:regel:proben-regeln:triumph';
const WURF_IDS = { standard: 'grw:regel:proben-regeln:der-standardwurf', safe: 'grw:regel:proben-regeln:der-sicherheitswurf', risk: 'grw:regel:proben-regeln:risikowurf' } as const;

export interface Probenregeln {
  punkteJeEg: number;
  patzerSummeHoechstens: number;
  patzerEg: number;
  patzerEgHoechstens: number;
  triumphSummeMindestens: number;
  triumphEg: number;
  /** Anzahl W10 je Wurfart (Standard-, Sicherheits-, Risikowurf) */
  wuerfel: { standard: number; safe: number; risk: number };
  /** Einstufung nach Erfolgsgraden: von oben nach unten, erste passende Stufe gilt */
  stufen: { egMin: number; egMax: number; nurBeiDifferenz?: 'positiv' | 'negativ'; einstufung: string }[];
  /** ohne Fertigkeitspunkte höchstens so viele EG (Triumph ausgenommen); null: keine Grenze im Paket */
  ohnePunkteEgHoechstens: number | null;
  /** knapp misslungen wahlweise als Misserfolg mit diesen EG; null: nicht im Paket */
  knappWahlEg: number | null;
  quelle: string;
}


/** „5 und mehr“, „3 bis 4“, „0“, „-1 bis -2“, „-5 und mehr“ in Grenzen übersetzen */
function egBereich(text: string): [number, number] | null {
  const t = text.replace(/−/g, '-').trim();
  let m = t.match(/^(-?\d+)\s*bis\s*(-?\d+)$/);
  if (m) { const a = +m[1], b = +m[2]; return [Math.min(a, b), Math.max(a, b)]; }
  m = t.match(/^(-?\d+)\s*und mehr$/);
  if (m) { const a = +m[1]; return a < 0 ? [-Infinity, a] : [a, Infinity]; }
  m = t.match(/^(-?\d+)$/);
  if (m) return [+m[1], +m[1]];
  return null;
}

const CACHE = new WeakMap<Katalog, Probenregeln>();
const anzahlW10 = (t: unknown): number | undefined => { const m = typeof t === 'string' ? t.match(/^(\d+)W10$/) : null; return m ? +m[1] : undefined; };

export function probenregeln(k: Katalog | null = aktiverKatalog()): Probenregeln {
  if (k && CACHE.has(k)) return CACHE.get(k)!;
  const eg = k?.get(EG_ID)?.daten.strukturiert;
  const pa = k?.get(PATZER_ID)?.daten.strukturiert;
  const tr = k?.get(TRIUMPH_ID)?.daten.strukturiert;
  let stufen: Probenregeln['stufen'] = [];
  if (Array.isArray(eg?.stufen)) {
    const s = (eg.stufen as { differenz: string; eg: string; einstufung: string }[]).map((x) => {
      const b = egBereich(x.eg); if (!b) return null;
      const neg = /^-/.test(x.differenz.replace(/^ab\s*/, '').trim());
      return { egMin: b[0], egMax: b[1], ...(b[0] === 0 && b[1] === 0 ? { nurBeiDifferenz: neg ? 'negativ' as const : 'positiv' as const } : {}), einstufung: x.einstufung };
    });
    if (s.every(Boolean)) stufen = s as Probenregeln['stufen'];
  }
  const r: Probenregeln = {
    punkteJeEg: eg?.punkte_je_eg ?? Infinity,
    patzerSummeHoechstens: pa?.summe_hoechstens ?? -Infinity,
    patzerEg: pa?.eg_aenderung ?? 0,
    patzerEgHoechstens: pa?.eg_hoechstens ?? 0,
    triumphSummeMindestens: tr?.summe_mindestens ?? Infinity,
    triumphEg: tr?.eg_aenderung ?? 0,
    wuerfel: {
      standard: anzahlW10(k?.get(WURF_IDS.standard)?.daten.strukturiert?.wuerfel) ?? 0,
      safe: anzahlW10(k?.get(WURF_IDS.safe)?.daten.strukturiert?.wuerfel) ?? 0,
      risk: anzahlW10(k?.get(WURF_IDS.risk)?.daten.strukturiert?.wuerfel) ?? 0,
    },
    stufen,
    ohnePunkteEgHoechstens: typeof eg?.ohne_fertigkeitspunkte_eg_hoechstens === 'number' ? eg.ohne_fertigkeitspunkte_eg_hoechstens : null,
    knappWahlEg: typeof eg?.knapp_misslungen_wahl_eg === 'number' ? eg.knapp_misslungen_wahl_eg : null,
    quelle: 'GRW S. 17–18',
  };
  if (k) CACHE.set(k, r);
  return r;
}

export interface ProbenErgebnis {
  differenz: number;
  /** Erfolgsgrade mit Patzer bzw. Triumph; negativ bei Misslingen */
  eg: number;
  gelungen: boolean;
  einstufung: string;
  patzer: boolean;
  triumph: boolean;
}

/**
 * Erfolgsgrade einer Probe (GRW S. 17–18): je volle 3 Punkte über bzw. unter der Schwierigkeit ein EG (−1/−2 sind 0 EG,
 * knapp misslungen). Patzer: immer misslungen, EG −3, höchstens −1. Triumph: +3 EG, nur wenn die Probe rechnerisch gelingt.
 */
export function erfolgsgrade(gesamt: number, schwierigkeit: number, patzer = false, triumph = false, k: Katalog | null = aktiverKatalog()): ProbenErgebnis {
  const r = probenregeln(k);
  const differenz = gesamt - schwierigkeit;
  let eg = Math.trunc(differenz / r.punkteJeEg) || 0; // keine −0
  let gelungen = differenz >= 0;
  let triumphWirkt = false;
  if (patzer) { eg = Math.min(eg + r.patzerEg, r.patzerEgHoechstens); gelungen = false; }
  else if (triumph && gelungen) { eg += r.triumphEg; triumphWirkt = true; }
  const stufe = r.stufen.find((s) => eg >= s.egMin && eg <= s.egMax && (!s.nurBeiDifferenz || (s.nurBeiDifferenz === 'positiv') === gelungen));
  return { differenz, eg, gelungen, einstufung: stufe?.einstufung ?? (gelungen ? 'Gelungen' : 'Misslungen'), patzer, triumph: triumphWirkt };
}

const einstufen = (r: Probenregeln, eg: number, gelungen: boolean) =>
  r.stufen.find((s) => eg >= s.egMin && eg <= s.egMax && (!s.nurBeiDifferenz || (s.nurBeiDifferenz === 'positiv') === gelungen))?.einstufung ?? (gelungen ? 'Gelungen' : 'Misslungen');

/** Probe ohne Fertigkeitspunkte (GRW S. 18): höchstens 0 EG; die EG eines Triumphs zählen trotzdem voll */
export function ohnePunkteBegrenzen(e: ProbenErgebnis, k: Katalog | null = aktiverKatalog()): ProbenErgebnis {
  const r = probenregeln(k);
  if (r.ohnePunkteEgHoechstens === null || !e.gelungen) return e;
  const triumph = e.triumph ? r.triumphEg : 0;
  const eg = Math.min(e.eg - triumph, r.ohnePunkteEgHoechstens) + triumph;
  return eg === e.eg ? e : { ...e, eg, einstufung: einstufen(r, eg, true) };
}

/** Höchstens `max` EG (Gruppierte Fertigkeiten, GRW S. 93); die EG eines Triumphs zählen voll. null: keine Grenze */
export function egBegrenzen(e: ProbenErgebnis, max: number | null, k: Katalog | null = aktiverKatalog()): ProbenErgebnis {
  if (max === null || !e.gelungen) return e;
  const r = probenregeln(k);
  const triumph = e.triumph ? r.triumphEg : 0;
  const eg = Math.min(e.eg - triumph, max) + triumph;
  return eg === e.eg ? e : { ...e, eg, einstufung: einstufen(r, eg, true) };
}

/** Knapp misslungen wahlweise als Misserfolg mit −1 EG (GRW S. 17); null, wenn die Probe nicht knapp misslungen ist */
export function knappAlsMisserfolg(e: ProbenErgebnis, k: Katalog | null = aktiverKatalog()): ProbenErgebnis | null {
  const r = probenregeln(k);
  if (r.knappWahlEg === null || e.gelungen || e.patzer || e.eg !== 0) return null;
  return { ...e, eg: r.knappWahlEg, einstufung: einstufen(r, r.knappWahlEg, false) };
}

/** Grenzen für Patzer und Triumph beim Würfeln */
export function wurfgrenzen(k: Katalog | null = aktiverKatalog()): { patzer: number; triumph: number; wuerfel: Probenregeln['wuerfel'] } {
  const r = probenregeln(k);
  return { patzer: r.patzerSummeHoechstens, triumph: r.triumphSummeMindestens, wuerfel: r.wuerfel };
}

// ---------------------------------------------------------------
// Schwierigkeit, erweiterte, vergleichende Proben und Zusammenarbeit (GRW S. 17–21)
// ---------------------------------------------------------------
const SCHWIERIGKEIT_ID = 'grw:regel:proben-regeln:die-schwierigkeit';
const ERWEITERT_ID = 'grw:regel:proben-regeln:die-erweiterte-probe';
const HOECHSTZAHL_ID = 'grw:regel:proben-regeln:teilerfolge-und-maximale-probenanzahl';
const VERGLEICH_ID = 'grw:regel:proben-regeln:vergleichende-proben';
const ZUSAMMEN_ID = 'grw:regel:proben-regeln:zusammenarbeiten';

const zahl = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);

/** Orientierungswerte der Schwierigkeit (GRW S. 17); jeder andere Wert ist ebenso erlaubt */
export function schwierigkeitsstufen(k: Katalog | null = aktiverKatalog()): { wert: number; name: string }[] {
  const st = k?.get(SCHWIERIGKEIT_ID)?.daten.strukturiert?.stufen;
  return Array.isArray(st) ? (st as { wert: unknown; name: unknown }[]).filter((x) => zahl(x.wert) !== undefined && typeof x.name === 'string').map((x) => ({ wert: x.wert as number, name: x.name as string })) : [];
}

export interface ErweiterteRegeln { fpBeiGelingen: number; fpJeEg: number; verheerendAllesVerloren: boolean; verheerendAbEg: number; hoechstzahlAusAttributen: boolean }

/** Regeln der erweiterten Probe; null ohne Paketwerte */
export function erweiterteRegeln(k: Katalog | null = aktiverKatalog()): ErweiterteRegeln | null {
  const s = k?.get(ERWEITERT_ID)?.daten.strukturiert;
  const b = zahl(s?.fp_bei_gelingen), j = zahl(s?.fp_je_eg);
  if (b === undefined || j === undefined) return null;
  return {
    fpBeiGelingen: b, fpJeEg: j,
    verheerendAllesVerloren: s?.verheerend_alles_verloren === true,
    verheerendAbEg: zahl(k?.get(EG_ID)?.daten.strukturiert?.verheerend_ab_eg) ?? -Infinity,
    hoechstzahlAusAttributen: k?.get(HOECHSTZAHL_ID)?.daten.strukturiert?.hoechstzahl_aus === 'attributsumme',
  };
}

/** Fortschritt einer Einzelprobe: gelungen 1 + EG, misslungen die negativen EG, verheerend alles verloren */
export function fortschritt(e: ProbenErgebnis, k: Katalog | null = aktiverKatalog()): { delta: number; allesVerloren: boolean } | null {
  const r = erweiterteRegeln(k);
  if (!r) return null;
  if (!e.gelungen && r.verheerendAllesVerloren && e.eg <= r.verheerendAbEg) return { delta: 0, allesVerloren: true };
  return { delta: e.gelungen ? r.fpBeiGelingen + e.eg * r.fpJeEg : Math.min(0, e.eg), allesVerloren: false };
}

/** Neuer Stand einer erweiterten Probe nach einer Einzelprobe */
export function erweiterteProbeEintragen<T extends { fp: number; proben: number; gescheitert?: boolean }>(p: T, e: ProbenErgebnis, k: Katalog | null = aktiverKatalog(), delta?: number | null, scheitert = false): T {
  const f0 = fortschritt(e, k);
  if (!f0) return p;
  // Anwendung, bei der ein Misserfolg die ganze Probe scheitern lässt (Falle entschärfen, GRW S. 128)
  if (scheitert) return { ...p, fp: Math.max(0, p.fp + Math.min(0, delta ?? 0)), proben: p.proben + 1, gescheitert: true };
  // eigene Fortschrittsregel einer Anwendung (Klettern, Tauchen, Schlösser, Spuren verfolgen), außer beim Verlust aller Punkte
  const f = delta !== undefined && delta !== null && !f0.allesVerloren ? { ...f0, delta } : f0;
  return f.allesVerloren ? { ...p, fp: 0, proben: p.proben + 1, gescheitert: true } : { ...p, fp: Math.max(0, p.fp + f.delta), proben: p.proben + 1 }; // verlieren kann man nur vorhandene Punkte
}

export interface VergleichsRegeln { triumphBonus: number; patzerMalus: number; gleichstand: string[] }

export function vergleichsRegeln(k: Katalog | null = aktiverKatalog()): VergleichsRegeln | null {
  const s = k?.get(VERGLEICH_ID)?.daten.strukturiert;
  const t = zahl(s?.triumph_bonus), p = zahl(s?.patzer_malus);
  if (t === undefined || p === undefined) return null;
  return { triumphBonus: t, patzerMalus: p, gleichstand: Array.isArray(s?.gleichstand) ? s.gleichstand.filter((x: unknown) => typeof x === 'string') : [] };
}

/**
 * Vergleichende Probe (GRW S. 20): Patzer/Triumph geben einen Malus/Bonus statt EG; das höhere Ergebnis siegt,
 * das Ergebnis des Unterlegenen gilt als Schwierigkeit.
 */
export function vergleich(eigen: number, gegner: number, patzer: boolean, triumph: boolean, k: Katalog | null = aktiverKatalog()):
  { wert: number; ausgang: 'sieg' | 'niederlage' | 'gleichstand'; eg: number } | null {
  const r = vergleichsRegeln(k);
  if (!r) return null;
  const wert = eigen + (triumph ? r.triumphBonus : 0) - (patzer ? r.patzerMalus : 0);
  const ausgang = wert > gegner ? 'sieg' : wert < gegner ? 'niederlage' : 'gleichstand';
  const eg = ausgang === 'niederlage' ? erfolgsgrade(gegner, wert, false, false, k).eg : erfolgsgrade(wert, gegner, false, false, k).eg;
  return { wert, ausgang, eg };
}

export interface ZusammenarbeitRegeln { helferSchwierigkeit: number; bonus: number; jeEg: number }

export function zusammenarbeitRegeln(k: Katalog | null = aktiverKatalog()): ZusammenarbeitRegeln | null {
  const s = k?.get(ZUSAMMEN_ID)?.daten.strukturiert;
  const h = zahl(s?.hilfe_schwierigkeit_aenderung), b = zahl(s?.hilfe_bonus), j = zahl(s?.hilfe_je_eg);
  return h === undefined || b === undefined || j === undefined ? null : { helferSchwierigkeit: h, bonus: b, jeEg: j };
}

/** Beitrag eines Helfers für den Hauptverantwortlichen (GRW S. 21): gelungen +1 (+1 je EG), misslungen −1 (−1 je negativem EG) */
export function helferBeitrag(e: ProbenErgebnis, k: Katalog | null = aktiverKatalog()): number | null {
  const r = zusammenarbeitRegeln(k);
  if (!r) return null;
  return e.gelungen ? r.bonus + Math.max(0, e.eg) * r.jeEg : -(r.bonus + Math.max(0, -e.eg) * r.jeEg);
}
