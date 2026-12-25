import { describe, expect, it } from "vitest";
import { buildRecommendations } from "@/lib/recommendations";
import type { ForecastSlot } from "@/lib/types";
import { compareSlot, type ExternalSlotSummary } from "@/lib/weather-comparison";
import type {
  LocationCalibrationSummary,
  WeatherConfirmation,
} from "@/lib/weather-confirmations";

function makeSlot(overrides: Partial<ForecastSlot> = {}): ForecastSlot {
  return {
    datetime: overrides.datetime ?? "2026-12-25T05:00:00Z",
    localDatetime: overrides.localDatetime ?? "2026-12-25 12:00:00",
    temperature: overrides.temperature ?? 29,
    humidity: overrides.humidity ?? 70,
    weather: overrides.weather ?? 2,
    weatherDesc: overrides.weatherDesc ?? "Cerah Berawan",
    windSpeed: overrides.windSpeed ?? 10,
    windFrom: overrides.windFrom ?? "Barat",
    windTo: overrides.windTo ?? "Timur",
    windDeg: overrides.windDeg ?? 270,
    cloudCover: overrides.cloudCover ?? 40,
    visibility: overrides.visibility ?? "> 10 km",
    image: overrides.image ?? null,
  };
}

function makeExternal(overrides: Partial<ExternalSlotSummary> = {}): ExternalSlotSummary {
  return {
    temperature: overrides.temperature ?? 29,
    apparentTemperature: overrides.apparentTemperature ?? 30,
    humidity: overrides.humidity ?? 70,
    precipitationProbability:
      "precipitationProbability" in overrides ? (overrides.precipitationProbability ?? null) : 10,
    precipitationMm: overrides.precipitationMm ?? 0,
    windSpeed: overrides.windSpeed ?? 10,
    windGusts: overrides.windGusts ?? 15,
    windDirection: overrides.windDirection ?? 270,
    cloudCover: overrides.cloudCover ?? 40,
    uvIndex: "uvIndex" in overrides ? (overrides.uvIndex ?? null) : 5,
    weatherCode: overrides.weatherCode ?? 2,
    weatherDesc: overrides.weatherDesc ?? "Cerah Berawan",
    mood: overrides.mood ?? "partly",
    rainTier: overrides.rainTier ?? "none",
  };
}

function makeConfirmation(overrides: Partial<WeatherConfirmation> = {}): WeatherConfirmation {
  return {
    id: overrides.id ?? "31.71.01.1001|2026-12-25T05:00:00Z",
    adm4: overrides.adm4 ?? "31.71.01.1001",
    desa: overrides.desa ?? "Gambir",
    kotkab: overrides.kotkab ?? "Jakarta Pusat",
    slotDatetime: overrides.slotDatetime ?? "2026-12-25T05:00:00Z",
    localDatetime: overrides.localDatetime ?? "2026-12-25 12:00:00",
    confirmedAt: overrides.confirmedAt ?? 1_766_640_000_000,
    verdict: overrides.verdict ?? "mismatch",
    actualCondition: "actualCondition" in overrides ? (overrides.actualCondition ?? null) : "heavy_rain",
    actualTempFeel: "actualTempFeel" in overrides ? (overrides.actualTempFeel ?? null) : null,
    bmkg: overrides.bmkg ?? {
      weather: 2,
      weatherDesc: "Cerah Berawan",
      mood: "partly",
      rainTier: "none",
      temperature: 29,
      humidity: 70,
      cloudCover: 40,
    },
    external: overrides.external ?? null,
  };
}

function makeCalibration(
  overrides: Partial<LocationCalibrationSummary> = {},
): LocationCalibrationSummary {
  return {
    adm4: overrides.adm4 ?? "31.71.01.1001",
    total: overrides.total ?? 4,
    matches: overrides.matches ?? 2,
    mismatches: overrides.mismatches ?? 2,
    bmkgMatchRate: overrides.bmkgMatchRate ?? 50,
    comparedCount: overrides.comparedCount ?? 4,
    bmkgRainAccuracy: overrides.bmkgRainAccuracy ?? 50,
    externalRainAccuracy: overrides.externalRainAccuracy ?? 100,
    bmkgConditionScore: overrides.bmkgConditionScore ?? 45,
    externalConditionScore: overrides.externalConditionScore ?? 92,
    preferredSource: "preferredSource" in overrides ? (overrides.preferredSource ?? null) : "tie",
    rainEvaluatedCount: overrides.rainEvaluatedCount ?? 4,
    missedRainCount: overrides.missedRainCount ?? 0,
    falseRainCount: overrides.falseRainCount ?? 0,
    rainBias: "rainBias" in overrides ? (overrides.rainBias ?? null) : "balanced",
    tempFeelCount: overrides.tempFeelCount ?? 3,
    warmerCount: overrides.warmerCount ?? 0,
    coolerCount: overrides.coolerCount ?? 0,
    tempFeelBias: "tempFeelBias" in overrides ? (overrides.tempFeelBias ?? null) : "balanced",
    isCalibrationActive: overrides.isCalibrationActive ?? true,
    insights: overrides.insights ?? [],
  };
}

function cardById(cards: ReturnType<typeof buildRecommendations>, id: string) {
  return cards.find((card) => card.id === id)!;
}

describe("buildRecommendations with local confirmation calibration", () => {
  it("preserves default behavior when no calibration context is passed", () => {
    const slot = makeSlot();
    const cards = buildRecommendations(slot, [slot]);
    expect(cardById(cards, "hujan").title).toBe("Tidak perlu payung");
    expect(cardById(cards, "jemuran").title).toBe("Bagus untuk menjemur");
    expect(cardById(cards, "aktivitas").title).toBe("Cocok untuk kegiatan luar");
  });

  it("overrides hujan, jemuran, and aktivitas when user reports current-slot storm/rain", () => {
    const slot = makeSlot();
    const stormConf = makeConfirmation({ actualCondition: "storm" });
    const stormCards = buildRecommendations(slot, [slot], undefined, null, {
      currentConfirmation: stormConf,
    });

    expect(cardById(stormCards, "hujan").title).toBe("Pakai jas hujan");
    expect(cardById(stormCards, "hujan").confidence?.label).toBe("Laporan Anda saat ini");
    expect(cardById(stormCards, "jemuran").title).toBe("Angkat atau tunda jemuran");
    expect(cardById(stormCards, "aktivitas").title).toBe("Lebih aman di dalam ruangan");

    const lightRainConf = makeConfirmation({ actualCondition: "light_rain" });
    const rainCards = buildRecommendations(slot, [slot], undefined, null, {
      currentConfirmation: lightRainConf,
    });
    expect(cardById(rainCards, "hujan").title).toBe("Bawa payung");
    expect(cardById(rainCards, "aktivitas").title).toBe("Pilih kegiatan singkat di luar");
  });

  it("applies short-term persistence to immediate next slot (+3h) but not beyond 3.5h", () => {
    const current = makeSlot({
      datetime: "2026-12-25T05:00:00Z",
      localDatetime: "2026-12-25 12:00:00",
    });
    const next3h = makeSlot({
      datetime: "2026-12-25T08:00:00Z",
      localDatetime: "2026-12-25 15:00:00",
    });
    const later6h = makeSlot({
      datetime: "2026-12-25T11:00:00Z",
      localDatetime: "2026-12-25 18:00:00",
    });
    const rainConf = makeConfirmation({
      slotDatetime: current.datetime,
      localDatetime: current.localDatetime,
      actualCondition: "light_rain",
    });

    const nextCards = buildRecommendations(next3h, [current, next3h, later6h], undefined, null, {
      currentConfirmation: rainConf,
    });
    expect(cardById(nextCards, "hujan").title).toBe("Sedia payung lipat");
    expect(cardById(nextCards, "hujan").confidence?.label).toBe("Laporan terbaru Anda");

    const laterCards = buildRecommendations(later6h, [current, next3h, later6h], undefined, null, {
      currentConfirmation: rainConf,
    });
    expect(cardById(laterCards, "hujan").title).toBe("Tidak perlu payung");
  });

  it("upgrades dry cloudy/humid slots under underpredicts_rain bias only", () => {
    const cloudyDry = makeSlot({ cloudCover: 80, humidity: 75 });
    const clearDry = makeSlot({ weather: 0, weatherDesc: "Cerah", cloudCover: 15, humidity: 55 });
    const calibration = makeCalibration({
      rainBias: "underpredicts_rain",
      missedRainCount: 2,
    });

    const cloudyCards = buildRecommendations(cloudyDry, [cloudyDry], undefined, null, {
      calibration,
    });
    expect(cardById(cloudyCards, "hujan").title).toBe("Pertimbangkan payung lipat");
    expect(cardById(cloudyCards, "hujan").confidence?.label).toBe("Kalibrasi lokal");

    const clearCards = buildRecommendations(clearDry, [clearDry], undefined, null, {
      calibration,
    });
    expect(cardById(clearCards, "hujan").title).toBe("Tidak perlu payung");
  });

  it("annotates rain disagreement with preferredSource and pakaian with tempFeelBias", () => {
    const slot = makeSlot({ weather: 2, weatherDesc: "Cerah Berawan", cloudCover: 40 });
    const comp = compareSlot(
      slot,
      makeExternal({
        weatherCode: 61,
        weatherDesc: "Hujan Ringan",
        mood: "rain",
        rainTier: "light",
        precipitationProbability: 70,
        precipitationMm: 1.2,
      }),
    );
    const map = new Map([[slot.datetime, comp]]);
    const calibration = makeCalibration({
      preferredSource: "open-meteo",
      comparedCount: 4,
      tempFeelBias: "warmer",
    });

    const cards = buildRecommendations(slot, [slot], map, null, { calibration });
    expect(cardById(cards, "hujan").detail).toContain("Open-Meteo lebih sering sesuai");
    expect(cardById(cards, "pakaian").detail).toContain("sering terasa lebih panas");
  });
});
