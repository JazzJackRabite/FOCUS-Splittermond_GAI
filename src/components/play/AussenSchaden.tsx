/**
 * Schaden von außen (GRW S. 174–178, 191): Brand, Sturz, Hitze, Kälte, Ersticken, Überanstrengung, Verhungern,
 * Gifte mit Gegengift, Krankheiten mit Phasen und Auskurieren, Ausdauertrunk. Zahlen aus dem Paket (regelwerk/aussenschaden.ts).
 */
import { nTicks } from '../../regelwerk/tickText';
import { anzahl } from '../../utils/worte';
import React, { useMemo, useState } from 'react';
import { fallschadenWeniger, gelernteMeisterschaften } from '../../regelwerk/meisterschaftswerte';
import { Dialog, Knopf, Wahlknopf } from '../../fundament';
import { useCharacter } from '../../context/CharacterContext';
import { usePlaySession, usePlaySessionOptional } from '../../context/PlaySessionContext';
import type { CharacterAction, PlayState } from '../../types';
import { generateId } from '../../utils/id';
import { wuerfeln } from '../../utils/wuerfeln';
import { wuerfelAusdruck } from '../../regelwerk/patzer';
import { egBegrenzen, erfolgsgrade, ohnePunkteBegrenzen, type ProbenErgebnis } from '../../regelwerk/proben';
import { gruppierteFertigkeit, gruppierteOptionen, gruppierteVorwahl } from '../../regelwerk/gruppiert';
import { aktiverKatalog } from '../../regelwerk/bruecke';
import { staerkenFeld } from '../../regelwerk/staerkenfelder';
import { giftSchwierigkeit, heilkundeFolge, heilkundeRegeln, krankheitBehandelt, krankheitSchwierigkeit } from '../../regelwerk/heilkunde';
import { alchemikaGrenze } from '../../regelwerk/spieltisch';
import { regelverstoss } from '../../fundament/hausregeln';
import { useGepaeckTraenke } from './useGepaeckTraenke';
import { alleZustaende } from '../../regelwerk/zustaende';
import {
  auskurieren, fallStufe, gegengifte, gifte, giftProbe, infektion, krankheitsRegeln, probenMinderung, quellenStufe, schadensquellen,
  startphase, zustaendeEntfernen, zustaendeHinzu, zustandsHeilmittel, type Krankheit, type Umweltquelle, type Zustandsangabe,
} from '../../regelwerk/aussenschaden';

type Reiter = 'umwelt' | 'weitere' | 'gift' | 'krankheit';
type Quelle = 'brand' | 'fall' | 'hitze' | 'kaelte';
const QUELLEN: { id: Quelle; text: string }[] = [{ id: 'brand', text: 'Feuer' }, { id: 'fall', text: 'Sturz' }, { id: 'hitze', text: 'Hitze' }, { id: 'kaelte', text: 'Kälte' }];

const zText = (zs: Zustandsangabe[]) => zs.map((z) => `${z.name}${z.stufe !== undefined ? ` ${z.stufe}` : ''}${z.ursache ? ` (${z.ursache})` : ''}${z.dauer_ticks ? ` für ${nTicks(z.dauer_ticks)}` : ''}`).join(', ');
const fName = (id: string) => aktiverKatalog()?.get(id)?.name ?? id;
const Zahl: React.FC<{ wert: string; setze: (s: string) => void; testid?: string; breit?: boolean; name?: string }> = ({ wert, setze, testid, breit, name }) => (
  <input type="number" aria-label={name} value={wert} onChange={(e) => setze(e.target.value)} data-testid={testid}
    className={`${breit ? 'w-20' : 'w-16'} bg-flaeche border border-rahmen rounded-knopf px-2 py-0.5 text-schrift`} />
);

/**
 * Probe, deren Ergebnis hier weiterverwendet wird: im Würfeldialog mit allen Modifikatoren (Zustände, Wundabzug, Schwerpunkte,
 * Splitterpunkte, Wurfart) oder das Gesamtergebnis vom Tisch von Hand. Ohne Fertigkeitspunkte höchstens 0 EG (GRW S. 18).
 * `wert`/`titel`: anderer Basiswert als der Fertigkeitswert (z. B. Fertigkeitspunkte mit anderen Attributen).
 */
export const Probe: React.FC<{ fertigkeit: string; schwierigkeit: number; onErgebnis: (e: ProbenErgebnis | null) => void; testid: string; wert?: number; titel?: string;
  /** Gruppierte Fertigkeit: Schwerpunkt der Probe; fehlt: beste Meisterschaft zählt */
  schwerpunkt?: string }> = ({ fertigkeit, schwierigkeit, onErgebnis, testid, wert: basis, titel, schwerpunkt }) => {
  const { state, calc } = useCharacter();
  const session = usePlaySessionOptional();
  const [wert, setWert] = useState('');
  const [e, setE] = useState<ProbenErgebnis | null>(null);
  const name = fName(fertigkeit);
  const fw = basis ?? calc.getSkillTotal(name) ?? 0;
  const ohnePunkte = (calc.getSkillValue?.(name) ?? 1) === 0;
  const setze = (s: string, p = false, t = false) => {
    setWert(s);
    const n = parseInt(s, 10);
    const roh = isNaN(n) ? null : erfolgsgrade(n, schwierigkeit, p, t);
    const b = roh && ohnePunkte ? ohnePunkteBegrenzen(roh) : roh;
    // Gruppierte Fertigkeit (GRW S. 93): höchstens die EG der Meisterschaft im Schwerpunkt
    const g = gruppierteFertigkeit(name); const vor = g ? gruppierteVorwahl(gruppierteOptionen(name, state?.masteries?.[name] ?? []), schwerpunkt) : undefined;
    const r = b && g ? egBegrenzen(b, vor ? vor.maxEg : g.ohne) : b;
    setE(r); onErgebnis(r);
  };
  const wuerfle = () => {
    if (session) { session.openErgebnisProbe(name, schwierigkeit, (r) => { setWert(''); setE(r); onErgebnis(r); }, { ...(basis !== undefined ? { wert: basis } : {}), ...(titel ? { titel } : {}), ...(schwerpunkt ? { schwerpunkt } : {}) }); return; }
    const w = wuerfeln('standard', false, Math.random); setze(String(fw + (calc.currentWoundPenalty ?? 0) + w.result), w.isFumble, w.isCrit);
  };
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-leise">{titel ?? name}-Probe gegen {schwierigkeit}:</span>
      <Knopf eng className="text-xs" data-testid={`${testid}-wurf`} onClick={wuerfle}>Würfeln … ({fw} + 2W10)</Knopf>
      <label className="flex items-center gap-1 text-xs text-leise">oder Ergebnis vom Tisch <Zahl wert={wert} setze={(s) => setze(s)} testid={`${testid}-wert`} /></label>
      {e && <span className="font-bold text-schrift">{e.einstufung} ({e.eg >= 0 ? '+' : ''}{e.eg} EG)</span>}
    </div>
  );
};

export const AussenSchaden: React.FC<{ kw: number; onClose: () => void }> = ({ kw, onClose }) => {
  const { state, calc, dispatch } = useCharacter();
  const session = usePlaySession();
  const ps = state.playState;
  const maxLP = calc.maxLP;
  const kon = calc.currentAttributes?.KON ?? 0;
  const q = schadensquellen();
  const [reiter, setReiter] = useState<Reiter>('umwelt');

  const felder = (payload: Partial<PlayState>, log: { title: string; description?: string; badge?: string }, nach: CharacterAction[] = []) => {
    session.logAndDispatch({ type: 'PLAY_FELDER', payload: payload as never }, { category: 'damage', title: log.title, description: log.description, badge: log.badge ? { text: log.badge, variant: 'danger' } : undefined });
    nach.forEach((a) => dispatch(a));
  };
  const hinzu = (zs: Zustandsangabe[], note: string, einmalig = false) => zustaendeHinzu(ps.conditions ?? [], zs, note, generateId, einmalig);

  // ---------------------------------------------------------------- Umwelt
  const [quelle, setQuelle] = useState<Quelle>('fall');
  const [stufe, setStufe] = useState(1);
  const [hoehe, setHoehe] = useState('');
  const [freiwillig, setFreiwillig] = useState(false);
  const [nass, setNass] = useState(false);
  const [konstruktion, setKonstruktion] = useState(false);
  const [kleidung, setKleidung] = useState<number>(0);
  const [slAnpassung, setSlAnpassung] = useState(0);
  const [probe, setProbe] = useState<ProbenErgebnis | null>(null);
  const [mitZustand, setMitZustand] = useState(true);
  const uq: Umweltquelle | null = q ? q[quelle] : null;
  // Hitze- bzw. Kälteresistenz: Stufe um 1 gesenkt (Feld der Stärke, GRW S. 72–73)
  const resistenz = quelle === 'hitze' ? staerkenFeld(state, 'hitzestufe_weniger') : quelle === 'kaelte' ? staerkenFeld(state, 'kaeltestufe_weniger') : { summe: 0, quellen: [] as string[], werte: [] };
  // Abrollen: Fallschaden eine Stufe niedriger
  const abrollen = useMemo(() => fallschadenWeniger(gelernteMeisterschaften(state)), [state.masteries]);
  const hoeheM = parseFloat(hoehe.replace(',', '.'));
  const grundStufe = quelle === 'fall' && q && !isNaN(hoeheM) ? fallStufe(q.fall, hoeheM) : stufe;
  const aenderung = !q ? 0
    : quelle === 'fall' ? (freiwillig && !isNaN(hoeheM) && hoeheM <= q.fall.freiwillig_bis_m ? q.fall.freiwillig_stufe : 0) - abrollen.wert
      : quelle === 'brand' ? (nass ? q.brand.nasse_kleidung_stufe : 0) + (konstruktion ? q.brand.brennende_konstruktion_stufe : 0)
        : kleidung + slAnpassung - resistenz.summe;
  const wirksam = uq && grundStufe > 0 ? quellenStufe(uq, grundStufe, aenderung) : null;
  const minderung = uq?.probe && probe ? probenMinderung(uq.probe, probe) : 0;
  const umweltAnwenden = () => {
    if (!wirksam) return;
    const wurf = wuerfelAusdruck(wirksam.schaden);
    const schaden = Math.max(0, wurf - minderung);
    const name = QUELLEN.find((x) => x.id === quelle)!.text;
    const zs = mitZustand ? wirksam.zustaende : [];
    const { conds } = hinzu(zs, `${name} Stufe ${wirksam.stufe}`, quelle === 'hitze' || quelle === 'kaelte');
    felder({ conditions: conds }, {
      title: `${name}: ${schaden} Schaden (Stufe ${wirksam.stufe})`,
      description: `${wirksam.schaden} = ${wurf}${minderung ? `, −${minderung} durch die Probe` : ''}${zs.length ? ` · ${zText(zs)}` : ''} (GRW S. 174–175)`,
      badge: `-${schaden} LP`,
    }, schaden > 0 ? [{ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', amount: schaden, maxLP } }] : []);
    setProbe(null);
  };

  // ---------------------------------------------------------------- Weitere Schadensquellen
  const [erstickenProbe, setErstickenProbe] = useState(1);
  const [taetig, setTaetig] = useState(false);
  const [stunde, setStunde] = useState(1);
  const [ueberProbe, setUeberProbe] = useState<ProbenErgebnis | null>(null);
  const [eingeschraenkt, setEingeschraenkt] = useState(false);
  // Ausdauernd: für Überanstrengung zählt die KON verdoppelt (Feld der Stärke, GRW S. 72)
  const konUeber = (() => { const f = staerkenFeld(state, 'ueberanstrengung_kon_faktor'); const x = f.werte.find((v): v is number => typeof v === 'number'); return { faktor: x ?? 1, quellen: f.quellen }; })();
  const folge = (z: Zustandsangabe, titel: string) => felder({ conditions: hinzu([z], titel).conds }, { title: `${titel}: ${zText([z])}`, description: 'GRW S. 175' });

  // ---------------------------------------------------------------- Gifte
  const liste = gifte();
  const [giftId, setGiftId] = useState<string>(liste[0]?.id ?? 'eigen');
  const [eigenGrad, setEigenGrad] = useState('2');
  const [eigenZustand, setEigenZustand] = useState('Benommen');
  const [eigenDauer, setEigenDauer] = useState('');
  const [kwWert, setKwWert] = useState(String(kw));
  const [giftWurf, setGiftWurf] = useState<number | null | undefined>(undefined);
  const gift = giftId === 'eigen'
    ? { id: 'eigen', name: 'Gift', art: '', grad: Math.max(1, parseInt(eigenGrad, 10) || 1), zustaende: [{ name: eigenZustand, ursache: 'Gift' }], dauer: eigenDauer }
    : liste.find((g) => g.id === giftId);
  const giftErg = gift && giftWurf !== undefined ? giftProbe(gift.grad, giftWurf, parseInt(kwWert, 10) || 0, gift.zustaende) : null;
  const giftAnwenden = () => {
    if (!gift || !giftErg?.wirkt) return;
    const { conds, anteile } = hinzu(giftErg.zustaende, `${gift.name}${gift.dauer ? `, ${gift.dauer}` : ''}`);
    felder({ conditions: conds, vergiftungen: [...(ps.vergiftungen ?? []), { id: generateId(), name: gift.name, grad: gift.grad, dauer: gift.dauer, anteile }] },
      { title: `Vergiftet: ${gift.name}`, description: `${giftErg.wert} gegen KW ${kwWert} · ${zText(giftErg.zustaende)}${gift.dauer ? ` · ${gift.dauer}` : ''} (GRW S. 175–176)`, badge: 'Gift' });
    setGiftWurf(undefined);
  };
  // Gegengift und Ausdauertrunk zählen zur Grenze hilfreicher Alchemika (GRW S. 144) und kommen, wenn vorhanden, aus dem Gepäck
  const gepaeck = useGepaeckTraenke();
  const alchemikum = (name: string): boolean => {
    const g = alchemikaGrenze(kon);
    const n = ps.alchemikaSeitRuhe ?? 0;
    if (g && n >= g.grenze && regelverstoss(`Schon ${n} hilfreiche Alchemika seit der letzten Ruhephase (Grenze ${g.grenze}): weitere bleiben wirkungslos (${g.quelle}).`)) return false;
    gepaeck.nimm(name);
    return true;
  };
  const imGepaeck = (name: string) => { const n = gepaeck.anzahlVon(name); return n ? ` · im Gepäck: ${n}` : ''; };
  const giftAufheben = (id: string, mit?: string) => {
    const v = (ps.vergiftungen ?? []).find((x) => x.id === id);
    if (!v || (mit && !alchemikum(mit))) return;
    const rest = (ps.vergiftungen ?? []).filter((x) => x.id !== id);
    felder({ conditions: zustaendeEntfernen(ps.conditions ?? [], v.anteile), vergiftungen: rest.length ? rest : undefined, ...(mit ? { alchemikaSeitRuhe: (ps.alchemikaSeitRuhe ?? 0) + 1 } : {}) },
      { title: mit ? `${mit}: ${v.name} aufgehoben` : `${v.name} abgeklungen`, description: mit ? 'GRW S. 191' : undefined });
  };
  /** das schwächste ausreichende Gegengift; eines aus dem Gepäck geht vor */
  const passendesGegengift = (grad: number) => {
    const l = gegengifte().filter((g) => g.bisGrad >= grad);
    return [l.find((g) => gepaeck.anzahlVon(g.name) > 0) ?? l[0]].filter(Boolean);
  };
  const heilmittel = zustandsHeilmittel();
  // Heilkunde gegen Gift und Krankheit (GRW S. 140–141): eine Probe je Vergiftung bzw. Krankheit und Tag
  const hkr = heilkundeRegeln();
  const [hkOffen, setHkOffen] = useState<string | null>(null);
  const [hkProbe, setHkProbe] = useState<ProbenErgebnis | null>(null);
  const hkFehlschlag = (folge: { schaden: number }, nach: CharacterAction[]) => (folge.schaden ? [...nach, { type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', amount: folge.schaden, maxLP } } as CharacterAction] : nach);
  const giftHeilkunde = (id: string) => {
    const v = (ps.vergiftungen ?? []).find((x) => x.id === id);
    const f = hkProbe && heilkundeFolge(hkProbe);
    if (!v || !hkProbe || !f) return;
    if (f.gelungen) {
      const rest = (ps.vergiftungen ?? []).filter((x) => x.id !== id);
      const nach: CharacterAction[] = f.herausragend && hkr ? [{ type: 'PLAY_UNDO_DAMAGE', payload: { kind: 'consumed', amount: hkr.gift.herausragend_lp, maxLP } }] : [];
      felder({ conditions: zustaendeEntfernen(ps.conditions ?? [], v.anteile), vergiftungen: rest.length ? rest : undefined },
        { title: `Heilkunde: ${v.name} aufgehoben`, description: `Bonus +${Math.max(0, hkProbe.eg)} auf die Behandlung eines Zustands aus diesem Gift${f.herausragend ? ', 1 LP sofort' : ''} (GRW S. 140)` }, nach);
    } else {
      felder({ vergiftungen: (ps.vergiftungen ?? []).map((x) => (x.id === id && f.zaehlt ? { ...x, heilkunde: true } : x)) },
        { title: `Heilkunde gegen ${v.name} misslungen`, description: f.schaden ? `${f.schaden} Schaden (GRW S. 140)` : 'zählt nicht für die Tagesgrenze (GRW S. 140)' }, hkFehlschlag(f, []));
    }
    setHkOffen(null); setHkProbe(null);
  };

  // ---------------------------------------------------------------- Krankheiten
  const kr = krankheitsRegeln();
  const [krName, setKrName] = useState(kr?.krankheiten[0]?.name ?? '');
  const [infWurf, setInfWurf] = useState<number | null>(null);
  const [kurProbe, setKurProbe] = useState<ProbenErgebnis | null>(null);
  const [zweite, setZweite] = useState(false);
  const krankheit = kr?.krankheiten.find((k) => k.name === krName);
  const infErg = krankheit && infWurf !== null ? infektion(krankheit.grad, infWurf, parseInt(kwWert, 10) || 0) : null;
  const krListe = ps.krankheiten ?? [];
  const krDef = (name: string): Krankheit | undefined => kr?.krankheiten.find((k) => k.name === name);
  /** Phase setzen: alte Wirkungen weg, neue Wirkungen (Zustand Krank, Zustände, kanalisierte LP) eintragen; Phase 0 = genesen */
  const phaseSetzen = (id: string, neuePhase: number, extra: Partial<NonNullable<PlayState['krankheiten']>[number]> = {}) => {
    const eintrag = krListe.find((x) => x.id === id);
    const def = eintrag && krDef(eintrag.name);
    if (!eintrag || !def) return;
    const max = Math.max(...def.phasen.map((p) => p.phase));
    const phase = Math.min(Math.max(0, neuePhase), max);
    let conds = zustaendeEntfernen(ps.conditions ?? [], eintrag.anteile);
    const nach: CharacterAction[] = [];
    if (eintrag.lpKanalisiert > 0) nach.push({ type: 'PLAY_KANALISIERT_FREIGEBEN', payload: { amount: eintrag.lpKanalisiert } });
    if (phase === 0) {
      const rest = krListe.filter((x) => x.id !== id);
      felder({ conditions: conds, krankheiten: rest.length ? rest : undefined }, { title: `${def.name} auskuriert`, description: 'GRW S. 177' }, nach);
      return;
    }
    const p = def.phasen.find((x) => x.phase === phase)!;
    const r = zustaendeHinzu(conds, [{ name: 'Krank' }, ...p.zustaende], `${def.name}, Phase ${phase}`, generateId);
    conds = r.conds;
    const lp = p.lp_kanalisiert ?? 0;
    if (lp > 0) nach.push({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'channeled', amount: lp, maxLP } });
    felder({ conditions: conds, krankheiten: krListe.map((x) => (x.id === id ? { ...x, phase, ruhephasen: 0, anteile: r.anteile, lpKanalisiert: lp, ...extra } : x)) },
      { title: `${def.name}: Phase ${phase}`, description: `${p.text}${p.kw_aenderung ? ` (KW ${p.kw_aenderung})` : ''}`, badge: 'Krank' }, nach);
  };

  return (
    <Dialog titel="Umwelt, Gift, Krankheit" onSchliessen={onClose} breite="breit" untertitel="Schaden von außen (GRW S. 174–178)">
      <div className="flex flex-wrap gap-1 mb-3">
        {([['umwelt', 'Feuer, Sturz, Hitze, Kälte'], ['weitere', 'Ersticken, Überanstrengung, Hunger'], ['gift', 'Gift'], ['krankheit', 'Krankheit']] as [Reiter, string][]).map(([id, t]) => (
          <Wahlknopf key={id} gewaehlt={reiter === id} className="text-xs" data-testid={`aussen-${id}`} onClick={() => setReiter(id)}>{t}</Wahlknopf>
        ))}
      </div>

      {reiter === 'umwelt' && (!q ? <p className="text-sm text-leise">Nicht im Paket.</p> : (
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-1">
            {QUELLEN.map((x) => <Wahlknopf key={x.id} gewaehlt={quelle === x.id} className="text-xs" data-testid={`quelle-${x.id}`} onClick={() => { setQuelle(x.id); setProbe(null); setKleidung(0); setSlAnpassung(0); }}>{x.text}</Wahlknopf>)}
          </div>
          {quelle === 'fall' ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-leise">Fallhöhe in m</span><Zahl wert={hoehe} setze={setHoehe} testid="fall-hoehe" name="Fallhöhe in m" />
              <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={freiwillig} onChange={(e) => setFreiwillig(e.target.checked)} /> freiwillig gesprungen (bis {q.fall.freiwillig_bis_m} m: Stufe {q.fall.freiwillig_stufe})</label>
              {abrollen.wert > 0 && <span className="text-xs text-schrift" data-testid="fall-meisterschaft">{abrollen.quellen.join(', ')}: Stufe −{abrollen.wert}</span>}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1">
              {uq!.stufen.map((s) => (
                <Wahlknopf key={s.stufe} gewaehlt={stufe === s.stufe} className="text-xs" onClick={() => setStufe(s.stufe)}>
                  {s.stufe}: {s.name ?? s.temperatur}
                </Wahlknopf>
              ))}
            </div>
          )}
          {quelle === 'brand' && (
            <div className="flex flex-wrap gap-3 text-xs">
              <label className="flex items-center gap-1"><input type="checkbox" checked={nass} onChange={(e) => setNass(e.target.checked)} /> nasse Kleidung ({q.brand.nasse_kleidung_stufe})</label>
              <label className="flex items-center gap-1"><input type="checkbox" checked={konstruktion} onChange={(e) => setKonstruktion(e.target.checked)} /> in brennender Konstruktion ({q.brand.brennende_konstruktion_stufe})</label>
              <span className="text-leise">Berührung mindestens {q.brand.beruehrung_mindestens_ticks} Ticks</span>
            </div>
          )}
          {(quelle === 'hitze' || quelle === 'kaelte') && (
            <div className="flex flex-wrap items-center gap-1 text-xs">
              <Wahlknopf gewaehlt={kleidung === 0} className="text-xs" onClick={() => setKleidung(0)}>normale Kleidung</Wahlknopf>
              {(uq!.kleidung ?? []).map((k) => <Wahlknopf key={k.name} gewaehlt={kleidung === k.stufe} className="text-xs" onClick={() => setKleidung(k.stufe)}>{k.name} ({k.stufe})</Wahlknopf>)}
              <span className="text-leise ml-2">Spielleitung:</span>
              <Knopf eng className="text-xs" onClick={() => setSlAnpassung((x) => x - 1)}>−1</Knopf>
              <span>{slAnpassung > 0 ? `+${slAnpassung}` : slAnpassung}</span>
              <Knopf eng className="text-xs" onClick={() => setSlAnpassung((x) => x + 1)}>+1</Knopf>
              {resistenz.summe > 0 && <span className="text-schrift ml-2" data-testid="umwelt-resistenz">{resistenz.quellen.join(', ')}: −{resistenz.summe}</span>}
            </div>
          )}
          <div className="rounded-knopf border border-rahmen p-2" data-testid="umwelt-stufe">
            {wirksam
              ? <><b>Stufe {wirksam.stufe}</b>: {wirksam.schaden}{wirksam.intervall ? ` je ${wirksam.intervall}` : ''}{wirksam.zustaende.length ? ` · ${zText(wirksam.zustaende)}` : ''}</>
              : 'Kein Schaden.'}
          </div>
          {wirksam && uq!.probe && <Probe key={quelle} fertigkeit={uq!.probe.fertigkeit} schwierigkeit={uq!.probe.schwierigkeit} onErgebnis={setProbe} testid="umwelt-probe" />}
          {wirksam && minderung > 0 && <div className="text-xs text-leise">Schaden −{minderung}</div>}
          {wirksam && wirksam.zustaende.length > 0 && (
            <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={mitZustand} onChange={(e) => setMitZustand(e.target.checked)} />
              Zustände anwenden{quelle === 'hitze' || quelle === 'kaelte' ? ' (nur einmal je Stufe)' : quelle === 'brand' ? ' (wenn Kleidung oder Ausrüstung brennbar)' : ''}</label>
          )}
          {wirksam && <Knopf art="gefahr" data-testid="umwelt-anwenden" onClick={umweltAnwenden}>Schaden würfeln und anwenden</Knopf>}
        </div>
      ))}

      {reiter === 'weitere' && (!q ? <p className="text-sm text-leise">Nicht im Paket.</p> : (
        <div className="space-y-4 text-sm">
          <section className="space-y-1">
            <h4 className="font-bold">Ersticken, Ertrinken</h4>
            <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={taetig} onChange={(e) => setTaetig(e.target.checked)} /> körperlich tätig oder gewürgt</label>
            <div data-testid="ersticken-dauer">Luft anhalten: {Math.floor((kon * q.ersticken.sekunden_je_kon) / (taetig ? q.ersticken.taetigkeit_teiler : 1))} Sekunden, danach je {q.ersticken.probe_alle_sekunden} Sekunden eine {fName(q.ersticken.fertigkeit)}-Probe.</div>
            <div className="flex flex-wrap items-center gap-2">
              <span>Probe {erstickenProbe}: gegen {q.ersticken.schwierigkeit + (erstickenProbe - 1) * q.ersticken.steigerung}</span>
              <Knopf eng className="text-xs" onClick={() => setErstickenProbe((n) => n + 1)}>nächste Probe</Knopf>
              <Knopf eng className="text-xs" onClick={() => setErstickenProbe(1)}>zurück</Knopf>
              <Knopf eng art="gefahr" className="text-xs" onClick={() => folge(q.ersticken.folge, 'Ersticken')}>{zText([q.ersticken.folge])}</Knopf>
            </div>
          </section>
          <section className="space-y-1">
            <h4 className="font-bold">Überanstrengung</h4>
            <div>Schwerste Arbeit ohne Folgen: {Math.max(q.ueberanstrengung.mindestens, q.ueberanstrengung.stunden_je_kon * kon * konUeber.faktor)} Stunden{konUeber.quellen.length ? ` (${konUeber.quellen.join(', ')}: KON verdoppelt)` : ''}.</div>
            <div className="flex flex-wrap items-center gap-2">
              <span>Weitere Stunde {stunde}</span>
              <Knopf eng className="text-xs" onClick={() => { setStunde((n) => n + 1); setUeberProbe(null); }}>nächste Stunde</Knopf>
              <Knopf eng className="text-xs" onClick={() => { setStunde(1); setUeberProbe(null); }}>zurück</Knopf>
            </div>
            <Probe key={`ueber-${stunde}`} fertigkeit={q.ueberanstrengung.fertigkeit} schwierigkeit={q.ueberanstrengung.schwierigkeit + (stunde - 1) * q.ueberanstrengung.steigerung} onErgebnis={setUeberProbe} testid="ueber-probe" />
            {ueberProbe && !ueberProbe.gelungen && (() => {
              const m = q.ueberanstrengung.misslungen;
              const st = m.stufe + Math.max(0, -ueberProbe.eg) * m.je_negativem_eg;
              return (
                <Knopf art="gefahr" className="text-xs" data-testid="ueber-folgen" onClick={() => { felder({ conditions: hinzu([{ name: m.zustand, stufe: st }], 'Überanstrengung').conds },
                  { title: `Überanstrengung: ${m.zustand} ${st}, ${m.betaeubung} Betäubungsschaden`, description: 'GRW S. 175', badge: `-${m.betaeubung} LP` },
                  [{ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'exhausted', amount: m.betaeubung, maxLP } }]); setUeberProbe(null); }}>
                  {m.zustand} {st} und {m.betaeubung} Betäubungsschaden
                </Knopf>
              );
            })()}
          </section>
          <section className="space-y-1">
            <h4 className="font-bold">Verhungern, Verdursten</h4>
            <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={eingeschraenkt} onChange={(e) => setEingeschraenkt(e.target.checked)} /> nur stark eingeschränkte Zufuhr</label>
            <div className="flex flex-wrap items-center gap-2">
              <span>Überlebt {kon * q.verhungern.tage_je_kon * (eingeschraenkt ? q.verhungern.eingeschraenkt_faktor : 1)} Tage</span>
              <Knopf eng art="gefahr" className="text-xs" onClick={() => folge(q.verhungern.folge, 'Verhungern')}>{zText([q.verhungern.folge])}</Knopf>
            </div>
          </section>
        </div>
      ))}

      {reiter === 'gift' && (
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-1">
            {liste.map((g) => <Wahlknopf key={g.id} gewaehlt={giftId === g.id} className="text-xs" onClick={() => { setGiftId(g.id); setGiftWurf(undefined); }}>{g.name}</Wahlknopf>)}
            <Wahlknopf gewaehlt={giftId === 'eigen'} className="text-xs" data-testid="gift-eigen" onClick={() => { setGiftId('eigen'); setGiftWurf(undefined); }}>anderes Gift</Wahlknopf>
          </div>
          {giftId === 'eigen' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              Grad <Zahl wert={eigenGrad} setze={setEigenGrad} />
              Zustand <select value={eigenZustand} onChange={(e) => setEigenZustand(e.target.value)} className="bg-flaeche border border-rahmen rounded-knopf px-1 py-0.5 text-schrift">
                {alleZustaende().map((n) => <option key={n}>{n}</option>)}
              </select>
              Dauer <input value={eigenDauer} onChange={(e) => setEigenDauer(e.target.value)} className="w-24 bg-flaeche border border-rahmen rounded-knopf px-2 py-0.5 text-schrift" />
            </div>
          )}
          {gift && <div className="text-xs text-leise">{gift.art ? `${gift.art} ` : 'Grad '}{gift.grad} / {zText(gift.zustaende)}{gift.dauer ? ` / ${gift.dauer}` : ''}</div>}
          <div className="flex flex-wrap items-center gap-2">
            <span>Körperlicher Widerstand</span><Zahl wert={kwWert} setze={setKwWert} testid="gift-kw" name="Körperlicher Widerstand" />
            <span className="text-xs text-leise">(mit Aktiver Abwehr erhöhen)</span>
          </div>
          <div className="flex gap-2">
            <Knopf eng className="text-xs" data-testid="gift-wurf" onClick={() => setGiftWurf(wuerfelAusdruck('2W10'))}>Giftwurf (2W10)</Knopf>
            <Knopf eng className="text-xs" data-testid="gift-fest" onClick={() => setGiftWurf(null)}>festes Ergebnis</Knopf>
          </div>
          {giftErg && (
            <div data-testid="gift-ergebnis" className="space-y-1">
              <div className="font-bold">{giftErg.wert} gegen {kwWert}: {giftErg.wirkt ? `wirkt (${giftErg.eg} EG) – ${zText(giftErg.zustaende)}` : 'wirkt nicht'}</div>
              {giftErg.wirkt && <Knopf art="gefahr" className="text-xs" data-testid="gift-anwenden" onClick={giftAnwenden}>Zustände anwenden</Knopf>}
            </div>
          )}
          {(ps.vergiftungen ?? []).length > 0 && (
            <div className="border-t border-rahmen pt-2 space-y-1">
              <h4 className="font-bold">Wirkende Gifte</h4>
              {(ps.vergiftungen ?? []).map((v) => (
                <div key={v.id} className="flex flex-wrap items-center gap-2" data-testid="vergiftung">
                  <span>{v.name} (Grad {v.grad}{v.dauer ? `, ${v.dauer}` : ''})</span>
                  {passendesGegengift(v.grad).map((g) => (
                    <Knopf key={g.id} eng className="text-xs" data-testid="gegengift" title={`wirkt bis Giftgrad ${g.bisGrad} (GRW S. 191)`} onClick={() => giftAufheben(v.id, g.name)}>{g.name}{imGepaeck(g.name)}</Knopf>
                  ))}
                  <Knopf eng className="text-xs" onClick={() => giftAufheben(v.id)}>abgeklungen</Knopf>
                  {hkr && (v.heilkunde
                    ? <span className="text-xs text-leise">Heilkunde heute schon versucht</span>
                    : <Knopf eng className="text-xs" data-testid="gift-heilkunde" onClick={() => { setHkOffen(hkOffen === v.id ? null : v.id); setHkProbe(null); }}>Heilkunde</Knopf>)}
                  {hkr && hkOffen === v.id && (
                    <div className="w-full flex flex-wrap items-center gap-2">
                      <Probe key={`hk-${v.id}`} fertigkeit={hkr.fertigkeit} schwierigkeit={giftSchwierigkeit(v.grad) ?? 0} onErgebnis={setHkProbe} testid="gift-heilkunde" />
                      {hkProbe && <Knopf eng className="text-xs" data-testid="gift-heilkunde-anwenden" onClick={() => giftHeilkunde(v.id)}>Ergebnis übernehmen</Knopf>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {heilmittel.length > 0 && (
            <div className="border-t border-rahmen pt-2 flex flex-wrap gap-2">
              {heilmittel.map((h) => {
                const c = (ps.conditions ?? []).find((x) => x.key === h.zustand);
                return (
                  <Knopf key={h.id} eng className="text-xs" disabled={!c} data-testid="heilmittel" title="GRW S. 191"
                    onClick={() => c && alchemikum(h.name) && felder({ alchemikaSeitRuhe: (ps.alchemikaSeitRuhe ?? 0) + 1, conditions: zustaendeEntfernen(ps.conditions ?? [], [{ id: c.id, stufe: c.level === undefined ? undefined : h.stufen }]) }, { title: `${h.name}: ${h.zustand} −${h.stufen}`, description: 'GRW S. 191' })}>
                    {h.name}: {h.zustand} −{h.stufen}{imGepaeck(h.name)}
                  </Knopf>
                );
              })}
            </div>
          )}
        </div>
      )}

      {reiter === 'krankheit' && (!kr ? <p className="text-sm text-leise">Nicht im Paket.</p> : (
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-1">
            {kr.krankheiten.map((k) => <Wahlknopf key={k.name} gewaehlt={krName === k.name} className="text-xs" onClick={() => { setKrName(k.name); setInfWurf(null); }}>{k.name} (Grad {k.grad})</Wahlknopf>)}
          </div>
          {krankheit && (
            <>
              <div className="text-xs text-leise">{krankheit.infektionsart} · Auskurieren: {fName(krankheit.auskurieren.fertigkeit)} gegen {krankheit.auskurieren.schwierigkeit} alle {krankheit.intervall_ruhephasen} Ruhephasen · höchstens {krankheit.grad * kr.hoechstdauerWochenJeGrad} Wochen{krankheit.besonderheiten ? ` · ${krankheit.besonderheiten}` : ''}</div>
              <div className="flex flex-wrap items-center gap-2">
                <span>KW</span><Zahl wert={kwWert} setze={setKwWert} name="Körperlicher Widerstand" />
                <Knopf eng className="text-xs" data-testid="infektion-wurf" onClick={() => setInfWurf(wuerfelAusdruck('2W10'))}>Infektionswurf ({kr.jeGrad * krankheit.grad} + 2W10)</Knopf>
                {infErg && <b data-testid="infektion-ergebnis">{infErg.wert}: {infErg.infiziert ? 'infiziert' : 'nicht infiziert'}</b>}
                {infErg?.infiziert && (
                  <Knopf eng art="gefahr" className="text-xs" data-testid="infektion-eintragen" onClick={() => { felder({ krankheiten: [...krListe, { id: generateId(), name: krankheit.name, phase: null, ruhephasen: 0, anteile: [], lpKanalisiert: 0 }] }, { title: `Infiziert: ${krankheit.name}`, description: 'Ausbruch nach der ersten Ruhephase (GRW S. 176)' }); setInfWurf(null); }}>
                    Infektion eintragen
                  </Knopf>
                )}
              </div>
            </>
          )}
          {krListe.length > 0 && (
            <div className="border-t border-rahmen pt-2 space-y-2">
              {krListe.map((x) => {
                const def = krDef(x.name);
                if (!def) return null;
                const p = def.phasen.find((y) => y.phase === x.phase);
                return (
                  <div key={x.id} className="rounded-knopf border border-rahmen p-2 space-y-1" data-testid="krankheit">
                    <div className="font-bold">{x.name}: {x.phase === null ? 'noch nicht ausgebrochen' : `Phase ${x.phase}`}</div>
                    {x.phase === null ? (
                      <Knopf eng className="text-xs" data-testid="krankheit-ausbruch" onClick={() => phaseSetzen(x.id, startphase(def))}>Ausbruch nach der Ruhephase</Knopf>
                    ) : (
                      <>
                        {p && <div className="text-xs">{p.text}</div>}
                        <div className="flex items-center gap-2 text-xs">
                          <span>Ruhephasen im Intervall: {x.ruhephasen}/{def.intervall_ruhephasen}</span>
                          <Knopf eng className="text-xs" data-testid="krankheit-ruhephase" onClick={() => felder({ krankheiten: krListe.map((y) => (y.id === x.id ? { ...y, ruhephasen: y.ruhephasen + 1 } : y)) }, { title: `${x.name}: Ruhephase ${x.ruhephasen + 1}/${def.intervall_ruhephasen}` })}>+1 Ruhephase</Knopf>
                        </div>
                        {hkr && !x.auskurierenBonus && (x.heilkunde
                          ? <div className="text-xs text-leise">Heilkunde heute schon versucht</div>
                          : (
                            <div className="flex flex-wrap items-center gap-2">
                              <Knopf eng className="text-xs" data-testid="krankheit-heilkunde" onClick={() => { setHkOffen(hkOffen === x.id ? null : x.id); setHkProbe(null); }}>Heilkunde</Knopf>
                              {hkOffen === x.id && <Probe key={`hk-${x.id}`} fertigkeit={hkr.fertigkeit} schwierigkeit={krankheitSchwierigkeit(def.grad) ?? 0} onErgebnis={setHkProbe} testid="krankheit-heilkunde" />}
                              {hkOffen === x.id && hkProbe && (() => {
                                const f = heilkundeFolge(hkProbe);
                                const b = krankheitBehandelt(hkProbe);
                                if (!f) return null;
                                return (
                                  <Knopf eng className="text-xs" data-testid="krankheit-heilkunde-anwenden" onClick={() => {
                                    if (b && b.phaseSenken) {
                                      phaseSetzen(x.id, (x.phase ?? 0) - b.phaseSenken, { heilkunde: true, auskurierenBonus: b.auskurierenBonus });
                                    } else if (b) {
                                      felder({ krankheiten: krListe.map((y) => (y.id === x.id ? { ...y, heilkunde: true, auskurierenBonus: b.auskurierenBonus } : y)) },
                                        { title: `Heilkunde: ${x.name} behandelt`, description: `Auskurieren sofort mit +${b.auskurierenBonus} (GRW S. 141)` });
                                    } else {
                                      felder({ krankheiten: krListe.map((y) => (y.id === x.id && f.zaehlt ? { ...y, heilkunde: true } : y)) },
                                        { title: `Heilkunde gegen ${x.name} misslungen`, description: f.schaden ? `${f.schaden} Schaden (GRW S. 141)` : 'zählt nicht für die Tagesgrenze' }, hkFehlschlag(f, []));
                                    }
                                    setHkOffen(null); setHkProbe(null);
                                  }}>Ergebnis übernehmen</Knopf>
                                );
                              })()}
                            </div>
                          ))}
                        {(x.auskurierenBonus ?? 0) > 0 && (
                          <div className="space-y-1" data-testid="auskurieren-heilkunde">
                            <div className="text-xs">Auskurieren außer der Reihe (Heilkunde, +{x.auskurierenBonus}; die Phase wird nicht schlimmer):</div>
                            <Probe key={`ak-${x.id}`} fertigkeit={def.auskurieren.fertigkeit} schwierigkeit={def.auskurieren.schwierigkeit - (x.auskurierenBonus ?? 0)} onErgebnis={setKurProbe} testid="auskurieren-hk" />
                            {kurProbe && (() => {
                              const d = Math.min(0, auskurieren(kurProbe) ?? 0);
                              return (
                                <Knopf eng className="text-xs" data-testid="auskurieren-hk-anwenden" onClick={() => {
                                  if (d) phaseSetzen(x.id, (x.phase ?? 0) + d, { auskurierenBonus: undefined });
                                  else felder({ krankheiten: krListe.map((y) => (y.id === x.id ? { ...y, auskurierenBonus: undefined } : y)) }, { title: `${x.name}: Auskurieren außer der Reihe ohne Veränderung` });
                                  setKurProbe(null);
                                }}>{d === 0 ? 'Keine Veränderung' : `${anzahl(-d, 'Phase', 'Phasen')} besser`} übernehmen</Knopf>
                              );
                            })()}
                          </div>
                        )}
                        {x.ruhephasen >= def.intervall_ruhephasen && (
                          <div className="space-y-1">
                            <Probe key={`${x.id}-${x.phase}`} fertigkeit={def.auskurieren.fertigkeit} schwierigkeit={def.auskurieren.schwierigkeit} onErgebnis={setKurProbe} testid="auskurieren" />
                            <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={zweite} onChange={(e) => setZweite(e.target.checked)} /> zweite Probe an diesem Tag</label>
                            {kurProbe && (() => {
                              const d = auskurieren(kurProbe, zweite) ?? 0;
                              return (
                                <Knopf eng className="text-xs" data-testid="auskurieren-anwenden" onClick={() => { phaseSetzen(x.id, (x.phase ?? 0) + d); setKurProbe(null); }}>
                                  {d === 0 ? 'Keine Veränderung' : d > 0 ? `${anzahl(d, 'Phase', 'Phasen')} schlimmer` : `${anzahl(-d, 'Phase', 'Phasen')} besser`} übernehmen
                                </Knopf>
                              );
                            })()}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ))}
    </Dialog>
  );
};
