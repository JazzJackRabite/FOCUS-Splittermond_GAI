/**
 * Wurf auf eine Patzertabelle (GRW S. 172 Kampf, S. 199–200 Zauberer und Priester) nach einem verheerenden Misserfolg.
 * Würfelt die Zeile und den Verlust an Lebenspunkten; bei einer Wahl („einen der Zustände“) wählt der Spieler.
 * Die Folgen wendet der Spielmodus beim Abschließen des Dialogs an.
 */
import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Knopf, Wahlknopf } from '../../fundament';
import { patzerFolgenText, patzerZeile, wuerfelAusdruck, wurf2W10, type PatzerErgebnis, type Patzertabelle } from '../../regelwerk/patzer';
import { gesenkteZeile, type PatzerSenkung } from '../../regelwerk/zaubervorgang';

export type { PatzerErgebnis };

export interface PatzerWurfProps {
  tabelle: Patzertabelle;
  titel: string;
  /** Summe aus dem 2W10-Wurf (Zauberer: + negative EG × Fokuskosten) */
  summe?: (wurf: number) => number;
  /** Erklärung der Summe, z. B. „2W10 + 5 EG × 4 FO“ */
  formel?: string;
  ergebnis: PatzerErgebnis | null;
  onErgebnis: (e: PatzerErgebnis) => void;
  /** Stufen, die Stärken und Meisterschaften abziehen (GRW S. 73, 201) */
  senkung?: PatzerSenkung;
  /** Die Ticks kommen beim Häkchen „Figur auf dem Spielbrett bewegen“ dazu */
  mitFigur?: boolean;
}

export const PatzerWurf: React.FC<PatzerWurfProps> = ({ tabelle, titel, summe = (w) => w, formel = '2W10', ergebnis, onErgebnis, senkung, mitFigur }) => (
  <div className="mt-2 p-2.5 text-left rounded-knopf border border-schaden bg-schaden-grund text-xs text-schrift" data-testid="patzertabelle" title={tabelle.quelle}>
    <div className="font-bold flex items-center gap-1.5"><AlertTriangle size={13} /> Verheerender Misserfolg: {titel} ({tabelle.quelle})</div>
    {ergebnis ? (
      <div className="mt-1" data-testid="patzer-ergebnis">
        <strong>{ergebnis.summe} – {ergebnis.zeile.name}:</strong> {ergebnis.zeile.wirkung}
        {ergebnis.summe !== ergebnis.wurf && <span className="text-leise"> (Wurf {ergebnis.wurf}, {formel})</span>}
        {ergebnis.zeile.folgen?.zustand_wahl && (
          <div className="flex flex-wrap gap-1.5 mt-1.5" role="radiogroup" aria-label="Zustand wählen">
            {ergebnis.zeile.folgen.zustand_wahl.map((z) => {
              const name = `${z.name}${z.stufe ? ` ${z.stufe}` : ''}`;
              const gewaehlt = ergebnis.wahl?.name === z.name;
              return (
                <Wahlknopf key={name} gewaehlt={gewaehlt} ton="gefahr" className="text-xs" data-testid={`patzer-wahl-${z.name}`}
                  onClick={() => onErgebnis({ ...ergebnis, wahl: z })}>{name}</Wahlknopf>
              );
            })}
          </div>
        )}
        <div className="mt-1.5 font-semibold" data-testid="patzer-folgen">
          {ergebnis.ohneFolgen ? 'Folgen werden nicht angewandt.' : `Beim Abschließen angewandt: ${patzerFolgenText(ergebnis) || '–'}`}
        </div>
        <Wahlknopf gewaehlt={!!ergebnis.ohneFolgen} className="mt-1 text-xs" data-testid="patzer-ohne-folgen"
          onClick={() => onErgebnis({ ...ergebnis, ohneFolgen: !ergebnis.ohneFolgen })}>
          Eigene Auswirkung mit der Spielleitung (Folgen nicht anwenden)
        </Wahlknopf>
        {ergebnis.zeile.folgen?.ticks ? <div className="text-[11px] text-leise">{mitFigur ? 'Die Ticks sind bei der Figur auf dem Spielbrett eingerechnet.' : 'Die Ticks auf dem Zeitstrahl hältst du selbst nach.'}</div> : null}
      </div>
    ) : (
      <Knopf className="mt-1.5 text-xs" data-testid="patzer-wuerfeln" onClick={() => {
        const w = wurf2W10();
        const s = summe(w);
        const roh = patzerZeile(tabelle, s);
        if (!roh) return;
        // Stufen abziehen; unter die niedrigste Stufe: die Auswirkungen entfallen
        const n = senkung?.stufen ?? 0;
        const z = n ? gesenkteZeile(tabelle.zeilen, roh, n) : roh;
        const hinweis = n ? ` (${roh.name} −${n} Stufe${n > 1 ? 'n' : ''}: ${senkung!.quellen.join(', ')})` : '';
        if (!z) {
          onErgebnis({ wurf: w, summe: s, zeile: { von: 0, bis: null, name: 'Keine Auswirkung', wirkung: `Unter die niedrigste Stufe gesenkt, die Auswirkungen entfallen${hinweis}.` }, ohneFolgen: true });
          return;
        }
        const lp = z.folgen?.lp_verlust ? wuerfelAusdruck(z.folgen.lp_verlust) : undefined;
        onErgebnis({ wurf: w, summe: s, zeile: hinweis ? { ...z, wirkung: `${z.wirkung}${hinweis}` } : z, lp, wahl: z.folgen?.zustand_wahl?.[0] });
      }}>
        Auf die Patzertabelle würfeln ({formel}){senkung?.stufen ? `, −${senkung.stufen} Stufe${senkung.stufen > 1 ? 'n' : ''} (${senkung.quellen.join(', ')})` : ''}
      </Knopf>
    )}
    <div className="text-[11px] text-leise mt-1">Nicht, wenn die Aktive Abwehr des Gegners den Misserfolg herbeigeführt hat.</div>
  </div>
);
