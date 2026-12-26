import { mitTiergestalt } from './regelwerk/tiergestalt';
import { wundabzugMinderung } from './regelwerk/spielwirkungen';
import { lpKaestchen, standardGesundheitsstufen } from './regelwerk/schadenUndHeilung';
import { erreichteProbenstufen } from './regelwerk/kanalisiert';
import { aktiverKatalog, setzeSystemanpassungen } from './regelwerk/bruecke';
import { anpassungsWirkungen } from './regelwerk/systemanpassungen';
import { Knopf, Reiter } from './fundament';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Toaster, ToastBar, toast } from 'react-hot-toast';
import { Globe, Users, Settings, RotateCcw } from 'lucide-react';

import { useCharacterState } from './hooks/useCharacterState';
import { useCalculations } from './hooks/useCalculations';
import { useNamensAbgleich } from './regelwerk/useNamensAbgleich';
import { CharacterContext, useCharacter } from './context/CharacterContext';
import { ProfileModal } from './components/modals/ProfileModal';
import { SettingsModal } from './components/common/SettingsModal';
import { loadFromLocalStorage } from './hooks/useLocalStorage';
import { ConfirmDialog } from './components/ui/ConfirmDialog';
import { CreationView } from './features/creation/CreationView';
import { erschaffungAbschliessen } from './features/creation/abschluss';
import { PlayView } from './features/play/PlayView';
import { CombatMagicTab } from './components/combat/CombatMagicTab';
import { InventoryView } from './features/inventory/InventoryView';
import { BegleiterView } from './features/begleiter/BegleiterView';
import { PlaySessionProvider, usePlaySession } from './context/PlaySessionContext';
import { ReliktAbgleich } from './components/relikte/ReliktKarte';
import { SpielbrettView } from './features/spielbrett/SpielbrettView';
import { runde } from './features/spielbrett/runde';
import { beiBewegung } from './features/spielbrett/bewegung';
import { useEigeneFigur } from './features/spielbrett/eigener';
import { useExperiment } from './fundament/experimente';
import { Bereichsgrenze } from './app/Bereichsgrenze';
import { VERSION } from './version';

import type { ConfirmDialogState } from './hooks/useModals';
import type { AppMode } from './types';

/** samt OpenLayers erst laden, wenn jemand den Kartographen öffnet */
const KartographView = React.lazy(() => import('./features/kartograph/KartographView'));

// ---------------------------------------------------------------
/** Reiter der Hauptleiste: am Handy schmal genug, dass alle ohne Schieben nebeneinander passen */
const REITER_KLASSE = 'flex-auto sm:flex-1 min-w-0 leading-tight py-2 sm:py-2.5 md:py-3 font-titel px-0.5 min-[380px]:px-1 sm:px-3 uppercase tracking-tight min-[430px]:tracking-normal sm:tracking-wider lg:tracking-widest text-[10px] min-[380px]:text-[11px] sm:text-xs lg:text-sm';

// Header Undo Button
// ---------------------------------------------------------------

const HeaderUndoButton: React.FC<{ /** Bereich neben dem Helden, der gerade offen ist */ daneben: 'spielbrett' | 'kartograph' | null }> = ({ daneben }) => {
  const { state, dispatch } = useCharacter();
  const session = usePlaySession();
  // auf dem Spielbrett handelt der Held nur, wenn dort seine Figur steht
  const { figur } = useEigeneFigur();
  const gesperrt = daneben === 'kartograph' || (daneben === 'spielbrett' && !figur);

  // Im Spiel (auch im Inventar und bei den Begleitern) der letzte Schritt am Tisch, im Reiter Charakter die letzte Steigerung –
  // nie das eine, während man auf das andere schaut
  const steigern = state.mode === 'xp';
  const canUndoPlay = (daneben === 'spielbrett' || (!steigern && state.mode !== 'creation')) && session.playHistory.length > 0;
  const canUndoAdvancement = !daneben && steigern && (state.advancementHistory?.length ?? 0) > 0;
  const canUndo = !gesperrt && (canUndoPlay || canUndoAdvancement);

  const handleUndo = () => {
    if (canUndoPlay) {
      session.handleUndoPlay();
    } else if (canUndoAdvancement) {
      dispatch({ type: 'UNDO_LAST_ADVANCEMENT' });
      toast.success('Letzte Steigerung / Änderung rückgängig gemacht');
    }
  };

  return (
    <Knopf
      art="sekundaer"
      nurSymbol
      onClick={handleUndo}
      disabled={!canUndo}
      title={
        canUndoPlay
          ? 'Letzte Aktion rückgängig machen'
          : canUndoAdvancement
          ? 'Letzte Steigerung rückgängig machen'
          : 'Keine Aktion zum Rückgängigmachen'
      }
      aria-label="Rückgängig"
    >
      <RotateCcw size={19} />
    </Knopf>
  );
};

// ---------------------------------------------------------------

const App: React.FC = () => {
  const { state: gespeichert, dispatch } = useCharacterState();
  // Systemanpassungen (GRW S. 262) des Charakters vor allen Berechnungen setzen; Benachrichtigung nach dem Rendern
  setzeSystemanpassungen(gespeichert.systemanpassungen, false);
  useEffect(() => { setzeSystemanpassungen(gespeichert.systemanpassungen); }, [gespeichert.systemanpassungen]);
  // „Nur gewöhnliche Sterbliche“: kein Mondzeichen – für Anzeige und Berechnung leer, gespeichert bleibt die Wahl
  const ohneMond = !!anpassungsWirkungen(aktiverKatalog()).ohne_mondzeichen;
  const state = useMemo(() => (ohneMond && gespeichert.moonSign ? { ...gespeichert, moonSign: '' } : gespeichert), [gespeichert, ohneMond]);
  const calcHeld = useCalculations(state);
  // Tiergestalt mit der Optionalregel (GRW S. 218–219): Werte des Tieres im Spiel und in den Würfeldialogen, nicht im Charakterbogen
  const tiergestaltZustand = state.playState?.tiergestalt;
  const calc = useMemo(() => (state.mode === 'creation' || state.mode === 'xp' ? calcHeld : mitTiergestalt(calcHeld, tiergestaltZustand, undefined,
    { zustaende: state.playState?.conditions, minderung: tiergestaltZustand ? wundabzugMinderung(state).summe : 0 })),
    [calcHeld, state, tiergestaltZustand]);
  useNamensAbgleich(state, dispatch);

  const { mode } = state;
  const { xpAvailable, isCreationComplete } = calc;

  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  useEffect(() => {
    if (
      (mode === 'xp' || mode === 'play' || mode === 'combat' || mode === 'inventory' || mode === 'begleiter') &&
      !isCreationComplete &&
      !state.creationFinalized
    ) {
      dispatch({ type: 'SET_MODE', payload: 'creation' });
    }
  }, [isCreationComplete, state.creationFinalized, mode, dispatch]);

  // Auto-initialize playState when entering play or combat mode for the first time
  useEffect(() => {
    if ((mode === 'play' || mode === 'combat') && state.playState.healthSlots.length === 0) {
      dispatch({
        type: 'PLAY_RESET',
        payload: {
          maxLP: calc.maxLP,
          maxFocus: calc.maxFO,
          maxSplitter: calc.splinterPoints,
        },
      });
    }
  }, [mode, state.playState.healthSlots.length, calc.maxLP, calc.maxFO, calc.splinterPoints, dispatch]);

  // „Nur gewöhnliche Sterbliche“ (GRW S. 262): Splitterpunkte weder einsetzen noch erlangen – Stand auf den Wert der Systemanpassung
  const spAnpassung = anpassungsWirkungen(aktiverKatalog()).splitterpunkte;
  useEffect(() => {
    if (typeof spAnpassung === 'number' && state.playState.splitterPoints > spAnpassung) dispatch({ type: 'PLAY_SET_SPLITTER', payload: spAnpassung });
  }, [spAnpassung, state.playState.splitterPoints, dispatch]);

  // Kanalisierte Zauber (GRW S. 195): neue Gesundheitsstufe mit Probe auf Entschlossenheit erreicht → Hinweis im Spielmodus
  const stufeVorher = useRef(calc.currentHealthLevelName);
  const gestaltVorher = useRef(tiergestaltZustand?.gestalt);
  useEffect(() => {
    const vorher = stufeVorher.current; stufeVorher.current = calc.currentHealthLevelName;
    // Verwandeln und Zurückverwandeln ist kein Schaden: andere Stufen des Tieres lösen keine Probe aus
    const verwandelt = gestaltVorher.current !== tiergestaltZustand?.gestalt; gestaltVorher.current = tiergestaltZustand?.gestalt;
    if (verwandelt) return;
    if ((state.playState.channeledSpells ?? []).length === 0) return;
    const neu = erreichteProbenstufen(vorher, calc.currentHealthLevelName, standardGesundheitsstufen().map((x) => x.name));
    if (neu.length) dispatch({ type: 'PLAY_KANAL_PROBE', payload: neu });
  }, [calc.currentHealthLevelName, state.playState.channeledSpells, tiergestaltZustand?.gestalt, dispatch]);

  // Lebenspunkte je Stufe geändert (Stärke Robust, Konstitution …): Kästchen mitziehen, erlittener Schaden bleibt
  useEffect(() => {
    const n = state.playState.healthSlots.length;
    if (n > 0 && calc.maxLP > 0 && lpKaestchen(calc.maxLP) > 0 && n !== lpKaestchen(calc.maxLP)) dispatch({ type: 'PLAY_LP_ANPASSEN', payload: { maxLP: calc.maxLP } });
  }, [state.playState.healthSlots.length, calc.maxLP, state.systemanpassungen, dispatch]);

  // Experimente neben dem Helden: Spielbrett (eigener Reiter) und Kartograph (Weltkugel in der Kopfzeile). Bewusst nicht im
  // Modus des Charakters gespeichert, sie haben mit ihm nichts zu tun; eine Runde läuft weiter, wenn man den Bereich wechselt.
  const mitSpielbrett = useExperiment('spielbrett');
  const mitKartograph = useExperiment('kartograph');
  const [daneben, setDaneben] = useState<'spielbrett' | 'kartograph' | null>(() => {
    try { return sessionStorage.getItem('fokus_kartograph_sichtbar') === '1' ? 'kartograph' : sessionStorage.getItem('fokus_spielbrett_offen') === '1' ? 'spielbrett' : null; } catch { return null; }
  });
  const brettOffen = mitSpielbrett && daneben === 'spielbrett';
  const karteOffen = mitKartograph && daneben === 'kartograph';
  const heldOffen = !brettOffen && !karteOffen;
  const zeigeDaneben = (was: typeof daneben) => {
    setDaneben(was);
    try {
      sessionStorage.setItem('fokus_spielbrett_offen', was === 'spielbrett' ? '1' : '0');
      sessionStorage.setItem('fokus_kartograph_sichtbar', was === 'kartograph' ? '1' : '0');
    } catch { /* gilt dann bis zum Neuladen */ }
  };
  useEffect(() => { if (mitSpielbrett) void runde.nimmWiederAuf(); else runde.trenne(); }, [mitSpielbrett]);
  // Laufen, Sprinten … aus der Handlungsliste: Gezogen wird auf dem Spielbrett
  useEffect(() => (mitSpielbrett ? beiBewegung(() => zeigeDaneben('spielbrett')) : undefined), [mitSpielbrett]);
  useEffect(() => {
    // Der Kartograph wird nur geladen, wenn dieser Tab in einer Kartenrunde ist: dann dorthin zurück oder sie trennen
    try { if (!sessionStorage.getItem('fokus_kartograph_tab')) return; } catch { return; }
    void import('./features/kartograph/runde').then(({ kartenrunde }) => { if (mitKartograph) void kartenrunde.nimmWiederAuf(); else kartenrunde.trenne(); }).catch(() => { /* ohne Netz nicht geladen: Der Kartograph meldet es beim Öffnen */ });
  }, [mitKartograph]);

  const handleTabClick = (targetMode: AppMode) => {
    zeigeDaneben(null);
    if (targetMode === mode) return;

    if (targetMode === 'creation') {
      if (state.creationFinalized) {
        setConfirmDialog({
          title: 'Zurück zur Erschaffung?',
          jaText: 'Erschaffung bearbeiten',
          message: 'Du kannst die Erschaffung wieder bearbeiten. Steigern und Spielen sind gesperrt, bis du sie erneut abschließt; Steigerungen und Spielstand bleiben erhalten.',
          onConfirm: () => {
            dispatch({ type: 'SET_CREATION_FINALIZED', payload: false });
            dispatch({ type: 'SET_MODE', payload: 'creation' });
            setConfirmDialog(null);
          },
        });
      } else {
        dispatch({ type: 'SET_MODE', payload: 'creation' });
      }
      return;
    }

    // targetMode is 'xp', 'play', 'combat', 'inventory' or 'begleiter'
    if (!state.creationFinalized) {
      erschaffungAbschliessen({ state, calc, ziel: targetMode, dispatch, frage: setConfirmDialog });
      return;
    }

    // Already finalized, switch directly
    dispatch({ type: 'SET_MODE', payload: targetMode });
  };

  const isAdvancementUnlocked = isCreationComplete || !!state.creationFinalized;

  return (
    <CharacterContext.Provider value={{ state, dispatch, calc }}>
      {/* Global Toast Notifications - always on top of modals & backdrops */}
      <Toaster
        position="top-right"
        // unter Kopfzeile und Reitern, damit beide sofort wieder erreichbar sind
        containerStyle={{
          zIndex: 99999,
          top: 156,
        }}
        toastOptions={{
          duration: 3500,
          style: {
            zIndex: 99999,
            background: 'var(--color-erhoeht)',
            color: 'var(--color-schrift)',
            border: '1px solid var(--color-gold)',
            fontWeight: '500',
            overflowWrap: 'anywhere',
          },
          success: {
            iconTheme: {
              primary: 'var(--color-gold)',
              secondary: 'var(--color-seite)',
            },
          },
          error: {
            iconTheme: {
              primary: 'var(--color-schaden)',
              secondary: 'var(--color-schrift)',
            },
          },
        }}
      >
        {/* Antippen schließt die Meldung */}
        {(t) => (
          <div onClick={() => toast.dismiss(t.id)} className="cursor-pointer">
            <ToastBar toast={t} />
          </div>
        )}
      </Toaster>

      <ReliktAbgleich />
      <PlaySessionProvider ohneProtokoll={!heldOffen}>
        <div className={`relative z-0 paper-bg rounded-knopf min-h-[90vh] flex flex-col ${heldOffen ? 'pb-20' : 'pb-2'} w-full`}>
          {/* Confirm Dialog */}
          {confirmDialog && (
            <ConfirmDialog
              title={confirmDialog.title}
              message={confirmDialog.message}
              onConfirm={confirmDialog.onConfirm}
              jaText={confirmDialog.jaText}
              onCancel={() => setConfirmDialog(null)}
            />
          )}

          {/* Freie EP beim Steigern stets im Blick; lässt Klicks durch und liegt unter den Dialogen */}
          {mode === 'xp' && heldOffen && (
            <div data-testid="ep-plakette" className="fixed bottom-3 left-1/2 -translate-x-1/2 pointer-events-none bg-erhoeht px-4 py-1.5 rounded-full shadow-2xl z-30 flex items-baseline gap-2 no-print border border-gold select-none whitespace-nowrap">
              <span className="text-xs text-gold font-bold">Verfügbar</span>
              <span className={`text-sm sm:text-base font-bold tabular-nums ${xpAvailable < 0 ? 'text-schrift' : 'text-schrift'}`}>{xpAvailable} EP</span>
            </div>
          )}

          {/* HEADER */}
          <div className="bg-flaeche text-schrift px-4 sm:px-6 pt-4 pb-3 relative z-10 no-print w-full">
            {/* mit der Weltkugel sind es vier Knöpfe: auf sehr schmalen Handys stehen sie unter dem Namen */}
            <div className={`flex items-center justify-between gap-3 lg:gap-4 ${mitKartograph ? 'max-[374px]:flex-wrap' : ''}`}>
              {/* 1. Branding */}
              <div className={mitKartograph ? 'min-w-0 max-[374px]:basis-full' : 'min-w-0'}>
                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-widest text-gold leading-none">
                  FOCUS
                </h1>
                <p className={`text-[11px] sm:text-xs text-leise tracking-wide leading-tight mt-1 hidden ${mitKartograph ? 'min-[560px]:block' : 'min-[360px]:block'}`}>
                  Freier Online Charaktereditor:<br />
                  Universum Splittermond v.{VERSION}
                </p>
              </div>

              {/* 2. Action Controls */}
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <Knopf art="sekundaer" onClick={() => setShowProfileModal(true)} title="Helden-Profile & Vorlagen" aria-label="Charaktere" className="text-xs sm:text-sm font-bold max-[429px]:w-11 max-[429px]:px-0">
                  <Users size={17} aria-hidden />
                  <span className="hidden min-[430px]:inline">Charaktere</span>
                </Knopf>

                {mitKartograph && (
                  <Knopf art={karteOffen ? 'primaer' : 'sekundaer'} nurSymbol onClick={() => zeigeDaneben(karteOffen ? null : 'kartograph')} aria-pressed={karteOffen} title={karteOffen ? 'Kartograph schließen' : 'Splittermond Kartograph'} aria-label="Splittermond Kartograph">
                    <Globe size={19} aria-hidden />
                  </Knopf>
                )}

                <Knopf art="sekundaer" nurSymbol onClick={() => setShowThemeModal(true)} title="Menü & Einstellungen" aria-label="Menü & Einstellungen">
                  <Settings size={19} />
                </Knopf>

                <HeaderUndoButton daneben={heldOffen ? null : brettOffen ? 'spielbrett' : 'kartograph'} />
              </div>
            </div>
          </div>

          {/* Profile Modal */}
          {showProfileModal && (
            <ProfileModal
              currentState={gespeichert}
              onClose={() => setShowProfileModal(false)}
              onSelectProfile={(profileId) => {
                const loaded = loadFromLocalStorage(profileId);
                if (loaded) {
                  dispatch({ type: 'LOAD_STATE', payload: loaded });
                }
              }}
            />
          )}

          {/* Settings Modal */}
          {showThemeModal && (
            <SettingsModal
              onClose={() => setShowThemeModal(false)}
            />
          )}

          {/* TABS */}
          {/* mit dem Spielbrett sind es sechs: am Handy zwei Zeilen zu je drei, nebeneinander passen sie nicht */}
          <div role="tablist" aria-label="Bereiche" className={`sticky top-0 z-30 ${mitSpielbrett ? 'grid grid-cols-3 sm:flex' : 'flex'} bg-flaeche border-b border-rahmen no-print w-full overflow-x-auto px-1 sm:px-4`}>
            <Reiter gewaehlt={heldOffen && (mode === 'creation' || mode === 'xp')} onClick={() => {
                zeigeDaneben(null);
                if (mode === 'creation' || mode === 'xp') return;
                if (state.creationFinalized) {
                  dispatch({ type: 'SET_MODE', payload: 'xp' });
                } else {
                  dispatch({ type: 'SET_MODE', payload: 'creation' });
                }
              }} className={REITER_KLASSE}>
              <span>Charakter</span>
            </Reiter>

            <Reiter gewaehlt={heldOffen && mode === 'play'} onClick={() => handleTabClick('play')} disabled={!isAdvancementUnlocked} title={!isAdvancementUnlocked ? 'Erst verfügbar wenn Erschaffung abgeschlossen' : ''} className={REITER_KLASSE}>
              <span>Spielen</span>
            </Reiter>

            <Reiter gewaehlt={heldOffen && mode === 'combat'} onClick={() => handleTabClick('combat')} disabled={!isAdvancementUnlocked} title={!isAdvancementUnlocked ? 'Erst verfügbar wenn Erschaffung abgeschlossen' : ''} className={REITER_KLASSE}>
              <span>Kampf &amp; {!mitSpielbrett && <br className="sm:hidden" />}Magie</span>
            </Reiter>

            <Reiter gewaehlt={heldOffen && mode === 'inventory'} onClick={() => handleTabClick('inventory')} disabled={!isAdvancementUnlocked} title={!isAdvancementUnlocked ? 'Erst verfügbar wenn Erschaffung abgeschlossen' : ''} className={REITER_KLASSE}>
              <span>Inventar</span>
            </Reiter>

            <Reiter gewaehlt={heldOffen && mode === 'begleiter'} onClick={() => handleTabClick('begleiter')} disabled={!isAdvancementUnlocked} title={!isAdvancementUnlocked ? 'Erst verfügbar wenn Erschaffung abgeschlossen' : ''} className={REITER_KLASSE}>
              <span>Begleiter</span>
            </Reiter>

            {mitSpielbrett && (
              <Reiter gewaehlt={brettOffen} onClick={() => zeigeDaneben('spielbrett')} className={REITER_KLASSE}>
                <span>Spielbrett</span>
              </Reiter>
            )}
          </div>

          {/* MAIN CONTENT */}
          <main>
          {brettOffen ? <Bereichsgrenze titel="Das Spielbrett"><SpielbrettView /></Bereichsgrenze> : karteOffen ? (
            <Bereichsgrenze titel="Der Kartograph">
            <React.Suspense fallback={<p className="m-0 p-6 text-center text-sm text-leise" role="status">Kartograph wird geladen …</p>}><KartographView /></React.Suspense>
            </Bereichsgrenze>
          ) : <>
            {(mode === 'creation' || mode === 'xp') && <CreationView />}
            {mode === 'play' && <PlayView />}
            {mode === 'combat' && <CombatMagicTab />}
            {mode === 'inventory' && <InventoryView />}
            {mode === 'begleiter' && <BegleiterView />}
          </>}
          </main>
        </div>
      </PlaySessionProvider>
    </CharacterContext.Provider>
  );
};

export default App;
