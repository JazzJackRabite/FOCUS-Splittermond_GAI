import { erhoehteMeisterschaft, gewaehlteArten, meisterschaftsWahl } from '../../regelwerk/meisterschaftseinsatz';
import { Auswahl, Knopf, Wahlknopf } from '../../fundament';
import React, { useContext, useEffect, useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { CharacterContext } from '../../context/CharacterContext';
import { KreaturContext } from '../../context/KreaturContext';
import { aktiverKatalog } from '../../regelwerk/bruecke';
import { bausteineAktiv, reliktSchwerpunktBoni } from '../../regelwerk/relikte';
import { grwFertigkeitsattribute, schwerpunktBonusJe } from '../../regelwerk/grwListen';
import { sonderlagen, wassermalus, wirksameLichtstufe } from '../../regelwerk/kampflage';
import { aufladungSchaden, gelernteMeisterschaften, lichtBesser, wassermalusGesenkt } from '../../regelwerk/meisterschaftswerte';
import { lichtVerbesserung } from '../../regelwerk/staerkenfelder';
import { sichtObergrenze } from '../../regelwerk/zustaende';
import { heimlichkeitGk, heimlichkeitName } from '../../regelwerk/spieltisch';
import { norm } from '../../regelwerk/bruecke';
import { angriffZuPferd, ausweichenZuPferd, tierfuehrungZuPferd, type LageBonus } from '../../regelwerk/beritten';
import { aktiveAbwehrRegel } from '../../regelwerk/abwehr';
import { istNahkampffertigkeit } from '../../utils/combatRules';
import { begleiterTitel } from '../begleiter/ansicht';

/** Dauer gemerkter Boni als Text */
export const DAUER: Record<string, string> = { einmalig: 'einmal', naechste: 'nächste Probe', szene: 'diese Szene', stunde: 'eine Stunde', tag: 'heute', '24h': '24 Stunden', bis_aufgehoben: 'bis aufgehoben' };
import { situativeBoni, zauberAnpassungen, zauberTypen, type KostenDelta, type SituativerBonus, type WurfArtKontext, type ZauberAnpassung } from '../../regelwerk/wirkungen';

/**
 * Bedingte Wirkungen aus Stärken, Meisterschaften und Relikten (Schwerpunkt) für einen Wurf: zum Anklicken, wenn die Lage zutrifft.
 * Ohne Regelpakete oder ohne passende Wirkungen liefert der Hook eine leere Liste.
 */
/** aus: keine Wirkungen des Helden (etwa wenn ein Begleiter würfelt) */
/** ohneSchaden: Zauber, der keinen Schaden macht; Zusatzschaden wird dann nicht angeboten */
/** attribute: Attribute des Wurfs, wenn sie nicht an der Fertigkeit hängen (Angriff: Attribute der Waffe) */
export function useSituativeBoni(art: WurfArtKontext, fertigkeit: string, aus = false, attributeDesWurfs?: string[], ohneSchaden = false) {
  const heldCtx = useContext(CharacterContext);
  const ctx = aus ? null : heldCtx;
  const liste = ctx?.calc?.wirkungen?.liste;
  const attribute = ctx?.calc?.currentAttributes;
  const relikte = ctx?.state?.relikte;
  const inventar = ctx?.state?.inventory;
  const masteries = ctx?.state?.masteries;
  const gk = ctx?.calc?.groessenklasse ?? null;
  const vorgemerkt = ctx?.state?.playState?.vorgemerkteBoni;
  const umgebung = heldCtx?.state?.playState?.umgebung;
  const zustaende = heldCtx?.state?.playState?.conditions;
  const beritten = ctx?.state?.playState?.beritten, begleiter = ctx?.state?.begleiter;
  // würfelt eine Kreatur (Begleiter): ihre Merkmale statt der Stärken des Helden (GRW S. 264–265)
  const kreatur = useContext(KreaturContext);
  const boni = useMemo(() => {
    const k = aktiverKatalog();
    const aus = (k && liste ? situativeBoni(k, liste, art, fertigkeit, attribute) : []).filter((b) => !ohneSchaden || !b.schaden).map((b) => {
      // Meisterschaft mit Wahl (Tierkenner, Feind …): gewählte Art bzw. gewählten Typus anzeigen (Notiz der Meisterschaft)
      const mid = b.id.split('#')[0]; const name = k?.get(mid)?.name;
      if (!k || !name || !meisterschaftsWahl(mid, k)) return b;
      // Name im Charakter kann die Schwelle tragen („Tierkenner (S1)“): über die ID der Meisterschaft vergleichen
      const alle = gewaehlteArten(mid, masteries, k);
      // für Arten, für die eine höhere Meisterschaft den Bonus erhöht (Tierexperte), zählt nur deren Wert
      const hoeher = new Set(liste!.filter((x) => erhoehteMeisterschaft(x.quelle, k) === mid).flatMap((x) => gewaehlteArten(x.quelle, masteries, k)));
      const gewaehlt = alle.filter((n) => !hoeher.has(n));
      if (alle.length && !gewaehlt.length) return null;
      return { ...b, bedingung: [b.bedingung, gewaehlt.length ? `gewählt: ${gewaehlt.join(', ')}` : 'Art bzw. Typus bei der Meisterschaft wählen'].filter(Boolean).join('; ') };
    }).filter((b): b is SituativerBonus => !!b);
    // Schwerpunkt-Boni aus Relikten (Verbesserung der Gegenstandsqualität) für Proben, Angriffe und Zauberproben
    // (Magieschulen haben Schwerpunkte wie andere Fertigkeiten; der Bonus erscheint, wenn die Schule im Schwerpunkt steht)
    const rel = k && relikte?.length ? reliktSchwerpunktBoni(relikte, inventar ?? [], bausteineAktiv(k), fertigkeit) : [];
    // Schwerpunkt-Meisterschaften der Fertigkeit: Bonus je Schwerpunkt aus dem Paket, mehrfach erworbene addieren sich
    const je = schwerpunktBonusJe(k);
    const sp: SituativerBonus[] = [];
    if (je !== null) {
      const zaehl = new Map<string, number>();
      for (const m of masteries?.[fertigkeit] ?? []) {
        const n = /^Schwerpunkt\b/i.test(m.name) ? m.name.replace(/^Schwerpunkt:?\s*/i, '').replace(/\s*\(S\d\)\s*$/, '').trim() : '';
        if (n) zaehl.set(n, (zaehl.get(n) ?? 0) + 1);
      }
      for (const [n, anz] of zaehl) sp.push({ id: `schwerpunkt:${fertigkeit}:${n}`, quelle: `Schwerpunkt ${n}`, wert: je * anz,
        text: `+${je * anz}`, bedingung: 'wenn die Probe den Schwerpunkt behandelt', beleg: 'Schwerpunkte (GRW S. 92)' });
    }
    // Umgebung (GRW S. 169–170): Licht bei Angriffen und Zaubern vorausgewählt, bei Proben nach Spielleitung; Wasser für STÄ/KON/BEW
    const um: (SituativerBonus & { auto?: boolean })[] = [];
    if (umgebung && art !== 'abwehr') {
      const lq = sonderlagen(k).quellen;
      const ls = kreatur ? kreatur.licht : ctx?.state ? lichtVerbesserung(ctx.state, k) : null;
      // Nachtsicht (Meisterschaft): Stufen besser, auch in Finsternis
      const lm = kreatur ? null : lichtBesser(gelernteMeisterschaften(ctx?.state, k));
      const lv = lm?.wert ? { stufen: ls?.stufen ?? 0, nichtAbStufe: ls?.nichtAbStufe ?? 0, immer: lm.wert, quellen: [...(ls?.quellen ?? []), ...lm.quellen] } : ls;
      const l = kreatur?.keineLichtabzuege ? null : wirksameLichtstufe(umgebung, k, lv);
      // Geblendet: Zustand und Licht zusammen höchstens −12 (Feld `mit_licht_hoechstens`, GRW S. 168)
      const sg = l && l.modifikator < 0 ? sichtObergrenze(zustaende ?? [], k) : null;
      const licht = l ? (sg ? Math.min(0, Math.max(l.modifikator, sg.grenze - sg.zustandsMalus)) : l.modifikator) : 0;
      if (l && licht !== 0) um.push({ id: 'umgebung:licht', quelle: l.name, wert: licht, text: String(licht), auto: art !== 'probe',
        bedingung: (art === 'probe' ? 'wenn die Sicht eine Rolle spielt (Spielleitung)' : art === 'zauber' ? 'nicht bei Reichweite Zauberer' : 'Sicht auf das Ziel') + (lv && l.stufe !== wirksameLichtstufe(umgebung, k)?.stufe ? `; ${lv.quellen.join(', ')} eingerechnet` : '')
          + (sg && licht !== l.modifikator ? `; mit ${sg.zustand} zusammen höchstens ${sg.grenze}` : ''), beleg: `Lichtverhältnisse (${lq.licht})` });
      const wmRoh = wassermalus(umgebung, fertigkeit, attributeDesWurfs?.length ? attributeDesWurfs : grwFertigkeitsattribute(k)[fertigkeit], k);
      // Arbeit bzw. Kampf unter Wasser senken den Malus (Schwimmen, GRW S. 129)
      const { malus: wm, quelle: wq } = wassermalusGesenkt(wmRoh, umgebung.wasser, art === 'angriff' ? 'angriff' : 'probe', kreatur ? [] : gelernteMeisterschaften(ctx?.state, k));
      if (wm) um.push({ id: 'umgebung:wasser', quelle: umgebung.wasser === 'huefthoch' ? 'hüfthohes Wasser' : 'unter Wasser', wert: wm, text: String(wm), auto: true,
        bedingung: wq ? `gesenkt durch ${wq}` : 'Schwimmen-Meisterschaften können den Malus senken', beleg: `Kampf und Handlungen im Wasser (${lq.wasser})` });
    }
    // Größenklasse auf Heimlichkeit (Tabelle im Paket, GRW S. 13): vorausgewählt, steht nicht im Fertigkeitswert des Bogens
    const gkB: (SituativerBonus & { auto?: boolean })[] = [];
    const gkWert = gk !== null && fertigkeit === heimlichkeitName(k) ? heimlichkeitGk(gk, k) : null;
    if (gkWert) gkB.push({ id: 'gk:heimlichkeit', quelle: `Größenklasse ${gk}`, wert: gkWert, text: gkWert > 0 ? `+${gkWert}` : String(gkWert), auto: true,
      bedingung: 'Modifikator der Größenklasse', beleg: 'Größenklasse (GRW S. 13)' });
    // gemerkte Boni und Mali aus Auswirkungen früherer Proben (GRW S. 106–139): Mali gelten, Boni nur, wenn die Lage passt
    const vb: (SituativerBonus & { auto?: boolean })[] = (vorgemerkt ?? [])
      .filter((b) => !b.fertigkeiten.length || b.fertigkeiten.some((f) => norm(f) === norm(fertigkeit)))
      .map((b) => ({ id: `vorgemerkt:${b.id}`, quelle: b.quelle, wert: b.wert, text: b.wert > 0 ? `+${b.wert}` : String(b.wert), auto: b.wert < 0,
        bedingung: [b.bedingung, DAUER[b.dauer]].filter(Boolean).join('; '), beleg: b.quelle }));
    // Konzentrationsstärke der Kreatur: Bonus auf Entschlossenheit, wenn die Konzentration gestört wird
    const kz: SituativerBonus[] = [];
    const kon = kreatur?.konzentration;
    if (kon && norm(fertigkeit).endsWith(norm(kon.fertigkeit))) kz.push({ id: 'kreatur:konzentration', quelle: kon.quelle, wert: kon.wert, text: `+${kon.wert}`,
      bedingung: 'wenn die Konzentration gestört wird', beleg: kon.quelle });
    // im Sattel (Bestienmeister S. 26–28): Taktischer Vorteil, Schuss vom Reittier, Tierführung; Ausweichen, ohne abzuspringen, mit dem Malus der Meisterschaft
    let zuPferd: LageBonus[] = []; let sattelMalus: string | null = null;
    if (beritten && !kreatur) {
      const ms = gelernteMeisterschaften(ctx?.state, k);
      const tier = begleiter?.find((t) => begleiterTitel(t) === beritten.reittier);
      zuPferd = art === 'angriff' ? angriffZuPferd(beritten, fertigkeit, istNahkampffertigkeit(fertigkeit), ms, k)
        : art === 'zauber' ? [] : tierfuehrungZuPferd(beritten, fertigkeit, ms, inventar ?? [], tier ? { name: beritten.reittier!, abrichtungen: tier.abrichtungen } : null, k);
      const a = art === 'abwehr' && fertigkeit === aktiveAbwehrRegel(k)?.ausweichen ? ausweichenZuPferd(ms, k) : null;
      if (a && !a.springtAb) sattelMalus = a.quelle;
    }
    const zp = zuPferd.map((x) => ({ ...x, text: x.wert > 0 ? `+${x.wert}` : String(x.wert) }));
    return [...aus.map((x) => (sattelMalus && x.quelle === sattelMalus ? { ...x, auto: true } : x)), ...rel, ...sp, ...um, ...gkB, ...vb, ...kz, ...zp] as SituativerBonus[];
  }, [vorgemerkt, gk, liste, art, fertigkeit, attribute, relikte, inventar, masteries, umgebung, zustaende, beritten, begleiter, attributeDesWurfs?.join(','), ctx?.state?.strengthsList, kreatur, ohneSchaden]);
  const autoIds = boni.filter((b) => (b as { auto?: boolean }).auto).map((b) => b.id).join('|');
  const [gewaehlt, setGewaehlt] = useState<Set<string>>(() => new Set(autoIds ? autoIds.split('|') : []));
  useEffect(() => { if (autoIds) setGewaehlt((g) => new Set([...g, ...autoIds.split('|')])); }, [autoIds]);
  const umschalten = (id: string) => setGewaehlt(g => { const n = new Set(g); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  // Typus des Ziels: wählt die Boni gegen diesen Typus aus und nimmt die gegen andere Typen zurück
  const typen = useMemo(() => [...new Set(boni.map(b => b.typus).filter((t): t is string => !!t))].sort(), [boni]);
  const [zielTypus, setZielTypusRoh] = useState('');
  const setZielTypus = (t: string) => {
    setZielTypusRoh(t);
    setGewaehlt(g => {
      const n = new Set([...g].filter(id => !boni.find(b => b.id === id)?.typus));
      if (t) for (const b of boni) if (b.typus === t && (b.wert !== null || b.schaden)) n.add(b.id);
      return n;
    });
  };
  const aktiv = boni.filter(b => gewaehlt.has(b.id) && b.wert !== null);
  const summe = aktiv.reduce((s, b) => s + (b.wert ?? 0), 0);
  const labels = aktiv.map(b => `${b.quelle} (${b.wert! >= 0 ? '+' : ''}${b.wert})`);
  // Zusatzschaden in dieser Lage (Überraschungsangriff, Zielschuss …): kommt zum Schaden dazu
  const sch = boni.filter(b => gewaehlt.has(b.id) && b.schaden);
  const schaden = { fest: sch.reduce((s, b) => s + (b.schaden!.fest ?? 0), 0), wuerfel: sch.flatMap(b => (b.schaden!.wuerfel ? [b.schaden!.wuerfel] : [])), quellen: sch.map(b => b.quelle) };
  return { boni, gewaehlt, umschalten, summe, labels, typen, zielTypus, setZielTypus, schaden };
}

const vorzeichen = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

export const SituativeBoni: React.FC<{
  boni: SituativerBonus[];
  gewaehlt: Set<string>;
  onToggle: (id: string) => void;
  dunkel?: boolean;
  /** Typen, gegen die einzelne Boni gelten, mit der Wahl des Ziels (aus useSituativeBoni) */
  typen?: string[];
  zielTypus?: string;
  onZielTypus?: (t: string) => void;
}> = ({ boni, gewaehlt, onToggle, dunkel = false, typen = [], zielTypus = '', onZielTypus }) => {
  if (!boni.length) return null;
  const passend = boni.filter(b => !zielTypus || !b.typus || b.typus === zielTypus);
  const verrechenbar = passend.filter(b => b.wert !== null);
  const zusatzschaden = passend.filter(b => b.wert === null && b.schaden);
  const hinweise = passend.filter(b => b.wert === null && !b.schaden);
  const rahmen = dunkel ? 'bg-seite border-rahmen text-schrift' : 'bg-seite border-rahmen text-schrift';
  const titel = dunkel ? 'text-gold' : 'text-schrift';
  return (
    <div className={`rounded-karte p-3 mb-3 border ${rahmen}`} data-testid="situative-boni">
      <div className={`text-xs font-bold uppercase tracking-wider fantasy-font flex items-center gap-1.5 mb-1 ${titel}`}>
        <Sparkles size={14} className="text-gold" /> Stärken & Meisterschaften
      </div>
      {typen.length > 0 && onZielTypus && (
        <div className="mb-2 max-w-xs">
          <Auswahl beschriftung="Typus des Ziels" value={zielTypus} onChange={e => onZielTypus(e.target.value)}>
            <option value="">nicht festgelegt</option>
            {typen.map(t => <option key={t} value={t}>{t}</option>)}
          </Auswahl>
        </div>
      )}
      {verrechenbar.length > 0 && (
        <>
          <p className={`text-xs mb-2 ${dunkel ? 'text-leise' : 'text-leise'}`}>Gilt nur in bestimmten Lagen – anklicken, wenn sie zutrifft:</p>
          <div className="flex flex-wrap gap-1.5">
            {verrechenbar.map(b => {
              const an = gewaehlt.has(b.id);
              return (
                <Wahlknopf gewaehlt={an} ton="erholung" key={b.id} onClick={() => onToggle(b.id)} title={b.beleg} className="block text-xs px-2.5">
                  <span className="tabular-nums font-bold mr-1">{vorzeichen(b.wert!)}</span>
                  <span className="font-semibold">{b.quelle}</span>
                  {b.bedingung && <span className={an ? 'text-schrift' : 'opacity-75'}> – {b.bedingung}</span>}
                  {/* ohne eigene Bedingung hilft der ganze Satz aus dem Buch; „−3 auf Proben“ allein sagt nicht, wann */}
                  {!b.bedingung && <span className={an ? 'text-schrift' : 'opacity-75'}> – {b.beleg || b.text}</span>}
                  {b.typus && <span className="sr-only"> (Typus {b.typus})</span>}
                </Wahlknopf>
              );
            })}
          </div>
        </>
      )}
      {zusatzschaden.length > 0 && (
        <>
          <p className="text-xs my-2 text-leise">Zusätzlicher Schaden in bestimmten Lagen – anklicken, wenn sie zutrifft:</p>
          <div className="flex flex-wrap gap-1.5" data-testid="situativer-schaden">
            {zusatzschaden.map(b => (
              <Wahlknopf gewaehlt={gewaehlt.has(b.id)} ton="erholung" key={b.id} onClick={() => onToggle(b.id)} title={b.beleg} className="block text-xs px-2.5">
                <span className="tabular-nums font-bold mr-1">+{b.schaden!.fest ?? b.schaden!.wuerfel}</span>
                <span className="font-semibold">{b.quelle}</span>
                {b.bedingung && <span className={gewaehlt.has(b.id) ? 'text-schrift' : 'opacity-75'}> – {b.bedingung}</span>}
              </Wahlknopf>
            ))}
          </div>
        </>
      )}
      {hinweise.length > 0 && (
        <ul className={`mt-2 text-xs space-y-0.5 ${dunkel ? 'text-leise' : 'text-leise'}`}>
          {hinweise.map(b => (
            // Nur-Hinweis: der ganze Regelsatz statt eines Satzbruchstücks als Bedingung (die Lage steht im Satz)
            <li key={b.id}><strong>{b.quelle}</strong> ({b.text}): {b.beleg || b.bedingung || ''}</li>
          ))}
        </ul>
      )}
    </div>
  );
};

/**
 * Wirkungen auf Zaubermechanik (Kosten, Zauberdauer; Schwierigkeit, Reichweite … als Hinweis) für einen Zauber der Schule.
 * Gewählte Kostenänderungen und Zauberdauer-Änderungen werden vom Zauber-Dialog verrechnet.
 */
export function useZauberAnpassungen(schule: string, kanalisiert: boolean, aus = false, zauberName?: string) {
  const heldCtx = useContext(CharacterContext);
  const ctx = aus ? null : heldCtx;
  const liste = ctx?.calc?.wirkungen?.liste;
  const attribute = ctx?.calc?.currentAttributes as unknown as Record<string, number> | undefined;
  const anpassungen = useMemo(() => {
    const k = aktiverKatalog();
    return k && liste ? zauberAnpassungen(k, liste, schule, kanalisiert, zauberName ? zauberTypen(k, zauberName) : undefined, attribute) : [];
  }, [liste, schule, kanalisiert, zauberName, attribute]);
  // was laut Paket immer gilt (z. B. Sparsamer Zauberer), ist vorausgewählt
  const immerIds = useMemo(() => anpassungen.filter(a => a.immer && a.art !== 'hinweis').map(a => a.id).join('|'), [anpassungen]);
  const [gewaehlt, setGewaehlt] = useState<Set<string>>(() => new Set(immerIds ? immerIds.split('|') : []));
  useEffect(() => { setGewaehlt(new Set(immerIds ? immerIds.split('|') : [])); }, [immerIds]);
  // Aufladungen: je Zauber nur eine Art, diese je nach Meisterschaft mehrmals
  const [mal, setMal] = useState<Record<string, number>>({});
  const auf = (id: string) => anpassungen.find(a => a.id === id && a.aufladung)?.aufladung;
  const umschalten = (id: string) => setGewaehlt(g => {
    const n = new Set(auf(id) ? [...g].filter(x => x === id || !auf(x)) : g);
    if (g.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const setzeMal = (id: string, n: number) => setMal(m => ({ ...m, [id]: Math.max(1, Math.min(auf(id)?.hoechstens ?? 1, n)) }));
  const { kosten, dauer, ausloesung, labels, aufladung } = useMemo(() => {
    const wieOft = (a: ZauberAnpassung) => (a.aufladung ? Math.min(a.aufladung.hoechstens, mal[a.id] ?? 1) : 1);
    const aktiv = anpassungen.filter(a => gewaehlt.has(a.id) && a.art !== 'hinweis').flatMap(a => Array.from({ length: wieOft(a) }, () => a));
    const geladen = anpassungen.find(a => a.aufladung && gewaehlt.has(a.id));
    return {
      aufladung: geladen ? { id: geladen.id, quelle: geladen.quelle, mal: wieOft(geladen) } : null,
      kosten: aktiv.flatMap(a => (a.kosten ? [a.kosten] : [])) as KostenDelta[],
      dauer: aktiv.flatMap(a => (a.dauer ? [a.dauer] : [])),
      ausloesung: aktiv.reduce((s, a) => s + (a.ausloesung ?? 0), 0),
      labels: [...new Set(aktiv)].map(a => `${a.quelle}: ${a.text}${wieOft(a) > 1 ? ` (${wieOft(a)}×)` : ''}`),
    };
  }, [anpassungen, gewaehlt, mal]);
  return { anpassungen, gewaehlt, umschalten, kosten, dauer, ausloesung, labels, aufladung, setzeMal };
}

export const ZauberAnpassungen: React.FC<{
  anpassungen: ZauberAnpassung[];
  gewaehlt: Set<string>;
  onToggle: (id: string) => void;
  /** gewählte Aufladung und wie oft */
  aufladung?: { id: string; mal: number } | null;
  onMal?: (id: string, n: number) => void;
  gesperrt?: boolean;
}> = ({ anpassungen, gewaehlt, onToggle, aufladung, onMal, gesperrt }) => {
  if (!anpassungen.length) return null;
  // je Meisterschaft ein Knopf (Kosten und Zauberdauer gemeinsam)
  const waehlbar = Object.values(anpassungen.filter(a => a.art !== 'hinweis').reduce<Record<string, { id: string; quelle: string; texte: string[]; bedingungen: string[]; beleg: string }>>((m, a) => {
    const g = (m[a.id] ??= { id: a.id, quelle: a.quelle, texte: [], bedingungen: [], beleg: '' });
    g.texte.push(a.text);
    if (a.bedingung && !g.bedingungen.includes(a.bedingung)) g.bedingungen.push(a.bedingung);
    g.beleg = g.beleg ? `${g.beleg} · ${a.beleg}` : a.beleg;
    return m;
  }, {}));
  // den Schaden einer Aufladung rechnet der Zauberdialog selbst
  const hinweise = anpassungen.filter(a => a.art === 'hinweis' && !(a.aufladung && aufladungSchaden(a.id, 0)));
  const hoechstens = anpassungen.find(a => a.id === aufladung?.id)?.aufladung?.hoechstens ?? 1;
  return (
    <div className="rounded-karte p-3 border bg-seite border-rahmen text-schrift" data-testid="zauber-anpassungen">
      <div className="text-xs font-bold uppercase tracking-wider fantasy-font flex items-center gap-1.5 mb-1 text-schrift">
        <Sparkles size={14} className="text-gold" /> Kosten & Zauberdauer aus Meisterschaften
      </div>
      {waehlbar.length > 0 && (
        <>
          <p className="text-xs mb-2 text-leise">Anklicken, wenn die Meisterschaft für diesen Zauber gilt bzw. genutzt wird – wird in Kosten und Zauberdauer eingerechnet:</p>
          <div className="flex flex-wrap gap-1.5">
            {waehlbar.map(a => {
              const an = gewaehlt.has(a.id);
              return (
                <Wahlknopf gewaehlt={an} ton="erholung" mittig key={a.id} disabled={gesperrt} onClick={() => onToggle(a.id)} title={a.beleg} className="text-xs">
                  <span className="tabular-nums font-bold mr-1">{a.texte.join(', ')}</span>
                  <span className="font-semibold">{a.quelle}</span>
                  {a.bedingungen.length > 0 && <span className={an ? 'text-schrift' : 'opacity-75'}> – {a.bedingungen.join('; ')}</span>}
                </Wahlknopf>
              );
            })}
          </div>
          {aufladung && onMal && hoechstens > 1 && (
            <div className="mt-2 flex items-center gap-1.5 text-xs" data-testid="aufladung-mal">
              <span>Aufladung</span>
              <Knopf nurSymbol aria-label="Einmal weniger aufladen" disabled={gesperrt || aufladung.mal <= 1} onClick={() => onMal(aufladung.id, aufladung.mal - 1)}>−</Knopf>
              <span className="w-8 text-center tabular-nums font-bold">{aufladung.mal}×</span>
              <Knopf nurSymbol aria-label="Einmal mehr aufladen" disabled={gesperrt || aufladung.mal >= hoechstens} onClick={() => onMal(aufladung.id, aufladung.mal + 1)}>+</Knopf>
              <span className="text-leise">höchstens {hoechstens}×</span>
            </div>
          )}
        </>
      )}
      {hinweise.length > 0 && (
        <ul className="mt-2 text-xs space-y-0.5 text-leise">
          {hinweise.map((a, i) => (
            <li key={`${a.id}-${i}`} title={a.beleg}><strong>{a.quelle}:</strong> {a.text}{a.bedingung ? ` – ${a.bedingung}` : ''}</li>
          ))}
        </ul>
      )}
    </div>
  );
};
