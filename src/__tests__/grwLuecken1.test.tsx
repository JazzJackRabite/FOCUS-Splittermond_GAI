/**
 * GRW-Lücken aus der Regelabdeckung, erster Block:
 * Streiftreffer mit Betäubung statt Abzug (S. 161), Fernkampf über die Reichweite (S. 162),
 * Splittergabe Widerstand, verstärkte und geheime Mondgabe (S. 81), kanalisierte Zauber im Schlaf/bewusstlos (S. 195–196).
 */
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { AttackModal, type AttackSuccessResult } from '../components/play/AttackModal';
import { grundreichweiteVon, kampfsituationen, reichweitenEg } from '../regelwerk/kampflage';
import { mondgabe } from '../regelwerk/grwListen';
import { mondgabeWirkung } from '../components/play/Mondgabe';
import { gabeRisikoNiedrigsterNeu, gabeSicherheitDrei, type WurfErgebnis } from '../utils/wuerfeln';
import { splitterWiderstand } from '../regelwerk/schadenUndHeilung';
import { DEFAULT_STATE, kanalisierteZauberOhneBewusstsein } from '../hooks/useCharacterState';
import type { CharacterState } from '../types';

const w = (dice: number[], result: number, extra: Partial<WurfErgebnis> = {}): WurfErgebnis => ({ dice, result, isCrit: false, isFumble: false, ...extra });

describe('Fernkampf über die Reichweite (GRW S. 162)', () => {
  const r = kampfsituationen().reichweite;
  it('Regel aus dem Paket: 1 EG je angefangene Grundreichweite, höchstens 5 EG', () => {
    expect(r).toEqual({ egJeGrundreichweite: 1, hoechstensEg: 5 });
  });
  it('Beispiel Langbogen 35 m auf 100 m: 2 EG', () => {
    expect(reichweitenEg(100, 35, r)).toEqual({ eg: 2, zuWeit: false });
  });
  it('innerhalb der Reichweite 0 EG; knapp darüber 1 EG; sechsfach 5 EG; darüber zu weit', () => {
    expect(reichweitenEg(35, 35, r).eg).toBe(0);
    expect(reichweitenEg(36, 35, r).eg).toBe(1);
    expect(reichweitenEg(210, 35, r)).toEqual({ eg: 5, zuWeit: false });
    expect(reichweitenEg(211, 35, r).zuWeit).toBe(true);
  });
  it('Reichweite aus der Waffenangabe', () => {
    expect(grundreichweiteVon('35')).toBe(35);
    expect(grundreichweiteVon('25 m')).toBe(25);
    expect(grundreichweiteVon('Fernkampf')).toBe(0);
  });
  it('Dialog: Entfernung 100 m mit Langbogen braucht 2 EG; 2 EG reichen nicht für die Deckung dazu', () => {
    render(<AttackModal target={{ weapon: { name: 'Langbogen', damage: '2W6+3', wgs: 10, range: '35' }, skillName: 'Schusswaffen', skillTotal: 10, targetVTD: 15 }}
      splitterpunkte={0} onClose={() => {}} onSpendSplitterpunkt={() => {}} onAttackSuccess={() => {}} onAttackFailure={() => {}} />);
    fireEvent.change(screen.getByTestId('ziel-entfernung'), { target: { value: '100' } });
    expect(screen.getByTestId('reichweite-eg').textContent).toContain('+2 EG');
    fireEvent.click(screen.getByRole('button', { name: /Tisch-Wurf/ }));
    fireEvent.change(screen.getByPlaceholderText('z.B. 14'), { target: { value: '11' } }); // 21 gegen 15: 2 EG
    fireEvent.click(screen.getByRole('button', { name: 'Übernehmen' }));
    expect(screen.queryByTestId('zu-weit')).toBeNull();
  });
  it('Dialog: 1 EG bei 100 m Entfernung: zu weit', () => {
    render(<AttackModal target={{ weapon: { name: 'Langbogen', damage: '2W6+3', wgs: 10, range: '35' }, skillName: 'Schusswaffen', skillTotal: 10, targetVTD: 15 }}
      splitterpunkte={0} onClose={() => {}} onSpendSplitterpunkt={() => {}} onAttackSuccess={() => {}} onAttackFailure={() => {}} />);
    fireEvent.change(screen.getByTestId('ziel-entfernung'), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: /Tisch-Wurf/ }));
    fireEvent.change(screen.getByPlaceholderText('z.B. 14'), { target: { value: '8' } }); // 18 gegen 15: 1 EG
    fireEvent.click(screen.getByRole('button', { name: 'Übernehmen' }));
    expect(screen.getByTestId('zu-weit').textContent).toContain('1 von 2 EG');
  });
});

describe('Streiftreffer: stattdessen Betäubungsschaden für den Angreifer (GRW S. 161)', () => {
  it('Hammerschlag ohne EG: Wahl Betäubung, 2 Punkte gehen an den Angreifer, kein Abzug', () => {
    const erfolg = vi.fn<(r: AttackSuccessResult) => void>();
    render(<AttackModal target={{ weapon: { name: 'Streitkolben', damage: '1W6+4', wgs: 8 }, skillName: 'Hiebwaffen', skillTotal: 10, targetVTD: 15 }}
      characterMasteries={[{ name: 'Hammerschlag (S2)', skill: 'Hiebwaffen' }] as never}
      splitterpunkte={0} onClose={() => {}} onSpendSplitterpunkt={() => {}} onAttackSuccess={erfolg} onAttackFailure={() => {}} />);
    const knopf = screen.getAllByTestId(/^manoever-/).find((b) => /Hammerschlag/.test(b.textContent ?? ''))!;
    fireEvent.click(knopf);
    fireEvent.click(screen.getByRole('button', { name: /Tisch-Wurf/ }));
    fireEvent.change(screen.getByPlaceholderText('z.B. 14'), { target: { value: '5' } }); // 15 gegen 15: 0 EG
    fireEvent.click(screen.getByRole('button', { name: 'Übernehmen' }));
    expect(screen.getByTestId('streiftreffer')).toBeTruthy();
    fireEvent.click(screen.getByTestId('streif-betaeubung'));
    fireEvent.click(screen.getAllByRole('button', { name: /^Schaden würfeln/ })[0]);
    fireEvent.click(screen.getByRole('button', { name: /Angriff vollenden/ }));
    expect(erfolg).toHaveBeenCalledTimes(1);
    const r = erfolg.mock.calls[0][0];
    expect(r.streiftreffer).toBe(true);
    expect(r.streiftrefferBetaeubung).toBe(2);
    expect(r.damageRoll?.breakdownText ?? '').not.toMatch(/Streif/);
  });
});

describe('Splittergaben und Mondzeichen (GRW S. 81)', () => {
  it('Widerstand +3 aus dem Paket', () => {
    expect(splitterWiderstand()?.punkte).toBe(3);
  });
  it('verstärkte Gabe: 2 SP ab Heldengrad 2; geheime Gabe ab Heldengrad 4', () => {
    const g = mondgabe('Der Fels')!;
    expect(g.verstaerkt).toMatchObject({ kosten: 2, abHeldengrad: 2, art: 'sicherheit_drei_addieren', hoechsterHoechstens: 5 });
    expect(g.geheim?.abHeldengrad).toBe(4);
    expect(mondgabe('Der Blitz')!.verstaerkt).toMatchObject({ kosten: 2, abHeldengrad: 2 });
    expect(mondgabe('Der Blitz')!.verstaerkt?.art).toBeUndefined();
  });
  it('Der Fels verstärkt: dritter Würfel addiert (höchster Würfel höchstens 5)', () => {
    expect(gabeSicherheitDrei('safe', w([4, 3], 4), 5, () => 0.55)?.result).toBe(13);
    expect(gabeSicherheitDrei('safe', w([6, 3], 6), 5)).toBeNull();
  });
  it('Der Spieler verstärkt: niedrigster Würfel neu, nicht bei Patzer', () => {
    const n = gabeRisikoNiedrigsterNeu('risk', w([4, 5, 8, 9], 17), () => 0.95, { patzer: 3, triumph: 19 });
    expect(n?.dice).toEqual([5, 8, 9, 10]);
    expect(n?.result).toBe(19);
    expect(gabeRisikoNiedrigsterNeu('risk', w([1, 1, 8, 9], 2, { isFumble: true }))).toBeNull();
  });
  it('Blutiges Antlitz verstärkt: Bonus +3 zusätzlich', () => {
    const v = mondgabe('Blutiges Antlitz des Mondes')!.verstaerkt!;
    expect(v.zusatzBonus).toBe(3);
    expect(mondgabeWirkung(v.art!, 'standard', w([5, 5], 10), -2, undefined, v.zusatzBonus)?.bonus).toBe(7);
  });
});

describe('Kanalisierte Zauber enden im Schlaf oder bewusstlos (GRW S. 195–196)', () => {
  const mit = (keys: string[]): CharacterState => ({
    ...DEFAULT_STATE,
    playState: {
      ...DEFAULT_STATE.playState,
      focus: { exhausted: 1, channeled: 5, consumed: 0 },
      channeledSpells: [{ id: 'a', name: 'Rüstung', channeledFocus: 3 }, { id: 'b', name: 'Licht', channeledFocus: 2 }] as never,
      conditions: keys.map((key, i) => ({ id: String(i), key })),
    },
  });
  it('bewusstlos: alle enden, kanalisierter Fokus wird erschöpft', () => {
    const s = kanalisierteZauberOhneBewusstsein(mit(['Bewusstlos']));
    expect(s.playState.channeledSpells).toEqual([]);
    expect(s.playState.focus).toEqual({ exhausted: 6, channeled: 0, consumed: 0 });
  });
  it('schlafend ebenso; benommen nicht', () => {
    expect(kanalisierteZauberOhneBewusstsein(mit(['Schlafend'])).playState.channeledSpells).toEqual([]);
    const b = mit(['Benommen']);
    expect(kanalisierteZauberOhneBewusstsein(b)).toBe(b);
  });
});

import { abwehrErhoehung, aktiveAbwehrRegel, ausweichsprungRegel, defensivEg } from '../regelwerk/abwehr';
import { istVerheerend, kampfPatzertabelle, patzerZeile, zauberPatzerSumme, zauberPatzertabelle } from '../regelwerk/patzer';
import { RollModal } from '../components/play/RollModal';

describe('Aktive Abwehr (GRW S. 163–164)', () => {
  const r = aktiveAbwehrRegel()!;
  it('Regel aus dem Paket', () => {
    expect(r).toMatchObject({ schwierigkeit: 15, bonusBeiGelingen: 1, bonusJeEg: 1, schildAttribute: ['INT', 'STÄ'], ausweichen: 'Akrobatik', kw: 'Zähigkeit', gw: 'Entschlossenheit' });
    expect(ausweichsprungRegel()).toMatchObject({ fertigkeit: 'Akrobatik', schwierigkeit: 15, minderungBeiGelingen: 1, minderungJeEg: 1 });
  });
  it('Beispiel Rattling: 20 gegen 15, 1 EG → VTD +2 (19 → 21)', () => {
    expect(abwehrErhoehung(r, true, 1)).toBe(2);
    expect(abwehrErhoehung(r, false, 0)).toBe(0);
  });
  it('Merkmal Defensiv: zusätzliche EG je Stufe', () => {
    expect(defensivEg('Defensiv 2')).toBe(2);
    expect(defensivEg('Scharf 2')).toBe(0);
    expect(abwehrErhoehung(r, true, 0, 2)).toBe(3);
  });
  it('Würfeldialog zeigt den erhöhten Widerstand', () => {
    render(<RollModal skillName="Aktive Abwehr: Ausweichen (Akrobatik)" baseValue={8} initialSchwierigkeit={15} onClose={() => {}}
      abwehr={{ widerstand: 'VTD', wert: 19, defensivEg: 0, bonusBeiGelingen: 1, bonusJeEg: 1, quelle: 'GRW S. 163–164' }} />);
    vi.useFakeTimers();
    const zufall = vi.spyOn(Math, 'random').mockReturnValue(0.55); // zwei Sechsen: 8 + 12 = 20 gegen 15, 1 EG
    fireEvent.click(screen.getByRole('button', { name: /Würfeln!/ }));
    act(() => { vi.advanceTimersByTime(1000); });
    zufall.mockRestore();
    vi.useRealTimers();
    expect(screen.getByTestId('abwehr-ergebnis').textContent).toContain('19 → 21');
  });
});

describe('Patzertabellen (GRW S. 172, 199–200)', () => {
  it('verheerend: Patzer oder höchstens −5 EG', () => {
    expect(istVerheerend(0, true)).toBe(true);
    expect(istVerheerend(-5, false)).toBe(true);
    expect(istVerheerend(-4, false)).toBe(false);
  });
  it('Kampf: 2 → Benommen, 20 → Schwere Verwundung', () => {
    const t = kampfPatzertabelle()!;
    expect(patzerZeile(t, 2)?.name).toBe('Benommen');
    expect(patzerZeile(t, 11)?.name).toBe('Straucheln');
    expect(patzerZeile(t, 20)?.name).toBe('Schwere Verwundung');
  });
  it('Zauberer: 2W10 + negative EG × Fokuskosten', () => {
    const t = zauberPatzertabelle()!;
    expect(zauberPatzerSumme(10, -5, 4)).toBe(30);
    expect(patzerZeile(t, 30)?.name).toBe('störend');
    expect(patzerZeile(t, 300)?.name).toBe('einäschernd');
  });
});
