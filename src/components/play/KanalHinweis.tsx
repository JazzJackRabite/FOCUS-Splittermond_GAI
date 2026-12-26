/**
 * Kanalisierte Zauber (GRW S. 195–196): Wirkungsweite, offene Probe auf Entschlossenheit nach einer neuen Gesundheitsstufe,
 * Ende bei Schlaf und Bewusstlosigkeit. Regeln aus dem Paket (regelwerk/kanalisiert.ts).
 */
import React, { useContext } from 'react';
import { Knopf } from '../../fundament';
import { CharacterContext } from '../../context/CharacterContext';
import { usePlaySessionOptional } from '../../context/PlaySessionContext';
import { kanalRegeln, wirkungsweiteM } from '../../regelwerk/kanalisiert';
import { gelernteMeisterschaften, wirkungsweiteFaktor } from '../../regelwerk/meisterschaftswerte';

export const KanalHinweis: React.FC = () => {
  const ctx = useContext(CharacterContext);
  const session = usePlaySessionOptional();
  const r = kanalRegeln();
  if (!ctx || !r) return null;
  const { state, dispatch, calc } = ctx;
  const zauber = state.playState.channeledSpells ?? [];
  if (!zauber.length && !state.playState.kanalProbe) return null;
  const kz = r.wirkungsweite?.attribut === 'Mystik' ? 'MYS' : (r.wirkungsweite?.attribut ?? '').slice(0, 3).toUpperCase();
  const weite = r.wirkungsweite ? wirkungsweiteM(calc?.currentAttributes?.[kz] ?? 0) : null;
  // Meisterschaften mit größerer Wirkungsweite gelten nur für Zauber ihrer Schule
  const ms = weite === null ? [] : gelernteMeisterschaften(state);
  const weiter = zauber.flatMap((z) => { const f = wirkungsweiteFaktor(ms, z.school ?? ''); return f.quelle ? [{ name: z.name, m: weite! * f.faktor, quelle: f.quelle }] : []; });
  const ende = (state.playState.conditions ?? []).filter((c) => r.endenBei.includes(c.key));
  const probe = state.playState.kanalProbe;
  return (
    <div className="space-y-1 text-[11px]" data-testid="kanal-hinweis">
      {weite !== null && zauber.length > 0 && (
        <div className="text-leise" title={r.quelle}>Wirkungsweite je Zauber (auf andere Ziele): {kz} + {r.wirkungsweite!.plusM} m = {weite} m
          {weiter.length > 0 && <span data-testid="wirkungsweite-mehr">; {weiter.map((z) => `${z.name}: ${z.m} m (${z.quelle})`).join(', ')}</span>}</div>
      )}
      {probe && r.probe && (
        <div className="rounded-knopf border border-schaden bg-schaden-grund p-2 space-y-1 text-schrift" data-testid="kanal-probe">
          <div>
            {probe.join(', ')} erreicht: Probe auf {r.probe.fertigkeit} gegen {r.probe.schwierigkeit}. Gelungen: {r.probe.gelungen} Zauber
            {r.probe.jeEg ? ` + ${r.probe.jeEg} je EG` : ''} bleiben, die übrigen enden. Misslungen: alle enden ({r.quelle}).
          </div>
          <div className="flex flex-wrap gap-1">
            {session && <Knopf art="sekundaer" eng onClick={() => session.openFolgeprobe(r.probe!.fertigkeit, r.probe!.schwierigkeit)}>Probe würfeln</Knopf>}
            <Knopf art="neutral" eng onClick={() => dispatch({ type: 'PLAY_KANAL_PROBE', payload: null })}>Erledigt</Knopf>
          </div>
        </div>
      )}
      {ende.length > 0 && zauber.length > 0 && (
        <div className="rounded-knopf border border-schaden bg-schaden-grund p-2 text-schrift" data-testid="kanal-ende">
          {ende.map((c) => c.key).join(', ')}: kanalisierte Zauber können nicht aufrechterhalten werden ({r.quelle}).
          {session && <Knopf art="neutral" eng className="ml-2" onClick={() => zauber.forEach((z) => session.handleCancelChanneledSpell(z))}>Alle beenden</Knopf>}
        </div>
      )}
    </div>
  );
};
