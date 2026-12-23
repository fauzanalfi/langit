"use client";

import { useSyncExternalStore } from "react";

export type WeatherIconStyle = "outline" | "color";

export const DEFAULT_WEATHER_ICON_STYLE: WeatherIconStyle = "outline";

const STORAGE_KEY = "langit.weatherIconStyle";

let cachedStyle: WeatherIconStyle | null = null;
let storageListenerAttached = false;
const listeners = new Set<() => void>();

export function normalizeWeatherIconStyle(raw: unknown): WeatherIconStyle {
  return raw === "color" ? "color" : "outline";
}

function readStyleFromStorage(): WeatherIconStyle {
  if (typeof window === "undefined") return DEFAULT_WEATHER_ICON_STYLE;
  try {
    return normalizeWeatherIconStyle(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_WEATHER_ICON_STYLE;
  }
}

function emitStyle() {
  for (const listener of listeners) {
    listener();
  }
}

function ensureStorageListener() {
  if (storageListenerAttached || typeof window === "undefined") return;
  storageListenerAttached = true;
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      cachedStyle = readStyleFromStorage();
      emitStyle();
    }
  });
}

function getSnapshot(): WeatherIconStyle {
  if (cachedStyle === null) {
    cachedStyle = readStyleFromStorage();
  }
  return cachedStyle;
}

function getServerSnapshot(): WeatherIconStyle {
  return DEFAULT_WEATHER_ICON_STYLE;
}

function subscribe(onStoreChange: () => void) {
  ensureStorageListener();
  listeners.add(onStoreChange);
  return () => {
    listeners.delete(onStoreChange);
  };
}

export function getWeatherIconStyle(): WeatherIconStyle {
  if (typeof window === "undefined") return DEFAULT_WEATHER_ICON_STYLE;
  return getSnapshot();
}

export function setWeatherIconStyle(style: WeatherIconStyle) {
  const next = normalizeWeatherIconStyle(style);
  cachedStyle = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Private mode or restricted storage; keep updated value in memory.
  }
  emitStyle();
}

export function useWeatherIconStyle(): WeatherIconStyle {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
