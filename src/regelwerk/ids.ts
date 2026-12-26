/**
 * Kennungen: jedes Regelelement eines Charakters trägt die ID seines Eintrags in den Regelpaketen (`regelId`).
 *
 * Die ID ist fest: Die Datenseite vergibt sie einmal (ID-Register) und führt Umbenennungen im Paket mit (`umbenannt`). Regeln hier:
 *   - Die Kennung gilt vor dem Namen. Benennt eine neue Fassung den Eintrag um, bekommt der Charakter den neuen Namen – auch wenn
 *     der alte Name inzwischen einem anderen Eintrag gehört.
 *   - Fehlt das Paket (Grimoire gelöscht), bleibt der Eintrag samt Kennung unverändert. Es wird nicht über den Namen gesucht, sonst
 *     bekäme er die Werte eines gleichnamigen anderen Eintrags. Kommt das Grimoire zurück, passt alles wieder.
 *   - Steht dieselbe Regel auch in einem geladenen anderen Band (Regelgruppe), gilt solange dessen Fassung (Katalog.ersatz).
 *   - Einträge ohne Kennung (ältere Speicherstände, gerade gewählt) bekommen sie aus `regelIds` oder über den genauen Namen.
 * `regelIds` (Name → ID) wird weiter mitgespeichert: für ältere Fassungen des Editors und die Aufrufer, die alle IDs brauchen.
 */
import type { Katalog } from './katalog';
import { fertigkeitId, idAusKennung, idNachName, meisterschaftGenau, meisterschaftId, norm, ohneSchwelle, RASSE_ID } from './bruecke';
import { alleAusruestung } from './ausruestung';
import type { WeaponItem } from '../types/regeldaten';
import type { CharacterState, InventoryItem, ItemEntry, Mastery, Spell } from '../types';

export interface RegelIds {
  /** Formatversion */
  version: 1;
  /** geladene Pakete beim Speichern (Kennung → Anfang der SHA-256 der Paketdatei laut Manifest) */
  pakete: Record<string, string>;
  rasse?: string;
  staerken: Record<string, string>;
  schwaechen: Record<string, string>;
  ressourcen: Record<string, string>;
  /** Schlüssel „Fertigkeit|Name“ */
  meisterschaften: Record<string, string>;
  /** Schlüssel „Schule|Name“ */
  zauber: Record<string, string>;
}

type MitListen = Pick<CharacterState, 'race' | 'strengthsList' | 'weaknessesList' | 'resourcesList' | 'masteries' | 'spellsList'> & { regelIds?: RegelIds };

const LISTEN = [['strengthsList', 'staerken', 'staerke'], ['weaknessesList', 'schwaechen', 'schwaeche'], ['resourcesList', 'ressourcen', 'ressource']] as const;

/** gespeicherte Kennung: am Eintrag selbst, sonst aus `regelIds`, sonst über den genauen Namen; auch wenn das Paket gerade fehlt */
function kennung(k: Katalog, typ: string, e: { name: string; regelId?: string }, alt: string | undefined, skill?: string): string | undefined {
  if (idAusKennung(k, typ, e.regelId) !== undefined) return e.regelId;
  const genau = typ === 'meisterschaft' ? meisterschaftGenau(k, e.name, skill) : idNachName(k, typ, e.name);
  if (idAusKennung(k, typ, alt) !== undefined) {
    // ältere Stände konnten die gleichnamige Meisterschaft einer fremden Fertigkeit gemerkt haben
    const f = typ === 'meisterschaft' ? k.get(alt)?.daten.fertigkeit as string | undefined : undefined;
    const fremd = !!f && !f.includes(':meisterschaftsgruppe:') && f !== fertigkeitId(k, skill ?? '');
    if (!fremd || !genau) return alt;
  }
  return genau ?? e.regelId;
}

/** IDs aller Einträge des Charakters; IDs von Einträgen, deren Paket fehlt, bleiben erhalten */
export function regelIdsErmitteln(k: Katalog, c: MitListen): RegelIds {
  const alt = c.regelIds;
  const pakete: Record<string, string> = {};
  for (const [id, p] of Object.entries(k.pakete)) pakete[id] = (p.sha256 ?? '').slice(0, 12);
  const out: RegelIds = { version: 1, pakete, staerken: {}, schwaechen: {}, ressourcen: {}, meisterschaften: {}, zauber: {} };
  const gueltig = (i: string | undefined) => (i ? k.get(i)?.id ?? i : undefined);
  const r = RASSE_ID[c.race]; if (r && k.get(r)) out.rasse = r; else if (alt?.rasse) out.rasse = alt.rasse;
  for (const [liste, feld, typ] of LISTEN) {
    for (const e of (c[liste] ?? []) as ItemEntry[]) {
      const i = gueltig(kennung(k, typ, e, alt?.[feld]?.[e.name]) ?? alt?.[feld]?.[e.name]);
      if (i) out[feld][e.name] = i;
    }
  }
  for (const [skill, l] of Object.entries(c.masteries ?? {})) for (const m of l) {
    const key = `${skill}|${m.name}`;
    const i = gueltig(kennung(k, 'meisterschaft', m, alt?.meisterschaften?.[key], skill) ?? meisterschaftId(k, m.name, skill) ?? alt?.meisterschaften?.[key]);
    if (i) out.meisterschaften[key] = i;
  }
  for (const s of c.spellsList ?? []) {
    const key = `${s.school}|${s.name}`; const i = gueltig(kennung(k, 'zauber', s, alt?.zauber?.[key]) ?? alt?.zauber?.[key]);
    if (i) out.zauber[key] = i;
  }
  return out;
}

export interface NamensAbgleich {
  /** geänderte Felder (nur, was sich geändert hat) */
  aenderung: Partial<CharacterState>;
  umbenannt: { alt: string; neu: string; id: string }[];
}

type Abgleichbar = MitListen & Partial<Pick<CharacterState, 'inventory' | 'playState' | 'begleiter' | 'relikte' | 'erschaffung'>>;

/** Klammerzusatz am Ende („(S1)“, „(Schwerpunkt)“) */
const zusatz = (s: string) => s.match(/\s*\([^()]*\)\s*$/)?.[0] ?? '';

/** ID eines Inventargegenstands aus den Paketen: Art und Name, bei Waffen auch die Fertigkeit; bei Doppelten Quelle und Seite */
function gegenstandsId(k: Katalog, it: InventoryItem): string | undefined {
  const name = norm(it.name.replace(/\s*\(Qualität [^)]*\)\s*$/, ''));
  const l = alleAusruestung(k).filter((i) => i.type === it.type && norm(i.name) === name && (it.type !== 'weapon' || !it.weaponSkill || (i as WeaponItem).skill === it.weaponSkill));
  return (l.find((i) => i.source === it.source && i.page === it.page) ?? l.find((i) => i.source === it.source) ?? l[0])?.id;
}

/** IDs in verschachtelten Angaben (Begleiter, Relikte, Module …) auf die geltende ID setzen; ohne Änderung dasselbe Objekt */
function idsErneuern<T>(k: Katalog, x: T): T {
  if (typeof x === 'string') {
    if (!x.includes(':')) return x;
    const e = k.get(x); if (e) return (e.id === x ? x : e.id) as T;
    const rest = x.startsWith('waffe:') ? k.get(x.slice(6)) : undefined;
    return (rest ? `waffe:${rest.id}` : x) as T;
  }
  if (Array.isArray(x)) { const neu = x.map((y) => idsErneuern(k, y)); return neu.some((y, i) => y !== x[i]) ? neu as T : x; }
  if (!x || typeof x !== 'object') return x;
  let anders = false; const neu: Record<string, unknown> = {};
  for (const [s, v] of Object.entries(x)) {
    const s2 = idsErneuern(k, s); const v2 = s === 'regelId' ? v : idsErneuern(k, v);
    if (s2 !== s || v2 !== v) anders = true;
    neu[s2] = v2;
  }
  return anders ? neu as T : x;
}

/** Fehlende Kennungen ergänzen, Namen nach der Kennung auf den aktuellen Stand setzen und umbenannte IDs nachziehen */
export function namenAbgleichen(k: Katalog, c: Abgleichbar): NamensAbgleich {
  const ids = c.regelIds;
  const umbenannt: NamensAbgleich['umbenannt'] = [];
  const aenderung: NamensAbgleich['aenderung'] = {};

  const mitKennung = <T extends { name: string; regelId?: string }>(e: T, typ: string, id: string | undefined): T => {
    if (!id) return e;
    const z = k.get(id);
    let name = e.name;
    if (z && z.typ === typ && norm(z.name) !== norm(e.name)) {
      const zus = zusatz(e.name); const ohne = typ === 'meisterschaft' ? ohneSchwelle(e.name) : e.name.slice(0, e.name.length - zus.length);
      if (norm(ohne) !== norm(z.name)) { name = z.name + (typ === 'meisterschaft' ? e.name.slice(ohne.length) : zus); umbenannt.push({ alt: e.name, neu: name, id: z.id }); }
    }
    return name === e.name && e.regelId === id ? e : { ...e, name, regelId: id };
  };
  const liste = <T,>(l: T[], f: (x: T) => T): T[] => { const neu = l.map(f); return neu.some((x, i) => x !== l[i]) ? neu : l; };

  for (const [feld, ablage, typ] of LISTEN) {
    const alt = (c[feld] ?? []) as ItemEntry[];
    const neu = liste(alt, (e) => mitKennung(e, typ, kennung(k, typ, e, ids?.[ablage]?.[e.name])));
    if (neu !== alt) aenderung[feld] = neu;
  }

  let mGeaendert = false;
  const masteries: Record<string, Mastery[]> = {};
  for (const [skill, l] of Object.entries(c.masteries ?? {})) {
    masteries[skill] = liste(l, (m) => mitKennung(m, 'meisterschaft', kennung(k, 'meisterschaft', m, ids?.meisterschaften?.[`${skill}|${m.name}`], skill)));
    if (masteries[skill] !== l) mGeaendert = true;
  }
  if (mGeaendert) aenderung.masteries = masteries;

  const spells: Spell[] = c.spellsList ?? [];
  const spellsNeu = liste(spells, (s) => mitKennung(s, 'zauber', kennung(k, 'zauber', s, ids?.zauber?.[`${s.school}|${s.name}`])));
  if (spellsNeu !== spells) aenderung.spellsList = spellsNeu;

  // Inventar: nur die Kennung, der Name gehört dem Spieler (Relikte haben `basisId`)
  if (c.inventory) {
    const inv = idsErneuern(k, liste(c.inventory, (it) => {
      if (it.regelId || it.basisId || it.source === 'Eigen') return it;
      const id = gegenstandsId(k, it);
      return id ? { ...it, regelId: id } : it;
    }));
    if (inv !== c.inventory) aenderung.inventory = inv;
  }

  // Spielzustand: kanalisierte Zauber und Zustände (Schlüssel = Name), Gifte, Krankheiten, Tiergestalt
  if (c.playState) {
    const p = c.playState;
    const channeledSpells = liste(p.channeledSpells ?? [], (s) => mitKennung(s, 'zauber', kennung(k, 'zauber', s, ids?.zauber?.[`${s.school}|${s.name}`])));
    const conditions = liste(p.conditions ?? [], (z) => {
      const e = mitKennung({ name: z.key, regelId: z.regelId }, 'zustand', kennung(k, 'zustand', { name: z.key, regelId: z.regelId }, undefined));
      return e.name === z.key && e.regelId === z.regelId ? z : { ...z, key: e.name, regelId: e.regelId };
    });
    const teile = { vergiftungen: p.vergiftungen, krankheiten: p.krankheiten, tiergestalt: p.tiergestalt };
    const teileNeu = idsErneuern(k, teile);
    if ((p.channeledSpells && channeledSpells !== p.channeledSpells) || (p.conditions && conditions !== p.conditions) || teileNeu !== teile) {
      aenderung.playState = { ...p, ...(teileNeu !== teile ? teileNeu : {}), channeledSpells, conditions };
    }
  }

  for (const feld of ['begleiter', 'relikte', 'erschaffung'] as const) {
    if (!c[feld]) continue;
    let neu = idsErneuern(k, c[feld]) as CharacterState[typeof feld];
    if (feld === 'erschaffung' && umbenannt.length) neu = moduleUmbenennen(neu as CharacterState['erschaffung'], new Map(umbenannt.map((u) => [u.alt, u.neu])));
    if (neu !== c[feld]) (aenderung as Record<string, unknown>)[feld] = neu;
  }

  return { aenderung, umbenannt };
}

/** Was ein Kultur- oder Abstammungsmodul eingetragen hat, steht dort mit Namen (zum Austragen): mit umbenennen */
function moduleUmbenennen(e: CharacterState['erschaffung'], namen: Map<string, string>): CharacterState['erschaffung'] {
  if (!e) return e;
  let anders = false;
  const modul = (m: NonNullable<typeof e>['kultur']) => {
    const a = m?.angewendet; if (!m || !a) return m;
    const st = a.staerke && namen.get(a.staerke.name); const me = a.meisterschaft && namen.get(a.meisterschaft.name);
    const res = Object.keys(a.ressourcen ?? {}).some((n) => namen.has(n));
    if (!st && !me && !res) return m;
    anders = true;
    return { ...m, angewendet: { ...a, ...(st ? { staerke: { ...a.staerke!, name: st } } : {}), ...(me ? { meisterschaft: { ...a.meisterschaft!, name: me } } : {}),
      ...(res ? { ressourcen: Object.fromEntries(Object.entries(a.ressourcen).map(([n, v]) => [namen.get(n) ?? n, v])) } : {}) } };
  };
  const neu = { ...e, ...(e.kultur ? { kultur: modul(e.kultur) } : {}), ...(e.abstammung ? { abstammung: modul(e.abstammung) } : {}) };
  return anders ? neu : e;
}
