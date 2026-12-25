/**
 * Werkstatt (GRW S. 125, 141–145, 179–181, 254–255): Gegenstände herstellen und fälschen, Alchemika brauen,
 * Strukturgeber fertigen (dauerhaft oder einmalig), reparieren und einschätzen, Kräuter, Zutaten und Nahrung sammeln,
 * unbelebte Objekte beschädigen. Projekte laufen als erweiterte Probe im Spielzustand. Zahlen aus regelwerk/handwerk.ts.
 */
import { anzahl } from '../../utils/worte';
import { gelernteMeisterschaften, sammelWerte } from '../../regelwerk/meisterschaftswerte';
import React, { useMemo, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import { wirkungGebraut } from '../../regelwerk/traenke';
import { Dialog, Knopf, Wahlknopf } from '../../fundament';
import { regelverstoss, useHausregeln } from '../../fundament/hausregeln';
import { useCharacter } from '../../context/CharacterContext';
import { usePlaySession } from '../../context/PlaySessionContext';
import type { ErweiterteProbe, InventoryItem } from '../../types';
import { generateId } from '../../utils/id';
import { Probe } from '../../components/play/AussenSchaden';
import { wuerfelAusdruck, zauberPatzertabelle, zauberPatzerSumme, type PatzerErgebnis } from '../../regelwerk/patzer';
import { PatzerWurf } from '../../components/play/PatzerWurf';
import type { ProbenErgebnis } from '../../regelwerk/proben';
import { zone as zoneNach } from '../../regelwerk/reisen';
import { aktiverKatalog, meisterschaftId } from '../../regelwerk/bruecke';
import { alleAusruestung, type AusruestungsItem } from '../../regelwerk/ausruestung';
import { bezahlen, geldInTelare, preisInTelare, telareText } from '../../regelwerk/geld';
import {
  alchemieRegeln, alchemikumPreis, ausruestungsHerstellung, magieschulenMitPunkten, alchemikumQualitaet, artefaktProjekt, artefaktQualitaet, artefaktRegeln, artefaktAnteile, artefaktVoraussetzungen, artefaktZeit, einschaetzenRegeln, handwerkQuelle,
  herstellRegeln, herstellMeisterschaften, imSchwerpunkt, jeSchwerpunkt, improvisiertRegeln, qualitaetsRegeln, zeitraumJeProbe, komplexitaet, kraeuterErgebnis, kraeuterRegeln, kraeuterSchwierigkeit, materialkosten, nahrungErgebnis, nahrungRegeln,
  objektRegeln, objektTreffer, objektZustand, preisMitQualitaet, projektFortschritt, qualitaetAus, verbesserungHoechstens, reparierenRegeln, einmaligPreis, strukturgeberPreis,
  artefaktMaterial, istHerausragend, istVerheerend, beschreibungAngleichen, verbesserterGegenstand, verbesserungenFuer, verfuegbarkeitMitQualitaet, zutatenRegeln, type Fortschritt, type VerbesserungsWahl,
} from '../../regelwerk/handwerk';

type Reiter = 'herstellen' | 'alchemie' | 'artefakt' | 'reparieren' | 'natur' | 'objekt';
const HANDWERKE = ['Handwerk', 'Edelhandwerk'];
/** Zähler; `name` benennt die Knöpfe für Vorlesehilfen („… verringern“/„… erhöhen“) */
const Zahl: React.FC<{ wert: number; setze: (n: number) => void; min?: number; max?: number; testid?: string; name?: string }> = ({ wert, setze, min = 0, max = 99, testid, name }) => (
  <span className="inline-flex items-center gap-1">
    <Knopf eng className="text-xs" onClick={() => setze(Math.max(min, wert - 1))} aria-label={name ? `${name} verringern` : 'weniger'}>−</Knopf>
    <span className="w-6 text-center font-bold" data-testid={testid}>{wert}</span>
    <Knopf eng className="text-xs" onClick={() => setze(Math.min(max, wert + 1))} aria-label={name ? `${name} erhöhen` : 'mehr'}>+</Knopf>
  </span>
);
const Zeile: React.FC<{ k: string; children: React.ReactNode }> = ({ k, children }) => (
  <div className="flex justify-between gap-3 text-sm"><span className="text-leise">{k}</span><span className="text-schrift text-right">{children}</span></div>
);

/** Katalogeintrag als Inventargegenstand (wie beim Kauf) */
function alsInventar(it: AusruestungsItem): InventoryItem {
  const a = it as AusruestungsItem & Record<string, unknown>;
  const last = typeof a.load === 'number' ? a.load : parseInt(String(a.load ?? ''), 10) || 0;
  return {
    id: generateId(), name: it.name, type: (it.type as InventoryItem['type']) || 'gear', category: a.category as string | undefined, quantity: 1, weight: last,
    price: (a.price as string) || '', desc: (a.desc as string) || '', equipped: false, source: (a.source as string) || 'GRW', page: typeof a.page === 'number' ? a.page : undefined,
    weaponSkill: a.skill as string | undefined, damage: a.damage as string | undefined, wgs: a.wgs as number | string | undefined, range: a.range as string | undefined,
    vtdBonus: a.vtdBonus as number | undefined, sr: a.sr as number | undefined, handicap: a.handicap as number | undefined, tickModifier: a.tickModifier as number | undefined,
    minStrength: a.minStrength as number | undefined, hardness: a.hardness as number | undefined, attributes: a.attributes as string | undefined,
  };
}

const FELD_TEXT: Record<string, string> = { schwerpunkt_bonus: 'Schwerpunkt-Bonus', last: 'Last', schaden: 'Schaden', wgs: 'WGS', sr: 'SR', behinderung: 'Behinderung', tick_zuschlag: 'Tick-Zuschlag', haerte: 'Härte' };

export const Werkstatt: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { state, dispatch, calc } = useCharacter();
  const session = usePlaySession();
  const k = aktiverKatalog();
  const inventar = state.inventory ?? [];
  const ps = state.playState;
  const projekte = (ps.erweiterteProben ?? []).filter((p) => p.projekt);
  const [reiter, setReiter] = useState<Reiter>('herstellen');
  const setzeProjekte = (neu: ErweiterteProbe[]) => {
    const andere = (ps.erweiterteProben ?? []).filter((p) => !p.projekt);
    const alle = [...andere, ...neu];
    dispatch({ type: 'PLAY_FELDER', payload: { erweiterteProben: alle.length ? alle : undefined } });
  };
  const protokoll = (title: string, description?: string) => session.logEintrag({ category: 'misc', title, description });
  /** zusätzliches Material während eines Projekts (knapp misslungen, Geschickte Rettung): wird wie beim Beginn bezahlt; false, wenn das Geld fehlt */
  const materialZahlen = (telare: number): boolean => {
    if (telare <= 0) return true;
    const geld = state.money ?? { solare: 0, lunare: 0, telare: 0 };
    const neu = bezahlen(geld, telare);
    if (!neu && regelverstoss(`Nicht genug Geld für das Material: ${telareText(telare)} nötig, ${telareText(geldInTelare(geld))} vorhanden.`)) return false;
    if (neu) dispatch({ type: 'SET_MONEY', payload: neu });
    return true;
  };
  /** true, wenn das Projekt begonnen wurde; bei fehlendem Geld bleibt die Auswahl stehen */
  const projektliste = useRef<HTMLDivElement>(null);
  const neuesProjekt = (p: Omit<ErweiterteProbe, 'id' | 'fp' | 'proben'>): boolean => {
    // Materialkosten werden beim Beginn bezahlt (GRW S. 143–144); reicht das Geld nicht, ist das ein Regelverstoß
    const m = p.projekt?.materialTelare ?? 0;
    if (m > 0) {
      const geld = state.money ?? { solare: 0, lunare: 0, telare: 0 };
      const neu = bezahlen(geld, m);
      if (!neu && regelverstoss(`Nicht genug Geld für das Material: ${telareText(m)} nötig, ${telareText(geldInTelare(geld))} vorhanden.`)) return false;
      if (neu) dispatch({ type: 'SET_MONEY', payload: neu });
    }
    setzeProjekte([...projekte, { ...p, id: generateId(), fp: 0, proben: 0 }]);
    protokoll(`Projekt begonnen: ${p.projekt?.name}`, [`gegen ${p.schwierigkeit}, ${anzahl(p.zielFp, 'Fortschrittspunkt', 'Fortschrittspunkte')}`, m > 0 ? `Material ${telareText(m)} bezahlt` : ''].filter(Boolean).join('; '));
    toast.success(`Projekt begonnen: ${p.projekt?.name ?? 'Projekt'}`);
    // das neue Projekt steht über dem Formular: am Handy sonst außer Sicht
    setTimeout(() => projektliste.current?.lastElementChild?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }), 50);
    return true;
  };

  const meisterMitSp = useMemo(() => (k ? Object.entries(state.masteries ?? {}).flatMap(([f, ms]) => ms.map((m) => ({ id: meisterschaftId(k, m.name, f, (m as { regelId?: string }).regelId), schwerpunkt: m.schwerpunkt, f }))
    .filter((x): x is { id: string; schwerpunkt: string | undefined; f: string } => !!x.id)) : []), [k, state.masteries]);
  const meisterIds = useMemo(() => meisterMitSp.map((m) => m.id), [meisterMitSp]);

  // ---------------------------------------------------------------- Herstellen
  const katalog = useMemo(() => alleAusruestung().filter((i) => i.type !== 'alchemika'), []);
  const [suche, setSuche] = useState('');
  const [vorlage, setVorlage] = useState<{ item: InventoryItem; grund: number; verf?: string; komplex?: string } | null>(null);
  const [wahl, setWahl] = useState<VerbesserungsWahl>({});
  const [faelschung, setFaelschung] = useState(false);
  const [vorhanden, setVorhanden] = useState(false);
  const [handwerk, setHandwerk] = useState('Handwerk');
  const treffer = suche.trim().length >= 2 ? [
    ...inventar.filter((i) => i.name.toLowerCase().includes(suche.toLowerCase()) && i.type !== 'alchemika').map((i) => ({ i: { ...i, id: generateId(), quantity: 1, equipped: false }, quelle: 'Inventar' })),
    ...katalog.filter((i) => i.name.toLowerCase().includes(suche.toLowerCase())).map((i) => ({ i: alsInventar(i), quelle: (i as { source?: string }).source ?? '', id: i.id })),
  ].slice(0, 8) : [];
  const waehle = (it: InventoryItem, id?: string) => {
    const h = ausruestungsHerstellung(id);
    setVorlage({ item: it, grund: preisInTelare(it.price) ?? 0, verf: h.verfuegbarkeit, komplex: h.komplexitaet });
    setWahl({}); setSuche('');
  };
  const [neg, setNeg] = useState(0);
  const impro = improvisiertRegeln();
  const [iName, setIName] = useState('');
  const [iDauer, setIDauer] = useState(0);
  const [iEg, setIEg] = useState(0);
  const [wunder, setWunder] = useState(false);
  const hausregeln = useHausregeln();
  // Schwerpunkt, in dem gearbeitet wird (Geselle, Fachmann, Meister gelten nur im Schwerpunkt, GRW S. 111–112)
  const werkSchwerpunkte = useMemo(() => [...new Set(meisterMitSp.filter((m) => m.f === handwerk && m.schwerpunkt && jeSchwerpunkt(m.id)).map((m) => m.schwerpunkt!))], [meisterMitSp, handwerk]);
  const [werkSpWahl, setWerkSp] = useState('');
  const ANDERER = 'anderer Schwerpunkt';
  const werkSp = werkSpWahl === ANDERER || werkSchwerpunkte.includes(werkSpWahl) ? werkSpWahl : werkSchwerpunkte[0] ?? '';
  const hm = herstellMeisterschaften(handwerk, imSchwerpunkt(meisterMitSp, werkSp || null));
  const { qualitaet: qPos, fehler: qFehler } = qualitaetAus(neg > 0 ? {} : wahl, undefined, vorlage?.item.weight);
  // Negative Qualität (GRW S. 142): erleichtert die Herstellung; nicht mit Verbesserungen kombinierbar
  const q = neg > 0 ? -neg : qPos;
  // Qualitätsgrenze nach Geselle/Fachmann/Meister (GRW S. 111–112), höchstens die Höchstqualität der Regel
  const qGrenze = Math.min(qualitaetsRegeln()?.hoechste ?? 0, hm?.qualitaetBis ?? 0);
  // Meisterwerk: zusätzliche Stufe, die nicht in Schwierigkeit, Material und Fortschrittspunkte eingeht
  const qErgebnis = !faelschung && q >= 0 && hm?.zusatz ? Math.min(q + hm.zusatz.stufen, hm.zusatz.bis) : q;
  const hrRoh = herstellRegeln(q, faelschung);
  const hr = hrRoh && wunder && hm?.wunderMalus ? { ...hrRoh, schwierigkeit: hrRoh.schwierigkeit + hm.wunderMalus } : hrRoh;
  const zeitraum = hm ? zeitraumJeProbe(hm.probenJeTag, wunder && !!hm.wunderMalus) : undefined;
  const preisFertig = vorlage ? preisMitQualitaet(vorlage.grund, qErgebnis) : 0;
  const material = vorlage ? materialkosten(faelschung ? vorlage.grund : preisMitQualitaet(vorlage.grund, q), vorhanden, undefined, hm?.materialTeiler) : null;
  const kx = komplexitaet(vorlage?.komplex);
  const herstellenStarten = () => {
    if (!vorlage || !hr) return;
    const verb = Object.entries(wahl).filter(([, n]) => (n ?? 0) > 0).map(([f, n]) => `${FELD_TEXT[f] ?? f} ${n}`);
    const basis = faelschung ? vorlage.item : verbesserterGegenstand(vorlage.item, wahl);
    const ergebnis: InventoryItem = { ...basis, id: generateId(), name: qErgebnis ? `${vorlage.item.name} (Qualität ${qErgebnis}${faelschung ? ', Fälschung' : ''})` : vorlage.item.name,
      price: telareText(faelschung ? vorlage.grund : preisFertig), ...(qErgebnis ? { qualitaet: faelschung ? 0 : qErgebnis, verbesserungen: verb } : {}),
      desc: [faelschung ? vorlage.item.desc : beschreibungAngleichen(vorlage.item.desc, basis, { preis: telareText(preisFertig), verfuegbarkeit: verfuegbarkeitMitQualitaet(vorlage.verf, q) }), verb.length ? `Verbesserungen: ${verb.join(', ')}` : '', faelschung ? `Fälschung: täuscht Qualität ${q} vor` : ''].filter(Boolean).join('\n') };
    const rettungL = hm?.rettung ? Math.max(hm.rettung.mindestens, hm.rettung.lunareJeQualitaet * q) : undefined;
    if (!neuesProjekt({ fertigkeit: handwerk, schwierigkeit: hr.schwierigkeit, zielFp: hr.zielFp, ...(zeitraum ? { zeitraum } : {}),
      projekt: { art: 'herstellen', qualitaet: q, name: ergebnis.name, ergebnis, ...(material !== null ? { materialTelare: material } : {}), ...(rettungL ? { rettungL } : {}), ...(werkSp ? { schwerpunkt: werkSp } : {}) } })) return;
    setVorlage(null); setWahl({}); setNeg(0); setWunder(false);
  };

  // ---------------------------------------------------------------- Alchemie
  const ar = alchemieRegeln();
  const [aWahl, setAWahl] = useState<Record<number, number>>({});
  const [arten, setArten] = useState<string[]>([]);
  const [aName, setAName] = useState('');
  const [aVorhanden, setAVorhanden] = useState(false);
  const aQ = alchemikumQualitaet(Object.entries(aWahl).map(([i, n]) => ({ index: Number(i), stufen: n })), Math.max(1, arten.length));
  const am = herstellMeisterschaften('Alchemie', meisterIds);
  const aGrenze = Math.min(qualitaetsRegeln()?.hoechste ?? 0, am?.qualitaetBis ?? 0);
  const aQErgebnis = am?.zusatz ? Math.min(aQ.qualitaet + am.zusatz.stufen, am.zusatz.bis) : aQ.qualitaet;
  const aPreis = alchemikumPreis(aQErgebnis);
  const aMaterialPreis = alchemikumPreis(aQ.qualitaet);
  const aRegeln = herstellRegeln(aQ.qualitaet);
  // gesammelte Zutaten (Reiter „Kräuter, Zutaten, Nahrung“) dieser oder höherer Qualität: Material ist vorhanden (GRW S. 143), der Satz wird verbraucht
  const aZutaten = inventar.find((i) => i.zutatenQualitaet !== undefined && i.zutatenQualitaet >= aQ.qualitaet && (i.quantity ?? 1) > 0);
  const aHatMaterial = aVorhanden || !!aZutaten;
  const aMaterial = aMaterialPreis !== null ? materialkosten(aMaterialPreis, aHatMaterial, undefined, am?.materialTeiler) : null;
  const alchemieStarten = () => {
    if (!ar || !aRegeln) return;
    const w = Object.entries(aWahl).filter(([, n]) => n > 0).map(([i, n]) => `${ar.wirkungen[Number(i)].name}${n > 1 ? ` ×${n}` : ''}`);
    const name = aName.trim() || `Alchemikum (Qualität ${aQErgebnis})`;
    // sofortige Heilung: steht danach im Heildialog als Trank im Gepäck
    const heilung = Object.entries(aWahl).reduce((n, [i, st]) => n + st * (ar.wirkungen[Number(i)].heilung_lp ?? 0), 0);
    const trankWirkung = wirkungGebraut(Object.entries(aWahl).map(([i, stufen]) => ({ wirkung: ar.wirkungen[Number(i)], stufen })));
    const ergebnis: InventoryItem = { id: generateId(), name, type: 'alchemika', quantity: 1, price: aPreis !== null ? telareText(aPreis) : '', qualitaet: aQErgebnis, ...(heilung > 0 ? { heilungLp: heilung } : {}), ...(trankWirkung ? { trankWirkung } : {}),
      desc: `Wirkung: ${w.join(', ')}\nAnwendung: ${(arten.length ? arten : [ar.arten[0]]).join(', ')}`, source: 'Eigen' };
    if (!neuesProjekt({ fertigkeit: 'Alchemie', schwierigkeit: aRegeln.schwierigkeit, zielFp: aRegeln.zielFp, ...(am ? { zeitraum: zeitraumJeProbe(am.probenJeTag) } : {}),
      projekt: { art: 'alchemie', qualitaet: aQ.qualitaet, name, ergebnis, ...(aMaterial !== null ? { materialTelare: aMaterial } : {}) } })) return;
    if (aZutaten && !aVorhanden) {
      const rest = (aZutaten.quantity ?? 1) - 1;
      dispatch(rest > 0 ? { type: 'UPDATE_INVENTORY_ITEM', payload: { id: aZutaten.id, updates: { quantity: rest } } } : { type: 'REMOVE_INVENTORY_ITEM', payload: { id: aZutaten.id } });
      protokoll(`Verbraucht: ${aZutaten.name}`);
    }
    setAWahl({}); setArten([]); setAName(''); setAVorhanden(false);
  };

  // ---------------------------------------------------------------- Artefakte
  const atr = artefaktRegeln();
  const [aArt, setAArt] = useState<'strukturgeber' | 'einmalig'>('strukturgeber');
  const [gw, setGw] = useState(0);
  const [kw, setKw] = useState(0);
  const [zauber, setZauber] = useState<string[]>([]);
  const [traeger, setTraeger] = useState<string>('');
  const [schule, setSchule] = useState('');
  const eigeneZauber = state.spellsList ?? [];
  const zGrade = zauber.map((n) => eigeneZauber.find((z) => z.name === n)?.grade ?? 0);
  const atQ = artefaktQualitaet(aArt === 'einmalig' ? 0 : gw, aArt === 'einmalig' ? 0 : kw, aArt === 'einmalig' ? zGrade.slice(0, 1) : zGrade);
  const atProjekt = artefaktProjekt(atQ.qualitaet);
  const traegerItem = inventar.find((i) => i.id === traeger);
  const atPreis = aArt === 'einmalig' ? einmaligPreis(zGrade[0] ?? 0) : strukturgeberPreis(preisInTelare(traegerItem?.price) ?? 0, atQ.qualitaet);
  const magieschulen = magieschulenMitPunkten(calc.getSkillValue);
  // Wirkungen je Magieschule, Voraussetzungen und Zeit je Probe (GRW S. 254–255)
  const atWahl = { gw: aArt === 'einmalig' ? 0 : gw, kw: aArt === 'einmalig' ? 0 : kw,
    zauber: (aArt === 'einmalig' ? zauber.slice(0, 1) : zauber).map((n) => { const z = eigeneZauber.find((x) => x.name === n); return { name: n, grad: z?.grade ?? 0, schule: z?.school ?? '' }; }) };
  const atAnteile = artefaktAnteile(atWahl);
  const atFehlt = artefaktVoraussetzungen(atWahl, state.masteries ?? {}, eigeneZauber.map((z) => z.name));
  const atZeit = artefaktZeit(aArt);
  const kostenZahl = (c: unknown) => Number(String(c ?? '').match(/\d+/)?.[0] ?? 0);
  const atFokus = aArt === 'strukturgeber' && atr ? (gw + kw) * (atr.herstellung.fokus_je_widerstandspunkt ?? 0) + atWahl.zauber.reduce((n, z) => n + kostenZahl(eigeneZauber.find((x) => x.name === z.name)?.cost), 0) : 0;
  const artefaktStarten = () => {
    if (!atProjekt || !atr || atQ.qualitaet < atr.qMin) return;
    if (atFehlt.length && regelverstoss(`Voraussetzung fehlt: ${atFehlt[0]}`)) return;
    const zz = (aArt === 'einmalig' ? zauber.slice(0, 1) : zauber).map((n) => {
      const sp = eigeneZauber.find((z) => z.name === n); const id = k?.nachTyp('zauber').find((e) => e.name === n)?.id ?? n;
      return { id, grad: sp?.grade ?? 0 };
    });
    const name = aArt === 'einmalig' ? `${atr.namen.einmalig}: ${zauber[0] ?? ''}` : `${traegerItem?.name ?? 'Strukturgeber'} (Strukturgeber ${atQ.qualitaet})`;
    // Strukturgeber: der Träger behält seine Werte (Rüstung, Waffe …) und wird zum Artefakt
    const traegerWerte: Partial<InventoryItem> = aArt === 'strukturgeber' && traegerItem
      ? (({ id: _i, equipped: _e, quantity: _q, desc: _d, price: _p, ...rest }) => rest)(traegerItem) : {};
    const ergebnis: InventoryItem = { id: generateId(), type: 'gear', category: 'Magischer Gegenstand', ...traegerWerte, name, quantity: 1, price: atPreis !== null ? telareText(atPreis) : '', source: 'Eigen',
      artefakt: { art: aArt, qualitaet: atQ.qualitaet, ...(aArt === 'strukturgeber' && gw ? { gw } : {}), ...(aArt === 'strukturgeber' && kw ? { kw } : {}), ...(zz.length ? { zauber: zz } : {}) },
      desc: [gw && aArt === 'strukturgeber' ? `Geistiger Widerstand +${gw}` : '', kw && aArt === 'strukturgeber' ? `Körperlicher Widerstand +${kw}` : '', zz.length ? `Zauber: ${zauber.join(', ')} (auslösen mit ${atr.ausloesen})` : '',
        aArt === 'strukturgeber' ? traegerItem?.desc ?? '' : ''].filter(Boolean).join('\n') };
    if (!neuesProjekt({ fertigkeit: atAnteile[0]?.fertigkeiten.find((f) => magieschulen.includes(f)) ?? (schule || magieschulen[0] || ''), schwierigkeit: atProjekt.schwierigkeit, zielFp: atProjekt.zielFp,
      ...(atZeit ? { zeitraum: atZeit } : {}),
      projekt: { art: 'artefakt', qualitaet: atQ.qualitaet, name, ergebnis, ...(atPreis !== null ? { materialTelare: artefaktMaterial(atPreis) } : {}),
        ...(atAnteile.length > 1 ? { anteile: atAnteile } : {}), ...(atFokus ? { fokusJeProbe: atFokus } : {}) } })) return;
    setGw(0); setKw(0); setZauber([]);
    // Strukturgeber: der Trägergegenstand geht im Artefakt auf
    if (aArt === 'strukturgeber' && traegerItem) dispatch({ type: 'REMOVE_INVENTORY_ITEM', payload: { id: traegerItem.id } });
  };

  // ---------------------------------------------------------------- Reparieren und Einschätzen
  const beschaedigt = inventar.filter((i) => i.beschaedigung && !i.irreparabel);
  const [repId, setRepId] = useState<string>('');
  const [repWerk, setRepWerk] = useState('Handwerk');
  const [repErg, setRepErg] = useState<ProbenErgebnis | null>(null);
  const repItem = inventar.find((i) => i.id === repId);
  const rr = reparierenRegeln(repItem?.qualitaet ?? 0);
  const repariert = (it: InventoryItem, text: string) => {
    dispatch({ type: 'UPDATE_INVENTORY_ITEM', payload: { id: it.id, updates: { beschaedigung: undefined } } });
    protokoll(`Repariert: ${it.name}`, text); setRepErg(null);
  };
  /** verheerend: der Gegenstand ist nicht mehr zu reparieren (GRW S. 144) */
  const irreparabel = (it: InventoryItem) => {
    dispatch({ type: 'UPDATE_INVENTORY_ITEM', payload: { id: it.id, updates: { beschaedigung: 'demoliert', irreparabel: true } } });
    protokoll(`Irreparabel beschädigt: ${it.name}`, `verheerende Reparatur (${handwerkQuelle('reparieren')})`); setRepErg(null); setRepId('');
  };
  const [schaetzQ, setSchaetzQ] = useState(0);
  const [schaetzMit, setSchaetzMit] = useState('');
  const [schaetzErg, setSchaetzErg] = useState<ProbenErgebnis | null>(null);
  const er = einschaetzenRegeln(schaetzQ);

  // ---------------------------------------------------------------- Sammeln
  // auf einer Reise ersetzt die Versorgung der Zone die Grundschwierigkeit (GRW S. 153)
  const reiseZone = zoneNach(ps.umgebung?.zone);
  const versorgung = reiseZone?.versorgung ?? null;
  const kr = kraeuterRegeln(undefined, versorgung);
  const [kWahl, setKWahl] = useState<{ index: number; grad: number }[]>([]);
  const [kErg, setKErg] = useState<ProbenErgebnis | null>(null);
  const kS = kraeuterSchwierigkeit(kWahl, undefined, versorgung);
  // Meisterschaften des Sammlers (Naturkunde): Dauer je Probe, Haltbarkeit, Wirkung, Qualität der Zutaten
  const gelernt = gelernteMeisterschaften(state);
  const sw = sammelWerte(gelernt, kr?.fertigkeit ?? '');
  const kRoh = kErg ? kraeuterErgebnis(kErg) : null;
  const kE = kRoh ? { ...kRoh, tage: kRoh.tage * sw.haltbarFaktor } : null;
  const stunden = (n: number) => { const h = sw.stunden ?? n; return `${h} ${h === 1 ? 'Stunde' : 'Stunden'}`; };
  const [zQ, setZQ] = useState(1);
  const zr = zutatenRegeln(zQ, undefined, versorgung, sw.qualitaetTeiler);
  const nr = nahrungRegeln(undefined, versorgung);
  const [nErg, setNErg] = useState<ProbenErgebnis | null>(null);
  const nE = nErg ? nahrungErgebnis(nErg) : null;
  const insInventar = (it: Omit<InventoryItem, 'id'>) => { dispatch({ type: 'ADD_INVENTORY_ITEM', payload: { ...it, id: generateId() } }); protokoll(`Gesammelt: ${it.name}`, it.desc); };

  // ---------------------------------------------------------------- Objekt
  const or = objektRegeln();
  const [oLast, setOLast] = useState(8);
  const [oHaerte, setOHaerte] = useState(3);
  const [oName, setOName] = useState('Einfache Tür');
  const [oSchaden, setOSchaden] = useState(0);
  const [oTreffer, setOTreffer] = useState('');
  const oZ = objektZustand(oLast, oHaerte, oSchaden);
  const waffen = inventar.filter((i) => i.type === 'weapon' && i.damage);

  return (
    <Dialog titel="Werkstatt" untertitel="Herstellen, Reparieren, Sammeln (GRW S. 125, 141–145, 179–181, 254–255)" onSchliessen={onClose} breite="breit">
      <div className="flex flex-wrap gap-1 mb-3">
        {([['herstellen', 'Herstellen'], ['alchemie', 'Alchemie'], ['artefakt', artefaktRegeln()?.namen.strukturgeber ?? 'Artefakte'], ['reparieren', 'Reparieren & Einschätzen'], ['natur', 'Kräuter, Zutaten, Nahrung'], ['objekt', 'Tür, Truhe, Mauer']] as [Reiter, string][]).map(([id, t]) => (
          <Wahlknopf key={id} gewaehlt={reiter === id} className="text-xs" data-testid={`werkstatt-${id}`} onClick={() => setReiter(id)}>{t}</Wahlknopf>
        ))}
      </div>

      {projekte.length > 0 && ['herstellen', 'alchemie', 'artefakt', 'natur'].includes(reiter) && (
        <div ref={projektliste} className="space-y-2 mb-4" data-testid="projekte">
          {projekte.map((p) => <ProjektKarte key={p.id} p={p} alle={projekte} setze={setzeProjekte} protokoll={protokoll}
            fertig={(it) => dispatch({ type: 'ADD_INVENTORY_ITEM', payload: { ...it, id: generateId() } })}
            fokus={(n) => dispatch({ type: 'PLAY_SPEND_FOCUS', payload: { kind: 'exhausted', amount: n } })} zahlen={(l) => materialZahlen(l * 100)} />)}
        </div>
      )}

      {reiter === 'herstellen' && (
        <div className="space-y-3 text-sm">
          {!vorlage ? (
            <div className="space-y-1">
              <input value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Gegenstand suchen (Katalog oder Inventar)" data-testid="werkstatt-suche"
                className="w-full bg-flaeche border border-rahmen rounded-knopf px-2 py-1 text-schrift" />
              {treffer.map((t, i) => (
                <Knopf key={i} eng className="w-full text-xs justify-start" data-testid="werkstatt-treffer" onClick={() => waehle(t.i, (t as { id?: string }).id)}>
                  {t.i.name} <span className="text-leise ml-1">{t.i.category ? `${t.i.category} · ` : ''}{t.quelle}{t.i.price ? ` · ${t.i.price}` : ''}</span>
                </Knopf>
              ))}
              {impro && (
                <div className="rounded-knopf border border-rahmen p-2 space-y-1 text-xs" data-testid="improvisieren" title={impro.quelle}>
                  <div className="font-bold">Improvisieren ({impro.quelle})</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input value={iName} onChange={(e) => setIName(e.target.value)} placeholder="Gegenstand (z. B. aus dem Katalog)" data-testid="impro-name"
                      className="bg-flaeche border border-rahmen rounded-knopf px-2 py-0.5 text-schrift" />
                    {impro.dauer.map((d, i) => <Wahlknopf key={d.name} gewaehlt={iDauer === i} className="text-xs" onClick={() => setIDauer(i)}>{d.name} ({d.minuten} Min.)</Wahlknopf>)}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Knopf eng className="text-xs" data-testid="impro-probe" onClick={() => session.openFolgeprobe(handwerk, impro.schwierigkeit)}>{handwerk} gegen {impro.schwierigkeit}</Knopf>
                    <span>EG der gelungenen Probe</span><Zahl wert={iEg} setze={setIEg} testid="impro-eg" name="EG" />
                    <Knopf eng className="text-xs" data-testid="impro-eintragen" disabled={!iName.trim()} onClick={() => {
                      const einsaetze = 1 + iEg * impro.einsaetze_je_eg;
                      dispatch({ type: 'ADD_INVENTORY_ITEM', payload: { id: generateId(), name: `${iName.trim()} (improvisiert)`, type: 'gear', quantity: 1, qualitaet: impro.qualitaet, source: 'Eigen',
                        desc: `Qualität ${impro.qualitaet}: Malus ${impro.malus} auf Proben mit dem Gegenstand; Haltbarkeit gegen Zerstörung geteilt durch ${impro.haltbarkeit_teiler}; ${einsaetze} ${einsaetze > 1 ? 'Einsätze' : 'Einsatz'}, danach unbrauchbar (${impro.quelle}).` } });
                      protokoll(`Improvisiert: ${iName.trim()}`, `${impro.dauer[iDauer]?.minuten} Minuten, ${anzahl(einsaetze, 'Einsatz', 'Einsätze')}`); setIName(''); setIEg(0);
                    }}>eintragen</Knopf>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between"><b>{vorlage.item.name}</b><Knopf eng className="text-xs" onClick={() => setVorlage(null)}>anderer Gegenstand</Knopf></div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span title={`Negative Qualität (${handwerkQuelle('qualitaet')}): Gegenteil der Verbesserungen, erleichtert die Herstellung, nicht mit Verbesserungen kombinierbar`}>Negative Qualität</span>
                <Zahl wert={neg} setze={setNeg} testid="neg-qualitaet" name="Negative Qualität" />
              </div>
              {neg === 0 && <div className="space-y-1">
                {verbesserungenFuer(vorlage.item.type).map((v) => (
                  <div key={v.feld} className="flex items-center justify-between gap-2">
                    <span className="text-xs">{v.name} <span className="text-leise">({v.kosten} je Stufe)</span></span>
                    <Zahl wert={wahl[v.feld] ?? 0} setze={(n) => setWahl({ ...wahl, [v.feld]: n })} max={verbesserungHoechstens(v, vorlage.item.weight) ?? 9} testid={`verb-${v.feld}`} name={v.name} />
                  </div>
                ))}
              </div>}
              <div className="flex flex-wrap gap-3 text-xs">
                <label className="flex items-center gap-1"><input type="checkbox" checked={faelschung} onChange={(e) => setFaelschung(e.target.checked)} /> Fälschung (täuscht die Qualität nur vor)</label>
                <label className="flex items-center gap-1"><input type="checkbox" checked={vorhanden} onChange={(e) => setVorhanden(e.target.checked)} /> Material vorhanden</label>
                <span className="flex items-center gap-1">Fertigkeit {HANDWERKE.map((h) => <Wahlknopf key={h} gewaehlt={handwerk === h} className="text-xs" onClick={() => setHandwerk(h)}>{h}</Wahlknopf>)}</span>
                {werkSchwerpunkte.length > 0 && (
                  <label className="flex items-center gap-1">Schwerpunkt
                    <select className="bg-erhoeht border border-rahmen rounded-knopf px-1 text-xs" value={werkSp} onChange={(e) => setWerkSp(e.target.value)} data-testid="werkstatt-schwerpunkt">
                      {werkSchwerpunkte.map((v) => <option key={v} value={v}>{v}</option>)}
                      <option value={ANDERER}>anderer Schwerpunkt</option>
                    </select>
                  </label>
                )}
                {hm?.wunderMalus && <label className="flex items-center gap-1" title={hm.wunderarbeiter ?? ''}><input type="checkbox" checked={wunder} onChange={(e) => setWunder(e.target.checked)} data-testid="zeit-halbieren" /> {hm.wunderarbeiter}: −{hm.wunderMalus}, halbe Zeit</label>}
              </div>
              <div className="rounded-knopf border border-rahmen p-2 space-y-0.5" data-testid="herstellen-werte">
                <Zeile k="Gegenstandsqualität">{q}{qErgebnis !== q ? ` (fertig ${qErgebnis} durch ${hm?.zusatz?.name})` : ''} · höchstens {qGrenze}{hm?.qualitaetQuelle ? ` (${hm.qualitaetQuelle}${werkSp && werkSp !== ANDERER ? `, ${werkSp}` : ''})` : ' (ohne Geselle)'}</Zeile>
                {hr && <Zeile k="Probe">{handwerk} gegen {hr.schwierigkeit}, {anzahl(hr.zielFp, 'Fortschrittspunkt', 'Fortschrittspunkte')}{zeitraum ? `, je Probe ${zeitraum}` : ''}</Zeile>}
                <Zeile k="Preis des fertigen Gegenstands">{telareText(faelschung ? vorlage.grund : preisFertig)}</Zeile>
                {material !== null && <Zeile k="Materialkosten (beim Beginn bezahlt)">{telareText(material)}{hm?.sparfuchs && !vorhanden ? ` (${hm.sparfuchs})` : ''}</Zeile>}
                {vorlage.verf && <Zeile k="Verfügbarkeit beim Kauf">{verfuegbarkeitMitQualitaet(vorlage.verf, faelschung ? 0 : q)}</Zeile>}
                {kx && <Zeile k="Komplexität">{kx.name}{kx.meisterschaft ? `: Meisterschaft ${kx.meisterschaft} im passenden Schwerpunkt` : kx.anleitung ? ': Anleitung nötig' : ''}</Zeile>}
                {[...qFehler, ...(q > qGrenze ? [`Qualität höchstens ${qGrenze}${hm?.qualitaetQuelle ? ` mit ${hm.qualitaetQuelle}` : ' ohne Meisterschaft Geselle'} (im passenden Schwerpunkt)${hausregeln ? ' – Hausregel' : ''}`] : [])].map((f) => <div key={f} className="text-xs text-schrift border border-schaden rounded-knopf px-2">{f}</div>)}
                <div className="text-xs text-leise">{handwerkQuelle('herstellen')}; Qualität und Verbesserungen {handwerkQuelle('qualitaet')}</div>
              </div>
              <Knopf art="primaer" data-testid="herstellen-start" disabled={(q > qGrenze && !hausregeln) || qFehler.length > 0} onClick={herstellenStarten}>Projekt beginnen</Knopf>
            </>
          )}
        </div>
      )}

      {reiter === 'alchemie' && ar && (
        <div className="space-y-3 text-sm">
          <div className="space-y-1">
            {ar.wirkungen.map((w, i) => (
              <div key={i} className="flex items-center justify-between gap-2">
                <span className="text-xs">{w.name} <span className="text-leise">({w.kosten})</span></span>
                <Zahl wert={aWahl[i] ?? 0} max={w.hoechstens} setze={(n) => setAWahl({ ...aWahl, [i]: n })} testid={`alch-${i}`} name={w.name} />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1 text-xs">Anwendung:
            {ar.arten.map((a) => <Wahlknopf key={a} gewaehlt={arten.includes(a)} className="text-xs" onClick={() => setArten(arten.includes(a) ? arten.filter((x) => x !== a) : [...arten, a])}>{a}</Wahlknopf>)}
          </div>
          <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={aVorhanden} onChange={(e) => setAVorhanden(e.target.checked)} data-testid="alchemie-vorhanden" /> Material vorhanden</label>
          <input value={aName} onChange={(e) => setAName(e.target.value)} placeholder="Name des Alchemikums" className="w-full bg-flaeche border border-rahmen rounded-knopf px-2 py-1 text-schrift" />
          <div className="rounded-knopf border border-rahmen p-2 space-y-0.5" data-testid="alchemie-werte">
            <Zeile k="Qualität">{aQ.qualitaet}{aQErgebnis !== aQ.qualitaet ? ` (fertig ${aQErgebnis} durch ${am?.zusatz?.name})` : ''} · höchstens {aGrenze}{am?.qualitaetQuelle ? ` (${am.qualitaetQuelle})` : ' (ohne Geselle)'}</Zeile>
            {aRegeln && <Zeile k="Probe">Alchemie gegen {aRegeln.schwierigkeit}, {anzahl(aRegeln.zielFp, 'Fortschrittspunkt', 'Fortschrittspunkte')}{am ? `, je Probe ${zeitraumJeProbe(am.probenJeTag)}` : ''}</Zeile>}
            {aPreis !== null && <Zeile k="Preis / Material">{telareText(aPreis)} / {telareText(aMaterial ?? 0)}{aHatMaterial ? ` (${aZutaten && !aVorhanden ? aZutaten.name : 'Material vorhanden'})` : am?.sparfuchs ? ` (${am.sparfuchs})` : ''}</Zeile>}
            {[...aQ.fehler, ...(aQ.qualitaet > aGrenze ? [`Qualität höchstens ${aGrenze}${am?.qualitaetQuelle ? ` mit ${am.qualitaetQuelle}` : ' ohne Meisterschaft Geselle'}${hausregeln ? ' – Hausregel' : ''}`] : [])].map((f) => <div key={f} className="text-xs border border-schaden rounded-knopf px-2">{f}</div>)}
            <div className="text-xs text-leise">{handwerkQuelle('alchemika')}</div>
          </div>
          <Knopf art="primaer" data-testid="alchemie-start" disabled={aQ.fehler.length > 0 || (aQ.qualitaet > aGrenze && !hausregeln) || !Object.values(aWahl).some((n) => n > 0)} onClick={alchemieStarten}>Projekt beginnen</Knopf>
        </div>
      )}

      {reiter === 'artefakt' && atr && (
        <div className="space-y-3 text-sm">
          <div className="flex gap-1">
            <Wahlknopf gewaehlt={aArt === 'strukturgeber'} className="text-xs" onClick={() => setAArt('strukturgeber')}>{atr.namen.strukturgeber}</Wahlknopf>
            <Wahlknopf gewaehlt={aArt === 'einmalig'} className="text-xs" data-testid="art-einmalig" onClick={() => setAArt('einmalig')}>{atr.namen.einmalig}</Wahlknopf>
          </div>
          {aArt === 'strukturgeber' && (
            <>
              <label className="flex items-center gap-2 text-xs">Gegenstand
                <select value={traeger} onChange={(e) => setTraeger(e.target.value)} className="bg-flaeche border border-rahmen rounded-knopf px-1 py-0.5 text-schrift">
                  <option value="">– wählen –</option>
                  {inventar.filter((i) => !i.artefakt).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                </select>
              </label>
              <div className="flex items-center justify-between text-xs">{atr.wirkungen.find((w) => w.art === 'gw')?.name}<Zahl wert={gw} setze={setGw} max={atr.wirkungen.find((w) => w.art === 'gw')?.hoechstens} testid="art-gw" name="Geistiger Widerstand" /></div>
              <div className="flex items-center justify-between text-xs">{atr.wirkungen.find((w) => w.art === 'kw')?.name}<Zahl wert={kw} setze={setKw} max={atr.wirkungen.find((w) => w.art === 'kw')?.hoechstens} name="Körperlicher Widerstand" /></div>
            </>
          )}
          <div className="flex flex-wrap items-center gap-1 text-xs">Zauberverankerung ({aArt === 'einmalig' ? 'ein Zauber' : 'beliebig viele'}):
            {eigeneZauber.map((z) => (
              <Wahlknopf key={z.name} gewaehlt={zauber.includes(z.name)} className="text-xs" data-testid="art-zauber"
                onClick={() => setZauber(zauber.includes(z.name) ? zauber.filter((x) => x !== z.name) : aArt === 'einmalig' ? [z.name] : [...zauber, z.name])}>
                {z.name} ({z.grade})
              </Wahlknopf>
            ))}
            {eigeneZauber.length === 0 && <span className="text-leise">Du kennst keine Zauber.</span>}
          </div>
          <label className="flex items-center gap-2 text-xs">Magieschule
            <select value={schule} onChange={(e) => setSchule(e.target.value)} className="bg-flaeche border border-rahmen rounded-knopf px-1 py-0.5 text-schrift">
              {magieschulen.map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
          <div className="rounded-knopf border border-rahmen p-2 space-y-0.5" data-testid="artefakt-werte">
            <Zeile k="Artefaktqualität">{atQ.qualitaet} ({atr.qMin}–{atr.qMax})</Zeile>
            {atProjekt && <Zeile k="Probe">Magieschule gegen {atProjekt.schwierigkeit}, {anzahl(atProjekt.zielFp, 'Fortschrittspunkt', 'Fortschrittspunkte')}</Zeile>}
            {atPreis !== null && <Zeile k="Preis">{telareText(atPreis)}</Zeile>}
            {aArt === 'strukturgeber' && <Zeile k="Fokus je Probe">{atFokus} ({(gw + kw) * (atr.herstellung.fokus_je_widerstandspunkt ?? 0)} für den Widerstand{zauber.length ? ' + Kosten der Zauber, kanalisierte nur erschöpft' : ''})</Zeile>}
            {atZeit && <Zeile k="Zeit je Probe">{atZeit}</Zeile>}
            {atAnteile.length > 1 && <Zeile k="Fortschritt je Schule">{atAnteile.map((a) => `${a.fp} FP ${a.fertigkeiten.join(' oder ')} (${a.text})`).join(' · ')}</Zeile>}
            {atFehlt.map((f) => <div key={f} className="text-xs border border-schaden rounded-knopf px-2" data-testid="artefakt-voraussetzung">Voraussetzung fehlt – {f}</div>)}
            {atQ.fehler.map((f) => <div key={f} className="text-xs border border-schaden rounded-knopf px-2">{f}</div>)}
            <div className="text-xs text-leise">{handwerkQuelle('artefakte')}; Voraussetzungen: {atr.wirkungen.filter((w) => w.art !== 'zauber' || zGrade.includes(w.grad!)).filter((w) => (w.art === 'gw' && gw) || (w.art === 'kw' && kw) || w.art === 'zauber').map((w) => w.voraussetzung).filter((x, i, a) => a.indexOf(x) === i).join('; ') || '–'}</div>
          </div>
          <Knopf art="primaer" data-testid="artefakt-start" disabled={atQ.fehler.length > 0 || atQ.qualitaet < atr.qMin || (aArt === 'strukturgeber' && !traeger)} onClick={artefaktStarten}>Projekt beginnen</Knopf>
        </div>
      )}

      {reiter === 'reparieren' && (
        <div className="space-y-4 text-sm">
          <section className="space-y-2">
            <h4 className="font-bold">Reparieren</h4>
            {beschaedigt.length === 0 ? <p className="text-xs text-leise">Kein beschädigter Gegenstand im Inventar.</p> : (
              <>
                <div className="flex flex-wrap gap-1">
                  {beschaedigt.map((i) => <Wahlknopf key={i.id} gewaehlt={repId === i.id} className="text-xs" data-testid="rep-wahl" onClick={() => { setRepId(i.id); setRepErg(null); }}>{i.name} ({i.beschaedigung})</Wahlknopf>)}
                </div>
                <span className="flex items-center gap-1 text-xs">Fertigkeit {HANDWERKE.map((h) => <Wahlknopf key={h} gewaehlt={repWerk === h} className="text-xs" onClick={() => setRepWerk(h)}>{h}</Wahlknopf>)}</span>
                {repItem && rr && (
                  <>
                    <Probe key={repItem.id} fertigkeit={repWerk} schwierigkeit={rr.schwierigkeit} onErgebnis={setRepErg} testid="rep-probe" />
                    {repErg && (repErg.gelungen
                      ? (() => { const st = rr.herausragendHalb && istHerausragend(repErg) ? rr.stunden / 2 : rr.stunden; return (
                        <Knopf eng data-testid="rep-fertig" onClick={() => repariert(repItem, `${st} ${st === 1 ? 'Stunde' : 'Stunden'} (${handwerkQuelle('reparieren')})`)}>Repariert ({st} {st === 1 ? 'Stunde' : 'Stunden'})</Knopf>); })()
                      : rr.verheerendZerstoert && istVerheerend(repErg)
                        ? <Knopf eng art="gefahr" data-testid="rep-zerstoert" onClick={() => irreparabel(repItem)}>Verheerend: irreparabel beschädigt</Knopf>
                      : repErg.eg === 0
                        ? <Knopf eng data-testid="rep-fertig" onClick={() => repariert(repItem, `${rr.stunden + rr.knappStunden} Stunden`)}>{rr.knappStunden} Stunden mehr: repariert</Knopf>
                        : <span className="text-xs text-leise">Nicht repariert.</span>)}
                  </>
                )}
              </>
            )}
          </section>
          <section className="space-y-2">
            <h4 className="font-bold">Einschätzen</h4>
            <div className="flex items-center gap-2 text-xs">Vorgetäuschte Qualität einer Fälschung <Zahl wert={schaetzQ} setze={setSchaetzQ} name="Vorgetäuschte Qualität" /></div>
            {er && (() => {
              // wahlweise Straßenkunde oder eine Handwerksfertigkeit mit anderen Attributen (GRW S. 145)
              const arten = [{ f: er.fertigkeit, wert: undefined as number | undefined, titel: er.fertigkeit }, ...(er.attribute.length ? [...HANDWERKE, 'Alchemie'].map((h) => ({ f: h,
                wert: calc.getAttackValue(h, er.attribute), titel: `${h} mit ${er.attribute.map((a) => (a === 'STA' ? 'STÄ' : a)).join(' + ')}` })) : [])];
              const w = arten.find((x) => x.f === schaetzMit) ?? arten[0];
              return (
                <>
                  <div className="flex flex-wrap gap-1">{arten.map((x) => <Wahlknopf key={x.f} gewaehlt={w.f === x.f} className="text-xs" data-testid={`schaetz-mit-${x.f}`} onClick={() => { setSchaetzMit(x.f); setSchaetzErg(null); }}>{x.titel}</Wahlknopf>)}</div>
                  <Probe key={`s${schaetzQ}${w.f}`} fertigkeit={w.f} schwierigkeit={er.schwierigkeit} onErgebnis={setSchaetzErg} testid="schaetz-probe" {...(w.wert !== undefined ? { wert: w.wert, titel: w.titel } : {})} />
                </>
              );
            })()}
            {schaetzErg && <div className="text-xs" data-testid="schaetz-ergebnis">{schaetzErg.gelungen ? (istHerausragend(schaetzErg) ? 'Qualität und alle Auswirkungen genau erkannt.' : 'Qualität erkannt, grobe Ahnung der Auswirkungen.') : istVerheerend(schaetzErg) ? 'Völlig falsch: du hältst die Qualität für genau das Gegenteil.' : 'Keine Ahnung.'} ({handwerkQuelle('einschaetzen')})</div>}
          </section>
        </div>
      )}

      {reiter === 'natur' && (
        <div className="space-y-4 text-sm">
          {reiseZone && <p className="text-xs text-leise m-0" data-testid="sammeln-zone">Unterwegs in der Zone „{reiseZone.name}“: Die Versorgung ({reiseZone.versorgung}) ersetzt die Grundschwierigkeit.</p>}
          {kr && (
            <section className="space-y-2">
              <h4 className="font-bold">Kräuter suchen</h4>
              <div className="flex flex-wrap gap-1">
                {kr.wirkungen.map((w, i) => {
                  const an = kWahl.find((x) => x.index === i);
                  return (
                    <Wahlknopf key={i} gewaehlt={!!an} className="text-xs" data-testid="kraut-wirkung"
                      onClick={() => setKWahl(an ? kWahl.filter((x) => x.index !== i) : kWahl.length < kr.hoechstens ? [...kWahl, { index: i, grad: 1 }] : kWahl)}>
                      {w.name} (+{w.zuschlag})
                    </Wahlknopf>
                  );
                })}
              </div>
              {kWahl.filter((x) => kr.wirkungen[x.index].je_grad).map((x) => (
                <div key={x.index} className="flex items-center gap-2 text-xs">Grad für {kr.wirkungen[x.index].name}:
                  <Zahl wert={x.grad} min={1} setze={(n) => setKWahl(kWahl.map((y) => (y.index === x.index ? { ...y, grad: n } : y)))} name={`Grad ${kr.wirkungen[x.index].name}`} /></div>
              ))}
              {kWahl.length > 0 && kS !== null && <Probe key={kS} fertigkeit={kr.fertigkeit} schwierigkeit={kS} onErgebnis={setKErg} testid="kraut-probe" />}
              {kE && (kE.anwendungen > 0 ? (
                <div className="flex items-center gap-2 text-xs" data-testid="kraut-ergebnis">
                  {anzahl(kE.anwendungen, 'Anwendung', 'Anwendungen')}, wirksam {anzahl(kE.tage, 'Tag', 'Tage')}{sw.wirkungProzent ? `, Wirkung um ${sw.wirkungProzent} % erhöht` : ''}{kE.gegenteil ? ' – die Pflanze hat in Wahrheit die gegenteilige Wirkung' : ''}
                  <Knopf eng className="text-xs" data-testid="kraut-inventar" onClick={() => { insInventar({ name: `Kräuter: ${kWahl.map((x) => kr.wirkungen[x.index].name).join(' / ')}`, type: 'alchemika', quantity: kE.anwendungen, desc: `wirksam ${kE.tage} Tag(e)${sw.wirkungProzent ? `, Wirkung um ${sw.wirkungProzent} % erhöht` : ''} (${handwerkQuelle('kraeuter')})`, source: 'Eigen' }); setKErg(null); }}>Ins Inventar</Knopf>
                </div>) : <div className="text-xs text-leise">Nichts gefunden.</div>)}
              <div className="text-xs text-leise">{kr.fertigkeit}, je Probe {stunden(kr.stunden)} ({handwerkQuelle('kraeuter')}){sw.quellen.length ? <span data-testid="sammeln-meisterschaften"> – mit {sw.quellen.join(', ')}</span> : null}</div>
            </section>
          )}
          {zr && (
            <section className="space-y-2">
              <h4 className="font-bold">Zutaten sammeln</h4>
              <div className="flex items-center gap-2 text-xs">Qualität des Alchemikums <Zahl wert={zQ} min={1} setze={setZQ} name="Qualität" /> · {zr.fertigkeit} gegen {zr.schwierigkeit}, {anzahl(zr.zielFp, 'Fortschrittspunkt', 'Fortschrittspunkte')}, je Probe {stunden(zr.stunden)}</div>
              <Knopf eng className="text-xs" data-testid="zutaten-start" onClick={() => neuesProjekt({ fertigkeit: zr.fertigkeit, schwierigkeit: zr.schwierigkeit, zielFp: zr.zielFp, zeitraum: stunden(zr.stunden),
                projekt: { art: 'zutaten', qualitaet: zQ, name: `Zutaten (Qualität ${zQ})`, ergebnis: { id: '', name: `Zutaten für ein Alchemikum der Qualität ${zQ}`, type: 'alchemika', quantity: 1, source: 'Eigen', zutatenQualitaet: zQ } } })}>
                Sammeln beginnen
              </Knopf>
            </section>
          )}
          {nr && (
            <section className="space-y-2">
              <h4 className="font-bold">Nahrungssuche</h4>
              <Probe fertigkeit={nr.fertigkeit} schwierigkeit={nr.schwierigkeit} onErgebnis={setNErg} testid="nahrung-probe" />
              {nE && (nE.rationen > 0 ? (
                <div className="flex items-center gap-2 text-xs" data-testid="nahrung-ergebnis">
                  {anzahl(nE.rationen, 'Tagesration', 'Tagesrationen')}, haltbar {anzahl(nE.haltbarTage, 'Tag', 'Tage')}{nE.heilung ? `, nächtliche Heilung +${nE.heilung}` : ''}{nErg && !nErg.gelungen ? ' – Werkzeug oder Ausrüstung leicht beschädigt' : ''}
                  <Knopf eng className="text-xs" onClick={() => { insInventar({ name: 'Halbe Tagesration (gesammelt)', type: 'gear', quantity: Math.round(nE.rationen * 2), desc: `haltbar ${nE.haltbarTage} Tag(e)`, source: 'Eigen' }); setNErg(null); }}>Ins Inventar</Knopf>
                </div>) : <div className="text-xs text-leise">{nE.gefahr ? 'Nichts gefunden – und in Gefahr geraten.' : 'Nichts gefunden.'}</div>)}
            </section>
          )}
        </div>
      )}

      {reiter === 'objekt' && or && (
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-1">
            {or.beispiele.map((b) => <Wahlknopf key={b.name} gewaehlt={oName === b.name} className="text-xs" onClick={() => { setOName(b.name); setOLast(b.last); setOHaerte(b.haerte); setOSchaden(0); }}>{b.name}{b.je_2qm ? ' (2 m²)' : ''}</Wahlknopf>)}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span>Last <Zahl wert={oLast} setze={(n) => { setOLast(n); setOName(''); }} name="Last" /></span>
            <span>Härte <Zahl wert={oHaerte} setze={(n) => { setOHaerte(n); setOName(''); }} name="Härte" /></span>
            <select value="" onChange={(e) => { const m = or.materialien.find((x) => x.name === e.target.value); if (m) { setOHaerte(m.haerte); setOName(''); } }} className="bg-flaeche border border-rahmen rounded-knopf px-1 py-0.5 text-schrift">
              <option value="">Härte nach Material …</option>
              {or.materialien.map((m) => <option key={m.name} value={m.name}>{m.name} ({m.haerte})</option>)}
            </select>
          </div>
          {oZ && (
            <div className="rounded-knopf border border-rahmen p-2 space-y-0.5" data-testid="objekt-zustand">
              <Zeile k="Haltbarkeit je Stufe">{oZ.haltbarkeit}</Zeile>
              <Zeile k="Erlittener Schaden">{oSchaden}</Zeile>
              <Zeile k="Zustand">{oZ.zerstoert ? 'zerstört' : `${oZ.stufe} (noch ${oZ.rest} in dieser Stufe)${oZ.stufe === or.stufen[1] ? `, Malus ${or.malus} auf Proben mit dem Gegenstand` : ''}`}</Zeile>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span>Schaden</span>
            <input type="number" value={oTreffer} onChange={(e) => setOTreffer(e.target.value)} data-testid="objekt-schaden" className="w-16 bg-flaeche border border-rahmen rounded-knopf px-2 py-0.5 text-schrift" />
            {waffen.map((w) => <Knopf key={w.id} eng className="text-xs" onClick={() => setOTreffer(String(wuerfelAusdruck(w.damage!)))}>{w.name} ({w.damage})</Knopf>)}
            <Knopf eng art="gefahr" className="text-xs" data-testid="objekt-treffer" onClick={() => { const n = parseInt(oTreffer, 10) || 0; setOSchaden(oSchaden + objektTreffer(n, oHaerte)); setOTreffer(''); }}>Treffer eintragen (− Härte)</Knopf>
            <Knopf eng className="text-xs" onClick={() => setOSchaden(0)}>zurücksetzen</Knopf>
          </div>
          <div className="text-xs text-leise">Ein stillstehendes Objekt wird ohne Angriffswurf getroffen; mit Angriffswurf gelten die Schwierigkeiten für unbewegliche Ziele aus dem Fernkampf, im Nahkampf {or.nahkampf}. Das Werkzeug braucht mindestens die Härte des Objekts, bei großen Objekten Last {or.mindestLast} ({handwerkQuelle('objekte')}).</div>
        </div>
      )}
    </Dialog>
  );
};

/** Laufendes Projekt: Probe würfeln, Fortschritt eintragen, fertigstellen */
const ProjektKarte: React.FC<{ p: ErweiterteProbe; alle: ErweiterteProbe[]; setze: (l: ErweiterteProbe[]) => void; protokoll: (t: string, d?: string) => void; fertig: (it: InventoryItem) => void;
  /** Fokus erschöpfen (Strukturgeber: Kosten je Probe; knapp misslungen: Zusatzkosten, GRW S. 254–255) */
  fokus?: (n: number) => void;
  /** zusätzliches Material in Lunaren bezahlen; false: Geld fehlt */
  zahlen: (lunare: number) => boolean }> = ({ p, alle, setze, protokoll, fertig, fokus, zahlen }) => {
  const [erg, setErg] = useState<ProbenErgebnis | null>(null);
  const [patzer, setPatzer] = useState<PatzerErgebnis | null>(null);
  const zauberTabelle = useMemo(() => zauberPatzertabelle(), []);
  const pr = p.projekt!;
  const regeln = pr.art === 'artefakt' ? artefaktProjekt(pr.qualitaet) : pr.art === 'zutaten' ? zutatenRegeln(pr.qualitaet) : herstellRegeln(pr.qualitaet);
  const f: Fortschritt | null = erg && regeln ? projektFortschritt(regeln.verlauf, erg, pr.qualitaet) : null;
  const aendern = (x: Partial<ErweiterteProbe>, text: string, zusatzFokus = 0) => {
    // jede Probe eines Strukturgebers kostet Fokus (GRW S. 254–255); knapp misslungen erschöpft zusätzlich
    const fo = (x.proben !== undefined && x.proben > p.proben ? pr.fokusJeProbe ?? 0 : 0) + zusatzFokus;
    if (fo > 0) fokus?.(fo);
    setze(alle.map((y) => (y.id === p.id ? { ...y, ...x } : y))); protokoll(`${pr.name}: ${text}${fo > 0 ? ` (${fo} Fokus erschöpft)` : ''}`); setErg(null);
  };
  const geschafft = p.fp >= p.zielFp;
  return (
    <div className="rounded-knopf border border-rahmen p-2 space-y-1 text-sm" data-testid="projekt">
      <div className="flex justify-between gap-2">
        <b>{pr.name}</b>
        <span data-testid="projekt-stand">{p.fp}/{p.zielFp} FP · {anzahl(p.proben, 'Probe', 'Proben')}{p.gescheitert ? ' · gescheitert' : ''}</span>
      </div>
      {(pr.materialTelare !== undefined || p.zeitraum) && <div className="text-xs text-leise">{[pr.materialTelare !== undefined ? `Materialkosten ${telareText(pr.materialTelare)}` : '', p.zeitraum ? `je Probe ${p.zeitraum}` : ''].filter(Boolean).join(' · ')}</div>}
      {pr.anteile && pr.anteile.length > 1 && (
        <div className="text-xs flex flex-wrap items-center gap-1" data-testid="projekt-anteile">
          <span className="text-leise">Fortschritt je Schule: {pr.anteile.map((a) => `${a.fp} FP ${a.fertigkeiten.join(' oder ')} (${a.text})`).join(' · ')}. Probe mit</span>
          <select value={p.fertigkeit} aria-label="Fertigkeit der Probe" className="bg-flaeche border border-rahmen rounded-knopf px-1 py-0.5 text-schrift"
            onChange={(e) => setze(alle.map((y) => (y.id === p.id ? { ...y, fertigkeit: e.target.value } : y)))}>
            {[...new Set(pr.anteile.flatMap((a) => a.fertigkeiten))].map((f) => <option key={f}>{f}</option>)}
          </select>
        </div>
      )}
      {!geschafft && !p.gescheitert && (
        <>
          <Probe key={`${p.id}-${p.proben}`} fertigkeit={p.fertigkeit} schwierigkeit={p.schwierigkeit} onErgebnis={setErg} testid="projekt-probe" schwerpunkt={pr.schwerpunkt} />
          {f && f.patzertabelle && erg && zauberTabelle && (
            <PatzerWurf tabelle={zauberTabelle} titel="verheerende Zauberauswirkungen"
              summe={(w) => zauberPatzerSumme(w, Math.abs(Math.min(0, erg.eg)), pr.fokusJeProbe ?? 0)}
              formel={`2W10 + ${Math.abs(Math.min(0, erg.eg))} EG × ${pr.fokusJeProbe ?? 0} FO`} ergebnis={patzer} onErgebnis={setPatzer} />
          )}
          {f && (f.allesVerloren || f.unfall
            ? <span className="flex flex-wrap gap-2">
                <Knopf eng art="gefahr" className="text-xs" data-testid="projekt-eintragen" onClick={() => aendern({ fp: 0, proben: p.proben + 1, gescheitert: true }, f.patzertabelle ? 'verheerend, Patzertabelle der Zauberer' : f.unfall ? 'verheerend, falsche Zutaten' : 'verheerend, alles verloren')}>{f.unfall ? 'Verheerend: falsche Zutaten, beim Verarbeiten gäbe es einen Unfall' : `Verheerend: Fortschritt${pr.art === 'herstellen' || pr.art === 'alchemie' ? ' und Material' : ''} verloren`}</Knopf>
                {pr.rettungL !== undefined && erg && f.allesVerloren && (
                  // Geschickte Rettung (GRW S. 112): Material aufwenden, nur die negativen EG als Fortschritt verlieren
                  <Knopf eng className="text-xs" data-testid="projekt-rettung" onClick={() => zahlen(pr.rettungL!) && aendern({ fp: Math.max(0, p.fp - Math.abs(Math.min(0, erg.eg))), proben: p.proben + 1 }, `Geschickte Rettung: ${pr.rettungL} L Material, −${Math.abs(Math.min(0, erg.eg))} FP`)}>
                    Geschickte Rettung: {pr.rettungL} L Material, nur −{Math.abs(Math.min(0, erg.eg))} FP
                  </Knopf>
                )}
              </span>
            : f.knapp
              ? <span className="flex flex-wrap gap-2">
                  <Knopf eng className="text-xs" data-testid="projekt-knapp" onClick={() => zahlen(f.knapp!.materialL ?? 0) && aendern({ fp: p.fp + f.knapp!.fp, proben: p.proben + 1 }, f.knapp!.materialL !== undefined ? `knapp, ${f.knapp!.materialL} L Material` : f.knapp!.fokus !== undefined ? 'knapp' : 'knapp, Werkzeug beschädigt', f.knapp!.fokus ?? 0)}>
                    +{f.knapp.fp} FP {f.knapp.materialL !== undefined ? `für ${f.knapp.materialL} L Material` : f.knapp.fokus !== undefined ? `für ${f.knapp.fokus} erschöpften Fokus` : `(Werkzeug Haltbarkeit ${f.knapp.haltbarkeit})`}
                  </Knopf>
                  {(f.knapp.materialL !== undefined || f.knapp.fokus !== undefined) && <Knopf eng className="text-xs" onClick={() => aendern({ proben: p.proben + 1 }, 'knapp misslungen')}>ohne</Knopf>}
                </span>
              : <Knopf eng className="text-xs" data-testid="projekt-eintragen" onClick={() => aendern({ fp: Math.max(0, p.fp + f.fp), proben: p.proben + 1 }, `${f.fp >= 0 ? '+' : ''}${f.fp} FP${f.halbeZeit ? ', halbe Zeit' : ''}`)}>
                  {f.fp >= 0 ? '+' : ''}{f.fp} FP eintragen{f.halbeZeit ? ' (halbe Zeit)' : ''}
                </Knopf>)}
        </>
      )}
      <div className="flex gap-2">
        {geschafft && pr.ergebnis && <Knopf eng art="primaer" className="text-xs" data-testid="projekt-fertig" onClick={() => { fertig(pr.ergebnis!); setze(alle.filter((y) => y.id !== p.id)); protokoll(`Fertiggestellt: ${pr.name}`); }}>Fertigstellen: ins Inventar</Knopf>}
        <Knopf eng className="text-xs" onClick={() => { setze(alle.filter((y) => y.id !== p.id)); protokoll(`Projekt beendet: ${pr.name}`); }}>{geschafft ? 'Verwerfen' : 'Abbrechen'}</Knopf>
      </div>
    </div>
  );
};
