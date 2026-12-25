import { istLadefehler } from '../../app/Bereichsgrenze';
import { Dialog, Dialogfenster, Dialoghintergrund, Dialogkopf, Knopf, Reiter, useEscape } from '../../fundament';
import React, { useId, useState } from 'react';
import { User, Plus, Copy, Trash2, Check, Sparkles, X, Upload, Download, BookOpenText } from 'lucide-react';
import {
  getProfilesList,
  getActiveProfileId,
  setActiveProfileId,
  deleteProfile,
  neuesProfilSpeichern,
  istUnlesbar,
  rohdaten,
  loadFromLocalStorage,
  type CharacterProfileMeta,
} from '../../hooks/useLocalStorage';
import { archetypen, archetypZuCharakter, type ArchetypInfo } from '../../regelwerk/archetypen';
import { DEFAULT_STATE } from '../../hooks/useCharacterState';
import { mitRegelIds } from '../../regelwerk/bruecke';
import { generateId } from '../../utils/id';
import { validateCharacterImport } from '../../utils/importValidation';
import { referenceCharacterResources } from '../../utils/gameResourceManager';
import type { CharacterState } from '../../types';
import { toast } from 'react-hot-toast';
import { herunterladen } from '../../utils/herunterladen';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface ProfileModalProps {
  onClose: () => void;
  onSelectProfile: (profileId: string) => void;
  onApplyPreset?: (presetState: Record<string, unknown>) => void;
  currentState?: CharacterState;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ onClose, onSelectProfile, currentState }) => {
  const [profiles, setProfiles] = useState<CharacterProfileMeta[]>(() => {
    const list = getProfilesList();
    if (list.length === 0) {
      return [{ id: 'default', name: 'Standard Heldenprofil', race: 'Mensch', updatedAt: Date.now() }];
    }
    return list;
  });
  const [activeId, setActiveId] = useState<string>(() => getActiveProfileId());
  const [tab, setTab] = useState<'profiles' | 'presets'>('profiles');

  /** gespeicherter Charakter; unlesbar: melden, statt still den Grundzustand zu nehmen */
  const lesen = (id: string) => {
    const daten = loadFromLocalStorage(id);
    if (!daten) toast.error('Dieser Charakter lässt sich nicht lesen. Es wurde nichts geändert.');
    return daten;
  };

  const handleSwitchProfile = (id: string) => {
    if (id !== activeId && !lesen(id)) return;
    setActiveProfileId(id);
    setActiveId(id);
    onSelectProfile(id);
    toast.success('Profil gewechselt!');
    onClose();
  };

  const handleCreateNewProfile = () => {
    const newId = `char_${generateId()}`;
    const newState = { ...DEFAULT_STATE, name: 'Neuer Heldencharakter' };
    if (!neuesProfilSpeichern(newState as unknown as Record<string, unknown>, newId)) return;
    setActiveProfileId(newId);
    toast.success('Neuer Charakter erstellt!');
    onSelectProfile(newId);
    onClose();
  };

  const handleImportProfile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.json')) {
      toast.error(/\.grim$/i.test(file.name) ? 'Das ist ein Grimoire. Lade es im Menü unter „Regelpakete“.' : 'Ein Charakter steckt in einer Datei mit der Endung .json. Diese Datei hat eine andere Endung.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const raw = JSON.parse((ev.target?.result as string) || '{}');
        const uebersprungen: string[] = [];
        const validated = validateCharacterImport(raw, uebersprungen);
        const newId = `char_${generateId()}`;
        const rawState: Partial<CharacterState> = {
          ...DEFAULT_STATE,
          ...validated,
          inventory: validated.inventory ?? [],
          money: validated.money ?? { solare: 0, lunare: 5, telare: 0 },
          creationFinalized: validated.creationFinalized ?? true,
          playState: {
            ...DEFAULT_STATE.playState,
            ...(validated.playState ?? {}),
          },
          advancementLog: validated.advancementLog ?? [],
        };
        const completeState = referenceCharacterResources(rawState);
        if (!neuesProfilSpeichern(completeState as unknown as Record<string, unknown>, newId)) return;
        setActiveProfileId(newId);
        setActiveId(newId);
        const updated = getProfilesList();
        setProfiles(updated);
        onSelectProfile(newId);
        if (uebersprungen.length) {
          toast.error(`Charakter „${completeState.name || 'Neuer Held'}“ importiert, aber nicht vollständig. Nicht übernommen: ${uebersprungen.join('; ')}. Bewahre die Datei auf.`, { duration: 15000 });
        } else {
          toast.success(`Charakter „${completeState.name || 'Neuer Held'}“ importiert!`);
        }
      } catch (err) {
        console.warn('Import:', err);
        toast.error(`„${file.name}“ ist keine Charakterdatei. Es wurde nichts geändert.`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportProfile = (id: string, name: string) => {
    // If exporting the active profile, always prioritize in-memory state directly to avoid any latency
    const sourceData = (id === activeId && currentState) ? currentState : lesen(id);
    if (!sourceData) return;
    // der Rückgängig-Verlauf gehört nicht in die Datei
    const { advancementHistory: _verlauf, ...daten } = sourceData as Partial<CharacterState>;
    herunterladen(`${(name || 'Held').replace(/[^\p{L}\p{N}_-]+/gu, '_')}.json`, JSON.stringify(mitRegelIds(daten), null, 2));
    toast.success(`Charakter „${name}“ exportiert!`);
  };

  const handleGenerateProfilePDF = async (id: string) => {
    const sourceData = lesen(id);
    if (!sourceData) return;
    try {
      const { generatePdfForState } = await import('../export/PdfExport');
      await generatePdfForState(sourceData as unknown as CharacterState);
      toast.success(`PDF für „${(sourceData.name as string) || 'Held'}“ generiert!`);
    } catch (err) {
      console.error(err);
      toast.error(istLadefehler(err) ? 'Der PDF-Teil des Editors ist noch nicht geladen. Bitte die Seite mit Netz neu laden.' : 'Fehler beim Generieren des PDFs.');
    }
  };

  const handleCreateFromPreset = (preset: ArchetypInfo) => {
    const roh = archetypZuCharakter(preset.id);
    if (!roh) { toast.error('Archetyp nicht im geladenen Grundregelwerk'); return; }
    const newId = `char_${generateId()}`;
    const referenced = referenceCharacterResources(roh);
    // Archetypen nennen Stärken, Meisterschaften und Zauber beim Namen; beim Laden bekommen sie die IDs aus dem Paket
    const newState = mitRegelIds({
      ...referenced,
      creationFinalized: true,
      mode: 'play' as const,
    });
    if (!neuesProfilSpeichern(newState as unknown as Record<string, unknown>, newId)) return;
    setActiveProfileId(newId);
    toast.success(`Archetyp „${preset.name}“ geladen! Charaktererschaffung ist abgeschlossen.`);
    onSelectProfile(newId);
    onClose();
  };

  const handleDuplicateProfile = (id: string) => {
    const sourceData = lesen(id);
    if (!sourceData) return;
    const newId = `char_${generateId()}`;
    const duplicated = {
      ...sourceData,
      name: `${(sourceData.name as string) || 'Held'} (Kopie)`,
    };
    if (!neuesProfilSpeichern(duplicated, newId)) return;
    const updated = getProfilesList();
    setProfiles(updated);
    toast.success('Profil dupliziert!');
  };

  // Löschen ist endgültig: erst nachfragen
  const [zuLoeschen, setZuLoeschen] = useState<CharacterProfileMeta | null>(null);

  const handleDeleteProfile = (id: string) => {
    if (profiles.length <= 1) {
      toast.error('Das letzte Profil kann nicht gelöscht werden!');
      return;
    }
    // nach dem Löschen des aktiven Charakters geht es mit dem ersten lesbaren weiter
    const nextId = profiles.find((p) => p.id !== id && loadFromLocalStorage(p.id))?.id;
    if (activeId === id && !nextId) {
      toast.error('Kein anderer Charakter lässt sich lesen. Lege zuerst einen neuen an.');
      return;
    }
    deleteProfile(id);
    const updated = getProfilesList();
    setProfiles(updated);
    if (activeId === id && nextId) {
      setActiveProfileId(nextId);
      setActiveId(nextId);
      onSelectProfile(nextId);
    }
    toast.success('Profil gelöscht!');
  };

  const titelId = useId();
  useEscape(onClose);
  return (
    <>
    <Dialoghintergrund>
      <Dialogfenster role="dialog" aria-modal="true" aria-labelledby={titelId} id="profile-modal-dialog" breite="2xl">
        {/* Header */}
        <Dialogkopf titelId={titelId} symbol={<User size={22} />} titel="Charakter-Profile & Vorlagen" onSchliessen={onClose} />

        {/* Navigation Tabs */}
        <div role="tablist" className="flex border-b border-rahmen bg-seite">
          <Reiter gewaehlt={tab === 'profiles'} className="flex-1 py-3 text-sm uppercase tracking-wider" onClick={() => setTab('profiles')}>
            Charaktere ({profiles.length})
          </Reiter>
          <Reiter gewaehlt={tab === 'presets'} className="flex-1 py-3 text-sm uppercase tracking-wider" onClick={() => setTab('presets')}>
            <Sparkles size={16} /> Archetypen
          </Reiter>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-3 custom-scrollbar modal-body-scroll">
          {tab === 'profiles' && (
            <>
              <div className="flex flex-wrap justify-between items-center gap-2 mb-2">
                <p className="text-xs text-leise">
                  Verwalte mehrere Splittermond-Helden und wechsle jederzeit nahtlos zwischen ihnen.
                </p>
                <div className="flex items-center gap-2">
                  <label
                    className="bg-transparent hover:bg-erhoeht text-gold-hell text-[13px] font-bold px-[18px] min-h-11 rounded-knopf border border-gold flex items-center justify-center gap-2 cursor-pointer transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-gold-hell"
                    title="Charakter aus JSON-Datei importieren"
                  >
                    <input
                      type="file"
                      accept=".json"
                      onChange={handleImportProfile}
                      className="sr-only"
                    />
                    <Upload size={14} /> Charakter importieren
                  </label>
                  <Knopf art="primaer"
                    onClick={handleCreateNewProfile}
                    className="text-xs gap-1.5"
                  >
                    <Plus size={14} /> Neuer Charakter
                  </Knopf>
                </div>
              </div>

              {profiles.some((p) => istUnlesbar(p.id)) && (
                <div role="alert" className="p-3 rounded-knopf border border-schaden bg-schaden-grund text-schrift text-xs flex flex-wrap items-center gap-3">
                  <p className="flex-1 min-w-[200px]">Nicht lesbar: {profiles.filter((p) => istUnlesbar(p.id)).map((p) => p.name).join(', ')}. Die Daten liegen unverändert im Browser und lassen sich herunterladen.</p>
                  <Knopf onClick={() => herunterladen('FOCUS_Rohdaten.json', rohdaten())}><Download size={16} /> Rohdaten herunterladen</Knopf>
                </div>
              )}

              <div className="space-y-2">
                {profiles.map((p) => {
                  const isActive = p.id === activeId;
                  return (
                    <div
                      key={p.id}
                      className={`p-3 rounded-knopf border flex flex-wrap items-center justify-between gap-2 transition-all ${
                        isActive
                          ? 'bg-erhoeht text-schrift border-gold '
                          : 'bg-flaeche hover:bg-rahmen border-rahmen text-schrift'
                      }`}
                    >
                      <div className="flex items-center gap-3 cursor-pointer flex-1 min-w-[180px]" onClick={() => handleSwitchProfile(p.id)}>
                        <div
                          className={`w-9 h-9 shrink-0 rounded-full flex items-center justify-center font-bold text-sm border ${
                            isActive ? 'bg-gold text-seite border-rahmen' : 'bg-erhoeht text-schrift border-gold'
                          }`}
                        >
                          {p.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-base flex flex-wrap items-center gap-x-2 break-words">
                            {p.name}
                            {isActive && <span className="bg-gold text-seite text-[11px] font-extrabold px-2 py-0.5 rounded-full">Aktiv</span>}
                          </div>
                          <div className={`text-xs ${isActive ? 'text-schrift' : 'text-leise'}`}>
                            {p.race || 'Mensch'}{p.updatedAt > 0 && ` · zuletzt benutzt ${new Date(p.updatedAt).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })}`}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-1 ml-auto">
                        {!isActive && (
                          <Knopf art="primaer"
                            onClick={() => handleSwitchProfile(p.id)}
                            className="text-xs"
                            title="Zu diesem Profil wechseln" aria-label={`${p.name} laden`}
                          >
                            <Check size={14} /> Laden
                          </Knopf>
                        )}
                        <Knopf nurSymbol onClick={() => handleGenerateProfilePDF(p.id)} title="PDF-Charakterbogen generieren" aria-label={`PDF-Charakterbogen von ${p.name} generieren`}>
                          <BookOpenText size={16} />
                        </Knopf>
                        <Knopf nurSymbol onClick={() => handleExportProfile(p.id, p.name)} title="Charakter (JSON) exportieren" aria-label={`${p.name} als JSON exportieren`}>
                          <Download size={16} />
                        </Knopf>
                        <Knopf nurSymbol onClick={() => handleDuplicateProfile(p.id)} title="Duplizieren" aria-label={`${p.name} duplizieren`}>
                          <Copy size={16} />
                        </Knopf>
                        {profiles.length > 1 && (
                          <Knopf art="gefahr" nurSymbol onClick={() => setZuLoeschen(p)} title="Löschen" aria-label={`${p.name} löschen`}>
                            <Trash2 size={16} />
                          </Knopf>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'presets' && (
            <div className="space-y-4">
              <p className="text-xs text-leise">
                Die sieben Archetypen des Grundregelwerks (Anhang 3) als spielbereite Helden, mit allen Werten ihrer Charakterbögen:
              </p>
              {archetypen().length === 0 && (
                <p className="text-xs text-schrift" data-testid="archetypen-leer">Das Grundregelwerk ist noch nicht geladen.</p>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {archetypen().map((preset) => (
                  <div
                    key={preset.id}
                    data-testid={`archetyp-${preset.id}`}
                    className="p-4 rounded-karte border border-rahmen bg-flaeche transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="font-bold text-schrift flex justify-between items-start">
                        <div>
                          <div className="text-base leading-tight font-extrabold">{preset.name}</div>
                          <div className="text-xs text-gold font-bold">{preset.titel}</div>
                        </div>
                        <span className="text-xs font-semibold bg-seite text-schrift px-2 py-0.5 rounded-knopf shrink-0">
                          {preset.rasse}
                        </span>
                      </div>
                      <div className="mt-2 text-[11px] text-leise space-y-1 bg-erhoeht p-2 rounded-knopf border border-rahmen">
                        <div><strong>Ausbildung:</strong> {preset.ausbildung}</div>
                        <div><strong>Attribute:</strong> {Object.entries(preset.attribute).map(([k, v]) => `${k === 'STA' ? 'STÄ' : k} ${v}`).join(', ')}</div>
                        <div><strong>Kultur & Mond:</strong> {preset.kulturkunde} ({preset.mondzeichen})</div>
                        <div><strong>Quelle:</strong> GRW S. {preset.seiten.join(', ')}</div>
                        {preset.abweichungen.map((t, i) => (
                          <div key={i} className="italic">{t}</div>
                        ))}
                        {preset.bogenHinweise.length > 0 && (
                          <div data-testid="bogen-hinweise">
                            <strong>Abweichung des Bogens:</strong> {preset.bogenHinweise.map((h) => h.replace(/\.\s*$/, '')).join('; ')}. Der Editor rechnet nach den Regeln.
                          </div>
                        )}
                      </div>
                    </div>
                    <Knopf
                      onClick={() => handleCreateFromPreset(preset)}
                      className="mt-3 w-full text-xs gap-1"
                    >
                      <Sparkles size={14} className="text-gold" /> Als neuen Helden laden
                    </Knopf>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-seite border-t border-rahmen flex justify-end no-print">
          <Knopf
            onClick={onClose}
            className="text-xs"
          >
            Schließen
          </Knopf>
        </div>
      </Dialogfenster>
    </Dialoghintergrund>
    {zuLoeschen && (
      <ConfirmDialog
        title="Charakter löschen?"
        jaText="Löschen"
        message={`„${zuLoeschen.name}“ wird endgültig aus diesem Browser gelöscht. Exportiere den Charakter vorher, wenn du ihn behalten möchtest.`}
        onConfirm={() => { handleDeleteProfile(zuLoeschen.id); setZuLoeschen(null); }}
        onCancel={() => setZuLoeschen(null)}
      />
    )}
    </>
  );
};
