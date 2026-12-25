import { describe, expect, it } from "vitest";
import {
  conditionFromBmkgCode,
  conditionSimilarity,
  MAX_WEATHER_CONFIRMATIONS,
  normalizeCalibrationEnabled,
  normalizeConfirmations,
  summarizeLocationCalibration,
  type WeatherConfirmation,
} from "@/lib/weather-confirmations";

function makeEntry(overrides: Partial<WeatherConfirmation> = {}): WeatherConfirmation {
  const adm4 = overrides.adm4 ?? "31.71.01.1001";
  const slotDatetime = overrides.slotDatetime ?? "2026-12-25T06:00:00Z";
  return {
    id: overrides.id ?? `${adm4}|${slotDatetime}`,
    adm4,
    desa: overrides.desa ?? "Gambir",
    kotkab: overrides.kotkab ?? "Jakarta Pusat",
    slotDatetime,
    localDatetime: overrides.localDatetime ?? "2026-12-25 13:00:00",
    confirmedAt: overrides.confirmedAt ?? 1_766_642_400_000,
    verdict: overrides.verdict ?? "match",
    actualCondition: "actualCondition" in overrides ? (overrides.actualCondition ?? null) : "cloudy",
    actualTempFeel: "actualTempFeel" in overrides ? (overrides.actualTempFeel ?? null) : "accurate",
    bmkg: overrides.bmkg ?? {
      weather: 3,
      weatherDesc: "Berawan",
      mood: "cloudy",
      rainTier: "none",
      temperature: 30,
      humidity: 72,
      cloudCover: 80,
    },
    external: "external" in overrides ? (overrides.external ?? null) : null,
  };
}

describe("weather confirmation helpers", () => {
  it("maps BMKG weather codes to actual condition options", () => {
    expect(conditionFromBmkgCode(0)).toBe("clear");
    expect(conditionFromBmkgCode(1)).toBe("clear");
    expect(conditionFromBmkgCode(2)).toBe("partly");
    expect(conditionFromBmkgCode(3)).toBe("cloudy");
    expect(conditionFromBmkgCode(45)).toBe("fog");
    expect(conditionFromBmkgCode(60)).toBe("light_rain");
    expect(conditionFromBmkgCode(61)).toBe("heavy_rain");
    expect(conditionFromBmkgCode(63)).toBe("heavy_rain");
    expect(conditionFromBmkgCode(95)).toBe("storm");
    expect(conditionFromBmkgCode(17)).toBe("storm");
  });

  it("scores condition similarity symmetrically for dry and rainy weather", () => {
    expect(conditionSimilarity("clear", "none", "clear")).toBe(1);
    expect(conditionSimilarity("clear", "none", "partly")).toBe(0.65);
    expect(conditionSimilarity("partly", "none", "cloudy")).toBe(0.65);
    expect(conditionSimilarity("clear", "none", "cloudy")).toBe(0.25);
    expect(conditionSimilarity("clear", "none", "fog")).toBe(0.25);
    expect(conditionSimilarity("cloudy", "none", "light_rain")).toBe(0);
    expect(conditionSimilarity("rain", "light", "clear")).toBe(0);
    expect(conditionSimilarity("rain", "light", "light_rain")).toBe(1);
    expect(conditionSimilarity("rain", "moderate", "heavy_rain")).toBe(1);
    expect(conditionSimilarity("rain", "light", "heavy_rain")).toBe(0.75);
    expect(conditionSimilarity("storm", "storm", "heavy_rain")).toBe(0.75);
    expect(conditionSimilarity("storm", "storm", "storm")).toBe(1);
  });

  it("normalizes, deduplicates by id (keeping newest), sorts desc, and caps entries", () => {
    const raw = [
      { invalid: true },
      makeEntry({ slotDatetime: "2026-12-25T03:00:00Z", confirmedAt: 100, verdict: "match" }),
      makeEntry({ slotDatetime: "2026-12-25T03:00:00Z", confirmedAt: 200, verdict: "mismatch" }),
      makeEntry({ slotDatetime: "2026-12-25T06:00:00Z", confirmedAt: 300, verdict: "match" }),
    ];

    const normalized = normalizeConfirmations(raw);
    expect(normalized).toHaveLength(2);
    expect(normalized[0].slotDatetime).toBe("2026-12-25T06:00:00Z");
    expect(normalized[1].slotDatetime).toBe("2026-12-25T03:00:00Z");
    expect(normalized[1].verdict).toBe("mismatch");
    expect(normalized[1].confirmedAt).toBe(200);

    const overflow = Array.from({ length: MAX_WEATHER_CONFIRMATIONS + 15 }, (_, idx) =>
      makeEntry({
        slotDatetime: `2026-12-01T00:${String(idx % 60).padStart(2, "0")}:${String(Math.floor(idx / 60)).padStart(2, "0")}Z`,
        confirmedAt: idx + 1,
      }),
    );
    expect(normalizeConfirmations(overflow)).toHaveLength(MAX_WEATHER_CONFIRMATIONS);
    expect(normalizeConfirmations(overflow)[0].confirmedAt).toBe(MAX_WEATHER_CONFIRMATIONS + 15);
  });

  it("normalizes calibration enabled flag with true default", () => {
    expect(normalizeCalibrationEnabled("false")).toBe(false);
    expect(normalizeCalibrationEnabled("true")).toBe(true);
    expect(normalizeCalibrationEnabled(null)).toBe(true);
    expect(normalizeCalibrationEnabled("other")).toBe(true);
  });
});

describe("summarizeLocationCalibration", () => {
  it("returns empty inactive summary when there are no confirmations", () => {
    const summary = summarizeLocationCalibration([], "31.71.01.1001");
    expect(summary.total).toBe(0);
    expect(summary.bmkgMatchRate).toBeNull();
    expect(summary.preferredSource).toBeNull();
    expect(summary.rainBias).toBeNull();
    expect(summary.tempFeelBias).toBeNull();
    expect(summary.isCalibrationActive).toBe(false);
    expect(summary.insights).toEqual([]);
  });

  it("keeps calibration inactive below 3 samples", () => {
    const list = [
      makeEntry({ slotDatetime: "2026-12-25T00:00:00Z", verdict: "match" }),
      makeEntry({
        slotDatetime: "2026-12-25T03:00:00Z",
        verdict: "mismatch",
        actualCondition: "light_rain",
      }),
    ];
    const summary = summarizeLocationCalibration(list, "31.71.01.1001");
    expect(summary.total).toBe(2);
    expect(summary.matches).toBe(1);
    expect(summary.mismatches).toBe(1);
    expect(summary.bmkgMatchRate).toBe(50);
    expect(summary.isCalibrationActive).toBe(false);
    expect(summary.preferredSource).toBeNull();
    expect(summary.rainBias).toBeNull();
  });

  it("identifies open-meteo as preferred source and underpredicts_rain bias", () => {
    const list = [
      makeEntry({
        slotDatetime: "2026-12-24T06:00:00Z",
        verdict: "mismatch",
        actualCondition: "heavy_rain",
        bmkg: {
          weather: 3,
          weatherDesc: "Berawan",
          mood: "cloudy",
          rainTier: "none",
          temperature: 30,
          humidity: 80,
          cloudCover: 90,
        },
        external: {
          weatherCode: 63,
          weatherDesc: "Hujan Sedang",
          mood: "rain",
          rainTier: "heavy",
          temperature: 29,
          precipitationProbability: 80,
          predictsRain: true,
        },
      }),
      makeEntry({
        slotDatetime: "2026-12-24T09:00:00Z",
        verdict: "mismatch",
        actualCondition: "light_rain",
        bmkg: {
          weather: 2,
          weatherDesc: "Cerah Berawan",
          mood: "partly",
          rainTier: "none",
          temperature: 29,
          humidity: 82,
          cloudCover: 60,
        },
        external: {
          weatherCode: 61,
          weatherDesc: "Hujan Ringan",
          mood: "rain",
          rainTier: "light",
          temperature: 28,
          precipitationProbability: 65,
          predictsRain: true,
        },
      }),
      makeEntry({
        slotDatetime: "2026-12-25T06:00:00Z",
        verdict: "match",
        actualCondition: "cloudy",
        external: {
          weatherCode: 3,
          weatherDesc: "Berawan",
          mood: "cloudy",
          rainTier: "none",
          temperature: 30,
          precipitationProbability: 15,
          predictsRain: false,
        },
      }),
    ];

    const summary = summarizeLocationCalibration(list, "31.71.01.1001");
    expect(summary.isCalibrationActive).toBe(true);
    expect(summary.comparedCount).toBe(3);
    expect(summary.preferredSource).toBe("open-meteo");
    expect(summary.rainBias).toBe("underpredicts_rain");
    expect(summary.missedRainCount).toBe(2);
    expect(summary.insights.length).toBeGreaterThanOrEqual(2);
  });

  it("identifies bmkg as preferred source and overpredicts_rain bias", () => {
    const list = [
      makeEntry({
        slotDatetime: "2026-12-24T06:00:00Z",
        verdict: "mismatch",
        actualCondition: "cloudy",
        bmkg: {
          weather: 60,
          weatherDesc: "Hujan Ringan",
          mood: "rain",
          rainTier: "light",
          temperature: 29,
          humidity: 85,
          cloudCover: 90,
        },
        external: {
          weatherCode: 63,
          weatherDesc: "Hujan Sedang",
          mood: "rain",
          rainTier: "heavy",
          temperature: 29,
          precipitationProbability: 70,
          predictsRain: true,
        },
      }),
      makeEntry({
        slotDatetime: "2026-12-24T09:00:00Z",
        verdict: "mismatch",
        actualCondition: "partly",
        bmkg: {
          weather: 61,
          weatherDesc: "Hujan Sedang",
          mood: "rain",
          rainTier: "moderate",
          temperature: 28,
          humidity: 84,
          cloudCover: 85,
        },
        external: {
          weatherCode: 65,
          weatherDesc: "Hujan Lebat",
          mood: "rain",
          rainTier: "heavy",
          temperature: 28,
          precipitationProbability: 85,
          predictsRain: true,
        },
      }),
      makeEntry({
        slotDatetime: "2026-12-25T06:00:00Z",
        verdict: "match",
        actualCondition: "clear",
        bmkg: {
          weather: 0,
          weatherDesc: "Cerah",
          mood: "clear",
          rainTier: "none",
          temperature: 32,
          humidity: 60,
          cloudCover: 10,
        },
        external: {
          weatherCode: 61,
          weatherDesc: "Hujan Ringan",
          mood: "rain",
          rainTier: "light",
          temperature: 30,
          precipitationProbability: 60,
          predictsRain: true,
        },
      }),
      makeEntry({
        slotDatetime: "2026-12-25T09:00:00Z",
        verdict: "match",
        actualCondition: "cloudy",
        external: {
          weatherCode: 61,
          weatherDesc: "Hujan Ringan",
          mood: "rain",
          rainTier: "light",
          temperature: 29,
          precipitationProbability: 55,
          predictsRain: true,
        },
      }),
    ];

    const summary = summarizeLocationCalibration(list, "31.71.01.1001");
    expect(summary.preferredSource).toBe("bmkg");
    expect(summary.rainBias).toBe("overpredicts_rain");
    expect(summary.falseRainCount).toBe(2);
  });

  it("reports tie when BMKG and Open-Meteo scores are close", () => {
    const list = [
      makeEntry({
        slotDatetime: "2026-12-24T00:00:00Z",
        verdict: "match",
        actualCondition: "cloudy",
        external: {
          weatherCode: 3,
          weatherDesc: "Berawan",
          mood: "cloudy",
          rainTier: "none",
          temperature: 30,
          precipitationProbability: 10,
          predictsRain: false,
        },
      }),
      makeEntry({
        slotDatetime: "2026-12-24T03:00:00Z",
        verdict: "match",
        actualCondition: "cloudy",
        external: {
          weatherCode: 2,
          weatherDesc: "Cerah Berawan",
          mood: "partly",
          rainTier: "none",
          temperature: 30,
          precipitationProbability: 10,
          predictsRain: false,
        },
      }),
      makeEntry({
        slotDatetime: "2026-12-24T06:00:00Z",
        verdict: "match",
        actualCondition: "cloudy",
        external: {
          weatherCode: 3,
          weatherDesc: "Berawan",
          mood: "cloudy",
          rainTier: "none",
          temperature: 30,
          precipitationProbability: 10,
          predictsRain: false,
        },
      }),
    ];

    const summary = summarizeLocationCalibration(list, "31.71.01.1001");
    expect(summary.preferredSource).toBe("tie");
  });

  it("detects warmer and cooler temperature feel bias", () => {
    const warmList = [
      makeEntry({ slotDatetime: "2026-12-24T00:00:00Z", actualTempFeel: "warmer" }),
      makeEntry({ slotDatetime: "2026-12-24T03:00:00Z", actualTempFeel: "warmer" }),
      makeEntry({ slotDatetime: "2026-12-24T06:00:00Z", actualTempFeel: "accurate" }),
    ];
    expect(summarizeLocationCalibration(warmList, "31.71.01.1001").tempFeelBias).toBe("warmer");

    const coolList = [
      makeEntry({ slotDatetime: "2026-12-24T00:00:00Z", actualTempFeel: "cooler" }),
      makeEntry({ slotDatetime: "2026-12-24T03:00:00Z", actualTempFeel: "cooler" }),
      makeEntry({ slotDatetime: "2026-12-24T06:00:00Z", actualTempFeel: "cooler" }),
    ];
    expect(summarizeLocationCalibration(coolList, "31.71.01.1001").tempFeelBias).toBe("cooler");
  });

  it("excludes unspecified mismatch from pairwise comparedCount and isolates by adm4", () => {
    const list = [
      makeEntry({
        adm4: "31.71.01.1001",
        slotDatetime: "2026-12-24T00:00:00Z",
        verdict: "mismatch",
        actualCondition: null,
        external: {
          weatherCode: 3,
          weatherDesc: "Berawan",
          mood: "cloudy",
          rainTier: "none",
          temperature: 30,
          precipitationProbability: 10,
          predictsRain: false,
        },
      }),
      makeEntry({
        adm4: "31.71.01.1001",
        slotDatetime: "2026-12-24T03:00:00Z",
        verdict: "match",
        actualCondition: "cloudy",
        external: {
          weatherCode: 3,
          weatherDesc: "Berawan",
          mood: "cloudy",
          rainTier: "none",
          temperature: 30,
          precipitationProbability: 10,
          predictsRain: false,
        },
      }),
      makeEntry({
        adm4: "32.73.01.1001",
        desa: "Braga",
        slotDatetime: "2026-12-24T06:00:00Z",
        verdict: "match",
        actualCondition: "cloudy",
        external: {
          weatherCode: 3,
          weatherDesc: "Berawan",
          mood: "cloudy",
          rainTier: "none",
          temperature: 25,
          precipitationProbability: 10,
          predictsRain: false,
        },
      }),
    ];

    const jakarta = summarizeLocationCalibration(list, "31.71.01.1001");
    expect(jakarta.total).toBe(2);
    expect(jakarta.comparedCount).toBe(1);
    expect(jakarta.rainEvaluatedCount).toBe(1);

    const bandung = summarizeLocationCalibration(list, "32.73.01.1001");
    expect(bandung.total).toBe(1);
    expect(bandung.matches).toBe(1);
  });
});
