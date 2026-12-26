/**
 * Trank aus dem Inventar trinken: zeigt Wirkung, Grenze hilfreicher Alchemika und Dauer im Kampf, trägt die Wirkung ein und
 * zieht einen aus dem Gepäck ab. Regeln aus dem Paket (regelwerk/traenke.ts); „Rückgängig“ gibt alles zurück.
 */
import React, { useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { Dialog, Knopf } from '../../fundament';
import { regelverstoss } from '../../fundament/hausregeln';
import { useCharacter } from '../../context/CharacterContext';
import { usePlaySessionOptional } from '../../context/PlaySessionContext';
import { FigurHaken, useFigurBewegen } from '../../components/play/FigurBewegen';
import { useTickKontext } from '../../components/play/Ticks';
import { alchemikaGrenze } from '../../regelwerk/spieltisch';
import { handlungen, trankTicks } from '../../regelwerk/tickkosten';
import { tiergestaltLage } from '../../regelwerk/tiergestalt';
import { heilbareGifte, trankAnwenden, trankHandgriffe, trankText, trankwirkung } from '../../regelwerk/traenke';
import type { CharacterAction, InventoryItem } from '../../types';

export const TrinkenDialog: React.FC<{ item: InventoryItem; onClose: () => void }> = ({ item, onClose }) => {
  const { state, calc, dispatch } = useCharacter();
  const spiel = usePlaySessionOptional();
  const ps = state.playState;
  const w = trankwirkung(item);
  const gifte = w ? heilbareGifte(w, ps.vergiftungen) : [];
  const [giftId, setGiftId] = useState<string | undefined>(undefined);
  const kx = useTickKontext();
  const griffe = trankHandgriffe();
  const dauer = trankTicks(kx, griffe);
  const figur = useFigurBewegen({ ticks: dauer[0]?.ticks ?? null, varianten: dauer });
  if (!w) return null;

  const echt = (tiergestaltLage(ps.tiergestalt)?.felder ?? ps.healthSlots ?? []).filter((s) => s.type === 'consumed').length;
  const folge = trankAnwenden(w, { echt, conditions: ps.conditions ?? [], vergiftungen: ps.vergiftungen, giftId });
  const wirkt = folge.texte.length > 0 || w.sonst.length > 0;
  const grenze = alchemikaGrenze(calc.currentAttributes?.KON ?? 0);
  const genutzt = ps.alchemikaSeitRuhe ?? 0;
  const voll = !!grenze && genutzt >= grenze.grenze;
  const verwenden = handlungen().find((h) => h.name === 'Gegenstand verwenden');
  const rest = (item.quantity ?? 1) - 1;

  const trinken = () => {
    if (voll && regelverstoss(`Schon ${genutzt} hilfreiche Alchemika seit der letzten Ruhephase (Grenze KON + 2 = ${grenze!.grenze}): weitere bleiben wirkungslos (${grenze!.quelle}).`)) return;
    const titel = `${item.name} getrunken`;
    const felder: CharacterAction = { type: 'PLAY_FELDER', payload: { alchemikaSeitRuhe: genutzt + 1, conditions: folge.conditions, vergiftungen: folge.vergiftungen } };
    const was = [...folge.texte, ...w.sonst.map((s) => `selbst eintragen: ${s}`)];
    spiel?.gepaeckSichern?.(item, 1);
    figur.bewege();
    if (spiel) spiel.logAndDispatch(felder, { category: 'heal', title: titel, description: `${was.join(', ') || 'ohne Wirkung'} (${w.quelle})`, badge: { text: folge.lp ? `+${folge.lp} LP` : 'Trank', variant: 'success' } });
    else dispatch(felder);
    if (folge.lp) dispatch({ type: 'PLAY_UNDO_DAMAGE', payload: { kind: 'consumed', amount: folge.lp, maxLP: calc.maxLP } });
    dispatch(rest > 0 ? { type: 'UPDATE_INVENTORY_ITEM', payload: { id: item.id, updates: { quantity: rest } } } : { type: 'REMOVE_INVENTORY_ITEM', payload: { id: item.id } });
    onClose();
    toast.success((t: { id: string }) => (
      <span className="flex flex-wrap items-center gap-2">
        <span>{titel}{folge.texte.length ? `: ${folge.texte.join(', ')}` : ''} · {rest > 0 ? `noch ${rest} im Gepäck` : 'das war der letzte'}</span>
        {spiel?.nimmZurueck && <Knopf eng className="text-xs" onClick={() => { spiel.nimmZurueck(titel); toast.dismiss(t.id); }}>Rückgängig</Knopf>}
      </span>
    ), { duration: 8000 });
  };

  return (
    <Dialog titel={item.name} onSchliessen={onClose} fuss={<>
      <FigurHaken f={figur} lage="fuss" />
      <Knopf onClick={onClose}>Abbrechen</Knopf>
      <Knopf art="primaer" data-testid="trinken-los" onClick={trinken}><FlaskConical size={16} />{wirkt ? 'Trinken' : 'Trotzdem trinken'}</Knopf>
    </>}>
      <div className="flex flex-col gap-3 text-sm" data-testid="trinken">
        <p className="m-0">Wirkung: <strong>{trankText(w)}</strong> <span className="text-leise">({w.quelle})</span></p>
        <div className={`rounded-knopf border p-3 ${wirkt ? 'border-unverletzt bg-unverletzt-grund' : 'border-rahmen bg-seite'}`} data-testid="trinken-folge">
          {folge.texte.length > 0 && <p className="m-0 font-bold">Jetzt: {folge.texte.join(', ')}</p>}
          {w.lp > 0 && folge.lp < w.lp && <p className="m-0">{echt ? `Nur ${echt} Punkte echter Schaden vorhanden, der Rest verfällt.` : 'Du hast keinen echten Schaden.'}</p>}
          {w.gegengift > 0 && !gifte.length && <p className="m-0">{(ps.vergiftungen ?? []).length ? 'Das Gift in deinem Körper ist zu stark für dieses Gegengift.' : 'In deinem Körper wirkt gerade kein Gift.'}</p>}
          {w.zustaende.filter((z) => !(ps.conditions ?? []).some((c) => c.key === z.name)).map((z) => <p key={z.name} className="m-0">Du hast den Zustand {z.name} gerade nicht.</p>)}
          {w.sonst.length > 0 && <p className="m-0">Trage selbst ein: {w.sonst.join(', ')}</p>}
        </div>
        {gifte.length > 1 && (
          <label className="flex flex-wrap items-center gap-2">Gegen welches Gift?
            <select value={giftId ?? gifte[0].id} onChange={(e) => setGiftId(e.target.value)} className="bg-flaeche border border-rahmen rounded-knopf px-2 py-1 text-schrift">
              {gifte.map((v) => <option key={v.id} value={v.id}>{v.name} (Grad {v.grad})</option>)}
            </select>
          </label>
        )}
        <ul className="m-0 pl-4 list-disc text-xs text-leise space-y-1">
          {grenze && <li data-testid="trinken-grenze" className={voll ? 'text-schrift font-bold' : ''}>Hilfreiche Alchemika seit der letzten Ruhephase: {genutzt} von {grenze.grenze}{voll ? ' – weitere bleiben wirkungslos' : ''} ({grenze.quelle})</li>}
          {dauer.length > 0 && <li data-testid="trinken-ticks">Im Kampf: {dauer.map((d) => `${d.ticks} Ticks ${d.text}`).join(', ')} ({verwenden!.quelle})</li>}
          <li>Im Gepäck: {item.quantity ?? 1}</li>
        </ul>
      </div>
    </Dialog>
  );
};
