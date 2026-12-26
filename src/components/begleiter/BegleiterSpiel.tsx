/**
 * Spielwerte der Begleiter: Würfeln mit den üblichen Modalen (Probe, Angriff, Zauber) und Lebenspunkte/Fokus je Begleiter.
 * Die Modale bekommen die Werte und Wundabzüge des Begleiters; Boni aus Stärken und Meisterschaften des Charakters gelten
 * nicht (der Charakter-Kontext wird für die Modale ohne Wirkungen weitergegeben), Splitterpunkte hat nur der Abenteurer.
 */
import { InitiativWurf } from '../play/InitiativWurf';
import { fokusDurchZustaende, zustandsErklaerung, zustandswerte } from '../../regelwerk/zustandswerte';
import { alleZustaende, zustandHatStufe, zustandQuelle } from '../../regelwerk/zustaende';
import React, { useContext, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { Heart, Sparkles, RotateCcw, Coffee, HeartCrack, HeartPulse, Plus, Moon } from 'lucide-react';
import { ruheAusnahme, ruhephaseBegleiter, verschnaufpauseBegleiter } from '../../regelwerk/begleiterRast';
import { ruheregeln } from '../../regelwerk/spielwirkungen';
import { gefolgeTodHinweis, verschnaufpause } from '../../regelwerk/schadenUndHeilung';
import { MarkeMitEntfernen } from './Wertekasten';
import { CharacterContext, useCharacter } from '../../context/CharacterContext';
import { usePlaySessionOptional } from '../../context/PlaySessionContext';
import { RollModal } from '../play/RollModal';
import { AttackModal, type AttackTargetConfig } from '../play/AttackModal';
import { CastSpellModal } from '../play/CastSpellModal';
import { TakeDamageModal } from '../play/TakeDamageModal';
import { HealModal } from '../play/HealModal';
import type { HeilkundeAnwendung } from '../play/HeilkundeProbe';
import { useGepaeckTraenke } from '../play/useGepaeckTraenke';
import type { RollEntry } from '../play/DiceLog';
import { aktiverKatalog } from '../../regelwerk/bruecke';
import { regelIdsErmitteln } from '../../regelwerk/ids';
import { heilkundeVerbuchen } from '../../regelwerk/heilkunde';
import { betaeubungsimmun, fokusFrei, gesundheitsfelder, gesundheitsstufen, lebenslage, schadenEintragen, type BegleiterZustand } from '../../regelwerk/vitals';
import { feiglingSchwierigkeit, kreaturWerte, kreaturWundabzug, kreaturZustaende } from '../../regelwerk/kreaturmerkmale';
import { alsMeisterschaften, festeSchwierigkeiten, kreaturMeisterschaften, mitWaffe, waffenFertigkeit, wundabzugDurchMeisterschaften, type KreaturMeisterschaft } from '../../regelwerk/kreaturmeisterschaften';
import { KreaturContext } from '../../context/KreaturContext';
import type { Begleiter, Spell, StatusCondition } from '../../types';
import type { Wertekasten } from '../../regelwerk/begleiter';
import { generateId } from '../../utils/id';
import { Auswahl, Eingabe, Knopf, Marke, TON } from '../../fundament';
import { getConditionDescription, getConditionMalus, zustandTooltip } from '../../utils/conditionModifiers';

export interface Waffe { name: string; wert: string | number; schaden: string; wgs: string; ini?: string; merkmale?: string; reichweite?: string }
export interface Aktionen {
  probe: (fertigkeit: string, wert: number) => void;
  angriff: (w: Waffe) => void;
  schaden: (w: Waffe) => void;
  /** Initiativwurf mit der Initiative der Waffe (Zustände und Wundabzug eingerechnet) */
  initiative?: (w: Waffe, initiative: number) => void;
  zaubern?: (z: Spell, schulwert: number) => void;
}

const zahl = (s: unknown) => { const n = Number.parseInt(String(s ?? '').replace(/[−–]/g, '-'), 10); return Number.isFinite(n) ? n : 0; };
const zeit = () => new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Charakter-Kontext ohne Wirkungen: so zeigen die Modale keine Boni des Abenteurers */
const OhneCharakterBoni: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const ctx = useContext(CharacterContext);
  // ohne Wirkungen des Abenteurers; Höchstbonus aus Zauberei nicht nach seinem Heldengrad (Begleiter: Heldengrad 1)
  const wert = useMemo(() => (ctx ? {
    ...ctx,
    calc: { ...ctx.calc, wirkungen: undefined, heldengrad: undefined, regelwerk: ctx.calc?.regelwerk ? { ...ctx.calc.regelwerk, hoechstbonus: undefined } : ctx.calc?.regelwerk },
  } : null), [ctx]);
  return wert ? <CharacterContext.Provider value={wert as typeof ctx & object}>{children}</CharacterContext.Provider> : <>{children}</>;
};

/** Würfelformel „2W6+3“, „1W10−1“ → Wurf */
export function wirfFormel(formel: string): { wuerfel: number[]; mod: number; summe: number; formel: string } | null {
  const f = formel.replace(/[−–]/g, '-').replace(/\s/g, '').toUpperCase();
  const m = f.match(/^(\d*)W(\d+)([+-]\d+)?/);
  if (!m) return null;
  const n = Number(m[1] || 1); const s = Number(m[2]); const mod = m[3] ? Number(m[3]) : 0;
  const wuerfel = Array.from({ length: n }, () => Math.floor(Math.random() * s) + 1);
  return { wuerfel, mod, summe: wuerfel.reduce((a, b) => a + b, 0) + mod, formel: m[0] };
}

export interface BegleiterSpielDaten {
  name: string; lp: number; fo: number; merkmale: string[]; sr?: string | number;
  /** Art und Attribute für die Rast (Konstitution, Willenskraft) */
  art?: Begleiter['art']; attribute?: Record<string, string>;
  /** Meisterschaften und Waffen (Manöver, Wundabzug), Geschwindigkeit (Zusatzschaden beim Vorstürmen) */
  meisterschaften?: KreaturMeisterschaft[]; waffen?: string[]; gsw?: number;
  /** Typen, z. B. „Tier“ (Heilkunde an anderen Wesen) */
  typen?: string[];
}

/** Würfeln und Vitalwerte eines Begleiters. Liefert die Aktionen und die Modale (im Eintrag rendern). */
export function useBegleiterSpiel(b: Begleiter, index: number, angaben: BegleiterSpielDaten) {
  const { state, dispatch } = useCharacter();
  const play = usePlaySessionOptional();
  const gepaeckTraenke = useGepaeckTraenke();
  const k = aktiverKatalog();
  const z: BegleiterZustand = b.zustand ?? {};
  const { stufen, quelle } = useMemo(() => gesundheitsstufen(k, angaben.merkmale), [k, angaben.merkmale]);
  // Merkmale der Kreatur (GRW S. 263–265): Wundabzug, Erschöpfung, Resistenzen, Feigling, Wurfarten
  const kw = useMemo(() => (b.art === 'gefolge' ? { ...kreaturWerte(angaben.merkmale, k), nurStandardwurf: null } : kreaturWerte(angaben.merkmale, k)), [k, angaben.merkmale, b.art]);
  const lageRoh = lebenslage(angaben.lp, stufen, z);
  const schmerz = useMemo(() => wundabzugDurchMeisterschaften(angaben.meisterschaften ?? [], k).wert, [angaben.meisterschaften, k]);
  const wundabzug = kreaturWundabzug(lageRoh.wundabzug, kw);
  const lage = { ...lageRoh, wundabzug: wundabzug ? Math.sign(wundabzug) * Math.max(0, Math.abs(wundabzug) - schmerz) : wundabzug };
  // Meisterschaften für den Angriffs- und Zauberdialog; Werte für den Zusatzschaden der Manöver
  const alleMs = useMemo(() => alsMeisterschaften(angaben.meisterschaften ?? []), [angaben.meisterschaften]);
  const angreiferWerte = useMemo(() => ({ STA: zahl(angaben.attribute?.STÄ), INT: zahl(angaben.attribute?.INT), GSW: angaben.gsw ?? 0 }), [angaben.attribute, angaben.gsw]);
  const zustaendeWirksam = kreaturZustaende(z.zustaende ?? [], kw);
  const [probe, setProbe] = useState<{ name: string; wert: number } | null>(null);
  const [angriff, setAngriff] = useState<AttackTargetConfig | null>(null);
  const angriffMs = useMemo(() => alsMeisterschaften(mitWaffe(angaben.meisterschaften ?? [], angriff?.weapon.name ?? '', angaben.waffen ?? [])), [angaben.meisterschaften, angaben.waffen, angriff?.weapon.name]);
  const [zauber, setZauber] = useState<{ spell: Spell; wert: number } | null>(null);
  const [lpModal, setLpModal] = useState<'schaden' | 'heilen' | null>(null);
  const [ini, setIni] = useState<{ name: string; wert: number } | null>(null);

  const setze = (zustand: BegleiterZustand) => {
    const a = { type: 'BEGLEITER_AENDERN' as const, payload: { index, aenderung: { zustand } } };
    if (play) play.dispatchWithHistory(a); else dispatch(a);
  };
  const log = (category: 'damage' | 'heal' | 'focus' | 'spell' | 'combat' | 'misc', title: string, description?: string, badge?: { text: string; variant: 'danger' | 'warning' | 'info' | 'success' | 'gold' | 'neutral' }) =>
    play?.logEintrag({ category, title: `${angaben.name}: ${title}`, description, badge });
  const wurfLog = (e: RollEntry) => play?.handleRecordRoll(e);

  const aktionen: Aktionen = {
    probe: (name, wert) => setProbe({ name, wert }),
    angriff: w => setAngriff({
      regelFertigkeit: waffenFertigkeit(w.name, !!(w.reichweite && w.reichweite !== '–'), k) ?? undefined,
      schwierigkeiten: festeSchwierigkeiten(angaben.meisterschaften ?? []),
      // Waffen mit Reichweite im Wertekasten sind Fernkampfwaffen (Zielen, Deckung, Reichweite, Ticks: Bereitmachen + Schuss)
      weapon: { name: w.name, damage: String(w.schaden).replace(/[−–]/g, '-'), wgs: zahl(w.wgs) || w.wgs, attributes: w.merkmale,
        ...(w.reichweite && w.reichweite !== '–' ? { category: 'Fernkampf', range: w.reichweite } : { category: 'Nahkampf' }) },
      skillName: `${angaben.name}: ${w.name}`, skillTotal: zahl(w.wert),
    }),
    schaden: w => {
      const r = wirfFormel(String(w.schaden));
      if (!r) { toast.error(`Schaden „${w.schaden}“ nicht lesbar`); return; }
      wurfLog({ id: generateId(), type: 'roll', timestamp: zeit(), label: `${angaben.name}: Schaden ${w.name} (${r.formel})`, d10s: r.wuerfel, baseVal: 0, modifier: r.mod, total: r.summe,
        outcome: `[${r.wuerfel.join(', ')}]${r.mod ? (r.mod > 0 ? ` + ${r.mod}` : ` − ${-r.mod}`) : ''} = ${r.summe}` });
      toast.success(`${angaben.name}, ${w.name}: ${r.summe} Schaden (${r.formel} [${r.wuerfel.join(', ')}])`);
    },
    initiative: (w, wert) => setIni({ name: w.name, wert }),
    zaubern: (spell, wert) => setZauber({ spell, wert }),
  };
  const zahlSR = zahl(angaben.sr);

  // Heilkunde-Probe des Abenteurers am Begleiter (GRW S. 139–141); wer sich in der Ruhephase nicht erholt, hat nichts davon
  const heilbar = ruheAusnahme(k, b.art)?.lp !== false;
  const heilerMs = useMemo(() => (k ? Object.values(regelIdsErmitteln(k, state).meisterschaften) : []), [k, state]);
  const heilkundeAnwenden = (a: HeilkundeAnwendung) => {
    const neu = heilkundeVerbuchen(z.heilkunde, z.zustaende ?? [], a);
    const geheilt = { ...z, heilkunde: neu.stand, ...(z.zustaende ? { zustaende: neu.zustaende } : {}), schaden: Math.max(0, (z.schaden ?? 0) - (a.lpSofort ?? 0)) };
    setze(a.schaden ? schadenEintragen(lage.gesamt, geheilt, 'consumed', a.schaden) : geheilt);
    log('heal', `Heilkunde: ${a.art === 'schaden' ? 'Schaden versorgen' : a.zustand?.key ?? ''}`, `${a.text} (GRW S. 139–140)`, { text: 'Heilkunde', variant: a.schaden ? 'danger' : 'success' });
  };

  const fokus = z.fokus ?? {};
  const modale = (
    <OhneCharakterBoni>
    <KreaturContext.Provider value={kw}>
      {probe && (
        <RollModal wuerfelnder="begleiter" skillName={`${angaben.name}: ${probe.name}`} baseValue={probe.wert} woundPenalty={lage.wundabzug} healthLevelName={lage.stufenName}
          conditions={zustaendeWirksam} splitterPoints={0} onClose={() => setProbe(null)} onRecordRoll={wurfLog} />
      )}
      {ini && <InitiativWurf begleiter={`${angaben.name} (${ini.name})`} initiative={ini.wert} onClose={() => setIni(null)} />}
      {angriff && (
        <AttackModal key={angriff.folge?.nr ?? 1} angreifer="begleiter" target={angriff} angreiferWerte={angreiferWerte}
          characterMasteries={angriffMs as never} conditions={zustaendeWirksam} woundPenalty={lage.wundabzug} splitterpunkte={0} onClose={() => setAngriff(null)} onSpendSplitterpunkt={() => {}}
          onRecordRoll={wurfLog}
          onAttackSuccess={r => {
            log('combat', r.hilfe ? `Hilfsangriff getroffen: ${r.weapon.name} · ${r.hilfe}` : `Angriff getroffen: ${r.weapon.name} (${r.eg} EG)${r.damageRoll ? ` · ${r.damageRoll.netDamage} Schaden` : ''}`,
              `Wurf ${r.totalRoll} gegen VTD ${r.targetVTD}${r.damageRoll ? ` · ${r.damageRoll.breakdownText}` : ''}`,
              { text: r.damageRoll ? `${r.damageRoll.netDamage} SP · ${r.eg} EG` : `${r.eg} EG`, variant: r.damageRoll ? 'danger' : 'success' });
            // Streiftreffer: Betäubungsschaden für den Angreifer (GRW S. 161)
            if (r.streiftrefferBetaeubung > 0 && !betaeubungsimmun(k, angaben.merkmale)) {
              setze(schadenEintragen(lage.gesamt, z, 'exhausted', r.streiftrefferBetaeubung));
              log('damage', `Streiftreffer: ${r.streiftrefferBetaeubung} Betäubungsschaden`, 'GRW S. 161', { text: `-${r.streiftrefferBetaeubung} LP`, variant: 'warning' });
            }
            setAngriff((a) => (a && r.weiter ? { ...a, folge: r.weiter } : null));
          }}
          onAttackFailure={r => {
            log('combat', r.hilfe ? `Hilfsangriff verfehlt: ${r.weapon.name} · ${r.hilfe}` : `Angriff verfehlt: ${r.weapon.name}`, `Wurf ${r.totalRoll} gegen VTD ${r.targetVTD}${r.isFumble ? ' · Patzer' : ''}`, { text: r.isFumble ? 'Patzer' : 'verfehlt', variant: 'warning' });
            setAngriff((a) => (a && r.weiter ? { ...a, folge: r.weiter } : null));
          }} />
      )}
      {zauber && (
        <CastSpellModal zaubernder="begleiter" begleiterMeisterschaften={alleMs} spell={zauber.spell} conditions={zustaendeWirksam} schoolSkillTotal={zauber.wert} schoolSkillName={zauber.spell.school}
          availableFocus={Math.max(0, fokusFrei(angaben.fo, z) - fokusDurchZustaende(angaben.fo, zustandswerte(z.zustaende ?? [])))} maxFO={angaben.fo}
          focusState={{ exhausted: fokus.erschoepft ?? 0, channeled: fokus.kanalisiert ?? 0, consumed: fokus.verzehrt ?? 0 }}
          woundPenalty={lage.wundabzug} splitterpunkte={0} onSpendSplitterpunkt={() => {}} onClose={() => setZauber(null)} onRecordRoll={wurfLog}
          onCastSuccess={r => {
            setze({ ...z, fokus: { erschoepft: (fokus.erschoepft ?? 0) + r.exhaustedFocus, kanalisiert: (fokus.kanalisiert ?? 0) + r.channeledFocus, verzehrt: (fokus.verzehrt ?? 0) + r.consumedFocus } });
            log('spell', `Zauber gewirkt: ${r.spell.name} (${r.eg} EG)`, `${r.exhaustedFocus} erschöpft, ${r.channeledFocus} kanalisiert, ${r.consumedFocus} verzehrt`,
              { text: `${r.exhaustedFocus + r.channeledFocus + r.consumedFocus} FO`, variant: 'info' });
            setZauber(null);
          }}
          onCastFailure={r => {
            setze({ ...z, fokus: { ...fokus, erschoepft: (fokus.erschoepft ?? 0) + r.exhaustedFocusLost } });
            log('spell', `Zauber misslungen: ${r.spell.name}`, `${r.exhaustedFocusLost} Fokus erschöpft`, { text: `−${r.exhaustedFocusLost} FO`, variant: 'warning' });
            setZauber(null);
          }} />
      )}
      {lpModal === 'schaden' && (
        <TakeDamageModal begleiter={angaben.name} resistenzen={kw.resistenzen} aktiveZustaende={zustaendeWirksam} stufen={stufen} maxLP={angaben.lp} derivedSR={zahlSR} armorSR={0} currentSplitterPoints={0} activeTempHP={0}
          currentHealthSlots={gesundheitsfelder(lage.gesamt, z)} onClose={() => setLpModal(null)}
          onApplyDamage={({ kind, amount, note }) => {
            if (amount <= 0) return;
            if (kind === 'exhausted' && betaeubungsimmun(k, angaben.merkmale)) {
              log('damage', `immun gegen Betäubungsschaden (${amount} ignoriert)`, note, { text: 'immun', variant: 'neutral' });
              return;
            }
            const art = kind;
            const neu = schadenEintragen(lage.gesamt, z, art, amount);
            setze(neu);
            const text = art === 'consumed' ? 'Schaden' : art === 'exhausted' ? 'Betäubungsschaden' : 'kanalisierter Schaden';
            log('damage', `${amount} ${text} erlitten`, note, { text: `−${amount} LP`, variant: 'danger' });
            // Feigling (GRW S. 264): bei jeder verlorenen Gesundheitsstufe eine Probe
            const nachher = lebenslage(angaben.lp, stufen, neu);
            if (kw.feigling && !nachher.ausser && nachher.stufe > lage.stufe) {
              const sw = feiglingSchwierigkeit(kw, nachher.stufe);
              if (sw !== null) { log('misc', `${kw.feigling.quelle}: ${kw.feigling.fertigkeit} gegen ${sw}, sonst flieht es`); toast(`${angaben.name} (${kw.feigling.quelle}): ${kw.feigling.fertigkeit}-Probe gegen ${sw}, bei Misslingen flieht es.`, { id: `feigling:${b.id}:${nachher.stufe}` }); }
            }
          }} />
      )}
      {lpModal === 'heilen' && (
        <HealModal begleiter={angaben.name} stufen={stufen} maxLP={angaben.lp} currentHealthSlots={gesundheitsfelder(lage.gesamt, z)} activeConditions={z.zustaende ?? []}
          eigeneTraenke={gepaeckTraenke.eigeneTraenke} vorrat={gepaeckTraenke.vorrat}
          heilkunde={heilbar ? {
            verbraucht: { schaden: z.heilkunde?.schaden, zustaende: z.heilkunde?.zustaende }, meisterschaften: heilerMs,
            // Gefolge gehört zu den fünf Spielerrassen: kein Zuschlag
            anderesWesen: b.art === 'gefolge' ? undefined : angaben.typen ?? [], onAnwenden: heilkundeAnwenden,
          } : undefined}
          onClose={() => setLpModal(null)}
          onApplyHeal={({ consumedHealed, exhaustedHealed, channeledHealed, kanalisiertFreigegeben = 0, conditionsToRemove = [], note, healMethod, trankId }) => {
            gepaeckTraenke.benutze(trankId);
            const summe = consumedHealed + exhaustedHealed + channeledHealed;
            const frei = Math.min(kanalisiertFreigegeben, z.kanalisiert ?? 0);
            const weg = (z.zustaende ?? []).filter((c) => conditionsToRemove.includes(c.id));
            if (summe <= 0 && frei <= 0 && !weg.length) return;
            setze({ ...z, schaden: Math.max(0, (z.schaden ?? 0) - consumedHealed), betaeubung: Math.max(0, (z.betaeubung ?? 0) - exhaustedHealed + frei), kanalisiert: Math.max(0, (z.kanalisiert ?? 0) - channeledHealed - frei),
              ...(weg.length ? { zustaende: (z.zustaende ?? []).filter((c) => !conditionsToRemove.includes(c.id)) } : {}) });
            if (weg.length) log('heal', `Zustand beendet: ${weg.map((c) => c.key).join(', ')}`, note, { text: weg.map((c) => c.key).join(', '), variant: 'success' });
            if (frei > 0) log('heal', `${frei} kanalisierte Punkte werden zu Betäubungsschaden`, 'Zustand aufgehoben (GRW S. 173)', { text: `${frei} → Betäubung`, variant: 'info' });
            if (summe > 0) log('heal', `${summe} LP geheilt${healMethod && healMethod !== 'manual' ? ` (${healMethod.replace('_', ' ')})` : ''}`, note, { text: `+${summe} LP`, variant: 'success' });
          }} />
      )}
    </KreaturContext.Provider>
    </OhneCharakterBoni>
  );

  return { aktionen, modale, lage, stufenQuelle: quelle, setze, log, zustand: z, kw, schadenModal: () => setLpModal('schaden'), heilenModal: () => setLpModal('heilen') };
}

/** Zustände eines Begleiters: dieselbe Zustandsliste wie beim Abenteurer, Abzüge über getConditionMalus */
const BegleiterZustaende: React.FC<{ spiel: ReturnType<typeof useBegleiterSpiel> }> = ({ spiel }) => {
  const { zustand: z, setze, log } = spiel;
  const [wahl, setWahl] = useState('');
  const [stufe, setStufe] = useState(1);
  const liste = z.zustaende ?? [];
  const mitStufe = zustandHatStufe(wahl);
  // Immunitäten aus den Merkmalen (GRW S. 264): solche Zustände sind nicht wählbar
  const kwImmun = spiel.kw;
  const immun = (n: string) => kwImmun?.immunZustaende?.find((i) => i.zustand === n);
  const immunText = [
    ...(kwImmun?.immunZustaende ?? []).map((i) => `${i.zustand} (${i.quelle})`),
    ...(kwImmun?.immunGift ? [`Gift (${kwImmun.immunGift})`] : []),
    ...(kwImmun?.immunFallschaden ? [`Fallschaden (${kwImmun.immunFallschaden})`] : []),
  ];
  const hinzu = () => {
    if (!wahl) return;
    const neu: StatusCondition = { id: generateId(), key: wahl, ...(mitStufe ? { level: Math.max(1, stufe) } : {}) };
    setze({ ...z, zustaende: [...liste.filter(c => c.key !== wahl), neu] });
    log('misc', `Zustand ${wahl}${mitStufe ? ` ${neu.level}` : ''}`, getConditionDescription(neu), { text: 'Zustand', variant: 'warning' });
    setWahl(''); setStufe(1);
  };
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-leise">Zustände:</span>
        {liste.length === 0 && <span className="text-leise">keine</span>}
        {liste.map(c => {
          const m = getConditionMalus(c);
          return (
            <MarkeMitEntfernen key={c.id} ton="erschoepft" titel={zustandTooltip(c)} label={`Zustand ${c.key} beenden`}
              onEntfernen={() => { setze({ ...z, zustaende: liste.filter(x => x.id !== c.id) }); log('misc', `Zustand ${c.key} beendet`); }}>
              {c.key}{c.level ? ` ${c.level}` : ''}{m && m.malus ? ` (${m.malus})` : ''}
            </MarkeMitEntfernen>
          );
        })}
      </div>
      {(() => {
        // Wirkung der Zustände (Zahlen aus den Paketeinträgen); im Wertekasten sind sie eingerechnet, hier steht die Erklärung
        const zw = zustandswerte(kwImmun ? kreaturZustaende(liste, kwImmun) : liste);
        const teile = (['VTD', 'GW', 'KW', 'GSW', 'INI', 'SR'] as const).map((w) => zustandsErklaerung(w, zw) && `${w}: ${zw.erklaerung[w]!.join(', ')}`).filter(Boolean);
        if (zw.erklaerung.FO) teile.push(`Fokus: ${zw.erklaerung.FO.join(', ')}`);
        teile.push(...zw.hinweise);
        return teile.length ? <p className="text-xs text-leise" data-testid="begleiter-zustandswerte">In die Werte eingerechnet – {teile.join(' · ')}</p> : null;
      })()}
      {immunText.length > 0 && <p className="text-xs text-leise" data-testid="begleiter-immun">Immun: {immunText.join(', ')} (GRW S. 264)</p>}
      <div className="flex flex-wrap gap-2 items-end">
        <Auswahl beschriftung="Zustand hinzufügen" beschriftungVerborgen value={wahl} onChange={e => setWahl(e.target.value)}>
          <option value="">Zustand wählen …</option>
          {alleZustaende().map(c => <option key={c} value={c} disabled={!!immun(c)} title={immun(c) ? `immun (${immun(c)!.quelle})` : `Quelle: ${zustandQuelle(c)}`}>{c}{immun(c) ? ' (immun)' : ''}</option>)}
        </Auswahl>
        {mitStufe && <Eingabe beschriftung="Stufe" beschriftungVerborgen type="number" min={1} max={5} className="w-20" value={stufe} onChange={e => setStufe(Number(e.target.value) || 1)} />}
        <Knopf disabled={!wahl} onClick={hinzu}><Plus size={14} aria-hidden />Zustand</Knopf>
      </div>
    </div>
  );
};

/** Lebenspunkte (je Gesundheitsstufe), Fokus und Zustände eines Begleiters */
export const BegleiterVitals: React.FC<{ spiel: ReturnType<typeof useBegleiterSpiel>; daten: BegleiterSpielDaten; rahmenlos?: boolean }> = ({ spiel, daten: angaben, rahmenlos }) => {
  const { lage, zustand: z, setze, log, stufenQuelle } = spiel;
  const [foMenge, setFoMenge] = useState(1);
  const k = aktiverKatalog();
  const immun = betaeubungsimmun(k, angaben.merkmale);
  const f = z.fokus ?? {};
  const frei = Math.max(0, fokusFrei(angaben.fo, z) - fokusDurchZustaende(angaben.fo, zustandswerte(z.zustaende ?? [])));
  const regeln = ruheregeln(k);
  const pause = verschnaufpause(k);
  const ausnahme = ruheAusnahme(k, angaben.art ?? 'tier');
  const aendern = (neu: BegleiterZustand, titel: string, art: 'damage' | 'heal' | 'focus', badge: string) => {
    setze(neu); log(art, titel, undefined, { text: badge, variant: art === 'damage' ? 'danger' : art === 'heal' ? 'success' : 'info' });
  };
  // Tod: von Hand eintragen, sobald der Begleiter kampfunfähig ist; aufheben nur durch einen Zauber, der Verstorbene zurückholt (Heilen)
  const tot = (z.zustaende ?? []).some((c) => c.key === 'Tod');
  const todHinweis = angaben.art === 'gefolge' ? gefolgeTodHinweis(k) : null;

  // Kästchen je Gesundheitsstufe: echter Schaden, Betäubung, kanalisiert (Bedeutung als Rahmen auf Grundton)
  const kaestchen: ('s' | 'b' | 'k' | '')[] = [];
  for (let i = 0; i < lage.gesamt; i++) {
    const s = z.schaden ?? 0; const bt = z.betaeubung ?? 0; const kn = z.kanalisiert ?? 0;
    kaestchen.push(i < s ? 's' : i < s + bt ? 'b' : i < s + bt + kn ? 'k' : '');
  }
  const farbe = { s: TON.schaden, b: TON.erschoepft, k: TON.kanalisiert, '': TON.unverletzt };

  return (
    <div className={rahmenlos ? 'space-y-4' : 'border border-rahmen rounded-knopf p-3 space-y-3 bg-flaeche'} data-testid="begleiter-vitals">
      {angaben.lp > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <Heart size={16} aria-hidden />
            <strong className="font-titel text-base">LP {lage.frei}/{lage.gesamt}</strong>
            <Marke ton={lage.ausser || lage.wundabzug ? 'schaden' : 'unverletzt'} klein>{lage.stufenName}</Marke>
            {tot && <Marke ton="schaden" klein data-testid="begleiter-tot">Tot</Marke>}
            {lage.wundabzug !== 0 && <Marke ton="schaden" klein>Wundabzug {lage.wundabzug}</Marke>}
            <span className="text-leise text-xs">{angaben.lp} je Stufe, {lage.stufen.length} Stufen{stufenQuelle ? ` (${stufenQuelle})` : ''}</span>
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Lebenspunkte">
            {lage.stufen.map((st, si) => (
              <div key={si} className="flex flex-col items-start">
                <span className="text-[11px] text-leise">{st.name}{st.wundabzug ? ` (${st.wundabzug})` : ''}</span>
                <div className="flex gap-0.5">
                  {kaestchen.slice(si * angaben.lp, (si + 1) * angaben.lp).map((x, i) => <span key={i} className={`w-3.5 h-3.5 rounded-[3px] border ${farbe[x]}`} />)}
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <Knopf art="gefahr" onClick={spiel.schadenModal}><HeartCrack size={14} aria-hidden />Schaden erleiden</Knopf>
            <Knopf art="erholung" disabled={!lage.verloren} onClick={spiel.heilenModal}><HeartPulse size={14} aria-hidden />Heilen</Knopf>
            {lage.ausser && !tot && (
              <Knopf art="gefahr" onClick={() => aendern({ ...z, zustaende: [...(z.zustaende ?? []), { id: generateId(), key: 'Tod' }] }, 'gestorben', 'damage', 'Tod')}>Tod eintragen</Knopf>
            )}
            {immun && <span className="text-leise text-xs">immun gegen Betäubungsschaden</span>}
          </div>
          {tot && todHinweis && <p className="text-xs text-schrift m-0" data-testid="begleiter-tod-hinweis">Die Spielleitung entscheidet über die Ressource Gefolge: {todHinweis}</p>}
        </div>
      )}
      {angaben.fo > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <Sparkles size={16} aria-hidden />
            <strong className="font-titel text-base">Fokus {frei}/{angaben.fo}</strong>
            {(f.erschoepft ?? 0) > 0 && <Marke ton="erschoepft" klein>erschöpft {f.erschoepft}</Marke>}
            {(f.kanalisiert ?? 0) > 0 && <Marke ton="kanalisiert" klein>kanalisiert {f.kanalisiert}</Marke>}
            {(f.verzehrt ?? 0) > 0 && <Marke ton="schaden" klein>verzehrt {f.verzehrt}</Marke>}
          </div>
          {/* Menge und die drei Arten in einer Zeile; auf dem Handy die Menge darüber */}
          <div className="grid grid-cols-3 sm:grid-cols-[4.5rem_repeat(3,minmax(0,1fr))] gap-2 items-end">
            <div className="min-w-0 col-span-3 sm:col-span-1"><Eingabe beschriftung="Menge Fokus" beschriftungVerborgen type="number" min={1} value={foMenge} onChange={e => setFoMenge(Number(e.target.value) || 1)} /></div>
            {([['erschoepft', 'erschöpfen', 'erschöpft'], ['kanalisiert', 'kanalisieren', 'kanalisiert'], ['verzehrt', 'verzehren', 'verzehrt']] as const).map(([feld, text, partizip]) => (
              <Knopf key={feld} eng disabled={frei <= 0} className="min-w-0 max-sm:text-xs"
                onClick={() => { const m = Math.min(frei, Math.max(1, foMenge)); aendern({ ...z, fokus: { ...f, [feld]: (f[feld] ?? 0) + m } }, `${m} Fokus ${partizip}`, 'focus', `−${m} FO`); }}>
                {text}
              </Knopf>
            ))}
            {(f.kanalisiert ?? 0) > 0 && (
              <Knopf className="col-span-full" onClick={() => aendern({ ...z, fokus: { ...f, kanalisiert: 0, erschoepft: (f.erschoepft ?? 0) + (f.kanalisiert ?? 0) } }, 'Kanalisierung beendet', 'focus', 'K → erschöpft')}>
                Kanalisierung beenden
              </Knopf>
            )}
          </div>
        </div>
      )}
      <BegleiterZustaende spiel={spiel} />
      <div className="flex flex-wrap gap-2">
        <Knopf art="erholung" disabled={tot} title={`${pause.minuten} Minuten: Betäubungsschaden und erschöpfter Fokus erholen sich`}
          onClick={() => { const e = verschnaufpauseBegleiter(z, k); aendern(e.zustand, `Verschnaufpause${e.teile.length ? `: ${e.teile.join(', ')}` : ''}`, 'heal', 'Pause'); }}><Coffee size={14} aria-hidden />Verschnaufpause</Knopf>
        <Knopf art="erholung" disabled={tot} title={`${regeln.ruheStunden} Stunden: Lebenspunkte aus der doppelten Konstitution, verzehrter Fokus aus der doppelten Willenskraft${ausnahme && !ausnahme.lp ? ` (keine Lebenspunkte: ${ausnahme.quelle})` : ''}`}
          onClick={() => { const e = ruhephaseBegleiter(k, angaben.art ?? 'tier', z, angaben.attribute); aendern(e.zustand, `Ruhephase${e.teile.length ? `: ${e.teile.join(', ')}` : ''}${e.hinweis ? ` – ${e.hinweis}` : ''}`, 'heal', 'Ruhe'); }}><Moon size={14} aria-hidden />Ruhephase</Knopf>
        <Knopf onClick={() => aendern({}, 'Werte zurückgesetzt (voll)', 'heal', 'voll')}><RotateCcw size={14} aria-hidden />Alles zurücksetzen</Knopf>
      </div>
    </div>
  );
};

/** Spieldaten aus einem Wertekasten (LP und FO je Stufe, Merkmale) */
export function spielDaten(b: Begleiter, w: Wertekasten | null | undefined, meisterschaften?: KreaturMeisterschaft[]): BegleiterSpielDaten {
  const merkmale = String(w?.felder?.merkmale ?? '').split(/,(?![^(]*\))/).map(x => x.trim()).filter(Boolean);
  // Golem ohne Rufname: „Golem (Mittel)“ statt nur des Korpus („Mittel“), wie im Kopf des Blatts
  return { name: b.rufname || (b.art === 'golem' ? `Golem (${b.name})` : b.name), lp: zahl(w?.abgeleitete_werte?.LP), fo: zahl(w?.abgeleitete_werte?.FO), sr: w?.abgeleitete_werte?.SR, merkmale, art: b.art, attribute: w?.attribute,
    meisterschaften: meisterschaften ?? kreaturMeisterschaften(w?.felder?.meisterschaften), waffen: (w?.waffen ?? []).map(x => x.name), gsw: zahl(w?.abgeleitete_werte?.GSW),
    typen: String(w?.felder?.typus ?? '').split(',').map((x) => x.trim()).filter(Boolean) };
}

/** Kurzanzeige im Kopf eines Begleiters: LP und Fokus */
export const VitalKurz: React.FC<{ spiel: ReturnType<typeof useBegleiterSpiel>; daten: BegleiterSpielDaten }> = ({ spiel, daten: angaben }) => {
  if (!angaben.lp) return null;
  const { lage } = spiel;
  return (
    <Marke klein ton={lage.ausser || lage.wundabzug ? 'schaden' : 'unverletzt'} title={lage.stufenName}>
      LP {lage.frei}/{lage.gesamt}{angaben.fo ? ` · FO ${fokusFrei(angaben.fo, spiel.zustand)}/${angaben.fo}` : ''}{lage.wundabzug ? ` · ${lage.wundabzug}` : ''}
    </Marke>
  );
};
