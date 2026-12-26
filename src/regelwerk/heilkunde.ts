/**
 * Heilung mit Heilkunde (GRW S. 139–141) und der Verlauf von Sterbend (S. 169).
 * Alle Werte stehen im Paket: `strukturiert` der Regel „Heilung mit Heilkunde“ und des Zustands Sterbend
 * (Datenseite: Werkzeuge/regelpakete/kernregeln.py, mit Belegsätzen). Ohne Paket: null.
 */
import type { Katalog } from './katalog';
import { aktiverKatalog } from './bruecke';
import type { ProbenErgebnis } from './proben';

const HEILKUNDE_ID = 'grw:regel:heilungsregeln:heilkunde';
const STERBEND_ID = 'grw:zustand:sterbend';

export type AndereWesen = 'verbreitet' | 'selten';
interface Fehlschlag { verheerend: { schaden: number; je_negativem_eg: number }; misslungen: { je_negativem_eg: number }; knapp_misslungen: { zaehlt_nicht: boolean } }
export interface HeilkundeRegeln {
  fertigkeit: string;
  grund: number;
  andereWesen: Record<AndereWesen, number>;
  fehlschlag: Fehlschlag;
  schaden: { je_tag: number; ruhephase_bonus: number; ruhephase_bonus_je_eg: number; herausragend_lp: number };
  zustaende: { ids: string[]; stufen: number; eg_je_weitere_stufe: number; sterbend_ohne_lp: number; herausragend_lp: string; ursache_sperrt: boolean;
    je_eg_mit: { meisterschaft: string; zustaende: string[]; ticks?: number }[] };
  gift: { je_giftgrad: number; herausragend_lp: number };
  krankheit: { je_krankheitsgrad: number; auskurieren_bonus: number; auskurieren_bonus_je_eg: number; herausragend_phase_senken: number };
  quelle: string;
}

export function heilkundeRegeln(k: Katalog | null = aktiverKatalog()): HeilkundeRegeln | null {
  const s = k?.get(HEILKUNDE_ID)?.daten.strukturiert;
  if (typeof s?.schwierigkeit_grund !== 'number' || !s.zustaende || !s.fehlschlag) return null;
  return { fertigkeit: s.fertigkeit, grund: s.schwierigkeit_grund, andereWesen: s.andere_wesen, fehlschlag: s.fehlschlag, schaden: s.schaden, zustaende: s.zustaende,
    gift: s.gift, krankheit: s.krankheit, quelle: 'GRW S. 139–141' };
}

const zuschlag = (r: HeilkundeRegeln, andere?: AndereWesen) => (andere ? r.andereWesen[andere] ?? 0 : 0);

/** Schaden heilen: 20 zuzüglich des (negativen) Wundabzugs der Gesundheitsstufe */
export function schadenSchwierigkeit(wundabzug: number, andere?: AndereWesen, k: Katalog | null = aktiverKatalog()): number | null {
  const r = heilkundeRegeln(k);
  return r ? r.grund + Math.abs(Math.min(0, wundabzug)) + zuschlag(r, andere) : null;
}

/** Name eines Zustands aus dem Paket (Editor führt Zustände unter ihrem Namen) */
function zustandsname(k: Katalog | null, id: string): string {
  return k?.get(id)?.name ?? '';
}

/** Behandelbare Zustände (Blutend, Sterbend, Verwundet) mit ihren Namen */
export function behandelbareZustaende(k: Katalog | null = aktiverKatalog()): { id: string; name: string }[] {
  const r = heilkundeRegeln(k);
  return r ? r.zustaende.ids.map((id) => ({ id, name: zustandsname(k, id) })).filter((z) => z.name) : [];
}

/** Zustand behandeln: 20 zuzüglich der höchsten Stufe der drei Zustände, gleich welcher behandelt wird */
export function zustandSchwierigkeit(zustaende: { key: string; level?: number }[], andere?: AndereWesen, k: Katalog | null = aktiverKatalog()): number | null {
  const r = heilkundeRegeln(k);
  if (!r) return null;
  const namen = new Set(behandelbareZustaende(k).map((z) => z.name));
  const hoechste = Math.max(0, ...zustaende.filter((z) => namen.has(z.key)).map((z) => z.level ?? 1));
  return r.grund + hoechste + zuschlag(r, andere);
}

export function giftSchwierigkeit(grad: number, k: Katalog | null = aktiverKatalog()): number | null {
  const r = heilkundeRegeln(k);
  return r ? r.grund + r.gift.je_giftgrad * grad : null;
}

export function krankheitSchwierigkeit(grad: number, k: Katalog | null = aktiverKatalog()): number | null {
  const r = heilkundeRegeln(k);
  return r ? r.grund + r.krankheit.je_krankheitsgrad * grad : null;
}

export interface HeilkundeFolge {
  /** Schaden für den Patienten (verheerend, misslungen) */
  schaden: number;
  /** zählt für die erlaubten Proben pro Tag (knapp misslungen nicht) */
  zaehlt: boolean;
  gelungen: boolean;
  herausragend: boolean;
}

/** Gemeinsame Auswirkungen aller Heilkunde-Proben nach der Einstufung (GRW S. 139–141) */
export function heilkundeFolge(e: ProbenErgebnis, k: Katalog | null = aktiverKatalog()): HeilkundeFolge | null {
  const r = heilkundeRegeln(k);
  if (!r) return null;
  const neg = Math.max(0, -e.eg);
  const s = e.einstufung.toLowerCase();
  if (s.startsWith('verheerend')) return { schaden: r.fehlschlag.verheerend.schaden + r.fehlschlag.verheerend.je_negativem_eg * neg, zaehlt: true, gelungen: false, herausragend: false };
  if (s.startsWith('knapp misslungen')) return { schaden: 0, zaehlt: !r.fehlschlag.knapp_misslungen.zaehlt_nicht, gelungen: false, herausragend: false };
  if (!e.gelungen) return { schaden: r.fehlschlag.misslungen.je_negativem_eg * neg, zaehlt: true, gelungen: false, herausragend: false };
  return { schaden: 0, zaehlt: true, gelungen: true, herausragend: s.startsWith('herausragend') };
}

/** Schaden versorgt: Bonus auf die Heilung der nächsten Ruhephase (1 + EG), herausragend sofort Lebenspunkte */
export function schadenVersorgt(e: ProbenErgebnis, k: Katalog | null = aktiverKatalog()): { ruhephaseBonus: number; lpSofort: number } | null {
  const r = heilkundeRegeln(k);
  const f = heilkundeFolge(e, k);
  if (!r || !f?.gelungen) return null;
  return { ruhephaseBonus: r.schaden.ruhephase_bonus + r.schaden.ruhephase_bonus_je_eg * Math.max(0, e.eg), lpSofort: f.herausragend ? r.schaden.herausragend_lp : 0 };
}

/**
 * Zustand behandelt: Stufen, um die er sinkt (1, +1 je 2 EG; mit der passenden Meisterschaft +1 je EG),
 * herausragend zusätzlich Lebenspunkte (Würfelausdruck).
 */
export function zustandBehandelt(e: ProbenErgebnis, zustandId: string, meisterschaften: string[], k: Katalog | null = aktiverKatalog()): { stufen: number; lpSofort: string | null } | null {
  const r = heilkundeRegeln(k);
  const f = heilkundeFolge(e, k);
  if (!r || !f?.gelungen) return null;
  const jeEg = r.zustaende.je_eg_mit.some((m) => m.zustaende.includes(zustandId) && meisterschaften.includes(m.meisterschaft));
  const eg = Math.max(0, e.eg);
  return { stufen: r.zustaende.stufen + (jeEg ? eg : Math.floor(eg / r.zustaende.eg_je_weitere_stufe)), lpSofort: f.herausragend ? r.zustaende.herausragend_lp : null };
}

/** Zustand behandelt: ID des Zustands Sterbend (für „1 Lebenspunkt, wenn keine mehr“) */
export const istSterbend = (zustandId: string) => zustandId === STERBEND_ID;

/** Krankheit behandelt: Bonus auf das Auskurieren außer der Reihe, herausragend Phasen sofort tiefer */
export function krankheitBehandelt(e: ProbenErgebnis, k: Katalog | null = aktiverKatalog()): { auskurierenBonus: number; phaseSenken: number } | null {
  const r = heilkundeRegeln(k);
  const f = heilkundeFolge(e, k);
  if (!r || !f?.gelungen) return null;
  return { auskurierenBonus: r.krankheit.auskurieren_bonus + r.krankheit.auskurieren_bonus_je_eg * Math.max(0, e.eg), phaseSenken: f.herausragend ? r.krankheit.herausragend_phase_senken : 0 };
}

export interface SterbeIntervall { tage?: number; stunden?: number; ticks?: number; text: string }
/** Sterbend: nach welchem Zeitraum eine volle Gesundheitsstufe verloren geht (S. 169); `faktor`: Stärke Zäh (S. 74) verdoppelt ihn */
export function sterbeIntervall(stufe: number, k: Katalog | null = aktiverKatalog(), faktor = 1): SterbeIntervall | null {
  const s = k?.get(STERBEND_ID)?.daten.strukturiert;
  const roh = (s?.intervall ?? []).find((x: { stufe: number }) => x.stufe === Math.min(Math.max(1, stufe), 3));
  if (!roh) return null;
  const z = faktor === 1 ? roh : { ...roh, ...(roh.tage ? { tage: roh.tage * faktor } : roh.stunden ? { stunden: roh.stunden * faktor } : { ticks: roh.ticks * faktor }) };
  const text = z.tage ? `${z.tage} ${z.tage === 1 ? 'Tag' : 'Tage'}` : z.stunden ? `${z.stunden} ${z.stunden === 1 ? 'Stunde' : 'Stunden'}` : `${z.ticks} Ticks`;
  return { ...z, text };
}

/** Name des Zustands Sterbend aus dem Paket */
export function sterbendName(k: Katalog | null = aktiverKatalog()): string {
  return zustandsname(k, STERBEND_ID);
}

/** Was eine Heilkunde-Probe am Patienten hinterlässt: Tagesgrenze, Bonus der nächsten Ruhephase, Stufe des Zustands */
export interface Heilkundestand { schaden?: boolean; zustaende?: string[]; ruhephaseBonus?: number; gefoerdert?: boolean }
export interface Heilkundeergebnis { art: 'schaden' | 'zustand'; zustand?: { id: string; key: string }; stufeNeu?: number; zaehlt: boolean; ruhephaseBonus?: number; foerdern?: number }
export function heilkundeVerbuchen<Z extends { id: string; level?: number }>(stand: Heilkundestand | undefined, zustaende: Z[], a: Heilkundeergebnis): { stand: Heilkundestand; zustaende: Z[] } {
  const alt = stand ?? {}; const neu = { ...alt };
  if (a.zaehlt) {
    if (a.art === 'schaden') neu.schaden = true;
    else if (a.zustand) neu.zustaende = [...(alt.zustaende ?? []), a.zustand.key];
  }
  if (a.ruhephaseBonus) neu.ruhephaseBonus = (alt.ruhephaseBonus ?? 0) + a.ruhephaseBonus;
  if (a.foerdern && !alt.gefoerdert) { neu.ruhephaseBonus = (neu.ruhephaseBonus ?? 0) + a.foerdern; neu.gefoerdert = true; }
  const { zustand, stufeNeu } = a;
  if (!zustand || stufeNeu === undefined) return { stand: neu, zustaende };
  return { stand: neu, zustaende: stufeNeu <= 0 ? zustaende.filter((c) => c.id !== zustand.id) : zustaende.map((c) => (c.id === zustand.id ? { ...c, level: stufeNeu } : c)) };
}
/** Neuer Tag: Proben wieder erlaubt, der Bonus für die nächste Ruhephase bleibt (GRW S. 139–141) */
export const heilkundeNeuerTag = (stand: Heilkundestand | undefined): Heilkundestand | undefined => (stand?.ruhephaseBonus ? { ruhephaseBonus: stand.ruhephaseBonus } : undefined);
