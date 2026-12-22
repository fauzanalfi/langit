import {
  wmoWeatherInfo,
  type OpenMeteoForecast,
  type OpenMeteoHourlyPoint,
  type RainTier,
} from "@/lib/open-meteo";
import type { ForecastSlot } from "@/lib/types";
import { weatherMood, type WeatherMood } from "@/lib/weather-theme";

export type { RainTier };

export type ConsensusLevel = "agree" | "slight_diff" | "disagree";

export type ExternalSlotSummary = {
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  precipitationProbability: number | null;
  precipitationMm: number;
  windSpeed: number;
  windGusts: number;
  windDirection: number;
  cloudCover: number;
  uvIndex: number | null;
  weatherCode: number;
  weatherDesc: string;
  mood: WeatherMood;
  rainTier: RainTier;
};

export type SlotComparison = {
  datetime: string;
  localDatetime: string;
  bmkg: ForecastSlot;
  bmkgMood: WeatherMood;
  bmkgRainTier: RainTier;
  external: ExternalSlotSummary;
  tempDelta: number;
  absTempDelta: number;
  bmkgPredictsRain: boolean;
  externalPredictsRain: boolean;
  externalRainPossible: boolean;
  rainDisagreement: boolean;
  tempDisagreement: boolean;
  windDisagreement: boolean;
  level: ConsensusLevel;
  statusLabel: string;
  pillLabel: string;
  summary: string;
};

const HOUR_MS = 3_600_000;
const FALLBACK_WINDOW_MS = 3 * HOUR_MS;
const NEAREST_FALLBACK_MAX_MS = 90 * 60_000;

export function bmkgRainTier(code: number): RainTier {
  if (code === 17 || code >= 95) return "storm";
  if (code >= 63) return "heavy";
  if (code === 61 || code === 62) return "moderate";
  if (code >= 60) return "light";
  return "none";
}

function weatherSeverityRank(mood: WeatherMood, rainTier: RainTier, code: number): number {
  if (rainTier === "storm" || mood === "storm") return 8;
  if (rainTier === "heavy") return 7;
  if (rainTier === "moderate") return 6;
  if (rainTier === "light" || mood === "rain") {
    return code >= 60 ? 5 : 4;
  }
  if (mood === "fog") return 3;
  if (mood === "cloudy") return 2;
  if (mood === "partly") return 1;
  return 0;
}

function maxNullable(values: Array<number | null>): number | null {
  let max: number | null = null;
  for (const value of values) {
    if (value === null || !Number.isFinite(value)) continue;
    if (max === null || value > max) {
      max = value;
    }
  }
  return max;
}

export function alignExternalSlot(
  slot: ForecastSlot,
  nextSlot: ForecastSlot | null | undefined,
  hourly: OpenMeteoHourlyPoint[],
): ExternalSlotSummary | null {
  if (hourly.length === 0) return null;
  const slotMs = Date.parse(slot.datetime);
  if (!Number.isFinite(slotMs)) return null;

  const nextMs = nextSlot ? Date.parse(nextSlot.datetime) : NaN;
  const deltaMs = Number.isFinite(nextMs) ? nextMs - slotMs : NaN;
  const windowEndMs =
    Number.isFinite(deltaMs) && deltaMs >= HOUR_MS && deltaMs <= 6 * HOUR_MS
      ? nextMs
      : slotMs + FALLBACK_WINDOW_MS;

  let windowPoints = hourly.filter(
    (point) => point.timestampMs >= slotMs && point.timestampMs < windowEndMs,
  );

  if (windowPoints.length === 0) {
    let nearest: OpenMeteoHourlyPoint | null = null;
    let nearestDelta = Infinity;
    for (const point of hourly) {
      const diff = Math.abs(point.timestampMs - slotMs);
      if (diff <= NEAREST_FALLBACK_MAX_MS && diff < nearestDelta) {
        nearestDelta = diff;
        nearest = point;
      }
    }
    if (!nearest) return null;
    windowPoints = [nearest];
  }

  const anchor = windowPoints[0];
  const precipitationProbability = maxNullable(
    windowPoints.map((point) => point.precipitationProbability),
  );
  const precipitationTotal = windowPoints.reduce((sum, point) => sum + point.precipitationMm, 0);
  const precipitationMm = Math.round(precipitationTotal * 10) / 10;
  const windGusts = Math.max(...windowPoints.map((point) => point.windGusts));
  const uvIndex = maxNullable(windowPoints.map((point) => point.uvIndex));

  let dominantCode = anchor.weatherCode;
  let dominantInfo = wmoWeatherInfo(dominantCode);
  let dominantRank = weatherSeverityRank(dominantInfo.mood, dominantInfo.rainTier, dominantCode);

  for (let i = 1; i < windowPoints.length; i += 1) {
    const candidateCode = windowPoints[i].weatherCode;
    const candidateInfo = wmoWeatherInfo(candidateCode);
    const candidateRank = weatherSeverityRank(candidateInfo.mood, candidateInfo.rainTier, candidateCode);
    if (candidateRank > dominantRank) {
      dominantCode = candidateCode;
      dominantInfo = candidateInfo;
      dominantRank = candidateRank;
    }
  }

  return {
    temperature: anchor.temperature,
    apparentTemperature: anchor.apparentTemperature,
    humidity: anchor.humidity,
    precipitationProbability:
      precipitationProbability !== null ? Math.round(precipitationProbability) : null,
    precipitationMm,
    windSpeed: anchor.windSpeed,
    windGusts,
    windDirection: anchor.windDirection,
    cloudCover: anchor.cloudCover,
    uvIndex: uvIndex !== null ? Math.round(uvIndex * 10) / 10 : null,
    weatherCode: dominantCode,
    weatherDesc: dominantInfo.desc,
    mood: dominantInfo.mood,
    rainTier: dominantInfo.rainTier,
  };
}

function buildComparisonSummary(params: {
  bmkg: ForecastSlot;
  external: ExternalSlotSummary;
  bmkgPredictsRain: boolean;
  externalPredictsRain: boolean;
  externalRainPossible: boolean;
  rainDisagreement: boolean;
  tempDelta: number;
  absTempDelta: number;
  tempDisagreement: boolean;
  windDisagreement: boolean;
  stormMismatch: boolean;
}): string {
  const {
    bmkg,
    external,
    bmkgPredictsRain,
    externalPredictsRain,
    externalRainPossible,
    rainDisagreement,
    tempDelta,
    absTempDelta,
    tempDisagreement,
    windDisagreement,
    stormMismatch,
  } = params;

  const probText =
    external.precipitationProbability !== null
      ? `peluang hujan ${external.precipitationProbability}%`
      : external.weatherDesc.toLowerCase();
  const tempDiffRounded = Math.round(absTempDelta);
  const tempWord = tempDelta > 0 ? "lebih hangat" : "lebih sejuk";

  if (rainDisagreement && !bmkgPredictsRain && externalPredictsRain) {
    return `BMKG memprakirakan ${bmkg.weatherDesc.toLowerCase()}, tetapi Open-Meteo melihat ${probText}. Lebih aman sedia payung lipat.`;
  }

  if (rainDisagreement && bmkgPredictsRain && !externalPredictsRain) {
    const extProb =
      external.precipitationProbability !== null
        ? `hanya ${external.precipitationProbability}%`
        : external.weatherDesc.toLowerCase();
    return `BMKG memprakirakan ${bmkg.weatherDesc.toLowerCase()}, sedangkan Open-Meteo menilai peluang hujan rendah (${extProb}). Tetap bawa payung untuk jaga-jaga.`;
  }

  if (tempDisagreement) {
    return `Suhu berbeda sekitar ${tempDiffRounded}°C (Open-Meteo ${tempWord}). Siapkan lapisan pakaian yang mudah dilepas-pasang.`;
  }

  if (stormMismatch) {
    return "Salah satu sumber memprakirakan potensi petir/badai. Pertimbangkan jas hujan dan batasi aktivitas luar yang lama.";
  }

  if (!bmkgPredictsRain && externalRainPossible) {
    return `BMKG ${bmkg.weatherDesc.toLowerCase()}, namun Open-Meteo mencatat ${probText}. Pertimbangkan payung lipat bila bepergian jauh.`;
  }

  if (windDisagreement) {
    return "Perkiraan angin berbeda cukup jauh. Waspadai hembusan angin jika berencana memakai payung.";
  }

  if (bmkgPredictsRain && externalPredictsRain) {
    const probSuffix =
      external.precipitationProbability !== null
        ? ` (${external.precipitationProbability}%)`
        : "";
    return `Kedua sumber sepakat ada potensi hujan${probSuffix}. Siapkan payung atau jas hujan.`;
  }

  if (absTempDelta >= 2) {
    return `Kedua sumber sepakat tanpa hujan, dengan beda suhu sekitar ${tempDiffRounded}°C.`;
  }

  const diffNote = tempDiffRounded === 0 ? "suhu serupa" : `selisih suhu ±${tempDiffRounded}°C`;
  return `BMKG dan Open-Meteo sepakat (${diffNote}) dan tidak menunjukkan potensi hujan berarti.`;
}

export function compareSlot(
  bmkg: ForecastSlot,
  external: ExternalSlotSummary,
): SlotComparison {
  const bmkgMood = weatherMood(bmkg.weather);
  const rainTier = bmkgRainTier(bmkg.weather);
  const tempDelta = external.temperature - bmkg.temperature;
  const absTempDelta = Math.abs(tempDelta);

  const bmkgPredictsRain = rainTier !== "none";
  const externalPredictsRain =
    external.rainTier !== "none" ||
    (external.precipitationProbability !== null && external.precipitationProbability >= 50) ||
    external.precipitationMm >= 0.5;
  const externalRainPossible =
    externalPredictsRain ||
    (external.precipitationProbability !== null && external.precipitationProbability >= 35) ||
    external.precipitationMm >= 0.2;

  const rainDisagreement = bmkgPredictsRain !== externalPredictsRain;
  const tempDisagreement = absTempDelta >= 3;
  const windDisagreement =
    ((external.windGusts >= 32 || external.windSpeed >= 22) && bmkg.windSpeed < 15) ||
    (bmkg.windSpeed >= 22 && external.windSpeed < 15 && external.windGusts < 25);
  const stormMismatch = (rainTier === "storm") !== (external.rainTier === "storm");
  const bmkgRainLowExtProb =
    bmkgPredictsRain &&
    external.precipitationProbability !== null &&
    external.precipitationProbability < 35;

  let level: ConsensusLevel = "agree";
  if (rainDisagreement || tempDisagreement) {
    level = "disagree";
  } else if (
    (!bmkgPredictsRain && externalRainPossible) ||
    bmkgRainLowExtProb ||
    absTempDelta >= 2 ||
    windDisagreement ||
    stormMismatch
  ) {
    level = "slight_diff";
  }

  const statusLabel =
    level === "agree"
      ? "Sepakat"
      : level === "slight_diff"
        ? "Sedikit berbeda"
        : "Berbeda";

  const pillLabel =
    level === "agree"
      ? "Sepakat dengan Open-Meteo"
      : level === "slight_diff"
        ? "Sedikit berbeda · Open-Meteo"
        : "Berbeda dengan Open-Meteo";

  const summary = buildComparisonSummary({
    bmkg,
    external,
    bmkgPredictsRain,
    externalPredictsRain,
    externalRainPossible,
    rainDisagreement,
    tempDelta,
    absTempDelta,
    tempDisagreement,
    windDisagreement,
    stormMismatch,
  });

  return {
    datetime: bmkg.datetime,
    localDatetime: bmkg.localDatetime,
    bmkg,
    bmkgMood,
    bmkgRainTier: rainTier,
    external,
    tempDelta,
    absTempDelta,
    bmkgPredictsRain,
    externalPredictsRain,
    externalRainPossible,
    rainDisagreement,
    tempDisagreement,
    windDisagreement,
    level,
    statusLabel,
    pillLabel,
    summary,
  };
}

export function buildComparisonMap(
  slots: ForecastSlot[],
  external: OpenMeteoForecast | null,
): Map<string, SlotComparison> {
  const map = new Map<string, SlotComparison>();
  if (!external || external.hourly.length === 0) return map;

  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i];
    const nextSlot = slots[i + 1] ?? null;
    const aligned = alignExternalSlot(slot, nextSlot, external.hourly);
    if (!aligned) continue;
    map.set(slot.datetime, compareSlot(slot, aligned));
  }

  return map;
}
