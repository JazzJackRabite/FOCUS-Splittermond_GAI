/**
 * Figur des eigenen Charakters: Häkchen beim Aufstellen, Initiative stellt sie auf, Fenster mit Ticks rücken sie weiter.
 * Angriffsdauer, Zauberdauer und Abwehr kommen aus dem Paket; das Buchbeispiel zur abgebrochenen Handlung steht auf S. 158.
 */
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FalscherSocket, Hilfsdienst, dienste } from '../../runde/__tests__/hilfsdienst';
import { InitiativWurf } from '../../../components/play/InitiativWurf';
import { AttackModal } from '../../../components/play/AttackModal';
import { CharacterContext } from '../../../context/CharacterContext';
import { PlaySessionProvider, usePlaySession } from '../../../context/PlaySessionContext';
import { useCalculations } from '../../../hooks/useCalculations';
import { useCharacterState } from '../../../hooks/useCharacterState';
import { setActiveProfileId } from '../../../hooks/useLocalStorage';
import { WURF_DAUER_MS } from '../../../components/ui/WuerfelFlaeche';
import type { CharacterAction, InventoryItem, Spell } from '../../../types';
import { PlaySharedVitals } from '../../../components/play/PlaySharedVitals';
import { TrinkenDialog } from '../../inventory/Trinken';
import { LEERES_BRETT, feldNach, type Brett, type Figur, type Ort } from '../brett';
import { aktuellesFeld, eigeneFigur, gemerkteInitiative, setzeVorbereitung, vergissInitiative, verknuepfe } from '../eigener';
import { runde } from '../runde';
import { SpielbrettView } from '../SpielbrettView';

let api: ReturnType<typeof usePlaySession>, sende: (a: CharacterAction) => void, ini = 0, sp = 0;
const punkte = () => sp;
const Sonde: React.FC = () => { api = usePlaySession(); return null; };
const Huelle: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const { state: roh, dispatch } = useCharacterState();
  const state = { ...roh, name: 'Mira' };
  const calc = useCalculations(state);
  ini = calc.derived.INI; sende = dispatch; sp = state.playState.splitterPoints;
  return <CharacterContext.Provider value={{ state, dispatch, calc }}><PlaySessionProvider><Sonde />{children}</PlaySessionProvider></CharacterContext.Provider>;
};
const ort = () => eigeneFigur()?.ort;
const figur = (id: string): Figur | undefined => runde.lies().brett.figuren.find((f) => f.id === id);
/** Runde mit einer Figur, die für den Charakter steht, und einer fremden */
const aufstellen = async (wo: Ort = 'vorrat') => {
  await act(() => runde.hoste('Johann'));
  act(() => {
    runde.fuehreAus({ art: 'aufstellen', figuren: [{ id: 'figur-mira-01', symbol: 'krieger', farbe: 'rubin', name: 'Mira' }, { id: 'figur-wolf-01', symbol: 'wolf', farbe: 'saphir', name: 'Wolf' }] });
    verknuepfe('figur-mira-01', { symbol: 'krieger', farbe: 'rubin' });
    if (wo !== 'vorrat') runde.fuehreAus({ art: 'zug', id: 'figur-mira-01', nach: wo });
  });
};
const schwert = () => act(() => api.openRollForWeapon('Testklinge', 'Klingenwaffen', 0, { damage: '1W6', wgs: 8, range: 'Nahkampf' }));
const haken = () => within(screen.getByTestId('figur-haken')).getByRole('checkbox', { name: 'Figur auf dem Spielbrett bewegen' }) as HTMLInputElement;
const tischwurf = (n: number) => {
  fireEvent.change(screen.getByLabelText('Verteidigung des Ziels'), { target: { value: '15' } });
  fireEvent.click(screen.getByRole('button', { name: 'Tisch-Wurf' }));
  fireEvent.change(screen.getByLabelText('Ergebnis der Würfel am Tisch'), { target: { value: String(n) } });
  fireEvent.click(screen.getByRole('button', { name: 'Übernehmen' }));
};
/** Zauber mit 6 Ticks Zauberdauer; Auslösen 3 */
const feuer = { name: 'Probezauber', school: 'Feuermagie', grade: 1, difficulty: '10', cost: '4V1', castTime: '6 Ticks', range: '10 m', duration: '', description: '', enhancement: '', source: '' } as unknown as Spell;

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); dienste.clear(); vergissInitiative(); setActiveProfileId('default');
  dienste.set('wss://broker.hivemq.com:8884/mqtt', new Hilfsdienst());
  vi.stubGlobal('WebSocket', FalscherSocket);
});
afterEach(() => { act(() => runde.verlasse()); cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it('aktuelles Tickfeld: das der Figur, die als Nächste dran ist, auch über die 0 hinweg', () => {
  const b = (...orte: Ort[]): Brett => ({ ...LEERES_BRETT, figuren: orte.map((o, i) => ({ id: `f${i}`, besitzer: 'x', symbol: 'wolf', farbe: 'rubin', name: 'W', ort: o, folge: i, x: 0, y: 0 })) });
  expect(aktuellesFeld(b())).toBeNull();
  expect(aktuellesFeld(b('vorrat', 'abwarten'))).toBeNull();
  expect(aktuellesFeld(b(12))).toBe(12);
  expect(aktuellesFeld(b(14, 8, 20, 'abwarten'))).toBe(8);
  expect(aktuellesFeld(b(3, 48, 7))).toBe(48);
  // Tote kommen nicht mehr dran
  const mitTotem = b(14, 8, 20);
  mitTotem.figuren[1].tot = true;
  expect(aktuellesFeld(mitTotem)).toBe(14);
});

it('Häkchen beim Aufstellen verknüpft, Initiative im Menü der Figur stellt sie aufs Startfeld', async () => {
  render(<Huelle><SpielbrettView /></Huelle>);
  await act(() => runde.hoste('Johann'));
  fireEvent.click(await screen.findByRole('button', { name: 'Figur aufstellen' }));
  const dialog = screen.getByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Eine mehr' }));
  fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Mein Charakter' }));
  expect((within(dialog).getByLabelText('Name (freiwillig)') as HTMLInputElement).value).toBe('Mira');
  // ein Charakter, eine Figur
  expect((within(dialog).getByRole('button', { name: 'Eine mehr' }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Aufstellen' }));
  expect(runde.lies().brett.figuren.map((f) => f.name)).toEqual(['Mira']);
  expect(ort()).toBe('vorrat');
  // an die Runde geht nur, was jede Figur hat
  expect(Object.keys(runde.lies().brett.figuren[0]).sort()).toEqual(['besitzer', 'farbe', 'folge', 'id', 'name', 'ort', 'symbol', 'x', 'y']);
  fireEvent.click(within(screen.getByTestId('mein-charakter')).getByRole('button', { name: 'Initiative würfeln' }));
  fireEvent.change(screen.getByTestId('initiative-tisch'), { target: { value: '3' } });
  expect(screen.getByTestId('initiative-figur').textContent).toContain(`Mira beginnt auf Feld ${feldNach(0, ini - 3)}`);
  fireEvent.click(screen.getByTestId('initiative-fertig'));
  expect(ort()).toBe(feldNach(0, ini - 3));
  // wieder abgewählt: eine gewöhnliche Figur
  fireEvent.click(screen.getByRole('button', { name: 'Figur ändern' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Mein Charakter' }));
  fireEvent.click(screen.getByRole('button', { name: 'Übernehmen' }));
  expect(eigeneFigur()).toBeNull();
  expect(screen.queryByTestId('mein-charakter')).toBeNull();
});

it('Initiative vor der Figur: Sie beginnt auf dem Startfeld, sobald sie angelegt ist', async () => {
  render(<Huelle><SpielbrettView /><InitiativWurf initiative={8} onClose={() => {}} /></Huelle>);
  expect(screen.queryByTestId('initiative-figur')).toBeNull();
  fireEvent.change(screen.getByTestId('initiative-tisch'), { target: { value: '2' } });
  fireEvent.click(screen.getByTestId('initiative-fertig'));
  expect(gemerkteInitiative()).toBe(6);
  await act(() => runde.hoste('Johann'));
  fireEvent.click(await screen.findByRole('button', { name: 'Figur aufstellen' }));
  const dialog = screen.getAllByRole('dialog').find((d) => within(d).queryByLabelText('Name (freiwillig)'))!;
  fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Mein Charakter' }));
  expect(within(dialog).getByTestId('figur-held').textContent).toContain('Sie beginnt auf Feld 6');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Aufstellen' }));
  expect(ort()).toBe(6);
  expect(gemerkteInitiative()).toBeNull();
});

it('Später dazu: Das Ergebnis zählt ab dem aktuellen Tick (Buchbeispiel S. 157: Tick 16, Ergebnis 2, Feld 18)', async () => {
  render(<Huelle><InitiativWurf initiative={5} onClose={() => {}} /></Huelle>);
  await aufstellen();
  act(() => { runde.fuehreAus({ art: 'zug', id: 'figur-wolf-01', nach: 16 }); });
  fireEvent.change(screen.getByTestId('initiative-tisch'), { target: { value: '3' } });
  fireEvent.click(screen.getByTestId('initiative-spaeter'));
  expect((screen.getByTestId('initiative-ab') as HTMLInputElement).value).toBe('16');
  fireEvent.click(screen.getByTestId('initiative-fertig'));
  expect(ort()).toBe(18);
});

it('Angriff: Häkchen nur mit Figur auf dem Rad und dann gesetzt; Abschließen zieht, Rückgängig stellt zurück', async () => {
  render(<Huelle />);
  await aufstellen();
  schwert();
  expect(screen.queryByTestId('figur-haken')).toBeNull();
  act(() => { runde.fuehreAus({ art: 'zug', id: 'figur-mira-01', nach: 45 }); });
  expect(haken().checked).toBe(true);
  expect(screen.getByTestId('figur-ziel').textContent).toBe('Mira: Feld 45 → 3');
  tischwurf(4);
  fireEvent.click(screen.getByRole('button', { name: 'Angriff vollenden' }));
  expect(ort()).toBe(3);
  expect(figur('figur-wolf-01')!.ort).toBe('vorrat');
  act(() => api.handleUndoPlay());
  expect(ort()).toBe(45);
  // abgebrochen oder abgewählt: bleibt stehen
  schwert();
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
  expect(ort()).toBe(45);
  schwert();
  fireEvent.click(haken());
  tischwurf(4);
  fireEvent.click(screen.getByRole('button', { name: 'Angriff vollenden' }));
  expect(ort()).toBe(45);
  // eigene Ticks
  schwert();
  fireEvent.change(screen.getByTestId('figur-ticks'), { target: { value: '10' } });
  tischwurf(4);
  fireEvent.click(screen.getByRole('button', { name: 'Angriff vollenden' }));
  expect(ort()).toBe(5);
  // inzwischen woanders: Rückgängig lässt sie dort
  act(() => { runde.fuehreAus({ art: 'zug', id: 'figur-mira-01', nach: 20 }); });
  act(() => api.handleUndoPlay());
  expect(ort()).toBe(20);
});

it('Begleiter und andere Charaktere bewegen sie nicht', async () => {
  render(<Huelle><AttackModal angreifer="begleiter" target={{ weapon: { name: 'Biss', wgs: 8, range: 'Nahkampf' }, skillName: 'Handgemenge', skillTotal: 10 }} splitterpunkte={0} onSpendSplitterpunkt={() => {}} onClose={() => {}} onAttackSuccess={() => {}} onAttackFailure={() => {}} /></Huelle>);
  await aufstellen(5);
  expect(eigeneFigur()?.id).toBe('figur-mira-01');
  expect(screen.queryByTestId('figur-haken')).toBeNull();
  act(() => setActiveProfileId('anderer'));
  expect(eigeneFigur()).toBeNull();
});

it('Zauber in zwei Schritten: erst fokussieren, dann nur noch der Rest; ohne den ersten Schritt alles zusammen', async () => {
  render(<Huelle />);
  await aufstellen(7);
  act(() => api.setCastSpellTarget(feuer));
  expect((screen.getByTestId('figur-ticks') as HTMLInputElement).value).toBe('9');
  fireEvent.click(screen.getByTestId('figur-beginnen'));
  expect(ort()).toBe(13);
  expect(screen.queryByRole('dialog')).toBeNull();
  act(() => api.setCastSpellTarget(feuer));
  expect((screen.getByTestId('figur-ticks') as HTMLInputElement).value).toBe('3');
  expect(screen.getByTestId('figur-vorbereitet')).toBeTruthy();
  expect(screen.queryByTestId('figur-beginnen')).toBeNull();
  // ein anderer Zauber weiß davon nichts
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
  act(() => api.setCastSpellTarget({ ...feuer, name: 'Anderer Zauber' }));
  expect((screen.getByTestId('figur-ticks') as HTMLInputElement).value).toBe('9');
});

it('Aktive Abwehr: 3 Ticks beim Schließen; mitten im Fokussieren vom aktuellen Tick aus (Buchbeispiel S. 158: Feld 13, Tick 8, danach 11)', async () => {
  render(<Huelle />);
  await aufstellen(13);
  act(() => { runde.fuehreAus({ art: 'zug', id: 'figur-wolf-01', nach: 8 }); setzeVorbereitung('figur-mira-01', { art: 'zauber', id: 'x', name: 'Probezauber', ticks: 6 }); });
  vi.useFakeTimers();
  const abwehr = () => {
    act(() => api.openAktiveAbwehr(api.abwehrOptionen().find((o) => o.gegen === 'nahkampf')!, 12));
    // 2W10 = 12: gelungen oder knapp, nie herausragend oder verheerend
    vi.spyOn(Math, 'random').mockReturnValue(0.55);
    fireEvent.click(screen.getByRole('button', { name: /Würfeln/ }));
    act(() => { vi.advanceTimersByTime(WURF_DAUER_MS + 50); });
  };
  abwehr();
  expect((screen.getByTestId('figur-ab') as HTMLInputElement).value).toBe('8');
  expect(screen.getByTestId('figur-ziel').textContent).toBe('Mira: Feld 13 → 11');
  fireEvent.click(screen.getByTestId('probe-fertig'));
  expect(ort()).toBe(11);
  // jetzt ist nichts mehr vorbereitet: ab dem eigenen Feld
  abwehr();
  expect(screen.queryByTestId('figur-ab')).toBeNull();
  expect(screen.getByTestId('figur-ziel').textContent).toBe('Mira: Feld 11 → 14');
  vi.restoreAllMocks();
});

it('Proben mit offener Dauer: Ohne eingetragene Ticks bleibt sie stehen', async () => {
  render(<Huelle />);
  await aufstellen(5);
  vi.useFakeTimers();
  const probe = () => { act(() => api.openRollForSkill('Heimlichkeit')); fireEvent.click(screen.getByRole('button', { name: /Würfeln/ })); act(() => { vi.advanceTimersByTime(WURF_DAUER_MS + 50); }); };
  probe();
  expect((screen.getByTestId('figur-ticks') as HTMLInputElement).value).toBe('');
  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(ort()).toBe(5);
  probe();
  fireEvent.change(screen.getByTestId('figur-ticks'), { target: { value: '5' } });
  fireEvent.click(screen.getByTestId('probe-fertig'));
  expect(ort()).toBe(10);
});

it('Wer abwartet, steigt auf dem aktuellen Tickfeld wieder ein', async () => {
  render(<Huelle />);
  await aufstellen('abwarten');
  act(() => { runde.fuehreAus({ art: 'zug', id: 'figur-wolf-01', nach: 21 }); });
  schwert();
  expect((screen.getByTestId('figur-ab') as HTMLInputElement).value).toBe('21');
  tischwurf(4);
  fireEvent.click(screen.getByRole('button', { name: 'Angriff vollenden' }));
  expect(ort()).toBe(29);
});

it('Patzer im Angriff: Die Ticks aus der Tabelle kommen dazu', async () => {
  render(<Huelle />);
  await aufstellen(5);
  schwert();
  tischwurf(2);
  // 2W10 = 8 oder 9: „sofort 3 Ticks nach vorne“
  const wuerfel = vi.spyOn(Math, 'random').mockReturnValue(0.35);
  fireEvent.click(screen.getByTestId('patzer-wuerfeln'));
  wuerfel.mockRestore();
  expect(screen.getByTestId('patzer-ergebnis').textContent).toContain('eingerechnet');
  expect((screen.getByTestId('figur-ticks') as HTMLInputElement).value).toBe('11');
  fireEvent.click(screen.getByRole('button', { name: 'Angriff vollenden' }));
  expect(ort()).toBe(16);
});

it('Fernkampf: erst bereitmachen, danach nur noch der Angriff; mit Zielen dazwischen auch dessen Ticks', async () => {
  render(<Huelle />);
  await aufstellen(0);
  const bogen = () => act(() => api.openRollForWeapon('Testbogen', 'Schusswaffen', 0, { damage: '1W10', wgs: 10, range: '50' }));
  bogen();
  expect((screen.getByTestId('figur-ticks') as HTMLInputElement).value).toBe('13');
  fireEvent.click(screen.getByTestId('figur-beginnen'));
  expect(ort()).toBe(10);
  bogen();
  expect((screen.getByTestId('figur-ticks') as HTMLInputElement).value).toBe('3');
  tischwurf(4);
  fireEvent.click(screen.getByRole('button', { name: 'Angriff vollenden' }));
  expect(ort()).toBe(13);
  // der nächste Schuss beginnt wieder von vorn
  bogen();
  expect((screen.getByTestId('figur-ticks') as HTMLInputElement).value).toBe('13');
});

it('Trank und Löschen kosten Ticks; beim Trank wählbar, woher er kommt', async () => {
  const trank = { id: 'i-1', name: 'Heiltrank, leicht', type: 'alchemika', quantity: 2, weight: 0 } as unknown as InventoryItem;
  const { rerender } = render(<Huelle><TrinkenDialog item={trank} onClose={() => {}} /></Huelle>);
  await aufstellen(5);
  expect((screen.getByTestId('figur-ticks') as HTMLInputElement).value).toBe('5');
  fireEvent.click(screen.getByRole('button', { name: 'aus der Gürteltasche: 10 Ticks' }));
  fireEvent.click(screen.getByTestId('trinken-los'));
  expect(ort()).toBe(15);
  rerender(<Huelle><PlaySharedVitals /></Huelle>);
  act(() => sende({ type: 'PLAY_ADD_CONDITION', payload: { id: 'z1', key: 'Brennend', level: 2 } }));
  expect(haken().checked).toBe(true);
  fireEvent.click(screen.getByTestId('brennend-loeschen-knopf'));
  expect(ort()).toBe(25);
});

const blitz = (mehr: Partial<{ splitterPoints: number }> = {}) => act(() => {
  sende({ type: 'SET_MOON_SIGN', payload: 'Der Blitz' });
  sende({ type: 'PLAY_SET_SPLITTER', payload: mehr.splitterPoints ?? 3 });
});
const ticks = () => (screen.getByTestId('figur-ticks') as HTMLInputElement).value;

it('Mondzeichen, das eine Kampfhandlung verkürzt: Wahl am Häkchen, Splitterpunkt erst beim Abschließen, Rückgängig gibt ihn zurück', async () => {
  render(<Huelle />);
  await aufstellen(5);
  schwert();
  expect(screen.queryByTestId('figur-gabe-einfach')).toBeNull();
  act(() => api.setAttackTarget(null));
  blitz();
  schwert();
  const gabe = screen.getByTestId('figur-gabe-einfach');
  expect(gabe.textContent).toContain('4 Ticks kürzer (1 SP)');
  // die Verstärkung gibt es erst ab Heldengrad 2 (GRW S. 81)
  expect(screen.queryByTestId('figur-gabe-verstaerkt')).toBeNull();
  fireEvent.click(gabe);
  expect(ticks()).toBe('8');
  expect(screen.getByTestId('figur-ziel').textContent).toBe('Mira: Feld 5 → 9 (4 Ticks)');
  expect(punkte()).toBe(3);
  tischwurf(4);
  fireEvent.click(screen.getByRole('button', { name: 'Angriff vollenden' }));
  expect(ort()).toBe(9);
  expect(punkte()).toBe(2);
  act(() => api.handleUndoPlay());
  expect(ort()).toBe(5);
  expect(punkte()).toBe(3);
});

it('Die Verkürzung gilt nur einer Handlung und nie unter dem Minimum; ohne Splitterpunkte gesperrt', async () => {
  render(<Huelle />);
  await aufstellen(0);
  blitz();
  // Zauber: Fokussieren 6, Auslösen 3 – am meisten bringt es beim Fokussieren
  act(() => api.setCastSpellTarget(feuer));
  fireEvent.click(screen.getByTestId('figur-gabe-einfach'));
  expect(screen.getByTestId('figur-ziel').textContent).toBe('Mira: Feld 0 → 5 (5 Ticks)');
  fireEvent.click(screen.getByTestId('figur-beginnen'));
  expect(ort()).toBe(2);
  expect(punkte()).toBe(2);
  // das Fokussieren ist damit fertig; beim Auslösen (3 Ticks) bringt sie nur noch einen
  act(() => api.setCastSpellTarget(feuer));
  expect(ticks()).toBe('3');
  expect(screen.getByTestId('figur-gabe-einfach').textContent).toContain('1 Tick kürzer');
  act(() => api.setCastSpellTarget(null));
  act(() => sende({ type: 'PLAY_SET_SPLITTER', payload: 0 }));
  schwert();
  expect((screen.getByTestId('figur-gabe-einfach') as HTMLButtonElement).disabled).toBe(true);
  // von Hand 2 Ticks: Es gibt nichts mehr zu kürzen
  fireEvent.change(screen.getByTestId('figur-ticks'), { target: { value: '2' } });
  expect(screen.queryByTestId('figur-gabe-einfach')).toBeNull();
});

it('Kaputte Ablage stört nicht', async () => {
  localStorage.setItem('fokus_spielbrett_held', '{"figuren":[1],"aussehen":{"default":{"symbol":"nix"}},"vorbereitet":{"a":5}}');
  render(<Huelle />);
  await aufstellen(5);
  expect(ort()).toBe(5);
  localStorage.setItem('fokus_spielbrett_held', '{kein json');
  expect(eigeneFigur()).toBeNull();
});

const lerne = (skill: string, ...namen: string[]) => act(() => { for (const n of namen) sende({ type: 'ADD_MASTERY', payload: { skill, mastery: { id: n, name: n, tier: 1, cost: 0, isFree: true, isCreationBonus: false, source: 'GRW' } } } as CharacterAction); });

it('Manöver mit zweitem Angriff: Die Figur zahlt die halbe WGS mit, der zweite Angriff kostet nichts mehr', async () => {
  render(<Huelle />);
  await aufstellen(10);
  lerne('Klingenwaffen', 'Klingenwirbel');
  schwert();
  fireEvent.click(screen.getAllByTestId(/^manoever-mastery/)[0]);
  expect(screen.getByTestId('figur-ziel').textContent).toBe('Mira: Feld 10 → 18');
  tischwurf(24);
  expect(screen.getByTestId('figur-ziel').textContent).toBe('Mira: Feld 10 → 22');
  fireEvent.click(screen.getAllByRole('button', { name: /^Schaden würfeln/ })[0]);
  fireEvent.click(screen.getByTestId('eg-nachfrage-verfallen'));
  fireEvent.click(screen.getByTestId('weiterer-angriff'));
  expect(ort()).toBe(22);
  // zweites Fenster: frisch, ohne Häkchen und ohne Ticks
  expect(screen.getByTestId('angriff-ticks').textContent).toContain('ohne eigene Ticks');
  expect(screen.queryByTestId('angriff-ergebnis')).toBeNull();
  expect(screen.queryByTestId('figur-haken')).toBeNull();
  tischwurf(4);
  fireEvent.click(screen.getByRole('button', { name: 'Angriff vollenden' }));
  expect(ort()).toBe(22);
  expect(screen.queryByTestId('angriff-ticks')).toBeNull();
});

it('Meisterschaft, mit der das Ausweichen nichts abbricht: Das Häkchen dafür ist gesetzt, sonst nicht', async () => {
  render(<Huelle />);
  await aufstellen(10);
  act(() => setzeVorbereitung('figur-mira-01', { art: 'zauber', id: 'Feuermagie|Probezauber', name: 'Probezauber', ticks: 6 }));
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0.55);
  const ausweichen = () => {
    act(() => api.openAktiveAbwehr(api.abwehrOptionen().find((o) => o.id === 'nah-ausweichen')!, 15));
    fireEvent.click(screen.getByRole('button', { name: /Würfeln/ }));
    act(() => { vi.advanceTimersByTime(WURF_DAUER_MS + 50); });
  };
  ausweichen();
  expect((screen.getByTestId('figur-bleibt') as HTMLInputElement).checked).toBe(false);
  cleanup();
  render(<Huelle />);
  lerne('Akrobatik', 'Koordiniertes Ausweichen');
  ausweichen();
  expect((screen.getByTestId('figur-bleibt') as HTMLInputElement).checked).toBe(true);
  expect(screen.getByTestId('figur-haken').textContent).toContain('bleibt vorbereitet (Koordiniertes Ausweichen)');
});
