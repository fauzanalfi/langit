"use client";

import { useSyncExternalStore } from "react";
import { calculateDistanceKm } from "@/lib/emergency-alerts";
import type { ForecastResponse, ForecastSlot, Village } from "@/lib/types";
import type { SlotComparison } from "@/lib/weather-comparison";

export type CommuteConfig = {
  origin: Village | null;
  destination: Village | null;
  departHour: number;
  returnHour: number;
  dayOffset: 0 | 1;
};

export const DEFAULT_COMMUTE_CONFIG: CommuteConfig = {
  origin: null,
  destination: null,
  departHour: 7,
  returnHour: 17,
  dayOffset: 0,
};

const STORAGE_KEY = "langit.commuteConfig";

let cachedConfig: CommuteConfig | null = null;
let storageListenerAttached = false;
const listeners = new Set<() => void>();

function normalizeVillage(raw: unknown): Village | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Partial<Village>;
  if (
    typeof v.adm4 !== "string" ||
    typeof v.desa !== "string" ||
    typeof v.kecamatan !== "string" ||
    typeof v.kotkab !== "string" ||
    typeof v.provinsi !== "string" ||
    typeof v.lat !== "number" ||
    typeof v.lon !== "number"
  ) {
    return null;
  }
  return {
    adm4: v.adm4,
    desa: v.desa,
    kecamatan: v.kecamatan,
    kotkab: v.kotkab,
    provinsi: v.provinsi,
    lat: v.lat,
    lon: v.lon,
  };
}

function normalizeConfig(raw: unknown): CommuteConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_COMMUTE_CONFIG;
  const c = raw as Partial<CommuteConfig>;
  const departHour =
    typeof c.departHour === "number" && c.departHour >= 0 && c.departHour <= 23
      ? Math.round(c.departHour)
      : DEFAULT_COMMUTE_CONFIG.departHour;
  const returnHour =
    typeof c.returnHour === "number" && c.returnHour >= 0 && c.returnHour <= 23
      ? Math.round(c.returnHour)
      : DEFAULT_COMMUTE_CONFIG.returnHour;
  return {
    origin: normalizeVillage(c.origin),
    destination: normalizeVillage(c.destination),
    departHour,
    returnHour,
    dayOffset: c.dayOffset === 1 ? 1 : 0,
  };
}

function readConfigFromStorage(): CommuteConfig {
  if (typeof window === "undefined") return DEFAULT_COMMUTE_CONFIG;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_COMMUTE_CONFIG;
    return normalizeConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_COMMUTE_CONFIG;
  }
}

function ensureListener() {
  if (storageListenerAttached || typeof window === "undefined") return;
  storageListenerAttached = true;
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      cachedConfig = readConfigFromStorage();
      for (const listener of listeners) listener();
    }
  });
}

function getSnapshot(): CommuteConfig {
  if (cachedConfig === null) cachedConfig = readConfigFromStorage();
  return cachedConfig;
}

function getServerSnapshot(): CommuteConfig {
  return DEFAULT_COMMUTE_CONFIG;
}

function subscribe(onStoreChange: () => void) {
  ensureListener();
  listeners.add(onStoreChange);
  return () => {
    listeners.delete(onStoreChange);
  };
}

export function useCommuteConfig(): CommuteConfig {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function updateCommuteConfig(patch: Partial<CommuteConfig>) {
  const next = normalizeConfig({ ...getSnapshot(), ...patch });
  cachedConfig = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore restricted storage.
  }
  for (const listener of listeners) listener();
}

export type CommuteLegStatus = "aman" | "waspada" | "hujan" | "badai";

export type CommuteLegEvaluation = {
  fromDesa: string;
  toDesa: string;
  targetHour: number;
  fromSlot: ForecastSlot | null;
  toSlot: ForecastSlot | null;
  fromProb: number | null;
  toProb: number | null;
  status: CommuteLegStatus;
  label: string;
  summary: string;
};

export type CommuteReport = {
  distanceKm: number;
  outbound: CommuteLegEvaluation;
  inbound: CommuteLegEvaluation;
  headline: string;
  gear: string[];
};

function isRainCode(code: number) {
  return code === 17 || code >= 60;
}

function isStormCode(code: number) {
  return code === 17 || code >= 95;
}

function pickNearestSlotForDayHour(
  forecast: ForecastResponse | null,
  targetHour: number,
  dayOffset: 0 | 1,
): ForecastSlot | null {
  if (!forecast || forecast.days.length === 0) return null;
  const day = forecast.days[Math.min(dayOffset, forecast.days.length - 1)];
  if (!day || day.slots.length === 0) return null;

  return day.slots.reduce((best, slot) => {
    const slotHour = Number(slot.localDatetime.slice(11, 13));
    const bestHour = Number(best.localDatetime.slice(11, 13));
    return Math.abs(slotHour - targetHour) < Math.abs(bestHour - targetHour) ? slot : best;
  });
}

function evaluateLeg(params: {
  fromDesa: string;
  toDesa: string;
  targetHour: number;
  fromSlot: ForecastSlot | null;
  toSlot: ForecastSlot | null;
  fromComp?: SlotComparison | null;
  toComp?: SlotComparison | null;
}): CommuteLegEvaluation {
  const { fromDesa, toDesa, targetHour, fromSlot, toSlot, fromComp, toComp } = params;
  const fromProb = fromComp?.external.precipitationProbability ?? null;
  const toProb = toComp?.external.precipitationProbability ?? null;

  const hasStorm =
    (fromSlot ? isStormCode(fromSlot.weather) : false) ||
    (toSlot ? isStormCode(toSlot.weather) : false) ||
    fromComp?.external.rainTier === "storm" ||
    toComp?.external.rainTier === "storm";

  const hasBmkgRain =
    (fromSlot ? isRainCode(fromSlot.weather) : false) ||
    (toSlot ? isRainCode(toSlot.weather) : false);

  const hasExtRain =
    Boolean(fromComp?.externalPredictsRain) || Boolean(toComp?.externalPredictsRain);

  const hasPossibleRain =
    Boolean(fromComp?.externalRainPossible) || Boolean(toComp?.externalRainPossible);

  const strongWind =
    (fromSlot?.windSpeed ?? 0) >= 22 ||
    (toSlot?.windSpeed ?? 0) >= 22 ||
    (fromComp?.external.windGusts ?? 0) >= 32 ||
    (toComp?.external.windGusts ?? 0) >= 32;

  let status: CommuteLegStatus = "aman";
  let label = "Cenderung kering";
  let summary = `${fromDesa} ke ${toDesa} diprakirakan aman tanpa hujan.`;

  if (hasStorm) {
    status = "badai";
    label = "Potensi badai/petir";
    summary = `Ada potensi petir di sekitar ${fromDesa} atau ${toDesa}. Pertimbangkan tunda atau gunakan transportasi tertutup.`;
  } else if (hasBmkgRain || hasExtRain) {
    status = "hujan";
    label = "Potensi hujan";
    const where: string[] = [];
    if ((fromSlot && isRainCode(fromSlot.weather)) || fromComp?.externalPredictsRain) {
      where.push(fromDesa);
    }
    if ((toSlot && isRainCode(toSlot.weather)) || toComp?.externalPredictsRain) {
      where.push(toDesa);
    }
    const whereLabel = where.length > 0 ? where.join(" dan ") : "sepanjang rute";
    summary = `Berpotensi hujan di ${whereLabel}. Siapkan jas hujan atau payung sebelum berangkat.`;
  } else if (hasPossibleRain || strongWind) {
    status = "waspada";
    label = strongWind ? "Angin cukup kencang" : "Waspada gerimis";
    summary = strongWind
      ? `Hembusan angin cukup kencang di rute ${fromDesa}–${toDesa}. Gunakan jaket tahan angin.`
      : `Salah satu model melihat peluang gerimis ringan di rute ${fromDesa}–${toDesa}.`;
  }

  return {
    fromDesa,
    toDesa,
    targetHour,
    fromSlot,
    toSlot,
    fromProb,
    toProb,
    status,
    label,
    summary,
  };
}

export function evaluateCommute(input: {
  originForecast: ForecastResponse;
  destinationForecast: ForecastResponse;
  originComparisons?: ReadonlyMap<string, SlotComparison>;
  destinationComparisons?: ReadonlyMap<string, SlotComparison>;
  departHour: number;
  returnHour: number;
  dayOffset: 0 | 1;
}): CommuteReport {
  const {
    originForecast,
    destinationForecast,
    originComparisons,
    destinationComparisons,
    departHour,
    returnHour,
    dayOffset,
  } = input;

  const distanceKm = calculateDistanceKm(
    originForecast.location.lat,
    originForecast.location.lon,
    destinationForecast.location.lat,
    destinationForecast.location.lon,
  );

  const outFrom = pickNearestSlotForDayHour(originForecast, departHour, dayOffset);
  const outTo = pickNearestSlotForDayHour(destinationForecast, departHour, dayOffset);
  const inFrom = pickNearestSlotForDayHour(destinationForecast, returnHour, dayOffset);
  const inTo = pickNearestSlotForDayHour(originForecast, returnHour, dayOffset);

  const outbound = evaluateLeg({
    fromDesa: originForecast.location.desa,
    toDesa: destinationForecast.location.desa,
    targetHour: departHour,
    fromSlot: outFrom,
    toSlot: outTo,
    fromComp: outFrom ? originComparisons?.get(outFrom.datetime) : null,
    toComp: outTo ? destinationComparisons?.get(outTo.datetime) : null,
  });

  const inbound = evaluateLeg({
    fromDesa: destinationForecast.location.desa,
    toDesa: originForecast.location.desa,
    targetHour: returnHour,
    fromSlot: inFrom,
    toSlot: inTo,
    fromComp: inFrom ? destinationComparisons?.get(inFrom.datetime) : null,
    toComp: inTo ? originComparisons?.get(inTo.datetime) : null,
  });

  const wet = (s: CommuteLegStatus) => s === "hujan" || s === "badai";
  let headline: string;
  if (wet(outbound.status) && wet(inbound.status)) {
    headline = "Berangkat dan pulang berpotensi hujan — wajib bawa jas hujan.";
  } else if (wet(outbound.status)) {
    headline = `Berangkat berpotensi ${outbound.status === "badai" ? "petir/hujan" : "hujan"}, pulang lebih aman.`;
  } else if (wet(inbound.status)) {
    headline = `Berangkat kering, pulang berpotensi ${inbound.status === "badai" ? "petir/hujan" : "hujan"} di ${destinationForecast.location.desa} / ${originForecast.location.desa} — bawa jas hujan.`;
  } else if (outbound.status === "waspada" || inbound.status === "waspada") {
    headline = "Cuaca relatif aman, namun siapkan payung lipat atau jaket untuk jaga-jaga.";
  } else {
    headline = "Rute berangkat dan pulang diprakirakan aman & cenderung kering.";
  }

  const gear = new Set<string>();
  if (outbound.status === "badai" || inbound.status === "badai") {
    gear.add("Jas hujan full-set");
    gear.add("Cover sepatu / tas anti-air");
  } else if (wet(outbound.status) || wet(inbound.status)) {
    gear.add("Jas hujan / payung besar");
    gear.add("Pelindung tas");
  } else if (outbound.status === "waspada" || inbound.status === "waspada") {
    gear.add("Payung lipat");
  }

  const maxWind = Math.max(
    outFrom?.windSpeed ?? 0,
    outTo?.windSpeed ?? 0,
    inFrom?.windSpeed ?? 0,
    inTo?.windSpeed ?? 0,
  );
  if (maxWind >= 18) gear.add("Jaket tahan angin");

  const maxTemp = Math.max(
    outFrom?.temperature ?? 0,
    outTo?.temperature ?? 0,
    inFrom?.temperature ?? 0,
    inTo?.temperature ?? 0,
  );
  if (maxTemp >= 32) {
    gear.add("Kacamata / tabir surya");
    gear.add("Air minum");
  }

  if (gear.size === 0) {
    gear.add("Pakaian harian nyaman");
  }

  return {
    distanceKm,
    outbound,
    inbound,
    headline,
    gear: [...gear],
  };
}
