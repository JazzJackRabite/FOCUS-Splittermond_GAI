/**
 * Abläufe einzelner Anwendungen allgemeiner Fertigkeiten (GRW S. 106–139): Klettern, Springen, Kraftakt, Schwimmen, Tauchen,
 * Luft anhalten, Handeln und Feilschen, Nahrungssuche, Spuren verfolgen, Wettervorhersage, Schlösser, Artefakt identifizieren u. a.
 * Daten aus dem Paket (`anwendungen_strukturiert`, Datenseite Werkzeuge/regelpakete/anwendungen_folgen.json mit Belegsätzen)
 * und Einstellung bei sozialen Proben (Regel „Interaktion und Einstellung“, GRW S. 145–146).
 */
import type { Katalog } from './katalog';
import { aktiverKatalog, norm } from './bruecke';
import { grwFertigkeiten } from './grwListen';
import { quelleText } from './relikte';
import { folgenAufloesen, type AuswirkungsFolge, type ErgebnisStufe, type Folge } from './auswirkungen';

const EINSTELLUNG_ID = 'grw:regel:fertigkeiten-regeln:interaktion-und-einstellung';

export interface AnwendungsProbe {
  art: 'einfach' | 'erweitert' | 'vergleichend';
  schwierigkeiten?: { name: string; wert: number; fp?: number }[];
  /** Springen: Schwierigkeit `basis` + `je` für jeden `schritt_m` über die freie Weite (halbe Größenklasse in Metern) */
  weite?: { basis: number; je: number; schritt_m: number; frei: 'halbe_groessenklasse' };
  /** Anlauf: Bonus je Meter, höchstens `max` */
  anlauf?: { je_meter: number; max: number };
  /** erweiterte Probe: 1 Fortschrittspunkt je `menge` `einheit` */
  fp_je?: { menge: number; einheit: string };
  dauer?: string;
  /** Luft anhalten: Sekunden je Punkt Konstitution, danach alle `intervall_sekunden` eine Probe ab `start`, je Probe + `steigung` */
  luft?: { sekunden_je_kon: number; intervall_sekunden: number; start: number; steigung: number };
  /** Artefakt identifizieren: Schwierigkeit `basis` + `je_qualitaet` × Qualität */
  qualitaet?: { basis: number; je_qualitaet: number };
  /** Schwierigkeit nach der Zone der Überlandreise (GRW S. 154): Feld der Zone */
  zone?: 'schwierigkeit' | 'versorgung';
  /** Gewaltmarsch: Erhöhung je weiterem Tag */
  je_weiterem_tag?: number;
  /** Schwierigkeit `basis` + `je` für jeden Beteiligten (Koordinieren) */
  teilnehmer?: { basis: number; je: number; name: string };
  /** Aufwand mit Faktor für Geld und Bonus (Darbietung) */
  aufwand?: { name: string; faktor: number }[];
  /** Einstellung des Publikums modifiziert die Schwierigkeit */
  einstellung?: boolean;
  /** Feld einer Meisterschaft, die den Ablauf verändert (Hinterhalt) */
  meisterschaft_feld?: string;
  /** Meisterschaft, die einen Misserfolg mildert (beim Entschärfen von Fallen, GRW S. 128): Feld in ihrem `strukturiert` */
  misserfolg_meisterschaft_feld?: string;
  /** Feld einer Meisterschaft, die das Ergebnis ändert (Schwarzmarkt beim Handeln: `basis`, `je_eg`) */
  ergebnis_meisterschaft_feld?: string;
  beleg: string;
}

export interface Anwendung {
  titel: string;
  probe: AnwendungsProbe;
  probeText: string | null;
  /** Text je Ergebnisstufe (nur die im Buch genannten) */
  texte: Partial<Record<ErgebnisStufe, string>>;
  folgen: Partial<Record<ErgebnisStufe, AuswirkungsFolge[]>>;
  /** nötige Meisterschaft (ID) */
  meisterschaft?: string;
  meisterschaftName?: string;
  /** gleiche Regeln wie eine andere Anwendung („Überleben: Wettervorhersage“) */
  wie?: string;
  /** Ablauf aus einer Regel (Überlandreisen) statt aus der Fertigkeit: dann gilt nur der eigene Text */
  aus?: string;
  quelle: string;
}

/** Anwendungen einer Fertigkeit mit festem Ablauf; leer ohne Paket */
export function anwendungen(fertigkeit: string, k: Katalog | null = aktiverKatalog()): Anwendung[] {
  if (!k) return [];
  const e = k.nachTyp('fertigkeit').find((x) => norm(x.name) === norm(fertigkeit));
  const roh = e?.daten.anwendungen_strukturiert as { titel: string; probe: AnwendungsProbe; probe_text: string | null; auswirkungen?: Record<string, string>; folgen?: Record<string, AuswirkungsFolge[]>; meisterschaft?: string; wie?: string; aus?: string }[] | undefined;
  if (!e || !Array.isArray(roh)) return [];
  return roh.map((a) => ({
    titel: a.titel, probe: a.probe, probeText: a.probe_text ?? null,
    texte: (a.auswirkungen ?? {}) as Anwendung['texte'], folgen: (a.folgen ?? {}) as Anwendung['folgen'],
    meisterschaft: a.meisterschaft, meisterschaftName: a.meisterschaft ? k.get(a.meisterschaft)?.name : undefined,
    wie: a.wie, aus: a.aus, quelle: a.aus && k.get(a.aus) ? quelleText(k, k.get(a.aus)!) : quelleText(k, e),
  }));
}

export function anwendung(fertigkeit: string, titel: string | null | undefined, k: Katalog | null = aktiverKatalog()): Anwendung | null {
  return titel ? anwendungen(fertigkeit, k).find((a) => a.titel === titel) ?? null : null;
}

/** Folgen einer Anwendung für eine Ergebnisstufe mit aufgelösten Namen */
export function anwendungsFolgen(fertigkeit: string, a: Anwendung, stufe: ErgebnisStufe, k: Katalog | null = aktiverKatalog()): Folge[] {
  return k ? folgenAufloesen(k, fertigkeit, a.folgen[stufe] ?? []) : [];
}

/** Springen: Schwierigkeit für eine Weite in Metern; frei ist die halbe Größenklasse */
export function sprungSchwierigkeit(p: AnwendungsProbe, weiteM: number, gk: number): number | null {
  const w = p.weite;
  if (!w || !(weiteM >= 0)) return null;
  const frei = w.frei === 'halbe_groessenklasse' ? gk / 2 : 0;
  return w.basis + w.je * Math.max(0, Math.ceil((weiteM - frei) / w.schritt_m - 1e-9));
}

/** Schwierigkeit nach der Zone (Gewaltmarsch: + je weiterem Tag) */
export function zonenSchwierigkeit(p: AnwendungsProbe, z: { schwierigkeit: number; versorgung: number } | null, tag = 1): number | null {
  if (!p.zone || !z) return null;
  return z[p.zone] + (p.je_weiterem_tag ?? 0) * Math.max(0, tag - 1);
}

/** Schwierigkeit nach der Zahl der Beteiligten */
export function teilnehmerSchwierigkeit(p: AnwendungsProbe, n: number): number | null {
  return p.teilnehmer ? p.teilnehmer.basis + p.teilnehmer.je * Math.max(0, n) : null;
}

/** Wert mit Aufwandsfaktor, kaufmännisch gerundet (GRW S. 11) */
export function mitAufwand(wert: number, faktor: number): number {
  const w = wert * faktor;
  return Math.sign(w) * Math.trunc(Math.abs(w) + 0.5);
}

/** Werte des Meisterschaftsfelds `hinterhalt` (o. ä.) aus den Meisterschaften des Helden */
export interface GruppenMeisterschaft { teilnehmer_je_ausstrahlung: number; malus_je_weiterem: number; allein_bonus: number }
export function meisterschaftsFeld(feld: string, meisterschaftIds: string[], k: Katalog | null = aktiverKatalog()): (GruppenMeisterschaft & { name: string }) | null {
  for (const id of meisterschaftIds) {
    const e = k?.get(id);
    const v = (e?.daten.strukturiert as Record<string, unknown> | undefined)?.[feld] as GruppenMeisterschaft | undefined;
    if (v && typeof v.allein_bonus === 'number') return { ...v, name: e!.name };
  }
  return null;
}

/** Misserfolg mildern (GRW S. 128): statt zu scheitern Fortschrittspunkte verlieren; gescheitert erst ohne Punkte */
export function misserfolgErsatz(feld: string, meisterschaftIds: string[], k: Katalog | null = aktiverKatalog()): { fpVerlust: number; scheitertBeiNull: boolean; name: string } | null {
  for (const id of meisterschaftIds) {
    const e = k?.get(id);
    const v = (e?.daten.strukturiert as Record<string, { fp_verlust?: number; scheitert_bei_null?: boolean }> | undefined)?.[feld];
    if (v && typeof v.fp_verlust === 'number') return { fpVerlust: v.fp_verlust, scheitertBeiNull: !!v.scheitert_bei_null, name: e!.name };
  }
  return null;
}

/** Scheitert die erweiterte Probe mit diesem Ergebnis (Folge „scheitern“)? Mit Ersatz einer Meisterschaft: Verlust statt Scheitern */
export function scheiternMitErsatz(folgen: AuswirkungsFolge[], fp: number, ersatz: ReturnType<typeof misserfolgErsatz>): { scheitert: boolean; delta: number | null; quelle: string | null } {
  if (!folgen.some((f) => f.art === 'scheitern')) return { scheitert: false, delta: null, quelle: null };
  if (!ersatz) return { scheitert: true, delta: null, quelle: null };
  const rest = fp - ersatz.fpVerlust;
  return { scheitert: ersatz.scheitertBeiNull && rest <= 0, delta: -ersatz.fpVerlust, quelle: ersatz.name };
}

/** Ersatzwerte für Ergebnisse aus einer Meisterschaft des Helden (Schwarzmarkt: 10 % + 10 % je EG) */
export function ergebnisErsatz(feld: string, meisterschaftIds: string[], k: Katalog | null = aktiverKatalog()): { basis: number; je_eg: number; name: string } | null {
  for (const id of meisterschaftIds) {
    const e = k?.get(id);
    const v = (e?.daten.strukturiert as Record<string, unknown> | undefined)?.[feld] as { basis?: number; je_eg?: number } | undefined;
    if (e && v && typeof v.basis === 'number') return { basis: v.basis, je_eg: v.je_eg ?? 0, name: e.name };
  }
  return null;
}

/** Modifikator nach Zahl der anderen Teilnehmer: allein Bonus, über doppelter Ausstrahlung Malus je weiterem */
export function gruppenModifikator(m: GruppenMeisterschaft, andere: number, ausstrahlung: number): number {
  if (andere <= 0) return m.allein_bonus;
  const frei = m.teilnehmer_je_ausstrahlung * ausstrahlung;
  return andere > frei ? -(andere - frei) * m.malus_je_weiterem : 0;
}

/** Bonus durch Anlauf */
export function anlaufBonus(p: AnwendungsProbe, meter: number): number {
  return p.anlauf && meter > 0 ? Math.min(p.anlauf.max, Math.floor(meter) * p.anlauf.je_meter) : 0;
}

/** benötigte Fortschrittspunkte für eine Strecke (Höhe, Tiefe, Distanz) */
export function zielFpFuer(p: AnwendungsProbe, strecke: number): number | null {
  return p.fp_je && strecke > 0 ? Math.max(1, Math.ceil(strecke / p.fp_je.menge - 1e-9)) : null;
}

/** Artefakt identifizieren: Schwierigkeit nach Qualität */
export function artefaktSchwierigkeit(p: AnwendungsProbe, qualitaet: number): number | null {
  return p.qualitaet ? p.qualitaet.basis + p.qualitaet.je_qualitaet * qualitaet : null;
}

/** Luft anhalten: Sekunden ohne Probe und Schwierigkeit der n-ten Probe (ab 1) */
export function luftAnhalten(p: AnwendungsProbe, kon: number, n = 1): { sekunden: number; intervall: number; schwierigkeit: number } | null {
  const l = p.luft;
  return l ? { sekunden: kon * l.sekunden_je_kon, intervall: l.intervall_sekunden, schwierigkeit: l.start + (n - 1) * l.steigung } : null;
}

const negEg = (eg: number) => Math.abs(Math.min(0, eg));

/** Fortschritt einer Einzelprobe nach den Folgen der Anwendung; null = allgemeine Regel */
export function anwendungsFortschritt(folgen: AuswirkungsFolge[], eg: number): number | null {
  const f = folgen.filter((x) => x.art === 'fortschritt');
  if (!f.length) return null;
  return f.reduce((s, x) => s + (x.wert ?? 0) + (x.je_eg ?? 0) * Math.max(0, eg) + (x.je_negativem_eg ?? 0) * negEg(eg), 0);
}

/** Wert einer Ergebnis-Folge (Preis in %, Tagesrationen, Kilometer, Stunden, Tage) */
export function ergebnisWert(f: AuswirkungsFolge, eg: number): number {
  const schritt = f.je_eg_schritt ?? 1;
  const w = (f.basis ?? 0) + (f.je_eg ?? 0) * Math.floor(Math.max(0, eg) / schritt) + (f.je_negativem_eg ?? 0) * negEg(eg);
  return f.max !== undefined ? Math.min(f.max, w) : w;
}

// ---------------------------------------------------------------- Einstellung (GRW S. 145–146)
export interface Einstellung { name: string; wert: number }

/** Stufen der Einstellung mit Modifikator; leer ohne Paket */
export function einstellungen(k: Katalog | null = aktiverKatalog()): Einstellung[] {
  const s = k?.get(EINSTELLUNG_ID)?.daten.strukturiert as { einstellungen?: Einstellung[] } | undefined;
  return Array.isArray(s?.einstellungen) ? s!.einstellungen.filter((x) => typeof x?.name === 'string' && typeof x?.wert === 'number') : [];
}

/** soziale Fertigkeit, deren Probe die Einstellung des Gegenübers bestimmen oder modifizieren kann */
export function istSozialeFertigkeit(fertigkeit: string, k: Katalog | null = aktiverKatalog()): boolean {
  const s = k?.get(EINSTELLUNG_ID)?.daten.strukturiert as { soziale_fertigkeiten?: string[] } | undefined;
  return !!s?.soziale_fertigkeiten?.some((id) => norm(k!.get(id)?.name ?? '') === norm(fertigkeit));
}

/**
 * Einstellung, die durch Stärken und Meisterschaften besser gilt (Attraktivität, Diplomat; GRW S. 72, 110): je Quelle
 * um `stufen` besser, höchstens bis `hoechstens` (eine schon bessere Einstellung bleibt). Paketfeld `strukturiert.einstellung_besser`.
 */
export function einstellungVerbessert(stufe: string, fertigkeit: string, ids: string[], k: Katalog | null = aktiverKatalog()): { stufe: string; quellen: string[] } {
  const st = einstellungen(k); let i = st.findIndex((e) => e.name === stufe);
  const quellen: string[] = [];
  if (!k || i < 0) return { stufe, quellen };
  for (const id of new Set(ids)) {
    const e = k.get(id);
    const b = (e?.daten.strukturiert as { einstellung_besser?: { stufen?: number; hoechstens?: string; fertigkeit?: string } } | undefined)?.einstellung_besser;
    if (!e || !b || typeof b.stufen !== 'number') continue;
    if (b.fertigkeit && norm(k.get(b.fertigkeit)?.name ?? '') !== norm(fertigkeit)) continue;
    const max = b.hoechstens ? st.findIndex((x) => x.name === b.hoechstens) : st.length - 1;
    if (max < 0 || i >= max) continue;
    i = Math.min(max, i + b.stufen); quellen.push(e.name);
  }
  return { stufe: st[i].name, quellen };
}

export function einstellungQuelle(k: Katalog | null = aktiverKatalog()): string {
  const e = k?.get(EINSTELLUNG_ID);
  return e && k ? quelleText(k, e) : '';
}

/** Anwendungen, deren Schwierigkeit die Zone einer Überlandreise bestimmt (Wildnisführung, Lagerbereitung, Gewaltmarsch, Versorgung) */
export function zonenAnwendungen(k: Katalog | null = aktiverKatalog()): { fertigkeit: string; titel: string; feld: 'schwierigkeit' | 'versorgung' }[] {
  if (!k) return [];
  const namen = Object.values(grwFertigkeiten(k)).flat();
  const raus: { fertigkeit: string; titel: string; feld: 'schwierigkeit' | 'versorgung' }[] = [];
  for (const e of k.nachTyp('fertigkeit')) {
    for (const a of (e.daten.anwendungen_strukturiert as { titel: string; probe?: AnwendungsProbe }[] | undefined) ?? []) {
      if (!a.probe?.zone) continue;
      raus.push({ fertigkeit: namen.find((n) => norm(n) === norm(e.name)) ?? e.name, titel: a.titel, feld: a.probe.zone });
    }
  }
  return raus;
}
