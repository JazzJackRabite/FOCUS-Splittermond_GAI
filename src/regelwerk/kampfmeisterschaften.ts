/**
 * Meisterschaften, die beim Angriff Merkmale, Schadensreduktion und Deckung ändern (GRW S. 95–101).
 * Datenseite: Werkzeuge/regelpakete/kernregeln.py (Meisterschaften: `strukturiert.merkmal_erhoehen` mit `merkmal`, `nur_nahkampf`,
 * `ohne`, `plus` je `mehrere_wuerfel`/`ein_wuerfel`; `strukturiert.deckung_stufen_weniger`; `strukturiert.sr_ignorieren_insgesamt`)
 * und `wirkungen_strukturiert` mit `art` „sr_ignorieren“. Es zählen nur Meisterschaften der Fertigkeit, mit der angegriffen wird.
 */
import type { Katalog } from './katalog';
import { aktiverKatalog, fertigkeitId } from './bruecke';
import { waffenMerkmale, type WaffenMerkmal } from './merkmale';

const vonFertigkeit = (k: Katalog, ids: Iterable<string>, fertigkeit: string) => {
  const fid = fertigkeitId(k, fertigkeit);
  return [...ids].map((id) => k.get(id)).filter((e): e is NonNullable<typeof e> => !!e && !!fid && e.daten.fertigkeit === fid);
};

/** Anzahl der Schadenswürfel („2W6+3“ → 2, „1W10“ → 1) */
export function schadenswuerfel(schaden: string | undefined): number {
  const m = String(schaden ?? '').match(/(\d+)\s*W\s*\d+/i);
  return m ? Number(m[1]) : 0;
}

/**
 * Merkmal erhöhen bzw. verleihen (Unerbittlich: Scharf 2/3 oder +1/+2): neue Merkmalsliste und Posten zur Anzeige.
 * Die Wirkung des Merkmals kommt aus dem Katalog (Merkmal mit Spielwerten).
 */
export function merkmaleDurchMeisterschaften(
  merkmale: WaffenMerkmal[], o: { fertigkeit: string; nahkampf: boolean; schaden?: string; meisterschaftIds: Iterable<string> },
  k: Katalog | null = aktiverKatalog(),
): { merkmale: WaffenMerkmal[]; posten: string[] } {
  if (!k) return { merkmale, posten: [] };
  let liste = [...merkmale]; const posten: string[] = [];
  const ein = schadenswuerfel(o.schaden) === 1;
  // Meisterschaften der Waffenfertigkeit, dazu solche anderer Fertigkeiten, die für alle Angriffe gelten (`alle_angriffe`)
  const ids = [...o.meisterschaftIds]; const eigene = vonFertigkeit(k, ids, o.fertigkeit);
  const alle = [...new Set(ids)].map((id) => k.get(id)).filter((e): e is NonNullable<typeof e> => !!e?.daten.strukturiert?.merkmal_erhoehen?.alle_angriffe && !eigene.includes(e));
  for (const e of [...eigene, ...alle]) {
    const m = e.daten.strukturiert?.merkmal_erhoehen;
    if (!m || (m.nur_nahkampf && !o.nahkampf)) continue;
    const name = k.get(m.merkmal)?.name;
    if (!name) continue;
    const vorhanden = liste.find((x) => x.name === name);
    const art = ein ? 'ein_wuerfel' : 'mehrere_wuerfel';
    if (vorhanden) {
      const plus = Number(m.plus?.[art]) || 0;
      liste = liste.map((x) => (x === vorhanden ? { ...x, stufe: x.stufe + plus } : x));
      posten.push(`${e.name}: ${name} ${vorhanden.stufe} → ${vorhanden.stufe + plus}`);
    } else {
      const stufe = Number(m.ohne?.[art]) || 0;
      // Wirkung des Merkmals aus dem Katalog (wie bei einer Waffe mit diesem Merkmal)
      const neu = stufe > 0 ? waffenMerkmale(`${name} ${stufe}`, k).find((x) => x.name === name) : undefined;
      if (neu) { liste.push(neu); posten.push(`${e.name}: ${name} ${stufe}`); }
    }
  }
  return { merkmale: liste, posten };
}

/** Schadensreduktion ignorieren durch Meisterschaften der Fertigkeit; „insgesamt“ (Gezielte Schüsse II) ersetzt die übrigen */
export function srIgnorierenDurchMeisterschaften(fertigkeit: string, meisterschaftIds: Iterable<string>, k: Katalog | null = aktiverKatalog()): { wert: number; quellen: string[] } {
  if (!k) return { wert: 0, quellen: [] };
  let summe = 0; let insgesamt = 0; const quellen: string[] = []; const qInsgesamt: string[] = [];
  for (const e of vonFertigkeit(k, meisterschaftIds, fertigkeit)) {
    for (const w of (e.daten.wirkungen_strukturiert ?? []) as { art: string; wert: unknown }[]) {
      if (w.art !== 'sr_ignorieren' || typeof w.wert !== 'number') continue;
      if (e.daten.strukturiert?.sr_ignorieren_insgesamt) { insgesamt = Math.max(insgesamt, w.wert); qInsgesamt.push(e.name); }
      else { summe += w.wert; quellen.push(e.name); }
    }
  }
  return insgesamt >= summe && insgesamt > 0 ? { wert: insgesamt, quellen: qInsgesamt } : { wert: summe, quellen };
}

/** Stufen, um die die Deckung des Ziels niedriger zählt (Belagerungsschütze) */
export function deckungWeniger(fertigkeit: string, meisterschaftIds: Iterable<string>, k: Katalog | null = aktiverKatalog()): { stufen: number; quelle: string | null } {
  if (!k) return { stufen: 0, quelle: null };
  let stufen = 0; let quelle: string | null = null;
  for (const e of vonFertigkeit(k, meisterschaftIds, fertigkeit)) {
    const n = Number(e.daten.strukturiert?.deckung_stufen_weniger) || 0;
    if (n > stufen) { stufen = n; quelle = e.name; }
  }
  return { stufen, quelle };
}

/**
 * Zusatzschaden, der mit einem angesagten Manöver kommt (Kraftvoller Rundumschlag: je Ziel +2, GRW S. 97): Wirkungen mit
 * `art` „zusatzschaden“, fester Zahl und `bei_manoever` (Meisterschafts-ID des Manövers); nur Meisterschaften der Fertigkeit.
 */
export function zusatzschadenBeiManoever(
  fertigkeit: string, meisterschaftIds: Iterable<string>, manoeverIds: string[], k: Katalog | null = aktiverKatalog(),
): { wert: number; quellen: string[] } {
  if (!k || !manoeverIds.length) return { wert: 0, quellen: [] };
  let wert = 0; const quellen: string[] = [];
  for (const e of vonFertigkeit(k, meisterschaftIds, fertigkeit)) {
    for (const w of (e.daten.wirkungen_strukturiert ?? []) as { art?: string; wert?: unknown; bei_manoever?: string }[]) {
      if (w.art !== 'zusatzschaden' || typeof w.wert !== 'number' || !w.bei_manoever || !manoeverIds.includes(w.bei_manoever)) continue;
      wert += w.wert; quellen.push(`${e.name} +${w.wert}`);
    }
  }
  return { wert, quellen };
}
