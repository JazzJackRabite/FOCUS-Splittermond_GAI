/**
 * Tiergestalt (GRW S. 218–219). Datenseite: Werkzeuge/regelpakete/kernregeln.py (Regel zur Tiergestalt, id TIERGESTALT_ID,
 * `strukturiert`: `formen` je Zauber, `fliegend_merkmal`, `schaden_anteilig`, `ausruestung_last_hoechstens`, `geste_formel_fehlen`, `mondzeichen_behalten`,
 * `optional` = Optionalregel „Werteveränderungen in Tiergestalt“ mit `vom_tier` und `behalten`).
 * Wesen kommen aus dem Katalog (Typ kreatur/tier mit Wertekasten, auch aus Grimoires). Ohne Paket: keine Formen.
 */
import type { Katalog } from './katalog';
import type { Eintrag } from './typen';
import { aktiverKatalog } from './bruecke';
import { typusListe, wertekasten } from './begleiter';
import { gesundheitsfelder, gesundheitsstufen, lebenslage, type BegleiterZustand, type Lebenslage } from './vitals';

export const TIERGESTALT_ID = 'grw:regel:magie-regeln:tiergestalt';

export interface Form {
  zauber: string; typus: string[]; gk_von: number; gk_bis: number; monstergrad_bis: number;
  /** true = nur flugfähige, false = nur nicht flugfähige, null = beides */
  fliegend: boolean | null;
  /** Bonus auf die vom Tier übernommenen Fertigkeiten, wenn der Zauber verstärkt ist */
  verstaerkt_bonus?: number;
  belege: { id: string; text: string }[];
}
export interface TiergestaltRegeln {
  formen: (Form & { name: string })[];
  schadenAnteilig: boolean; lastHoechstens: number | null; gesteFormelFehlen: boolean; mondzeichenBehalten: boolean; angeboreneMagieNicht: boolean;
  optional: {
    vomTier: { attribute: string[]; werte: string[]; merkmaleAusser: string[]; fertigkeiten: boolean; meisterschaften: boolean; koerperlicheAngriffe: boolean };
    behalten: { attribute: string[]; werte: string[]; magieschulen: boolean; zauber: boolean };
    andereFertigkeitenSpielleitung: boolean;
  } | null;
}

export function tiergestaltRegeln(k: Katalog | null = aktiverKatalog()): TiergestaltRegeln | null {
  const s = k?.get(TIERGESTALT_ID)?.daten.strukturiert;
  if (!k || !s || !Array.isArray(s.formen)) return null;
  const o = s.optional;
  return {
    formen: s.formen.map((f: Form) => ({ ...f, name: k.get(f.zauber)?.name ?? f.zauber })),
    schadenAnteilig: !!s.schaden_anteilig,
    lastHoechstens: typeof s.ausruestung_last_hoechstens === 'number' ? s.ausruestung_last_hoechstens : null,
    gesteFormelFehlen: !!s.geste_formel_fehlen,
    mondzeichenBehalten: !!s.mondzeichen_behalten,
    angeboreneMagieNicht: !!s.angeborene_magie_nicht,
    optional: o ? {
      vomTier: {
        attribute: o.vom_tier?.attribute ?? [], werte: o.vom_tier?.werte ?? [], merkmaleAusser: o.vom_tier?.merkmale_ausser ?? [],
        fertigkeiten: !!o.vom_tier?.fertigkeiten, meisterschaften: !!o.vom_tier?.meisterschaften, koerperlicheAngriffe: !!o.vom_tier?.koerperliche_angriffe,
      },
      behalten: { attribute: o.behalten?.attribute ?? [], werte: o.behalten?.werte ?? [], magieschulen: !!o.behalten?.magieschulen, zauber: !!o.behalten?.zauber },
      andereFertigkeitenSpielleitung: !!o.andere_fertigkeiten_spielleitung,
    } : null,
  };
}

/** Monstergrad als Einzelgegner (Wert vor dem Spiegelstrich, GRW S. 265); „0-“ liegt unter 0 */
export function monstergradEinzel(text: unknown): number | null {
  const m = String(text ?? '').match(/^\s*(\d+)\s*(-)?\s*\//) ?? String(text ?? '').match(/^\s*(\d+)\s*(-)?\s*$/);
  if (!m) return null;
  return Number(m[1]) - (m[2] ? 0.5 : 0);
}

const merkmalTexte = (e: Eintrag): string[] => {
  const d = e.daten.werte_berechnet ?? e.daten;
  if (Array.isArray(d.merkmale_refs)) return d.merkmale_refs.map((m: { text: string }) => m.text);
  return String(d.felder?.merkmale ?? '').split(',').map((x: string) => x.trim()).filter(Boolean);
};
const merkmalIds = (e: Eintrag): string[] => {
  const d = e.daten.werte_berechnet ?? e.daten;
  return Array.isArray(d.merkmale_refs) ? d.merkmale_refs.map((m: { id: string }) => m.id).filter(Boolean) : [];
};

export interface Gestalt { id: string; name: string; quelle: string; gk: number | null; monstergrad: number | null; typus: string[]; fliegend: boolean; eintrag: Eintrag }

function gestaltAus(k: Katalog, e: Eintrag): Gestalt | null {
  const w = wertekasten(e);
  if (!w?.abgeleitete_werte) return null;
  const gk = Number.parseInt(String(w.abgeleitete_werte.GK ?? ''), 10);
  // flugfähig: Merkmal aus dem Paket (`fliegend_merkmal`)
  const fliegendId: string | undefined = k.get(TIERGESTALT_ID)?.daten.strukturiert?.fliegend_merkmal;
  return {
    id: e.id, name: e.name, quelle: k.pakete[e.quelle.paket]?.kuerzel ?? e.quelle.paket,
    gk: Number.isFinite(gk) ? gk : null, monstergrad: monstergradEinzel(w.felder?.monstergrad), typus: typusListe(e),
    fliegend: !!fliegendId && merkmalIds(e).includes(fliegendId), eintrag: e,
  };
}

/** Passt das Wesen zur Form? Mit Gründen, wenn nicht */
export function gestaltPasst(f: Form, g: Gestalt): { passt: boolean; gruende: string[] } {
  const gruende: string[] = [];
  if (!f.typus.some((t) => g.typus.includes(t))) gruende.push(`Typus ${f.typus.join(' oder ')}`);
  if (g.gk === null || g.gk < f.gk_von || g.gk > f.gk_bis) gruende.push(f.gk_von === f.gk_bis ? `Größenklasse ${f.gk_bis}` : `Größenklasse ${f.gk_von}–${f.gk_bis}`);
  if (g.monstergrad === null || g.monstergrad > f.monstergrad_bis) gruende.push(`Monstergrad bis ${f.monstergrad_bis}`);
  if (f.fliegend === true && !g.fliegend) gruende.push('flugfähig');
  if (f.fliegend === false && g.fliegend) gruende.push('nicht flugfähig');
  return { passt: gruende.length === 0, gruende };
}

/** Wesen, in die die Form verwandeln kann (alle Pakete), nach Name */
export function moeglicheGestalten(zauber: string, k: Katalog | null = aktiverKatalog()): Gestalt[] {
  const r = tiergestaltRegeln(k); const f = r?.formen.find((x) => x.zauber === zauber);
  if (!k || !f) return [];
  return Object.values(k.eintraege)
    .filter((e) => e.typ === 'kreatur' || e.typ === 'tier')
    .map((e) => gestaltAus(k, e)).filter((g): g is Gestalt => !!g && gestaltPasst(f, g).passt)
    .sort((a, b) => a.name.localeCompare(b.name, 'de') || a.quelle.localeCompare(b.quelle, 'de'));
}

export function gestalt(id: string, k: Katalog | null = aktiverKatalog()): Gestalt | null {
  const e = k?.get(id);
  return k && e ? gestaltAus(k, e) : null;
}

/** Lebenspunkte je Gesundheitsstufe und Stufen des Wesens */
export function gestaltLeben(g: Gestalt, k: Katalog | null = aktiverKatalog()): { lp: number; stufen: ReturnType<typeof gesundheitsstufen>['stufen'] } {
  const lp = Number.parseInt(String(wertekasten(g.eintrag)?.abgeleitete_werte?.LP ?? ''), 10);
  return { lp: Number.isFinite(lp) ? lp : 0, stufen: gesundheitsstufen(k, merkmalTexte(g.eintrag)).stufen };
}

export interface TiergestaltLage {
  name: string; lp: number; gesamt: number; stufen: Lebenslage['stufen'];
  /** Lebenspunkte des Tieres als Kästchen (wie die Leiste des Helden) */
  felder: ReturnType<typeof gesundheitsfelder>;
  lage: Lebenslage;
}

/** Lebenspunkte in Tiergestalt; null ohne Tiergestalt oder ohne Werte des Wesens */
export function tiergestaltLage(t: { gestalt: string; zustand: BegleiterZustand } | undefined, k: Katalog | null = aktiverKatalog()): TiergestaltLage | null {
  const g = t ? gestalt(t.gestalt, k) : null;
  if (!t || !g) return null;
  const l = gestaltLeben(g, k);
  if (!l.lp || !l.stufen.length) return null;
  const lage = lebenslage(l.lp, l.stufen, t.zustand);
  return { name: g.name, lp: l.lp, gesamt: lage.gesamt, stufen: l.stufen, felder: gesundheitsfelder(lage.gesamt, t.zustand), lage };
}

/** Schaden anteilig übertragen (GRW S. 218): jede Schadensart im gleichen Verhältnis, kaufmännisch gerundet (GRW S. 11) */
export function anteilig(z: BegleiterZustand, gesamtVon: number, gesamtNach: number): BegleiterZustand {
  if (gesamtVon <= 0 || gesamtNach <= 0) return { schaden: 0, betaeubung: 0, kanalisiert: 0 };
  const r = (n?: number) => Math.trunc(((n ?? 0) / gesamtVon) * gesamtNach + 0.5);
  const schaden = Math.min(gesamtNach, r(z.schaden));
  const betaeubung = Math.min(gesamtNach - schaden, r(z.betaeubung));
  const kanalisiert = Math.min(gesamtNach - schaden - betaeubung, r(z.kanalisiert));
  return { schaden, betaeubung, kanalisiert };
}

/** Am Körper getragene Ausrüstung: Last und Grenze (GRW S. 218) */
export function ausruestungInTiergestalt(items: { weight?: number; quantity?: number; equipped?: boolean }[], k: Katalog | null = aktiverKatalog()): { last: number; hoechstens: number | null; zuViel: boolean } {
  const hoechstens = tiergestaltRegeln(k)?.lastHoechstens ?? null;
  const last = items.filter((i) => i.equipped).reduce((n, i) => n + (Number(i.weight) || 0) * Math.max(1, Number(i.quantity) || 1), 0);
  return { last, hoechstens, zuViel: hoechstens !== null && last > hoechstens };
}

/** Bonus der Verstärkung eines Verwandlungszaubers auf die Fertigkeiten des Tieres; 0 ohne Angabe */
export function verstaerktBonus(zauber: string | undefined, k: Katalog | null = aktiverKatalog()): number {
  return tiergestaltRegeln(k)?.formen.find((f) => f.zauber === zauber)?.verstaerkt_bonus ?? 0;
}

export interface WertInTiergestalt { kuerzel: string; wert: string; quelle: 'tier' | 'held' }
export interface FertigkeitInTiergestalt { name: string; wert: number; quelle: 'tier' | 'held' | 'spielleitung' }
export interface WerteInTiergestalt {
  attribute: WertInTiergestalt[]; abgeleitet: WertInTiergestalt[];
  fertigkeiten: FertigkeitInTiergestalt[]; meisterschaften: string[]; merkmale: string[]; ohneMerkmale: string[];
  waffen: NonNullable<ReturnType<typeof wertekasten>>['waffen'];
}

/**
 * Optionalregel „Werteveränderungen in Tiergestalt“ (GRW S. 218–219): körperliche Werte, Fertigkeiten, Meisterschaften, Merkmale (mit
 * Ausnahmen) und Angriffe vom Tier; geistige Werte, Magieschulen und Zauber vom Helden. Nichts wird neu berechnet.
 * Fertigkeiten, die das Tier nicht hat, behält der Held nach Entscheid der Spielleitung (Markierung „spielleitung“).
 */
export function werteInTiergestalt(
  g: Gestalt,
  held: { attribute: Record<string, number>; abgeleitet: Record<string, number | string>; fertigkeiten: Record<string, number> },
  k: Katalog | null = aktiverKatalog(),
): WerteInTiergestalt | null {
  const o = tiergestaltRegeln(k)?.optional; const w = wertekasten(g.eintrag);
  if (!k || !o || !w) return null;
  const tA = w.attribute ?? {}; const tW = w.abgeleitete_werte ?? {};
  const attr = (kz: string) => tA[kz] ?? tA[kz.replace('STÄ', 'STA')] ?? '';
  const attribute: WertInTiergestalt[] = [
    ...o.vomTier.attribute.map((kz) => ({ kuerzel: kz, wert: String(attr(kz)), quelle: 'tier' as const })),
    ...o.behalten.attribute.map((kz) => ({ kuerzel: kz, wert: String(held.attribute[kz] ?? held.attribute[kz.replace('STÄ', 'STA')] ?? ''), quelle: 'held' as const })),
  ];
  const abgeleitet: WertInTiergestalt[] = [
    ...o.vomTier.werte.map((kz) => ({ kuerzel: kz, wert: String(tW[kz] ?? ''), quelle: 'tier' as const })),
    ...o.behalten.werte.map((kz) => ({ kuerzel: kz, wert: String(held.abgeleitet[kz] ?? ''), quelle: 'held' as const })),
  ];
  const d = g.eintrag.daten.werte_berechnet ?? g.eintrag.daten;
  const istSchule = (name: string) => Object.values(k.eintraege).some((e) => e.typ === 'fertigkeit' && e.name === name && e.daten.kategorie === 'Magieschule');
  const tierF: FertigkeitInTiergestalt[] = (Array.isArray(d.fertigkeiten_refs) ? d.fertigkeiten_refs : [])
    .map((f: { id: string; wert: number; text: string }) => ({ name: k.get(f.id)?.name ?? f.text.replace(/\s*-?\d+\s*$/, ''), wert: Number(f.wert) || 0, quelle: 'tier' as const }))
    .filter((f: FertigkeitInTiergestalt) => !istSchule(f.name));
  const schulen = Object.entries(held.fertigkeiten).filter(([n]) => istSchule(n)).map(([name, wert]) => ({ name, wert, quelle: 'held' as const }));
  const andere = o.andereFertigkeitenSpielleitung
    ? Object.entries(held.fertigkeiten).filter(([n]) => !istSchule(n) && !tierF.some((t) => t.name === n)).map(([name, wert]) => ({ name, wert, quelle: 'spielleitung' as const }))
    : [];
  const ausser = new Set(o.vomTier.merkmaleAusser);
  const refs: { id?: string; text: string }[] = Array.isArray(d.merkmale_refs) ? d.merkmale_refs : merkmalTexte(g.eintrag).map((text) => ({ text }));
  return {
    attribute, abgeleitet,
    fertigkeiten: [...tierF, ...schulen, ...andere],
    meisterschaften: o.vomTier.meisterschaften && Array.isArray(d.meisterschaften_refs) ? d.meisterschaften_refs.map((m: { text: string }) => m.text) : [],
    merkmale: refs.filter((m) => !m.id || !ausser.has(m.id)).map((m) => m.text),
    ohneMerkmale: refs.filter((m) => m.id && ausser.has(m.id)).map((m) => m.text),
    waffen: o.vomTier.koerperlicheAngriffe ? w.waffen ?? [] : [],
  };
}

/**
 * Berechnete Werte des Helden in Tiergestalt mit der Optionalregel (GRW S. 218–219): körperliche Attribute, GSW, VTD, SR, KW und
 * Größenklasse sowie die Fertigkeiten des Tieres ersetzen die eigenen; nichts wird neu berechnet (andere Fertigkeiten behalten
 * ihren Gesamtwert). Getragene Ausrüstung ist mitverwandelt: keine Behinderung und kein Tick-Zuschlag.
 * Immer (auch ohne Optionalregel): Gesundheitsstufe und Wundabzug nach den Lebenspunkten des Tieres, denn Schaden geht anteilig über.
 * Ohne Wesen: die Werte unverändert.
 */
export function mitTiergestalt<C extends {
  currentAttributes: Record<string, number>; getAttrValue: (k: string) => number; derived: Record<string, number> | object; groessenklasse: number | null;
  getSkillValue: (s: string) => number; getSkillTotal: (s: string) => number | null; getSkillBonus: (s: string) => number; maxFO: number;
  currentWoundPenalty?: number; currentHealthLevelName?: string; gearHandicap?: number; totalHandicap?: number; gearTickModifier?: number;
}>(calcHeld: C, tg: { gestalt: string; zauber?: string; zustand?: BegleiterZustand; optional?: boolean; verstaerkt?: boolean } | undefined, k: Katalog | null = aktiverKatalog(),
  /** Zustände (Verwundet verschiebt die Wundstufe) und Minderung der Wundabzüge des Helden */
  wunden: { zustaende?: { key: string; level?: number }[]; minderung?: number } = {}): C {
  if (!tg) return calcHeld;
  const g = gestalt(tg.gestalt, k);
  if (!g) return calcHeld;
  let calc = calcHeld;
  const l = tg.zustand ? tiergestaltLage({ gestalt: tg.gestalt, zustand: tg.zustand }, k) : null;
  if (l) {
    // nur echter Schaden zählt (wie beim Helden); ohne ihn die erste Stufe, auch bei Tieren mit nur einer Gesundheitsstufe
    const echt = tg.zustand!.schaden ?? 0;
    const abzug = lebenslage(l.lp, l.stufen, { schaden: echt, zustaende: (wunden.zustaende ?? []).map((z, n) => ({ id: String(n), ...z })) }).wundabzug;
    const alle = gesundheitsstufen(k).stufen;
    const stufe = echt > 0 ? l.stufen[Math.min(l.stufen.length - 1, Math.floor((echt - 1) / l.lp))] : alle[0];
    calc = { ...calcHeld, currentWoundPenalty: abzug < 0 ? Math.min(0, abzug + (wunden.minderung ?? 0)) : 0, currentHealthLevelName: stufe?.name ?? calcHeld.currentHealthLevelName };
  }
  if (!tg.optional) return calc;
  const held = { attribute: calc.currentAttributes, abgeleitet: { ...(calc.derived as Record<string, number>), FO: calc.maxFO }, fertigkeiten: {} as Record<string, number> };
  const w = werteInTiergestalt(g, held, k);
  if (!w) return calc;
  const zahlVon = (s: string) => { const n = Number.parseInt(s, 10); return Number.isFinite(n) ? n : null; };
  const attr = { ...calc.currentAttributes };
  for (const a of w.attribute) if (a.quelle === 'tier') { const n = zahlVon(a.wert); const kz = a.kuerzel === 'STÄ' ? 'STA' : a.kuerzel; if (n !== null) attr[kz] = n; }
  const derived = { ...(calc.derived as Record<string, number>) };
  let gk = calc.groessenklasse;
  for (const a of w.abgeleitet) if (a.quelle === 'tier') {
    const n = zahlVon(a.wert);
    if (n === null) continue;
    if (a.kuerzel === 'GK') gk = n; else if (a.kuerzel !== 'LP' && a.kuerzel in derived) derived[a.kuerzel] = n; // LP führt die Karte der Tiergestalt
  }
  // Verstärkung des Zaubers: Bonus auf die vom Tier übernommenen Fertigkeiten
  const plus = tg.verstaerkt ? verstaerktBonus(tg.zauber, k) : 0;
  const tierF = new Map(w.fertigkeiten.filter((f) => f.quelle === 'tier').map((f) => [f.name, f.wert + plus]));
  return {
    ...calc,
    currentAttributes: attr,
    getAttrValue: (kz: string) => attr[kz] ?? calc.getAttrValue(kz),
    derived: derived as C['derived'],
    groessenklasse: gk,
    ...(calc.totalHandicap !== undefined ? { gearHandicap: 0, totalHandicap: 0, gearTickModifier: 0 } : {}),
    getSkillValue: (s: string) => (tierF.has(s) ? tierF.get(s)! : calc.getSkillValue(s)),
    getSkillTotal: (s: string) => (tierF.has(s) ? tierF.get(s)! : calc.getSkillTotal(s)),
    getSkillBonus: (s: string) => (tierF.has(s) ? 0 : calc.getSkillBonus(s)),
  };
}
