/**
 * Meisterschaften von Kreaturen und Gefolge beim Angriff (GRW S. 161, 263): Der Wertekasten nennt sie als Text
 * („Handgemenge (I: Umreißen [Schwierigkeit 20], Vorstürmen)“). Hier werden sie dem Katalog zugeordnet, damit der
 * Angriffsdialog ihre Manöver anbietet und der Wundabzug stimmt. Mit Sternchen markierte sind im Wertekasten schon eingerechnet.
 */
import type { Katalog } from './katalog';
import type { Mastery } from '../types';
import { aktiverKatalog, meisterschaftId, norm } from './bruecke';
import { angeboreneWaffen } from './gefolge';

export interface KreaturMeisterschaft { name: string; fertigkeit: string; id?: string; /** Zusatz in Klammern: feste Schwierigkeit oder Waffe, z. B. „Schwierigkeit 20“, „Klauen“ */ zusatz?: string; eingerechnet?: boolean }

/** Text des Wertekastens in Meisterschaften zerlegen */
export function kreaturMeisterschaften(text: string | null | undefined, k: Katalog | null = aktiverKatalog()): KreaturMeisterschaft[] {
  const raus: KreaturMeisterschaft[] = [];
  if (!text || !k) return raus;
  const gruppe = /([A-ZÄÖÜ][^,;()]*?)\s*\(((?:[^()]|\([^()]*\))*)\)/g;
  for (const g of text.matchAll(gruppe)) {
    const fertigkeit = g[1].trim();
    for (const roh of g[2].split(/[,;](?![^[(]*[\])])/)) {
      const t = roh.replace(/^\s*(?:IV|I{1,3})\s*:/, '').trim();
      const m = t.match(/^(.*?)(\*)?\s*(?:[[(](.*?)[\])])?(\*)?$/);
      const name = m?.[1].trim();
      if (!name) continue;
      raus.push({ name, fertigkeit, id: meisterschaftId(k, name, fertigkeit), ...(m![3] ? { zusatz: m![3] } : {}), ...(m![2] || m![4] ? { eingerechnet: true } : {}) });
    }
  }
  return raus;
}

/** wie die Meisterschaften eines Helden (je Fertigkeit), für den Angriffsdialog */
export function alsMeisterschaften(l: KreaturMeisterschaft[]): Record<string, Mastery[]> {
  const raus: Record<string, Mastery[]> = {};
  for (const x of l) if (x.id) (raus[x.fertigkeit] ??= []).push({ id: x.id, name: x.name, tier: 1, cost: 0, isFree: true, isCreationBonus: false } as Mastery);
  return raus;
}

/** Meisterschaften ohne Helden in der Form, in der gelernteMeisterschaften() sie liest */
export const nurMeisterschaften = (m: Record<string, Mastery[]> | null | undefined) =>
  ({ race: '', strengthsList: [], weaknessesList: [], resourcesList: [], spellsList: [], masteries: m && !Array.isArray(m) ? m : {} });

/**
 * Kampffertigkeit einer Waffe aus dem Wertekasten: Waffen des Regelwerks nach ihrem Namen, natürliche Waffen („Körper“, „Biss“)
 * wie der unbewaffnete Angriff. Eigene Fernkampfangriffe ohne Eintrag haben keine.
 */
export function waffenFertigkeit(name: string, fernkampf: boolean, k: Katalog | null = aktiverKatalog()): string | undefined {
  if (!k) return undefined;
  const n = norm(name);
  const waffe = k.nachTyp('waffe').find((e) => norm(e.name) === n && e.daten.fertigkeit_name) ?? (fernkampf ? undefined : angeboreneWaffen(k)[0]);
  const id = waffe?.daten.fertigkeit;
  return (id && k.get(id)?.name) || waffe?.daten.fertigkeit_name || undefined;
}

/** Meisterschaften, die mit dieser Waffe gelten: ohne die, deren Zusatz andere Waffen des Wesens nennt („Umklammern [Klauen]“) */
export function mitWaffe(l: KreaturMeisterschaft[], waffe: string, alle: string[]): KreaturMeisterschaft[] {
  const namen = alle.map(norm);
  return l.filter((x) => {
    const genannt = (x.zusatz ?? '').split(/,|;|\bund\b/).map((t) => norm(t.replace(/^\s*(alle )?nur /, ''))).filter((t) => namen.includes(t));
    return !genannt.length || genannt.includes(norm(waffe));
  });
}

/** feste Schwierigkeiten der Gegenproben je Meisterschaft (GRW S. 263) */
export function festeSchwierigkeiten(l: KreaturMeisterschaft[]): Record<string, number> {
  const raus: Record<string, number> = {};
  for (const x of l) { const m = x.zusatz?.match(/Sch\w+keit (\d+)/); if (x.id && m) raus[x.id] = Number(m[1]); }
  return raus;
}

/** Punkte, um die Meisterschaften des Wesens den Wundabzug senken (Schmerzwiderstand); im Wertekasten nicht eingerechnet, weil er nur den Grundwert nennt */
export function wundabzugDurchMeisterschaften(l: KreaturMeisterschaft[], k: Katalog | null = aktiverKatalog()): { wert: number; quellen: string[] } {
  let wert = 0; const quellen: string[] = [];
  for (const x of l) {
    for (const w of (x.id ? k?.get(x.id)?.daten.wirkungen_strukturiert ?? [] : []) as { art?: string; bezug?: string; wert?: unknown; gilt?: string }[]) {
      if (w.art === 'wert_gesenkt' && w.bezug === 'wundabzug' && w.gilt === 'immer' && typeof w.wert === 'number') { wert += w.wert; quellen.push(x.name); }
    }
  }
  return { wert, quellen };
}

/** Meisterschaften eines Gefolgsmanns aus dem Katalog (IDs) */
export function gefolgeMeisterschaften(l: { id?: string; fertigkeit?: string }[], k: Katalog | null = aktiverKatalog()): KreaturMeisterschaft[] {
  return l.flatMap((x) => {
    const e = x.id ? k?.get(x.id) : undefined;
    return e ? [{ id: e.id, name: e.name, fertigkeit: k!.get(String(e.daten.fertigkeit))?.name ?? e.daten.fertigkeit_name ?? '' }] : [];
  });
}
