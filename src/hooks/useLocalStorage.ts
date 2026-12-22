import { useState } from 'react';
import { toast } from 'react-hot-toast';

const STORAGE_VERSION = 'splittermond_char_v95';
const PROFILES_INDEX_KEY = 'splittermond_profiles_v1';
const ACTIVE_PROFILE_KEY = 'splittermond_active_profile_id';
const LEGACY_V94 = 'splittermond_char_v94';
const LEGACY_V93 = 'splittermond_char_v93';

export interface CharacterProfileMeta {
  id: string;
  name: string;
  race: string;
  updatedAt: number;
}

/**
 * Gets all stored character profiles metadata.
 */
export function getProfilesList(): CharacterProfileMeta[] {
  try {
    const raw = localStorage.getItem(PROFILES_INDEX_KEY);
    if (raw) {
      return JSON.parse(raw) as CharacterProfileMeta[];
    }
  } catch {
    // ignore
  }
  return [];
}

/**
 * Saves profiles list index to localStorage.
 */
export function saveProfilesList(list: CharacterProfileMeta[]): boolean {
  try {
    localStorage.setItem(PROFILES_INDEX_KEY, JSON.stringify(list));
    return true;
  } catch (err) {
    toast.error('Speicherfehler: Der lokale Browserspeicher ist nicht beschreibbar.', { id: 'storage_err' });
    return false;
  }
}

/**
 * Aktiver Charakter DIESES Tabs. localStorage gilt für alle Tabs; ein Wechsel in einem anderen Tab darf nicht umlenken,
 * wohin dieser Tab speichert. sessionStorage hält die Wahl über das Neuladen des Tabs.
 */
let tabProfil: string | null = null;

function tabProfilErmitteln(): string {
  const allgemein = localStorage.getItem(ACTIVE_PROFILE_KEY) || 'default';
  try {
    const ausTab = sessionStorage.getItem(ACTIVE_PROFILE_KEY);
    // inzwischen gelöschte Charaktere nicht wieder anlegen
    if (ausTab && localStorage.getItem(getStorageKeyForProfile(ausTab)) !== null) return ausTab;
  } catch {
    // ohne sessionStorage gilt die allgemeine Wahl
  }
  return allgemein;
}

/**
 * Gets currently active profile ID or 'default' (fest für diesen Tab, bis er selbst wechselt).
 */
export function getActiveProfileId(): string {
  if (tabProfil !== null) return tabProfil;
  try {
    setActiveProfileId(tabProfilErmitteln());
  } catch {
    tabProfil = 'default';
  }
  return tabProfil ?? 'default';
}

/**
 * Sets active profile ID: für diesen Tab und als Vorgabe für neu geöffnete Tabs.
 */
export function setActiveProfileId(id: string): void {
  tabProfil = id;
  try {
    sessionStorage.setItem(ACTIVE_PROFILE_KEY, id);
  } catch {
    // ignore
  }
  try {
    localStorage.setItem(ACTIVE_PROFILE_KEY, id);
  } catch {
    // ignore
  }
}

/** Schlüssel im Browserspeicher, unter dem dieser Tab seinen Charakter sichert */
export function speicherSchluessel(): string {
  return getStorageKeyForProfile();
}

function getStorageKeyForProfile(profileId: string = getActiveProfileId()): string {
  return profileId === 'default' ? STORAGE_VERSION : `${STORAGE_VERSION}_${profileId}`;
}

/**
 * Saves the full character state object to localStorage for active or specified profile.
 * false: nicht (vollständig) gespeichert; der Nutzer hat dann schon eine Fehlermeldung.
 */
export function saveToLocalStorage(state: Record<string, unknown>, profileId?: string): boolean {
  try {
    const activeId = profileId ?? getActiveProfileId();
    const key = getStorageKeyForProfile(activeId);
    localStorage.setItem(key, JSON.stringify(state));

    // Also update profile meta index
    const list = getProfilesList();
    const charName = (state.name as string) || 'Unbenannter Held';
    const charRace = (state.race as string) || 'Mensch';
    const existingIdx = list.findIndex((p) => p.id === activeId);
    
    if (existingIdx !== -1) {
      list[existingIdx] = {
        id: activeId,
        name: charName,
        race: charRace,
        updatedAt: Date.now(),
      };
    } else {
      list.push({
        id: activeId,
        name: charName,
        race: charRace,
        updatedAt: Date.now(),
      });
    }
    return saveProfilesList(list);
  } catch (err) {
    toast.error('Speicherfehler: Der Charakter konnte nicht im Browserspeicher gesichert werden (Speicher voll oder blockiert).', { id: 'storage_save_err' });
    return false;
  }
}

/** Legt einen neuen Charakter an; bei Misserfolg bleibt nichts Halbes zurück */
export function neuesProfilSpeichern(state: Record<string, unknown>, id: string): boolean {
  if (saveToLocalStorage(state, id)) return true;
  try { localStorage.removeItem(getStorageKeyForProfile(id)); } catch { /* ignore */ }
  return false;
}

/** Gibt es unter dieser ID gespeicherte Daten, die sich nicht lesen lassen? */
export function istUnlesbar(profileId: string = getActiveProfileId()): boolean {
  try {
    return !!localStorage.getItem(getStorageKeyForProfile(profileId)) && loadFromLocalStorage(profileId) === null;
  } catch {
    return false;
  }
}

/** Alles, was der Editor im Browserspeicher abgelegt hat, unverändert als Text (zum Herunterladen, wenn nichts anderes mehr geht) */
export function rohdaten(): string {
  const alles: Record<string, string | null> = {};
  for (const k of Object.keys(localStorage)) if (k.startsWith('splittermond_')) alles[k] = localStorage.getItem(k);
  return JSON.stringify(alles, null, 2);
}

function fixV93AttrIncrements(data: Record<string, unknown>): Record<string, unknown> {
  const increments = data.attrIncrements as Record<string, number> | undefined;
  if (!increments || typeof increments !== 'object') return data;
  const fixed: Record<string, number> = {};
  for (const key of Object.keys(increments)) {
    fixed[key] = Math.max(0, (Number(increments[key]) || 0) - 1);
  }
  return { ...data, attrIncrements: fixed };
}

/**
 * Loads the full character state from localStorage for active or specified profile.
 */
export function loadFromLocalStorage(profileId?: string): Record<string, unknown> | null {
  try {
    const activeId = profileId ?? getActiveProfileId();
    const key = getStorageKeyForProfile(activeId);
    const current = localStorage.getItem(key);
    if (current) {
      const x: unknown = JSON.parse(current);
      return x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : null;
    }

    if (activeId === 'default') {
      // Migrate from legacy keys
      const legacy =
        localStorage.getItem(LEGACY_V94) ?? localStorage.getItem(LEGACY_V93);
      if (legacy) {
        const parsed = JSON.parse(legacy) as Record<string, unknown>;
        const migrated = fixV93AttrIncrements(parsed);
        localStorage.setItem(STORAGE_VERSION, JSON.stringify(migrated));
        localStorage.removeItem(LEGACY_V94);
        localStorage.removeItem(LEGACY_V93);
        return migrated;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export function deleteProfile(id: string): void {
  try {
    const key = getStorageKeyForProfile(id);
    localStorage.removeItem(key);
    const list = getProfilesList().filter((p) => p.id !== id);
    saveProfilesList(list);
    if (getActiveProfileId() === id) {
      setActiveProfileId('default');
    }
  } catch {
    // ignore
  }
}

export function clearLocalStorage(): void {
  const activeId = getActiveProfileId();
  deleteProfile(activeId);
}
