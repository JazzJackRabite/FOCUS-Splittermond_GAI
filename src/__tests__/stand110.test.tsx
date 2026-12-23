/**
 * Stand 110: Initiativwurf (GRW S. 157), Überraschung (S. 158), Zusammenarbeit im Kampf (S. 167), Initiative aus Zaubern
 * (Verstärkung eines GRW-Zaubers) und Verstärkungen, die am Zauberer zählen. Zahlen aus dem Paket.
 */
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { aktiverKatalog } from '../regelwerk/bruecke';
import { beitragImKampf, helferMeisterschaften, helferRegel, initiativeAusText, initiativRegel, initiativWuerfel, startfeld } from '../regelwerk/kampfbeginn';
import { kampfwerte } from '../regelwerk/zauberwerte';
import { AttackModal, type AttackSuccessResult, type AttackFailureResult } from '../components/play/AttackModal';
import { InitiativWurf } from '../components/play/InitiativWurf';
import { WURF_DAUER_MS } from '../components/ui/WuerfelFlaeche';
import { PlaySharedVitals } from '../components/play/PlaySharedVitals';
import { AuswirkungAnzeige } from '../components/play/AuswirkungAnzeige';
import { CharacterContext } from '../context/CharacterContext';
import { PlaySessionProvider, usePlaySession } from '../context/PlaySessionContext';
import { useCharacterState } from '../hooks/useCharacterState';
import { useCalculations } from '../hooks/useCalculations';
import { zauberHoechstbonus } from '../utils/magicRules';
import type { CharacterState, Mastery } from '../types';

const K = () => aktiverKatalog()!;
/** Meisterschaften mit Sonderregeln für den Hilfsangriff, am Feld erkannt */
const mitFeld = (f: 'fertigkeit' | 'widerstand') => K().nachTyp('meisterschaft').find((e) => e.daten.strukturiert?.zusammenarbeit_kampf?.[f])!.id;
const m = (id: string, skill: string): Mastery => ({ id, name: K().get(id)!.name, tier: 1, cost: 0, isFree: false, isCreationBonus: false, source: 'GRW', skill });
/** GRW-Zauber, dessen Verstärkung die Initiative senkt (Name aus dem Paket) */
const iniZauber = () => K().nachTyp('zauber').find((e) => (e.daten.spielwerte?.werte ?? []).some((w: { bezug: string }) => w.bezug === 'INI'))!;

let stand: CharacterState; let api: ReturnType<typeof usePlaySession>; let sende: (a: never) => void;
const Sonde: React.FC = () => { api = usePlaySession(); return null; };
const Huelle: React.FC<{ children: React.ReactNode; vorher?: (s: CharacterState) => CharacterState }> = ({ children, vorher }) => {
  const { state: roh, dispatch } = useCharacterState();
  const state = vorher ? vorher(roh) : roh;
  const calc = useCalculations(state);
  stand = state; sende = dispatch as never;
  return <CharacterContext.Provider value={{ state, dispatch, calc }}><PlaySessionProvider><Sonde />{children}</PlaySessionProvider></CharacterContext.Provider>;
};
const titel = () => api.protocolHistory.map((e) => ('title' in e ? e.title : e.label));
beforeEach(() => localStorage.clear());

describe('Regeln aus dem Paket', () => {
  it('Initiative − 1W6, Überrascht +10 Ticks; das Buchbeispiel und negative Startfelder', () => {
    const r = initiativRegel()!;
    expect(r).toMatchObject({ anzahl: 1, seiten: 6, ueberraschtTicks: 10 });
    expect([0, 0.999].map((z) => initiativWuerfel(r, () => z))).toEqual([1, 6]);
    expect(startfeld(8, 3)).toBe(5);
    expect(startfeld(8, 3, [10])).toBe(15);
    expect(startfeld(2, 6)).toBe(-4);
  });
  it('Initiative aus dem Wertekasten, auch negativ mit typografischem Minus', () => {
    expect(['7-1W6', '-1-1W6', '–2-1W6', '−3-1W6', '10', '', undefined].map((t) => initiativeAusText(t))).toEqual([7, -1, -2, -3, 10, null, null]);
    // alle Wesen des GRW mit Waffen haben eine lesbare Initiative
    const ohne = K().nachTyp('kreatur').flatMap((e) => (e.daten.waffen ?? []).filter((w: { ini?: string }) => initiativeAusText(w.ini) === null).map(() => e.name));
    expect(ohne).toEqual([]);
  });
  it('Hilfsangriff: 8 Ticks, Verteidigung −5, +1 (+1 je EG) bzw. −1 (−1 je negativem EG)', () => {
    const r = helferRegel()!;
    expect(r).toMatchObject({ ticks: 8, verteidigung: -5, bonus: 1, jeEg: 1 });
    expect([beitragImKampf(true, 0, r), beitragImKampf(true, 3, r), beitragImKampf(false, 0, r), beitragImKampf(false, -2, r)]).toEqual([1, 4, -1, -3]);
    expect(helferMeisterschaften([mitFeld('fertigkeit')])).toMatchObject({ fertigkeit: { name: 'Darbietung' } });
    expect(helferMeisterschaften([mitFeld('widerstand')])).toMatchObject({ widerstand: { wert: 'GW', aenderung: 0 } });
    expect(helferMeisterschaften([])).toEqual({});
  });
});

describe('Initiativwurf', () => {
  it('Wurf vom Tisch, Überrascht und Modifikator; Ergebnis kommt ins Protokoll', () => {
    render(<Huelle><InitiativWurf initiative={7} onClose={() => {}} /></Huelle>);
    expect((screen.getByTestId('initiative-fertig') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByTestId('initiative-tisch'), { target: { value: '4' } });
    expect(screen.getByTestId('initiative-ergebnis').textContent).toContain('Start auf Tick 3');
    fireEvent.click(screen.getByTestId('initiative-ueberrascht'));
    expect(screen.getByTestId('initiative-ergebnis').textContent).toContain('Start auf Tick 13');
    fireEvent.change(screen.getByTestId('initiative-modifikator'), { target: { value: '-2' } });
    expect(screen.getByTestId('initiative-ergebnis').textContent).toContain('Start auf Tick 11');
    act(() => { fireEvent.click(screen.getByTestId('initiative-fertig')); });
    expect(titel()[0]).toBe('Initiative: Start auf Tick 11');
  });
  it('Würfeln in der App: gleiche Animation wie die anderen Wurf-Modale, danach Würfel mit Augenzahl', () => {
    vi.useFakeTimers();
    try {
      render(<Huelle><InitiativWurf initiative={7} onClose={() => {}} /></Huelle>);
      fireEvent.click(screen.getByTestId('initiative-wuerfeln'));
      expect(screen.getByTestId('wuerfel-rollen').querySelectorAll('.dice-roll').length).toBe(1);
      expect(screen.queryByTestId('initiative-ergebnis')).toBeNull();
      expect((screen.getByTestId('initiative-wuerfeln') as HTMLButtonElement).disabled).toBe(true);
      act(() => { vi.advanceTimersByTime(WURF_DAUER_MS); });
      expect(screen.queryByTestId('wuerfel-rollen')).toBeNull();
      const auge = Number(screen.getByTestId('initiative-wuerfel').textContent);
      expect(auge).toBeGreaterThanOrEqual(1);
      expect(auge).toBeLessThanOrEqual(6);
      expect(screen.getByTestId('initiative-ergebnis').textContent).toContain(`Start auf Tick ${7 - auge}`);
    } finally {
      vi.useRealTimers();
    }
  });
  it('unzulässige Würfe vom Tisch zählen nicht; negatives Startfeld wird erklärt', () => {
    render(<Huelle><InitiativWurf initiative={2} onClose={() => {}} /></Huelle>);
    fireEvent.change(screen.getByTestId('initiative-tisch'), { target: { value: '7' } });
    expect(screen.queryByTestId('initiative-ergebnis')).toBeNull();
    fireEvent.change(screen.getByTestId('initiative-tisch'), { target: { value: '6' } });
    expect(screen.getByTestId('initiative-ergebnis').textContent).toMatch(/Tick −4.*4 Felder vor Position 0/);
  });
  it('Mondzeichen-Gabe gegen Überraschung: kein Aufschlag, Initiative −2, kostet 1 Splitterpunkt', () => {
    const zeichen = K().nachTyp('mondzeichen').find((e) => e.daten.gabe_strukturiert?.art === 'ueberraschung_aufheben')!.name;
    render(<Huelle vorher={(s) => ({ ...s, moonSign: zeichen })}><InitiativWurf initiative={7} onClose={() => {}} /></Huelle>);
    act(() => sende({ type: 'PLAY_SET_SPLITTER', payload: 3 } as never));
    fireEvent.change(screen.getByTestId('initiative-tisch'), { target: { value: '1' } });
    expect(screen.queryByTestId('initiative-gabe')).toBeNull(); // nur bei Überraschung
    fireEvent.click(screen.getByTestId('initiative-ueberrascht'));
    act(() => { fireEvent.click(screen.getByTestId('initiative-gabe')); });
    expect(screen.getByTestId('initiative-ergebnis').textContent).toContain('Start auf Tick 4');
    expect(stand.playState.splitterPoints).toBe(2);
  });
  it('Begleiter: ohne Gaben und Meisterschaften des Helden, mit Namen im Protokoll', () => {
    render(<Huelle><InitiativWurf begleiter="Wolf (Biss)" initiative={5} onClose={() => {}} /></Huelle>);
    fireEvent.change(screen.getByTestId('initiative-tisch'), { target: { value: '5' } });
    act(() => { fireEvent.click(screen.getByTestId('initiative-fertig')); });
    expect(titel()[0]).toBe('Wolf (Biss): Initiative: Start auf Tick 0');
  });
  it('Hinterhalt nicht bemerkt: merken, im nächsten Initiativwurf vorgewählt, danach gelöscht', () => {
    const { rerender } = render(<Huelle><AuswirkungAnzeige fertigkeit="Wahrnehmung" anwendungTitel="Hinterhalt bemerken" differenz={-4} eg={-1} patzer={false} /></Huelle>);
    expect(screen.getByTestId('auswirkung-ergebnis').textContent).toContain('+10 Ticks');
    act(() => { fireEvent.click(screen.getByTestId('auswirkung-ueberrascht')); });
    expect(stand.playState.ueberrascht).toBe(true);
    rerender(<Huelle><InitiativWurf initiative={7} onClose={() => {}} /></Huelle>);
    fireEvent.change(screen.getByTestId('initiative-tisch'), { target: { value: '2' } });
    expect(screen.getByTestId('initiative-ergebnis').textContent).toContain('Start auf Tick 15');
    act(() => { fireEvent.click(screen.getByTestId('initiative-fertig')); });
    expect(stand.playState.ueberrascht).toBeUndefined();
  });
  it('Spielen: Knopf bei den abgeleiteten Werten, mit der wirksamen Initiative', () => {
    render(<Huelle><PlaySharedVitals /></Huelle>);
    act(() => { fireEvent.click(screen.getByTestId('initiative-oeffnen')); });
    fireEvent.change(screen.getByTestId('initiative-tisch'), { target: { value: '1' } });
    expect(screen.getByTestId('initiative-ergebnis')).toBeTruthy();
  });
});

describe('Initiative aus Zaubern', () => {
  it('die Verstärkung senkt die Initiative um 2, unverstärkt nicht; Höchstbonus aus Zauberei gilt', () => {
    const z = iniZauber();
    const an = { id: 'z', name: z.name, selectedEnhancementIds: ['v'] };
    expect(kampfwerte(K(), [an]).ini).toBe(-2);
    expect(kampfwerte(K(), [{ id: 'z', name: z.name }]).ini).toBe(0);
    const eng = kampfwerte(K(), [an], 1);
    expect(eng.ini).toBe(-1);
    expect(eng.hinweise.join()).toContain('INI: Zauberbonus 2 auf Höchstbonus 1 begrenzt');
  });
  it('steht im Spielen-Tab in der Initiative', () => {
    const z = iniZauber();
    const { rerender } = render(<Huelle><PlaySharedVitals /></Huelle>);
    const lies = () => { act(() => { fireEvent.click(screen.getByTestId('initiative-oeffnen')); }); fireEvent.change(screen.getByTestId('initiative-tisch'), { target: { value: '1' } }); const t = screen.getByTestId('initiative-ergebnis').textContent!; act(() => { fireEvent.click(screen.getByText('Abbrechen')); }); return Number(t.match(/Tick (−?\d+)/)![1].replace('−', '-')); };
    const vorher = lies();
    rerender(<Huelle vorher={(s) => ({ ...s, playState: { ...s.playState, channeledSpells: [{ id: 'z', name: z.name, cost: 'K8V2', selectedEnhancementIds: ['v'] } as never] } })}><PlaySharedVitals /></Huelle>);
    expect(lies()).toBe(vorher - 2);
  });
  it('jede Verstärkung mit neuem Zahlenwert ist erfasst: Zähigkeit, Heimlichkeit und Widerstände', () => {
    const sw = (id: string) => K().get(`grw:zauber:${id}`)!.daten.spielwerte.werte as { bezug: string; wert: number; verstaerkt?: number }[];
    expect(sw('ausdauer-staerken')).toMatchObject([{ bezug: 'fertigkeit', wert: 2, verstaerkt: 3 }]);
    expect(sw('unauffaelligkeit')).toMatchObject([{ bezug: 'fertigkeit', wert: 2, verstaerkt: 3 }]);
    expect(sw('standfest').map((x) => [x.wert, x.verstaerkt])).toEqual([[1, 2], [1, 2], [1, 2]]);
    expect(sw('gedankenschutz')).toMatchObject([{ bezug: 'GW', wert: 3, verstaerkt: 4 }]);
  });
  it('Höchstbonus steigt durch eine Meisterschaft mit dem Feld maximalbonus', () => {
    const w = (gilt: string) => ({ quelle: 'x', quelleName: 'x', quelleTyp: 'meisterschaft', status: 'dauerhaft', wirkung: { art: 'wert_erhoeht', bezug: 'maximalbonus', wert: 2, gilt, traeger: 'selbst', beleg: '' } }) as never;
    expect(zauberHoechstbonus({ regelwerk: { hoechstbonus: 3 }, wirkungen: { liste: [w('immer')] } })).toBe(5);
    expect(zauberHoechstbonus({ regelwerk: { hoechstbonus: 3 }, wirkungen: { liste: [w('bedingt')] } })).toBe(3);
    expect(zauberHoechstbonus({ regelwerk: { hoechstbonus: 3 } })).toBe(3);
  });
});

describe('Zusammenarbeit im Kampf', () => {
  const zeige = (opt: { masteries?: Mastery[]; onOk?: (r: AttackSuccessResult) => void; onNein?: (r: AttackFailureResult) => void; category?: string; skill?: string } = {}) => render(
    <Huelle vorher={(s) => ({ ...s, masteries: { Darbietung: opt.masteries ?? [] } })}>
      <AttackModal target={{ weapon: { name: 'Axt', wgs: 11, damage: '1W10+4', range: 'Nahkampf', category: opt.category ?? '' }, skillName: opt.skill ?? 'Hiebwaffen', skillTotal: 12, fertigkeitspunkte: 6, targetVTD: 25 }}
        characterMasteries={opt.masteries ?? []} splitterpunkte={0} onClose={() => {}} onSpendSplitterpunkt={() => {}} onAttackSuccess={opt.onOk ?? (() => {})} onAttackFailure={opt.onNein ?? (() => {})} />
    </Huelle>);
  const tisch = (n: number) => { fireEvent.click(screen.getByText('Tisch-Wurf')); fireEvent.change(screen.getByPlaceholderText('z.B. 14'), { target: { value: String(n) } }); fireEvent.click(screen.getByText('Übernehmen')); };

  it('Hilfsangriff: VTD 25 → 20, 8 Ticks statt WGS 11, kein Schaden, Bonus +1 +1 je EG', () => {
    let erg: AttackSuccessResult | null = null;
    zeige({ onOk: (r) => { erg = r; } });
    expect(screen.getByTestId('angriff-ticks').textContent).toContain('11');
    fireEvent.click(screen.getByTestId('angriff-helfen'));
    expect(screen.getByTestId('angriff-ticks').textContent).toContain('8 Ticks');
    tisch(14); // 14 + 12 = 26 gegen 20: 2 EG
    expect(screen.getByTestId('hilfe-beitrag').textContent).toContain('+3 für den nächsten Nahkampfangriff');
    expect(screen.queryByText(/Schaden auswürfeln/)).toBeNull();
    expect(screen.queryByTestId('eg-wucht')).toBeNull();
    fireEvent.click(screen.getByText(/Angriff vollenden/));
    expect(erg!).toMatchObject({ targetVTD: 20, eg: 2 });
    expect(erg!.hilfe).toContain('+3');
    expect(erg!.damageRoll).toBeUndefined();
  });
  it('misslungen: Malus −1 je negativem EG zusätzlich', () => {
    let erg: AttackFailureResult | null = null;
    zeige({ onNein: (r) => { erg = r; } });
    fireEvent.click(screen.getByTestId('angriff-helfen'));
    tisch(4); // 16 gegen 20: −1 EG
    expect(screen.getByTestId('hilfe-beitrag').textContent).toContain('−2 für den nächsten');
    fireEvent.click(screen.getByText(/Angriff vollenden/));
    expect(erg!.hilfe).toContain('−2');
  });
  it('Patzer beim Hilfsangriff: die −3 EG zählen zum Malus', () => {
    zeige();
    fireEvent.click(screen.getByTestId('angriff-helfen'));
    tisch(3); // 15 gegen 20: −1 EG, Patzer −3 → −4 EG
    expect(screen.getByTestId('hilfe-beitrag').textContent).toContain('−5 für den nächsten');
  });
  it('Hauptangreifer: gesammelter Modifikator der Helfenden zählt zum Angriff', () => {
    zeige();
    const plus = screen.getByLabelText('Modifikator der Helfenden +1');
    fireEvent.click(plus); fireEvent.click(plus); fireEvent.click(plus);
    expect(screen.getByTestId('lage-summe').textContent).toContain('Zusammenarbeit +3');
    tisch(10); // 10 + 12 + 3 = 25: getroffen
    expect(screen.queryByTestId('hilfe-beitrag')).toBeNull();
    expect(screen.getByText(/Schaden auswürfeln/)).toBeTruthy();
  });
  it('mit den Meisterschaften: Darbietung statt der Kampffertigkeit, GW ohne Abzug statt der gesenkten VTD', () => {
    let erg: AttackSuccessResult | null = null;
    zeige({ masteries: [m(mitFeld('fertigkeit'), 'Darbietung'), m(mitFeld('widerstand'), 'Darbietung')], onOk: (r) => { erg = r; } });
    expect(screen.queryByTestId('helfen-fertigkeit')).toBeNull();
    fireEvent.click(screen.getByTestId('angriff-helfen'));
    const wert = Number(screen.getByTestId('helfen-fertigkeit').textContent!.match(/\((\d+)\)/)![1]);
    fireEvent.click(screen.getByTestId('helfen-fertigkeit'));
    fireEvent.click(screen.getByTestId('helfen-widerstand'));
    tisch(18);
    if (erg === null) fireEvent.click(screen.getByText(/Angriff vollenden/));
    expect(screen.getByText(/Geistiger Widerstand \(GW\) des Ziels/)).toBeTruthy();
    if (18 + wert >= 25) expect(erg!).toMatchObject({ targetVTD: 25, totalRoll: 18 + wert });
  });
  it('nicht im Fernkampf', () => {
    zeige({ skill: 'Schusswaffen', category: 'Fernkampf' });
    expect(screen.queryByTestId('zusammenarbeit')).toBeNull();
  });
});
