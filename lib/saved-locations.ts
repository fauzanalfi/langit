"use client";

import { useSyncExternalStore } from "react";
import type { Village } from "@/lib/types";

export type SavedLocation = Village & {
  label?: string;
  savedAt: number;
};

export const SAVED_LABEL_PRESETS = [
  "Rumah",
  "Kantor",
  "Orang Tua",
  "Kampus",
  "Liburan",
] as const;

export const MAX_SAVED_LOCATIONS = 6;

const STORAGE_KEY = "langit.savedLocations";
const EMPTY_SAVED: SavedLocation[] = [];

let cachedLocations: SavedLocation[] | null = null;
let storageListenerAttached = false;
const listeners = new Set<() => void>();

function normalizeSavedList(raw: unknown): SavedLocation[] {
  if (!Array.isArray(raw)) return EMPTY_SAVED;
  const seen = new Set<string>();
  const valid: SavedLocation[] = [];

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const candidate = item as Partial<SavedLocation>;
    if (
      typeof candidate.adm4 !== "string" ||
      typeof candidate.desa !== "string" ||
      typeof candidate.kecamatan !== "string" ||
      typeof candidate.kotkab !== "string" ||
      typeof candidate.provinsi !== "string" ||
      typeof candidate.lat !== "number" ||
      typeof candidate.lon !== "number"
    ) {
      continue;
    }
    if (seen.has(candidate.adm4)) continue;
    seen.add(candidate.adm4);
    valid.push({
      adm4: candidate.adm4,
      desa: candidate.desa,
      kecamatan: candidate.kecamatan,
      kotkab: candidate.kotkab,
      provinsi: candidate.provinsi,
      lat: candidate.lat,
      lon: candidate.lon,
      label:
        typeof candidate.label === "string" && candidate.label.trim().length > 0
          ? candidate.label.trim().slice(0, 24)
          : undefined,
      savedAt:
        typeof candidate.savedAt === "number" && Number.isFinite(candidate.savedAt)
          ? candidate.savedAt
          : Date.now(),
    });
    if (valid.length >= MAX_SAVED_LOCATIONS) break;
  }

  return valid;
}

function readFromStorage(): SavedLocation[] {
  if (typeof window === "undefined") return EMPTY_SAVED;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_SAVED;
    return normalizeSavedList(JSON.parse(raw));
  } catch {
    return EMPTY_SAVED;
  }
}

function writeToStorage(next: SavedLocation[]) {
  cachedLocations = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private mode or restricted storage; keep updated value in memory.
  }
  for (const listener of listeners) {
    listener();
  }
}

function ensureStorageListener() {
  if (storageListenerAttached || typeof window === "undefined") return;
  storageListenerAttached = true;
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      cachedLocations = readFromStorage();
      for (const listener of listeners) {
        listener();
      }
    }
  });
}

function getSnapshot(): SavedLocation[] {
  if (cachedLocations === null) {
    cachedLocations = readFromStorage();
  }
  return cachedLocations;
}

function getServerSnapshot(): SavedLocation[] {
  return EMPTY_SAVED;
}

function subscribe(onStoreChange: () => void) {
  ensureStorageListener();
  listeners.add(onStoreChange);
  return () => {
    listeners.delete(onStoreChange);
  };
}

export function getSavedLocations(): SavedLocation[] {
  if (typeof window === "undefined") return EMPTY_SAVED;
  return getSnapshot();
}

export function useSavedLocations(): SavedLocation[] {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function isLocationSaved(adm4: string): boolean {
  return getSavedLocations().some((loc) => loc.adm4 === adm4);
}

export function saveLocation(
  village: Village,
  label?: string,
): { saved: boolean; reason?: "limit" } {
  const current = getSnapshot();
  const cleanLabel = label?.trim().slice(0, 24) || undefined;
  const existingIndex = current.findIndex((item) => item.adm4 === village.adm4);

  if (existingIndex >= 0) {
    const next = [...current];
    next[existingIndex] = {
      ...next[existingIndex],
      ...village,
      label: cleanLabel ?? next[existingIndex].label,
    };
    writeToStorage(next);
    return { saved: true };
  }

  if (current.length >= MAX_SAVED_LOCATIONS) {
    return { saved: false, reason: "limit" };
  }

  const next: SavedLocation[] = [
    ...current,
    {
      adm4: village.adm4,
      desa: village.desa,
      kecamatan: village.kecamatan,
      kotkab: village.kotkab,
      provinsi: village.provinsi,
      lat: village.lat,
      lon: village.lon,
      label: cleanLabel,
      savedAt: Date.now(),
    },
  ];
  writeToStorage(next);
  return { saved: true };
}

export function updateSavedLocationLabel(adm4: string, label?: string) {
  const current = getSnapshot();
  const index = current.findIndex((item) => item.adm4 === adm4);
  if (index < 0) return;
  const cleanLabel = label?.trim().slice(0, 24) || undefined;
  const next = [...current];
  next[index] = {
    ...next[index],
    label: cleanLabel,
  };
  writeToStorage(next);
}

export function removeSavedLocation(adm4: string) {
  const current = getSnapshot();
  const next = current.filter((item) => item.adm4 !== adm4);
  if (next.length === current.length) return;
  writeToStorage(next);
}
