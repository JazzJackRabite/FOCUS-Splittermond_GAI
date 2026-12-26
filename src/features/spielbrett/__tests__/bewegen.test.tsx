/**
 * Handlungen auf dem Spielbrett (Stand 159): Laufen und Sprinten mit Strecke und Ticks, kontinuierliche Handlungen, die erst am Ende
 * wirken, Unterbrechen auf einer Teilstrecke (GRW S. 158–167). Ohne Figur: src/__tests__/stand159.test.tsx.
 */
import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FalscherSocket, Hilfsdienst, dienste } from '../../runde/__tests__/hilfsdienst';
import { VorbereitungHinweis } from '../../../components/play/FigurBewegen';
import { HandlungenKarte } from '../../../components/play/Handlungsliste';
import { WURF_DAUER_MS } from '../../../components/ui/WuerfelFlaeche';
import { PlaySharedVitals } from '../../../components/play/PlaySharedVitals';
import { CharacterContext } from '../../../context/CharacterContext';
import { PlaySessionProvider, usePlaySession } from '../../../context/PlaySessionContext';
import { setzeHausregeln } from '../../../fundament/hausregeln';
import { useCalculations } from '../../../hooks/useCalculations';
import { useCharacterState } from '../../../hooks/useCharacterState';
import { setActiveProfileId } from '../../../hooks/useLocalStorage';
import { haltungVon } from '../../../regelwerk/kampfhandlungen';
import type { CharacterAction, CharacterState } from '../../../types';
import { beendeBewegung, beginneBewegung, hoechstens } from '../bewegung';
import { aufWeg, eigeneFigur, setzeVorbereitung, vergissInitiative, verknuepfe, wegLaenge } from '../eigener';
import { abstand } from '../geometrie';
import { runde } from '../runde';
import { SpielbrettView } from '../SpielbrettView';

let api: ReturnType<typeof usePlaySession>, sende: (a: CharacterAction) => void, held: CharacterState, gsw = 0;
const Sonde: React.FC = () => { api = usePlaySession(); return null; };
const Huelle: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const { state: roh, dispatch } = useCharacterState();
  const state = { ...roh, name: 'Mira' }, calc = useCalculations(state);
  held = state; sende = dispatch; gsw = calc.derived.GSW;
  return <CharacterContext.Provider value={{ state, dispatch, calc }}><PlaySessionProvider><Sonde />{children}</PlaySessionProvider></CharacterContext.Provider>;
};
const MIRA = 'figur-mira-01';
const mira = () => runde.lies().brett.figuren.find((f) => f.id === MIRA)!;
const weit = () => abstand(mira(), { x: 0, y: 0 });
const aufstellen = async (feld = 10) => {
  await act(() => runde.hoste('Johann'));
  act(() => {
    runde.fuehreAus({ art: 'aufstellen', figuren: [{ id: MIRA, symbol: 'krieger', farbe: 'rubin', name: 'Mira' }, { id: 'figur-wolf-01', symbol: 'wolf', farbe: 'saphir', name: 'Wolf' }] });
    verknuepfe(MIRA, { symbol: 'krieger', farbe: 'rubin' });
    runde.fuehreAus({ art: 'zug', id: MIRA, nach: feld });
    runde.fuehreAus({ art: 'gehen', id: MIRA, x: 0, y: 0 });
    runde.fuehreAus({ art: 'gehen', id: 'figur-wolf-01', x: -8, y: 4 });
    runde.fuehreAus({ art: 'zug', id: 'figur-wolf-01', nach: 12 });
  });
};
/** jsdom kennt keine Zeigerereignisse mit Koordinaten */
class Zeiger extends MouseEvent { pointerId = 1; pointerType = 'mouse'; }
/** zieht die Figur auf dem Spielfeld um so viele Pixel nach rechts */
const zieh = (dx: number, dy = 0) => {
  const an = (ziel: Element, art: string, x: number, y: number) => { fireEvent(ziel, new Zeiger(art, { bubbles: true, cancelable: true, clientX: x, clientY: y })); };
  const brett = document.querySelector('svg[aria-label=Spielbrett]')!;
  an(document.querySelector(`[data-figur="${MIRA}"][data-bereich="karte"]`)!, 'pointerdown', 700, 300);
  an(brett, 'pointermove', 700 + dx / 2, 300 + dy / 2); an(brett, 'pointermove', 700 + dx, 300 + dy); an(brett, 'pointerup', 700 + dx, 300 + dy);
};
/** Klicks sind im Browser getrennte Augenblicke: Vormerkungen für „Rückgängig“ gelten nur in einem */
const weiter = () => act(async () => { await Promise.resolve(); });
const menue = () => within(screen.getByTestId('handlungsmenue'));
/** ein Klick auf die Figur ohne Ziehen */
const waehleFigur = () => zieh(0);
const hinweis = () => screen.queryByTestId('figur-vorbereitung');
const tun = () => fireEvent.click(screen.getByTestId('handlung-ausfuehren'));
const handlung = (name: string) => within(screen.getByTestId(`handlung-${name}`)).getByRole('button') as HTMLButtonElement;
const betaeubt = () => held.playState.healthSlots.filter((s) => s.type === 'exhausted').length;

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); dienste.clear(); vergissInitiative(); setActiveProfileId('default'); setzeHausregeln(false);
  dienste.set('wss://broker.hivemq.com:8884/mqtt', new Hilfsdienst());
  vi.stubGlobal('WebSocket', FalscherSocket);
});
afterEach(() => { act(() => { beendeBewegung(); runde.verlasse(); setzeHausregeln(false); }); cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it('Wege: Länge, Punkt nach einem Anteil, Begrenzung', () => {
  const weg = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }];
  expect(wegLaenge(weg)).toBe(8);
  expect(aufWeg(weg, 0)).toEqual({ x: 0, y: 0 });
  expect(aufWeg(weg, 0.25)).toEqual({ x: 2, y: 0 });
  expect(aufWeg(weg, 0.75)).toEqual({ x: 4, y: 2 });
  expect(aufWeg(weg, 1)).toEqual({ x: 4, y: 4 });
  expect(hoechstens({ x: 0, y: 0 }, { x: 6, y: 8 }, 5)).toEqual({ x: 3, y: 4 });
});

it('Laufen: Kreis zeigt die Reichweite, die Figur kommt nicht weiter, ein Rückgängig nimmt Ort und Ticks zurück', async () => {
  render(<Huelle><SpielbrettView /></Huelle>);
  await aufstellen();
  waehleFigur();
  expect(screen.queryByTestId('reichweite')).toBeNull();
  fireEvent.click(menue().getByRole('button', { name: /^Laufen/ }));
  expect(screen.getByTestId('reichweite')).toBeTruthy();
  expect(screen.getByTestId('bewegungsleiste').textContent).toContain(`bis zu ${gsw} m weit`);
  zieh(290);
  expect(weit()).toBeCloseTo(gsw, 1);
  expect(mira().ort).toBe(15);
  // ganz ausgeschöpft: Die Bewegung ist fertig, die Handlung läuft, bis ihre Ticks um sind
  expect(screen.queryByTestId('bewegungsleiste')).toBeNull();
  expect(hinweis()!.textContent).toContain('Laufen dauert bis Feld 15');
  act(() => api.handleUndoPlay());
  expect([mira().x, mira().y, mira().ort]).toEqual([0, 0, 10]);
  expect(hinweis()).toBeNull();
});

it('um die Ecke: Der Rest der Strecke lässt sich weiterziehen, kostet nichts mehr und zählt zum selben Rückgängig', async () => {
  render(<Huelle><SpielbrettView /></Huelle>);
  await aufstellen();
  waehleFigur();
  fireEvent.click(menue().getByRole('button', { name: /^Laufen/ }));
  zieh(60);
  const erstes = weit();
  expect(erstes).toBeGreaterThan(0.5);
  expect(erstes).toBeLessThan(gsw);
  expect(screen.getByTestId('bewegungsleiste').textContent).toContain('weiterziehen oder fertig');
  zieh(0, 290);
  expect(mira().ort).toBe(15);
  expect(mira().x).toBeCloseTo(erstes, 1);
  expect(erstes + Math.abs(mira().y)).toBeCloseTo(gsw, 1);
  act(() => api.handleUndoPlay());
  expect([mira().x, mira().y, mira().ort]).toEqual([0, 0, 10]);
  expect(api.playHistory).toHaveLength(0);
});

it('Ziehen ohne gewählte Handlung bleibt frei; Hausregeln lassen auch beim Laufen weiter', async () => {
  render(<Huelle><SpielbrettView /></Huelle>);
  await aufstellen();
  waehleFigur();
  zieh(290);
  const frei = weit();
  expect(frei).toBeGreaterThan(gsw + 1);
  expect(mira().ort).toBe(10);
  act(() => { runde.fuehreAus({ art: 'gehen', id: MIRA, x: 0, y: 0 }); setzeHausregeln(true); });
  fireEvent.click(menue().getByRole('button', { name: /^Laufen/ }));
  zieh(290);
  expect(weit()).toBeGreaterThan(gsw + 1);
  expect(mira().ort).toBe(15);
});

it('freie Bewegung: 2 m, keine Ticks, was läuft, läuft weiter', async () => {
  render(<Huelle><SpielbrettView /></Huelle>);
  await aufstellen();
  act(() => setzeVorbereitung(MIRA, { art: 'waffe', id: 'bogen', name: 'Bogen', ticks: 5 }));
  waehleFigur();
  fireEvent.click(menue().getByRole('button', { name: /^Frei/ }));
  zieh(290);
  expect(weit()).toBeCloseTo(2, 1);
  expect(mira().ort).toBe(10);
  expect(hinweis()!.textContent).toContain('Bogen');
  act(() => api.handleUndoPlay());
  expect(weit()).toBe(0);
});

it('Abbrechen, Escape und erneutes Antippen beenden die Wahl ohne Zug', async () => {
  render(<Huelle><SpielbrettView /></Huelle>);
  await aufstellen();
  waehleFigur();
  const laufen = () => menue().getByRole('button', { name: /^Laufen/ });
  fireEvent.click(laufen()); fireEvent.click(laufen());
  expect(screen.queryByTestId('bewegungsleiste')).toBeNull();
  fireEvent.click(laufen()); fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByTestId('bewegungsleiste')).toBeNull();
  fireEvent.click(laufen()); fireEvent.click(within(screen.getByTestId('bewegungsleiste')).getByRole('button', { name: 'Abbrechen' }));
  expect(screen.queryByTestId('bewegungsleiste')).toBeNull();
  expect([weit(), mira().ort, api.playHistory.length]).toEqual([0, 10, 0]);
});

it('Sprinten nach 5 Ticks unterbrochen: Die Figur steht auf halber Strecke, die Ticks bleiben gezogen (GRW S. 166)', async () => {
  render(<Huelle><SpielbrettView /></Huelle>);
  await aufstellen();
  waehleFigur();
  fireEvent.click(menue().getByRole('button', { name: /^Sprinten/ }));
  zieh(120);
  fireEvent.click(within(screen.getByTestId('bewegungsleiste')).getByRole('button', { name: 'Fertig' }));
  const strecke = weit();
  expect(mira().ort).toBe(20);
  expect(hinweis()!.textContent).toContain('keine Reaktionen');
  fireEvent.click(within(hinweis()!).getByRole('button', { name: 'Unterbrochen …' }));
  await weiter();
  expect(within(hinweis()!).getAllByRole('button').map((b) => b.textContent!.split(':')[0])).toEqual(expect.arrayContaining(['zu Beginn', 'nach 3 Ticks', 'nach 5 Ticks', 'nach 7 Ticks']));
  fireEvent.click(within(hinweis()!).getByRole('button', { name: /^nach 5 Ticks/ }));
  expect(weit()).toBeCloseTo(strecke / 2, 1);
  expect(mira().ort).toBe(20);
  expect(hinweis()).toBeNull();
  act(() => api.handleUndoPlay());
  expect(weit()).toBeCloseTo(strecke, 1);
  expect(hinweis()!.textContent).toContain('Sprinten');
});

it('Atemholen wirkt erst am Ende: von Hand abgeschlossen, mit einem Rückgängig je Schritt', async () => {
  render(<Huelle><VorbereitungHinweis /><HandlungenKarte /><PlaySharedVitals /></Huelle>);
  await aufstellen();
  act(() => sende({ type: 'PLAY_RESET', payload: { maxLP: 8, maxFocus: 10, maxSplitter: 3 } }));
  act(() => sende({ type: 'PLAY_TAKE_DAMAGE', payload: { kind: 'exhausted', amount: 14, maxLP: 8 } }));
  fireEvent.click(handlung('Atemholen'));
  tun();
  await weiter();
  expect(mira().ort).toBe(18);
  expect(betaeubt()).toBe(14);
  expect(hinweis()!.textContent).toContain('Atemholen läuft bis Feld 18');
  fireEvent.click(screen.getByTestId('handlung-abschliessen'));
  expect(betaeubt()).toBe(3);
  expect(hinweis()).toBeNull();
  act(() => api.handleUndoPlay());
  expect([betaeubt(), mira().ort]).toEqual([14, 18]);
  expect(hinweis()!.textContent).toContain('Atemholen');
  act(() => api.handleUndoPlay());
  expect(mira().ort).toBe(10);
  expect(hinweis()).toBeNull();
});

it('die nächste Aktion schließt eine laufende Handlung ab; unterbrochen bleibt sie ohne Wirkung', async () => {
  render(<Huelle><VorbereitungHinweis /><HandlungenKarte /><PlaySharedVitals /></Huelle>);
  await aufstellen();
  act(() => sende({ type: 'PLAY_ADD_CONDITION', payload: { id: 'l', key: 'Liegend' } }));
  fireEvent.click(handlung('Aufstehen (liegend)'));
  tun();
  await weiter();
  expect(mira().ort).toBe(16);
  expect(haltungVon(held.playState)).toBe('Liegend');
  fireEvent.click(within(hinweis()!).getByRole('button', { name: 'Unterbrochen' }));
  expect(mira().ort).toBe('abwarten');
  expect(haltungVon(held.playState)).toBe('Liegend');
  act(() => api.handleUndoPlay());
  await weiter();
  expect(mira().ort).toBe(16);
  // ein Blick in ein anderes Fenster ändert noch nichts; mit der nächsten Aktion steht er
  fireEvent.click(handlung('Magie fokussieren'));
  act(() => api.oeffneHandlung(null));
  expect(haltungVon(held.playState)).toBe('Liegend');
  act(() => api.openRollForWeapon('Testklinge', 'Klingenwaffen', 0, { damage: '1W6', wgs: 8, range: 'Nahkampf' }));
  fireEvent.change(screen.getByLabelText('Verteidigung des Ziels'), { target: { value: '15' } });
  fireEvent.click(screen.getByRole('button', { name: 'Tisch-Wurf' }));
  fireEvent.change(screen.getByLabelText('Ergebnis der Würfel am Tisch'), { target: { value: '10' } });
  fireEvent.click(screen.getByRole('button', { name: 'Übernehmen' }));
  fireEvent.click(screen.getByRole('button', { name: 'Angriff vollenden' }));
  expect(mira().ort).toBe(24);
  expect(haltungVon(held.playState)).toBeNull();
});

/** Aktive Abwehr mit 2W10 = 12: gelungen oder knapp, nie herausragend oder verheerend */
const wehreAb = (mitHaken = false) => {
  vi.useFakeTimers();
  act(() => api.openAktiveAbwehr(api.abwehrOptionen().find((o) => o.gegen === 'nahkampf')!, 12));
  const wuerfel = vi.spyOn(Math, 'random').mockReturnValue(0.55);
  fireEvent.click(screen.getByRole('button', { name: /Würfeln/ }));
  act(() => { vi.advanceTimersByTime(WURF_DAUER_MS + 50); });
  wuerfel.mockRestore(); vi.useRealTimers();
  if (mitHaken) fireEvent.click(screen.getByTestId('figur-bleibt'));
  fireEvent.click(screen.getByTestId('probe-fertig'));
};

it('eine Reaktion bricht ab und zählt vom aktuellen Tick aus; mit Häkchen läuft die Handlung weiter und die Ticks kommen dazu', async () => {
  render(<Huelle><VorbereitungHinweis /><HandlungenKarte /></Huelle>);
  await aufstellen();
  act(() => sende({ type: 'PLAY_ADD_CONDITION', payload: { id: 'l', key: 'Liegend' } }));
  fireEvent.click(handlung('Aufstehen (liegend)'));
  tun();
  await weiter();
  expect(mira().ort).toBe(16);
  wehreAb(true);
  expect(mira().ort).toBe(19);
  expect(hinweis()!.textContent).toContain('Aufstehen');
  await weiter();
  act(() => api.handleUndoPlay());
  expect(mira().ort).toBe(16);
  await weiter();
  wehreAb();
  expect(mira().ort).toBe(15); // aktueller Tick 12, dazu 3
  expect(hinweis()).toBeNull();
  expect(haltungVon(held.playState)).toBe('Liegend');
});

it('beim Laufen kommen die Ticks der Abwehr dazu, danach ist offen, wie weit die Figur kam', async () => {
  render(<Huelle><SpielbrettView /></Huelle>);
  await aufstellen();
  waehleFigur();
  fireEvent.click(menue().getByRole('button', { name: /^Laufen/ }));
  zieh(290);
  await weiter();
  wehreAb();
  expect(mira().ort).toBe(18);
  expect(hinweis()!.textContent).toContain('Laufen ist abgebrochen. Wie weit kam die Figur?');
  await weiter();
  fireEvent.click(within(hinweis()!).getByRole('button', { name: /^zu Beginn/ }));
  expect(weit()).toBe(0);
  expect(mira().ort).toBe(18);
});

it('Schaden während einer laufenden Handlung: Entschlossenheit misslingt, die Handlung bricht ohne Wirkung ab (GRW S. 167)', async () => {
  render(<Huelle><VorbereitungHinweis /><HandlungenKarte /><PlaySharedVitals /></Huelle>);
  await aufstellen();
  act(() => sende({ type: 'PLAY_ADD_CONDITION', payload: { id: 'l', key: 'Liegend' } }));
  fireEvent.click(handlung('Aufstehen (liegend)'));
  tun();
  await weiter();
  fireEvent.click(screen.getByRole('button', { name: /\+ Schaden/ }));
  expect((screen.getByTestId('kontinuierlich') as HTMLInputElement).checked).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: /echten Schaden anwenden/ }));
  expect(api.rollConfig).toMatchObject({ skillName: 'Entschlossenheit' });
  act(() => api.rollConfig!.uebernehmen!({ gelungen: false } as never));
  act(() => api.setRollConfig(null));
  await weiter();
  expect(mira().ort).toBe('abwarten');
  expect(hinweis()).toBeNull();
  expect(haltungVon(held.playState)).toBe('Liegend');
});

it('vorgezogenes Zielen bleibt für den Schuss gemerkt', async () => {
  render(<Huelle><VorbereitungHinweis /></Huelle>);
  await aufstellen(0);
  const bogen = () => act(() => api.openRollForWeapon('Testbogen', 'Schusswaffen', 0, { damage: '1W10', wgs: 10, range: '50' }));
  bogen();
  for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole('button', { name: 'Zielen: ein Tick mehr' }));
  expect((screen.getByTestId('figur-ticks') as HTMLInputElement).value).toBe('17');
  fireEvent.click(screen.getByTestId('figur-beginnen'));
  expect(mira().ort).toBe(14);
  bogen();
  expect((screen.getByTestId('figur-ticks') as HTMLInputElement).value).toBe('3');
  expect(screen.getByTestId('lage-ticks-wert').textContent).toBe('4');
  act(() => api.setAttackTarget(null));
  await weiter();
  act(() => api.handleUndoPlay());
  expect(mira().ort).toBe(0);
  expect(hinweis()).toBeNull();
});

it('ohne Figur auf dem Rad gibt es keine Bewegung', async () => {
  render(<Huelle><SpielbrettView /></Huelle>);
  await act(() => runde.hoste('Johann'));
  expect(eigeneFigur()).toBeNull();
  expect(beginneBewegung({ id: 'laufen', name: 'Laufen', meter: 7, ticks: 5, teilstrecken: [], keineReaktionen: false, handlung: null, hinweise: [] } as never)).toBe(false);
  expect(screen.queryByTestId('handlungsmenue')).toBeNull();
});
