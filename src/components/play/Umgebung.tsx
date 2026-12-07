/**
 * Umgebung für alle Würfe (GRW S. 169–170): Lichtverhältnisse mit Lichtquelle und Sichthindernis, Kampf im Wasser; Zone einer Überlandreise (GRW S. 154).
 * Die Modifikatoren erscheinen in den Würfeldialogen bei „Stärken & Meisterschaften“ (Licht bei Angriffen und Zaubern, Wasser bei STÄ/KON/BEW vorausgewählt).
 */
import React, { useContext } from 'react';
import { Wahlknopf } from '../../fundament';
import { CharacterContext } from '../../context/CharacterContext';
import { sonderlagen, wirksameLichtstufe, type Umgebung as UmgebungT } from '../../regelwerk/kampflage';
import { Reise } from './Reise';
import { gelaendeQuelle, gelaendeTeiler, schwimmFertigkeit, schwimmgeschwindigkeit } from '../../regelwerk/spieltisch';

export const Umgebung: React.FC = () => {
  const ctx = useContext(CharacterContext);
  const s = sonderlagen();
  const u: UmgebungT = ctx?.state?.playState?.umgebung ?? {};
  const mitGelaende = gelaendeTeiler('schwierig') !== null;
  if (!s.licht && !s.wasser && !mitGelaende) return null;
  const setze = (n: Partial<UmgebungT>) => {
    const neu = { ...u, ...n };
    const leer = !neu.licht && !neu.wasser && !neu.gelaende && !neu.zone;
    ctx?.dispatch({ type: 'PLAY_FELDER', payload: { umgebung: leer ? undefined : neu } });
  };
  const l = wirksameLichtstufe(u);
  return (
    <div className="space-y-1.5 text-xs" data-testid="umgebung">
      {s.licht && (
        <>
          <div className="flex flex-wrap gap-1" title={`Lichtverhältnisse (${s.quellen.licht})`}>
            {s.licht.stufen.map((st) => (
              <Wahlknopf key={st.stufe} gewaehlt={(u.licht ?? s.licht!.stufen[0].stufe) === st.stufe} className="text-xs" data-testid={`lichtstufe-${st.stufe}`}
                onClick={() => setze({ licht: st.stufe === s.licht!.stufen[0].stufe ? undefined : st.stufe })}>
                {st.name}{st.modifikator ? ` ${st.modifikator}` : ''}
              </Wahlknopf>
            ))}
          </div>
          {u.licht && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-leise">Lichtquelle:</span>
              <Wahlknopf gewaehlt={!u.lichtquelle} className="text-xs" onClick={() => setze({ lichtquelle: undefined })}>keine</Wahlknopf>
              {s.licht.quellen.filter((q) => q.stufe_aenderung !== undefined).map((q) => (
                <Wahlknopf key={q.name} gewaehlt={u.lichtquelle === q.name} className="text-xs" onClick={() => setze({ lichtquelle: q.name })}>
                  {q.name} ({q.stufe_aenderung}, {q.reichweite_m} m)
                </Wahlknopf>
              ))}
            </div>
          )}
          {s.licht.hindernis.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-leise">Nebel, Vorhang:</span>
              {[0, ...s.licht.hindernis].map((h) => (
                <Wahlknopf key={h} gewaehlt={(u.hindernis ?? 0) === h} className="text-xs" onClick={() => setze({ hindernis: h || undefined, licht: u.licht ?? s.licht!.stufen[0].stufe })}>
                  {h ? `+${h} Stufe${h > 1 ? 'n' : ''}` : 'keins'}
                </Wahlknopf>
              ))}
            </div>
          )}
          {l && <div data-testid="sicht-wirksam">Sicht auf Ziele: {l.name}{l.modifikator ? ` (${l.modifikator})` : ''}</div>}
        </>
      )}
      {s.wasser && (
        <div className="flex flex-wrap items-center gap-1" title={`Kampf und Handlungen im Wasser (${s.quellen.wasser})`}>
          <span className="text-leise">Wasser:</span>
          <Wahlknopf gewaehlt={!u.wasser} className="text-xs" onClick={() => setze({ wasser: undefined })}>kein</Wahlknopf>
          <Wahlknopf gewaehlt={u.wasser === 'huefthoch'} className="text-xs" data-testid="wasser-huefthoch" onClick={() => setze({ wasser: 'huefthoch' })}>hüfthoch −{s.wasser.huefthoch}</Wahlknopf>
          <Wahlknopf gewaehlt={u.wasser === 'unter_wasser'} className="text-xs" onClick={() => setze({ wasser: 'unter_wasser' })}>unter Wasser −{s.wasser.unterWasser}</Wahlknopf>
        </div>
      )}
      {u.wasser && (() => {
        // Schwimmgeschwindigkeit nach den Schwimmen-Punkten (GRW S. 129)
        const f = schwimmFertigkeit();
        const sg = f ? schwimmgeschwindigkeit(ctx?.calc?.getSkillValue(f) ?? 0) : null;
        return sg ? <div data-testid="schwimmgeschwindigkeit">Schwimmgeschwindigkeit: {sg.wert} ({sg.quelle})</div> : null;
      })()}
      {mitGelaende && (
        <div className="flex flex-wrap items-center gap-1" title={`Einfluss des Terrains (${gelaendeQuelle()})`}>
          <span className="text-leise">Gelände:</span>
          <Wahlknopf gewaehlt={!u.gelaende} className="text-xs" onClick={() => setze({ gelaende: undefined })}>normal</Wahlknopf>
          <Wahlknopf gewaehlt={u.gelaende === 'schwierig'} className="text-xs" data-testid="gelaende-schwierig" onClick={() => setze({ gelaende: 'schwierig' })}>schwierig (GSW ÷{gelaendeTeiler('schwierig')})</Wahlknopf>
          <Wahlknopf gewaehlt={u.gelaende === 'sehr_schwierig'} className="text-xs" data-testid="gelaende-sehr-schwierig" onClick={() => setze({ gelaende: 'sehr_schwierig' })}>sehr schwierig (GSW ÷{gelaendeTeiler('sehr_schwierig')})</Wahlknopf>
        </div>
      )}
      <Reise umgebung={u} setze={setze} />
    </div>
  );
};
