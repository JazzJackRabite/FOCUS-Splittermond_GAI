/**
 * Stand 105: Tick-Kosten jeder Handlung aus dem Paket (GRW S. 95, 157–167, 187, 222). Die Tickleiste führt die Spielleitung;
 * das Tool zeigt, was Angriff, Zauber, Bewegung und andere Handlungen kosten.
 */
import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CharacterContext } from '../context/CharacterContext';
import { DEFAULT_STATE } from '../hooks/useCharacterState';
import { AttackModal } from '../components/play/AttackModal';
import { CastSpellModal } from '../components/play/CastSpellModal';
import { RollModal } from '../components/play/RollModal';
import { HandlungenKarte } from '../components/play/Handlungsliste';
import { TickMarke, ZauberTickMarke } from '../components/play/Ticks';
import { Katalog } from '../regelwerk/katalog';
import { basisAusDateien } from '../regelwerk/__tests__/hilfen';
import { angriffsTicks, fertigkeitsTicks, handlungen, handlungsTicks, herausragendTicks, tickregeln, tickText, zauberTicks, zuschlagGilt } from '../regelwerk/tickkosten';

const b = basisAusDateien();
const K = new Katalog(b.manifest, [b.basis]);

describe('Tickregeln aus dem Paket', () => {
  it('Handlungstabellen aller fünf Abschnitte', () => {
    const l = handlungen(K);
    expect(new Set(l.map((h) => h.gruppe))).toEqual(new Set(['bewegung', 'nahkampf', 'fernkampf', 'verteidigung', 'weitere']));
    expect(l.find((h) => h.name === 'Aktive Abwehr')?.ticks).toBe(3);
    expect(l.find((h) => h.name === 'Atemholen')?.ticks).toBe(8);
    expect(l.every((h) => h.ticks !== null || h.text)).toBe(true);
  });
  it('Tick-Zuschlag nur für sofortige Aktionen und Gelegenheitsangriffe', () => {
    const r = tickregeln(K)!;
    const l = handlungen(K);
    const nach = (n: string) => l.find((h) => h.name === n)!;
    expect(zuschlagGilt(nach('Schildstoß'), r)).toBe(true);
    expect(zuschlagGilt(nach('Gelegenheitsangriff'), r)).toBe(true);
    expect(zuschlagGilt(nach('Aktive Abwehr'), r)).toBe(false); // sofortige Reaktion
    expect(zuschlagGilt(nach('Laufen'), r)).toBe(false); // kontinuierlich
    expect(handlungsTicks(nach('Schildstoß'), 2, r)).toBe(9);
    expect(handlungsTicks(nach('Atemholen'), 2, r)).toBe(8);
    // Entscheidung des Nutzers 20.12.2026: auch eine sofortige Aktion mit 0 Ticks kostet den Tick-Zuschlag
    expect(handlungsTicks(nach('Gegenstand fallen lassen'), 2, r)).toBe(2);
  });
  it('Nahkampf: WGS plus Zuschlag, nie unter dem Minimum', () => {
    expect(angriffsTicks(8, true, 0, K)!.gesamt).toBe(8);
    expect(angriffsTicks(8, true, 2, K)!.gesamt).toBe(10);
    const kurz = angriffsTicks(2, true, 0, K)!;
    expect(kurz.gesamt).toBe(tickregeln(K)!.nahkampfMindestens);
    expect(tickText(angriffsTicks(8, true, 2, K)!)).toBe('WGS 8 + Tick-Zuschlag 2');
  });
  it('Fernkampf: Bereitmachen (ohne Zuschlag) und Angriff (mit Zuschlag)', () => {
    const t = angriffsTicks(7, false, 1, K)!;
    expect(t.schritte.map((s) => s.ticks)).toEqual([7, 4]);
    expect(t.gesamt).toBe(11);
  });
  it('herausragender Angriff: einen Tick weniger', () => {
    const t = angriffsTicks(8, true, 0, K)!;
    expect(herausragendTicks(t, 'Herausragend gelungen', true, K)).toMatchObject({ ticks: 7, weniger: 1 });
    expect(herausragendTicks(t, 'Gelungen', true, K)).toBeNull();
    expect(herausragendTicks(angriffsTicks(3, true, 0, K), 'Herausragend gelungen', true, K)).toBeNull();
  });
  it('Zauber: Fokussieren plus Auslösen (mit Zuschlag); Minuten ohne Summe', () => {
    const z = zauberTicks('8 Ticks', 1, undefined, K)!;
    expect(z.schritte.map((s) => s.ticks)).toEqual([8, 4]);
    expect(z.gesamt).toBe(12);
    const m = zauberTicks('2 Minuten', 0, undefined, K)!;
    expect(m.gesamt).toBeNull();
    expect(m.sonst).toBe('2 Minuten');
  });
  it('Fertigkeiten: Dauern in Ticks aus den Anwendungen; sonst legt die Spielleitung fest', () => {
    expect(fertigkeitsTicks('Schlösser und Fallen', K).map((a) => a.dauer)).toContain('20 Ticks je Probe');
    expect(fertigkeitsTicks('Schlösser & Fallen', K).map((a) => a.dauer)).toContain('20 Ticks je Probe');
    expect(fertigkeitsTicks('Akrobatik', K)).toEqual([]);
    expect(tickregeln(K)!.sonstiges?.art).toBe('meist kontinuierlich');
  });
  it('ohne Paket keine Angaben', () => {
    expect(tickregeln(null)).toBeNull();
    expect(angriffsTicks(8, true, 0, null)).toBeNull();
    expect(handlungen(null)).toEqual([]);
  });
});

const leer = () => {};
const mitHeld = (zuschlag: number, kind: React.ReactNode) => (
  <CharacterContext.Provider value={{ state: DEFAULT_STATE, dispatch: leer, calc: { gearTickModifier: zuschlag, wirkungen: { liste: [], fertigkeitsBoni: {} } } as never }}>{kind}</CharacterContext.Provider>
);

describe('Anzeige der Ticks', () => {
  it('Übersicht der Handlungen mit eingerechnetem Tick-Zuschlag', () => {
    render(<HandlungenKarte kontext={{ zuschlag: 2, benommen: 0, aenderungen: [] }} />);
    // Schildstoß: 7 Ticks + Tick-Zuschlag 2 + falsche Hand 2 (ohne Kampf mit zwei Waffen bzw. Starker Schildarm I, GRW S. 161; Stand 107)
    expect(screen.getByTestId('handlung-Schildstoß').textContent).toContain('11 Ticks');
    expect(screen.getByTestId('handlung-Aktive Abwehr').textContent).toContain('3 Ticks');
    expect(screen.getByTestId('handlung-Laufen').textContent).toContain('5 Ticks');
    expect(screen.getByTestId('handlung-Nahkampfangriff').textContent).toContain('Waffengeschwindigkeit + 2');
    expect(screen.getByTestId('handlungen-zuschlag').textContent).toContain('+2');
    expect(screen.getByTestId('handlungen-sonstiges').textContent).toContain('Spielleitung');
  });
  it('Marke mit Summe, Aufschlüsselung im Tooltip', () => {
    render(<TickMarke kosten={angriffsTicks(7, false, 1, K)} testid="m" />);
    expect(screen.getByTestId('m').textContent).toBe('11 Ticks');
    expect(screen.getByTestId('m').getAttribute('title')).toContain('Fernkampfwaffe bereitmachen 7 + Fernkampfangriff 4');
  });
  it('Zauberliste: Zauberdauer + Auslösen + Zuschlag', () => {
    render(mitHeld(1, <ZauberTickMarke spell={{ name: 'Testzauber', school: 'Feuermagie', cost: '4', castTime: '8 Ticks' }} />));
    expect(screen.getByTestId('zauber-ticks-Testzauber').textContent).toBe('12 Ticks');
  });
  it('Angriffsdialog: Dauer im Kopf', () => {
    render(mitHeld(1, <AttackModal target={{ weapon: { name: 'Langschwert', damage: '1W6+4', wgs: 8 }, skillName: 'Klingenwaffen', skillTotal: 30 }}
      conditions={[]} splitterpunkte={0} onClose={leer} onSpendSplitterpunkt={leer} onAttackSuccess={leer} onAttackFailure={leer} />));
    expect(screen.getByTestId('angriff-ticks').textContent).toContain('9 Ticks');
    expect(screen.getByTestId('angriff-ticks').textContent).toContain('WGS 8 + Tick-Zuschlag 1');
  });
  it('Zauberdialog: Gesamtdauer mit Auslösen', () => {
    render(mitHeld(0, <CastSpellModal spell={{ name: 'Testzauber', school: 'Feuermagie', grade: 1, cost: '4', castTime: '5 Ticks', range: '10 m', duration: 'sofort', description: '' } as never}
      schoolSkillTotal={10} schoolSkillName="Feuermagie" availableFocus={20} maxFO={20}
      focusState={{ exhausted: 0, channeled: 0, consumed: 0 } as never} splitterpunkte={0}
      onClose={leer} onCastSuccess={leer} onCastFailure={leer} onSpendSplitterpunkt={leer} />));
    expect(screen.getByTestId('zauber-ticks').textContent).toContain('8 Ticks');
  });
  it('Fertigkeitsprobe: Dauer im Kampf', () => {
    render(mitHeld(0, <RollModal wuerfelnder="held" skillName="Schlösser & Fallen" baseValue={8} onClose={leer} />));
    expect(screen.getByTestId('fertigkeit-ticks').textContent).toContain('20 Ticks je Probe');
    expect(screen.getByTestId('fertigkeit-ticks').textContent).toContain('Spielleitung');
  });
});
