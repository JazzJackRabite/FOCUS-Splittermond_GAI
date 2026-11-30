/**
 * Wurf auf eine Patzertabelle (GRW S. 172 Kampf, S. 199–200 Zauberer) nach einem verheerenden Misserfolg.
 * Zeigt die gewürfelte Zeile; angewandt werden die Folgen von Hand (Schadensdialog, Zustände).
 */
import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Knopf } from '../../fundament';
import { patzerZeile, wurf2W10, type PatzerZeile, type Patzertabelle } from '../../regelwerk/patzer';

export interface PatzerErgebnis { wurf: number; summe: number; zeile: PatzerZeile }

export interface PatzerWurfProps {
  tabelle: Patzertabelle;
  titel: string;
  /** Summe aus dem 2W10-Wurf (Zauberer: + negative EG × Fokuskosten) */
  summe?: (wurf: number) => number;
  /** Erklärung der Summe, z. B. „2W10 + 5 EG × 4 FO“ */
  formel?: string;
  ergebnis: PatzerErgebnis | null;
  onErgebnis: (e: PatzerErgebnis) => void;
}

export const PatzerWurf: React.FC<PatzerWurfProps> = ({ tabelle, titel, summe = (w) => w, formel = '2W10', ergebnis, onErgebnis }) => (
  <div className="mt-2 p-2.5 text-left rounded-knopf border border-schaden bg-schaden-grund text-xs text-schrift" data-testid="patzertabelle" title={tabelle.quelle}>
    <div className="font-bold flex items-center gap-1.5"><AlertTriangle size={13} /> Verheerender Misserfolg: {titel} ({tabelle.quelle})</div>
    {ergebnis ? (
      <div className="mt-1" data-testid="patzer-ergebnis">
        <strong>{ergebnis.summe} – {ergebnis.zeile.name}:</strong> {ergebnis.zeile.wirkung}
        {ergebnis.summe !== ergebnis.wurf && <span className="text-leise"> (Wurf {ergebnis.wurf}, {formel})</span>}
      </div>
    ) : (
      <Knopf className="mt-1.5 text-xs" data-testid="patzer-wuerfeln" onClick={() => {
        const w = wurf2W10();
        const s = summe(w);
        const z = patzerZeile(tabelle, s);
        if (z) onErgebnis({ wurf: w, summe: s, zeile: z });
      }}>
        Auf die Patzertabelle würfeln ({formel})
      </Knopf>
    )}
    <div className="text-[11px] text-leise mt-1">Nicht, wenn die Aktive Abwehr des Gegners den Misserfolg herbeigeführt hat.</div>
  </div>
);
