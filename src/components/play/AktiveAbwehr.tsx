/**
 * Auswahl für eine Aktive Abwehr oder einen Ausweichsprung (GRW S. 163–164).
 * Die Probe läuft im Würfeldialog; dort steht danach der erhöhte Widerstand bzw. die Schadensminderung.
 */
import React from 'react';
import { Dialog, Knopf } from '../../fundament';
import type { AbwehrGegen, AbwehrOption } from '../../regelwerk/abwehr';
import { aktiveAbwehrRegel } from '../../regelwerk/abwehr';

const GRUPPEN: { gegen: AbwehrGegen; titel: string }[] = [
  { gegen: 'nahkampf', titel: 'VTD gegen einen Nahkampfangriff' },
  { gegen: 'fernkampf', titel: 'VTD gegen Fernkampf oder Zauber (nur Ausweichen oder Schild)' },
  { gegen: 'kw', titel: 'Körperlicher Widerstand' },
  { gegen: 'gw', titel: 'Geistiger Widerstand' },
  { gegen: 'flaechenschaden', titel: 'Ausweichsprung gegen Flächenschaden' },
];

export interface AktiveAbwehrProps {
  optionen: AbwehrOption[];
  widerstand: { VTD: number; KW: number; GW: number };
  onWahl: (o: AbwehrOption, aktuellerWiderstand: number) => void;
  onClose: () => void;
}

export const AktiveAbwehr: React.FC<AktiveAbwehrProps> = ({ optionen, widerstand, onWahl, onClose }) => {
  const r = aktiveAbwehrRegel();
  const wert = (g: AbwehrGegen) => (g === 'kw' ? widerstand.KW : g === 'gw' ? widerstand.GW : g === 'flaechenschaden' ? 0 : widerstand.VTD);
  return (
    <Dialog titel="Aktive Abwehr" onSchliessen={onClose} breite="mittel"
      untertitel={r ? `Probe gegen ${r.schwierigkeit} nach dem gegnerischen Wurf; bei Gelingen +${r.bonusBeiGelingen}, je EG +${r.bonusJeEg} (${r.quelle})` : undefined}>
      {optionen.length === 0 && <p className="text-sm text-leise">Keine Aktive Abwehr möglich (Regel nicht im Paket).</p>}
      <div className="space-y-3">
        {GRUPPEN.map(({ gegen, titel }) => {
          const liste = optionen.filter((o) => o.gegen === gegen);
          if (!liste.length) return null;
          return (
            <div key={gegen}>
              <div className="text-xs font-bold text-leise uppercase tracking-wide mb-1">
                {titel}{gegen !== 'flaechenschaden' ? ` (jetzt ${wert(gegen)})` : ''}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {liste.map((o) => (
                  <Knopf key={o.id} data-testid={`abwehr-${o.id}`} className="text-xs" onClick={() => { onWahl(o, wert(gegen)); onClose(); }}>
                    {o.label}: {o.wert}{o.defensivEg > 0 ? ` · Defensiv +${o.defensivEg} EG` : ''}
                  </Knopf>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-[11px] text-leise mt-3">Je Angriff oder Effekt nur eine Aktive Abwehr. Sie ist eine sofortige Reaktion und bricht laufende kontinuierliche Handlungen in der Regel ab.</p>
    </Dialog>
  );
};
