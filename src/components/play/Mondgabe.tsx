/**
 * Gabe des Mondzeichens im Würfeldialog (Splittergabe „Mondzeichen“, GRW S. 81–83).
 * Art und Werte kommen aus dem Paket (`gabe_strukturiert`, `verstaerkt.strukturiert`, `geheime_gabe.strukturiert`).
 * Hier wirken die Gaben, die einen Wurf verändern: die eigene Gabe, ab Heldengrad 2 die verstärkte, die Gunst des reichen
 * Mannes (Würfel beiseitelegen) und – mit Resonanz – die geheimen Gaben, die ein Gefährte bei einem selbst einsetzt.
 * Die übrigen Gaben setzt man im Bereich Splitterpunkte ein.
 */
import React, { useContext } from 'react';
import { Moon } from 'lucide-react';
import { Knopf } from '../../fundament';
import { CharacterContext } from '../../context/CharacterContext';
import { geheimeGaben, mondgabe } from '../../regelwerk/grwListen';
import { resonanzFuer } from '../../regelwerk/resonanz';
import { gabeEinenWuerfelNeu, gabeRisikoNeuwurf, gabeRisikoNiedrigsterNeu, gabeSicherheitAlsStandard, gabeSicherheitBeide, gabeSicherheitDrei, risikoOhneWuerfel, type WurfArt, type WurfErgebnis } from '../../utils/wuerfeln';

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
  if (art === 'sicherheit_als_standard') {
    const n = gabeSicherheitAlsStandard(wurfArt, w);
    return n ? { text: `als Standardwurf werten (${w.result} → ${n.result})`, ergebnis: n } : null;
  }
  if (art === 'einen_wuerfel_neu') {
    const n = gabeEinenWuerfelNeu(wurfArt, w);
    return n ? { text: 'niedrigsten gezählten Würfel neu werfen', ergebnis: n } : null;
  }
  if (art === 'wundabzug_als_bonus' && wundabzug < 0) {
    return { text: `Wundabzug ${wundabzug} als Bonus +${-wundabzug + zusatzBonus}`, bonus: -2 * wundabzug + zusatzBonus };
  }
  return null;
}

const WUERFELGABEN = new Set(['sicherheit_beide_addieren', 'risiko_zweitniedrigster_neu', 'wundabzug_als_bonus', 'sicherheit_drei_addieren', 'risiko_niedrigster_neu']);
/** geheime Gaben eines Gefährten, die den eigenen Wurf verändern */
const FREMDE_WUERFELGABEN = new Set(['sicherheit_als_standard', 'risiko_zweitniedrigster_neu', 'einen_wuerfel_neu']);

export const Mondgabe: React.FC<MondgabeProps> = ({ art, ergebnis, wundabzug = 0, splitterpunkte, genutzt, onEinsatz }) => {
  const ctx = useContext(CharacterContext);
  const g = mondgabe(ctx?.state?.moonSign);
  const hg = ctx?.calc?.heldengrad?.nr ?? 1;
  const res = resonanzFuer(hg);
  const v = g?.verstaerkt && hg >= g.verstaerkt.abHeldengrad ? g.verstaerkt : undefined;
  const knoepfe: React.ReactNode[] = [];

  if (g && WUERFELGABEN.has(g.art)) {
    const w = mondgabeWirkung(g.art, art, ergebnis, wundabzug, g.hoechsterHoechstens);
    // nur zeigen, wenn die Gabe bei diesem Wurf etwas bewirkt; sonst nähme der Knopf dem Ergebnis den Platz
    if (genutzt || w) knoepfe.push(
      <Knopf key="gabe" data-testid="mondgabe" className="flex-1 text-xs font-bold" title={g.text}
        disabled={genutzt || !w || splitterpunkte < g.kosten}
        onClick={() => w && onEinsatz(`Mondzeichen ${g.name}: ${w.text}`, { ergebnis: w.ergebnis, bonus: w.bonus, kosten: g.kosten })}>
        <Moon size={14} />
        <span>{genutzt ? `✓ Mondzeichen` : `${g.name}: ${w?.text} (${g.kosten} SP)`}</span>
      </Knopf>,
    );
    const vw = v?.art ? mondgabeWirkung(v.art, art, ergebnis, wundabzug, v.hoechsterHoechstens, v.zusatzBonus ?? 0) : null;
    if (v && vw && !genutzt) {
      knoepfe.push(
        <Knopf key="verstaerkt" data-testid="mondgabe-verstaerkt" className="flex-1 text-xs font-bold" title={v.text}
          disabled={splitterpunkte < v.kosten}
          onClick={() => onEinsatz(`Mondzeichen ${g.name} verstärkt: ${vw.text}`, { ergebnis: vw.ergebnis, bonus: vw.bonus, kosten: v.kosten })}>
          <Moon size={14} />
          <span>Verstärkt: {vw.text} ({v.kosten} SP)</span>
        </Knopf>,
      );
    }
  } else if (g && g.art === 'risiko_wuerfel_beiseite') {
    // Gunst des reichen Mannes: nach einer Risiko-Probe einen Würfel beiseitelegen (nicht die Patzerwürfel); verstärkt die
    // zwei nicht genutzten Würfel (die Probe bleibt dann, wie sie ist)
    const d = ergebnis ? (ergebnis.grossmeisterWuerfel !== undefined ? ergebnis.dice.slice(0, -1) : ergebnis.dice) : [];
    const patzerIdx = ergebnis?.isFumble ? [...d.keys()].sort((a, b) => d[a] - d[b]).slice(0, 2) : [];
    const speichern = (werte: number[], grenze: number) =>
      ctx?.dispatch({ type: 'PLAY_FELDER', payload: { beiseiteWuerfel: werte.slice(0, grenze) } });
    if (art === 'risk' && ergebnis && !genutzt) {
      knoepfe.push(
        <div key="gunst" className="flex flex-wrap items-center gap-1 text-xs w-full" data-testid="mondgabe-gunst" title={g.text}>
          <Moon size={14} /> {g.name} ({g.kosten} SP), beiseitelegen:
          {d.map((x, i) => (
            <Knopf key={i} eng className="text-xs" data-testid={`gunst-wuerfel-${i}`} disabled={patzerIdx.includes(i) || splitterpunkte < g.kosten}
              onClick={() => {
                speichern([x], g.hoechstensBereit ?? 1);
                onEinsatz(`Mondzeichen ${g.name}: Würfel ${x} beiseitegelegt`, { ergebnis: risikoOhneWuerfel(ergebnis, i), kosten: g.kosten });
              }}>{x}</Knopf>
          ))}
        </div>,
      );
      if (v && !ergebnis.isFumble) {
        const ungenutzt = [...d].sort((a, b) => a - b).slice(0, d.length - 2);
        knoepfe.push(
          <Knopf key="gunst-v" eng className="text-xs" data-testid="mondgabe-verstaerkt" title={v.text} disabled={splitterpunkte < v.kosten || ungenutzt.length === 0}
            onClick={() => {
              speichern(ungenutzt, v.hoechstensBereit ?? ungenutzt.length);
              onEinsatz(`Mondzeichen ${g.name} verstärkt: Würfel ${ungenutzt.join(' und ')} beiseitegelegt`, { kosten: v.kosten });
            }}>
            <Moon size={14} /> Verstärkt: ungenutzte Würfel {ungenutzt.join(', ')} beiseitelegen ({v.kosten} SP)
          </Knopf>,
        );
      }
    }
  } else if (g) {
    knoepfe.push(
      <p key="hinweis" className="text-xs text-leise mt-2 w-full" title={g.text} data-testid="mondgabe-hinweis">
        <Moon size={12} className="inline mr-1" />Mondzeichen {g.name}: Einsatz im Bereich Splitterpunkte.
      </p>,
    );
  }

  // Resonanz: geheime Gabe eines Gefährten, die den eigenen Wurf verändert (jeder Beteiligte zahlt; GRW S. 81)
  if (res && ergebnis && !genutzt) {
    for (const gg of geheimeGaben().filter((x) => x.zeichen !== g?.name && x.art && FREMDE_WUERFELGABEN.has(x.art))) {
      const fw = mondgabeWirkung(gg.art!, art, ergebnis, wundabzug);
      if (!fw) continue;
      knoepfe.push(
        <Knopf key={`fremd-${gg.zeichen}`} eng className="text-xs" data-testid={`mondgabe-gefaehrte-${gg.art}`} title={`${gg.text} (geheime Gabe eines Gefährten mit ${gg.zeichen}; Resonanz, ${res.quelle})`}
          disabled={splitterpunkte < gg.kosten}
          onClick={() => onEinsatz(`Geheime Gabe ${gg.zeichen} (Gefährte): ${fw.text}`, { ergebnis: fw.ergebnis, bonus: fw.bonus, kosten: gg.kosten })}>
          <Moon size={14} /> Gefährte ({gg.zeichen}): {fw.text} ({gg.kosten} SP)
        </Knopf>,
      );
    }
  }
  return knoepfe.length ? <>{knoepfe}</> : null;
};
