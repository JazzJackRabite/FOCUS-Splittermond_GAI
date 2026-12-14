/**
 * Stand 98: Entscheidungen nach der zweiten Abschlussprüfung.
 * - Archetypen: höchstens zwei Hände mit gezogenen Waffen und Schilden (zweihändig zählt doppelt); erste Nahkampfwaffe, dann Schild
 * - Tod: Heilung wirkt nicht mehr; nur ein Zauber, der Verstorbene zurückholt (Paketfeld strukturiert.belebt_wieder)
 * - Tod eines Gefolgsmanns: Satz zum Verlust von Ressourcen aus dem GRW
 */
import React from 'react';
import fs from 'fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Katalog } from '../katalog';
import { setzeAktivenKatalog } from '../bruecke';
import { basisAusDateien, grimoireDatei } from './hilfen';
import { erstelleKatalog, grimoireLesen } from '../laden';
import { archetypen, archetypZuCharakter } from '../archetypen';
import { istZweihaendig } from '../kampflage';
import { gefolgeTodHinweis, rueckholZauber } from '../schadenUndHeilung';
import { HealModal } from '../../components/play/HealModal';
import { setzeHausregeln } from '../../fundament/hausregeln';
import type { HealthSlot, StatusCondition } from '../../types';

const b = basisAusDateien();
const K0 = new Katalog(b.manifest, [b.basis]);
beforeAll(() => setzeAktivenKatalog(K0, false));
afterAll(() => { setzeAktivenKatalog(null, false); setzeHausregeln(false); });

describe('Archetypen: höchstens zwei Hände', () => {
  it('kein Archetyp startet mit mehr als zwei belegten Händen; Nahkampfwaffen gehen vor', () => {
    const liste = archetypen(K0);
    expect(liste.length).toBeGreaterThan(0);
    let zurueck = 0;
    for (const a of liste) {
      const inv = archetypZuCharakter(a.id, K0)!.inventory ?? [];
      const haende = inv.filter((i) => i.equipped && (i.type === 'weapon' || i.type === 'shield'))
        .reduce((n, i) => n + (i.type === 'weapon' && istZweihaendig(i.attributes, K0) ? 2 : 1), 0);
      expect(haende, a.id).toBeLessThanOrEqual(2);
      zurueck += inv.filter((i) => (i.type === 'weapon' || i.type === 'shield') && !i.equipped).length;
      // eine gezogene zweihändige Nahkampfwaffe lässt keine Hand frei
      if (inv.some((i) => i.equipped && i.type === 'weapon' && !i.range && istZweihaendig(i.attributes, K0)))
        expect(inv.filter((i) => i.equipped && (i.type === 'weapon' || i.type === 'shield'))).toHaveLength(1);
    }
    expect(zurueck).toBeGreaterThan(0); // mindestens ein Bogen hat mehr Waffen als Hände
  });
});

const tot: StatusCondition[] = [{ id: 't', key: 'Tod' }, { id: 'b', key: 'Bewusstlos' }];
const voll = (n: number): HealthSlot[] => Array.from({ length: n }, () => ({ type: 'consumed' as const }));

describe('Tod: Heilung wirkt nicht mehr', () => {
  it('ohne solchen Zauber in den Paketen: Hinweis, Heilmagie wird gesperrt', () => {
    setzeHausregeln(false);
    const onApply = vi.fn();
    render(<HealModal onClose={vi.fn()} maxLP={4} currentHealthSlots={voll(21)} activeConditions={tot} onApplyHeal={onApply} />);
    expect(screen.getByTestId('tod-heilung').textContent).toMatch(/keinen Zauber, der Verstorbene zurückholt/);
    fireEvent.click(screen.getByRole('button', { name: /Heilmagie/ }));
    fireEvent.click(screen.getByRole('button', { name: /LP heilen/ }));
    expect(onApply).not.toHaveBeenCalled();
  });
  it('Gefolgsmann: Satz zum Verlust von Ressourcen aus dem GRW', () => {
    const t = gefolgeTodHinweis(K0);
    expect(t).toMatch(/Gefolgsmann/);
    expect(t).toMatch(/verloren/);
    expect(t).toMatch(/GRW S\. \d+/);
  });
});

const ordner = process.env.FOKUS_GRIMOIRES;
describe.skipIf(!ordner || !fs.existsSync(grimoireDatei('magie')))('Tod: Zauber aus dem Paket holt zurück (lokal)', () => {
  let K: Katalog;
  beforeAll(() => { K = erstelleKatalog(b, [grimoireLesen(fs.readFileSync(grimoireDatei('magie'), 'utf-8'), b.manifest)]).katalog; setzeAktivenKatalog(K, false); });
  afterAll(() => setzeAktivenKatalog(K0, false));
  it('Zauber aus dem Paket; danach die Lebenspunkte des Pakets auf der letzten Gesundheitsstufe, Tod endet', () => {
    const w = rueckholZauber(K);
    expect(w.length).toBeGreaterThan(0);
    const onApply = vi.fn();
    render(<HealModal onClose={vi.fn()} maxLP={4} currentHealthSlots={voll(21)} activeConditions={tot} onApplyHeal={onApply} />);
    fireEvent.click(screen.getByRole('button', { name: /Heilmagie/ }));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${w[0].name}`) }));
    fireEvent.click(screen.getByRole('button', { name: /LP heilen/ }));
    expect(onApply).toHaveBeenCalledTimes(1);
    const r = onApply.mock.calls[0][0];
    // 21 echte Schadenspunkte, 5 Stufen zu 4 LP: danach w.lp LP auf der letzten Stufe
    expect(r.consumedHealed).toBe(21 - (4 * 5 - w[0].lp));
    expect(r.conditionsToRemove).toContain('t');
  });
});
