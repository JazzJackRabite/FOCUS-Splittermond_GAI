/**
 * Splittergaben außerhalb der Würfeldialoge (GRW S. 81–83), in der Splitterpunkte-Karte:
 * - Widerstand: ein Widerstandswert steigt gegen eine Probe (mit Resonanz eines Gefährten höher), bis „Probe vorbei“.
 * - Mondzeichen: Gaben ohne Würfel (eigene, verstärkte, geheime) mit ihrer Wirkung; Segen wirkt in der nächsten
 *   Ruhephase, Blutiges Antlitz (geheim) auf den Wundabzug. Was Initiative oder Ticks betrifft, steht im Protokoll.
 * - Resonanz: Splitterpunkte überlassen oder bekommen, Gabe eines Gefährten verstärken, geheime Gaben eines Gefährten.
 * Alle Zahlen kommen aus dem Paket.
 */
import { nTicks } from '../../regelwerk/tickText';
import React, { useContext, useState } from 'react';
import { Moon, Shield, Users } from 'lucide-react';
import { Knopf, Wahlknopf } from '../../fundament';
import { CharacterContext } from '../../context/CharacterContext';
import { usePlaySession } from '../../context/PlaySessionContext';
import { geheimeGaben, mondgabe, type GeheimeGabe, type Mondgabe, type MondgabeStufe } from '../../regelwerk/grwListen';
import { resonanzFuer } from '../../regelwerk/resonanz';
import { splittergabe } from '../../regelwerk/schadenUndHeilung';
import type { CharacterAction } from '../../types';

/** Gaben, die im Würfel-, Schadens- oder Zauberdialog wirken (dort eingesetzt) */
const IM_DIALOG = new Set(['sicherheit_beide_addieren', 'sicherheit_drei_addieren', 'risiko_zweitniedrigster_neu', 'risiko_niedrigster_neu',
  'wundabzug_als_bonus', 'risiko_wuerfel_beiseite', 'schaden_fokus_umleiten', 'verzehrung_zu_erschoepfung']);
/** geheime Gaben eines Gefährten, die im Würfeldialog wirken */
const FREMD_IM_DIALOG = new Set(['sicherheit_als_standard', 'risiko_zweitniedrigster_neu', 'einen_wuerfel_neu', 'beiseite_wuerfel_nutzen', 'fertigkeitspunkte_verleihen']);

/** Wirkungstext einer Gabe ohne Würfel; Zahlen aus dem Paket */
export function gabenWirkung(art: string | undefined, w: MondgabeStufe & { ruhephaseRegenerationen?: number }): string {
  switch (art) {
    case 'ueberraschung_aufheben': return `keine Überraschung, Initiative +${w.initiativeBonus} im Hinterhalt`;
    case 'kampfhandlung_kuerzer': return `eine Kampfhandlung ${nTicks(w.ticks ?? 0)} kürzer (mindestens ${w.mindestensTicks})`;
    case 'fertigkeitspunkte_verleihen': return 'Fertigkeitspunkte für eine Probe an einen Gefährten verliehen';
    case 'fertigkeitswert_verleihen': return 'kompletten Fertigkeitswert für eine Probe an einen Gefährten verliehen';
    case 'gegnerprobe_wiederholen': return `Spielleitung wiederholt eine Probe gegen dich${w.malus ? ` mit −${w.malus}` : ''}; die zweite gilt`;
    case 'dauer_halbieren': case 'dauer_dritteln': return `nächste Ruhephase ${w.ruhephaseRegenerationen}× regenerieren; Gift-, Krankheits- und Pausendauer geteilt durch ${w.ruhephaseRegenerationen}`;
    case 'initiative_tauschen': return 'Initiative-Ergebnisse mit einem Gefährten getauscht';
    case 'gefaehrte_zuerst': return 'ein Gefährte handelt auf seinem Tick-Feld als Erster';
    case 'sicherheit_als_standard': return 'ein Gefährte wertet einen Sicherheitswurf als Standardwurf';
    case 'risiko_zweitniedrigster_neu': return 'ein Gefährte wirft den zweitniedrigsten Würfel einer Risiko-Probe neu';
    case 'zauberkosten_umlenken': return 'Kosten eines Zaubers eines Gefährten übernommen';
    case 'beiseite_wuerfel_nutzen': return 'ein Gefährte nutzt einen beiseitegelegten Würfel';
    case 'einen_wuerfel_neu': return 'ein Gefährte wirft einen Würfel neu';
    case 'reise_als_ruhephase': return 'ein Gefährte rechnet leichte Tätigkeit als Ruhephase an';
    default: return '';
  }
}

export const Splittergaben: React.FC = () => {
  const ctx = useContext(CharacterContext);
  const session = usePlaySession();
  const ps = ctx?.state?.playState;
  const sp = ps?.splitterPoints ?? 0;
  const hg = ctx?.calc?.heldengrad?.nr ?? 1;
  const res = resonanzFuer(hg);
  const widerstand = splittergabe('Widerstand');
  const g = mondgabe(ctx?.state?.moonSign);
  const [wResonanz, setWResonanz] = useState(false);
  const [fremdWundabzug, setFremdWundabzug] = useState('');
  if (!ps) return null;

  const ausgeben = (kosten: number, titel: string, beschreibung: string, danach?: () => void) => {
    if (sp < kosten) return;
    session.logAndDispatch(
      { type: 'PLAY_SET_SPLITTER', payload: sp - kosten },
      { category: 'splitter', title: titel, description: `${beschreibung} · ${sp - kosten} SP übrig`, badge: { text: `-${kosten} SP`, variant: 'gold' } },
    );
    danach?.();
  };
  const felder = (payload: Extract<CharacterAction, { type: 'PLAY_FELDER' }>['payload']) => ctx?.dispatch({ type: 'PLAY_FELDER', payload });

  const wb = ps.widerstandBonus;
  const wPunkte = widerstand ? (wResonanz && res ? res.verstaerkung.widerstand : widerstand.punkte) : 0;

  // eigene Gaben ohne Würfel: normal und verstärkt
  const eigene: { stufe: string; kosten: number; art?: string; werte: MondgabeStufe; text: string }[] = [];
  if (g && !IM_DIALOG.has(g.art)) eigene.push({ stufe: 'Gabe', kosten: g.kosten, art: g.art, werte: g as Mondgabe & MondgabeStufe, text: g.text });
  if (g?.verstaerkt && hg >= g.verstaerkt.abHeldengrad && g.verstaerkt.art && !IM_DIALOG.has(g.verstaerkt.art)) {
    eigene.push({ stufe: 'Verstärkt', kosten: g.verstaerkt.kosten, art: g.verstaerkt.art, werte: g.verstaerkt, text: g.verstaerkt.text });
  }
  const geheim = g?.geheim && hg >= g.geheim.abHeldengrad ? g.geheim : undefined;
  const fremde: GeheimeGabe[] = res ? geheimeGaben().filter((x) => x.zeichen !== g?.name && x.art && !FREMD_IM_DIALOG.has(x.art)) : [];

  return (
    <div className="space-y-3 text-xs" data-testid="splittergaben">
      {/* Widerstand */}
      {widerstand && (
        <div className="space-y-1.5">
          {wb ? (
            <div className="flex flex-wrap items-center gap-2" data-testid="widerstand-aktiv">
              <span className="font-bold text-schrift"><Shield size={13} className="inline mr-1" />{wb.wert} +{wb.punkte} gegen eine Probe</span>
              <Knopf eng className="text-xs" data-testid="widerstand-ende" onClick={() => felder({ widerstandBonus: undefined })}>Probe vorbei</Knopf>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5" title={`${widerstand.text} (${widerstand.quelle})`}>
              <span className="font-bold text-leise"><Shield size={13} className="inline mr-1" />Widerstand +{wPunkte} (1 SP):</span>
              {(['VTD', 'KW', 'GW'] as const).map((w) => (
                <Knopf key={w} eng className="text-xs" disabled={sp < 1} data-testid={`sp-widerstand-${w}`}
                  onClick={() => ausgeben(1, `Widerstand: ${w} +${wPunkte}${wResonanz ? ' (Resonanz)' : ''}`, `Splittergabe gegen eine Probe (${widerstand.quelle})`,
                    () => { felder({ widerstandBonus: { wert: w, punkte: wPunkte } }); setWResonanz(false); })}>
                  {w}
                </Knopf>
              ))}
              {res && (
                <Wahlknopf gewaehlt={wResonanz} className="text-xs" data-testid="widerstand-resonanz" onClick={() => setWResonanz((x) => !x)}
                  title={`Ein Gefährte verstärkt die Splittergabe (Resonanz, ${res.quelle})`}>Resonanz</Wahlknopf>
              )}
            </div>
          )}
        </div>
      )}

      {/* Mondzeichen */}
      {g && (eigene.length > 0 || geheim || ps.segenRegenerationen || ps.wundabzugUebernommen) && (
        <div className="space-y-1.5" data-testid="mondzeichen-gaben">
          <div className="font-bold text-leise"><Moon size={13} className="inline mr-1" />Mondzeichen {g.name}</div>
          {eigene.map((e) => (
            <Knopf key={e.stufe} eng className="text-xs w-full justify-start text-left" title={e.text} disabled={sp < e.kosten} data-testid={`mondzeichen-${e.stufe === 'Gabe' ? 'gabe' : 'verstaerkt'}`}
              onClick={() => ausgeben(e.kosten, `Mondzeichen ${g.name}${e.stufe === 'Gabe' ? '' : ' verstärkt'}`, gabenWirkung(e.art, e.werte) || e.text,
                e.art === 'dauer_halbieren' || e.art === 'dauer_dritteln' ? () => felder({ segenRegenerationen: (e.werte as { ruhephaseRegenerationen?: number }).ruhephaseRegenerationen }) : undefined)}>
              {e.stufe}: {gabenWirkung(e.art, e.werte) || e.text} ({e.kosten} SP)
            </Knopf>
          ))}
          {ps.segenRegenerationen ? (
            <div className="text-schrift" data-testid="segen-aktiv">Nächste Ruhephase: {ps.segenRegenerationen}× regenerieren
              <Knopf eng className="text-xs ml-2" onClick={() => felder({ segenRegenerationen: undefined })}>zurücknehmen</Knopf></div>
          ) : null}
          {geheim && geheim.art === 'wundabzuege_uebernehmen' && (
            ps.wundabzugUebernommen ? (
              <div className="text-schrift" data-testid="wundabzug-uebernommen">Wundabzug eines Gefährten übernommen: {ps.wundabzugUebernommen}
                <Knopf eng className="text-xs ml-2" onClick={() => felder({ wundabzugUebernommen: undefined })}>Ende (höchstens eine Stunde)</Knopf></div>
            ) : (
              <label className="flex flex-wrap items-center gap-1.5" title={geheim.text}>
                <span>Geheime Gabe: Wundabzug eines Gefährten übernehmen</span>
                <input type="number" max={0} value={fremdWundabzug} placeholder="z. B. −2" onChange={(e) => setFremdWundabzug(e.target.value)}
                  className="w-16 px-2 py-1 rounded-knopf border border-rahmen bg-erhoeht text-schrift" data-testid="fremder-wundabzug" />
                <Knopf eng className="text-xs" disabled={sp < geheim.kosten || !(Number(fremdWundabzug) < 0)}
                  onClick={() => ausgeben(geheim.kosten, `Geheime Gabe ${g.name}`, `Wundabzug ${fremdWundabzug} eines Gefährten übernommen (jeder Beteiligte ${geheim.kosten} SP)`,
                    () => { felder({ wundabzugUebernommen: -Math.abs(Number(fremdWundabzug)) }); setFremdWundabzug(''); })}>
                  ({geheim.kosten} SP)
                </Knopf>
              </label>
            )
          )}
          {geheim && geheim.art !== 'wundabzuege_uebernehmen' && geheim.art !== 'fertigkeitspunkte_verleihen' && (
            <Knopf eng className="text-xs w-full justify-start text-left" title={geheim.text} disabled={sp < geheim.kosten} data-testid="mondzeichen-geheim"
              onClick={() => ausgeben(geheim.kosten, `Geheime Gabe ${g.name}`, `${gabenWirkung(geheim.art, {}) || geheim.text} (jeder Beteiligte ${geheim.kosten} SP)`)}>
              Geheime Gabe: {gabenWirkung(geheim.art, {}) || geheim.text} ({geheim.kosten} SP)
            </Knopf>
          )}
        </div>
      )}

      {/* Resonanz */}
      {res && (
        <div className="space-y-1.5" data-testid="resonanz">
          <div className="font-bold text-leise"><Users size={13} className="inline mr-1" />Resonanz ({res.quelle})</div>
          <div className="flex flex-wrap gap-1.5">
            <Knopf eng className="text-xs" disabled={sp < res.ueberlassenJePunkt} data-testid="resonanz-ueberlassen"
              title="Einem Splitterträger ohne Splitterpunkte für seine Splittergabe Punkte überlassen"
              onClick={() => ausgeben(res.ueberlassenJePunkt, 'Resonanz: Splitterpunkt überlassen', `${res.ueberlassenJePunkt} eigene Punkte für 1 Punkt eines Gefährten`)}>
              Gefährten 1 SP überlassen ({res.ueberlassenJePunkt} SP)
            </Knopf>
            <Knopf eng className="text-xs" disabled={sp < res.verstaerkungKosten} data-testid="resonanz-verstaerken"
              title="Die allgemeine Splittergabe, die ein Gefährte gerade einsetzt, verstärken"
              onClick={() => ausgeben(res.verstaerkungKosten, 'Resonanz: Splittergabe eines Gefährten verstärkt',
                `Probe/Widerstand +${res.verstaerkung.probenbonus}/+${res.verstaerkung.widerstand}, Schadensminderung ${res.verstaerkung.schadensminderung}`)}>
              Gabe eines Gefährten verstärken ({res.verstaerkungKosten} SP)
            </Knopf>
            {sp === 0 && (
              <Knopf eng className="text-xs" data-testid="resonanz-bekommen"
                title={`Ein Gefährte überlässt dir einen Splitterpunkt; er zahlt ${res.ueberlassenJePunkt}`}
                onClick={() => session.logAndDispatch({ type: 'PLAY_SET_SPLITTER', payload: 1 },
                  { category: 'splitter', title: 'Resonanz: Splitterpunkt von einem Gefährten', description: `Ein Gefährte zahlt ${res.ueberlassenJePunkt} SP für deinen Punkt`, badge: { text: '+1 SP', variant: 'gold' } })}>
                1 SP von einem Gefährten
              </Knopf>
            )}
          </div>
          {ps.wundabzugGetragen ? (
            <div className="text-schrift" data-testid="wundabzug-getragen">Ein Gefährte trägt deine Wundabzüge
              <Knopf eng className="text-xs ml-2" onClick={() => felder({ wundabzugGetragen: undefined })}>Ende</Knopf></div>
          ) : null}
          {fremde.length > 0 && (
            <details>
              <summary className="cursor-pointer text-leise">Geheime Gabe eines Gefährten</summary>
              <div className="flex flex-col gap-1 mt-1">
                {fremde.map((x) => (
                  <Knopf key={x.zeichen} eng className="text-xs justify-start text-left" title={x.text} disabled={sp < x.kosten} data-testid={`fremde-gabe-${x.art}`}
                    onClick={() => ausgeben(x.kosten, `Geheime Gabe ${x.zeichen} (Gefährte)`, x.text,
                      x.art === 'wundabzuege_uebernehmen' ? () => felder({ wundabzugGetragen: true }) : undefined)}>
                    {x.zeichen}: {x.text} ({x.kosten} SP)
                  </Knopf>
                ))}
              </div>
            </details>
          )}
        </div>
      )}
    </div>
  );
};
