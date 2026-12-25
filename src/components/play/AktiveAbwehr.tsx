/**
 * Auswahl für eine Aktive Abwehr oder einen Ausweichsprung (GRW S. 163–164).
 * Die Probe läuft im Würfeldialog; dort steht danach der erhöhte Widerstand bzw. die Schadensminderung.
 */
import React, { useContext } from 'react';
import { CharacterContext } from '../../context/CharacterContext';
import { ruestungsHinweise } from '../../regelwerk/spieltisch';
import { Dialog, Knopf } from '../../fundament';
import type { AbwehrGegen, AbwehrOption } from '../../regelwerk/abwehr';
import { aktiveAbwehrRegel } from '../../regelwerk/abwehr';
import { isSkillAffectedByBehinderung } from '../../utils/conditionModifiers';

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
  // Standfestigkeit u. ä. (Merkmal der Rüstung, GRW S. 186): Bonus auf den KW gegen bestimmte Angriffe
  const ctx = useContext(CharacterContext);
  const behinderung = ctx?.calc?.totalHandicap ?? 0;
  const kwHinweise = (ctx?.state?.inventory ?? []).filter((i) => i.equipped && i.type === 'armor').flatMap((i) => ruestungsHinweise(i.attributes)).filter((h) => h.art === 'kw');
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
              {gegen === 'kw' && kwHinweise.map((h) => <div key={h.text} className="text-xs text-schrift mb-1" data-testid="abwehr-kw-hinweis" title={h.quelle}>{h.text}</div>)}
              <div className="flex flex-wrap gap-1.5">
                {liste.map((o) => (
                  <Knopf key={o.id} data-testid={`abwehr-${o.id}`} className="text-xs" onClick={() => { onWahl(o, wert(gegen)); onClose(); }}>
                    {o.label}: {o.wert}{behinderung > 0 && isSkillAffectedByBehinderung(o.fertigkeit) ? ` · Behinderung\u00a0−${behinderung}` : ''}{o.defensivEg > 0 ? ` · ${o.egQuelle ?? 'Defensiv'} +${o.defensivEg} EG` : ''}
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
