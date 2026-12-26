/**
 * Stand 99:
 * - Geselle, Fachmann, Meister gelten je Schwerpunkt (Paketfeld `je_schwerpunkt`, Satz aus dem GRW): Schwerpunkt bei der Wahl,
 *   Voraussetzung im selben Schwerpunkt, erneut wählbar für weitere Schwerpunkte, Werkstatt rechnet je Schwerpunkt.
 *   Ältere Meisterschaften ohne Schwerpunkt gelten weiter überall und bekommen ein Feld zum Nachtragen.
 * - Beschwörbare Wesen erhalten die Werte ihres Wertekastens (Paketfeld werte_berechnet, lokal mit Grimoires).
 */
import React from 'react';
import fs from 'fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { Katalog } from '../regelwerk/katalog';
import { basisAusDateien, grimoireDatei } from '../regelwerk/__tests__/hilfen';
import { setzeAktivenKatalog } from '../regelwerk/bruecke';
import { erstelleKatalog, grimoireLesen } from '../regelwerk/laden';
import { imSchwerpunkt, jeSchwerpunkt, schwerpunktVoraussetzung } from '../regelwerk/handwerk';
import { beschwoerbareWesen, wertekasten } from '../regelwerk/begleiter';
import { MasteryModal } from '../components/modals/MasteryModal';
import { MeisterschaftsWahl } from '../components/skills/MeisterschaftsWahl';
import { Werkstatt } from '../features/inventory/Werkstatt';
import { CharacterContext } from '../context/CharacterContext';
import { PlaySessionProvider } from '../context/PlaySessionContext';
import { useCharacterState } from '../hooks/useCharacterState';
import { useCalculations } from '../hooks/useCalculations';
import type { CharacterState, Mastery } from '../types';

const b = basisAusDateien();
const K = new Katalog(b.manifest, [b.basis]);
beforeAll(() => setzeAktivenKatalog(K, false));
afterAll(() => setzeAktivenKatalog(null, false));

const GES = 'grw:meisterschaft:handwerk:geselle', FACH = 'grw:meisterschaft:handwerk:fachmann', MEI = 'grw:meisterschaft:handwerk:meister';
const ms = (name: string, schwerpunkt?: string): Mastery => ({ id: `${name}-${schwerpunkt ?? ''}`, name, tier: 1, cost: 0, isFree: true, isCreationBonus: false, source: 'GRW', skill: 'Handwerk', ...(schwerpunkt ? { schwerpunkt } : {}) });

describe('Meisterschaften je Schwerpunkt: Paket', () => {
  it('Geselle, Fachmann, Meister tragen je_schwerpunkt mit dem Satz aus dem GRW; Voraussetzung im jeweiligen Schwerpunkt', () => {
    for (const id of [GES, FACH, MEI]) {
      expect(jeSchwerpunkt(id, K), id).toBe(true);
      expect(String(K.get(id)!.daten.je_schwerpunkt.beleg)).toMatch(/Schwerpunkt/);
    }
    expect(jeSchwerpunkt('grw:meisterschaft:handwerk:meisterwerk', K)).toBe(false);
    expect(schwerpunktVoraussetzung(FACH, K)).toBe(GES);
    expect(schwerpunktVoraussetzung(MEI, K)).toBe(FACH);
    expect(schwerpunktVoraussetzung(GES, K)).toBeNull();
  });
  it('imSchwerpunkt: je_schwerpunkt nur im eigenen Schwerpunkt; ohne Schwerpunkt (ältere Charaktere) überall', () => {
    const liste = [{ id: GES, schwerpunkt: 'A' }, { id: FACH, schwerpunkt: 'A' }, { id: GES, schwerpunkt: 'B' }, { id: 'grw:meisterschaft:handwerk:meisterwerk' }];
    expect(imSchwerpunkt(liste, 'A', K)).toEqual([GES, FACH, 'grw:meisterschaft:handwerk:meisterwerk']);
    expect(imSchwerpunkt(liste, 'B', K)).toEqual([GES, 'grw:meisterschaft:handwerk:meisterwerk']);
    expect(imSchwerpunkt([{ id: MEI }], 'C', K)).toEqual([MEI]);
  });
});

describe('Meisterschaftsdialog: Schwerpunkt', () => {
  const dialog = (existing: Mastery[], val: number, onAdd = vi.fn()) => {
    render(<MasteryModal skillName="Handwerk" skillVal={val} currentFreeTiers={[]} onClose={() => {}} onAdd={onAdd}
      existingMasteries={existing} allCharacterMasteries={existing} skills={{ Handwerk: val }} heldengrad={3} />);
    return onAdd;
  };
  const waehle = (name: RegExp) => {
    const sel = screen.getAllByRole('combobox')[0] as HTMLSelectElement;
    const opt = [...sel.options].find((o) => name.test(o.textContent ?? ''))!;
    expect(opt.disabled).toBe(false);
    fireEvent.change(sel, { target: { value: opt.value } });
  };
  const sp = () => screen.getByLabelText(/Schwerpunkt der Meisterschaft/) as HTMLInputElement;
  const knopf = () => screen.getByRole('button', { name: /Hinzufügen/ }) as HTMLButtonElement;

  it('Geselle: Schwerpunkt ist Pflicht, im selben Schwerpunkt nicht doppelt, für einen weiteren Schwerpunkt erneut wählbar', () => {
    const onAdd = dialog([ms('Geselle (S1)', 'Schmied')], 6);
    waehle(/Geselle \(S1\)/);
    expect(screen.getByTestId('meisterschaft-schwerpunkt')).toBeTruthy();
    expect(knopf().disabled).toBe(true);
    fireEvent.change(sp(), { target: { value: 'Schmied' } });
    expect(screen.getByTestId('meisterschaft-schwerpunkt-fehler').textContent).toMatch(/schon vorhanden/);
    expect(knopf().disabled).toBe(true);
    fireEvent.change(sp(), { target: { value: 'Schneider' } });
    expect(knopf().disabled).toBe(false);
    fireEvent.click(knopf());
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onAdd.mock.calls[0].at(-1)).toBe('Schneider');
  });
  it('Vorschläge zum Antippen: ohne Voraussetzung alle Schwerpunkte, sonst nur die mit Geselle', () => {
    const vorschlaege = () => within(screen.getByTestId('meisterschaft-schwerpunkt')).queryAllByRole('button').map((b) => b.textContent);
    const onAdd = dialog([ms('Geselle (S1)', 'Schmiedekunst')], 9);
    waehle(/Geselle \(S1\)/);
    expect(vorschlaege()).toEqual(expect.arrayContaining(['Schmiedekunst', 'Steinbearbeitung']));
    fireEvent.click(within(screen.getByTestId('meisterschaft-schwerpunkt')).getByRole('button', { name: 'Steinbearbeitung' }));
    fireEvent.click(knopf());
    expect(onAdd.mock.calls[0].at(-1)).toBe('Steinbearbeitung');
    waehle(/Fachmann \(S2\)/);
    expect(vorschlaege()).toEqual(['Schmiedekunst']);
  });
  it('Fachmann braucht Geselle im selben Schwerpunkt', () => {
    dialog([ms('Geselle (S1)', 'Schmied')], 9);
    waehle(/Fachmann \(S2\)/);
    fireEvent.change(sp(), { target: { value: 'Schneider' } });
    expect(screen.getByTestId('meisterschaft-schwerpunkt-fehler').textContent).toMatch(/Voraussetzung: Geselle im Schwerpunkt Schneider/);
    expect(knopf().disabled).toBe(true);
    fireEvent.change(sp(), { target: { value: 'Schmied' } });
    expect(knopf().disabled).toBe(false);
  });
  it('ältere Meisterschaft ohne Schwerpunkt: Voraussetzung gilt überall, aber zuerst ihren Schwerpunkt eintragen statt doppelt wählen', () => {
    dialog([ms('Geselle (S1)')], 9);
    waehle(/Fachmann \(S2\)/);
    fireEvent.change(sp(), { target: { value: 'Schneider' } });
    expect(knopf().disabled).toBe(false);
  });
});

describe('Nachtragen des Schwerpunkts', () => {
  it('MeisterschaftsWahl zeigt bei Geselle ohne Schwerpunkt ein Feld; Eingabe landet am Charakter', () => {
    let stand: CharacterState | null = null;
    const H: React.FC = () => {
      const { state, dispatch } = useCharacterState();
      const calc = useCalculations(state);
      stand = state;
      React.useEffect(() => { dispatch({ type: 'ADD_MASTERY', payload: { skill: 'Handwerk', mastery: ms('Geselle (S1)') } }); }, []);
      const m = state.masteries.Handwerk?.[0];
      return <CharacterContext.Provider value={{ state, dispatch, calc }}>{m && <MeisterschaftsWahl m={m} skill="Handwerk" vergeben={[]} />}</CharacterContext.Provider>;
    };
    localStorage.clear();
    render(<H />);
    const feld = screen.getByTestId('meisterschaft-schwerpunkt-feld') as HTMLInputElement;
    expect(feld.placeholder).toBe('Schwerpunkt wählen');
    fireEvent.change(feld, { target: { value: ' Schmied ' } });
    expect(stand!.masteries.Handwerk[0].schwerpunkt).toBe('Schmied');
  });
});

describe('Werkstatt je Schwerpunkt', () => {
  const Huelle: React.FC<{ liste: Mastery[] }> = ({ liste }) => {
    const { state, dispatch } = useCharacterState();
    const calc = useCalculations(state);
    React.useEffect(() => { for (const m of liste) dispatch({ type: 'ADD_MASTERY', payload: { skill: 'Handwerk', mastery: m } }); }, []);
    return <CharacterContext.Provider value={{ state, dispatch, calc }}><PlaySessionProvider><Werkstatt onClose={() => {}} /></PlaySessionProvider></CharacterContext.Provider>;
  };
  it('Meister nur im Schwerpunkt Schmied: dort höchstens die Meister-Qualität, im anderen Schwerpunkt nur die des Gesellen', () => {
    localStorage.clear();
    render(<Huelle liste={[ms('Geselle', 'Schmied'), ms('Fachmann', 'Schmied'), ms('Meister', 'Schmied'), ms('Geselle', 'Schneider')]} />);
    fireEvent.change(screen.getByTestId('werkstatt-suche'), { target: { value: 'Breitschw' } });
    fireEvent.click(screen.getAllByTestId('werkstatt-treffer')[0]);
    const auswahl = screen.getByTestId('werkstatt-schwerpunkt') as HTMLSelectElement;
    expect([...auswahl.options].map((o) => o.textContent)).toEqual(['Schmied', 'Schneider', 'anderer Schwerpunkt']);
    const zeile = () => screen.getByTestId('herstellen-werte').textContent!;
    expect(zeile()).toMatch(/höchstens \d+ \(Meister, Schmied\)/);
    const meister = Number(/höchstens (\d+) \(Meister/.exec(zeile())![1]);
    fireEvent.change(auswahl, { target: { value: 'Schneider' } });
    expect(zeile()).toMatch(/höchstens \d+ \(Geselle, Schneider\)/);
    expect(Number(/höchstens (\d+) \(Geselle/.exec(zeile())![1])).toBeLessThan(meister);
    fireEvent.change(auswahl, { target: { value: [...auswahl.options].at(-1)!.value } });
    expect(zeile()).toMatch(/\(ohne Geselle\)/);
  });
  it('ältere Meisterschaften ohne Schwerpunkt gelten wie bisher in jedem Schwerpunkt', () => {
    localStorage.clear();
    render(<Huelle liste={[ms('Geselle'), ms('Fachmann'), ms('Meister')]} />);
    fireEvent.change(screen.getByTestId('werkstatt-suche'), { target: { value: 'Breitschw' } });
    fireEvent.click(screen.getAllByTestId('werkstatt-treffer')[0]);
    expect(screen.queryByTestId('werkstatt-schwerpunkt')).toBeNull();
    expect(screen.getByTestId('herstellen-werte').textContent).toMatch(/\(Meister\)/);
  });
});

const lokal = !!process.env.FOKUS_GRIMOIRES && ['magie', 'jenseits', 'goetter', 'bu'].every((g) => fs.existsSync(grimoireDatei(g)));
describe.skipIf(!lokal)('Beschwörbare Wesen mit Werten (lokal)', () => {
  let KG: Katalog;
  beforeAll(() => {
    KG = erstelleKatalog(b, ['magie', 'jenseits', 'goetter', 'bu'].map((g) => grimoireLesen(fs.readFileSync(grimoireDatei(g), 'utf-8'), b.manifest))).katalog;
  });
  it('Wesen aus GRW, Jenseits, Bestienmeister, Die Götter und Bestien & Ungeheuer tragen die Werte ihres Wertekastens; nur Farukan (kein Paket) bleibt ohne', () => {
    const liste = beschwoerbareWesen(KG).filter((w) => KG.get(w.id)!.typ === 'beschwoerbares_wesen');
    const mit = liste.filter((w) => w.mitWerten);
    expect(mit.length).toBe(46);
    for (const w of liste) {
      const e = KG.get(w.id)!;
      const werk = e.daten.quelle_werk;
      expect(w.mitWerten, `${w.id} ${werk}`).toBe(werk !== 'Farukan');
      if (!w.mitWerten) continue;
      const wk = wertekasten(e)!;
      expect(Object.keys(wk.attribute ?? {})).toHaveLength(8);
      expect(Number(wk.abgeleitete_werte?.LP)).toBeGreaterThan(0);
      expect(e.daten.werte_ref.id).toMatch(/:kreatur:/);
      expect(wk.wertekastenHinweis).toMatch(/^Werte des Wertekastens /);
    }
  });
});
