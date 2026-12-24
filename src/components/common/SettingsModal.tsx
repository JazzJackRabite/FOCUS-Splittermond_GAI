import { VERSION } from '../../version';
import { Dialog, Dialogfenster, Dialoghintergrund, Dialogkopf, Knopf, Reiter, useEscape } from '../../fundament';
import { setzeHausregeln, useHausregeln } from '../../fundament/hausregeln';
import { EXPERIMENTE, setzeExperiment, setzeExperimente, useExperimente } from '../../fundament/experimente';
import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Settings,
  Sliders,
  Info,
  ShieldCheck,
  BookOpen,
} from 'lucide-react';
import { RegelpaketeTab } from './RegelpaketeTab';
import { SystemanpassungenWahl } from './SystemanpassungenWahl';

interface SettingsModalProps {
  onClose: () => void;
}

type SettingsTab = 'general' | 'regelpakete' | 'info';

export const SettingsModal: React.FC<SettingsModalProps> = ({
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const hausregeln = useHausregeln();
  const experimente = useExperimente();
  // die Liste erscheint am unteren Rand des Fensters: nach dem Einschalten ins Blickfeld holen
  const liste = useRef<HTMLUListElement>(null);
  const geradeAn = useRef(false);
  useEffect(() => { if (geradeAn.current && experimente.an) liste.current?.scrollIntoView?.({ block: 'nearest' }); geradeAn.current = false; }, [experimente.an]);

  useEscape(onClose);

  return (
    <Dialoghintergrund
      onClick={onClose}
    >
      <Dialogfenster breite="2xl" className="p-4 sm:p-6"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
      >
        {/* Header with Title, Mode Switch Button without text, and Close Button */}
        <Dialogkopf titelId="settings-modal-title" symbol={<Settings size={22} />} titel="Einstellungen" untertitel="Datenspeicherung, Regelpakete und Informationen zur App." onSchliessen={onClose} />

        {/* Tab Navigation */}
        <div role="tablist" className="flex border-b border-rahmen mb-4 gap-1 shrink-0 overflow-x-auto custom-scrollbar">
          <Reiter gewaehlt={activeTab === 'general'} className="shrink-0 whitespace-nowrap px-3 sm:px-4 text-xs sm:text-sm" onClick={() => setActiveTab('general')}>
            <Sliders size={16} className="max-sm:hidden" />
            <span>Allgemein</span>
          </Reiter>

          <Reiter gewaehlt={activeTab === 'regelpakete'} className="shrink-0 whitespace-nowrap px-3 sm:px-4 text-xs sm:text-sm" onClick={() => setActiveTab('regelpakete')}>
            <BookOpen size={16} className="max-sm:hidden" />
            <span>Regelpakete</span>
          </Reiter>

          

          <Reiter gewaehlt={activeTab === 'info'} className="shrink-0 whitespace-nowrap px-3 sm:px-4 text-xs sm:text-sm" onClick={() => setActiveTab('info')}>
            <Info size={16} className="max-sm:hidden" />
            <span>Info</span>
          </Reiter>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* Tab 1: Allgemein */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'general' && (
          <div className="overflow-y-auto space-y-4 pr-1.5 flex-1 custom-scrollbar modal-body-scroll">
            <div className="bg-flaeche p-4 rounded-karte border border-rahmen">
              <h3 className="font-bold text-sm text-gold-hell mb-1">
                Lokale Datenspeicherung
              </h3>
              <p className="text-xs text-leise leading-relaxed">
                Deine Helden und Charakterzustände werden automatisch im lokalen Browser-Speicher gesichert.
                Hochgeladene Regelpakete bleiben ebenfalls nur in diesem Browser (Reiter <strong>Regelpakete</strong>).
              </p>
            </div>
            <div className="bg-erhoeht p-4 rounded-karte border border-rahmen">
              <label className="flex items-start gap-3 cursor-pointer min-h-11">
                <input
                  type="checkbox"
                  className="mt-1 h-5 w-5 accent-gold cursor-pointer"
                  checked={hausregeln}
                  onChange={(e) => setzeHausregeln(e.target.checked)}
                />
                <span>
                  <span className="block font-bold text-sm text-schrift">Hausregeln erlauben</span>
                  <span className="block text-xs text-leise leading-relaxed">
                    Aus: Der Editor sperrt Eingaben, die gegen die Regeln verstoßen (zu wenig Erfahrungspunkte, Grenzen
                    des Heldengrads, nicht erfüllte Voraussetzungen). An: Solche Eingaben sind möglich; der Editor
                    zeigt nur eine Warnung.
                  </span>
                </span>
              </label>
            </div>
            <SystemanpassungenWahl />
            <div className="bg-erhoeht p-4 rounded-karte border border-rahmen">
              <label className="flex items-start gap-3 cursor-pointer min-h-11">
                <input
                  type="checkbox"
                  className="mt-1 h-5 w-5 accent-gold cursor-pointer shrink-0"
                  checked={experimente.an}
                  onChange={(e) => { geradeAn.current = e.target.checked; setzeExperimente(e.target.checked); }}
                />
                <span>
                  <span className="block font-bold text-sm text-schrift">Experimentelle Inhalte aktivieren</span>
                  <span className="block text-xs text-leise leading-relaxed">
                    Neue Funktionen ausprobieren, bevor sie fertig sind. Sie können Fehler haben und sich jederzeit ändern
                    oder wieder verschwinden. Deine Helden bleiben davon unberührt.
                  </span>
                </span>
              </label>
              {experimente.an && (
                <ul ref={liste} className="m-0 mt-3 p-0 pt-3 border-t border-rahmen list-none flex flex-col gap-2 scroll-mb-8" aria-label="Experimente">
                  {EXPERIMENTE.map((x) => (
                    <li key={x.id}>
                      <label className="flex items-start gap-3 cursor-pointer min-h-11 sm:pl-8">
                        <input
                          type="checkbox"
                          className="mt-1 h-5 w-5 accent-gold cursor-pointer shrink-0"
                          checked={experimente.aktiv.includes(x.id)}
                          onChange={(e) => setzeExperiment(x.id, e.target.checked)}
                        />
                        <span>
                          <span className="block font-bold text-sm text-schrift">{x.name}</span>
                          <span className="block text-xs text-leise leading-relaxed">{x.beschreibung}</span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {activeTab === 'regelpakete' && <RegelpaketeTab />}

        {/* ------------------------------------------------------------- */}
        {/* Tab 3: Info */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'info' && (
          <div className="overflow-y-auto space-y-4 pr-1.5 flex-1 custom-scrollbar modal-body-scroll">
            <div className="p-6 rounded-karte border border-dashed border-gold bg-flaeche text-center py-8">
              <div className="mx-auto w-12 h-12 rounded-full bg-flaeche flex items-center justify-center text-schrift mb-3">
                <ShieldCheck size={24} />
              </div>
              <h3 className="font-bold text-base text-gold-hell mb-1">
                Splittermond Charaktergenerator
              </h3>
              <p className="text-xs sm:text-sm text-leise max-w-md mx-auto mb-3">
                Inoffizielles Fanprojekt auf Grundlage des Splittermond-Grundregelwerks (Uhrwerk Verlag), mit Unterstützung für Zauber, Meisterschaften, Steigerung, Gesundheit/Fokus-Verwaltung und Würfelproben.
              </p>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-erhoeht border border-rahmen text-xs text-schrift font-bold">
                Version {VERSION} · Modulares Regelsystem
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between pt-3 mt-3 border-t border-gold shrink-0">
          <span />
          <Knopf
            onClick={onClose}
            className="text-xs sm:text-sm"
          >
            Fertig
          </Knopf>
        </div>

      </Dialogfenster>
    </Dialoghintergrund>
  );
};
