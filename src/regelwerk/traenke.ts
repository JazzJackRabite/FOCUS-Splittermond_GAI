/**
 * Alchemika trinken (GRW S. 144, 191; Dauer S. 165–167): Wirkung eines Tranks aus dem Gepäck und ihre Anwendung auf den Helden.
 * Datenseite: Alchemika mit `heilung_lp`, `strukturiert.gegengift_bis_grad`, `strukturiert.heilt_zustand`; selbst gebraute
 * tragen ihre Wirkungen am Gegenstand (`heilungLp`, `trankWirkung`), abgeleitet aus der Wirkungstabelle „Alchemika herstellen“.
 */
import type { Katalog } from './katalog';
import { aktiverKatalog } from './bruecke';
import { zustaendeEntfernen } from './aussenschaden';
import type { AlchemieWirkung } from './handwerk';
import type { InventoryItem, PlayState, StatusCondition } from '../types';

const DAUER_ID = 'grw:regel:kampf-regeln:weitere-handlungen';

export interface Zustandsheilung { name: string; /** so viele Stufen weniger */ stufen?: number; /** hebt den Zustand nur bis zu dieser Stufe auf */ bisStufe?: number }
export interface Trankwirkung {
  lp: number;
  /** hebt ein Gift bis zu diesem Giftgrad auf */
  gegengift: number;
  zustaende: Zustandsheilung[];
  /** Wirkungen, die der Editor nicht selbst einträgt (Attributsbonus, Krankheit) */
  sonst: string[];
  quelle: string;
}

type ZustandRoh = { name?: string; stufen?: number; bis_stufe?: number };
const alsHeilung = (z: ZustandRoh): Zustandsheilung => ({ name: String(z.name ?? ''), ...(z.stufen ? { stufen: z.stufen } : {}), ...(z.bis_stufe ? { bisStufe: z.bis_stufe } : {}) });

/** Wirkungen eines selbst gebrauten Alchemikums für den Gegenstand; Gifte sind keine Tränke für den Helden (null) */
export function wirkungGebraut(wahl: { wirkung: AlchemieWirkung; stufen: number }[]): NonNullable<InventoryItem['trankWirkung']> | null {
  const genutzt = wahl.filter((w) => w.stufen > 0);
  if (!genutzt.length || genutzt.some((w) => w.wirkung.gift)) return null;
  const gegengift = genutzt.reduce((n, w) => n + (w.wirkung.gegengift_je_stufe ?? 0) * w.stufen, 0);
  const zustaende = genutzt.flatMap((w) => { const z = w.wirkung.heilt_zustand; return z ? [alsHeilung({ ...z, ...(z.stufen ? { stufen: z.stufen * w.stufen } : {}) })] : []; });
  const sonst = genutzt.filter((w) => !w.wirkung.heilung_lp && !w.wirkung.gegengift_je_stufe && !w.wirkung.heilt_zustand).map((w) => `${w.wirkung.name}${w.stufen > 1 ? ` ×${w.stufen}` : ''}`);
  return { ...(gegengift ? { gegengift } : {}), ...(zustaende.length ? { zustaende } : {}), ...(sonst.length ? { sonst } : {}) };
}

/** Was ein Gegenstand beim Trinken bewirkt; null, wenn er kein Trank mit bekannter Wirkung auf den Helden ist */
export function trankwirkung(item: Pick<InventoryItem, 'name' | 'type' | 'heilungLp' | 'trankWirkung'>, k: Katalog | null = aktiverKatalog()): Trankwirkung | null {
  if ((item.heilungLp ?? 0) > 0 || item.trankWirkung) {
    const w = item.trankWirkung ?? {};
    return { lp: item.heilungLp ?? 0, gegengift: w.gegengift ?? 0, zustaende: w.zustaende ?? [], sonst: w.sonst ?? [], quelle: 'selbst gebraut' };
  }
  if (!k || item.type !== 'alchemika') return null;
  for (const e of k.nachTyp('alchemikum')) {
    if (e.name !== item.name) continue;
    const s = e.daten.strukturiert as { gegengift_bis_grad?: number; heilt_zustand?: ZustandRoh } | undefined;
    const lp = typeof e.daten.heilung_lp === 'number' ? e.daten.heilung_lp : 0;
    if (!lp && !s?.gegengift_bis_grad && !s?.heilt_zustand) continue;
    const seite = (e.quelle.buch_seiten ?? [])[0];
    return { lp, gegengift: s?.gegengift_bis_grad ?? 0, zustaende: s?.heilt_zustand ? [alsHeilung(s.heilt_zustand)] : [], sonst: [], quelle: `${k.pakete[e.quelle.paket]?.kuerzel ?? e.quelle.paket}${seite ? ` S. ${seite}` : ''}` };
  }
  return null;
}

/** Wirkung in Worten, z. B. „heilt 4 Lebenspunkte“ */
export function trankText(w: Trankwirkung): string {
  return [
    w.lp ? `heilt ${w.lp} Lebenspunkte` : '',
    w.gegengift ? `hebt ein Gift bis Grad ${w.gegengift} auf` : '',
    ...w.zustaende.map((z) => (z.stufen ? `senkt ${z.name} um ${z.stufen === 1 ? '1 Stufe' : `${z.stufen} Stufen`}` : z.bisStufe ? `heilt ${z.name} bis Stufe ${z.bisStufe}` : `beendet ${z.name}`)),
    ...w.sonst,
  ].filter(Boolean).join(', ');
}

export interface Trankfolge {
  /** geheilter echter Schaden */
  lp: number;
  conditions: StatusCondition[];
  vergiftungen: PlayState['vergiftungen'];
  /** was sich ändert, in Worten; leer: der Trank bewirkt gerade nichts */
  texte: string[];
}

/** Wirkung auf den aktuellen Spielstand; das Gegengift nimmt das gewählte oder das stärkste Gift, das es noch schafft */
export function trankAnwenden(w: Trankwirkung, lage: { echt: number; conditions: StatusCondition[]; vergiftungen: PlayState['vergiftungen']; giftId?: string }): Trankfolge {
  const texte: string[] = [];
  let conditions = lage.conditions;
  let vergiftungen = lage.vergiftungen;
  const tot = conditions.some((c) => c.key === 'Tod');
  const lp = tot ? 0 : Math.min(w.lp, lage.echt);
  if (lp) texte.push(`+${lp} LP`);
  const gift = heilbareGifte(w, vergiftungen).find((v) => !lage.giftId || v.id === lage.giftId);
  if (gift && !tot) {
    conditions = zustaendeEntfernen(conditions, gift.anteile);
    const rest = (vergiftungen ?? []).filter((v) => v.id !== gift.id);
    vergiftungen = rest.length ? rest : undefined;
    texte.push(`${gift.name} aufgehoben`);
  }
  if (!tot) for (const z of w.zustaende) {
    const c = conditions.find((x) => x.key === z.name && (!z.bisStufe || (x.level ?? 1) <= z.bisStufe));
    if (!c) continue;
    conditions = zustaendeEntfernen(conditions, [{ id: c.id, stufe: z.stufen }]);
    const nach = conditions.find((x) => x.id === c.id);
    texte.push(nach ? `${z.name} auf Stufe ${nach.level ?? 1}` : `${z.name} beendet`);
  }
  return { lp, conditions, vergiftungen, texte };
}

/** Gifte im Körper, gegen die das Gegengift stark genug ist, das stärkste zuerst */
export const heilbareGifte = (w: Trankwirkung, vergiftungen: PlayState['vergiftungen']) =>
  (vergiftungen ?? []).filter((v) => w.gegengift >= v.grad).sort((a, b) => b.grad - a.grad);

/** Wie oft „Gegenstand verwenden“ zum Trinken nötig ist (griffbereit, aus der Gürteltasche, einem Gefährten einflößen) */
export function trankHandgriffe(k: Katalog | null = aktiverKatalog()): { hand: number; tasche: number; einfloessen: number } | null {
  const t = k?.get(DAUER_ID)?.daten.strukturiert?.trank as { aus_der_hand?: number; aus_der_guerteltasche?: number; einfloessen?: number } | undefined;
  return t?.aus_der_hand && t.aus_der_guerteltasche && t.einfloessen ? { hand: t.aus_der_hand, tasche: t.aus_der_guerteltasche, einfloessen: t.einfloessen } : null;
}
