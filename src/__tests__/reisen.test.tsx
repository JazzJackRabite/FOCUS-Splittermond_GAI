/**
 * Stand 80: Überlandreisen (GRW S. 151–156) – Zonen, Tagesleistung, Gewaltmarsch, Reisekosten, Ereignisse, Erschöpfung durch Reisen.
 */
import React, { useEffect } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RollModal } from '../components/play/RollModal';
import { AuswirkungAnzeige } from '../components/play/AuswirkungAnzeige';
import { Umgebung } from '../components/play/Umgebung';
import { CharacterContext } from '../context/CharacterContext';
import { PlaySessionProvider } from '../context/PlaySessionContext';
import { DEFAULT_STATE, useCharacterState } from '../hooks/useCharacterState';
import { useCalculations } from '../hooks/useCalculations';
import { anwendung, zonenAnwendungen, zonenSchwierigkeit } from '../regelwerk/anwendungen';
import { ereignis, gewaltmarschSchwierigkeit, reisekosten, reiseregeln, selbstversorgungAusMeisterschaften, tagesleistung, zone } from '../regelwerk/reisen';
import { nachPause } from '../regelwerk/zustaende';
import type { CharacterState } from '../types';

describe('Daten der Überlandreisen', () => {
  it('Zonen, Tagesleistung, Gewaltmarsch, Ereignisse', () => {
    const r = reiseregeln()!;
    expect(r.zonen.map((z) => z.name)).toEqual(['Zivilisation', 'Rand der Wildnis', 'Wildnis', 'Gefahrenzone', 'Wüste', 'Land in Finsternis']);
    const w = zone('Wildnis')!;
    expect([w.schwierigkeit, w.versorgung, w.tagesleistung_km]).toEqual([25, 20, -5]);
    expect(ereignis(w, 8)).toBe('Kein Ereignis');
    expect(ereignis(zone('Zivilisation')!, 6)).toBe('Freunde');
    const fuss = r.tagesleistung[0], schiff = r.tagesleistung.find((t) => t.see)!;
    expect(tagesleistung(fuss, w)).toBe(20);
    expect(tagesleistung(fuss, w, { gewaltmarsch: true })).toBe(30);
    expect(tagesleistung(fuss, w, { abzugKm: 5 })).toBe(15);
    expect(tagesleistung(schiff, w)).toBe(130);
    expect(gewaltmarschSchwierigkeit(w, 3)).toBe(35);
  });
  it('Reisekosten, Selbstversorgung, Vermögen', () => {
    expect(reisekosten({ reisende: 2, tage: 3, mitPferd: true })!.grund).toBe(300);
    const s = reisekosten({ reisende: 2, tage: 3, mitPferd: true, jagd: 3, natur: 4 })!;
    expect([s.abzugProzent, s.nachSelbstversorgung, s.durchVermoegenGedeckt]).toEqual([35, 195, false]);
    const p = selbstversorgungAusMeisterschaften(['grw:meisterschaft:ueberleben:sparsame-reise']);
    expect(p).toBe(10);
    expect(reisekosten({ reisende: 2, tage: 3, mitPferd: true, jagd: 3, natur: 4, prozentJePunkt: p })!.nachSelbstversorgung).toBe(90);
    expect(reisekosten({ reisende: 1, tage: 1, jagd: 15, natur: 15 })!.nachSelbstversorgung).toBe(0);
    expect(reisekosten({ reisende: 1, tage: 2, vermoegen: 1 })!.durchVermoegenGedeckt).toBe(true);
    const see = reisekosten({ reisende: 2, tage: 3, see: true, jagd: 5, vermoegen: 1 })!;
    expect([see.einheit, see.nachSelbstversorgung, see.durchVermoegenGedeckt]).toEqual(['Lunare', 6, false]);
  });
  it('Anwendungen nach Zone', () => {
    expect(zonenAnwendungen().map((a) => a.titel)).toEqual(expect.arrayContaining(['Wildnisführung', 'Lagerbereitung', 'Gewaltmarsch']));
    const g = anwendung('Zähigkeit', 'Gewaltmarsch')!;
    expect(zonenSchwierigkeit(g.probe, zone('Wildnis'), 2)).toBe(30);
    expect(zonenSchwierigkeit(anwendung('Jagdkunst', 'Nahrungssuche (Jagd)')!.probe, zone('Wüste'))).toBe(30);
  });
  it('Erschöpfung durch Reisen bleibt über Pausen', () => {
    const z = [{ key: 'Erschöpft', level: 2, rastTage: true }];
    expect(nachPause(z, 'ruhephase')).toEqual(z);
    expect(nachPause(z, 'verschnaufpause')).toEqual(z);
  });
});

const Rahmen: React.FC<{ children: React.ReactNode; zone?: string; mehr?: Partial<CharacterState['playState']> }> = ({ children, zone: zn, mehr }) => {
  const { state, dispatch } = useCharacterState();
  const calc = useCalculations(state);
  useEffect(() => {
    dispatch({ type: 'LOAD_STATE', payload: { ...DEFAULT_STATE, playState: { ...DEFAULT_STATE.playState, healthSlots: Array.from({ length: 20 }, () => ({ type: 'empty' as const })), ...(zn ? { umgebung: { zone: zn } } : {}), ...mehr } } });
  }, []);
  return <CharacterContext.Provider value={{ state, dispatch, calc }}><PlaySessionProvider>{children}</PlaySessionProvider></CharacterContext.Provider>;
};

describe('Reise am Spieltisch', () => {
  it('Zone wählen: Werte, Tagesleistung, Kosten, Ereignis', () => {
    render(<Rahmen><Umgebung /></Rahmen>);
    fireEvent.click(screen.getByTestId('zone-2'));
    expect(screen.getByTestId('reise-zone').textContent).toMatch(/Schwierigkeit 25 · Versorgung 20 · Tagesleistung -5 km/);
    expect(screen.getByTestId('reise-tagesleistung').textContent).toBe('20 km am Tag');
    fireEvent.click(screen.getByTestId('reise-gewaltmarsch'));
    expect(screen.getByTestId('reise-tagesleistung').textContent).toBe('30 km am Tag');
    fireEvent.change(screen.getByTestId('reise-tage'), { target: { value: '4' } });
    expect(screen.getByTestId('reise-kosten').textContent).toMatch(/^Kosten: 100 Kupferstücke/);
    fireEvent.click(screen.getByTestId('reise-ereignis'));
    expect(screen.getByTestId('reise-ereignis-ergebnis').textContent).toMatch(/^\d+: \S/);
  });
  it('Tag der Rast baut Erschöpfung durch Reisen ab', () => {
    render(<Rahmen mehr={{ conditions: [{ id: 'x', key: 'Erschöpft', level: 2, rastTage: true }] }}><Umgebung /></Rahmen>);
    fireEvent.click(screen.getByTestId('reise-rasttag'));
    expect(screen.getByTestId('reise').textContent).toMatch(/Erschöpft 1/);
    fireEvent.click(screen.getByTestId('reise-rasttag'));
    expect(screen.queryByTestId('reise-rasttag')).toBeNull();
  });
  it('Wildnisführung: Schwierigkeit aus der Zone', () => {
    render(<Rahmen zone="Wüste"><RollModal wuerfelnder="held" skillName="Überleben" baseValue={8} anwendung="Wildnisführung" onClose={() => {}} /></Rahmen>);
    expect(screen.getByTestId('anwendung-ablauf').textContent).toMatch(/Die Schwierigkeit hängt von der Zone ab/);
    expect(screen.getByDisplayValue('30')).toBeTruthy();
  });
  it('Gewaltmarsch misslungen: Erschöpft je negativem EG, Betäubungsschaden', () => {
    render(<Rahmen><AuswirkungAnzeige fertigkeit="Zähigkeit" differenz={-7} eg={-2} patzer={false} anwendungTitel="Gewaltmarsch" /></Rahmen>);
    expect(screen.getByTestId('auswirkung-zustand').textContent).toBe('Erschöpft 3 anwenden (Reise)');
    expect(screen.getByTestId('auswirkung-schaden').textContent).toMatch(/5 Betäubungsschaden/);
  });
});
