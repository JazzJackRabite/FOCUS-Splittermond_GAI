/** Im Sattel oder zu Fuß (GRW S. 133, Bestienmeister S. 26–28): Reittier wählen, auf- und absitzen, Probe, um oben zu bleiben. */
import React, { useMemo, useState } from 'react';
import { Knopf, Wahlknopf } from '../../fundament';
import { useCharacter } from '../../context/CharacterContext';
import { usePlaySessionOptional } from '../../context/PlaySessionContext';
import { aufsitzen, malusGegenReiter, sattelprobe, sturz } from '../../regelwerk/beritten';
import { istReittier } from '../../regelwerk/begleiter';
import { aktiverKatalog } from '../../regelwerk/bruecke';
import { KAMPFPOSITION_LIEGEND } from '../../regelwerk/zustaende';
import { gelernteMeisterschaften } from '../../regelwerk/meisterschaftswerte';
import { nTicks } from '../../regelwerk/tickText';
import type { Beritten } from '../../types';
import { generateId } from '../../utils/id';
import { begleiterAnsicht, begleiterTitel } from '../begleiter/ansicht';
import { besitzerBerechnen } from '../begleiter/besitzer';
import { MitFigur } from './FigurBewegen';

const feld = 'w-16 bg-seite border border-rahmen rounded-knopf px-1 min-h-9 text-schrift';
const FREMD = '';

export const Reiten: React.FC = () => {
  const { state, calc, dispatch } = useCharacter(), session = usePlaySessionOptional();
  const k = aktiverKatalog(), b = state.playState.beritten;
  const ms = useMemo(() => gelernteMeisterschaften(state, k), [state, k]);
  const tiere = useMemo(() => {
    if (!k) return [];
    const besitzer = besitzerBerechnen(k, state, calc);
    return (state.begleiter ?? []).filter((t) => t.art === 'tier' && istReittier(k, t))
      .map((t) => ({ name: begleiterTitel(t), gsw: Number(begleiterAnsicht(k, t, besitzer).w?.abgeleitete_werte?.GSW) || undefined }));
  }, [k, state, calc]);
  const [wahl, setWahl] = useState<string | null>(null), [schaden, setSchaden] = useState('');
  const auf = aufsitzen(ms, k), fall = sturz(k), gegen = malusGegenReiter(ms);
  const setze = (n: Beritten | undefined) => dispatch({ type: 'PLAY_FELDER', payload: { beritten: n } });
  const melde = (title: string, description?: string) => session?.logEintrag({ category: 'combat', title, description });
  const dauer = auf ? ` (${nTicks(auf.ticks)})` : '';

  if (!b) {
    const tier = tiere.find((t) => t.name === (wahl ?? tiere[0]?.name));
    return (
      <div className="flex flex-wrap items-center gap-1.5" data-testid="reiten">
        {tiere.map((t) => <Wahlknopf key={t.name} className="text-xs" gewaehlt={tier === t} onClick={() => setWahl(t.name)}>{t.name}{t.gsw ? `, GSW ${t.gsw}` : ''}</Wahlknopf>)}
        {tiere.length > 0 && <Wahlknopf className="text-xs" gewaehlt={!tier} onClick={() => setWahl(FREMD)}>anderes Reittier</Wahlknopf>}
        <MitFigur vorgang={{ aktiv: !!auf, ticks: auf?.ticks ?? null }}>{(bewege) => (
          <Knopf eng className="text-xs" data-testid="aufsitzen" title={auf?.quelle} onClick={() => { bewege(); setze({ ...(tier ? { reittier: tier.name } : {}), ...(tier?.gsw ? { gsw: tier.gsw } : {}) }); melde('Aufgesessen', tier?.name); }}>Aufsitzen{dauer}</Knopf>
        )}</MitFigur>
      </div>
    );
  }

  const probe = (n: number) => {
    const p = sattelprobe(n, k);
    if (!p || !session) return;
    setze({ ...b, sattelprobe: p.schwierigkeit });
    session.openErgebnisProbe(p.fertigkeit, p.schwierigkeit, (e) => (e.gelungen ? setze({ ...b, sattelprobe: undefined }) : stuerzen()), { titel: 'Im Sattel bleiben', ergebnis: { success: 'Du bleibst oben.', failure: 'Du stürzt vom Reittier.' } });
  };
  const stuerzen = () => {
    setze(undefined); dispatch({ type: 'PLAY_HALTUNG', payload: { haltung: KAMPFPOSITION_LIEGEND, id: generateId() } });
    melde('Vom Reittier gestürzt', `liegt${fall ? `; Fallschaden üblicherweise Stufe ${fall.stufe} (${fall.quelle})` : ''}`);
  };
  const offen = b.sattelprobe, p0 = sattelprobe(0, k);
  return (
    <div className="space-y-1.5" data-testid="reiten">
      <div className="flex flex-wrap items-center gap-1.5">
        <strong>{b.reittier ?? 'Im Sattel'}</strong>
        <label className="flex items-center gap-1">GSW des Reittiers
          <input type="number" min={0} inputMode="numeric" className={feld} data-testid="reittier-gsw" value={b.gsw ?? ''} onChange={(e) => setze({ ...b, gsw: Number(e.target.value) > 0 ? Math.trunc(Number(e.target.value)) : undefined })} /></label>
        <Wahlknopf className="text-xs" gewaehlt={!b.bewegt} onClick={() => setze({ ...b, bewegt: undefined })}>steht</Wahlknopf>
        <Wahlknopf className="text-xs" gewaehlt={!!b.bewegt} data-testid="reittier-bewegt" onClick={() => setze({ ...b, bewegt: true })}>bewegt sich</Wahlknopf>
        <MitFigur vorgang={{ aktiv: !!auf, ticks: auf?.ticks ?? null }}>{(bewege) => (
          <Knopf eng className="text-xs" data-testid="absitzen" title={auf?.quelle} onClick={() => { bewege(); setze(undefined); melde('Abgesessen'); }}>Absitzen{dauer}</Knopf>
        )}</MitFigur>
      </div>
      {gegen && <div className="text-leise">{gegen.quelle}: Fußkämpfer −{gegen.wert} im Nahkampf gegen dich</div>}
      {p0 && (offen !== undefined ? (
        <div className="rounded-knopf border border-schaden bg-schaden-grund p-2 space-y-1 text-schrift" data-testid="sattelprobe">
          <div>Im Sattel bleiben: Probe auf {p0.fertigkeit} gegen {offen} ({p0.quelle}).</div>
          <div className="flex flex-wrap gap-1">
            {session && <Knopf art="sekundaer" eng data-testid="sattelprobe-wuerfeln" onClick={() => probe(offen - p0.schwierigkeit)}>Probe würfeln</Knopf>}
            <Knopf eng data-testid="sattelprobe-gelungen" onClick={() => setze({ ...b, sattelprobe: undefined })}>Gelungen</Knopf>
            <Knopf art="gefahr" eng data-testid="sattelprobe-misslungen" onClick={stuerzen}>Misslungen: gestürzt</Knopf>
          </div>
        </div>
      ) : session && (
        <div className="flex flex-wrap items-center gap-1.5" title={p0.quelle}>
          <label className="flex items-center gap-1 text-leise">Reittier verliert eine Gesundheitsstufe, Schaden
            <input type="number" min={0} inputMode="numeric" className={feld} data-testid="reittier-schaden" value={schaden} onChange={(e) => setSchaden(e.target.value)} /></label>
          <Knopf eng className="text-xs" disabled={!(Number(schaden) > 0)} data-testid="reittier-sattelprobe" onClick={() => { probe(Math.trunc(Number(schaden))); setSchaden(''); }}>Im Sattel bleiben …</Knopf>
          <Knopf eng className="text-xs" data-testid="gestuerzt" onClick={stuerzen}>Gestürzt</Knopf>
        </div>
      ))}
    </div>
  );
};
