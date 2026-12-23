import { fetchWithTimeout } from "@/lib/fetch-timeout";

const OPEN_METEO_MARINE_ENDPOINT = "https://marine-api.open-meteo.com/v1/marine";
const MARINE_TTL_MS = 30 * 60_000;

export type OpenMeteoMarineCurrent = {
  waveHeight: number | null;
  waveDirection: number | null;
  wavePeriod: number | null;
  seaSurfaceTemperature: number | null;
  swellWaveHeight: number | null;
  fetchedAt: number;
};

type CacheEntry<T> = {
  expiresAt: number;
  promise: Promise<T>;
};

const marineCache = new Map<string, CacheEntry<OpenMeteoMarineCurrent | null>>();

function finiteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

type OpenMeteoMarineRaw = {
  current?: {
    wave_height?: number | null;
    wave_direction?: number | null;
    wave_period?: number | null;
    sea_surface_temperature?: number | null;
    swell_wave_height?: number | null;
  };
};

export async function getOpenMeteoMarine(
  lat: number,
  lon: number,
  timezone = "auto",
  options?: { forceRefresh?: boolean },
): Promise<OpenMeteoMarineCurrent | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0)) {
    return null;
  }

  const latKey = lat.toFixed(4);
  const lonKey = lon.toFixed(4);
  const tzParam = timezone?.trim() || "auto";
  const cacheKey = `open-meteo-marine:${latKey},${lonKey},${tzParam}`;

  const now = Date.now();
  const existing = marineCache.get(cacheKey);
  if (!options?.forceRefresh && existing && existing.expiresAt > now) {
    return existing.promise;
  }

  const promise = (async () => {
    const params = new URLSearchParams({
      latitude: latKey,
      longitude: lonKey,
      current:
        "wave_height,wave_direction,wave_period,sea_surface_temperature,swell_wave_height",
      cell_selection: "sea",
      timezone: tzParam,
    });

    const response = await fetchWithTimeout(`${OPEN_METEO_MARINE_ENDPOINT}?${params.toString()}`, {
      cache: options?.forceRefresh ? "no-cache" : undefined,
      retries: 1,
    });
    if (!response.ok) {
      throw new Error(`Open-Meteo Marine ${response.status}`);
    }

    const payload = (await response.json()) as OpenMeteoMarineRaw;
    const waveHeight = finiteOrNull(payload.current?.wave_height);
    const waveDirection = finiteOrNull(payload.current?.wave_direction);
    const wavePeriod = finiteOrNull(payload.current?.wave_period);
    const seaSurfaceTemperature = finiteOrNull(payload.current?.sea_surface_temperature);
    const swellWaveHeight = finiteOrNull(payload.current?.swell_wave_height);

    // Inland locations return null marine values from Open-Meteo.
    if (waveHeight === null && seaSurfaceTemperature === null) {
      return null;
    }

    return {
      waveHeight,
      waveDirection,
      wavePeriod,
      seaSurfaceTemperature,
      swellWaveHeight,
      fetchedAt: Date.now(),
    };
  })().catch((error) => {
    const current = marineCache.get(cacheKey);
    if (current?.promise === promise) {
      marineCache.delete(cacheKey);
    }
    throw error;
  });

  marineCache.set(cacheKey, { expiresAt: now + MARINE_TTL_MS, promise });
  return promise;
}

export function waveCategoryTone(
  waveCat: string,
  waveHeight: number | null,
): "calm" | "moderate" | "high" {
  const normalized = waveCat.toLowerCase();
  if (
    /sangat tinggi|ekstrem|extreme|tinggi/.test(normalized) ||
    (waveHeight !== null && waveHeight >= 2.5)
  ) {
    return "high";
  }
  if (/sedang/.test(normalized) || (waveHeight !== null && waveHeight >= 1.25)) {
    return "moderate";
  }
  return "calm";
}

const COMPASS_LABELS_ID = [
  "Utara",
  "Timur Laut",
  "Timur",
  "Tenggara",
  "Selatan",
  "Barat Daya",
  "Barat",
  "Barat Laut",
] as const;

export function formatWaveDirection(deg: number): string {
  if (!Number.isFinite(deg)) return "-";
  const normalized = ((deg % 360) + 360) % 360;
  const index = Math.round(normalized / 45) % 8;
  return COMPASS_LABELS_ID[index];
}
