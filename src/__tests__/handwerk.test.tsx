/**
 * Handwerk und Sammeln (GRW S. 24, 75, 83, 125, 141–145, 179–181, 198, 254–255): Qualität und Verbesserungen, Herstellen,
 * Reparieren, Einschätzen, Alchemika, Kräuter, Zutaten, Nahrung, Objekte, Verfügbarkeit, Strukturgeber,
 * Affinität; negative Kernressourcen und Ressourcen als Belohnung. Alle Zahlen aus dem GRW-Paket.
 */
import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  affinitaet, alchemikumPreis, alchemikumQualitaet, artefaktProjekt, artefaktQualitaet, artefaktWiderstand, einschaetzenRegeln, herstellRegeln,
  hoechsteQualitaet, komplexitaet, kraeuterErgebnis, kraeuterSchwierigkeit, materialkosten, nahrungErgebnis, objektRegeln, objektTreffer, objektZustand,
  preisMitQualitaet, projektFortschritt, qualitaetAus, reparierenRegeln, einmaligPreis, strukturgeberPreis, verbesserterGegenstand, beschreibungAngleichen,
  verbesserungenFuer, verfuegbarkeitMitQualitaet, zutatenRegeln,
} from '../regelwerk/handwerk';
import { erfolgsgrade } from '../regelwerk/proben';
import { getResolvedResources } from '../utils/gameResourceManager';
import { Werkstatt } from '../features/inventory/Werkstatt';
import { CharacterContext } from '../context/CharacterContext';
import { PlaySessionProvider } from '../context/PlaySessionContext';
import { useCharacterState } from '../hooks/useCharacterState';
import { useCalculations } from '../hooks/useCalculations';
import type { CharacterState } from '../types';

describe('Gegenstandsqualität (GRW S. 142–143, 181)', () => {
  it('Verbesserungen mit Kosten und Höchstwerten; Beispiel Schwert: Schaden +1, Bonus +1, WGS −1 = Qualität 5', () => {
    expect(qualitaetAus({ schaden: 1, schwerpunkt_bonus: 1, wgs: 1 }).qualitaet).toBe(5);
    expect(qualitaetAus({ schaden: 3 }).fehler).toHaveLength(1);
    expect(verbesserungenFuer('weapon').map((v) => v.feld)).toEqual(['schwerpunkt_bonus', 'last', 'schaden', 'wgs', 'haerte']);
    expect(hoechsteQualitaet([])).toBe(6);
    expect(hoechsteQualitaet(['grw:meisterschaft:handwerk:meisterwerk'])).toBe(7);
  });
  it('Preise je Qualität, negative Qualität −10 % je Stufe; Verfügbarkeit je 2 Qualitätsstufen höher', () => {
    expect(preisMitQualitaet(1000, 3)).toBe(1000 + 60 * 100);
    expect(preisMitQualitaet(1000, 8)).toBe(1000 + (210 + 150) * 100);
    expect(preisMitQualitaet(1000, -2)).toBe(800);
    expect(alchemikumPreis(1)).toBe(1000);
    expect(verfuegbarkeitMitQualitaet('Dorf', 3)).toBe('Kleinstadt');
    expect(verfuegbarkeitMitQualitaet('Großstadt', 6)).toBe('Metropole');
  });
  it('Verbesserungen ändern die Werte des Gegenstands', () => {
    expect(verbesserterGegenstand({ damage: '1W6+4', wgs: 9, weight: 2, hardness: 7 }, { schaden: 2, wgs: 1, last: 1, haerte: 1 }))
      .toEqual({ damage: '1W6+6', wgs: 8, weight: 1, hardness: 8 });
    const zeile = 'Improvisiert · Fertigkeit: Wurfwaffen | Schaden: 1W6-1 | WGS: 5 | Last: 1 | Härte: 7 | Preis: 3 L | Verfügbarkeit: Dorf | Merkmale: Improvisiert';
    expect(beschreibungAngleichen(zeile, { damage: '1W6', wgs: 4, weight: 1, hardness: 7 }, { preis: '63 L', verfuegbarkeit: 'Kleinstadt' }))
      .toBe('Improvisiert · Fertigkeit: Wurfwaffen | Schaden: 1W6 | WGS: 4 | Last: 1 | Härte: 7 | Preis: 63 L | Verfügbarkeit: Kleinstadt | Merkmale: Improvisiert');
    expect(verbesserterGegenstand({ sr: 2, handicap: 1, tickModifier: 1 }, { sr: 1, behinderung: 1, tick_zuschlag: 1 })).toEqual({ sr: 3, handicap: 0, tickModifier: 0 });
  });
});

describe('Herstellen, Reparieren, Einschätzen (GRW S. 143–145)', () => {
  it('Herstellen: 20 + 2 × Qualität, FP 2 × Qualität (mindestens 1); Fälschung einfache Qualität; Material ⅓ bzw. ⅒', () => {
    expect(herstellRegeln(3)).toMatchObject({ schwierigkeit: 26, zielFp: 6 });
    expect(herstellRegeln(0)!.zielFp).toBe(1);
    expect(herstellRegeln(3, true)).toMatchObject({ schwierigkeit: 23, zielFp: 3 });
    expect(materialkosten(3000)).toBe(1000);
    expect(materialkosten(3000, true)).toBe(300);
    expect(komplexitaet('F')).toMatchObject({ meisterschaft: 'Fachmann' });
  });
  it('Fortschritt: gelungen 1 + EG, misslungen −1, knapp +1 gegen Material, verheerend alles verloren', () => {
    const v = herstellRegeln(3)!.verlauf;
    expect(projektFortschritt(v, erfolgsgrade(32, 26), 3)).toMatchObject({ fp: 3 });
    expect(projektFortschritt(v, erfolgsgrade(20, 26), 3)).toMatchObject({ fp: -1 });
    expect(projektFortschritt(v, erfolgsgrade(25, 26), 3)).toMatchObject({ fp: 0, knapp: { fp: 1, materialL: 3 } });
    expect(projektFortschritt(v, erfolgsgrade(10, 26), 3)).toMatchObject({ allesVerloren: true });
    expect(projektFortschritt(v, erfolgsgrade(45, 26), 3).halbeZeit).toBe(true);
  });
  it('Reparieren 20 + Qualität (2 Stunden); Einschätzen 20, Fälschung + 2 × Qualität', () => {
    expect(reparierenRegeln(2)).toEqual({ schwierigkeit: 22, stunden: 2, knappStunden: 2, verheerendZerstoert: true, herausragendHalb: true });
    expect(einschaetzenRegeln(3)).toMatchObject({ schwierigkeit: 26, fertigkeit: 'Straßenkunde' });
  });
  it('Alchemika: Beispiel Krafttonikum (Erschöpft 2, Attributsbonus 1, zwei Anwendungen) = Qualität 3', () => {
    expect(alchemikumQualitaet([{ index: 5, stufen: 2 }, { index: 3, stufen: 1 }], 2).qualitaet).toBe(3);
    expect(alchemikumQualitaet([{ index: 0, stufen: 2 }], 1).qualitaet).toBe(1);
    expect(alchemikumQualitaet([{ index: 0, stufen: 1 }, { index: 1, stufen: 1 }, { index: 2, stufen: 1 }], 1).fehler).toHaveLength(1);
  });
});

describe('Sammeln (GRW S. 125)', () => {
  it('Kräuter: Beispiel wundlindernd + Ruhephase = 26; Ergebnis nach EG', () => {
    expect(kraeuterSchwierigkeit([{ index: 6, grad: 1 }, { index: 1, grad: 1 }])).toBe(26);
    expect(kraeuterSchwierigkeit([{ index: 4, grad: 3 }])).toBe(35);
    expect(kraeuterErgebnis(erfolgsgrade(32, 26))).toEqual({ anwendungen: 3, tage: 1 });
    expect(kraeuterErgebnis(erfolgsgrade(25, 26))).toEqual({ anwendungen: 1, tage: 0.5 });
  });
  it('Zutaten: 20 + Qualität, FP = Qualität; Nahrung: 1 Ration + ½ je EG', () => {
    expect(zutatenRegeln(3)).toMatchObject({ schwierigkeit: 23, zielFp: 3, fertigkeit: 'Naturkunde' });
    expect(nahrungErgebnis(erfolgsgrade(26, 20))).toEqual({ rationen: 2, haltbarTage: 3 });
  });
});

describe('Unbelebte Objekte (GRW S. 179–180)', () => {
  it('Beispiel Telkins Tür: Härte 3, Haltbarkeit 11; 12, 9, 13 Schaden → demoliert', () => {
    const t = objektRegeln()!.beispiele.find((b) => b.name === 'Einfache Tür')!;
    expect([t.last, t.haerte]).toEqual([8, 3]);
    const s = [12, 9, 13].reduce((a, x) => a + objektTreffer(x, 3), 0);
    expect(s).toBe(25);
    expect(objektZustand(8, 3, 15)!.stufe).toBe('Angeschlagen');
    expect(objektZustand(8, 3, s)!.stufe).toBe('Demoliert');
    expect(objektZustand(8, 3, 33)!.zerstoert).toBe(true);
  });
});

describe('Strukturgeber (GRW S. 254–255), Affinität (S. 198)', () => {
  it('Beispiel Amulett: GW +1 und Zauber Grad 1 = Qualität 4, Schwierigkeit 28, 8 FP', () => {
    expect(artefaktQualitaet(1, 0, [1]).qualitaet).toBe(4);
    expect(artefaktProjekt(4)).toMatchObject({ schwierigkeit: 28, zielFp: 8 });
    expect(artefaktQualitaet(4, 0, []).fehler.length).toBeGreaterThan(0);
    expect(einmaligPreis(0)).toBe(300);
    expect(einmaligPreis(3)).toBe(1800);
    expect(strukturgeberPreis(500, 4)).toBe(500 + 9000);
    expect(artefaktWiderstand([{ name: 'A', artefakt: { art: 'strukturgeber', gw: 1 } }, { name: 'B', artefakt: { art: 'strukturgeber', gw: 2, kw: 1 } }]))
      .toEqual({ GW: { summe: 2, quellen: [{ name: 'B', wert: 2 }] }, KW: { summe: 1, quellen: [{ name: 'B', wert: 1 }] } });
    expect(affinitaet()).toMatchObject({ min: 1, max: 3 });
  });
});

describe('Ressourcen (GRW S. 24, 75)', () => {
  it('Kernressourcen mit negativer Mindeststufe, optionale nicht', () => {
    const r = getResolvedResources().list as { name: string; minStufe?: number }[];
    expect(r.find((x) => x.name === 'Ansehen')!.minStufe).toBe(-2);
    expect(r.find((x) => x.name === 'Mentor')!.minStufe).toBeUndefined();
  });
});

let stand: CharacterState | null = null;
const Huelle: React.FC<{ meisterschaften?: string[]; fertigkeit?: string }> = ({ meisterschaften = [], fertigkeit = 'Handwerk' }) => {
  const { state, dispatch } = useCharacterState();
  const calc = useCalculations(state);
  stand = state;
  // geübt: ohne Fertigkeitspunkte bringt eine Probe höchstens 0 Erfolgsgrade (GRW S. 18)
  React.useEffect(() => { dispatch({ type: 'SET_SKILLS_BASE', payload: { Handwerk: 1, Edelhandwerk: 1, Alchemie: 1, Naturkunde: 1, Überleben: 1, Straßenkunde: 1 } }); dispatch({ type: 'SET_MONEY', payload: { solare: 0, lunare: 50, telare: 0 } }); for (const n of meisterschaften) dispatch({ type: 'ADD_MASTERY', payload: { skill: fertigkeit, mastery: { id: n, name: n, tier: 1, cost: 0, isFree: true, isCreationBonus: false, source: 'GRW' } } }); }, []);
  return <CharacterContext.Provider value={{ state, dispatch, calc }}><PlaySessionProvider><Werkstatt onClose={() => {}} /></PlaySessionProvider></CharacterContext.Provider>;
};

describe('Werkstatt', () => {
  it('Breitschwert der Qualität 2 herstellen: Projekt, Fortschritt, fertigstellen', () => {
    localStorage.clear();
    render(<Huelle meisterschaften={['Geselle']} />);
    fireEvent.change(screen.getByTestId('werkstatt-suche'), { target: { value: 'Breitschw' } });
    fireEvent.click(screen.getAllByTestId('werkstatt-treffer')[0]);
    fireEvent.click(screen.getAllByRole('button', { name: / erhöhen$/ })[3]); // Schaden +1 (0: negative Qualität)
    fireEvent.click(screen.getAllByRole('button', { name: / erhöhen$/ })[3]); // Schaden +2
    expect(screen.getByTestId('herstellen-werte').textContent).toContain('gegen 24, 4 Fortschrittspunkte');
    fireEvent.click(screen.getByTestId('herstellen-start'));
    expect(stand!.playState.erweiterteProben![0]).toMatchObject({ schwierigkeit: 24, zielFp: 4, projekt: { art: 'herstellen', qualitaet: 2 } });
    // Materialkosten beim Beginn bezahlt (GRW S. 143–144)
    const mat = stand!.playState.erweiterteProben![0].projekt!.materialTelare!;
    expect(mat).toBeGreaterThan(0);
    expect(stand!.money!.lunare * 100 + stand!.money!.telare).toBe(5000 - mat);
    fireEvent.change(screen.getByTestId('projekt-probe-wert'), { target: { value: '33' } }); // 3 EG, mit Geselle höchstens 2 (GRW S. 93) → 3 FP
    fireEvent.click(screen.getByTestId('projekt-eintragen'));
    expect(screen.getByTestId('projekt-stand').textContent).toContain('3/4 FP');
    fireEvent.change(screen.getByTestId('projekt-probe-wert'), { target: { value: '24' } });
    fireEvent.click(screen.getByTestId('projekt-eintragen'));
    expect(screen.getByTestId('projekt-stand').textContent).toContain('4/4 FP');
    fireEvent.click(screen.getByTestId('projekt-fertig'));
    const it = stand!.inventory!.find((i) => i.name.startsWith('Breitschwert (Qualität 2'))!;
    expect(it).toMatchObject({ damage: '1W6+6', qualitaet: 2 });
    expect(stand!.playState.erweiterteProben).toBeUndefined();
  });
  it('Stand 83: ohne Geselle keine Qualität 1; Meisterwerk, Sparfuchs, Effizienz, Wunderarbeiter', () => {
    localStorage.clear();
    const { unmount } = render(<Huelle />);
    fireEvent.change(screen.getByTestId('werkstatt-suche'), { target: { value: 'Breitschw' } });
    fireEvent.click(screen.getAllByTestId('werkstatt-treffer')[0]);
    fireEvent.click(screen.getAllByRole('button', { name: / erhöhen$/ })[3]);
    expect(screen.getByTestId('herstellen-werte').textContent).toMatch(/höchstens 0 \(ohne Geselle\)/);
    expect((screen.getByTestId('herstellen-start') as HTMLButtonElement).disabled).toBe(true);
    unmount();
    render(<Huelle meisterschaften={['Geselle', 'Fachmann', 'Meister', 'Meisterwerk', 'Sparfuchs', 'Effizienz', 'Wunderarbeiter']} />);
    fireEvent.change(screen.getByTestId('werkstatt-suche'), { target: { value: 'Breitschw' } });
    fireEvent.click(screen.getAllByTestId('werkstatt-treffer')[0]);
    fireEvent.click(screen.getAllByRole('button', { name: / erhöhen$/ })[3]);
    const t = screen.getByTestId('herstellen-werte').textContent!;
    expect(t).toMatch(/1 \(fertig 2 durch Meisterwerk\) · höchstens 6 \(Meister\)/);
    expect(t).toMatch(/gegen 22, 2 Fortschrittspunkte, je Probe 1\/3 Tag/);
    expect(t).toMatch(/\(Sparfuchs\)/);
    fireEvent.click(screen.getByTestId('zeit-halbieren'));
    expect(screen.getByTestId('herstellen-werte').textContent).toMatch(/gegen 25, 2 Fortschrittspunkte, je Probe 1\/6 Tag/);
  });
  it('Stand 83: negative Qualität und improvisierte Gegenstände', () => {
    localStorage.clear();
    render(<Huelle />);
    fireEvent.change(screen.getByTestId('impro-name'), { target: { value: 'Leiter' } });
    fireEvent.click(screen.getByTestId('impro-eg').parentElement!.querySelectorAll('button')[1]);
    expect(screen.getByTestId('impro-eg').textContent).toBe('1');
    fireEvent.click(screen.getByTestId('impro-eintragen'));
    const it = stand!.inventory!.find((i) => i.name === 'Leiter (improvisiert)')!;
    expect(it.qualitaet).toBe(-2);
    expect(it.desc).toMatch(/2 Einsätze/);
    fireEvent.change(screen.getByTestId('werkstatt-suche'), { target: { value: 'Breitschw' } });
    fireEvent.click(screen.getAllByTestId('werkstatt-treffer')[0]);
    fireEvent.click(screen.getAllByRole('button', { name: / erhöhen$/ })[0]);
    expect(screen.getByTestId('herstellen-werte').textContent).toMatch(/gegen 18, 1 Fortschrittspunkt\b/);
  });
  it('Kräuter suchen: Ergebnis ins Inventar', () => {
    localStorage.clear();
    render(<Huelle />);
    fireEvent.click(screen.getByTestId('werkstatt-natur'));
    fireEvent.click(screen.getAllByTestId('kraut-wirkung')[6]);
    fireEvent.change(screen.getByTestId('kraut-probe-wert'), { target: { value: '29' } }); // gegen 23: 2 EG
    expect(screen.getByTestId('kraut-ergebnis').textContent).toContain('3 Anwendung');
    fireEvent.click(screen.getByTestId('kraut-inventar'));
    expect(stand!.inventory!.find((i) => i.name.startsWith('Kräuter:'))!.quantity).toBe(3);
  });
});

describe('Ressource als Belohnung der Spielleitung (GRW S. 75)', () => {
  it('Stufen ohne EP: weder EP noch Erschaffungspunkte werden verbraucht', async () => {
    const { renderHook, act } = await import('@testing-library/react');
    localStorage.clear();
    const { result } = renderHook(() => { const c = useCharacterState(); return { ...c, calc: useCalculations(c.state) }; });
    act(() => { result.current.dispatch({ type: 'ADD_RESOURCE', payload: { name: 'Kontakte', level: 2, source: 'creation', pointCost: 1 } }); });
    act(() => { result.current.dispatch({ type: 'SET_MODE', payload: 'xp' } as never); });
    const vorher = result.current.calc.xpSpent;
    act(() => { result.current.dispatch({ type: 'RESOURCE_STEIGERN', payload: { index: 0, stufen: 1, belohnung: true } }); });
    expect(result.current.state.resourcesList[0]).toMatchObject({ level: 3, belohnungStufen: 1 });
    expect(result.current.calc.xpSpent).toBe(vorher);
    act(() => { result.current.dispatch({ type: 'RESOURCE_STEIGERN', payload: { index: 0, stufen: 1 } }); });
    expect(result.current.calc.xpSpent).toBe(vorher + 7);
  });
});
