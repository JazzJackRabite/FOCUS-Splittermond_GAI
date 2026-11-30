/**
 * Gabe des Mondzeichens im Würfeldialog (Splittergabe „Mondzeichen“, ein Splitterpunkt).
 * Art und Werte kommen aus dem Paket (`gabe_strukturiert`); Würfelgaben werden angewandt, die übrigen als Hinweis gezeigt.
 * Ab Heldengrad 2 die verstärkte Gabe, ab Heldengrad 4 die geheime Gabe als Hinweis (GRW S. 81).
 */
import React, { useContext } from 'react';
import { Moon } from 'lucide-react';
import { Knopf } from '../../fundament';
import { CharacterContext } from '../../context/CharacterContext';
import { mondgabe } from '../../regelwerk/grwListen';
import { gabeRisikoNeuwurf, gabeRisikoNiedrigsterNeu, gabeSicherheitBeide, gabeSicherheitDrei, type WurfArt, type WurfErgebnis } from '../../utils/wuerfeln';

export interface MondgabeProps {
  art: WurfArt;
  ergebnis: WurfErgebnis | null;
  /** Wundabzug der Probe (negativ oder 0) */
  wundabzug?: number;
  splitterpunkte: number;
  genutzt: boolean;
  /** `kosten`: Splitterpunkte des Einsatzes (verstärkte Gabe mehr als einer) */
  onEinsatz: (grund: string, aenderung: { ergebnis?: WurfErgebnis; bonus?: number; kosten: number }) => void;
}

/** Was die Gabe bei diesem Wurf bewirken würde; null = gerade nicht anwendbar oder keine Würfelgabe */
export function mondgabeWirkung(art: string, wurfArt: WurfArt, w: WurfErgebnis | null, wundabzug: number, hoechstens?: number, zusatzBonus = 0):
  { text: string; ergebnis?: WurfErgebnis; bonus?: number } | null {
  if (!w) return null;
  if (art === 'sicherheit_drei_addieren' && hoechstens !== undefined) {
    const n = gabeSicherheitDrei(wurfArt, w, hoechstens);
    return n ? { text: `dritten Würfel addieren (${w.result} → ${n.result})`, ergebnis: n } : null;
  }
  if (art === 'risiko_niedrigster_neu') {
    const n = gabeRisikoNiedrigsterNeu(wurfArt, w);
    return n ? { text: 'niedrigsten Würfel neu werfen', ergebnis: n } : null;
  }
  if (art === 'sicherheit_beide_addieren' && hoechstens !== undefined) {
    const n = gabeSicherheitBeide(wurfArt, w, hoechstens);
    return n ? { text: `beide Würfel addieren (${w.result} → ${n.result})`, ergebnis: n } : null;
  }
  if (art === 'risiko_zweitniedrigster_neu') {
    const n = gabeRisikoNeuwurf(wurfArt, w);
    return n ? { text: 'zweitniedrigsten Würfel neu werfen', ergebnis: n } : null;
  }
  if (art === 'wundabzug_als_bonus' && wundabzug < 0) {
    return { text: `Wundabzug ${wundabzug} als Bonus +${-wundabzug + zusatzBonus}`, bonus: -2 * wundabzug + zusatzBonus };
  }
  return null;
}

const WUERFELGABEN = new Set(['sicherheit_beide_addieren', 'risiko_zweitniedrigster_neu', 'wundabzug_als_bonus', 'sicherheit_drei_addieren', 'risiko_niedrigster_neu']);

export const Mondgabe: React.FC<MondgabeProps> = ({ art, ergebnis, wundabzug = 0, splitterpunkte, genutzt, onEinsatz }) => {
  const ctx = useContext(CharacterContext);
  const g = mondgabe(ctx?.state?.moonSign);
  if (!g) return null;
  const hg = ctx?.calc?.heldengrad?.nr ?? 1;
  const v = g.verstaerkt && hg >= g.verstaerkt.abHeldengrad ? g.verstaerkt : undefined;
  const geheim = g.geheim && hg >= g.geheim.abHeldengrad ? g.geheim : undefined;
  const geheimHinweis = geheim && (
    <p className="text-xs text-leise mt-1 w-full" title={geheim.text} data-testid="mondgabe-geheim">
      <Moon size={12} className="inline mr-1" />Geheime Gabe ({geheim.kosten} SP, mit einem Gefährten): {geheim.text}
    </p>
  );
  if (!WUERFELGABEN.has(g.art)) {
    return (
      <>
        <p className="text-xs text-leise mt-2" title={g.text} data-testid="mondgabe-hinweis">
          <Moon size={12} className="inline mr-1" />Mondzeichen {g.name} ({g.kosten} SP): {g.text}
        </p>
        {v && (
          <p className="text-xs text-leise mt-1" title={v.text} data-testid="mondgabe-verstaerkt-hinweis">
            <Moon size={12} className="inline mr-1" />Verstärkt ({v.kosten} SP): {v.text}
          </p>
        )}
        {geheimHinweis}
      </>
    );
  }
  const w = mondgabeWirkung(g.art, art, ergebnis, wundabzug, g.hoechsterHoechstens);
  const vw = v?.art ? mondgabeWirkung(v.art, art, ergebnis, wundabzug, v.hoechsterHoechstens, v.zusatzBonus ?? 0) : null;
  return (
    <>
      <Knopf data-testid="mondgabe" className="flex-1 text-xs font-bold" title={g.text}
        disabled={genutzt || !w || splitterpunkte < g.kosten}
        onClick={() => w && onEinsatz(`Mondzeichen ${g.name}: ${w.text}`, { ergebnis: w.ergebnis, bonus: w.bonus, kosten: g.kosten })}>
        <Moon size={14} />
        <span>{genutzt ? `✓ ${g.name}` : `${g.name}: ${w ? w.text : 'hier nicht anwendbar'} (${g.kosten} SP)`}</span>
      </Knopf>
      {v && !genutzt && (
        v.art ? (
          <Knopf data-testid="mondgabe-verstaerkt" className="flex-1 text-xs font-bold" title={v.text}
            disabled={!vw || splitterpunkte < v.kosten}
            onClick={() => vw && onEinsatz(`Mondzeichen ${g.name} verstärkt: ${vw.text}`, { ergebnis: vw.ergebnis, bonus: vw.bonus, kosten: v.kosten })}>
            <Moon size={14} />
            <span>Verstärkt: {vw ? vw.text : 'hier nicht anwendbar'} ({v.kosten} SP)</span>
          </Knopf>
        ) : (
          <p className="text-xs text-leise mt-1 w-full" title={v.text} data-testid="mondgabe-verstaerkt-hinweis">
            <Moon size={12} className="inline mr-1" />Verstärkt ({v.kosten} SP): {v.text}
          </p>
        )
      )}
      {geheimHinweis}
    </>
  );
};
