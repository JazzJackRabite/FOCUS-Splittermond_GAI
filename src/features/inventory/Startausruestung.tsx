/**
 * Startausrüstung (GRW S. 26): Grundausstattung für eine Reise eintragen, Gegenstände als Handwerkszeug (Höchstwert insgesamt)
 * oder als freie Waffe (Höchstwert) zählen; verfügbares Geld beim Plündern der Reserven (GRW S. 77).
 * Werte aus dem Paket (regelwerk/startausruestung.ts).
 */
import React, { useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { Knopf, Wahlknopf } from '../../fundament';
import { regelverstoss } from '../../fundament/hausregeln';
import { useCharacter } from '../../context/CharacterContext';
import { startausruestung, verfuegbaresGeld, type GrundTeil } from '../../regelwerk/startausruestung';
import { vermoegenStufe } from '../../regelwerk/reisen';
import { einzahlen, preisInTelare, telareText } from '../../regelwerk/geld';
import { generateId } from '../../utils/id';
import type { InventoryItem } from '../../types';

const wert = (it: InventoryItem) => (preisInTelare(it.price) ?? 0) * Math.max(1, it.quantity || 1);

function alsInventar(t: GrundTeil): InventoryItem {
  const i = t.item;
  const last = i && 'load' in i ? (typeof i.load === 'number' ? i.load : parseInt(String(i.load ?? ''), 10) || 0) : 0;
  return { id: generateId(), ...(i?.id ? { regelId: i.id } : {}), name: t.name, type: (i?.type as InventoryItem['type']) ?? 'gear', category: i?.category, quantity: t.anzahl, weight: last,
    price: i?.price ?? '', desc: i?.desc ?? '', equipped: false, source: i?.source ?? 'GRW', page: i?.page || undefined, startausruestung: 'grund' };
}

export const Startausruestung: React.FC = () => {
  const { state, dispatch } = useCharacter();
  const s = useMemo(() => startausruestung(), []);
  const [wahl, setWahl] = useState(0);
  const [markieren, setMarkieren] = useState('');
  if (!s) return null;
  const inventar = state.inventory ?? [];
  // schon eingetragen oder (Archetyp, eigene Liste) alle festen Teile schon vorhanden
  const grundDa = inventar.some((x) => x.startausruestung === 'grund') || s.fest.every((t) => inventar.some((x) => x.name === t.name));
  const hw = inventar.filter((x) => x.startausruestung === 'handwerkszeug');
  const hwSumme = hw.reduce((n, x) => n + wert(x), 0);
  const waffe = inventar.find((x) => x.startausruestung === 'waffe');
  const reserven = verfuegbaresGeld(vermoegenStufe(state.resourcesList ?? []));
  const setze = (it: InventoryItem, art: InventoryItem['startausruestung']) =>
    dispatch({ type: 'UPDATE_INVENTORY_ITEM', payload: { id: it.id, updates: { startausruestung: art } } });

  const alsHandwerkszeug = (it: InventoryItem) => {
    if (s.handwerkszeugTelare !== null && hwSumme + wert(it) > s.handwerkszeugTelare
      && regelverstoss(`Handwerkszeug höchstens ${telareText(s.handwerkszeugTelare)} insgesamt; mit '${it.name}' wären es ${telareText(hwSumme + wert(it))} (${s.quelle}).`)) return;
    setze(it, 'handwerkszeug'); setMarkieren('');
  };
  const alsWaffe = (it: InventoryItem) => {
    if (waffe && regelverstoss(`Die freie Waffe ist schon '${waffe.name}' (${s.quelle}).`)) return;
    if (s.waffeTelare !== null && wert(it) > s.waffeTelare
      && regelverstoss(`Die freie Waffe darf höchstens ${telareText(s.waffeTelare)} wert sein; '${it.name}' kostet ${telareText(wert(it))} (${s.quelle}).`)) return;
    setze(it, 'waffe'); setMarkieren('');
  };
  const kandidaten = inventar.filter((x) => !x.startausruestung);
  const gew = inventar.find((x) => x.id === markieren);

  return (
    <div className="text-xs text-leise space-y-1.5 -mt-2" data-testid="startausruestung" title={`Startausrüstung (${s.quelle})`}>
      {!grundDa && (
        <div className="flex flex-wrap items-center gap-2">
          <span>Grundausstattung für eine Reise: {s.fest.map((t) => `${t.anzahl > 1 ? `${t.anzahl}× ` : ''}${t.name}`).join(', ')}</span>
          {s.wahl.length > 1 && s.wahl.map((w, i) => (
            <Wahlknopf key={i} gewaehlt={wahl === i} className="text-xs" data-testid="grund-wahl" onClick={() => setWahl(i)}>
              {w.map((t) => `${t.anzahl > 1 ? `${t.anzahl}× ` : ''}${t.name}`).join(' und ')}
            </Wahlknopf>
          ))}
          <Knopf className="text-xs" data-testid="grund-eintragen" onClick={() => {
            for (const t of [...s.fest, ...(s.wahl[wahl] ?? [])]) dispatch({ type: 'ADD_INVENTORY_ITEM', payload: alsInventar(t) });
            toast.success('Grundausstattung eingetragen (kostenlos)');
          }}>Grundausstattung eintragen</Knopf>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <span data-testid="handwerkszeug-summe">Handwerkszeug: {telareText(hwSumme)}{s.handwerkszeugTelare !== null ? ` von höchstens ${telareText(s.handwerkszeugTelare)}` : ''}{hw.length ? ` (${hw.map((x) => x.name).join(', ')})` : ''}</span>
        <span data-testid="startwaffe"><span className="max-sm:hidden">· </span>Freie Waffe: {waffe ? `${waffe.name} (${telareText(wert(waffe))})` : '–'}{s.waffeTelare !== null ? `, höchstens ${telareText(s.waffeTelare)}` : ''}</span>
      </div>
      {kandidaten.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <select value={markieren} onChange={(e) => setMarkieren(e.target.value)} data-testid="start-markieren" aria-label="Gegenstand als Startausrüstung zählen"
            className="bg-flaeche border border-rahmen rounded-knopf px-2 py-0.5 text-schrift">
            <option value="">Gegenstand als Startausrüstung zählen …</option>
            {kandidaten.map((x) => <option key={x.id} value={x.id}>{x.name}{x.price ? ` (${x.price})` : ''}</option>)}
          </select>
          {gew && <Knopf className="text-xs" data-testid="als-handwerkszeug" onClick={() => alsHandwerkszeug(gew)}>als Handwerkszeug</Knopf>}
          {gew && gew.type === 'weapon' && <Knopf className="text-xs" data-testid="als-startwaffe" onClick={() => alsWaffe(gew)}>als freie Waffe</Knopf>}
        </div>
      )}
      {reserven && reserven.telare > 0 && (
        <div className="flex flex-wrap items-center gap-2" data-testid="reserven">
          <span>Verfügbares Geld aus den Reserven: <strong className="text-schrift">{reserven.text}</strong> – {reserven.jeJahr}× im Jahr, mit dem Spielleiter abzusprechen; danach {reserven.monate} Monate Lebensstil {reserven.stufenTiefer} Stufe tiefer ({reserven.quelle})</span>
          {!state.playState.reservenGepluendert ? (
            <Knopf className="text-xs" data-testid="reserven-pluendern" onClick={() => {
              dispatch({ type: 'SET_MONEY', payload: einzahlen(state.money ?? { solare: 0, lunare: 0, telare: 0 }, reserven.telare) });
              dispatch({ type: 'PLAY_FELDER', payload: { reservenGepluendert: true } });
              toast.success(`Reserven angegriffen: +${reserven.text}`);
            }}>Reserven angreifen</Knopf>
          ) : (
            <>
              <span data-testid="reserven-genutzt">In diesem Jahr schon angegriffen.</span>
              <Knopf className="text-xs" data-testid="reserven-neues-jahr" onClick={() => dispatch({ type: 'PLAY_FELDER', payload: { reservenGepluendert: undefined } })}>Neues Jahr</Knopf>
            </>
          )}
        </div>
      )}
    </div>
  );
};
