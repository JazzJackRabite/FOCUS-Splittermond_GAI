/**
 * Handwerk und Sammeln (GRW S. 125, 141–145, 179–181, 198, 254–255): Gegenstandsqualität und Verbesserungen, Herstellen,
 * Fälschen, Reparieren, Einschätzen, Alchemika, Kräuter, Zutaten, Nahrung, unbelebte Objekte, Verfügbarkeit,
 * Strukturgeber (auch einmalige), Affinität beim Zaubern. Alle Zahlen kommen aus dem Paket.
 */
import type { Katalog } from './katalog';
import { aktiverKatalog, fertigkeitId, meisterschaftId, norm } from './bruecke';
import { quelleText } from './relikte';
import { probenregeln, type ProbenErgebnis } from './proben';
import { verheerendAbEg } from './patzer';
import { versorgungErsetzt } from './reisen';

/** Einstufungen aus dem Paket: verheerend (EG-Grenze), herausragend (höchste Stufe der Tabelle) */
export const istVerheerend = (e: ProbenErgebnis, k: Katalog | null = aktiverKatalog()) => { const g = verheerendAbEg(k); return !e.gelungen && g !== null && e.eg <= g; };
export const istHerausragend = (e: ProbenErgebnis, k: Katalog | null = aktiverKatalog()) => { const st = probenregeln(k).stufen[0]; return e.gelungen && !!st && e.einstufung === st.einstufung; };

const ID = {
  qualitaet: 'grw:regel:herstellung-regeln:gegenstandsqualitaet',
  herstellen: 'grw:regel:herstellung-regeln:gegenstaende-herstellen',
  reparieren: 'grw:regel:herstellung-regeln:gegenstaende-reparieren',
  einschaetzen: 'grw:regel:herstellung-regeln:gegenstaende-einschaetzen',
  alchemika: 'grw:regel:herstellung-regeln:alchemika-herstellen',
  kraeuter: 'grw:regel:kraeuterregeln:kraeuter-suchen',
  zutaten: 'grw:regel:kraeuterregeln:zutaten-sammeln',
  nahrung: 'grw:regel:kraeuterregeln:nahrungssuche',
  objekte: 'grw:regel:objektregeln:werte-unbelebter-objekte',
  verfuegbarkeit: 'grw:regel:ausruestungsregeln:qualitaet-preis-und-verfuegbarkeit',
  zaubermods: 'grw:regel:magie-regeln:modifikatoren',
  improvisiert: 'grw:regel:herstellung-regeln:improvisierte-gegenstaende',
} as const;

// Artefaktregel: der Eintrag mit Auslösung und Preisen der einmaligen Strukturgeber (GRW S. 254–255)
// Komplexität: der Eintrag mit der Tabelle der Komplexitätsstufen (GRW S. 141–142)
const komplexEintrag = (k: Katalog | null) => k?.nachTyp('regel').find((e) => e.daten.strukturiert?.komplexitaet) ?? null;
const artefaktEintrag = (k: Katalog | null) => k?.nachTyp('regel').find((e) => e.daten.strukturiert?.ausloesen && e.daten.strukturiert?.preise_einmalig) ?? null;
const strukt = (k: Katalog | null, id: string) => (id === 'artefakte' ? artefaktEintrag(k)?.daten.strukturiert : k?.get(id)?.daten.strukturiert) ?? null;
const seite = (k: Katalog | null, id: string) => {
  const s = (id === 'artefakte' ? artefaktEintrag(k) : k?.get(id))?.quelle.buch_seiten ?? [];
  return s.length ? `GRW S. ${s[0]}${s.length > 1 ? `–${s[s.length - 1]}` : ''}` : '';
};
export const handwerkQuelle = (art: keyof typeof ID | 'artefakte', k: Katalog | null = aktiverKatalog()) => seite(k, art === 'artefakte' ? art : ID[art]);

// ---------------------------------------------------------------- Gegenstandsqualität und Verbesserungen
export type VerbesserungsFeld = 'schwerpunkt_bonus' | 'last' | 'schaden' | 'wgs' | 'sr' | 'behinderung' | 'tick_zuschlag' | 'haerte';
export interface Verbesserung { name: string; feld: VerbesserungsFeld; je: number; kosten: number; hoechstens?: number; hoechstens_haelfte?: boolean }
export interface QualitaetsRegeln {
  verbesserungen: Verbesserung[];
  preise: { qualitaet: number; gegenstand_aufschlag_l: number; alchemikum_l: number | null }[];
  ueber6: { gegenstand_l: number; alchemikum_l: number };
  negativProzent: number; hoechste: number; meisterwerk: number; meisterwerkIds: string[];
}

export function qualitaetsRegeln(k: Katalog | null = aktiverKatalog()): QualitaetsRegeln | null {
  const s = strukt(k, ID.qualitaet);
  if (!Array.isArray(s?.verbesserungen)) return null;
  return { verbesserungen: s.verbesserungen, preise: s.preise, ueber6: s.je_stufe_ueber_6, negativProzent: s.negativ_prozent_je_stufe,
    hoechste: s.hoechste_qualitaet, meisterwerk: s.meisterwerk_qualitaet, meisterwerkIds: s.meisterwerk ?? [] };
}

/** Welche Verbesserungen zu welcher Art von Gegenstand passen (Felder, die der Gegenstand hat) */
export function verbesserungenFuer(typ: 'weapon' | 'armor' | 'shield' | 'gear' | 'alchemika' | 'other', k: Katalog | null = aktiverKatalog()): Verbesserung[] {
  const r = qualitaetsRegeln(k);
  if (!r || typ === 'alchemika') return [];
  const passt: Record<string, VerbesserungsFeld[]> = {
    weapon: ['schwerpunkt_bonus', 'last', 'schaden', 'wgs', 'haerte'],
    armor: ['schwerpunkt_bonus', 'last', 'sr', 'behinderung', 'tick_zuschlag', 'haerte'],
    shield: ['schwerpunkt_bonus', 'last', 'behinderung', 'tick_zuschlag', 'haerte'],
  };
  const f = passt[typ] ?? ['schwerpunkt_bonus', 'last', 'haerte'];
  return r.verbesserungen.filter((v) => f.includes(v.feld));
}

/** Höchste erreichbare Qualität: mit einer Meisterschaft „Meisterwerk“ aus dem Paket eine Stufe mehr */
export function hoechsteQualitaet(meisterschaftsIds: string[], k: Katalog | null = aktiverKatalog()): number {
  const r = qualitaetsRegeln(k);
  if (!r) return 0;
  return meisterschaftsIds.some((i) => r.meisterwerkIds.includes(i)) ? r.meisterwerk : r.hoechste;
}

export type VerbesserungsWahl = Partial<Record<VerbesserungsFeld, number>>;

/**
 * Höchste Stufenzahl einer Verbesserung; „maximal auf die Hälfte“ (Last) hängt am Grundwert des Gegenstands:
 * übrig bleibt die Hälfte, kaufmännisch gerundet (GRW S. 11), also höchstens floor(Last/2) Stufen.
 */
export function verbesserungHoechstens(v: Verbesserung, grundLast?: number): number | undefined {
  if (v.hoechstens_haelfte && grundLast !== undefined) return Math.max(0, Math.floor(grundLast / 2));
  return v.hoechstens;
}

/** Qualitätsstufen einer Auswahl von Verbesserungen und Verstöße gegen die Höchstwerte */
export function qualitaetAus(wahl: VerbesserungsWahl, k: Katalog | null = aktiverKatalog(), grundLast?: number): { qualitaet: number; fehler: string[] } {
  const r = qualitaetsRegeln(k);
  if (!r) return { qualitaet: 0, fehler: [] };
  let q = 0; const fehler: string[] = [];
  for (const v of r.verbesserungen) {
    const n = wahl[v.feld] ?? 0;
    if (n <= 0) continue;
    q += n * v.kosten;
    const max = verbesserungHoechstens(v, grundLast);
    if (max !== undefined && n > max) fehler.push(`${v.name}: höchstens ${max}`);
  }
  return { qualitaet: q, fehler };
}

const lunareInTelare = 100;
const kaufmaennisch = (n: number) => Math.trunc(n + 0.5);

/** Preis in Telaren für einen Gegenstand dieser Qualität (Grundpreis bei Qualität 0) */
export function preisMitQualitaet(grundTelare: number, qualitaet: number, k: Katalog | null = aktiverKatalog()): number {
  const r = qualitaetsRegeln(k);
  if (!r || qualitaet === 0) return grundTelare;
  if (qualitaet < 0) return Math.round(grundTelare * Math.max(0, 1 + (qualitaet * r.negativProzent) / 100));
  const zeile = r.preise.find((p) => p.qualitaet === Math.min(qualitaet, 6));
  const ueber = Math.max(0, qualitaet - 6) * r.ueber6.gegenstand_l;
  return grundTelare + ((zeile?.gegenstand_aufschlag_l ?? 0) + ueber) * lunareInTelare;
}

/** Preis eines Alchemikums dieser Qualität in Telaren */
export function alchemikumPreis(qualitaet: number, k: Katalog | null = aktiverKatalog()): number | null {
  const r = qualitaetsRegeln(k);
  if (!r) return null;
  const q = Math.max(0, qualitaet);
  const zeile = r.preise.find((p) => p.qualitaet === Math.min(q, 6));
  if (zeile?.alchemikum_l == null) return null;
  return (zeile.alchemikum_l + Math.max(0, q - 6) * r.ueber6.alchemikum_l) * lunareInTelare;
}

/** Verbesserungen auf die Werte eines Gegenstands anwenden */
export function verbesserterGegenstand<T extends { damage?: string; wgs?: number | string; sr?: number; handicap?: number; tickModifier?: number; weight?: number; hardness?: number }>(
  g: T, wahl: VerbesserungsWahl, k: Katalog | null = aktiverKatalog(),
): T {
  const r = qualitaetsRegeln(k);
  if (!r) return g;
  const je = (f: VerbesserungsFeld) => (r.verbesserungen.find((v) => v.feld === f)?.je ?? 0) * (wahl[f] ?? 0);
  const out = { ...g };
  if (wahl.schaden && g.damage) {
    const m = /^(\d+W\d+)\s*([+-]\s*\d+)?$/i.exec(g.damage.replace(/\s/g, ''));
    if (m) { const z = (m[2] ? parseInt(m[2].replace(/\s/g, ''), 10) : 0) + je('schaden'); out.damage = `${m[1]}${z ? (z > 0 ? `+${z}` : z) : ''}`; }
  }
  if (wahl.wgs && g.wgs !== undefined) out.wgs = Number(g.wgs) + je('wgs');
  if (wahl.sr) out.sr = (g.sr ?? 0) + je('sr');
  if (wahl.behinderung) out.handicap = Math.max(0, (g.handicap ?? 0) + je('behinderung'));
  if (wahl.tick_zuschlag) out.tickModifier = Math.max(0, (g.tickModifier ?? 0) + je('tick_zuschlag'));
  if (wahl.last && g.weight !== undefined) out.weight = Math.max(Math.ceil(g.weight / 2), g.weight + je('last'));
  if (wahl.haerte) out.hardness = (g.hardness ?? 0) + je('haerte');
  return out;
}

/** Werteteile einer Gegenstandsbeschreibung („Schaden: 1W6-1 | WGS: 5 | …“) an den verbesserten Gegenstand angleichen */
const WERTE_FELDER: Array<[string, 'damage' | 'wgs' | 'weight' | 'hardness' | 'sr' | 'handicap' | 'tickModifier']> = [
  ['Schaden', 'damage'], ['WGS', 'wgs'], ['Last', 'weight'], ['Härte', 'hardness'], ['SR', 'sr'], ['Behinderung', 'handicap'], ['Tick-Zuschlag', 'tickModifier'],
];
export function beschreibungAngleichen(
  text: string | undefined, neu: { damage?: string; wgs?: number | string; weight?: number; hardness?: number; sr?: number; handicap?: number; tickModifier?: number },
  extra: { preis?: string; verfuegbarkeit?: string } = {},
): string | undefined {
  if (!text) return text;
  const werte: Record<string, string | undefined> = { Preis: extra.preis, 'Verfügbarkeit': extra.verfuegbarkeit };
  for (const [label, feld] of WERTE_FELDER) if (neu[feld] !== undefined) werte[label] = String(neu[feld]);
  return text.replace(/(^|\| )([A-Za-zÄÖÜäöü-]+): ([^|\n]*?)(?= \||\n|$)/g, (ganz, vor: string, label: string) =>
    werte[label] !== undefined ? `${vor}${label}: ${werte[label]}` : ganz);
}

// ---------------------------------------------------------------- Herstellen, Fälschen, Reparieren, Einschätzen
interface Verlauf { verheerend?: { alles_verloren?: boolean; material_verloren?: boolean; unfall?: boolean; patzertabelle?: boolean }; misslungen?: { fp?: number; fp_je_negativem_eg?: number };
  knapp_misslungen?: { fp?: number; material_l_je_qualitaet?: number; material_l_mindestens?: number; fokus_je_qualitaet?: number; fokus_mindestens?: number; haltbarkeit?: number };
  gelungen?: { fp: number; fp_je_eg: number }; herausragend?: { halbe_zeit?: boolean } }

export interface Projektregeln { schwierigkeit: number; zielFp: number; verlauf: Verlauf }

/** Herstellen (GRW S. 143–144): Schwierigkeit 20 + 2 × Qualität, Fortschrittspunkte 2 × Qualität (mindestens 1); Fälschen mit einfacher Qualität */
export function herstellRegeln(qualitaet: number, faelschung = false, k: Katalog | null = aktiverKatalog()): Projektregeln | null {
  const s = strukt(k, ID.herstellen);
  if (!s) return null;
  const jeS = faelschung ? s.faelschen.schwierigkeit_je_qualitaet : s.schwierigkeit_je_qualitaet;
  const jeF = faelschung ? s.faelschen.fp_je_qualitaet : s.fp_je_qualitaet;
  return { schwierigkeit: s.schwierigkeit_grund + jeS * qualitaet, zielFp: Math.max(s.fp_mindestens, jeF * qualitaet), verlauf: s.verlauf };
}

/** Materialkosten in Telaren: ein Drittel des Preises (Sparfuchs: eigener Teiler), mit vorhandenem Material ein Zehntel; kaufmännisch gerundet (GRW S. 11) */
export function materialkosten(preisTelare: number, vorhanden = false, k: Katalog | null = aktiverKatalog(), teiler?: number | null): number | null {
  const s = strukt(k, ID.herstellen);
  if (!s) return null;
  return kaufmaennisch(preisTelare / (vorhanden ? s.material_vorhanden_teiler : teiler ?? s.material_teiler));
}

/** Herstellen nach den Meisterschaften des Helden in einer Fertigkeit (GRW S. 103, 111–112) */
export interface HerstellMeisterschaften {
  /** höchste herstellbare Qualität (Geselle, Fachmann, Meister); 0 ohne */
  qualitaetBis: number;
  qualitaetQuelle: string | null;
  /** Meisterwerk: zusätzliche Stufen, die nicht in Schwierigkeit, Material und FP eingehen, bis zu einer Qualität */
  zusatz: { stufen: number; bis: number; name: string } | null;
  /** Proben je Tag (Effizienz) */
  probenJeTag: number;
  effizienz: string | null;
  materialTeiler: number | null;
  sparfuchs: string | null;
  /** Malus, um die Zeit zu halbieren (Wunderarbeiter) */
  wunderMalus: number | null;
  wunderarbeiter: string | null;
  /** verheerendes Ergebnis gegen Material ignorieren (Geschickte Rettung) */
  rettung: { lunareJeQualitaet: number; mindestens: number; name: string } | null;
}

export function herstellMeisterschaften(fertigkeit: string, meisterschaftsIds: string[], k: Katalog | null = aktiverKatalog()): HerstellMeisterschaften | null {
  const s = strukt(k, ID.herstellen);
  if (!k || !s) return null;
  const f = k.nachTyp('fertigkeit').find((x) => norm(x.name) === norm(fertigkeit));
  const ms = meisterschaftsIds.map((i) => k.get(i)).filter((e): e is NonNullable<typeof e> => !!e && e.typ === 'meisterschaft' && (!f || e.daten.fertigkeit === f.id));
  const st = (e: (typeof ms)[number]) => (e.daten.strukturiert ?? {}) as Record<string, any>;
  const raus: HerstellMeisterschaften = { qualitaetBis: 0, qualitaetQuelle: null, zusatz: null, probenJeTag: s.proben_je_tag ?? 2, effizienz: null, materialTeiler: null, sparfuchs: null,
    wunderMalus: null, wunderarbeiter: null, rettung: null };
  for (const e of ms) {
    const d = st(e);
    if (typeof d.herstellen_qualitaet_bis === 'number' && d.herstellen_qualitaet_bis > raus.qualitaetBis) { raus.qualitaetBis = d.herstellen_qualitaet_bis; raus.qualitaetQuelle = e.name; }
    if (d.zusatz_qualitaet) raus.zusatz = { stufen: d.zusatz_qualitaet.stufen, bis: d.zusatz_qualitaet.bis, name: e.name };
    if (typeof d.proben_je_tag === 'number' && d.proben_je_tag > raus.probenJeTag) { raus.probenJeTag = d.proben_je_tag; raus.effizienz = e.name; }
    if (typeof d.material_teiler === 'number') { raus.materialTeiler = d.material_teiler; raus.sparfuchs = e.name; }
    if (typeof d.zeit_halbieren_malus === 'number') { raus.wunderMalus = d.zeit_halbieren_malus; raus.wunderarbeiter = e.name; }
    if (d.verheerend_abwenden) raus.rettung = { lunareJeQualitaet: d.verheerend_abwenden.lunare_je_qualitaet, mindestens: d.verheerend_abwenden.mindestens, name: e.name };
  }
  return raus;
}

/** Zeitraum einer Einzelprobe als Bruchteil eines Tages („1/2 Tag“, „1/3 Tag“, mit halbierter Zeit „1/6 Tag“) */
export function zeitraumJeProbe(probenJeTag: number, halbiert = false): string {
  return `1/${probenJeTag * (halbiert ? 2 : 1)} Tag`;
}

/** Improvisierte Gegenstände (GRW S. 143) */
export function improvisiertRegeln(k: Katalog | null = aktiverKatalog()) {
  const e = k?.get(ID.improvisiert);
  const s = e?.daten.strukturiert as { schwierigkeit: number; dauer: { name: string; minuten: number }[]; qualitaet: number; malus: number; haltbarkeit_teiler: number; einsaetze_je_eg: number } | undefined;
  return e && s && k ? { ...s, quelle: quelleText(k, e) } : null;
}

export interface Fortschritt { fp: number; allesVerloren: boolean; knapp?: { fp: number; materialL?: number; fokus?: number; haltbarkeit?: number }; halbeZeit?: boolean; patzertabelle?: boolean; unfall?: boolean }

/** Fortschritt eines Projekts nach einer Probe (Herstellen, Zutaten sammeln, Artefakte) */
export function projektFortschritt(v: Verlauf, e: ProbenErgebnis, qualitaet: number, k: Katalog | null = aktiverKatalog()): Fortschritt {
  if (istVerheerend(e, k)) {
    return { fp: 0, allesVerloren: !!v.verheerend?.alles_verloren, patzertabelle: !!v.verheerend?.patzertabelle, unfall: !!v.verheerend?.unfall };
  }
  if (e.gelungen) {
    const g = v.gelungen ?? { fp: 1, fp_je_eg: 1 };
    return { fp: g.fp + Math.max(0, e.eg) * g.fp_je_eg, allesVerloren: false, halbeZeit: istHerausragend(e, k) && !!v.herausragend?.halbe_zeit };
  }
  if (e.eg === 0 && v.knapp_misslungen) {
    const kn = v.knapp_misslungen;
    return { fp: 0, allesVerloren: false, knapp: { fp: kn.fp ?? 1,
      ...(kn.material_l_je_qualitaet !== undefined ? { materialL: Math.max(kn.material_l_mindestens ?? 0, kn.material_l_je_qualitaet * qualitaet) } : {}),
      ...(kn.fokus_je_qualitaet !== undefined ? { fokus: Math.max(kn.fokus_mindestens ?? 0, kn.fokus_je_qualitaet * qualitaet) } : {}),
      ...(kn.haltbarkeit !== undefined ? { haltbarkeit: kn.haltbarkeit } : {}) } };
  }
  const m = v.misslungen ?? {};
  return { fp: m.fp ?? (m.fp_je_negativem_eg ?? 0) * Math.abs(Math.min(0, e.eg)), allesVerloren: false };
}

/** Reparieren (GRW S. 144): Schwierigkeit 20 + Qualität, 2 Stunden */
export function reparierenRegeln(qualitaet: number, k: Katalog | null = aktiverKatalog()) {
  const s = strukt(k, ID.reparieren);
  return s ? { schwierigkeit: s.schwierigkeit_grund + s.schwierigkeit_je_qualitaet * qualitaet, stunden: s.stunden, knappStunden: s.knapp_zusatz_stunden,
    verheerendZerstoert: !!s.verheerend_zerstoert, herausragendHalb: !!s.herausragend_halbe_zeit } : null;
}

/** Einschätzen (GRW S. 145): Schwierigkeit 20, bei Fälschungen 20 + 2 × vorgetäuschte Qualität */
export function einschaetzenRegeln(faelschungQualitaet = 0, k: Katalog | null = aktiverKatalog()) {
  const s = strukt(k, ID.einschaetzen);
  return s ? { schwierigkeit: s.schwierigkeit + s.faelschung_je_qualitaet * faelschungQualitaet, fertigkeit: k?.get(s.fertigkeit)?.name ?? '',
    /** wahlweise eine Handwerksfertigkeit mit diesen Attributen */
    attribute: ((s.handwerk_attribute as string[] | undefined) ?? []).map((a) => a.replace('Ä', 'A')) } : null;
}

/** Komplexität eines Gegenstands (U, G, F, M, A) mit Voraussetzung */
export function komplexitaet(buchstabe: string | undefined, k: Katalog | null = aktiverKatalog()): { name: string; meisterschaft?: string; anleitung?: boolean } | null {
  const s = komplexEintrag(k)?.daten.strukturiert;
  return buchstabe && s?.komplexitaet?.[buchstabe] ? s.komplexitaet[buchstabe] : null;
}

// ---------------------------------------------------------------- Alchemika
export interface AlchemieWirkung { name: string; kosten: number; je_grad?: boolean; /** Höchstzahl der Stufen (z. B. höchstens 12 Punkte Heilung); fehlt: keine Grenze */ hoechstens?: number; /** sofortige Heilung je Stufe in Lebenspunkten */ heilung_lp?: number;
  /** Giftgrade, die jede Stufe aufhebt */ gegengift_je_stufe?: number; heilt_zustand?: { name: string; stufen?: number; bis_stufe?: number }; /** schadet: nichts zum Trinken */ gift?: boolean }
export function alchemieRegeln(k: Katalog | null = aktiverKatalog()) {
  const s = strukt(k, ID.alchemika);
  return s ? { wirkungen: s.wirkungen as AlchemieWirkung[], frei: s.freie_stufen as number, hoechstens: s.hoechstens_wirkungen as number, artZusatz: s.zusaetzliche_wirkungsart as number, arten: s.wirkungsarten as string[] } : null;
}

/** Qualität eines Alchemikums: Summe der Wirkungsstufen minus die freie Stufe, je weitere Wirkungsart +1 */
export function alchemikumQualitaet(wahl: { index: number; stufen: number }[], arten: number, k: Katalog | null = aktiverKatalog()): { qualitaet: number; fehler: string[] } {
  const r = alchemieRegeln(k);
  if (!r) return { qualitaet: 0, fehler: [] };
  const fehler: string[] = [];
  const genutzt = wahl.filter((w) => w.stufen > 0);
  if (genutzt.length > r.hoechstens) fehler.push(`höchstens ${r.hoechstens} Wirkungen`);
  for (const w of genutzt) { const x = r.wirkungen[w.index]; if (x?.hoechstens !== undefined && w.stufen > x.hoechstens) fehler.push(`${x.name}: höchstens ${x.hoechstens} ${x.hoechstens === 1 ? 'Stufe' : 'Stufen'}`); }
  const summe = genutzt.reduce((s, w) => s + (r.wirkungen[w.index]?.kosten ?? 0) * w.stufen, 0);
  return { qualitaet: Math.max(0, summe - r.frei) + Math.max(0, arten - 1) * r.artZusatz, fehler };
}

// ---------------------------------------------------------------- Sammeln
const halbiert = (n: number, teiler: number) => (teiler > 1 ? Math.floor(n / teiler + 0.5) : n);
/** Grundschwierigkeit beim Sammeln: auf einer Reise ersetzt die Versorgung der Zone den Grundwert (GRW S. 153) */
const sammelGrund = (id: string, grund: number, versorgung: number | null | undefined, k: Katalog | null) =>
  versorgung !== null && versorgung !== undefined && versorgungErsetzt(id, k) ? versorgung : grund;

export function kraeuterRegeln(k: Katalog | null = aktiverKatalog(), versorgung?: number | null) {
  const s = strukt(k, ID.kraeuter);
  return s ? { fertigkeit: k?.get(s.fertigkeit)?.name ?? '', grund: sammelGrund(ID.kraeuter, s.schwierigkeit_grund as number, versorgung, k), stunden: s.stunden as number, hoechstens: s.hoechstens_wirkungen as number,
    wirkungen: s.wirkungen as { name: string; zuschlag: number; je_grad?: boolean }[], ergebnis: s.ergebnis } : null;
}

export function kraeuterSchwierigkeit(wahl: { index: number; grad: number }[], k: Katalog | null = aktiverKatalog(), versorgung?: number | null): number | null {
  const r = kraeuterRegeln(k, versorgung);
  if (!r) return null;
  return r.grund + wahl.slice(0, r.hoechstens).reduce((s, w) => s + (r.wirkungen[w.index]?.zuschlag ?? 0) * (r.wirkungen[w.index]?.je_grad ? Math.max(1, w.grad) : 1), 0);
}

export function kraeuterErgebnis(e: ProbenErgebnis, k: Katalog | null = aktiverKatalog()): { anwendungen: number; tage: number; gegenteil?: boolean } | null {
  const r = kraeuterRegeln(k);
  if (!r) return null;
  const x = r.ergebnis;
  if (istVerheerend(e, k)) return { anwendungen: 1, tage: x.gelungen.tage, gegenteil: true };
  if (e.gelungen) { const g = istHerausragend(e, k) ? x.herausragend : x.gelungen; return { anwendungen: g.anwendungen + Math.max(0, e.eg) * g.je_eg, tage: g.tage }; }
  if (e.eg === 0) return { anwendungen: x.knapp_misslungen.anwendungen, tage: x.knapp_misslungen.tage };
  return { anwendungen: 0, tage: 0 };
}

/** Mit der Meisterschaft aus dem Paket zählt nur die halbe Qualität (Teiler), kaufmännisch gerundet (GRW S. 11) */
export function zutatenRegeln(qualitaet: number, k: Katalog | null = aktiverKatalog(), versorgung?: number | null, teiler = 1): (Projektregeln & { fertigkeit: string; stunden: number }) | null {
  const s = strukt(k, ID.zutaten);
  return s ? { fertigkeit: k?.get(s.fertigkeit)?.name ?? '', stunden: s.stunden, schwierigkeit: sammelGrund(ID.zutaten, s.schwierigkeit_grund, versorgung, k) + s.schwierigkeit_je_qualitaet * halbiert(qualitaet, teiler),
    zielFp: Math.max(1, s.fp_je_qualitaet * halbiert(qualitaet, teiler)), verlauf: s.verlauf } : null;
}

export function nahrungRegeln(k: Katalog | null = aktiverKatalog(), versorgung?: number | null) {
  const s = strukt(k, ID.nahrung);
  return s ? { fertigkeit: k?.get(s.fertigkeit)?.name ?? '', schwierigkeit: sammelGrund(ID.nahrung, s.schwierigkeit as number, versorgung, k), stunden: s.stunden as number, ergebnis: s.ergebnis } : null;
}

export function nahrungErgebnis(e: ProbenErgebnis, k: Katalog | null = aktiverKatalog()): { rationen: number; haltbarTage: number; heilung?: number; gefahr?: boolean } | null {
  const r = nahrungRegeln(k);
  if (!r) return null;
  const x = r.ergebnis;
  if (istVerheerend(e, k)) return { rationen: 0, haltbarTage: 0, gefahr: true };
  if (e.gelungen) {
    const g = istHerausragend(e, k) ? x.herausragend : x.gelungen;
    return { rationen: g.rationen + Math.max(0, e.eg) * g.je_eg, haltbarTage: g.haltbar_tage, ...(g.heilung ? { heilung: g.heilung } : {}) };
  }
  if (e.eg === 0) return { rationen: x.knapp_misslungen.rationen, haltbarTage: x.knapp_misslungen.haltbar_tage };
  return { rationen: 0, haltbarTage: 0 };
}

// ---------------------------------------------------------------- Unbelebte Objekte
export function objektRegeln(k: Katalog | null = aktiverKatalog()) {
  const s = strukt(k, ID.objekte);
  return s ? { stufen: s.stufen as string[], malus: s.angeschlagen_malus as number, materialien: s.materialien as { name: string; haerte: number }[],
    beispiele: s.beispiele as { name: string; last: number; haerte: number; je_2qm?: boolean }[], nahkampf: s.nahkampf_schwierigkeit_aenderung as number, mindestLast: s.werkzeug_mindest_last_gross as number } : null;
}

/** Haltbarkeit = Last + Härte; Zustand nach dem bisher erlittenen Schaden (je Stufe Punkte in Höhe der Haltbarkeit) */
export function objektZustand(last: number, haerte: number, schaden: number, k: Katalog | null = aktiverKatalog()): { haltbarkeit: number; stufe: string | null; zerstoert: boolean; rest: number } | null {
  const r = objektRegeln(k);
  if (!r) return null;
  const h = last + haerte;
  const gesamt = h * r.stufen.length;
  if (schaden >= gesamt || (h === 0 && schaden > 0)) return { haltbarkeit: h, stufe: null, zerstoert: true, rest: 0 };
  const i = h > 0 ? Math.floor(schaden / h) : 0;
  return { haltbarkeit: h, stufe: r.stufen[i], zerstoert: false, rest: h - (schaden - i * h) };
}

/** Schaden am Objekt nach Abzug der Härte */
export const objektTreffer = (schaden: number, haerte: number) => Math.max(0, schaden - haerte);

// ---------------------------------------------------------------- Verfügbarkeit
export function verfuegbarkeitMitQualitaet(grund: string | undefined, qualitaet: number, k: Katalog | null = aktiverKatalog()): string | undefined {
  const s = strukt(k, ID.verfuegbarkeit);
  if (!s || !grund) return grund;
  const i = (s.stufen as string[]).indexOf(grund);
  if (i < 0) return grund;
  return s.stufen[Math.min(s.stufen.length - 1, i + Math.floor(Math.max(0, qualitaet) / s.qualitaet_je_stufe))];
}

// ---------------------------------------------------------------- Strukturgeber, auch einmalige
export interface ArtefaktWirkung {
  name: string; kosten: number; voraussetzung: string; art: 'gw' | 'kw' | 'zauber'; grad?: number; je?: number; hoechstens?: number; nur_strukturgeber?: boolean;
  /** formale Voraussetzung: eine der Meisterschaften (in einer der Fertigkeiten), Zauber bekannt */
  voraussetzung_formal?: { meisterschaft_eine?: string[]; in_fertigkeiten?: string[]; zauber_bekannt?: boolean };
  /** Fertigkeiten, mit denen die Fortschrittspunkte dieser Wirkung erzielt werden; „schule_des_zaubers“ = Magieschule des Zaubers */
  fertigkeiten?: string[] | 'schule_des_zaubers';
}
export function artefaktRegeln(k: Katalog | null = aktiverKatalog()) {
  const s = strukt(k, 'artefakte');
  return s ? { namen: s.namen as { strukturgeber: string; einmalig: string }, wirkungen: s.wirkungen as ArtefaktWirkung[], qMin: s.qualitaet_min as number, qMax: s.qualitaet_max as number, preiseStrukturgeber: s.preise_strukturgeber as { qualitaet: number; aufschlag_l: number }[],
    einmaligJeGrad: s.einmalig_l_je_grad as number, einmaligMin: s.einmalig_mindestens_l as number, herstellung: s.herstellung,
    ausloesen: k?.get(s.ausloesen.fertigkeit)?.name ?? '' } : null;
}

/** Artefaktqualität aus GW-/KW-Bonus und Zauberverankerungen (Grade) */
export function artefaktQualitaet(gw: number, kw: number, zauberGrade: number[], k: Katalog | null = aktiverKatalog()): { qualitaet: number; fehler: string[] } {
  const r = artefaktRegeln(k);
  if (!r) return { qualitaet: 0, fehler: [] };
  const w = (a: string, g?: number) => r.wirkungen.find((x) => x.art === a && (g === undefined || x.grad === g));
  let q = gw * (w('gw')?.kosten ?? 0) + kw * (w('kw')?.kosten ?? 0);
  for (const g of zauberGrade) q += w('zauber', g)?.kosten ?? 0;
  const fehler: string[] = [];
  if (gw > (w('gw')?.hoechstens ?? 0)) fehler.push(`Geistiger Widerstand höchstens +${w('gw')?.hoechstens}`);
  if (kw > (w('kw')?.hoechstens ?? 0)) fehler.push(`Körperlicher Widerstand höchstens +${w('kw')?.hoechstens}`);
  if (q > r.qMax) fehler.push(`Artefaktqualität höchstens ${r.qMax}`);
  return { qualitaet: q, fehler };
}

/** Gewählte Wirkungen eines Artefakts: Widerstandsboni und verankerte Zauber (Name, Grad, Magieschule im Editor) */
export interface ArtefaktWahl { gw: number; kw: number; zauber: { name: string; grad: number; schule: string }[] }

/**
 * Fortschrittspunkte je Fertigkeit (GRW S. 255: „Wie viele Fortschrittspunkte mit welcher Magieschule erzielt werden müssen, hängt von
 * der benötigten Qualität ab“): je Wirkung Kosten × FP je Qualität.
 */
export function artefaktAnteile(w: ArtefaktWahl, k: Katalog | null = aktiverKatalog()): { fertigkeiten: string[]; fp: number; text: string }[] {
  const r = artefaktRegeln(k);
  if (!r || !k) return [];
  const je = r.herstellung.fp_je_qualitaet ?? 0;
  const name = (id: string) => k.get(id)?.name ?? id;
  const out: { fertigkeiten: string[]; fp: number; text: string }[] = [];
  for (const art of ['gw', 'kw'] as const) {
    const n = w[art]; const x = r.wirkungen.find((y) => y.art === art);
    if (n > 0 && x && Array.isArray(x.fertigkeiten)) out.push({ fertigkeiten: x.fertigkeiten.map(name), fp: n * x.kosten * je, text: `${art === 'gw' ? 'GW' : 'KW'} +${n}` });
  }
  for (const z of w.zauber) {
    const x = r.wirkungen.find((y) => y.art === 'zauber' && y.grad === z.grad);
    if (x) out.push({ fertigkeiten: x.fertigkeiten === 'schule_des_zaubers' ? [z.schule] : (x.fertigkeiten ?? []).map(name), fp: x.kosten * je, text: z.name });
  }
  return out;
}

/** Fehlende Voraussetzungen der Herstellung (GRW S. 254) */
export function artefaktVoraussetzungen(w: ArtefaktWahl, masteries: Record<string, { name: string; regelId?: string }[]>, bekannteZauber: string[], k: Katalog | null = aktiverKatalog()): string[] {
  const r = artefaktRegeln(k);
  if (!r || !k) return [];
  const hat = (ids: string[], in_?: string[]) => Object.entries(masteries).some(([f, l]) => {
    const fid = fertigkeitId(k, f);
    if (in_?.length && (!fid || !in_.includes(fid))) return false;
    return l.some((m) => { const id = meisterschaftId(k, m.name, f, m.regelId); return !!id && ids.includes(id); });
  });
  const fehlt: string[] = [];
  const gewaehlt: ArtefaktWirkung[] = [
    ...(['gw', 'kw'] as const).filter((a) => w[a] > 0).map((a) => r.wirkungen.find((x) => x.art === a)).filter((x): x is ArtefaktWirkung => !!x),
  ];
  for (const x of gewaehlt) if (x.voraussetzung_formal?.meisterschaft_eine && !hat(x.voraussetzung_formal.meisterschaft_eine, x.voraussetzung_formal.in_fertigkeiten)) fehlt.push(`${x.name}: ${x.voraussetzung}`);
  for (const z of w.zauber) {
    const x = r.wirkungen.find((y) => y.art === 'zauber' && y.grad === z.grad); const f = x?.voraussetzung_formal;
    if (!x || !f) continue;
    if (f.zauber_bekannt && !bekannteZauber.includes(z.name)) fehlt.push(`${z.name}: Kenntnis des Zaubers`);
    if (f.meisterschaft_eine && !hat(f.meisterschaft_eine)) fehlt.push(`${z.name}: Meisterschaft ${f.meisterschaft_eine.map((i) => k.get(i)?.name ?? i).join(' oder ')}`);
  }
  return [...new Set(fehlt)];
}

/** Zeit je Einzelprobe (Strukturgeber bzw. einmaliger Strukturgeber) */
export function artefaktZeit(art: 'strukturgeber' | 'einmalig', k: Katalog | null = aktiverKatalog()): string | null {
  const z = artefaktRegeln(k)?.herstellung.zeit_je_probe;
  return z ? z[art] ?? null : null;
}

export function einmaligPreis(grad: number, k: Katalog | null = aktiverKatalog()): number | null {
  const r = artefaktRegeln(k);
  return r ? Math.max(r.einmaligMin, r.einmaligJeGrad * grad) * lunareInTelare : null;
}

export function strukturgeberPreis(grundTelare: number, qualitaet: number, k: Katalog | null = aktiverKatalog()): number | null {
  const r = artefaktRegeln(k);
  const z = r?.preiseStrukturgeber.find((p) => p.qualitaet === qualitaet);
  return z ? grundTelare + z.aufschlag_l * lunareInTelare : null;
}

export function artefaktProjekt(qualitaet: number, k: Katalog | null = aktiverKatalog()): Projektregeln | null {
  const r = artefaktRegeln(k);
  if (!r) return null;
  const h = r.herstellung;
  return { schwierigkeit: h.schwierigkeit_grund + h.schwierigkeit_je_qualitaet * qualitaet, zielFp: Math.max(h.fp_mindestens, h.fp_je_qualitaet * qualitaet), verlauf: h.verlauf };
}

// ---------------------------------------------------------------- Affinität beim Zaubern
export function affinitaet(k: Katalog | null = aktiverKatalog()): { min: number; max: number; quelle: string } | null {
  const s = strukt(k, ID.zaubermods);
  return s?.affinitaet ? { min: s.affinitaet.min, max: s.affinitaet.max, quelle: seite(k, ID.zaubermods) } : null;
}

/** Widerstandsbonus selbst gefertigter Strukturgeber im Inventar: je Wert nur der höchste (GRW S. 254) */
export function artefaktWiderstand(inventar: Array<{ name: string; artefakt?: { art: string; gw?: number; kw?: number } }>): Record<string, { summe: number; quellen: { name: string; wert: number }[] }> {
  const out: Record<string, { summe: number; quellen: { name: string; wert: number }[] }> = {};
  for (const i of inventar) {
    if (i.artefakt?.art !== 'strukturgeber') continue;
    for (const [feld, wert] of [['GW', i.artefakt.gw ?? 0], ['KW', i.artefakt.kw ?? 0]] as [string, number][]) {
      if (wert > 0 && (!out[feld] || wert > out[feld].summe)) out[feld] = { summe: wert, quellen: [{ name: i.name, wert }] };
    }
  }
  return out;
}

/** Verfügbarkeit und Komplexität eines Ausrüstungseintrags aus dem Paket */
export function ausruestungsHerstellung(id: string | undefined, k: Katalog | null = aktiverKatalog()): { verfuegbarkeit?: string; komplexitaet?: string } {
  const d = id ? k?.get(id)?.daten : undefined;
  return d ? { verfuegbarkeit: d.verfuegbarkeit, komplexitaet: d.komplexitaet } : {};
}

/** Magieschulen (Fertigkeiten der Kategorie Magieschule), in denen der Charakter Punkte hat */
export function magieschulenMitPunkten(punkte: (name: string) => number, k: Katalog | null = aktiverKatalog()): string[] {
  return (k?.nachTyp('fertigkeit') ?? []).filter((e) => e.daten.kategorie === 'Magieschule' && punkte(e.name) > 0).map((e) => e.name);
}

// ---------------------------------------------------------------- Meisterschaften je Schwerpunkt (Geselle, Fachmann, Meister)
/** Meisterschaft muss für einen bestimmten Schwerpunkt gewählt werden (Paketfeld `je_schwerpunkt`) */
export function jeSchwerpunkt(id: string | null | undefined, k: Katalog | null = aktiverKatalog()): boolean {
  return !!(id && k?.get(id)?.daten.je_schwerpunkt);
}

/** Voraussetzung „im jeweiligen Schwerpunkt“: ID der Meisterschaft, die es im selben Schwerpunkt braucht */
export function schwerpunktVoraussetzung(id: string | null | undefined, k: Katalog | null = aktiverKatalog()): string | null {
  const b = id ? k?.get(id)?.daten.voraussetzungen?.bedingung : null;
  return b && typeof b.hat === 'string' && /Schwerpunkt/.test(String(b.bezug ?? '')) ? b.hat : null;
}

export interface MeisterschaftMitSchwerpunkt { id: string; schwerpunkt?: string }

/**
 * Nur die Meisterschaften, die für den gewählten Schwerpunkt gelten: Meisterschaften mit `je_schwerpunkt` nur im selben
 * Schwerpunkt; ohne eingetragenen Schwerpunkt (ältere Charaktere) gelten sie wie bisher überall.
 */
export function imSchwerpunkt(ms: MeisterschaftMitSchwerpunkt[], schwerpunkt: string | null | undefined, k: Katalog | null = aktiverKatalog()): string[] {
  return ms.filter((m) => !schwerpunkt || !m.schwerpunkt || !jeSchwerpunkt(m.id, k) || m.schwerpunkt === schwerpunkt).map((m) => m.id);
}

/** Materialkosten eines Strukturgebers in Telaren: Teil des Preises, kaufmännisch gerundet */
export function artefaktMaterial(preisTelare: number, k: Katalog | null = aktiverKatalog()): number {
  return kaufmaennisch(preisTelare / (artefaktRegeln(k)?.herstellung.material_teiler ?? 3));
}
