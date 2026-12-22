/**
 * Stand 110, Spielabend mit Werkstatt, Reise und Tiergestalt: Proben im vollen Würfeldialog, Material wird bezahlt und verbraucht,
 * Versorgung der Reisezone (GRW S. 153), Reparieren und Einschätzen (S. 144–145), Schaden am Tier (S. 218), verlustfreier Import.
 */
import React from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Werkstatt } from '../features/inventory/Werkstatt';
import { CharacterContext } from '../context/CharacterContext';
import { PlaySessionProvider } from '../context/PlaySessionContext';
import { baseCharacterReducer, DEFAULT_STATE, useCharacterState } from '../hooks/useCharacterState';
import { useCalculations } from '../hooks/useCalculations';
import { calculateCharacter } from '../utils/characterCalculations';
import { validateCharacterImport } from '../utils/importValidation';
import { alchemikumPreis, alchemikumQualitaet, artefaktMaterial, einschaetzenRegeln, kraeuterRegeln, kraeuterSchwierigkeit, materialkosten, nahrungRegeln, zutatenRegeln } from '../regelwerk/handwerk';
import { mitTiergestalt, tiergestaltLage, verstaerktBonus } from '../regelwerk/tiergestalt';
import { gruppierteOptionen, gruppierteVorwahl } from '../regelwerk/gruppiert';
import { eigeneHeiltraenke } from '../regelwerk/schadenUndHeilung';
import { aktiverKatalog } from '../regelwerk/bruecke';
import { archetypen, archetypZuCharakter } from '../regelwerk/archetypen';
import { referenceCharacterResources } from '../utils/gameResourceManager';
import type { CharacterState, HealthSlot, InventoryItem } from '../types';

let stand: CharacterState; let sende: (a: never) => void; let rechnung: ReturnType<typeof useCalculations>;
const FERTIG = { Handwerk: 6, Edelhandwerk: 1, Alchemie: 6, Naturkunde: 6, Straßenkunde: 1 };
const Huelle: React.FC<{ inventar?: Partial<InventoryItem>[]; zone?: string; lunare?: number; meisterschaften?: [string, string][] }> = ({ inventar = [], zone, lunare = 50, meisterschaften = [] }) => {
  const { state, dispatch } = useCharacterState();
  const calc = useCalculations(state);
  stand = state; sende = dispatch as never; rechnung = calc;
  React.useEffect(() => {
    dispatch({ type: 'SET_SKILLS_BASE', payload: FERTIG });
    dispatch({ type: 'SET_MONEY', payload: { solare: 0, lunare, telare: 0 } });
    if (zone) dispatch({ type: 'PLAY_FELDER', payload: { umgebung: { zone } } });
    for (const i of inventar) dispatch({ type: 'ADD_INVENTORY_ITEM', payload: { id: 'x', name: 'Ding', type: 'gear', quantity: 1, source: 'Eigen', ...i } as InventoryItem });
    for (const [skill, n] of meisterschaften) dispatch({ type: 'ADD_MASTERY', payload: { skill, mastery: { id: n, name: n, tier: 1, cost: 0, isFree: true, isCreationBonus: false, source: 'GRW' } } });
  }, []);
  return <CharacterContext.Provider value={{ state, dispatch, calc }}><PlaySessionProvider><Werkstatt onClose={() => {}} /></PlaySessionProvider></CharacterContext.Provider>;
};
const klick = (id: string, n = 0) => fireEvent.click(screen.getAllByTestId(id)[n]);
const tippe = (id: string, value: string) => fireEvent.change(screen.getByTestId(id), { target: { value } });
const geld = () => (stand.money!.solare * 100 + stand.money!.lunare) * 100 + stand.money!.telare;
const mehr = (testid: string) => fireEvent.click(screen.getByTestId(testid).parentElement!.querySelectorAll('button')[1]);
beforeEach(() => localStorage.clear());

describe('Rechenregeln', () => {
  it('Materialkosten kaufmännisch gerundet statt aufgerundet', () => {
    expect([materialkosten(100), materialkosten(101), materialkosten(104, true)]).toEqual([33, 34, 10]);
    expect(artefaktMaterial(100)).toBe(33);
  });
  it('Alchemika: Höchststufen aus dem Text der Wirkungen', () => {
    expect(alchemikumQualitaet([{ index: 0, stufen: 3 }], 1).fehler).toEqual([]);
    expect(alchemikumQualitaet([{ index: 0, stufen: 4 }], 1).fehler).toHaveLength(1);
    expect(alchemikumQualitaet([{ index: 3, stufen: 3 }], 1).fehler).toHaveLength(1);
  });
  it('unterwegs ersetzt die Versorgung der Zone die Grundschwierigkeit bei Kräutern, Zutaten und Nahrung', () => {
    const v = 30;
    expect(kraeuterRegeln(undefined, v)!.grund).toBe(30);
    expect(kraeuterSchwierigkeit([{ index: 0, grad: 1 }], undefined, v)! - kraeuterSchwierigkeit([{ index: 0, grad: 1 }])!).toBe(10);
    expect(zutatenRegeln(2, undefined, v)!.schwierigkeit).toBe(32);
    expect(nahrungRegeln(undefined, v)!.schwierigkeit).toBe(30);
    expect(nahrungRegeln()!.schwierigkeit).toBe(20);
  });
});

describe('Werkstatt am Spieltisch', () => {
  it('Probe im Würfeldialog: das Ergebnis wird mit „übernehmen“ in die Werkstatt geholt', async () => {
    render(<Huelle />);
    klick('werkstatt-natur'); klick('kraut-wirkung', 6);
    klick('kraut-probe-wurf');
    fireEvent.click(screen.getByRole('button', { name: /Würfeln!/ }));
    fireEvent.click(await screen.findByTestId('probe-uebernehmen', undefined, { timeout: 3000 }));
    expect(screen.queryByTestId('probe-uebernehmen')).toBeNull();
    expect(screen.getByTestId('kraut-probe-wurf').parentElement!.textContent).toMatch(/EG\)/);
  });
  it('Reise durch die Wüste: Hinweis und Schwierigkeit nach Versorgung', () => {
    render(<Huelle zone="Wüste" />);
    klick('werkstatt-natur');
    expect(screen.getByTestId('sammeln-zone').textContent).toMatch(/Wüste.*30/);
    expect(screen.getByTestId('nahrung-probe-wurf').parentElement!.textContent).toContain('gegen 30');
  });
  it('Zutaten sammeln, dann brauen: der Satz wird verbraucht, das Material kostet nur ein Zehntel', () => {
    render(<Huelle meisterschaften={[['Alchemie', 'Geselle']]} />);
    klick('werkstatt-natur'); klick('zutaten-start');
    expect(stand.playState.erweiterteProben![0]).toMatchObject({ schwierigkeit: 21, zielFp: 1, zeitraum: '3 Stunden' });
    tippe('projekt-probe-wert', '21'); klick('projekt-eintragen'); klick('projekt-fertig');
    expect(stand.inventory!.find((i) => i.zutatenQualitaet === 1)).toBeTruthy();
    klick('werkstatt-alchemie');
    mehr('alch-0'); mehr('alch-0'); // zwei Stufen Heilung
    fireEvent.click(screen.getByRole('button', { name: 'Einnahme' }));
    expect(screen.getByTestId('alchemie-werte').textContent).toContain('Zutaten für ein Alchemikum der Qualität 1');
    const vorher = geld();
    klick('alchemie-start');
    const m = stand.playState.erweiterteProben![0].projekt!.materialTelare!;
    expect(m).toBe(materialkosten(alchemikumPreis(1)!, true));
    expect(geld()).toBe(vorher - m);
    expect(stand.inventory!.some((i) => i.zutatenQualitaet !== undefined)).toBe(false);
    // fertiger Trank: zwei Stufen zu je 4 Punkten, im Heildialog wählbar
    expect(stand.playState.erweiterteProben![0].projekt!.ergebnis!.heilungLp).toBe(8);
    expect(eigeneHeiltraenke([{ id: 'q', name: 'Eigener', heilungLp: 8 }, { id: 'r', name: 'leer', heilungLp: 8, quantity: 0 }, { id: 's', name: 'Seil' }])).toEqual([{ id: 'gepaeck:q', name: 'Eigener', lp: 8, quelle: 'selbst gebraut' }]);
  });
  it('knapp misslungen kostet das zusätzliche Material wirklich', () => {
    render(<Huelle />);
    tippe('werkstatt-suche', 'Breitschw'); klick('werkstatt-treffer'); klick('herstellen-start');
    const vorher = geld();
    tippe('projekt-probe-wert', String(stand.playState.erweiterteProben![0].schwierigkeit - 1));
    klick('projekt-knapp');
    expect(vorher - geld()).toBe(100); // 1 L mindestens
    expect(stand.playState.erweiterteProben![0]).toMatchObject({ fp: 1, proben: 1 });
  });
  it('Reparieren: herausragend halbe Zeit; verheerend unwiederbringlich beschädigt', () => {
    render(<Huelle meisterschaften={[['Handwerk', 'Meister']]} inventar={[{ id: 'a', name: 'Dolch', type: 'weapon', beschaedigung: 'angeschlagen' }, { id: 'b', name: 'Schild', type: 'shield', beschaedigung: 'angeschlagen' }]} />);
    klick('werkstatt-reparieren');
    klick('rep-wahl', 0); tippe('rep-probe-wert', '35');
    expect(screen.getByTestId('rep-fertig').textContent).toContain('1 Stunde');
    klick('rep-fertig');
    expect(stand.inventory!.find((i) => i.name === 'Dolch')!.beschaedigung).toBeUndefined();
    klick('rep-wahl', 0); tippe('rep-probe-wert', '3');
    klick('rep-zerstoert');
    expect(stand.inventory!.find((i) => i.name === 'Schild')).toMatchObject({ beschaedigung: 'demoliert', irreparabel: true });
    expect(screen.queryAllByTestId('rep-wahl')).toHaveLength(0);
  });
  it('Gruppierte Fertigkeit: ohne Meisterschaft höchstens 1 EG, auch beim Ergebnis vom Tisch; im Dialog vorgewählt', () => {
    const { unmount } = render(<Huelle inventar={[{ id: 'a', name: 'Dolch', type: 'weapon', beschaedigung: 'angeschlagen' }]} />);
    klick('werkstatt-reparieren'); klick('rep-wahl', 0); tippe('rep-probe-wert', '35');
    expect(screen.getByTestId('rep-probe-wurf').parentElement!.textContent).toContain('(+1 EG)');
    unmount(); localStorage.clear();
    render(<Huelle meisterschaften={[['Handwerk', 'Geselle'], ['Handwerk', 'Fachmann']]} inventar={[{ id: 'a', name: 'Dolch', type: 'weapon', beschaedigung: 'angeschlagen' }]} />);
    klick('werkstatt-reparieren'); klick('rep-wahl', 0); tippe('rep-probe-wert', '40');
    expect(screen.getByTestId('rep-probe-wurf').parentElement!.textContent).toContain('(+3 EG)');
    klick('rep-probe-wurf');
    const wahl = screen.getByTestId('gruppiert-wahl') as HTMLSelectElement;
    expect(wahl.options[wahl.selectedIndex].text).toContain('Fachmann');
    // je Schwerpunkt: nur die Meisterschaft im Schwerpunkt des Projekts
    const o = gruppierteOptionen('Handwerk', [{ id: '1', name: 'Geselle', schwerpunkt: 'Schmied' }, { id: '2', name: 'Fachmann', schwerpunkt: 'Zimmermann' }]);
    expect([gruppierteVorwahl(o)?.maxEg, gruppierteVorwahl(o, 'Schmied')?.maxEg, gruppierteVorwahl(o, 'Maurer')?.maxEg]).toEqual([3, 2, undefined]);
  });
  it('Einschätzen: Straßenkunde oder Handwerk mit Verstand + Intuition', () => {
    render(<Huelle />);
    expect(einschaetzenRegeln()!.attribute).toEqual(['VER', 'INT']);
    klick('werkstatt-reparieren'); klick('schaetz-mit-Handwerk');
    const a = rechnung.currentAttributes as unknown as Record<string, number>;
    expect(screen.getByTestId('schaetz-probe-wurf').textContent).toContain(`(${6 + a.VER + a.INT + rechnung.getSkillBonus('Handwerk')} + 2W10)`);
    tippe('schaetz-probe-wert', '2');
    expect(screen.getByTestId('schaetz-ergebnis').textContent).toMatch(/Gegenteil/);
  });
});

describe('Tiergestalt im Kampf', () => {
  const WOLF = 'grw:kreatur:wolf', ZAUBER = 'grw:zauber:tierform';
  const slots = (n: number): HealthSlot[] => Array.from({ length: 40 }, (_, i) => ({ type: i < n ? 'consumed' : 'empty' }));
  const verwandelt = (n: number, mehr = {}) => baseCharacterReducer({ ...DEFAULT_STATE, playState: { ...DEFAULT_STATE.playState, healthSlots: slots(n) } },
    { type: 'PLAY_TIERGESTALT_BEGINN', payload: { gestalt: WOLF, zauber: ZAUBER, gesamtHeld: 40, gesamtTier: tiergestaltLage({ gestalt: WOLF, zustand: {} })!.gesamt, ...mehr } } as never);
  const echt = (s: CharacterState) => s.playState.healthSlots.filter((x) => x.type === 'consumed').length;

  it('hin und zurück ohne Treffer ändert nichts, bei jedem Schadensstand', () => {
    const gesamtTier = tiergestaltLage({ gestalt: WOLF, zustand: {} })!.gesamt;
    for (let n = 0; n <= 40; n++) {
      const s = baseCharacterReducer(verwandelt(n), { type: 'PLAY_TIERGESTALT_ENDE', payload: { gesamtHeld: 40, gesamtTier } });
      expect(echt(s)).toBe(n);
    }
  });
  it('Treffer und Rast gehen auf die Lebenspunkte des Tieres, die des Helden ruhen', () => {
    let s = baseCharacterReducer(verwandelt(0), { type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', amount: 5, maxLP: 8 } });
    s = baseCharacterReducer(s, { type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'exhausted', amount: 3, maxLP: 8 } });
    expect(s.playState.tiergestalt!.zustand).toMatchObject({ schaden: 5, betaeubung: 3 });
    expect(echt(s)).toBe(0);
    s = baseCharacterReducer(s, { type: 'PLAY_HEAL_EXHAUSTED' } as never);
    expect(s.playState.tiergestalt!.zustand).toMatchObject({ schaden: 5, betaeubung: 0 });
  });
  it('Wundabzug nach den Lebenspunkten des Tieres, auch ohne Optionalregel', () => {
    const l = tiergestaltLage({ gestalt: WOLF, zustand: {} })!;
    const s = baseCharacterReducer(verwandelt(0), { type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'consumed', amount: l.lp * 2 + 1, maxLP: 8 } });
    const c = mitTiergestalt(calculateCharacter(s) as never, s.playState.tiergestalt) as { currentWoundPenalty: number };
    expect(c.currentWoundPenalty).toBeLessThan(0);
  });
  it('Verstärkung: Bonus auf die Fertigkeiten des Tieres, nur mit der Optionalregel', () => {
    expect(verstaerktBonus(ZAUBER)).toBe(2);
    const werte = (mehr: object) => { const s = verwandelt(0, mehr); return (mitTiergestalt(calculateCharacter(s) as never, s.playState.tiergestalt) as { getSkillTotal: (n: string) => number }).getSkillTotal('Wahrnehmung'); };
    expect(werte({ optional: true, verstaerkt: true }) - werte({ optional: true })).toBe(2);
    expect(werte({ verstaerkt: true })).toBe(werte({}));
  });
});

describe('Import', () => {
  it('nimmt alle Angaben zu Ausrüstung, Ressourcen, Meisterschaften und Zaubern mit', () => {
    const item: InventoryItem = { id: 'i1', name: 'Klinge', type: 'weapon', quantity: 1, weight: 2, price: '5 L', desc: 'scharf', equipped: true, source: 'Eigen', beschaedigung: 'demoliert', irreparabel: true, falscheHand: true,
      qualitaet: 3, verbesserungen: ['Schaden +1'], basisId: 'grw:waffe:dolch', zutatenQualitaet: 2, heilungLp: 8, startausruestung: 'waffe', artefakt: { art: 'strukturgeber', qualitaet: 2, gw: 1, kw: 1, zauber: [{ id: 'grw:zauber:licht', grad: 0 }] } };
    const s: CharacterState = { ...DEFAULT_STATE, name: 'Import', inventory: [item],
      resourcesList: [{ name: 'Kontakte', level: 3, source: 'creation', pointCost: 1, xpStufen: 1, belohnungStufen: 1 } as never],
      masteries: { Handwerk: [{ id: 'm', name: 'Geselle', tier: 1, cost: 5, isFree: false, isCreationBonus: false, source: 'GRW', skill: 'Handwerk', schwerpunkt: 'Schmiede' }] },
      playState: { ...DEFAULT_STATE.playState, ueberrascht: true, umgebung: { zone: 'Wüste' },
        tiergestalt: { gestalt: 'grw:kreatur:wolf', zauber: 'grw:zauber:tierform', zustand: { schaden: 2 }, optional: true, verstaerkt: true } } };
    const r = validateCharacterImport(JSON.parse(JSON.stringify(s)));
    expect(r.inventory![0]).toMatchObject(item as object);
    expect(r.resourcesList![0]).toMatchObject({ xpStufen: 1, belohnungStufen: 1 });
    expect(r.masteries!.Handwerk[0].schwerpunkt).toBe('Schmiede');
    expect(r.playState).toMatchObject({ ueberrascht: true, umgebung: { zone: 'Wüste' }, tiergestalt: { verstaerkt: true, zustand: { schaden: 2 } } });
  });
  it('alle Archetypen kommen nach Export und Import unverändert zurück', () => {
    const kopie = (x: unknown) => JSON.parse(JSON.stringify(x));
    // leere Angaben („“, null, false, fehlend) gelten als gleich
    const leer = (x: unknown): boolean => x === undefined || x === null || x === '' || x === false || (typeof x === 'object' && !Array.isArray(x) && Object.values(x as object).every(leer));
    const unterschiede = (a: unknown, b: unknown, pfad: string): string[] => {
      if (leer(a) && leer(b)) return [];
      if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return Object.is(a, b) ? [] : [pfad];
      const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
      return [...new Set([...Object.keys(x), ...Object.keys(y)])].flatMap((f) => unterschiede(x[f], y[f], `${pfad}.${f}`));
    };
    const k = aktiverKatalog()!;
    const liste = archetypen(k);
    expect(liste).toHaveLength(7);
    for (const a of liste) {
      const c = kopie(referenceCharacterResources(archetypZuCharakter(a.id, k)!));
      expect(unterschiede(c, kopie(validateCharacterImport(c)), a.name)).toEqual([]);
    }
  });
});
