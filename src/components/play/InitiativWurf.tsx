/**
 * Initiativwurf beim Kampfbeginn (GRW S. 157–158): Initiative − 1W6 ergibt das Startfeld auf der Tickleiste, die die Spielleitung führt.
 * Überrascht (Hinterhalt), Lagen aus Meisterschaften und die Mondzeichen-Gabe gegen Überraschung sind wählbar. Zahlen aus dem Paket.
 */
import React, { useContext, useState } from 'react';
import { Dialog, Eingabe, Knopf, Wahlknopf } from '../../fundament';
import DiceIcon from '../ui/DiceIcon';
import { CharacterContext } from '../../context/CharacterContext';
import { usePlaySessionOptional } from '../../context/PlaySessionContext';
import { mondgabe } from '../../regelwerk/grwListen';
import { initiativeInLage, initiativRegel, initiativWuerfel, startfeld } from '../../regelwerk/kampfbeginn';

const vz = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
const feld = (n: number) => (n < 0 ? `−${Math.abs(n)}` : `${n}`);
const GABE = 'ueberraschung_aufheben';

export const InitiativWurf: React.FC<{
  initiative: number;
  /** Begleiter: Name, ohne Gaben und Meisterschaften des Helden */
  begleiter?: string;
  onClose: () => void;
}> = ({ initiative, begleiter, onClose }) => {
  const ctx = useContext(CharacterContext);
  const session = usePlaySessionOptional();
  const r = initiativRegel();
  const ps = ctx?.state?.playState;
  const [ueberrascht, setUeberrascht] = useState(!begleiter && !!ps?.ueberrascht);
  const [lagen, setLagen] = useState<string[]>([]);
  const [mod, setMod] = useState('');
  const [wurf, setWurf] = useState<number | null>(null);
  const [gabe, setGabe] = useState<{ bonus: number; name: string } | null>(null);
  if (!r) return null;

  const lageListe = begleiter ? [] : initiativeInLage(ctx?.calc?.wirkungen?.liste);
  const g = begleiter ? null : mondgabe(ctx?.state?.moonSign);
  const hg = ctx?.calc?.heldengrad?.nr ?? 1;
  const sp = ps?.splitterPoints ?? 0;
  const gaben = g ? [
    ...(g.art === GABE ? [{ stufe: '', kosten: g.kosten, bonus: g.initiativeBonus ?? 0 }] : []),
    ...(g.verstaerkt?.art === GABE && hg >= g.verstaerkt.abHeldengrad ? [{ stufe: ' verstärkt', kosten: g.verstaerkt.kosten, bonus: g.verstaerkt.initiativeBonus ?? 0 }] : []),
  ] : [];

  const teile: { text: string; wert: number }[] = [
    ...(ueberrascht && !gabe && r.ueberraschtTicks ? [{ text: 'überrascht', wert: r.ueberraschtTicks }] : []),
    ...(ueberrascht && gabe ? [{ text: gabe.name, wert: -gabe.bonus }] : []),
    ...lageListe.filter((l) => lagen.includes(l.id)).map((l) => ({ text: l.name, wert: l.wert })),
    ...(Number(mod) ? [{ text: 'Modifikator', wert: Number(mod) }] : []),
  ];
  const start = wurf === null ? null : startfeld(initiative, wurf, teile.map((t) => t.wert));
  const rechnung = wurf === null ? '' : `Initiative ${feld(initiative)} − ${wurf}${teile.map((t) => ` ${vz(t.wert)} (${t.text})`).join('')}`;
  const ansage = start === null ? '' : `Start auf Tick ${feld(start)}`;

  const fertig = () => {
    if (start !== null) {
      const eintrag = { category: 'combat' as const, title: `${begleiter ? `${begleiter}: ` : ''}Initiative: ${ansage}`, description: `${rechnung} (${r.quelle})`, badge: { text: `Tick ${feld(start)}`, variant: 'gold' as const } };
      if (!begleiter && ps?.ueberrascht && session) session.logAndDispatch({ type: 'PLAY_FELDER', payload: { ueberrascht: undefined } }, eintrag);
      else session?.logEintrag(eintrag);
    }
    onClose();
  };

  return (
    <Dialog titel={begleiter ? `Initiative: ${begleiter}` : 'Initiative'} breite="schmal" onSchliessen={onClose}
      untertitel={`Initiative − ${r.anzahl}W${r.seiten} = Startfeld auf der Tickleiste (${r.quelle})`}
      fuss={<>
        <Knopf onClick={onClose}>Abbrechen</Knopf>
        <Knopf art="primaer" disabled={start === null} onClick={fertig} data-testid="initiative-fertig">Ins Protokoll</Knopf>
      </>}>
      <div className="flex flex-wrap gap-1.5">
        {r.ueberraschtTicks !== null && (
          <Wahlknopf gewaehlt={ueberrascht} className="text-xs" data-testid="initiative-ueberrascht" onClick={() => setUeberrascht((x) => !x)}
            title={`Hinterhalt: Der Überraschte addiert ${r.ueberraschtTicks} Ticks zu seiner Initiative (${r.ueberraschtQuelle})`}>
            Überrascht (+{r.ueberraschtTicks} Ticks)
          </Wahlknopf>
        )}
        {lageListe.map((l) => (
          <Wahlknopf key={l.id} gewaehlt={lagen.includes(l.id)} className="text-xs" data-testid={`initiative-lage-${l.name}`} title={l.bedingung}
            onClick={() => setLagen((x) => (x.includes(l.id) ? x.filter((y) => y !== l.id) : [...x, l.id]))}>
            {l.name} ({vz(l.wert)}){l.bedingung ? `: ${l.bedingung}` : ''}
          </Wahlknopf>
        ))}
      </div>
      {ueberrascht && gaben.map((x) => (
        <Knopf key={x.stufe} eng className="text-xs" title={g!.text} disabled={!!gabe || sp < x.kosten || !session} data-testid={`initiative-gabe${x.stufe ? '-verstaerkt' : ''}`}
          onClick={() => {
            session!.logAndDispatch({ type: 'PLAY_SET_SPLITTER', payload: sp - x.kosten },
              { category: 'splitter', title: `Mondzeichen ${g!.name}${x.stufe}`, description: `keine Überraschung, Initiative um ${x.bonus} gesenkt · ${sp - x.kosten} SP übrig`, badge: { text: `-${x.kosten} SP`, variant: 'gold' } });
            setGabe({ bonus: x.bonus, name: g!.name });
          }}>
          {gabe ? `${g!.name}: nicht überrascht` : `${g!.name}${x.stufe}: nicht überrascht, Initiative −${x.bonus} (${x.kosten} SP)`}
        </Knopf>
      ))}
      <Eingabe beschriftung="Sonstiger Modifikator (Spielleitung, + später dran)" type="number" value={mod} placeholder="0" className="w-24" data-testid="initiative-modifikator" onChange={(e) => setMod(e.target.value)} />
      <div className="flex flex-wrap items-end gap-2">
        <Knopf art="primaer" onClick={() => setWurf(initiativWuerfel(r))} data-testid="initiative-wuerfeln"><DiceIcon size={15} stroke="currentColor" />{wurf === null ? `${r.anzahl}W${r.seiten} würfeln` : 'Neu würfeln'}</Knopf>
        <Eingabe beschriftung="oder Wurf vom Tisch" type="number" min={r.anzahl} max={r.anzahl * r.seiten} className="w-20" value={wurf ?? ''} data-testid="initiative-tisch"
          onChange={(e) => { const n = parseInt(e.target.value, 10); setWurf(n >= r.anzahl && n <= r.anzahl * r.seiten ? n : null); }} />
      </div>
      {start !== null && (
        <div className="rounded-knopf border border-gold bg-erhoeht p-3" data-testid="initiative-ergebnis">
          <div className="font-titel text-2xl text-schrift tabular-nums">{ansage}</div>
          <div className="text-xs text-leise">{rechnung}</div>
          {start < 0 && <div className="text-xs text-leise">{Math.abs(start)} {Math.abs(start) === 1 ? 'Feld' : 'Felder'} vor Position 0.</div>}
          <div className="text-xs text-leise">Kommst du erst später in den Kampf, zählt das Ergebnis ab dem aktuellen Tick.</div>
        </div>
      )}
    </Dialog>
  );
};
