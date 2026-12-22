"use client";

import { useSyncExternalStore } from "react";

export type ComparisonDisplayMode = "inline" | "compact";

export const DEFAULT_COMPARISON_DISPLAY_MODE: ComparisonDisplayMode = "inline";

const STORAGE_KEY = "langit.comparisonDisplayMode";

let cachedMode: ComparisonDisplayMode | null = null;
let storageListenerAttached = false;
const listeners = new Set<() => void>();

function normalizeMode(raw: unknown): ComparisonDisplayMode {
  return raw === "compact" ? "compact" : "inline";
}

function readModeFromStorage(): ComparisonDisplayMode {
  if (typeof window === "undefined") return DEFAULT_COMPARISON_DISPLAY_MODE;
  try {
    return normalizeMode(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_COMPARISON_DISPLAY_MODE;
  }
}

function emitMode() {
  for (const listener of listeners) {
    listener();
  }
}

function ensureStorageListener() {
  if (storageListenerAttached || typeof window === "undefined") return;
  storageListenerAttached = true;
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      cachedMode = readModeFromStorage();
      emitMode();
    }
  });
}

function getSnapshot(): ComparisonDisplayMode {
  if (cachedMode === null) {
    cachedMode = readModeFromStorage();
  }
  return cachedMode;
}

function getServerSnapshot(): ComparisonDisplayMode {
  return DEFAULT_COMPARISON_DISPLAY_MODE;
}

function subscribe(onStoreChange: () => void) {
  ensureStorageListener();
  listeners.add(onStoreChange);
  return () => {
    listeners.delete(onStoreChange);
  };
}

export function getComparisonDisplayMode(): ComparisonDisplayMode {
  if (typeof window === "undefined") return DEFAULT_COMPARISON_DISPLAY_MODE;
  return getSnapshot();
}

export function setComparisonDisplayMode(mode: ComparisonDisplayMode) {
  const next = normalizeMode(mode);
  cachedMode = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Private mode or restricted storage; keep updated value in memory.
  }
  emitMode();
}

export function useComparisonDisplayMode(): ComparisonDisplayMode {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
