/** Stand 162: Waffenmerkmale, die bisher nur als Text dastanden. Die Merkmale hier sind erfunden (nur die Felder der Datenseite zählen). */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { basisAusDateien } from '../regelwerk/__tests__/hilfen';
import { setzeAktivenKatalog } from '../regelwerk/bruecke';
import { Katalog } from '../regelwerk/katalog';
import type { RegelPaket } from '../regelwerk/typen';
import { abwehrSr, merkmalSchaden, paarBonus, reichweiteDurchMerkmale, umwerfen, waffenMerkmale } from '../regelwerk/merkmale';
import { reichweitenStufen } from '../regelwerk/kampflage';
import { srNachAbwehr } from '../regelwerk/spieltisch';
import { AttackModal } from '../components/play/AttackModal';
import { AbwehrFolgen } from '../components/play/AbwehrFolgen';
import { CharacterContext } from '../context/CharacterContext';
import { DEFAULT_STATE } from '../hooks/useCharacterState';
import { calculateCharacter } from '../utils/characterCalculations';

const b = basisAusDateien();
const T = 'testbuch';
const mk = (id: string, name: string, merkmal_wirkung: object) => ({ id: `${T}:merkmal:${id}`, typ: 'merkmal', aktion: 'neu', name, quelle: { paket: T, buch_seiten: [7] }, daten: { beschreibung: 'x', merkmal_wirkung } });
const EINTRAEGE = [
  mk('a', 'Verwehend', { schaden_weniger_je_reichweite: 'stufe' }),
  mk('b', 'Rammend', { umwerfen: true, ziel_verliert_ticks: 2 }),
  mk('c', 'Zielgenau', { reichweite_erste_frei: true }),
  mk('d', 'Fernprobe', { reichweite_hoechstens_eg: 6 }),
  mk('e', 'Zwillingsklinge', { fertigkeit: 2, bedingung: 'zwei_waffen' }),
  mk('f', 'Schirmwand', { abwehr_sr: 2 }),
];
const K = new Katalog(b.manifest, [b.basis, { info: { id: T, titel: 'Testbuch', kuerzel: 'T', abhaengigkeiten: [], ladereihenfolge: 99, eintraege: EINTRAEGE.length } as never,
  paket: { format: 'splittermond-regelpaket', paket: { id: T, titel: 'Testbuch', kuerzel: 'T' }, statistik: { eintraege: EINTRAEGE.length }, eintraege: EINTRAEGE } as unknown as RegelPaket } as never]);
beforeEach(() => setzeAktivenKatalog(K, false));
afterEach(() => { cleanup(); vi.restoreAllMocks(); setzeAktivenKatalog(null, false); });
const lesen = (t: string) => waffenMerkmale(t, K);

describe('Merkmale auswerten', () => {
  it('Reichweitenkategorien über der Grundreichweite', () => {
    expect([0, 10, 10.5, 20, 21, 60].map((m) => reichweitenStufen(m, 10))).toEqual([0, 0, 1, 1, 2, 5]);
    expect(reichweitenStufen(30, 0)).toBe(0);
  });
  it('Schaden sinkt mit der Entfernung', () => {
    expect(merkmalSchaden(lesen('Verwehend 2'), { reichweitenStufen: 3 }).schaden).toBe(-6);
    const nah = merkmalSchaden(lesen('Verwehend 2'), {});
    expect([nah.schaden, nah.posten.length, nah.hinweise.length]).toEqual([0, 0, 1]);
  });
  it('Merkmale in der Klammerliste eines anderen gelten nicht für den Angriff', () => {
    const l = lesen('Probeknall 3W6 (Verwehend 2, Rammend, Zielgenau, Fernprobe), Probeform');
    expect(l.every((m) => m.inKlammer)).toBe(true);
    expect(merkmalSchaden(l, { reichweitenStufen: 3 }).schaden).toBe(0);
    expect(umwerfen(l, 6, 10)).toBeNull();
    expect(reichweiteDurchMerkmale(l)).toEqual({ ersteFrei: null, hoechstensEg: null });
  });
  it('steht es außerhalb noch einmal, gilt es', () => {
    expect(umwerfen(lesen('Probeknall 3W6 (Verwehend 2, Rammend), Rammend'), 6, 10)?.summe).toBe(16);
    expect(umwerfen(lesen('Rammend (geprüft)'), 6, 10)?.summe).toBe(16);
  });
  it('Paar: nur mit einer zweiten angelegten Waffe, die das Merkmal auch hat', () => {
    const w = (id: string, equipped: boolean, attributes: string) => ({ id, type: 'weapon', equipped, attributes });
    const erste = { id: '1', attributes: 'Zwillingsklinge' };
    expect(paarBonus(erste, [w('1', true, 'Zwillingsklinge'), w('2', true, 'Zwillingsklinge')], K)?.bonus).toBe(2);
    expect(paarBonus(erste, [w('1', true, 'Zwillingsklinge'), w('2', false, 'Zwillingsklinge')], K)).toBeNull();
    expect(paarBonus(erste, [w('1', true, 'Zwillingsklinge'), w('2', true, 'Scharf 2')], K)).toBeNull();
  });
  it('Schild: Schadensreduktion nach gelungener Abwehr, nur angelegt', () => {
    expect(abwehrSr('Defensiv 1, Schirmwand', K)).toMatchObject({ name: 'Schirmwand', wert: 2 });
    const s = (equipped: boolean) => [{ id: 's', name: 'Probeschild', type: 'shield', equipped, attributes: 'Schirmwand' }];
    expect(srNachAbwehr(s(true))).toMatchObject([{ wert: 2, quelle: 'Schirmwand (Probeschild)' }]);
    expect(srNachAbwehr(s(false))).toEqual([]);
  });
});

const mitHeld = (mehr: object, kind: React.ReactNode) => { const state = { ...DEFAULT_STATE, ...mehr } as typeof DEFAULT_STATE; return render(<CharacterContext.Provider value={{ state, calc: calculateCharacter(state), dispatch: () => {} } as never}>{kind}</CharacterContext.Provider>); };
const fenster = (attributes: string, inventory: object[] = []) => mitHeld({ inventory }, <AttackModal target={{ weapon: { id: '1', name: 'Proberohr', damage: '1W6+10', wgs: 9, range: '10', category: 'Fernkampf', attributes }, skillName: 'Schusswaffen', skillTotal: 10, targetVTD: 15, fertigkeitspunkte: 6 } as never}
  characterMasteries={[]} splitterpunkte={0} onClose={() => {}} onSpendSplitterpunkt={() => {}} onAttackSuccess={() => {}} onAttackFailure={() => {}} />);
const weit = (m: string) => { fireEvent.change(screen.getByTestId('ziel-entfernung'), { target: { value: m } }); return screen.getByTestId('reichweite-eg').textContent; };

describe('Angriffsfenster', () => {
  it('Erste Erhöhung frei, größere Höchstreichweite', () => {
    fenster('Zielgenau, Fernprobe');
    expect(weit('15')).not.toContain('EG für einen Treffer');
    expect(weit('25')).toContain('+1 EG für einen Treffer');
    expect(weit('70')).toContain('+5 EG für einen Treffer');
    expect(weit('71')).toContain('außer Reichweite');
  });
  it('ohne Merkmal bleibt es bei der Regel', () => {
    fenster('');
    expect(weit('15')).toContain('+1 EG');
    expect(weit('61')).toContain('außer Reichweite');
  });
  it('Schaden nach Entfernung und Umwerfen', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // 1W6 = 6
    fenster('Verwehend 2, Rammend'); weit('25'); // zwei Kategorien darüber: −4
    expect(screen.getByTestId('merkmal-posten').textContent).toContain('−4 Schaden');
    fireEvent.click(screen.getByRole('button', { name: /Tisch-Wurf/ })); fireEvent.change(screen.getByPlaceholderText('z.B. 14'), { target: { value: '18' } }); fireEvent.click(screen.getByRole('button', { name: 'Übernehmen' }));
    fireEvent.click(screen.getAllByRole('button', { name: /^Schaden würfeln/ })[0]);
    const v = screen.queryByTestId('eg-nachfrage-verfallen'); if (v) fireEvent.click(v);
    await waitFor(() => screen.getByTestId('schaden-ergebnis'));
    const t = screen.getByTestId('umwerfen').textContent!;
    expect(t).toContain('Summe 18 (6 Fertigkeitspunkte + 12 Schaden)'); // 6 + 10 − 4
    expect(t).toContain('2 Ticks');
  });
  it('Paar: Bonus zum Anklicken', () => {
    const w = (id: string) => ({ id, name: `Probe ${id}`, type: 'weapon', equipped: true, quantity: 1, attributes: 'Zwillingsklinge' });
    fenster('Zwillingsklinge', [w('1'), w('2')]);
    fireEvent.click(screen.getByTestId('zwei-waffen'));
    expect(screen.getByTestId('lage-summe').textContent).toContain('Zwillingsklinge +2');
  });
});

it('Abwehrdialog nennt die Schadensreduktion nur, wenn die Abwehr gelingt', () => {
  const abwehr = { widerstand: 'VTD', wert: 19, defensivEg: 0, bonusBeiGelingen: 1, bonusJeEg: 1, quelle: 'x', sr: { name: 'Schirmwand', wert: 2, quelle: 'x' } } as never;
  mitHeld({}, <AbwehrFolgen abwehr={abwehr} stufe="gelungen" />);
  expect(screen.getByTestId('abwehr-sr').textContent).toContain('SR +2');
  cleanup();
  mitHeld({}, <AbwehrFolgen abwehr={abwehr} stufe="misslungen" />);
  expect(screen.queryByTestId('abwehr-sr')).toBeNull();
});
