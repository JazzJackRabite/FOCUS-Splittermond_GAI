/**
 * Spielbrett als eine .json-Datei: Figuren mit ihren Plätzen auf Rad und Spielfeld, Zeichnung und alle Bilder, die auf dem
 * Feld liegen. Speichern und Laden kann nur der Host. Beim Laden wird alles geprüft wie eine Nachricht aus der Runde; wem eine
 * Figur gehört, entscheidet `zuordnen`.
 */
import { brettLesen, FIGUREN_HOECHSTENS, type Brett, type Figur, type Spieler } from './brett';
import { istDing, zeichnungLesen, type Feldelement } from './zeichnung';
import type { Bildangabe } from './bilder';
import { ausBase64, fingerabdruck, zuBase64, type Bilddaten } from '../runde/bilddatei';
import { NAME_HOECHSTENS, istId, kurz, type Mitspieler } from '../runde/kern';

const FORMAT = 'focus-spielbrett';
const VERSION = 1;
export const BRETTNAME_LAENGE = 60;
/** mehr nimmt der Browser beim Lesen nicht mehr sicher in den Speicher */
const DATEI_HOECHSTENS = 400 * 1024 * 1024;

export class Dateifehler extends Error {}

export interface Person { id: string; name: string }
export interface Brettdatei {
  name: string;
  /** Zeitpunkt des Speicherns, soweit lesbar */
  gespeichert: Date | null;
  brett: Brett;
  zeichnung: Feldelement[];
  /** Kennung des Hosts beim Speichern: Seine Figuren gehören danach dem Host dieser Runde */
  host: string;
  /** Mitspieler, denen Figuren gehören */
  personen: Person[];
  bilder: Map<string, string>;
}

export const dateiname = (name: string): string => `Spielbrett_${name.normalize('NFC').replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, '_') || 'ohne_Namen'}.json`;
export const bilderVon = (z: Feldelement[]): Bildangabe[] => [...new Map(z.filter(istDing).map((d) => [d.bild.hash, d.bild])).values()];

/** `fehlt`: so viele Bilder waren in diesem Browser nicht mehr da */
export async function alsDatei(name: string, stand: { brett: Brett; zeichnung: Feldelement[]; spieler: Mitspieler[]; ich: Spieler }, holen: (hash: string) => Promise<Bilddaten | null>): Promise<{ datei: Blob; fehlt: number }> {
  const { brett, zeichnung, spieler, ich } = stand;
  const besitzer = new Set(brett.figuren.map((f) => f.besitzer));
  const kopf = JSON.stringify({
    format: FORMAT, version: VERSION, name, gespeichert: new Date().toISOString(), host: ich.id,
    personen: spieler.filter((s) => !s.host && besitzer.has(s.id)).map(({ id, name: n }) => ({ id, name: n })),
    figuren: brett.figuren, zeichnung,
  });
  // stückweise zusammengesetzt: Viele große Bilder passen nicht in einen einzigen Text
  const teile = [`${kopf.slice(0, -1)},"bilder":{`];
  let fehlt = 0, erstes = true;
  for (const b of bilderVon(zeichnung)) {
    const da = await holen(b.hash);
    if (!da) { fehlt++; continue; }
    teile.push(`${erstes ? '' : ','}"${b.hash}":"`, zuBase64(da.daten), '"');
    erstes = false;
  }
  teile.push('}}');
  return { datei: new Blob(teile, { type: 'application/json' }), fehlt };
}

type Lose = Record<string, unknown>;
export function dateiLesen(text: string): Brettdatei {
  let x: Lose;
  try { x = JSON.parse(text.replace(/^\uFEFF/, '')) as Lose; } catch { throw new Dateifehler('Die Datei ist keine gültige .json-Datei.'); }
  if (x?.format === 'focus-karte') throw new Dateifehler('Das ist eine Karte. Sie gehört in den Splittermond Kartographen.');
  if (x?.format !== FORMAT) throw new Dateifehler('Das ist kein gespeichertes Spielbrett. Helden lädst du unter „Charaktere“.');
  if (typeof x.version !== 'number' || x.version > VERSION) throw new Dateifehler('Das Spielbrett stammt aus einer neueren Fassung von FOCUS. Lade die Seite neu und versuche es noch einmal.');
  const gelesen = brettLesen({ figuren: x.figuren, zaehler: 0, verlauf: [] });
  if (!gelesen || !Array.isArray(x.zeichnung)) throw new Dateifehler('Die Datei ist beschädigt: Figuren oder Zeichnung fehlen.');
  // neu durchgezählt: Mit einer riesigen Nummer aus der Datei ließe sich danach nichts mehr ziehen
  const figuren = [...gelesen.figuren].sort((a, b) => a.folge - b.folge).map((f, i) => ({ ...f, folge: i + 1 }));
  const wann = new Date(typeof x.gespeichert === 'string' ? x.gespeichert : NaN);
  const bilder = new Map<string, string>();
  for (const [h, b] of Object.entries((x.bilder ?? {}) as Lose)) if (/^[0-9a-f]{64}$/.test(h) && typeof b === 'string') bilder.set(h, b);
  return {
    name: kurz(typeof x.name === 'string' ? x.name : '', BRETTNAME_LAENGE) || 'Spielbrett',
    gespeichert: Number.isNaN(wann.getTime()) ? null : wann,
    brett: { figuren, zaehler: figuren.length, verlauf: [] },
    zeichnung: zeichnungLesen(x.zeichnung).map((e, i) => ({ ...e, nr: i + 1 })),
    host: istId(x.host) ? x.host : '',
    personen: (Array.isArray(x.personen) ? x.personen : []).slice(0, 60).flatMap((p: Lose | null): Person[] => (istId(p?.id) && typeof p?.name === 'string' && kurz(p.name) ? [{ id: p.id, name: kurz(p.name, NAME_HOECHSTENS) }] : [])),
    bilder,
  };
}
export async function dateiOeffnen(datei: Blob): Promise<Brettdatei> {
  if (datei.size > DATEI_HOECHSTENS) throw new Dateifehler('Die Datei ist zu groß.');
  return dateiLesen(await datei.text());
}

/**
 * Bilder aus der Datei in diesen Browser übernehmen. Was schon da ist, bleibt; Fingerabdruck und Maße werden nachgerechnet, nicht
 * geglaubt. Zurück kommt die Zeichnung ohne die Bilder, die fehlen oder beschädigt sind.
 */
export async function bilderAuspacken(d: Brettdatei, lager: { holen: (hash: string) => Promise<Bilddaten | null>; speichern: (b: Bilddaten) => Promise<unknown>; pruefen: (b: Bildangabe, roh: Uint8Array) => Promise<void> }): Promise<{ zeichnung: Feldelement[]; fehlt: number }> {
  const weg = new Set<string>();
  for (const b of bilderVon(d.zeichnung)) {
    if (await lager.holen(b.hash)) continue;
    try {
      const roh = ausBase64(d.bilder.get(b.hash) ?? '');
      if (roh.length !== b.bytes || (await fingerabdruck(roh)) !== b.hash) throw new Error('beschädigt');
      await lager.pruefen(b, roh);
      await lager.speichern({ hash: b.hash, typ: b.typ, daten: roh });
    } catch { weg.add(b.hash); }
  }
  return { zeichnung: d.zeichnung.filter((e) => !istDing(e) || !weg.has(e.bild.hash)), fehlt: weg.size };
}

/**
 * Wem gehören die Figuren aus der Datei? Die des damaligen Hosts dem jetzigen; die der Mitspieler denen mit derselben Kennung,
 * sonst dem einzigen am Tisch mit demselben Namen. Wer noch nicht da ist, behält seine: Kommt er im selben Browser, gehören
 * sie ihm. `behalten`: Figuren, die jetzt Mitspielern gehören, bleiben stehen, wie sie sind; aus der Datei kommen nur die des Hosts.
 */
export function zuordnen(d: Brettdatei, jetzt: { brett: Brett; spieler: Mitspieler[]; ich: Spieler }, behalten: boolean): { brett: Brett; personen: Person[] } {
  const gaeste = jetzt.spieler.filter((s) => !s.host);
  const zu = new Map<string, string>([[d.host, jetzt.ich.id]]);
  for (const p of d.personen) {
    if (gaeste.some((s) => s.id === p.id)) continue;
    const gleich = gaeste.filter((s) => s.name.toLowerCase() === p.name.toLowerCase());
    if (gleich.length === 1) zu.set(p.id, gleich[0].id);
  }
  const bekannt = new Set([jetzt.ich.id, ...gaeste.map((s) => s.id), ...d.personen.map((p) => p.id)]);
  // von wem niemand mehr weiß, wer es war, führt der Host
  const neu = d.brett.figuren.map((f): Figur => { const b = zu.get(f.besitzer) ?? f.besitzer; return { ...f, besitzer: bekannt.has(b) ? b : jetzt.ich.id }; });
  const bleiben = behalten ? jetzt.brett.figuren.filter((f) => f.besitzer !== jetzt.ich.id) : [];
  const da = new Set(bleiben.map((f) => f.id));
  const ausDatei = behalten ? neu.filter((f) => f.besitzer === jetzt.ich.id && !da.has(f.id)).map((f) => ({ ...f, folge: jetzt.brett.zaehler + f.folge })) : neu;
  const figuren = [...bleiben, ...ausDatei].slice(0, FIGUREN_HOECHSTENS);
  return {
    brett: { figuren, zaehler: Math.max(0, jetzt.brett.zaehler, ...figuren.map((f) => f.folge)), verlauf: [] },
    personen: d.personen.filter((p) => figuren.some((f) => f.besitzer === p.id) && !gaeste.some((s) => s.id === p.id)),
  };
}
