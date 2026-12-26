/**
 * Tick-Kosten jeder Handlung aus dem Paket (GRW S. 157–167; herausragender Angriff S. 95; Tick-Zuschlag S. 187; Auslösen eines Zaubers S. 222).
 * Datenseite: Werkzeuge/regelpakete/kernregeln.py (Tabellen „Name / Art / Dauer“ der Handlungsabschnitte, `tick_zuschlag`,
 * `angriff_mindestens_ticks`, `herausragend`, `sonstiges`, `ausloesezeit_ticks`, jeweils mit Belegsätzen).
 * Hier steht nur, was eine Handlung kostet; die Figur auf dem Spielbrett bewegt components/play/FigurBewegen.tsx. Ohne Paket: keine Angaben.
 */
import { nTicks } from './tickText';
import type { Katalog } from './katalog';
import { aktiverKatalog, meisterschaftId } from './bruecke';
import type { CharacterState, StatusCondition } from '../types';
import { quelleText } from './relikte';
import { ausloeserTicks, waffenMerkmale } from './merkmale';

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
  /** Kennung aus dem Paket („laufen“, „atemholen“ …): Daran hängt der Editor, was der Knopf tut */
  schluessel: string;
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
    const l = e?.daten.strukturiert?.handlungen as { name: string; schluessel?: string; art: string; ticks?: number; text?: string }[] | undefined;
    if (!e || !Array.isArray(l)) continue;
    for (const h of l) out.push({ gruppe: g, gruppenName: e.name, name: h.name, schluessel: h.schluessel ?? '', art: h.art, ticks: typeof h.ticks === 'number' ? h.ticks : null, text: h.text ?? null, quelle: q(ID[g], k) });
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
  /** andere Dauer unter einer Bedingung, die der Spieler prüft (Nebenwaffe mit Meister mit zwei Waffen u. a.) */
  varianten?: { text: string; gesamt: number; quelle: string }[];
  quelle: string;
}

/** Änderung der Dauer durch eine Meisterschaft (Paketfeld `tick_aenderung`, Stand 106) */
export interface TickAenderung {
  quelle: string;
  /** angriff: der ganze Angriff; helfen: Hilfsangriff; aktion_dauer: andere Dauer einer Aktion aus einer anderen Meisterschaft (Stand 158) */
  ziel: 'wgs' | 'bereitmachen' | 'handlung' | 'fertigkeit' | 'wgs_nebenwaffe' | 'aktion' | 'aktion_dauer' | 'angriff' | 'helfen';
  weniger?: number; ticks?: number; mindestens?: number;
  /** wgs_nebenwaffe: WGS der Nebenwaffe mal diesem Faktor (Meister mit zwei Waffen, Beidhändiger Angriff) */
  faktor?: number;
  /** Waffen: Fertigkeit (bei 'eigene' im Paket: die, unter der der Held die Meisterschaft führt); sonst Fertigkeit der Anwendung */
  fertigkeit?: string;
  merkmal?: string; gruppe?: string;
  /** gilt nur in dieser Lage; der Spieler klickt sie im Angriffsfenster an */
  wahl?: string;
  /** gilt auch für den Angriff des Begleiters (Paarkampf) */
  partner?: boolean;
  /** zählt erst nach dem Wurf: nur beim Streiftreffer */
  bei?: 'streiftreffer';
  handlung?: string; art?: string; nur?: string;
  /** aktion: Name der Aktion, die die Meisterschaft verleiht (Sammeln, Schlachtplan …) */
  name?: string;
  titel?: string; dauer?: string;
  /** Fertigkeit, unter der der Held die Meisterschaft führt */
  gelerntIn?: string;
}
/** Alles am Helden, was Ticks ändert: Tick-Zuschlag, Benommen (je Stufe), Meisterschaften */
export interface TickKontext { zuschlag: number; benommen: number; aenderungen: TickAenderung[] }
export const LEERER_KONTEXT: TickKontext = { zuschlag: 0, benommen: 0, aenderungen: [] };

/** Meisterschaften des Helden mit Feld `tick_aenderung` */
export function tickAenderungen(c: Pick<CharacterState, 'masteries'>, k: Katalog | null = aktiverKatalog()): TickAenderung[] {
  if (!k) return [];
  const out: TickAenderung[] = [];
  const gesehen = new Set<string>();
  for (const [skill, l] of Object.entries(c.masteries ?? {})) for (const m of l ?? []) {
    const id = meisterschaftId(k, m.name, skill, m.regelId);
    const e = id ? k.get(id) : undefined;
    const ta = e?.daten.strukturiert?.tick_aenderung as Omit<TickAenderung, 'quelle'>[] | undefined;
    if (!e || !Array.isArray(ta) || gesehen.has(`${e.id}|${skill}`)) continue;
    gesehen.add(`${e.id}|${skill}`);
    for (const a of ta) out.push({ ...a, quelle: e.name, gelerntIn: skill, ...(a.fertigkeit === 'eigene' ? { fertigkeit: skill } : {}) });
  }
  return out;
}

/** Ticks, um die Zustände jede Handlung verlangsamen (Benommen: je Stufe, Paketfeld `handlungen_ticks_je_stufe`) */
export function zustandsTicks(conditions: StatusCondition[] | undefined, k: Katalog | null = aktiverKatalog()): number {
  if (!k || !conditions?.length) return 0;
  return conditions.reduce((n, c) => {
    const je = k.nachName('zustand', c.key)[0]?.daten.strukturiert?.handlungen_ticks_je_stufe;
    return n + (typeof je === 'number' ? je * (c.level || 1) : 0);
  }, 0);
}

export const gleicheFertigkeit = (a?: string, b?: string) => !!a && !!b && a.replace(/\s+&\s+/g, ' und ') === b.replace(/\s+&\s+/g, ' und ');

/** Dauer einer Handlung mit fester Grunddauer und dem Tick-Zuschlag der Ausrüstung, falls er für sie gilt */
export function handlungsTicks(h: Handlung, zuschlag: number, r: Tickregeln | null = tickregeln()): number | null {
  if (h.ticks === null) return null;
  return h.ticks + (zuschlag > 0 && zuschlagGilt(h, r) ? zuschlag : 0);
}

/** Eine Zeile der Handlungstabellen für diesen Helden: Meisterschaften ohne Bedingung eingerechnet, die übrigen als Hinweis */
export interface HandlungFuerHeld { ticks: number | null; art: string; text: string; teile: string[]; hinweise: string[] }
export function handlungFuer(h: Handlung, kx: TickKontext, r: Tickregeln | null = tickregeln()): HandlungFuerHeld {
  const passend = kx.aenderungen.filter((a) => a.ziel === 'handlung' && a.handlung === h.name);
  const fest = passend.filter((a) => !a.nur);
  const hinweise = passend.filter((a) => a.nur).map((a) => `${a.quelle}: ${a.ticks !== undefined ? nTicks(a.ticks) : `${nTicks(a.weniger!)} weniger`} ${a.nur}`);
  let art = h.art; let grund = h.ticks; const teile: string[] = [];
  for (const a of fest) {
    if (a.art) art = a.art;
    if (a.ticks !== undefined) { grund = a.ticks; teile.push(`${a.quelle} ${a.ticks}`); }
    else if (a.weniger && grund !== null) { grund = Math.max(0, grund - a.weniger); teile.push(`${a.quelle} −${a.weniger}`); }
  }
  const z = kx.zuschlag > 0 && r && zuschlagGilt({ art, name: h.name }, r) ? kx.zuschlag : 0;
  if (z) teile.push(`Tick-Zuschlag ${z}`);
  if (kx.benommen) teile.push(`Benommen ${kx.benommen}`);
  if (grund === null) {
    const zusatz = z + kx.benommen;
    return { ticks: null, art, text: zusatz ? `${h.text} + ${zusatz}` : (h.text ?? ''), teile, hinweise };
  }
  const ticks = grund + z + kx.benommen;
  return { ticks, art, text: nTicks(ticks), teile, hinweise };
}

/** Einen Zustand abschütteln (Brennend löschen): feste Dauer, mit passender Meisterschaft kürzer (Aktion „<Zustand> …“ im Paket) */
export function abschuettelnTicks(zustand: string, grund: number, kx: TickKontext): { ticks: number; quelle?: string } {
  const a = kx.aenderungen.find((x) => x.ziel === 'aktion' && x.ticks !== undefined && x.ticks < grund && x.name?.startsWith(`${zustand} `));
  return { ticks: (a?.ticks ?? grund) + kx.benommen, quelle: a?.quelle };
}

/** Ticks einer Handlung mit fester Dauer (Name wie in den Tabellen) für diesen Helden; null: steht nicht im Paket */
export function ticksFuer(name: string, kx: TickKontext, k: Katalog | null = aktiverKatalog()): number | null {
  const h = handlungen(k).find((x) => x.name === name);
  return h ? handlungFuer(h, kx, tickregeln(k)).ticks : null;
}

/** Einen Trank trinken: aus der Hand oder erst aus der Gürteltasche geholt (GRW S. 167; Zahl der Handgriffe aus dem Paket) */
export function trankTicks(kx: TickKontext, griffe: { hand: number; tasche: number } | null | undefined): { text: string; ticks: number }[] {
  const t = ticksFuer('Gegenstand verwenden', kx);
  return t === null || !griffe ? [] : [{ text: 'aus der Hand', ticks: t * griffe.hand }, { text: 'aus der Gürteltasche', ticks: t * griffe.tasche }];
}

const schritt = (h: Handlung | null, fallbackName: string, grund: number, grundText: string, zuschlag: number, r: Tickregeln,
  min?: number | null, extra: { text: string; wert: number }[] = [], benommen = 0, art?: string): TickSchritt => {
  const name = h?.name ?? fallbackName; const a = art ?? h?.art ?? '';
  const z = zuschlag > 0 && zuschlagGilt({ art: a, name }, r) ? zuschlag : 0;
  const basis = Math.max(0, grund + extra.reduce((n, x) => n + x.wert, 0));
  const roh = basis + z + benommen;
  const ticks = min ? Math.max(min, roh) : roh;
  const teile = [`${grundText} ${grund}`, ...extra.map((x) => `${x.text} ${x.wert > 0 ? '+' : '−'}${Math.abs(x.wert)}`),
    ...(z ? [`Tick-Zuschlag ${z}`] : []), ...(benommen ? [`Benommen ${benommen}`] : []), ...(ticks !== roh ? [`mindestens ${min}`] : [])];
  return { name, art: a, ticks, teile };
};

/** Trägt die Waffe dieses Merkmal? */
const hatMerkmal = (merkmale: string | undefined, name: string) => new RegExp(`(^|[,;\\s])${name}\\b`, 'i').test(merkmale ?? '');

/** Änderungen der WGS durch Meisterschaften (Klingentanz, Improvisation …) für eine Waffe dieser Fertigkeit */
function wgsAendern(wgs: number, skill: string | undefined, merkmale: string | undefined, l: TickAenderung[]): { text: string; wert: number }[] {
  const out: { text: string; wert: number }[] = [];
  let w = wgs;
  for (const a of l) {
    if (a.ziel !== 'wgs' || !a.weniger || !gleicheFertigkeit(a.fertigkeit, skill)) continue;
    if (a.merkmal && !hatMerkmal(merkmale, a.merkmal)) continue;
    const neu = Math.max(Math.min(w, a.mindestens ?? 0), w - a.weniger);
    if (neu !== w) { out.push({ text: a.quelle, wert: neu - w }); w = neu; }
  }
  return out;
}

/** Weniger Ticks fürs Bereitmachen (Schnellschütze, Schnellziehen); innerhalb einer Gruppe zählt die größte Minderung */
function bereitmachenAendern(skill: string | undefined, merkmale: string | undefined, l: TickAenderung[]): { text: string; wert: number }[] {
  const je = new Map<string, TickAenderung>();
  for (const a of l) {
    if (a.ziel !== 'bereitmachen' || !a.weniger || !gleicheFertigkeit(a.fertigkeit, skill) || (a.merkmal && !hatMerkmal(merkmale, a.merkmal))) continue;
    const g = a.gruppe ?? a.quelle; const alt = je.get(g);
    if (!alt || (alt.weniger ?? 0) < a.weniger) je.set(g, a);
  }
  return [...je.values()].map((a) => ({ text: a.quelle, wert: -(a.weniger ?? 0) }));
}

export interface WaffenInfo {
  skill?: string; merkmale?: string;
  /** Manöver mit eigener Dauer (Entwaffnen: Grunddauer + Anteil der WGS, kaufmännisch gerundet, GRW S. 11) */
  manoever?: { name: string; ticks: number; wgsFaktor?: number };
  /** Lücke suchen bzw. Zielen vor dem Angriff (kontinuierlich, vom Spieler gewählte Ticks) */
  vorbereitung?: { name: string; ticks: number };
  /** Waffe in der Nebenhand (zweite Waffe) */
  nebenwaffe?: boolean;
  /** Gelegenheitsangriff (Reaktion): Meisterschaften der Waffenfertigkeit können ihn beschleunigen */
  gelegenheit?: boolean;
  /** angeklickte Lagen (Feld `wahl`), nach dem Namen der Meisterschaft */
  gewaehlt?: ReadonlySet<string>;
  /** Hilfsangriff (GRW S. 167) */
  hilfe?: boolean;
  /** Fernkampf: besonderes Geschoss, das beim Bereitmachen Ticks kostet */
  geschoss?: { name: string; ticks: number } | null;
}

/** Änderungen, die vor dem Wurf gelten: ohne Lage oder mit angeklickter Lage, nicht die für das Ergebnis */
const geltende = (l: TickAenderung[], gewaehlt?: ReadonlySet<string>) => l.filter((a) => !a.bei && (!a.wahl || !!gewaehlt?.has(a.quelle)));

/** WGS nach allen Meisterschaften (für Handlungen, die einen Teil davon kosten) */
export function wirksameWgs(wgs: number, kx: TickKontext, waffe: WaffenInfo = {}): number {
  return Math.max(0, wgs + wgsAendern(wgs, waffe.skill, waffe.merkmale, geltende(kx.aenderungen, waffe.gewaehlt)).reduce((n, x) => n + x.wert, 0));
}

/**
 * Ticks eines Waffenangriffs. Nahkampf: eine sofortige Aktion in Höhe der WGS (nie unter dem Minimum aus dem Paket);
 * Fernkampf: Bereitmachen (kontinuierlich, WGS) und der Angriff (sofortig, feste Dauer). `wgs` enthält schon die Aufschläge
 * der Waffe (Mindestattribute, falsche Hand). Kontext: Tick-Zuschlag, Benommen, Meisterschaften des Helden.
 */
export function angriffsTicks(wgs: number, nahkampf: boolean, kontext: number | TickKontext, k: Katalog | null = aktiverKatalog(), waffe: WaffenInfo = {}): TickKosten | null {
  const t = angriffsTicksOhneVorbereitung(wgs, nahkampf, kontext, k, waffe);
  const v = waffe.vorbereitung;
  if (!t || !v || !(v.ticks > 0)) return t;
  // vor dem Angriff (Fernkampf: nach dem Bereitmachen): kontinuierliche Aktion, ohne Tick-Zuschlag, mit Benommen
  const benommen = typeof kontext === 'number' ? 0 : kontext.benommen;
  const s: TickSchritt = { name: v.name, art: 'Kontinuierliche Aktion', ticks: v.ticks + benommen, teile: [`${v.name} ${v.ticks}`, ...(benommen ? [`Benommen ${benommen}`] : [])] };
  const schritte = [...t.schritte.slice(0, -1), s, t.schritte[t.schritte.length - 1]];
  return { ...t, gesamt: t.gesamt === null ? null : t.gesamt + s.ticks, schritte };
}

function angriffsTicksOhneVorbereitung(wgs: number, nahkampf: boolean, kontext: number | TickKontext, k: Katalog | null, waffe: WaffenInfo): TickKosten | null {
  const r = tickregeln(k);
  if (!r || !Number.isFinite(wgs)) return null;
  const kx0 = typeof kontext === 'number' ? { ...LEERER_KONTEXT, zuschlag: kontext } : kontext;
  const kx = { ...kx0, aenderungen: geltende(kx0.aenderungen, waffe.gewaehlt) };
  // Änderungen am ganzen Angriff bzw. am Hilfsangriff: nicht an der WGS, von der manche Manöver die Hälfte nehmen
  const ganz = kx.aenderungen.filter((a) => a.ziel === (waffe.hilfe ? 'helfen' : 'angriff') && a.weniger && gleicheFertigkeit(a.fertigkeit, waffe.skill)).map((a) => ({ text: a.quelle, wert: -a.weniger! }));
  const wa = wgsAendern(wgs, waffe.skill, waffe.merkmale, kx.aenderungen);
  if (waffe.gelegenheit) for (const a of kx.aenderungen) {
    if (a.ziel === 'handlung' && a.handlung === 'Gelegenheitsangriff' && a.weniger && gleicheFertigkeit(a.gelerntIn, waffe.skill)) wa.push({ text: a.quelle, wert: -a.weniger });
  }
  if (nahkampf && waffe.manoever) {
    // erst alle Änderungen der WGS einrechnen, dann teilen (Kernregel Rundung, GRW S. 11)
    const m = waffe.manoever;
    const w = Math.max(0, wgs + wa.reduce((n, x) => n + x.wert, 0));
    const anteil = m.wgsFaktor ? Math.trunc(w * m.wgsFaktor + 0.5) : 0;
    const extra = m.wgsFaktor ? [{ text: `${m.wgsFaktor === 0.5 ? 'halbe' : `${m.wgsFaktor} ×`} WGS${wa.length ? ` (${w})` : ` (${wgs})`}`, wert: anteil }] : [];
    const s = schritt(r.nahkampfAngriff, 'Nahkampfangriff', m.ticks, m.name, kx.zuschlag, r, r.nahkampfMindestens, [...extra, ...ganz], kx.benommen);
    return { gesamt: s.ticks, schritte: [s], quelle: r.nahkampfQuelle };
  }
  if (nahkampf) {
    const s = schritt(r.nahkampfAngriff, 'Nahkampfangriff', wgs, 'WGS', kx.zuschlag, r, r.nahkampfMindestens, [...wa, ...ganz], kx.benommen);
    // Nebenwaffe: halbe WGS, nachdem alle Änderungen eingerechnet sind (Kernregel Rundung, GRW S. 11)
    const varianten = waffe.nebenwaffe ? kx.aenderungen.filter((a) => a.ziel === 'wgs_nebenwaffe' && a.faktor && gleicheFertigkeit(a.fertigkeit, waffe.skill)).map((a) => {
      const w = Math.max(0, wgs + wa.reduce((n, x) => n + x.wert, 0));
      const teil = Math.trunc(w * a.faktor! + 0.5);
      const v = schritt(r.nahkampfAngriff, 'Nahkampfangriff', teil, `${a.faktor === 0.5 ? 'halbe' : `${a.faktor} ×`} WGS (${w})`, kx.zuschlag, r, r.nahkampfMindestens, ganz, kx.benommen);
      return { text: `${a.quelle}${a.nur ? ` (${a.nur})` : ''}`, gesamt: v.ticks, quelle: a.quelle };
    }) : [];
    return { gesamt: s.ticks, schritte: [s], quelle: r.nahkampfQuelle, ...(varianten.length ? { varianten } : {}) };
  }
  const fa = r.fernkampfAngriff;
  if (!fa || fa.ticks === null) return null;
  const b = schritt(r.bereitmachen, 'Bereitmachen', wgs, 'WGS', kx.zuschlag, r, null,
    [...wa, ...bereitmachenAendern(waffe.skill, waffe.merkmale, kx.aenderungen), ...(waffe.geschoss?.ticks ? [{ text: waffe.geschoss.name, wert: waffe.geschoss.ticks }] : [])], kx.benommen);
  // Merkmal der Waffe, durch das das Auslösen länger dauert
  const ausl = ausloeserTicks(waffenMerkmale(waffe.merkmale, k));
  const a = schritt(fa, fa.name, fa.ticks, 'Grunddauer', kx.zuschlag, r, null, ausl ? [{ text: ausl.name, wert: ausl.ticks }] : [], kx.benommen);
  return { gesamt: b.ticks + a.ticks, schritte: [b, a], quelle: fa.quelle };
}

export interface Nachtrag { text: string; ticks: number }
/**
 * Was das Ergebnis an der Dauer ändert: weniger Ticks (herausragend, Kampfstil beim Streiftreffer; nie unter dem Minimum des
 * Nahkampfangriffs) und Ticks, die ein gelungenes Manöver zusätzlich kostet. `mehr`: Unterschied zur Dauer vor dem Wurf.
 */
export function dauerNachErgebnis(kosten: TickKosten | null, weniger: Nachtrag[], mehr: Nachtrag[], nahkampf: boolean, k: Katalog | null = aktiverKatalog()): { ticks: number; mehr: number } | null {
  const angriff = kosten?.schritte[kosten.schritte.length - 1];
  if (!angriff) return null;
  const min = Math.min(angriff.ticks, (nahkampf ? tickregeln(k)?.nahkampfMindestens : null) ?? 1);
  const neu = Math.max(min, angriff.ticks - weniger.reduce((n, x) => n + x.ticks, 0)) + mehr.reduce((n, x) => n + x.ticks, 0);
  return { ticks: neu, mehr: neu - angriff.ticks };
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
 * `ausloesen`: Auslösezeit nach EG und Meisterschaften, sonst die Grunddauer aus dem Paket. `frei`: Meisterschaft, mit der beim
 * Auslösen weder Tick-Zuschlag noch Zustände verlangsamen.
 */
export function zauberTicks(zauberdauer: string | undefined, zuschlag: number, ausloesen?: number, k: Katalog | null = aktiverKatalog(), benommen = 0, frei: string | null = null): TickKosten | null {
  const r = tickregeln(k);
  if (!r || r.ausloesen === null) return null;
  const m = (zauberdauer ?? '').match(/^\s*(\d+)\s*(Ticks?|Minuten?)\b/i);
  const a = schritt(r.zauberAusloesen, 'Zauber auslösen', ausloesen ?? r.ausloesen, 'Auslösezeit', frei ? 0 : zuschlag, r, null, [], frei ? 0 : benommen);
  if (frei && (benommen || (zuschlag > 0 && zuschlagGilt(a, r)))) a.teile.push(`${frei}: nicht verlangsamt`);
  if (!m) return { gesamt: null, schritte: [a], sonst: zauberdauer || undefined, quelle: r.ausloesenQuelle };
  if (!/^tick/i.test(m[2])) return { gesamt: null, schritte: [a], sonst: / und \d+ Ticks?$/.test(zauberdauer!) ? zauberdauer : `${m[1]} ${m[2]}`, quelle: r.ausloesenQuelle };
  const f = schritt(r.magieFokussieren, 'Magie fokussieren', Number(m[1]), 'Zauberdauer', zuschlag, r, null, [], benommen);
  return { gesamt: f.ticks + a.ticks, schritte: [f, a], quelle: r.ausloesenQuelle };
}

/** Kurzer Text „Bereitmachen 7 + Fernkampfangriff 3“ bzw. „WGS 8 + Tick-Zuschlag 1“ */
export function tickText(t: TickKosten): string {
  const s = t.schritte.length === 1 ? t.schritte[0].teile.join(' + ') : t.schritte.map((x) => `${x.name} ${x.ticks}`).join(' + ');
  return t.sonst ? `${t.sonst} + ${s}` : s;
}

/** Dauer von Anwendungen einer Fertigkeit, die das Paket in Ticks angibt (z. B. „20 Ticks je Probe“), mit Meisterschaften des Helden */
export function fertigkeitsTicks(fertigkeit: string, k: Katalog | null = aktiverKatalog(), aenderungen: TickAenderung[] = []): { titel: string; dauer: string; quelle: string }[] {
  if (!k) return [];
  // Anzeige „Schlösser & Fallen“, Paket „Schlösser und Fallen“
  const e = k.nachName('fertigkeit', fertigkeit)[0] ?? k.nachName('fertigkeit', fertigkeit.replace(/\s+&\s+/g, ' und '))[0];
  if (!e) return [];
  const l = (e.daten.anwendungen_strukturiert ?? []) as { titel?: string; probe?: { dauer?: string } }[];
  const out = l.filter((a) => a.titel && typeof a.probe?.dauer === 'string' && /\bTicks?\b/.test(a.probe.dauer))
    .map((a) => ({ titel: a.titel!, dauer: a.probe!.dauer!, quelle: quelleText(k, e) }));
  for (const a of aenderungen) {
    if (a.ziel !== 'fertigkeit' || !a.dauer || !gleicheFertigkeit(a.fertigkeit, e.name)) continue;
    if (a.titel) { out.push({ titel: a.titel, dauer: `${a.dauer} (${a.quelle})`, quelle: a.quelle }); continue; }
    if (out.length) out.forEach((x) => { x.dauer = `${a.dauer} (${a.quelle})`; x.quelle = a.quelle; });
    else out.push({ titel: e.name, dauer: `${a.dauer} (${a.quelle})`, quelle: a.quelle });
  }
  return out;
}

/** Aktionen, die Meisterschaften des Helden verleihen, als Handlungen mit fester Dauer (Paketfeld tick_aenderung, ziel aktion) */
export function meisterschaftsAktionen(kx: TickKontext): Handlung[] {
  return kx.aenderungen.filter((a) => a.ziel === 'aktion' && typeof a.ticks === 'number' && a.name).map((a) => {
    const kuerzer = kx.aenderungen.find((x) => x.ziel === 'aktion_dauer' && x.name === a.name && x.ticks !== undefined);
    return { gruppe: 'weitere' as const, gruppenName: 'Aus deinen Meisterschaften', name: a.name!, schluessel: `aktion:${a.name}`, art: a.art ?? '', ticks: kuerzer?.ticks ?? a.ticks!, text: null, quelle: kuerzer?.quelle ?? a.quelle };
  });
}

