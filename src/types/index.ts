import type { RegelIds } from '../regelwerk/ids';
// ============================================================
// Race trait types
// ============================================================

export interface RaceTrait {
  id: string;
  label: string;
  modifiers: Partial<Record<'strengthPoints' | 'resourcePoints' | 'splinterPoints', number>>;
}

export interface RaceData {
  gk: number;
  mods: Partial<Record<string, number>>;
  freeMods: number;
  strengths: string[];
  traits: RaceTrait[];
}

// ============================================================
// Character entity types
// ============================================================

export interface Mastery {
  /** Kennung des Eintrags in den Regelpaketen; bleibt gleich, auch wenn das Paket fehlt oder den Eintrag umbenennt (regelwerk/ids.ts) */
  regelId?: string;
  id: string;
  name: string;
  tier: number;
  cost: number;
  isFree: boolean;
  isCreationBonus: boolean;
  source: string;
  page?: number;
  desc?: string;
  skill?: string;
  userNote?: string; // Freitext-Notiz des Benutzers
  /** Schwerpunkt, für den die Meisterschaft gewählt wurde (Paket: `je_schwerpunkt`, z. B. Geselle) */
  schwerpunkt?: string;
}

export interface Spell {
  /** Kennung des Eintrags in den Regelpaketen; bleibt gleich, auch wenn das Paket fehlt oder den Eintrag umbenennt (regelwerk/ids.ts) */
  regelId?: string;
  name: string;
  school: string;
  grade: number;
  /** Focus cost string from DB (e.g. "1", "K1", "4V1", "5V2") or number for backwards-compatibility */
  cost: string | number;
  /** EP cost when learned in XP mode */
  xpCost?: number;
  castTime?: string;
  range?: string;
  duration?: string;
  target?: string;
  description?: string;
  page?: number;
  isFree?: boolean;
  source?: string;
  sourceMode?: AppMode;
  difficulty?: string;
  difficultyType?: 'fest' | 'VTD' | 'GW' | 'KW';
  difficultyValue?: number;
  /** Probe auf diese Fertigkeit statt auf die Magieschule (Zauberverankerung eines Relikts: Arkane Kunde, GRW S. 255) */
  probeFertigkeit?: string;
  /** Name des Relikts, aus dem der Zauber ausgelöst wird */
  ausRelikt?: string;
  /** Inventareintrag eines einmaligen Strukturgebers: nach dem Wirken verbraucht (GRW S. 254) */
  verbrauchtNachWirken?: string;
}

export interface ItemEntry {
  /** Kennung des Eintrags in den Regelpaketen; bleibt gleich, auch wenn das Paket fehlt oder den Eintrag umbenennt (regelwerk/ids.ts) */
  regelId?: string;
  name: string;
  level: number;
  source: string;
  desc?: string;
  pointCost?: number;
  isFree?: boolean;
  sourceRef?: string;
  page?: number;
  isRacial?: boolean;
  onlyCreation?: boolean;
  /** Ressource: mit EP gekaufte Stufen auf einem Eintrag aus der Erschaffung (in `level` enthalten) */
  xpStufen?: number;
  /** Ressource: Stufen als Belohnung der Spielleitung ohne EP (GRW S. 75, 261; in `level` enthalten) */
  belohnungStufen?: number;
}

// ============================================================
// Play Mode types
// ============================================================

export interface HealthSlot {
  type: 'empty' | 'exhausted' | 'consumed' | 'channeled';
}

export interface FocusState {
  exhausted: number;
  channeled: number;
  consumed: number;
}

export interface ChanneledSpell {
  /** Kennung des Eintrags in den Regelpaketen; bleibt gleich, auch wenn das Paket fehlt oder den Eintrag umbenennt (regelwerk/ids.ts) */
  regelId?: string;
  id: string;
  name: string;
  channeledFocus: number;
  school?: string;
  grade?: number;
  castTime?: string;
  duration?: string;
  range?: string;
  target?: string;
  targetItemId?: string;      // ID of enchanted equipment item (e.g. Katar)
  targetItemName?: string;    // Name of enchanted equipment item
  enhancements?: string[];
  selectedEnhancementIds?: string[];
  notes?: string;
  activeRounds?: number;
  activeTicks?: number;
  startedAt?: string;
}

export interface StatusCondition {
  /** Kennung des Eintrags in den Regelpaketen; bleibt gleich, auch wenn das Paket fehlt oder den Eintrag umbenennt (regelwerk/ids.ts) */
  regelId?: string;
  id: string;
  key: string;
  level?: number;
  note?: string;
  /** endet erst mit der Ruhephase (nicht durch Verschnaufpausen), z. B. Erschöpft 3 nach verheerender Aktiver Abwehr (GRW S. 138) */
  bisRuhephase?: boolean;
  /** durch Reisen erhalten (GRW S. 151): baut sich nicht durch Pausen ab, sondern um 1 Stufe je Tag Rast ohne körperliche Anstrengung */
  rastTage?: boolean;
  /** nur in der Liste für die Würfeldialoge: Malus auf alle Proben bis Tagesende (kein Zustand des Pakets) */
  tagesmalus?: number;
}

/** Gemerkter Bonus oder Malus aus der Auswirkung einer Probe (GRW S. 106–139); wird bei passenden Proben angeboten */
export interface VorgemerkterBonus {
  id: string;
  quelle: string;
  wert: number;
  dauer: 'einmalig' | 'naechste' | 'szene' | 'stunde' | 'tag' | '24h' | 'bis_aufgehoben';
  /** Fertigkeiten (Namen im Editor); leer = jede passende Probe */
  fertigkeiten: string[];
  bedingung?: string;
  /** nur für einen einzigen Wurf (z. B. Weissagung): wird beim Einsetzen verbraucht, auch wenn die Dauer länger ist */
  einmal?: boolean;
  /** Zustand nach Ablauf (Willensanstrengung: Erschöpft I für eine Stunde, GRW S. 115) – wird beim Aufheben gesetzt */
  danach?: { zustand: string; stufe: number; dauer: string };
}

/** Malus auf alle Proben bis Tagesende (z. B. Aktive Abwehr mit Entschlossenheit verheerend, GRW S. 138) */
export interface Tagesmalus { id: string; quelle: string; wert: number }

export interface PlayState {
  healthSlots: HealthSlot[];
  focus: FocusState;
  splitterPoints: number;
  channeledSpells: ChanneledSpell[];
  dyingLevel: 0 | 2 | 3 | 4; // 0 = kein Sterbend, 2 = Sterbend 2 (Wunden), 3 = Sterbend 3 (Wunden), 4 = Tod
  conditions: StatusCondition[];
  /** Mali auf alle Proben bis Tagesende; „Neuer Tag“ hebt sie auf */
  tagesmali?: Tagesmalus[];
  /** gemerkte Boni und Mali aus Auswirkungen; „Neuer Tag“ hebt die zeitlich begrenzten auf */
  vorgemerkteBoni?: VorgemerkterBonus[];
  /** hilfreiche Alchemika seit der letzten Ruhephase (Begrenzung KON + 2, GRW S. 144) */
  alchemikaSeitRuhe?: number;
  tempHP: number;      // Total temporary HP granted
  tempHPUsed: number;  // How many temp HP have been consumed by damage
  lpModifier: number;  // Manual LP modifier (added to maxLP alongside Robust bonus)
  /** Ruhephasen seit dem letzten „Neuer Tag“ (Höchstzahl aus dem Paket: ruheregeln.ruhephase.je_tag) */
  ruhephasenTag?: number;
  /** Keine Zauber bis zu diesem Ereignis (Patzertabelle der Priester, GRW S. 200): „Ruhephase“ */
  zauberGesperrtBis?: string;
  /** Splittergabe Widerstand: erhöhter Widerstand gegen eine Probe (GRW S. 81; mit Resonanz höher, S. 82) */
  widerstandBonus?: { wert: 'VTD' | 'KW' | 'GW'; punkte: number };
  /** Gunst des reichen Mannes: beiseitegelegte Würfelergebnisse für spätere Proben dieser Sitzung */
  beiseiteWuerfel?: number[];
  /** Blutiges Antlitz, geheime Gabe: vom Gefährten übernommene Wundabzüge (höchstens eine Stunde) */
  wundabzugUebernommen?: number;
  /** Gefährte trägt die eigenen Wundabzüge (geheime Gabe Blutiges Antlitz eines Gefährten) */
  wundabzugGetragen?: boolean;
  /** Segen der Mondkraft für die nächste Ruhephase: Anzahl der Regenerationen */
  segenRegenerationen?: number;
  /** laufende erweiterte Proben (GRW S. 19–21): Fortschrittspunkte über mehrere Proben */
  erweiterteProben?: ErweiterteProbe[];
  /** Reserven geplündert (GRW S. 77: einmal im Jahr); „Neues Jahr“ setzt es zurück */
  reservenGepluendert?: boolean;
  /** Gesundheitsstufen erreicht, während Zauber kanalisiert waren: Probe auf Entschlossenheit offen (GRW S. 195) */
  kanalProbe?: string[];
  /** erster echter Schaden auf der letzten Gesundheitsstufe: Probe gegen Wundschock offen (GRW S. 172–173) */
  wundschock?: { fertigkeit: string; schwierigkeit: number };
  /** Hinterhalt nicht bemerkt (GRW S. 158): gilt für den nächsten Initiativwurf */
  ueberrascht?: boolean;
  /** Tiergestalt (GRW S. 218): Wesen, Zauber, Schaden der Tiergestalt; Schaden des Helden ruht bis zur Rückverwandlung */
  tiergestalt?: { gestalt: string; zauber: string; zustand: { schaden?: number; betaeubung?: number; kanalisiert?: number }; optional?: boolean;
    /** Zauber verstärkt gewirkt: Bonus auf die vom Tier übernommenen Fertigkeiten (Wert aus dem Paket) */
    verstaerkt?: boolean;
    /** Schaden beim Verwandeln (eigene Gestalt und Tier): ohne Änderung in Tiergestalt kommt er unverändert zurück */
    vorher?: { eigen: { schaden?: number; betaeubung?: number; kanalisiert?: number }; tier: { schaden?: number; betaeubung?: number; kanalisiert?: number } } };
  /** wirkende Gifte (GRW S. 175–176): eingetragene Zustandsstufen, damit ein Gegengift sie aufheben kann */
  vergiftungen?: { id: string; name: string; grad: number; dauer?: string; anteile: { id: string; stufe?: number }[]; heilkunde?: boolean }[];
  /** Krankheiten (GRW S. 176–178): Phase (null = noch nicht ausgebrochen), Ruhephasen im Intervall, Wirkungen der Phase */
  krankheiten?: { id: string; name: string; phase: number | null; ruhephasen: number; anteile: { id: string; stufe?: number }[]; lpKanalisiert: number; heilkunde?: boolean; auskurierenBonus?: number }[];
  /** Heilkunde (GRW S. 139–141): heute schon behandelt (Schaden, Zustände nach Name) und Bonus für die nächste Ruhephase */
  heilkunde?: { schaden?: boolean; zustaende?: string[]; ruhephaseBonus?: number; /** „Heilung fördern“ schon im Bonus enthalten (einmal je Ruhephase) */ gefoerdert?: boolean };
  /** Kampfposition „Kniend“ (GRW S. 170); Liegend steht bei den Zuständen, ohne beides steht der Held */
  haltung?: string;
  /** Atemholen schon benutzt (GRW S. 165): wieder nach einer Verschnaufpause oder Ruhephase */
  atemGeholt?: boolean;
  /** Umgebung (GRW S. 169–170): Lichtstufe, Lichtquelle, Sichthindernis, Wasser */
  umgebung?: { licht?: number; lichtquelle?: string; hindernis?: number; wasser?: 'huefthoch' | 'unter_wasser'; gelaende?: 'schwierig' | 'sehr_schwierig'; zone?: string };
  /** gesetzt, solange der Held im Sattel sitzt */
  beritten?: Beritten;
}

/** Im Sattel (GRW S. 133, Bestienmeister S. 26–28): Name und Geschwindigkeit des Reittiers, ob es sich bewegt */
export interface Beritten { reittier?: string; gsw?: number; bewegt?: boolean; /** Schwierigkeit der offenen Probe, um im Sattel zu bleiben */ sattelprobe?: number }

/** Erweiterte Probe (GRW S. 19): Fortschrittspunkte bis zum Ziel, höchstens so viele Proben wie die Attributsumme */
export interface ErweiterteProbe {
  id: string;
  fertigkeit: string;
  schwierigkeit: number;
  zielFp: number;
  fp: number;
  proben: number;
  hoechstzahl?: number;
  /** vergleichende erweiterte Probe (GRW S. 20–21): Fortschrittspunkte des Kontrahenten */
  gegnerFp?: number;
  /** verheerend misslungen: alle Fortschrittspunkte verloren, Probe misslungen */
  gescheitert?: boolean;
  /** Anwendung mit eigenem Ablauf (Klettern, Tauchen, Schlösser …): Titel, Fortschritt nach ihren Folgen */
  anwendung?: string;
  /** Zeitraum je Einzelprobe (GRW S. 19), z. B. „1 Minute“, „1/3 Tag“ */
  zeitraum?: string;
  /** Projekt der Werkstatt (GRW S. 125, 143–144, 255): eigene Regeln für den Fortschritt, Ergebnis als Gegenstand */
  projekt?: { art: 'herstellen' | 'alchemie' | 'artefakt' | 'zutaten'; qualitaet: number; name: string; ergebnis?: InventoryItem; materialTelare?: number;
    /** Schwerpunkt der Fertigkeit (z. B. Schmied): begrenzt die Erfolgsgrade nach der Meisterschaft (GRW S. 93) */
    schwerpunkt?: string;
    /** Geschickte Rettung (GRW S. 112): Lunare, um ein verheerendes Ergebnis zu ignorieren */
    rettungL?: number;
    /** Strukturgeber (GRW S. 255): Fortschrittspunkte je Magieschule und Fokus je Probe */
    anteile?: { fertigkeiten: string[]; fp: number; text: string }[]; fokusJeProbe?: number };
}

// ============================================================
// Character state (full)
// ============================================================

export type AppMode = 'creation' | 'xp' | 'play' | 'combat' | 'inventory' | 'begleiter';

export interface InventoryItem {
  /** Kennung des Eintrags in den Regelpaketen; bleibt gleich, auch wenn das Paket fehlt oder den Eintrag umbenennt (regelwerk/ids.ts) */
  regelId?: string;
  id: string;
  name: string;
  type: 'weapon' | 'armor' | 'shield' | 'gear' | 'alchemika' | 'other';
  category?: string;
  quantity: number;
  weight?: number; // Last (Weight)
  price?: string;
  desc?: string;
  equipped?: boolean;
  source?: string;      // e.g. "GRW", "Mondstahlklingen", "Eigen"
  page?: number;        // e.g. 183
  // Weapon-specific properties
  weaponSkill?: string; // e.g. "Klingenwaffen"
  damage?: string;      // e.g. "1W6+4"
  wgs?: number | string;// e.g. 8
  range?: string;       // e.g. "20m"
  attributes?: string;  // e.g. "Scharf 2, Wuchtig"
  // Armor / Shield-specific properties
  vtdBonus?: number;    // e.g. +2
  sr?: number;          // e.g. 2
  handicap?: number;    // Behinderung, e.g. 1
  tickModifier?: number;// e.g. 1
  minStrength?: number; // e.g. 3
  /** Härte (GRW: Bruchfestigkeit von Gegenständen; bei Relikten mit den Änderungen der Bausteine) */
  hardness?: number;
  /** Beschädigung nach der Patzertabelle (GRW S. 172, 180): angeschlagen (Malus) oder demoliert (unbrauchbar) */
  beschaedigung?: 'angeschlagen' | 'demoliert';
  /** verheerend repariert (GRW S. 144): lässt sich nicht mehr reparieren */
  irreparabel?: boolean;
  /** mit der falschen Hand bzw. als zweite Waffe geführt (GRW S. 171): WGS steigt */
  falscheHand?: boolean;
  /** Gegenstandsqualität (GRW S. 142–143) mit den gewählten Verbesserungen */
  qualitaet?: number;
  verbesserungen?: string[];
  /** gesammelte Zutaten: Qualität des Alchemikums, für das sie reichen (GRW S. 125) */
  zutatenQualitaet?: number;
  /** selbst gebrautes Alchemikum mit sofortiger Heilung: Lebenspunkte je Anwendung (GRW S. 144) */
  heilungLp?: number;
  /** selbst gebrautes Alchemikum: weitere Wirkungen auf den Trinkenden (GRW S. 144); `sonst` trägt der Spieler selbst ein */
  trankWirkung?: { gegengift?: number; zustaende?: { name: string; stufen?: number; bisStufe?: number }[]; sonst?: string[] };
  /** ID des Grundgegenstands im Paket (Relikte): Angriffsattribute und Mindestattribute kommen von dort */
  basisId?: string;
  /** Strukturgeber, dauerhaft oder einmalig (GRW S. 254–255): Widerstandsbonus und verankerte Zauber */
  artefakt?: { art: 'strukturgeber' | 'einmalig'; qualitaet: number; gw?: number; kw?: number; zauber?: { id: string; grad: number }[] };
  /** Startausrüstung (GRW S. 26): Grundausstattung, Handwerkszeug (Höchstwert insgesamt) oder die freie Waffe */
  startausruestung?: 'grund' | 'handwerkszeug' | 'waffe';
}

export interface Money {
  solare: number;  // S (Gold, 1 S = 100 L)
  lunare: number;  // L (Silber, 1 L = 100 T)
  telare: number;  // T (Kupfer, 1 T)
}

export interface AttrMap {
  AUS: number;
  BEW: number;
  INT: number;
  KON: number;
  MYS: number;
  STA: number;
  VER: number;
  WIL: number;
}

export interface AdvancementLogEntry {
  id: string;
  timestamp: string;
  category: 'xp' | 'attr' | 'skill' | 'mastery' | 'spell' | 'strength' | 'resource' | 'language' | 'weakness' | 'note';
  title: string;
  detail?: string;
  xpDelta?: number; // e.g. +15 for XP added, -7 for skill increased, etc.
}

export interface CharacterState {
  /** Heldengrad, auf dem zuletzt eine Schwäche abgelegt wurde (GRW S. 83–84, 88: einmal je neuem Heldengrad) */
  schwaechenHg?: number;
  /** gewählte Systemanpassungen (GRW S. 262, Schlüssel aus dem Paket), in Absprache mit der Gruppe */
  systemanpassungen?: string[];
  mode: AppMode;
  xpTotal: number;
  name: string;
  race: string;
  moonSign: string;
  homeRegion: string;
  attrBase: AttrMap;
  raceBonusAttrs: string[];
  attrIncrements: AttrMap;
  skillsBase: Record<string, number>;
  skillsXp: Record<string, number>;
  masteries: Record<string, Mastery[]>;
  strengthsList: ItemEntry[];
  resourcesList: ItemEntry[];
  weaknessesList: ItemEntry[];
  languagesList: ItemEntry[];
  spellsList: Spell[];
  playState: PlayState;
  inventory?: InventoryItem[];
  money?: Money;
  advancementLog?: AdvancementLogEntry[];
  /** Rückgängig für Steigerungen: je Schritt nur die Felder, die er geändert hat, mit ihrem Wert davor */
  advancementHistory?: Partial<CharacterState>[];
  creationFinalized?: boolean;
  ignoreEncumbrance?: boolean;
  /** Erschaffung nach Regelwerk: gewählte Kultur- und Abstammungsmodule (Katalog-IDs) und was davon eingetragen wurde */
  erschaffung?: ErschaffungsWahl;
  /** Begleiter mit Katalog-ID (Tiergefährte über die Ressource Kreatur, beschworenes Wesen) */
  begleiter?: Begleiter[];
  /** Relikte (Ressource Relikt): Baukasten aus den Regelpaketen, je Relikt ein Inventareintrag */
  relikte?: Relikt[];
  /** Claude-Edition: Regel-IDs zu den gespeicherten Namen (siehe src/regelwerk/ids.ts) */
  regelIds?: RegelIds;
}

export interface Begleiter {
  /** Tier/Wesen: Katalog-ID des Wertekastens; Gefolge: Katalog-ID der Kultur */
  id: string; art: 'tier' | 'wesen' | 'gefolge' | 'golem' | 'untoter'; name: string; notiz?: string;
  /** eigener Name des Tieres bzw. Wesens */
  rufname?: string;
  /** Punkte der Ressource Kreatur für dieses Tier (0/fehlt = ohne Ressource, z. B. gekauft) */
  kreatur?: number;
  /** Grundpotenzial nach Qualität (gekaufte Tiere, Bestienmeister S. 15); fehlt = 1 */
  qualitaet?: number;
  /** Stärke Tiervertrauter auf dieses Tier */
  vertrauter?: boolean;
  /** Abrichtungen (Katalog-IDs, in Reihenfolge; Wiederholung = mehrfach gewählt) */
  abrichtungen?: string[];
  // ---- Gefolge (Ressource Gefolge, GRW S. 77–78)
  /** Aufgabe, z. B. Leibdiener, Knappe, Leibwächter */
  aufgabe?: string;
  /** Katalog-ID der Rasse */
  rasse?: string;
  /** freie Attributboni der Rasse (volle Attributnamen, je Platz) */
  attributFrei?: string[];
  /** Wahl im Kulturmodul (wie bei der Erschaffung) */
  kulturWahl?: { fertigkeiten?: Record<string, string>; staerke?: string; meisterschaft?: number };
  /** Fertigkeiten (IDs), die auf die erste Meisterschaftsschwelle angehoben sind (je 1 Punkt) */
  schwellen?: string[];
  /** zusätzliche Meisterschaften (IDs) */
  meisterschaften?: string[];
  /** Zauber (IDs) */
  zauber?: string[];
  /** Wesen-Baukasten: gewählte Dienste (IDs) und der Basisdienst */
  dienste?: string[];
  basisdienst?: string;
  /** Waffen des Gefolgsmanns (Katalog-IDs) */
  waffen?: string[];
  // ---- Golem (Die Magie S. 197–207); id = Korpus
  /** Golemmaterial (Katalog-ID) */
  material?: string;
  /** Wesen-Baukasten: Käufe mit Punkten Verbesserter Angriff („set:3“, „stumpf“, „waffe:<ID>“; Die Magie S. 196–197) */
  verbesserteAngriffe?: string[];
  /** Wahlen der Abrichtungen je Abrichtung und Wahl („<Stelle der Abrichtung>:<Nr. der Wahl>“ → Wert) */
  abrichtungWahlen?: Record<string, string | string[]>;
  /** Golem-Bausteine (IDs, Wiederholung = mehrfach gewählt) */
  bausteine?: string[];
  /** gewählte Sonderausstattung je Platz (Text der Möglichkeit, z. B. „SR +2“) */
  sonderausstattung?: string[];
  /** über die Ressource Golem animiert */
  golemRessource?: boolean;
  /** Wahlen beim Feinschliff je Wahl-Schlüssel: Attribut, Meisterschaft, Fertigkeit oder verteilte Punkte */
  feinschliff?: Record<string, string | Record<string, number>>;
  // ---- Erhobener Untoter (Die Magie S. 182–184); id = Wertesatz (Kreatur) oder „untoter:<Name>“
  /** Zauber, mit dem der Untote erhoben wurde */
  erhebung?: string;
  /** wie oft die Verstärkung „Erfahrungspunkte“ gewählt wurde */
  verstaerkungen?: number;
  /** Abnormität (ID) */
  abnormitaet?: string;
  /** mit Erfahrungspunkten gesteigert: Attribute (Kürzel) und Fertigkeiten (IDs), jeweils Anzahl der Punkte */
  steigerung?: { attribute?: Record<string, number>; fertigkeiten?: Record<string, number> };
  // ---- Spielwerte aller Begleiter: verlorene Lebenspunkte und verbrauchter Fokus
  zustand?: {
    schaden?: number; betaeubung?: number; kanalisiert?: number;
    fokus?: { erschoepft?: number; kanalisiert?: number; verzehrt?: number };
    /** Zustände wie beim Abenteurer */
    zustaende?: StatusCondition[];
    /** Heilkunde: heute behandelt, Bonus für die nächste Ruhephase (wie beim Abenteurer) */
    heilkunde?: PlayState['heilkunde'];
  };
}

/** Gewählter Baustein eines Relikts (Regel-ID aus den Paketen) */
export interface ReliktBaustein { id: string; name?: string; anzahl: number; grad?: number; stufe?: number; auswahl?: string }
/** Relikt: Punkte der Ressource Relikt, Gegenstandsart, Grundgegenstand (Ausrüstungs-ID) und Bausteine */
export interface Relikt {
  id: string; name: string; punkte: number; art: string;
  basisId?: string; basisName?: string;
  bausteine: ReliktBaustein[];
  notiz?: string;
  /** ID des zugehörigen Inventareintrags */
  inventarId: string;
  /** Wachsen des Relikts (Anlass, Punkte, Beschreibung) */
  chronik?: ReliktChronikEintrag[];
  /** Beseelter Gegenstand: Domäne des Heiligen, Kräfte mit Questen, ruhende Kräfte nach Verstoß */
  beseelung?: ReliktBeseelung;
}
export interface ReliktChronikEintrag { id: string; art: string; punkte: number; text: string; heldengrad?: number; datum?: string }
export interface ReliktBeseelung {
  domaene: string;
  heiliger?: string;
  gebote?: string;
  kraefte: { id: string; queste?: string; erfuellt?: boolean }[];
  /** so viele der zuletzt erhaltenen Kräfte ruhen (Verstoß gegen Gebote, bis zur Buße) */
  ruht?: number;
}

export interface ErschaffungsModulWahl {
  fertigkeiten?: Record<string, string>;
  ressourcen?: Record<string, string>;
  staerke?: string;
  meisterschaft?: number;
}
export interface ErschaffungsModulAngewendet {
  fertigkeiten: Record<string, number>;
  ressourcen: Record<string, number>;
  staerke?: { name: string; stufe: number };
  meisterschaft?: { skill: string; name: string };
  /** mit eingetragene Start-Sprachen und Heimatregion (nur Kultur); beim Austragen wieder zurückgenommen */
  sprachen?: ItemEntry[];
  heimatregion?: string;
}
export interface ErschaffungsModulZustand { modul: string; wahl?: ErschaffungsModulWahl; angewendet?: ErschaffungsModulAngewendet }
export interface ErschaffungsWahl { kultur?: ErschaffungsModulZustand | null; abstammung?: ErschaffungsModulZustand | null }

// ============================================================
// Reducer actions
// ============================================================

export type CharacterAction =
  | { type: 'SET_MODE'; payload: AppMode }
  | { type: 'UNDO_LAST_ADVANCEMENT' }
  | { type: 'SET_IGNORE_ENCUMBRANCE'; payload: boolean }
  | { type: 'PLAY_SET_STATE'; payload: PlayState }
  | { type: 'SET_CREATION_FINALIZED'; payload: boolean }
  | { type: 'SET_XP_TOTAL'; payload: number }
  | { type: 'ADD_XP_WITH_NOTE'; payload: { amount: number; note?: string } }
  | { type: 'EDIT_XP_TOTAL_WITH_NOTE'; payload: { newTotal: number; note?: string } }
  | { type: 'ADD_ADVANCEMENT_LOG'; payload: AdvancementLogEntry }
  | { type: 'REMOVE_ADVANCEMENT_LOG_ENTRY'; payload: string }
  | { type: 'CLEAR_ADVANCEMENT_LOG' }
  | { type: 'SET_NAME'; payload: string }
  | { type: 'SET_RACE'; payload: { race: string; racialStrengths: ItemEntry[]; keptStrengths: ItemEntry[] } }
  | { type: 'SET_MOON_SIGN'; payload: string }
  | { type: 'SET_SYSTEMANPASSUNGEN'; payload: string[] }
  | { type: 'PLAY_KANAL_PROBE'; payload: string[] | null }
  | { type: 'PLAY_WUNDSCHOCK'; payload: { misslungen?: boolean } | null }
  | { type: 'PLAY_TIERGESTALT_BEGINN'; payload: { gestalt: string; zauber: string; gesamtHeld: number; gesamtTier: number; optional?: boolean; verstaerkt?: boolean } }
  | { type: 'PLAY_TIERGESTALT_OPTIONAL'; payload: { optional?: boolean; verstaerkt?: boolean } }
  | { type: 'PLAY_TIERGESTALT_ENDE'; payload: { gesamtHeld: number; gesamtTier: number } }
  | { type: 'SET_HOME_REGION'; payload: string }
  | { type: 'MOD_ATTR_BASE'; payload: { key: keyof AttrMap; delta: number } }
  | { type: 'TOGGLE_RACE_BONUS'; payload: string }
  | { type: 'MOD_ATTR_XP'; payload: { key: keyof AttrMap; delta: number } }
  | { type: 'MOD_SKILL'; payload: { key: string; delta: number } }
  | { type: 'SET_SKILLS_BASE'; payload: Record<string, number> }
  | { type: 'SET_SKILLS_XP'; payload: Record<string, number> }
  | { type: 'ADD_MASTERY'; payload: { skill: string; mastery: Mastery } }
  | { type: 'REMOVE_MASTERY_BY_ID'; payload: { skill: string; id: string } }
  | { type: 'SET_MASTERY_NOTE'; payload: { skill: string; id: string; note: string } }
  | { type: 'SET_MASTERY_SCHWERPUNKT'; payload: { skill: string; id: string; schwerpunkt: string } }
  | { type: 'REMOVE_MASTERY_BY_IDX'; payload: { skill: string; idx: number } }
  | { type: 'ADD_SPELL'; payload: Spell }
  | { type: 'REMOVE_SPELL_BY_IDX'; payload: number }
  | { type: 'ADD_STRENGTH'; payload: ItemEntry }
  | { type: 'REMOVE_STRENGTH'; payload: number }
  | { type: 'ADD_RESOURCE'; payload: ItemEntry }
  | { type: 'RESOURCE_STEIGERN'; payload: { index: number; stufen: number; belohnung?: boolean } }
  | { type: 'SCHWAECHEN_HG'; payload: number }
  | { type: 'REMOVE_RESOURCE'; payload: number }
  | { type: 'ADD_WEAKNESS'; payload: ItemEntry }
  | { type: 'REMOVE_WEAKNESS'; payload: number }
  | { type: 'ADD_LANGUAGE'; payload: ItemEntry }
  | { type: 'REMOVE_LANGUAGE'; payload: number }
  | { type: 'SET_LANGUAGES_LIST'; payload: ItemEntry[] }
  | { type: 'SET_STRENGTHS_LIST'; payload: ItemEntry[] }
  | { type: 'LOAD_STATE'; payload: Partial<CharacterState> }
  | { type: 'PLAY_TAKE_DAMAGE'; payload: { kind: 'exhausted' | 'consumed' | 'channeled'; maxLP?: number; amount?: number } }
  | { type: 'PLAY_SET_DYING_LEVEL'; payload: 0 | 2 | 3 | 4 }
  | { type: 'PLAY_UNDO_DAMAGE'; payload: { kind: 'exhausted' | 'consumed' | 'channeled'; amount?: number; maxLP?: number } }
  /** kanalisierter Schaden, dessen Zustand aufgehoben ist, wird zu Betäubungsschaden (GRW S. 15, 173) */
  | { type: 'PLAY_KANALISIERT_FREIGEBEN'; payload: { amount: number } }
  | {
      type: 'PLAY_HEAL_EXHAUSTED';
      payload?: {
        healAllStun?: boolean;
        stunAmount?: number;
        healAllExhaustedFocus?: boolean;
        exhaustedFocusAmount?: number;
        exhaustReduction?: number;
        removeConditions?: boolean;
      };
    }
  | { type: 'PLAY_REST_HEAL'; payload: { konAmount: number; wilAmount: number; lpHealAmount?: number; foHealAmount?: number } }
  | { type: 'PLAY_NEUER_TAG' }
  | { type: 'PLAY_RASTTAG' }
  | { type: 'PLAY_SPEND_FOCUS'; payload: { kind: 'exhausted' | 'channeled' | 'consumed'; amount: number } }
  | { type: 'PLAY_CANCEL_CHANNELED_SPELL'; payload: { id: string } }
  | { type: 'PLAY_ADD_CHANNELED_SPELL'; payload: ChanneledSpell }
  | { type: 'PLAY_UPDATE_CHANNELED_SPELL'; payload: { id: string; update: Partial<ChanneledSpell> } }
  | {
      type: 'PLAY_CAST_SPELL';
      payload: {
        exhaustedFocus?: number;
        channeledFocus?: number;
        consumedFocus?: number;
        channeledSpell?: ChanneledSpell;
      };
    }
  | { type: 'PLAY_SET_SPLITTER'; payload: number }
  /** so viele Splitterpunkte weniger, egal was im selben Augenblick sonst geschieht */
  | { type: 'PLAY_SPLITTER_AUSGEBEN'; payload: number }
  | { type: 'PLAY_ADD_CONDITION'; payload: StatusCondition }
  /** Kampfposition einnehmen: Name aus dem Paket, null = aufstehen; `id` für den Eintrag „Liegend“ */
  | { type: 'PLAY_HALTUNG'; payload: { haltung: string | null; id: string } }
  /** Atemholen (GRW S. 165): Betäubungsschaden heilen, bis zur nächsten Pause nicht noch einmal */
  | { type: 'PLAY_ATEMHOLEN'; payload: { menge: number } }
  /** Einzelne Felder des Spielzustands setzen (Zaubersperre, Widerstand, beiseitegelegte Würfel …) */
  | { type: 'PLAY_FELDER'; payload: Partial<Pick<PlayState, 'zauberGesperrtBis' | 'widerstandBonus' | 'beiseiteWuerfel' | 'wundabzugUebernommen' | 'wundabzugGetragen' | 'segenRegenerationen' | 'erweiterteProben' | 'vergiftungen' | 'krankheiten' | 'conditions' | 'umgebung' | 'beritten' | 'heilkunde' | 'alchemikaSeitRuhe' | 'tagesmali' | 'vorgemerkteBoni' | 'reservenGepluendert' | 'ueberrascht'>> }
  | { type: 'PLAY_REMOVE_CONDITION'; payload: { id: string } }
  | { type: 'PLAY_DIVINE_MERCY'; payload: { maxLP: number } }
  | { type: 'PLAY_ADD_TEMP_HP'; payload: { amount: number } }
  | { type: 'PLAY_REMOVE_TEMP_HP'; payload: { amount: number } }
  | { type: 'PLAY_SET_LP_MODIFIER'; payload: { modifier: number; newMaxLP: number } }
  | { type: 'PLAY_RESET'; payload: { maxLP: number; maxFocus: number; maxSplitter: number } }
  /** Lebenspunkte je Stufe haben sich geändert (z. B. Robust, KON): Kästchen anpassen, Schaden bleibt */
  | { type: 'PLAY_LP_ANPASSEN'; payload: { maxLP: number } }
  | { type: 'ADD_INVENTORY_ITEM'; payload: InventoryItem }
  | { type: 'REMOVE_INVENTORY_ITEM'; payload: { id: string } }
  | { type: 'UPDATE_INVENTORY_ITEM'; payload: { id: string; updates: Partial<InventoryItem> } }
  | { type: 'TOGGLE_EQUIP_ITEM'; payload: { id: string } }
  | { type: 'SET_MONEY'; payload: Partial<Money> }
  | { type: 'ERSCHAFFUNG_MODUL_SETZEN'; payload: { art: 'kultur' | 'abstammung'; modul: ErschaffungsModulZustand | null } }
  | { type: 'ERSCHAFFUNG_MODUL_EINTRAGEN'; payload: { art: 'kultur' | 'abstammung'; werte: ErschaffungsModulAngewendet; beschreibungen?: Record<string, string> } }
  | { type: 'ERSCHAFFUNG_MODUL_AUSTRAGEN'; payload: { art: 'kultur' | 'abstammung' } }
  | { type: 'BEGLEITER_HINZU'; payload: Begleiter }
  | { type: 'BEGLEITER_ENTFERNEN'; payload: { index: number } }
  | { type: 'BEGLEITER_AENDERN'; payload: { index: number; aenderung: Partial<Omit<Begleiter, 'id' | 'art'>> } }
  /** Spielzustand mehrerer Begleiter auf einmal (Rast mit dem Abenteurer, Rückgängig im Spiel), je Stelle in der Liste */
  | { type: 'BEGLEITER_ZUSTAENDE_SETZEN'; payload: { index: number; zustand: Begleiter['zustand'] }[] }
  | { type: 'RELIKT_SPEICHERN'; payload: { relikt: Relikt; inventar: InventoryItem } }
  | { type: 'RELIKT_LOESCHEN'; payload: { id: string } }
  | { type: 'REGEL_NAMEN_ABGLEICHEN'; payload: Partial<CharacterState> };

// ============================================================
// Derived / calculated values
// ============================================================

export interface DerivedStats {
  GSW: number;
  INI: number;
  LP: number;
  FO: number;
  VTD: number;
  SR: number;
  GW: number;
  KW: number;
}

export interface CreationUsage {
  attr: number;
  skill: number;
  strength: number;
  resource: number;
  language: number;
  languages: number;
  nonMagicPoints: number;
  creationMasteries: number;
  strengthLimit: number;
  resourceLimit: number;
  /** Grenzen der Erschaffung aus dem Paket */
  attrLimit: number;
  attrMin: number;
  attrMax: number;
  skillLimit: number;
  skillMax: number;
  nonMagicMin: number;
  masteryLimit: number;
  languageLimit: number;
}

// ============================================================
// Component prop types
// ============================================================

export interface AttributeRowProps {
  attrKey: string;
  total: number;
  startValue: number;
  onIncrease: () => void;
  onDecrease: () => void;
  canIncrease: boolean;
  canDecrease: boolean;
  cost: number;
  mode: AppMode;
  /** warum „Erhöhen“ gesperrt ist (Anzeige beim Überfahren mit der Maus) */
  sperrgrund?: string;
}
