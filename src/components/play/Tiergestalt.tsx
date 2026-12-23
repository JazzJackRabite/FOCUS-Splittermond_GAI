/**
 * Tiergestalt (GRW S. 218–219): Form und Wesen wählen, Schaden anteilig übertragen (die Lebenspunkte des Tieres stehen dann
 * im Bereich „Lebenspunkte“), Verstärkung des Zaubers, Angriffe des Tieres, Hinweise (Geste und Formel, Mondzeichen, Ausrüstung bis Last 6) und auf Wunsch die Werte der Optionalregel.
 * Alle Regeln aus dem Paket (regelwerk/tiergestalt.ts).
 */
import React, { useContext, useMemo, useState } from 'react';
import { Knopf, Wahlknopf } from '../../fundament';
import { CharacterContext } from '../../context/CharacterContext';
import { aktiverKatalog } from '../../regelwerk/bruecke';
import { standardGesundheitsstufen } from '../../regelwerk/schadenUndHeilung';
import { gesteFormelMalus } from '../../regelwerk/zaubervorgang';
import { grwFertigkeitsKategorien } from '../../regelwerk/grwListen';
import { usePlaySessionOptional } from '../../context/PlaySessionContext';
import { istVerstaerkt } from '../../regelwerk/zauberwerte';
import { ausruestungInTiergestalt, gestalt as gestaltNach, gestaltLeben, moeglicheGestalten, tiergestaltLage, tiergestaltRegeln, verstaerktBonus, werteInTiergestalt } from '../../regelwerk/tiergestalt';

export const Tiergestalt: React.FC = () => {
  const ctx = useContext(CharacterContext);
  const r = useMemo(() => tiergestaltRegeln(), []);
  const [zauber, setZauber] = useState<string>('');
  const [wesen, setWesen] = useState<string>('');
  const [optional, setOptional] = useState(false);
  const [verstaerktWahl, setVerstaerkt] = useState<boolean | null>(null);
  const session = usePlaySessionOptional();
  const liste = useMemo(() => (zauber ? moeglicheGestalten(zauber) : []), [zauber]);
  if (!ctx || !r || !r.formen.length) return null;
  const { state, dispatch, calc } = ctx;
  const t = state.playState.tiergestalt;
  const gesamtHeld = (calc?.maxLP ?? 0) * standardGesundheitsstufen().length;
  const bekannt = new Set((state.spellsList ?? []).map((s) => s.name));
  const last = ausruestungInTiergestalt(state.inventory ?? []);
  const gf = gesteFormelMalus(true, true);

  if (t) {
    const g = gestaltNach(t.gestalt);
    const form = r.formen.find((f) => f.zauber === t.zauber);
    if (!g) {
      return (
        <div className="bg-flaeche rounded-karte border border-rahmen p-5" data-testid="tiergestalt">
          <p className="text-sm">Tiergestalt ohne Werte (Eintrag {t.gestalt} nicht geladen).</p>
          <Knopf art="neutral" onClick={() => dispatch({ type: 'PLAY_TIERGESTALT_ENDE', payload: { gesamtHeld, gesamtTier: 1 } })}>Zurückverwandeln</Knopf>
        </div>
      );
    }
    const tl = tiergestaltLage(t);
    const bonus = verstaerktBonus(t.zauber);
    const k = aktiverKatalog();
    const kat = grwFertigkeitsKategorien(k);
    const fert = Object.fromEntries([...kat.GENERAL, ...kat.MAGIC].map((n) => [n, calc?.getSkillValue(n) ?? 0]).filter(([, v]) => (v as number) > 0));
    const werte = t.optional && calc ? werteInTiergestalt(g, { attribute: calc.currentAttributes, abgeleitet: { ...(calc.derived as unknown as Record<string, number>), FO: calc.maxFO }, fertigkeiten: fert as Record<string, number> }) : null;
    return (
      <div className="bg-flaeche rounded-karte border border-rahmen p-5 space-y-3" data-testid="tiergestalt">
        <div className="flex justify-between items-center border-b border-gold pb-2">
          <h3 className="font-bold text-[17px] fantasy-font text-gold-hell">Tiergestalt: {g.name}</h3>
          <span className="text-xs text-leise">{form?.name ?? ''} · GRW S. 218</span>
        </div>
        {tl && (
          <div className="text-sm" data-testid="tiergestalt-lp">
            LP {tl.lage.frei} / {tl.gesamt} ({tl.lp} je Stufe) · {tl.lage.stufenName}{calc?.currentWoundPenalty ? ` · Wundabzug ${calc.currentWoundPenalty}` : ''}
            <div className="text-xs text-leise">Schaden und Heilung trägst du wie gewohnt bei den Lebenspunkten ein; sie gelten hier für das Tier.</div>
          </div>
        )}
        <ul className="text-xs text-leise leading-relaxed list-disc pl-4">
          {r.schadenAnteilig && <li>Bei der Rückverwandlung geht der Schaden anteilig auf deine Lebenspunkte über.</li>}
          {r.gesteFormelFehlen && gf !== null && <li>Zaubern ohne Geste und Formel: {gf} (im Zauberdialog vorgewählt).</li>}
          {r.mondzeichenBehalten && <li>Mondzeichen und Splitterpunkte bleiben nutzbar.</li>}
          {r.angeboreneMagieNicht && <li>Angeborene magische Fähigkeiten des Wesens gehen nicht über.</li>}
        </ul>
        <label className="flex items-center gap-2 text-sm cursor-pointer min-h-11">
          <input type="checkbox" className="h-5 w-5 accent-gold" checked={!!t.optional} data-testid="tiergestalt-optional"
            onChange={(e) => dispatch({ type: 'PLAY_TIERGESTALT_OPTIONAL', payload: { optional: e.target.checked } })} />
          Optionalregel: Werte in Tiergestalt
        </label>
        {t.optional && bonus > 0 && (
          <label className="flex items-center gap-2 text-sm cursor-pointer min-h-11">
            <input type="checkbox" className="h-5 w-5 accent-gold" checked={!!t.verstaerkt} data-testid="tiergestalt-verstaerkt"
              onChange={(e) => dispatch({ type: 'PLAY_TIERGESTALT_OPTIONAL', payload: { verstaerkt: e.target.checked } })} />
            Zauber verstärkt: +{bonus} auf die Fertigkeiten des Tieres
          </label>
        )}
        {werte && (
          <div className="text-xs space-y-1" data-testid="tiergestalt-werte">
            <div>{werte.attribute.map((a) => `${a.kuerzel} ${a.wert}${a.quelle === 'tier' ? '*' : ''}`).join(' · ')}</div>
            <div>{werte.abgeleitet.map((a) => `${a.kuerzel} ${a.wert}${a.quelle === 'tier' ? '*' : ''}`).join(' · ')}</div>
            <div>Fertigkeiten: {werte.fertigkeiten.filter((f) => f.quelle !== 'spielleitung').map((f) => `${f.name} ${f.wert + (f.quelle === 'tier' && t.verstaerkt ? bonus : 0)}${f.quelle === 'tier' ? '*' : ''}`).join(', ')}</div>
            {werte.fertigkeiten.some((f) => f.quelle === 'spielleitung') && (
              <div className="text-leise">Nach Entscheid der Spielleitung: {werte.fertigkeiten.filter((f) => f.quelle === 'spielleitung').map((f) => `${f.name} ${f.wert}`).join(', ')}</div>
            )}
            {werte.meisterschaften.length > 0 && <div>Meisterschaften*: {werte.meisterschaften.join(', ')}</div>}
            {werte.merkmale.length > 0 && <div>Merkmale*: {werte.merkmale.join(', ')}{werte.ohneMerkmale.length ? ` (nicht: ${werte.ohneMerkmale.join(', ')})` : ''}</div>}
            {(werte.waffen ?? []).map((w) => (
              <div key={w.name} className="flex flex-wrap items-center gap-2">
                <span>Angriff* {w.name}: {w.wert}, {w.schaden}, WGS {w.wgs}{w.merkmale && w.merkmale !== '–' ? `, ${w.merkmale}` : ''}</span>
                {session && Number.isFinite(parseInt(String(w.wert), 10)) && (
                  <Knopf eng className="text-xs" data-testid={`tiergestalt-angriff-${w.name}`} onClick={() => session.setAttackTarget({
                    weapon: { name: `${g.name}: ${w.name}`, damage: String(w.schaden).replace(/[−–]/g, '-'), wgs: parseInt(String(w.wgs), 10) || w.wgs, attributes: w.merkmale === '–' ? '' : w.merkmale,
                      ...(w.reichweite && w.reichweite !== '–' ? { category: 'Fernkampf', range: w.reichweite } : { category: 'Nahkampf', range: 'Nahkampf' }) },
                    skillName: `${g.name}: ${w.name}`, skillTotal: parseInt(String(w.wert), 10),
                  })}>Angreifen …</Knopf>
                )}
              </div>
            ))}
            <div className="text-leise">* vom Tier übernommen, nicht neu berechnet (GRW S. 218–219)</div>
          </div>
        )}
        <Knopf art="sekundaer" data-testid="tiergestalt-ende"
          onClick={() => dispatch({ type: 'PLAY_TIERGESTALT_ENDE', payload: { gesamtHeld, gesamtTier: tl?.gesamt ?? 1 } })}>Zurückverwandeln</Knopf>
      </div>
    );
  }

  // läuft der Zauber schon (kanalisiert, verstärkt gewirkt), ist die Verstärkung vorgewählt
  const formName = r.formen.find((f) => f.zauber === zauber)?.name;
  const aktiv = (state.playState.channeledSpells ?? []).find((s) => s.name === formName);
  const bonusWahl = verstaerktBonus(zauber || undefined);
  const verstaerkt = verstaerktWahl ?? (!!aktiv && istVerstaerkt(aktiv));
  const g = wesen ? gestaltNach(wesen) : null;
  // ohne gelernten Verwandlungszauber (etwa für die Gestalt durch einen Strukturgeber) eingeklappt
  const kannSelbst = r.formen.some((f) => bekannt.has(f.name));
  return (
    <details className="bg-flaeche rounded-karte border border-rahmen p-5 space-y-3" data-testid="tiergestalt" open={kannSelbst || undefined}>
      <summary className="flex justify-between items-center gap-3 cursor-pointer [&::-webkit-details-marker]:hidden">
        <h3 className="font-bold text-[17px] fantasy-font text-gold-hell">In Tiergestalt verwandeln</h3>
        <span className="text-xs text-leise">{kannSelbst ? 'GRW S. 218' : 'nicht gelernt'} ▾</span>
      </summary>
      <div className="flex flex-wrap gap-1">
        {r.formen.map((f) => (
          <Wahlknopf key={f.zauber} gewaehlt={zauber === f.zauber} className="text-xs" data-testid={`form-${f.zauber.split(':').pop()}`}
            onClick={() => { setZauber(f.zauber); setWesen(''); }}>
            {f.name}{bekannt.has(f.name) ? '' : ' (nicht gelernt)'}
          </Wahlknopf>
        ))}
      </div>
      {zauber && (
        liste.length ? (
          <select className="w-full bg-erhoeht border border-rahmen rounded-knopf px-2 py-2 text-sm text-schrift min-h-11" aria-label="Wesen"
            data-testid="tiergestalt-wesen" value={wesen} onChange={(e) => setWesen(e.target.value)}>
            <option value="">– Wesen wählen –</option>
            {liste.map((x) => <option key={x.id} value={x.id}>{x.name} (GK {x.gk}{x.quelle !== 'GRW' ? `, ${x.quelle}` : ''})</option>)}
          </select>
        ) : <p className="text-xs text-leise">Kein passendes Wesen in den geladenen Paketen.</p>
      )}
      {last.hoechstens !== null && (
        <p className={`text-xs ${last.zuViel ? 'text-schrift' : 'text-leise'}`} data-testid="tiergestalt-last">
          Getragene Ausrüstung: Last {last.last} – mit verwandelt wird höchstens Last {last.hoechstens}{last.zuViel ? '; der Rest bleibt zurück.' : '.'}
        </p>
      )}
      <label className="flex items-center gap-2 text-sm cursor-pointer min-h-11">
        <input type="checkbox" className="h-5 w-5 accent-gold" checked={optional} onChange={(e) => setOptional(e.target.checked)} />
        Optionalregel: Werte in Tiergestalt
      </label>
      {optional && bonusWahl > 0 && (
        <label className="flex items-center gap-2 text-sm cursor-pointer min-h-11">
          <input type="checkbox" className="h-5 w-5 accent-gold" checked={verstaerkt} data-testid="tiergestalt-verstaerkt" onChange={(e) => setVerstaerkt(e.target.checked)} />
          Zauber verstärkt: +{bonusWahl} auf die Fertigkeiten des Tieres
        </label>
      )}
      <Knopf art="primaer" disabled={!g} data-testid="tiergestalt-beginn"
        onClick={() => { if (!g) return; const l = gestaltLeben(g); dispatch({ type: 'PLAY_TIERGESTALT_BEGINN', payload: { gestalt: g.id, zauber, gesamtHeld, gesamtTier: l.lp * l.stufen.length, optional, verstaerkt } }); }}>
        Verwandeln
      </Knopf>
    </details>
  );
};
