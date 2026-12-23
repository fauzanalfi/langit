import { fetchWithTimeout } from "@/lib/fetch-timeout";
import type { WeatherMood } from "@/lib/weather-theme";

export type RainTier = "none" | "light" | "moderate" | "heavy" | "storm";

export type OpenMeteoHourlyPoint = {
  timestampMs: number;
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  precipitationProbability: number | null;
  precipitationMm: number;
  weatherCode: number;
  cloudCover: number;
  windSpeed: number;
  windDirection: number;
  windGusts: number;
  uvIndex: number | null;
};

export type OpenMeteoForecast = {
  latitude: number;
  longitude: number;
  timezone: string;
  fetchedAt: number;
  hourly: OpenMeteoHourlyPoint[];
  source: {
    name: "Open-Meteo";
    modelsLabel: string;
    url: string;
  };
};

type CacheEntry<T> = {
  expiresAt: number;
  promise: Promise<T>;
};

const OPEN_METEO_ENDPOINT = "https://api.open-meteo.com/v1/forecast";
const OPEN_METEO_TTL_MS = 10 * 60_000;

const responseCache = new Map<string, CacheEntry<OpenMeteoForecast>>();

function cached(
  key: string,
  loader: () => Promise<OpenMeteoForecast>,
  forceRefresh = false,
): Promise<OpenMeteoForecast> {
  const now = Date.now();
  const existing = responseCache.get(key);
  if (!forceRefresh && existing && existing.expiresAt > now) {
    return existing.promise;
  }

  const promise = loader().catch((error) => {
    const current = responseCache.get(key);
    if (current?.promise === promise) {
      responseCache.delete(key);
    }
    throw error;
  });

  responseCache.set(key, { expiresAt: now + OPEN_METEO_TTL_MS, promise });
  return promise;
}

type OpenMeteoRawResponse = {
  latitude?: number;
  longitude?: number;
  timezone?: string;
  hourly?: {
    time?: Array<number | null>;
    temperature_2m?: Array<number | null>;
    relative_humidity_2m?: Array<number | null>;
    apparent_temperature?: Array<number | null>;
    precipitation_probability?: Array<number | null>;
    precipitation?: Array<number | null>;
    weather_code?: Array<number | null>;
    cloud_cover?: Array<number | null>;
    wind_speed_10m?: Array<number | null>;
    wind_direction_10m?: Array<number | null>;
    wind_gusts_10m?: Array<number | null>;
    uv_index?: Array<number | null>;
  };
};

function finiteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function finiteOrFallback(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function wmoWeatherInfo(code: number): {
  desc: string;
  mood: WeatherMood;
  rainTier: RainTier;
} {
  switch (code) {
    case 0:
      return { desc: "Cerah", mood: "clear", rainTier: "none" };
    case 1:
      return { desc: "Umumnya Cerah", mood: "clear", rainTier: "none" };
    case 2:
      return { desc: "Cerah Berawan", mood: "partly", rainTier: "none" };
    case 3:
      return { desc: "Berawan", mood: "cloudy", rainTier: "none" };
    case 45:
    case 48:
      return { desc: "Berkabut", mood: "fog", rainTier: "none" };
    case 51:
      return { desc: "Gerimis Ringan", mood: "rain", rainTier: "light" };
    case 53:
      return { desc: "Gerimis", mood: "rain", rainTier: "light" };
    case 55:
      return { desc: "Gerimis Lebat", mood: "rain", rainTier: "moderate" };
    case 56:
    case 57:
      return { desc: "Gerimis Dingin", mood: "rain", rainTier: "light" };
    case 61:
    case 80:
      return { desc: "Hujan Ringan", mood: "rain", rainTier: "light" };
    case 63:
    case 81:
      return { desc: "Hujan Sedang", mood: "rain", rainTier: "moderate" };
    case 65:
    case 82:
      return { desc: "Hujan Lebat", mood: "rain", rainTier: "heavy" };
    case 66:
    case 67:
      return { desc: "Hujan Dingin", mood: "rain", rainTier: "moderate" };
    case 71:
    case 73:
    case 75:
    case 77:
    case 85:
    case 86:
      return { desc: "Salju", mood: "rain", rainTier: "moderate" };
    case 95:
      return { desc: "Hujan Petir", mood: "storm", rainTier: "storm" };
    case 96:
    case 99:
      return { desc: "Badai Petir", mood: "storm", rainTier: "storm" };
    default:
      return { desc: "Berawan", mood: "cloudy", rainTier: "none" };
  }
}

export async function getOpenMeteoForecast(
  lat: number,
  lon: number,
  timezone = "auto",
  options?: { forceRefresh?: boolean },
): Promise<OpenMeteoForecast> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0)) {
    throw new Error("Koordinat lokasi tidak valid untuk Open-Meteo.");
  }

  const latKey = lat.toFixed(4);
  const lonKey = lon.toFixed(4);
  const tzParam = timezone?.trim() || "auto";
  const cacheKey = `open-meteo:${latKey},${lonKey},${tzParam}`;

  return cached(
    cacheKey,
    async () => {
      const params = new URLSearchParams({
        latitude: latKey,
        longitude: lonKey,
        hourly: [
          "temperature_2m",
          "relative_humidity_2m",
          "apparent_temperature",
          "precipitation_probability",
          "precipitation",
          "weather_code",
          "cloud_cover",
          "wind_speed_10m",
          "wind_direction_10m",
          "wind_gusts_10m",
          "uv_index",
        ].join(","),
        timeformat: "unixtime",
        timezone: tzParam,
        wind_speed_unit: "kmh",
        temperature_unit: "celsius",
        precipitation_unit: "mm",
        past_days: "1",
        forecast_days: "5",
      });

      const response = await fetchWithTimeout(`${OPEN_METEO_ENDPOINT}?${params.toString()}`, {
        cache: options?.forceRefresh ? "no-cache" : undefined,
        retries: 1,
      });

      if (!response.ok) {
        throw new Error(`Open-Meteo ${response.status}`);
      }

      const payload = (await response.json()) as OpenMeteoRawResponse;
      const hourlyRaw = payload.hourly;
      const times = hourlyRaw?.time ?? [];
      const hourly: OpenMeteoHourlyPoint[] = [];

      for (let i = 0; i < times.length; i += 1) {
        const unixSeconds = finiteOrNull(times[i]);
        const temp = finiteOrNull(hourlyRaw?.temperature_2m?.[i]);
        if (unixSeconds === null || temp === null) continue;

        const apparent = finiteOrFallback(hourlyRaw?.apparent_temperature?.[i], temp);
        const windSpeed = finiteOrFallback(hourlyRaw?.wind_speed_10m?.[i], 0);

        hourly.push({
          timestampMs: unixSeconds * 1000,
          temperature: temp,
          apparentTemperature: apparent,
          humidity: finiteOrFallback(hourlyRaw?.relative_humidity_2m?.[i], 0),
          precipitationProbability: finiteOrNull(hourlyRaw?.precipitation_probability?.[i]),
          precipitationMm: Math.max(0, finiteOrFallback(hourlyRaw?.precipitation?.[i], 0)),
          weatherCode: finiteOrFallback(hourlyRaw?.weather_code?.[i], 3),
          cloudCover: finiteOrFallback(hourlyRaw?.cloud_cover?.[i], 0),
          windSpeed,
          windDirection: finiteOrFallback(hourlyRaw?.wind_direction_10m?.[i], 0),
          windGusts: Math.max(windSpeed, finiteOrFallback(hourlyRaw?.wind_gusts_10m?.[i], windSpeed)),
          uvIndex: finiteOrNull(hourlyRaw?.uv_index?.[i]),
        });
      }

      if (hourly.length === 0) {
        throw new Error("Data prakiraan Open-Meteo kosong.");
      }

      return {
        latitude: finiteOrFallback(payload.latitude, lat),
        longitude: finiteOrFallback(payload.longitude, lon),
        timezone: payload.timezone || tzParam,
        fetchedAt: Date.now(),
        hourly,
        source: {
          name: "Open-Meteo",
          modelsLabel: "ECMWF IFS · ICON · GFS",
          url: "https://open-meteo.com/",
        },
      };
    },
    options?.forceRefresh,
  );
}
