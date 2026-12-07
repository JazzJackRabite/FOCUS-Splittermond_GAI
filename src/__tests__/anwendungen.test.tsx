/**
 * Stand 79: Abläufe einzelner Anwendungen (GRW S. 106–139) und Einstellung bei sozialen Proben (GRW S. 145–146), Daten aus dem Paket.
 */
import React, { useEffect } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RollModal } from '../components/play/RollModal';
import { AuswirkungAnzeige } from '../components/play/AuswirkungAnzeige';
import { CharacterContext } from '../context/CharacterContext';
import { PlaySessionProvider } from '../context/PlaySessionContext';
import { DEFAULT_STATE, useCharacterState } from '../hooks/useCharacterState';
import { useCalculations } from '../hooks/useCalculations';
import {
  anlaufBonus, anwendung, anwendungen, anwendungsFortschritt, artefaktSchwierigkeit, einstellungen, ergebnisWert, istSozialeFertigkeit,
  luftAnhalten, sprungSchwierigkeit, zielFpFuer, teilnehmerSchwierigkeit, mitAufwand, meisterschaftsFeld, gruppenModifikator, ergebnisErsatz,
} from '../regelwerk/anwendungen';
import { haendlerpreis } from '../regelwerk/handel';
import { erfolgsgrade, erweiterteProbeEintragen } from '../regelwerk/proben';

describe('Daten der Anwendungen', () => {
  it('Athletik: Springen, Anlauf, Klettern', () => {
    expect(anwendungen('Athletik').map((a) => a.titel)).toEqual(['Kraftakt', 'Klettern', 'Springen', 'Hindernisse überwinden']);
    const sp = anwendung('Athletik', 'Springen')!.probe;
    expect(sprungSchwierigkeit(sp, 2.5, 5)).toBe(15);
    expect(sprungSchwierigkeit(sp, 3.5, 5)).toBe(25);
    expect(anlaufBonus(sp, 3)).toBe(3);
    expect(anlaufBonus(sp, 9)).toBe(5);
    const kl = anwendung('Athletik', 'Klettern')!;
    expect(zielFpFuer(kl.probe, 10)).toBe(4);
    expect(anwendungsFortschritt(kl.folgen['Knapp misslungen']!, 0)).toBe(1);
    expect(anwendungsFortschritt(kl.folgen.Misslungen!, -2)).toBe(-2);
    expect(anwendungsFortschritt(kl.folgen.Gelungen!, 2)).toBe(3);
  });
  it('Schlösser, Artefakt, Luft anhalten', () => {
    expect(anwendungen('Schlösser & Fallen')[0].probe.schwierigkeiten!.map((s) => [s.wert, s.fp])).toEqual([[15, 1], [20, 2], [25, 3], [30, 4]]);
    const ar = anwendung('Arkane Kunde', 'Artefakt identifizieren')!;
    expect(artefaktSchwierigkeit(ar.probe, 3)).toBe(29);
    expect(ar.meisterschaftName).toBe('Artefaktkunde');
    expect(luftAnhalten(anwendung('Schwimmen', 'Luft anhalten')!.probe, 3, 2)).toEqual({ sekunden: 90, intervall: 10, schwierigkeit: 20 });
  });
  it('Handeln, Wetter, Nahrung; gleiche Regeln über „wie“', () => {
    const h = anwendung('Redegewandtheit', 'Handeln und Feilschen')!;
    expect(h.wie).toBe('Diplomatie: Handeln und Feilschen');
    expect(ergebnisWert(h.folgen.Gelungen![0], 3)).toBe(20);
    expect(ergebnisWert(h.folgen.Gelungen![0], 20)).toBe(50);
    expect(ergebnisWert(h.folgen.Misslungen![0], -2)).toBe(10);
    expect(ergebnisWert(anwendung('Überleben', 'Wettervorhersage')!.folgen.Gelungen![0], 3)).toBe(2);
    expect(ergebnisWert(anwendungen('Naturkunde').find((a) => a.titel.startsWith('Nahrungssuche'))!.folgen.Gelungen![0], 2)).toBe(2);
  });
  it('Stand 81: Koordinieren, Aufführung, Hinterhalt', () => {
    const ko = anwendung('Anführen', 'Koordinieren')!;
    expect(teilnehmerSchwierigkeit(ko.probe, 4)).toBe(24);
    expect(ergebnisWert(ko.folgen.Herausragend![0], 3)).toBe(2);
    const au = anwendung('Darbietung', 'Aufführung')!;
    expect(au.probe.einstellung).toBe(true);
    expect(au.probe.aufwand!.map((x) => x.faktor)).toEqual([0.5, 1, 2]);
    expect(mitAufwand(3, 0.5)).toBe(2);
    expect(mitAufwand(7, 0.5)).toBe(4);
    expect(mitAufwand(3, 2)).toBe(6);
    expect(anwendung('Heimlichkeit', 'Hinterhalt')!.probe.art).toBe('vergleichend');
    const gm = meisterschaftsFeld('hinterhalt', ['grw:meisterschaft:heimlichkeit:hinterhalt'])!;
    expect([gruppenModifikator(gm, 0, 3), gruppenModifikator(gm, 6, 3), gruppenModifikator(gm, 8, 3)]).toEqual([3, 0, -2]);
  });
  it('Stand 83: Schwarzmarkt, Investition, Feilscher', () => {
    expect(ergebnisErsatz('handeln_schwarzmarkt', ['grw:meisterschaft:strassenkunde:schwarzmarkt'])).toMatchObject({ basis: 10, je_eg: 10 });
    expect(anwendung('Diplomatie', 'Investition')!.meisterschaftName).toBe('Investor');
    expect(haendlerpreis(1000, ['grw:meisterschaft:diplomatie:feilscher'])).toMatchObject({ telare: 900, prozent: -10 });
    expect(haendlerpreis(1000, [])).toBeNull();
  });
  it('Einstellung', () => {
    expect(einstellungen().map((e) => e.wert)).toEqual([-8, -6, -4, -2, 0, 2, 4, 6, 8]);
    expect(istSozialeFertigkeit('Redegewandtheit')).toBe(true);
    expect(istSozialeFertigkeit('Athletik')).toBe(false);
  });
  it('erweiterte Probe mit eigenem Fortschritt; verheerend bleibt allgemein', () => {
    const p: { fp: number; proben: number; gescheitert?: boolean } = { fp: 2, proben: 1 };
    expect(erweiterteProbeEintragen(p, erfolgsgrade(19, 20), undefined, 1)).toEqual({ fp: 3, proben: 2 });
    expect(erweiterteProbeEintragen(p, erfolgsgrade(19, 20))).toEqual({ fp: 2, proben: 2 });
    expect(erweiterteProbeEintragen(p, erfolgsgrade(5, 20), undefined, 4).gescheitert).toBe(true);
    expect(erweiterteProbeEintragen(p, erfolgsgrade(12, 20), undefined, -3).fp).toBe(0);
  });
});

const Rahmen: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { state, dispatch } = useCharacterState();
  const calc = useCalculations(state);
  useEffect(() => { dispatch({ type: 'LOAD_STATE', payload: { ...DEFAULT_STATE, playState: { ...DEFAULT_STATE.playState, healthSlots: Array.from({ length: 20 }, () => ({ type: 'empty' as const })) } } }); }, []);
  return <CharacterContext.Provider value={{ state, dispatch, calc }}><PlaySessionProvider>{children}</PlaySessionProvider></CharacterContext.Provider>;
};

describe('Würfeldialog', () => {
  it('Klettern: erweiterte Probe, Fortschrittspunkte aus der Höhe', () => {
    render(<Rahmen><RollModal wuerfelnder="held" skillName="Athletik" baseValue={8} onClose={() => {}} /></Rahmen>);
    fireEvent.click(screen.getByTestId('anwendung-1'));
    fireEvent.change(screen.getByTestId('anwendung-strecke'), { target: { value: '10' } });
    expect((screen.getByTestId('erweitert-ziel') as HTMLInputElement).value).toBe('4');
    fireEvent.click(screen.getAllByTestId('anwendung-schwierigkeit')[1]);
    expect(screen.getByDisplayValue('20')).toBeTruthy();
  });
  it('Springen: Anlauf als Modifikator', () => {
    render(<Rahmen><RollModal wuerfelnder="held" skillName="Athletik" baseValue={8} onClose={() => {}} /></Rahmen>);
    fireEvent.click(screen.getByTestId('anwendung-2'));
    fireEvent.change(screen.getByTestId('anwendung-anlauf'), { target: { value: '3' } });
    expect(document.body.textContent).toMatch(/Gesamt-Modifikator:\+3/);
  });
  it('Einstellung des Gegenübers bei sozialen Fertigkeiten', () => {
    render(<Rahmen><RollModal wuerfelnder="held" skillName="Redegewandtheit" baseValue={8} onClose={() => {}} /></Rahmen>);
    fireEvent.change(screen.getByTestId('einstellung'), { target: { value: 'Freundlich' } });
    expect(document.body.textContent).toMatch(/Gesamt-Modifikator:\+6/);
  });
  it('Aufführung: Einstellung des Publikums und Verdienst mit Aufwand', () => {
    render(<Rahmen><RollModal wuerfelnder="held" skillName="Darbietung" baseValue={8} anwendung="Aufführung" onClose={() => {}} /></Rahmen>);
    expect(screen.getByTestId('einstellung')).toBeTruthy();
    expect(screen.getByDisplayValue('20')).toBeTruthy();
  });
  it('Verdienst einer einfachen Aufführung: W10 je EG, halbiert', () => {
    render(<Rahmen><AuswirkungAnzeige fertigkeit="Darbietung" differenz={7} eg={2} patzer={false} anwendungTitel="Aufführung" aufwandFaktor={0.5} /></Rahmen>);
    fireEvent.click(screen.getByTestId('auswirkung-ergebnis-wurf'));
    const t = screen.getByTestId('auswirkung-ergebnis').textContent!;
    expect(t).toMatch(/^Verdienst: \d+ Kupfermünzen \(2W10 ×0,5\)$/);
    expect(Number(t.match(/\d+/)![0])).toBeLessThanOrEqual(10);
    expect(screen.getByTestId('auswirkung-bonus').textContent).toMatch(/^\+2 merken/);
  });
  it('Schwarzmarkt: 10 % + 10 % je EG', () => {
    render(<Rahmen><AuswirkungAnzeige fertigkeit="Diplomatie" differenz={7} eg={2} patzer={false} anwendungTitel="Handeln und Feilschen" ergebnisErsatz={{ basis: 10, je_eg: 10 }} /></Rahmen>);
    expect(screen.getByTestId('auswirkung-ergebnis').textContent).toBe('Preis zu deinen Gunsten: 30 %');
  });
  it('Investition: Verlust je negativem EG, verheerend alles', () => {
    const { unmount } = render(<Rahmen><AuswirkungAnzeige fertigkeit="Diplomatie" differenz={-7} eg={-2} patzer={false} anwendungTitel="Investition" /></Rahmen>);
    expect(screen.getByTestId('auswirkung-ergebnis').textContent).toBe('Investition: -10 %');
    unmount();
    render(<Rahmen><AuswirkungAnzeige fertigkeit="Diplomatie" differenz={-20} eg={-6} patzer={false} anwendungTitel="Investition" /></Rahmen>);
    expect(screen.getByTestId('auswirkung-ergebnis').textContent).toBe('Investition: ganz verloren');
  });
  it('Zeitraum je Einzelprobe aus der Anwendung', () => {
    render(<Rahmen><RollModal wuerfelnder="held" skillName="Athletik" baseValue={8} onClose={() => {}} /></Rahmen>);
    fireEvent.click(screen.getByTestId('anwendung-1'));
    expect((screen.getByTestId('erweitert-zeitraum') as HTMLInputElement).value).toBe('1 Minute');
  });
  it('Auswirkung einer Anwendung: Handeln mit Preisnachlass', () => {
    render(<Rahmen><AuswirkungAnzeige fertigkeit="Diplomatie" differenz={9} eg={3} patzer={false} anwendungTitel="Handeln und Feilschen" /></Rahmen>);
    expect(screen.getByTestId('auswirkung-ergebnis').textContent).toBe('Preis zu deinen Gunsten: 20 %');
  });
  it('Klettern knapp misslungen: Schaden-Knopf, kein Fortschritt-Knopf', () => {
    render(<Rahmen><AuswirkungAnzeige fertigkeit="Athletik" differenz={-1} eg={0} patzer={false} anwendungTitel="Klettern" erweitert /></Rahmen>);
    expect(screen.getByTestId('auswirkung').textContent).toMatch(/Schrammen/);
    expect(screen.getByTestId('auswirkung-schaden')).toBeTruthy();
  });
});
