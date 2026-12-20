/**
 * Tick-Kosten jeder Handlung aus dem Paket (GRW S. 157–167; herausragender Angriff S. 95; Tick-Zuschlag S. 187; Auslösen eines Zaubers S. 222).
 * Datenseite: Werkzeuge/regelpakete/kernregeln.py (Tabellen „Name / Art / Dauer“ der Handlungsabschnitte, `tick_zuschlag`,
 * `angriff_mindestens_ticks`, `herausragend`, `sonstiges`, `ausloesezeit_ticks`, jeweils mit Belegsätzen).
 * Das Tool zeigt nur, was eine Handlung kostet; die Tickleiste führt die Spielleitung. Ohne Paket: keine Angaben.
 */
import type { Katalog } from './katalog';
import { aktiverKatalog } from './bruecke';
import { quelleText } from './relikte';

const ID = {
  bewegung: 'grw:regel:kampf-regeln:bewegungshandlungen',
  nahkampf: 'grw:regel:kampf-regeln:nahkampfhandlungen',
  fernkampf: 'grw:regel:kampf-regeln:fernkampfhandlungen',
  verteidigung: 'grw:regel:kampf-regeln:verteidigungshandlungen',
  weitere: 'grw:regel:kampf-regeln:weitere-handlungen',
  ruestung: 'grw:regel:kampfausruestung-regeln:erlaeuterung-der-ruestungs-und-schildwerte',
  kampffertigkeit: 'grw:regel:fertigkeiten-regeln:auswirkungen-kampffertigkeiten',
  zauber: 'grw:regel:zauber-regeln:erlaeuterung-der-zauberbeschreibungen',
} as const;
const GRUPPEN = ['bewegung', 'nahkampf', 'fernkampf', 'verteidigung', 'weitere'] as const;
export type Handlungsgruppe = (typeof GRUPPEN)[number];

const st = (id: string, k: Katalog | null) => k?.get(id)?.daten.strukturiert;
const q = (id: string, k: Katalog | null) => { const e = k?.get(id); return k && e ? quelleText(k, e) : 'GRW'; };

export interface Handlung {
  gruppe: Handlungsgruppe;
  /** Überschrift des Abschnitts im Paket (z. B. „Bewegungshandlungen“) */
  gruppenName: string;
  name: string;
  /** „Sofortige Aktion“, „Kontinuierliche Aktion“, „Sofortige Reaktion“ */
  art: string;
  /** feste Dauer laut Tabelle; sonst steht die Dauer in `text` (z. B. „Waffengeschwindigkeit“) */
  ticks: number | null;
  text: string | null;
  quelle: string;
}

/** Alle Handlungen aus den Tabellen der Handlungsabschnitte */
export function handlungen(k: Katalog | null = aktiverKatalog()): Handlung[] {
  if (!k) return [];
  const out: Handlung[] = [];
  for (const g of GRUPPEN) {
    const e = k.get(ID[g]);
    const l = e?.daten.strukturiert?.handlungen as { name: string; art: string; ticks?: number; text?: string }[] | undefined;
    if (!e || !Array.isArray(l)) continue;
    for (const h of l) out.push({ gruppe: g, gruppenName: e.name, name: h.name, art: h.art, ticks: typeof h.ticks === 'number' ? h.ticks : null, text: h.text ?? null, quelle: q(ID[g], k) });
  }
  return out;
}

export interface Tickregeln {
  /** Arten und einzelne Handlungen, auf die der Tick-Zuschlag von Rüstung und Schild aufgeschlagen wird */
  zuschlagArten: string[];
  zuschlagHandlungen: string[];
  zuschlagQuelle: string;
  nahkampfMindestens: number | null;
  nahkampfQuelle: string;
  herausragend: { einstufung: string; ticksWeniger: number; quelle: string } | null;
  /** Dauer des Auslösens eines Zaubers (sofortige Aktion) */
  ausloesen: number | null;
  ausloesenQuelle: string;
  /** Sonstige Handlungen (Fertigkeiten, Tür öffnen …): Dauer legt die Spielleitung fest */
  sonstiges: { art: string; probeSofortig: string; probeKontinuierlich: string; quelle: string } | null;
  /** Namen der Handlungen aus dem Paket, die die Anzeige braucht */
  fernkampfAngriff: Handlung | null;
  bereitmachen: Handlung | null;
  nahkampfAngriff: Handlung | null;
  zauberAusloesen: Handlung | null;
  magieFokussieren: Handlung | null;
}

const CACHE = new WeakMap<Katalog, Tickregeln>();
export function tickregeln(k: Katalog | null = aktiverKatalog()): Tickregeln | null {
  if (!k) return null;
  const c = CACHE.get(k); if (c) return c;
  const tz = st(ID.ruestung, k)?.tick_zuschlag as { arten?: string[]; handlungen?: string[] } | undefined;
  const her = st(ID.kampffertigkeit, k)?.herausragend as { einstufung?: string; ticks_weniger?: number } | undefined;
  const so = st(ID.weitere, k)?.sonstiges as { art?: string; probe?: { sofortig?: string; kontinuierlich?: string } } | undefined;
  const alle = handlungen(k);
  // Handlungen nach Art und fester Dauer gefunden, nicht nach Namen im Code: der Angriff je Abschnitt ist die sofortige Aktion
  // ohne feste Dauer (Nahkampf: Waffengeschwindigkeit) bzw. mit fester Dauer (Fernkampf); Bereitmachen die kontinuierliche
  // Aktion mit der Waffengeschwindigkeit; im Abschnitt „Weitere Handlungen“ die beiden Schritte des Zauberns
  const ausl = st(ID.zauber, k)?.ausloesezeit_ticks;
  const ws = (h: Handlung) => /waffengeschwindigkeit/i.test(h.text ?? '');
  const r: Tickregeln = {
    zuschlagArten: tz?.arten ?? [],
    zuschlagHandlungen: tz?.handlungen ?? [],
    zuschlagQuelle: q(ID.ruestung, k),
    nahkampfMindestens: typeof st(ID.nahkampf, k)?.angriff_mindestens_ticks === 'number' ? st(ID.nahkampf, k)!.angriff_mindestens_ticks : null,
    nahkampfQuelle: q(ID.nahkampf, k),
    herausragend: her?.einstufung && typeof her.ticks_weniger === 'number' ? { einstufung: her.einstufung, ticksWeniger: her.ticks_weniger, quelle: q(ID.kampffertigkeit, k) } : null,
    ausloesen: typeof ausl === 'number' ? ausl : null,
    ausloesenQuelle: q(ID.zauber, k),
    sonstiges: so?.art ? { art: so.art, probeSofortig: so.probe?.sofortig ?? '', probeKontinuierlich: so.probe?.kontinuierlich ?? '', quelle: q(ID.weitere, k) } : null,
    nahkampfAngriff: alle.find((h) => h.gruppe === 'nahkampf' && /^sofortige aktion$/i.test(h.art) && ws(h)) ?? null,
    fernkampfAngriff: alle.find((h) => h.gruppe === 'fernkampf' && /^sofortige aktion$/i.test(h.art) && h.ticks !== null) ?? null,
    bereitmachen: alle.find((h) => h.gruppe === 'fernkampf' && /kontinuierlich/i.test(h.art) && ws(h)) ?? null,
    zauberAusloesen: alle.find((h) => h.gruppe === 'weitere' && /^sofortige aktion$/i.test(h.art) && h.ticks === ausl) ?? null,
    magieFokussieren: alle.find((h) => h.gruppe === 'weitere' && /kontinuierlich/i.test(h.art) && h.ticks === null) ?? null,
  };
  CACHE.set(k, r);
  return r;
}

/** Gilt der Tick-Zuschlag für diese Handlung? (jede sofortige Aktion und jeder Gelegenheitsangriff) */
export function zuschlagGilt(h: Pick<Handlung, 'art' | 'name'>, r: Tickregeln | null = tickregeln()): boolean {
  if (!r) return false;
  return r.zuschlagArten.some((a) => a.toLowerCase() === h.art.toLowerCase()) || r.zuschlagHandlungen.includes(h.name);
}

export interface TickSchritt { name: string; art: string; ticks: number; teile: string[] }
export interface TickKosten {
  /** Summe aller Schritte (Fernkampf: Bereitmachen + Angriff; Zauber: Fokussieren + Auslösen); null, wenn eine Dauer nicht in Ticks angegeben ist */
  gesamt: number | null;
  schritte: TickSchritt[];
  /** Dauer, die nicht in Ticks angegeben ist (Zauberdauer in Minuten) */
  sonst?: string;
  quelle: string;
}

/** Dauer einer Handlung mit fester Grunddauer und dem Tick-Zuschlag der Ausrüstung, falls er für sie gilt */
export function handlungsTicks(h: Handlung, zuschlag: number, r: Tickregeln | null = tickregeln()): number | null {
  if (h.ticks === null) return null;
  return h.ticks + (zuschlag > 0 && zuschlagGilt(h, r) ? zuschlag : 0);
}

const schritt = (h: Handlung | null, fallbackName: string, grund: number, grundText: string, zuschlag: number, r: Tickregeln, min?: number | null): TickSchritt => {
  const name = h?.name ?? fallbackName; const art = h?.art ?? '';
  const z = zuschlag > 0 && h && zuschlagGilt(h, r) ? zuschlag : 0;
  const roh = grund + z;
  const ticks = min ? Math.max(min, roh) : roh;
  const teile = [`${grundText} ${grund}`, ...(z ? [`Tick-Zuschlag ${z}`] : []), ...(ticks !== roh ? [`mindestens ${min}`] : [])];
  return { name, art, ticks, teile };
};

/**
 * Ticks eines Waffenangriffs. Nahkampf: eine sofortige Aktion in Höhe der WGS (nie unter dem Minimum aus dem Paket);
 * Fernkampf: Bereitmachen (kontinuierlich, WGS) und der Angriff (sofortig, feste Dauer). `wgs` enthält schon die Aufschläge
 * der Waffe (Mindestattribute, falsche Hand).
 */
export function angriffsTicks(wgs: number, nahkampf: boolean, zuschlag: number, k: Katalog | null = aktiverKatalog()): TickKosten | null {
  const r = tickregeln(k);
  if (!r || !Number.isFinite(wgs)) return null;
  if (nahkampf) {
    const s = schritt(r.nahkampfAngriff, 'Nahkampfangriff', wgs, 'WGS', zuschlag, r, r.nahkampfMindestens);
    return { gesamt: s.ticks, schritte: [s], quelle: r.nahkampfQuelle };
  }
  const fa = r.fernkampfAngriff;
  if (!fa || fa.ticks === null) return null;
  const b = schritt(r.bereitmachen, 'Bereitmachen', wgs, 'WGS', zuschlag, r);
  const a = schritt(fa, fa.name, fa.ticks, 'Grunddauer', zuschlag, r);
  return { gesamt: b.ticks + a.ticks, schritte: [b, a], quelle: fa.quelle };
}

/** Ticks nach einem herausragenden Angriff (einer weniger, beim Nahkampf nie unter dem Minimum); null, wenn nichts zu ändern ist */
export function herausragendTicks(kosten: TickKosten | null, einstufung: string, nahkampf: boolean, k: Katalog | null = aktiverKatalog()): { ticks: number; weniger: number; quelle: string } | null {
  const r = tickregeln(k);
  if (!r?.herausragend || !kosten?.schritte.length || einstufung !== r.herausragend.einstufung) return null;
  const angriff = kosten.schritte[kosten.schritte.length - 1];
  const neu = Math.max(nahkampf && r.nahkampfMindestens ? r.nahkampfMindestens : 1, angriff.ticks - r.herausragend.ticksWeniger);
  if (neu === angriff.ticks) return null;
  return { ticks: neu, weniger: angriff.ticks - neu, quelle: r.herausragend.quelle };
}

/**
 * Ticks eines Zaubers: Magie fokussieren (kontinuierlich, Zauberdauer) und Auslösen (sofortig, mit Tick-Zuschlag).
 * `ausloesen`: Auslösezeit nach EG und Meisterschaften, sonst die Grunddauer aus dem Paket.
 */
export function zauberTicks(zauberdauer: string | undefined, zuschlag: number, ausloesen?: number, k: Katalog | null = aktiverKatalog()): TickKosten | null {
  const r = tickregeln(k);
  if (!r || r.ausloesen === null) return null;
  const m = (zauberdauer ?? '').match(/^\s*(\d+)\s*(Ticks?|Minuten?)\b/i);
  const a = schritt(r.zauberAusloesen, 'Zauber auslösen', ausloesen ?? r.ausloesen, 'Auslösezeit', zuschlag, r);
  if (!m) return { gesamt: null, schritte: [a], sonst: zauberdauer || undefined, quelle: r.ausloesenQuelle };
  if (!/^tick/i.test(m[2])) return { gesamt: null, schritte: [a], sonst: `${m[1]} ${m[2]}`, quelle: r.ausloesenQuelle };
  const f = schritt(r.magieFokussieren, 'Magie fokussieren', Number(m[1]), 'Zauberdauer', zuschlag, r);
  return { gesamt: f.ticks + a.ticks, schritte: [f, a], quelle: r.ausloesenQuelle };
}

/** Kurzer Text „Bereitmachen 7 + Fernkampfangriff 3“ bzw. „WGS 8 + Tick-Zuschlag 1“ */
export function tickText(t: TickKosten): string {
  const s = t.schritte.length === 1 ? t.schritte[0].teile.join(' + ') : t.schritte.map((x) => `${x.name} ${x.ticks}`).join(' + ');
  return t.sonst ? `${t.sonst} + ${s}` : s;
}

/** Dauer von Anwendungen einer Fertigkeit, die das Paket in Ticks angibt (z. B. „20 Ticks je Probe“) */
export function fertigkeitsTicks(fertigkeit: string, k: Katalog | null = aktiverKatalog()): { titel: string; dauer: string; quelle: string }[] {
  if (!k) return [];
  // Anzeige „Schlösser & Fallen“, Paket „Schlösser und Fallen“
  const e = k.nachName('fertigkeit', fertigkeit)[0] ?? k.nachName('fertigkeit', fertigkeit.replace(/\s+&\s+/g, ' und '))[0];
  if (!e) return [];
  const l = (e.daten.anwendungen_strukturiert ?? []) as { titel?: string; probe?: { dauer?: string } }[];
  return l.filter((a) => a.titel && typeof a.probe?.dauer === 'string' && /\bTicks?\b/.test(a.probe.dauer))
    .map((a) => ({ titel: a.titel!, dauer: a.probe!.dauer!, quelle: quelleText(k, e) }));
}
