"use client";

import { useSyncExternalStore } from "react";
import type { ForecastSlot } from "@/lib/types";
import {
  bmkgRainTier,
  type RainTier,
  type SlotComparison,
} from "@/lib/weather-comparison";
import { weatherMood, type WeatherMood } from "@/lib/weather-theme";

export type ConfirmationVerdict = "match" | "mismatch";

export type ActualWeatherCondition =
  | "clear"
  | "partly"
  | "cloudy"
  | "fog"
  | "light_rain"
  | "heavy_rain"
  | "storm";

export type ActualTempFeel = "cooler" | "accurate" | "warmer";

export type WeatherConfirmation = {
  id: string;
  adm4: string;
  desa: string;
  kotkab: string;
  slotDatetime: string;
  localDatetime: string;
  confirmedAt: number;
  verdict: ConfirmationVerdict;
  actualCondition: ActualWeatherCondition | null;
  actualTempFeel: ActualTempFeel | null;
  bmkg: {
    weather: number;
    weatherDesc: string;
    mood: WeatherMood;
    rainTier: RainTier;
    temperature: number;
    humidity: number;
    cloudCover: number;
  };
  external: {
    weatherCode: number;
    weatherDesc: string;
    mood: WeatherMood;
    rainTier: RainTier;
    temperature: number;
    precipitationProbability: number | null;
    predictsRain: boolean;
  } | null;
};

export type PreferredSource = "bmkg" | "open-meteo" | "tie" | null;
export type RainBias = "underpredicts_rain" | "overpredicts_rain" | "balanced" | null;
export type TempFeelBias = "warmer" | "cooler" | "balanced" | null;

export type LocationCalibrationSummary = {
  adm4: string;
  total: number;
  matches: number;
  mismatches: number;
  bmkgMatchRate: number | null;
  comparedCount: number;
  bmkgRainAccuracy: number | null;
  externalRainAccuracy: number | null;
  bmkgConditionScore: number | null;
  externalConditionScore: number | null;
  preferredSource: PreferredSource;
  rainEvaluatedCount: number;
  missedRainCount: number;
  falseRainCount: number;
  rainBias: RainBias;
  tempFeelCount: number;
  warmerCount: number;
  coolerCount: number;
  tempFeelBias: TempFeelBias;
  isCalibrationActive: boolean;
  insights: string[];
};

export type ActualWeatherOption = {
  value: ActualWeatherCondition;
  label: string;
  shortLabel: string;
  mood: WeatherMood;
  rainTier: RainTier;
};

export const ACTUAL_WEATHER_OPTIONS: readonly ActualWeatherOption[] = [
  {
    value: "clear",
    label: "Cerah",
    shortLabel: "Cerah",
    mood: "clear",
    rainTier: "none",
  },
  {
    value: "partly",
    label: "Cerah Berawan",
    shortLabel: "Cerah berawan",
    mood: "partly",
    rainTier: "none",
  },
  {
    value: "cloudy",
    label: "Berawan",
    shortLabel: "Berawan",
    mood: "cloudy",
    rainTier: "none",
  },
  {
    value: "fog",
    label: "Berkabut",
    shortLabel: "Berkabut",
    mood: "fog",
    rainTier: "none",
  },
  {
    value: "light_rain",
    label: "Gerimis / Hujan Ringan",
    shortLabel: "Hujan ringan",
    mood: "rain",
    rainTier: "light",
  },
  {
    value: "heavy_rain",
    label: "Hujan Sedang / Lebat",
    shortLabel: "Hujan lebat",
    mood: "rain",
    rainTier: "heavy",
  },
  {
    value: "storm",
    label: "Hujan Petir / Badai",
    shortLabel: "Petir/badai",
    mood: "storm",
    rainTier: "storm",
  },
] as const;

export const ACTUAL_TEMP_FEEL_OPTIONS: ReadonlyArray<{
  value: ActualTempFeel;
  label: string;
}> = [
  { value: "cooler", label: "Lebih dingin" },
  { value: "accurate", label: "Suhu pas" },
  { value: "warmer", label: "Lebih panas" },
] as const;

export const CONFIRMATIONS_STORAGE_KEY = "langit.weatherConfirmations";
export const CALIBRATION_PREF_STORAGE_KEY = "langit.useConfirmationCalibration";
export const MAX_WEATHER_CONFIRMATIONS = 200;
export const MIN_CALIBRATION_SAMPLES = 3;

const EMPTY_CONFIRMATIONS: WeatherConfirmation[] = [];
const VALID_MOODS = new Set<WeatherMood>(["clear", "partly", "cloudy", "fog", "rain", "storm"]);
const VALID_RAIN_TIERS = new Set<RainTier>(["none", "light", "moderate", "heavy", "storm"]);
const VALID_CONDITIONS = new Set<ActualWeatherCondition>(
  ACTUAL_WEATHER_OPTIONS.map((option) => option.value),
);
const VALID_TEMP_FEELS = new Set<ActualTempFeel>(["cooler", "accurate", "warmer"]);

const OPTION_BY_VALUE = new Map<ActualWeatherCondition, ActualWeatherOption>(
  ACTUAL_WEATHER_OPTIONS.map((option) => [option.value, option]),
);

let cachedConfirmations: WeatherConfirmation[] | null = null;
let cachedCalibrationEnabled: boolean | null = null;
let storageListenerAttached = false;
const confirmationListeners = new Set<() => void>();
const calibrationListeners = new Set<() => void>();

export function confirmationId(adm4: string, slotDatetime: string): string {
  return `${adm4}|${slotDatetime}`;
}

export function conditionFromBmkgCode(code: number): ActualWeatherCondition {
  const tier = bmkgRainTier(code);
  if (tier === "storm") return "storm";
  if (tier === "heavy" || tier === "moderate") return "heavy_rain";
  if (tier === "light") return "light_rain";
  const mood = weatherMood(code);
  if (mood === "fog") return "fog";
  if (mood === "cloudy") return "cloudy";
  if (mood === "partly") return "partly";
  return "clear";
}

export function actualConditionInfo(cond: ActualWeatherCondition): ActualWeatherOption {
  return OPTION_BY_VALUE.get(cond) ?? ACTUAL_WEATHER_OPTIONS[2];
}

export function actualConditionIsRain(cond: ActualWeatherCondition | null): boolean | null {
  if (cond === null) return null;
  return actualConditionInfo(cond).rainTier !== "none";
}

export function actualTempFeelLabel(feel: ActualTempFeel): string {
  if (feel === "cooler") return "Lebih dingin";
  if (feel === "warmer") return "Lebih panas";
  return "Suhu pas";
}

export function conditionSimilarity(
  predictedMood: WeatherMood,
  predictedRainTier: RainTier,
  actual: ActualWeatherCondition,
): number {
  const actualInfo = actualConditionInfo(actual);
  const predictedIsRain = predictedRainTier !== "none";
  const actualIsRain = actualInfo.rainTier !== "none";

  if (predictedIsRain !== actualIsRain) return 0;

  if (predictedIsRain) {
    const normalizedPredicted = predictedRainTier === "moderate" ? "heavy" : predictedRainTier;
    const normalizedActual = actualInfo.rainTier === "moderate" ? "heavy" : actualInfo.rainTier;
    return normalizedPredicted === normalizedActual ? 1 : 0.75;
  }

  if (predictedMood === actualInfo.mood) return 1;
  const adjacent =
    (predictedMood === "clear" && actualInfo.mood === "partly") ||
    (predictedMood === "partly" && actualInfo.mood === "clear") ||
    (predictedMood === "partly" && actualInfo.mood === "cloudy") ||
    (predictedMood === "cloudy" && actualInfo.mood === "partly");
  if (adjacent) return 0.65;
  return 0.25;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function normalizeExternalSnapshot(raw: unknown): WeatherConfirmation["external"] {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Record<string, unknown>;
  if (
    !isFiniteNumber(candidate.weatherCode) ||
    typeof candidate.weatherDesc !== "string" ||
    !VALID_MOODS.has(candidate.mood as WeatherMood) ||
    !VALID_RAIN_TIERS.has(candidate.rainTier as RainTier) ||
    !isFiniteNumber(candidate.temperature) ||
    typeof candidate.predictsRain !== "boolean"
  ) {
    return null;
  }
  const prob = candidate.precipitationProbability;
  if (prob !== null && !isFiniteNumber(prob)) return null;

  return {
    weatherCode: candidate.weatherCode,
    weatherDesc: candidate.weatherDesc,
    mood: candidate.mood as WeatherMood,
    rainTier: candidate.rainTier as RainTier,
    temperature: candidate.temperature,
    precipitationProbability: prob,
    predictsRain: candidate.predictsRain,
  };
}

export function normalizeConfirmations(raw: unknown): WeatherConfirmation[] {
  if (!Array.isArray(raw)) return EMPTY_CONFIRMATIONS;

  const byId = new Map<string, WeatherConfirmation>();

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const candidate = item as Record<string, unknown>;
    if (
      typeof candidate.adm4 !== "string" ||
      !candidate.adm4.trim() ||
      typeof candidate.desa !== "string" ||
      typeof candidate.kotkab !== "string" ||
      typeof candidate.slotDatetime !== "string" ||
      !candidate.slotDatetime.trim() ||
      typeof candidate.localDatetime !== "string" ||
      !isFiniteNumber(candidate.confirmedAt) ||
      (candidate.verdict !== "match" && candidate.verdict !== "mismatch")
    ) {
      continue;
    }

    const bmkgRaw = candidate.bmkg;
    if (!bmkgRaw || typeof bmkgRaw !== "object") continue;
    const bmkg = bmkgRaw as Record<string, unknown>;
    if (
      !isFiniteNumber(bmkg.weather) ||
      typeof bmkg.weatherDesc !== "string" ||
      !VALID_MOODS.has(bmkg.mood as WeatherMood) ||
      !VALID_RAIN_TIERS.has(bmkg.rainTier as RainTier) ||
      !isFiniteNumber(bmkg.temperature) ||
      !isFiniteNumber(bmkg.humidity) ||
      !isFiniteNumber(bmkg.cloudCover)
    ) {
      continue;
    }

    const actualCondition = VALID_CONDITIONS.has(candidate.actualCondition as ActualWeatherCondition)
      ? (candidate.actualCondition as ActualWeatherCondition)
      : null;
    const actualTempFeel = VALID_TEMP_FEELS.has(candidate.actualTempFeel as ActualTempFeel)
      ? (candidate.actualTempFeel as ActualTempFeel)
      : null;

    const id = confirmationId(candidate.adm4, candidate.slotDatetime);
    const normalized: WeatherConfirmation = {
      id,
      adm4: candidate.adm4,
      desa: candidate.desa,
      kotkab: candidate.kotkab,
      slotDatetime: candidate.slotDatetime,
      localDatetime: candidate.localDatetime,
      confirmedAt: candidate.confirmedAt,
      verdict: candidate.verdict,
      actualCondition,
      actualTempFeel,
      bmkg: {
        weather: bmkg.weather,
        weatherDesc: bmkg.weatherDesc,
        mood: bmkg.mood as WeatherMood,
        rainTier: bmkg.rainTier as RainTier,
        temperature: bmkg.temperature,
        humidity: bmkg.humidity,
        cloudCover: bmkg.cloudCover,
      },
      external: normalizeExternalSnapshot(candidate.external),
    };

    const existing = byId.get(id);
    if (!existing || normalized.confirmedAt >= existing.confirmedAt) {
      byId.set(id, normalized);
    }
  }

  const sorted = Array.from(byId.values())
    .sort((a, b) => b.confirmedAt - a.confirmedAt)
    .slice(0, MAX_WEATHER_CONFIRMATIONS);

  return sorted.length === 0 ? EMPTY_CONFIRMATIONS : sorted;
}

export function normalizeCalibrationEnabled(raw: unknown): boolean {
  return raw !== "false";
}

export function findSlotConfirmation(
  confirmations: ReadonlyArray<WeatherConfirmation>,
  adm4: string,
  slotDatetime: string,
): WeatherConfirmation | null {
  const id = confirmationId(adm4, slotDatetime);
  return confirmations.find((item) => item.id === id) ?? null;
}

export function summarizeLocationCalibration(
  confirmations: ReadonlyArray<WeatherConfirmation>,
  adm4: string,
): LocationCalibrationSummary {
  const records = confirmations.filter((item) => item.adm4 === adm4);
  const total = records.length;
  let matches = 0;
  let mismatches = 0;

  let comparedCount = 0;
  let bmkgRainHits = 0;
  let externalRainHits = 0;
  let bmkgCondSum = 0;
  let externalCondSum = 0;

  let rainEvaluatedCount = 0;
  let missedRainCount = 0;
  let falseRainCount = 0;

  let tempFeelCount = 0;
  let warmerCount = 0;
  let coolerCount = 0;

  for (const record of records) {
    if (record.verdict === "match") {
      matches += 1;
    } else {
      mismatches += 1;
    }

    const resolvedActual: ActualWeatherCondition | null =
      record.verdict === "match"
        ? (record.actualCondition ?? conditionFromBmkgCode(record.bmkg.weather))
        : record.actualCondition;

    if (resolvedActual !== null) {
      const actualIsRain = actualConditionIsRain(resolvedActual) === true;
      const bmkgIsRain = record.bmkg.rainTier !== "none";

      rainEvaluatedCount += 1;
      if (!bmkgIsRain && actualIsRain) missedRainCount += 1;
      if (bmkgIsRain && !actualIsRain) falseRainCount += 1;

      if (record.external !== null) {
        comparedCount += 1;
        if (bmkgIsRain === actualIsRain) bmkgRainHits += 1;
        if (record.external.predictsRain === actualIsRain) externalRainHits += 1;
        bmkgCondSum += conditionSimilarity(record.bmkg.mood, record.bmkg.rainTier, resolvedActual);
        externalCondSum += conditionSimilarity(
          record.external.mood,
          record.external.rainTier,
          resolvedActual,
        );
      }
    }

    if (record.actualTempFeel !== null) {
      tempFeelCount += 1;
      if (record.actualTempFeel === "warmer") warmerCount += 1;
      if (record.actualTempFeel === "cooler") coolerCount += 1;
    }
  }

  const bmkgMatchRate = total > 0 ? Math.round((matches / total) * 100) : null;
  const bmkgRainAccuracy =
    comparedCount > 0 ? Math.round((bmkgRainHits / comparedCount) * 100) : null;
  const externalRainAccuracy =
    comparedCount > 0 ? Math.round((externalRainHits / comparedCount) * 100) : null;
  const bmkgConditionScore =
    comparedCount > 0 ? Math.round((bmkgCondSum / comparedCount) * 100) : null;
  const externalConditionScore =
    comparedCount > 0 ? Math.round((externalCondSum / comparedCount) * 100) : null;

  let preferredSource: PreferredSource = null;
  if (
    comparedCount >= MIN_CALIBRATION_SAMPLES &&
    bmkgRainAccuracy !== null &&
    bmkgConditionScore !== null &&
    externalRainAccuracy !== null &&
    externalConditionScore !== null
  ) {
    const bmkgComposite = 0.6 * bmkgRainAccuracy + 0.4 * bmkgConditionScore;
    const externalComposite = 0.6 * externalRainAccuracy + 0.4 * externalConditionScore;
    const diff = bmkgComposite - externalComposite;
    if (diff >= 12) {
      preferredSource = "bmkg";
    } else if (diff <= -12) {
      preferredSource = "open-meteo";
    } else {
      preferredSource = "tie";
    }
  }

  let rainBias: RainBias = null;
  if (rainEvaluatedCount >= MIN_CALIBRATION_SAMPLES) {
    if (
      missedRainCount >= 2 &&
      missedRainCount / rainEvaluatedCount >= 0.35 &&
      missedRainCount > falseRainCount
    ) {
      rainBias = "underpredicts_rain";
    } else if (
      falseRainCount >= 2 &&
      falseRainCount / rainEvaluatedCount >= 0.35 &&
      falseRainCount > missedRainCount
    ) {
      rainBias = "overpredicts_rain";
    } else {
      rainBias = "balanced";
    }
  }

  let tempFeelBias: TempFeelBias = null;
  if (tempFeelCount >= MIN_CALIBRATION_SAMPLES) {
    if (
      warmerCount >= 2 &&
      warmerCount / tempFeelCount >= 0.5 &&
      warmerCount > coolerCount
    ) {
      tempFeelBias = "warmer";
    } else if (
      coolerCount >= 2 &&
      coolerCount / tempFeelCount >= 0.5 &&
      coolerCount > warmerCount
    ) {
      tempFeelBias = "cooler";
    } else {
      tempFeelBias = "balanced";
    }
  }

  const isCalibrationActive = total >= MIN_CALIBRATION_SAMPLES;
  const insights: string[] = [];

  if (isCalibrationActive) {
    if (preferredSource === "open-meteo") {
      insights.push(
        `Dari ${comparedCount} laporan pembanding, Open-Meteo lebih sering sesuai di lokasi ini (skor ${externalConditionScore}% vs BMKG ${bmkgConditionScore}%).`,
      );
    } else if (preferredSource === "bmkg") {
      insights.push(
        `Dari ${comparedCount} laporan pembanding, BMKG lebih sering sesuai di lokasi ini (skor ${bmkgConditionScore}% vs Open-Meteo ${externalConditionScore}%).`,
      );
    } else if (preferredSource === "tie") {
      insights.push(
        `Dari ${comparedCount} laporan pembanding, akurasi BMKG (${bmkgConditionScore}%) dan Open-Meteo (${externalConditionScore}%) cukup seimbang.`,
      );
    }

    if (rainBias === "underpredicts_rain") {
      insights.push(
        `Hujan tercatat ${missedRainCount} kali saat prakiraan BMKG kering — saran hujan otomatis lebih waspada saat berawan/lembap.`,
      );
    } else if (rainBias === "overpredicts_rain") {
      insights.push(
        `Lokasi ini sempat ${falseRainCount} kali tetap kering meski diprakirakan hujan oleh BMKG.`,
      );
    }

    if (tempFeelBias === "warmer") {
      insights.push(
        `Suhu terasa lebih panas dari prakiraan pada ${warmerCount} dari ${tempFeelCount} laporan.`,
      );
    } else if (tempFeelBias === "cooler") {
      insights.push(
        `Suhu terasa lebih dingin dari prakiraan pada ${coolerCount} dari ${tempFeelCount} laporan.`,
      );
    }
  }

  return {
    adm4,
    total,
    matches,
    mismatches,
    bmkgMatchRate,
    comparedCount,
    bmkgRainAccuracy,
    externalRainAccuracy,
    bmkgConditionScore,
    externalConditionScore,
    preferredSource,
    rainEvaluatedCount,
    missedRainCount,
    falseRainCount,
    rainBias,
    tempFeelCount,
    warmerCount,
    coolerCount,
    tempFeelBias,
    isCalibrationActive,
    insights,
  };
}

function readConfirmationsFromStorage(): WeatherConfirmation[] {
  if (typeof window === "undefined") return EMPTY_CONFIRMATIONS;
  try {
    const raw = window.localStorage.getItem(CONFIRMATIONS_STORAGE_KEY);
    if (!raw) return EMPTY_CONFIRMATIONS;
    return normalizeConfirmations(JSON.parse(raw));
  } catch {
    return EMPTY_CONFIRMATIONS;
  }
}

function readCalibrationEnabledFromStorage(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return normalizeCalibrationEnabled(window.localStorage.getItem(CALIBRATION_PREF_STORAGE_KEY));
  } catch {
    return true;
  }
}

function emitConfirmations() {
  for (const listener of confirmationListeners) {
    listener();
  }
}

function emitCalibrationEnabled() {
  for (const listener of calibrationListeners) {
    listener();
  }
}

function writeConfirmations(next: WeatherConfirmation[]) {
  const normalized = next.length === 0 ? EMPTY_CONFIRMATIONS : next;
  cachedConfirmations = normalized;
  try {
    if (normalized.length === 0) {
      window.localStorage.removeItem(CONFIRMATIONS_STORAGE_KEY);
    } else {
      window.localStorage.setItem(CONFIRMATIONS_STORAGE_KEY, JSON.stringify(normalized));
    }
  } catch {
    // Private mode or restricted storage; keep updated value in memory.
  }
  emitConfirmations();
}

function ensureStorageListener() {
  if (storageListenerAttached || typeof window === "undefined") return;
  storageListenerAttached = true;
  window.addEventListener("storage", (event) => {
    if (event.key === CONFIRMATIONS_STORAGE_KEY || event.key === null) {
      cachedConfirmations = readConfirmationsFromStorage();
      emitConfirmations();
    }
    if (event.key === CALIBRATION_PREF_STORAGE_KEY || event.key === null) {
      cachedCalibrationEnabled = readCalibrationEnabledFromStorage();
      emitCalibrationEnabled();
    }
  });
}

function getConfirmationsSnapshot(): WeatherConfirmation[] {
  if (cachedConfirmations === null) {
    cachedConfirmations = readConfirmationsFromStorage();
  }
  return cachedConfirmations;
}

function getServerConfirmationsSnapshot(): WeatherConfirmation[] {
  return EMPTY_CONFIRMATIONS;
}

function subscribeConfirmations(onStoreChange: () => void) {
  ensureStorageListener();
  confirmationListeners.add(onStoreChange);
  return () => {
    confirmationListeners.delete(onStoreChange);
  };
}

function getCalibrationEnabledSnapshot(): boolean {
  if (cachedCalibrationEnabled === null) {
    cachedCalibrationEnabled = readCalibrationEnabledFromStorage();
  }
  return cachedCalibrationEnabled;
}

function getServerCalibrationEnabledSnapshot(): boolean {
  return true;
}

function subscribeCalibrationEnabled(onStoreChange: () => void) {
  ensureStorageListener();
  calibrationListeners.add(onStoreChange);
  return () => {
    calibrationListeners.delete(onStoreChange);
  };
}

export function useWeatherConfirmations(): WeatherConfirmation[] {
  return useSyncExternalStore(
    subscribeConfirmations,
    getConfirmationsSnapshot,
    getServerConfirmationsSnapshot,
  );
}

export function saveWeatherConfirmation(params: {
  location: { adm4: string; desa: string; kotkab: string };
  slot: ForecastSlot;
  comparison: SlotComparison | null;
  verdict: ConfirmationVerdict;
  actualCondition?: ActualWeatherCondition | null;
  actualTempFeel?: ActualTempFeel | null;
  confirmedAt?: number;
}): WeatherConfirmation {
  const { location, slot, comparison, verdict } = params;
  const id = confirmationId(location.adm4, slot.datetime);
  const resolvedActualCondition =
    verdict === "match"
      ? (params.actualCondition ?? conditionFromBmkgCode(slot.weather))
      : (params.actualCondition ?? null);
  const resolvedActualTempFeel =
    verdict === "match"
      ? (params.actualTempFeel ?? "accurate")
      : (params.actualTempFeel ?? null);

  const entry: WeatherConfirmation = {
    id,
    adm4: location.adm4,
    desa: location.desa,
    kotkab: location.kotkab,
    slotDatetime: slot.datetime,
    localDatetime: slot.localDatetime,
    confirmedAt:
      typeof params.confirmedAt === "number" && Number.isFinite(params.confirmedAt)
        ? params.confirmedAt
        : Date.now(),
    verdict,
    actualCondition: resolvedActualCondition,
    actualTempFeel: resolvedActualTempFeel,
    bmkg: {
      weather: slot.weather,
      weatherDesc: slot.weatherDesc,
      mood: weatherMood(slot.weather),
      rainTier: bmkgRainTier(slot.weather),
      temperature: slot.temperature,
      humidity: slot.humidity,
      cloudCover: slot.cloudCover,
    },
    external: comparison
      ? {
          weatherCode: comparison.external.weatherCode,
          weatherDesc: comparison.external.weatherDesc,
          mood: comparison.external.mood,
          rainTier: comparison.external.rainTier,
          temperature: comparison.external.temperature,
          precipitationProbability: comparison.external.precipitationProbability,
          predictsRain: comparison.externalPredictsRain,
        }
      : null,
  };

  const current = getConfirmationsSnapshot();
  const next = [entry, ...current.filter((item) => item.id !== id)]
    .sort((a, b) => b.confirmedAt - a.confirmedAt)
    .slice(0, MAX_WEATHER_CONFIRMATIONS);

  writeConfirmations(next);
  return entry;
}

export function removeWeatherConfirmation(adm4: string, slotDatetime: string): void {
  const id = confirmationId(adm4, slotDatetime);
  const current = getConfirmationsSnapshot();
  const next = current.filter((item) => item.id !== id);
  if (next.length === current.length) return;
  writeConfirmations(next);
}

export function clearLocationConfirmations(adm4: string): void {
  const current = getConfirmationsSnapshot();
  const next = current.filter((item) => item.adm4 !== adm4);
  if (next.length === current.length) return;
  writeConfirmations(next);
}

export function clearAllWeatherConfirmations(): void {
  const current = getConfirmationsSnapshot();
  if (current.length === 0) return;
  writeConfirmations(EMPTY_CONFIRMATIONS);
}

export function useConfirmationCalibrationEnabled(): boolean {
  return useSyncExternalStore(
    subscribeCalibrationEnabled,
    getCalibrationEnabledSnapshot,
    getServerCalibrationEnabledSnapshot,
  );
}

export function setConfirmationCalibrationEnabled(enabled: boolean): void {
  const next = Boolean(enabled);
  cachedCalibrationEnabled = next;
  try {
    window.localStorage.setItem(CALIBRATION_PREF_STORAGE_KEY, next ? "true" : "false");
  } catch {
    // Private mode or restricted storage; keep updated value in memory.
  }
  emitCalibrationEnabled();
}
