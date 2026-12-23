import { getBmkgPm25Stations } from "@/lib/bmkg";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { calculateDistanceKm } from "@/lib/emergency-alerts";
import type { BmkgPm25Station, Village } from "@/lib/types";

const OPEN_METEO_AQ_ENDPOINT = "https://air-quality-api.open-meteo.com/v1/air-quality";
const AQ_TTL_MS = 15 * 60_000;
const NEARBY_BMKG_MAX_KM = 50;

export type AirQualityTone =
  | "good"
  | "moderate"
  | "unhealthy"
  | "very_unhealthy"
  | "hazardous"
  | "unknown";

export type AirQualityCategory = {
  label: string;
  tone: AirQualityTone;
  guidance: string;
};

export type OpenMeteoAirQualityHourly = {
  timestampMs: number;
  pm25: number | null;
  usAqi: number | null;
};

export type OpenMeteoAirQuality = {
  pm25: number | null;
  pm10: number | null;
  usAqi: number | null;
  europeanAqi: number | null;
  ozone: number | null;
  no2: number | null;
  fetchedAt: number;
  hourly: OpenMeteoAirQualityHourly[];
};

export type AirQualityReport = {
  bmkgStation: {
    station: BmkgPm25Station;
    distanceKm: number;
    isNearby: boolean;
  } | null;
  openMeteo: OpenMeteoAirQuality | null;
  effectivePm25: number | null;
  sourceLabel: string;
  category: AirQualityCategory;
  fetchedAt: number;
};

type CacheEntry<T> = {
  expiresAt: number;
  promise: Promise<T>;
};

const aqCache = new Map<string, CacheEntry<OpenMeteoAirQuality>>();

function finiteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function classifyPm25(pm25: number | null): AirQualityCategory {
  if (pm25 === null || !Number.isFinite(pm25)) {
    return {
      label: "Tidak tersedia",
      tone: "unknown",
      guidance: "Data konsentrasi PM2.5 sementara belum tersedia untuk lokasi ini.",
    };
  }
  if (pm25 <= 15.5) {
    return {
      label: "Baik",
      tone: "good",
      guidance: "Kualitas udara bersih dan nyaman untuk aktivitas maupun olahraga luar ruangan.",
    };
  }
  if (pm25 <= 55.4) {
    return {
      label: "Sedang",
      tone: "moderate",
      guidance: "Masih dapat diterima untuk umum. Kelompok sensitif sebaiknya membatasi olahraga berat terlalu lama.",
    };
  }
  if (pm25 <= 150.4) {
    return {
      label: "Tidak Sehat",
      tone: "unhealthy",
      guidance: "Disarankan memakai masker saat di luar ruangan dan mengurangi aktivitas fisik berat.",
    };
  }
  if (pm25 <= 250.4) {
    return {
      label: "Sangat Tidak Sehat",
      tone: "very_unhealthy",
      guidance: "Hindari aktivitas luar ruangan yang tidak perlu. Tutup ventilasi dan gunakan masker penyaring (KF94/N95).",
    };
  }
  return {
    label: "Berbahaya",
    tone: "hazardous",
    guidance: "Tetap berada di dalam ruangan tertutup dan ikuti arahan kesehatan setempat.",
  };
}

function cachedAq(
  key: string,
  loader: () => Promise<OpenMeteoAirQuality>,
  forceRefresh = false,
): Promise<OpenMeteoAirQuality> {
  const now = Date.now();
  const existing = aqCache.get(key);
  if (!forceRefresh && existing && existing.expiresAt > now) {
    return existing.promise;
  }

  const promise = loader().catch((error) => {
    const current = aqCache.get(key);
    if (current?.promise === promise) {
      aqCache.delete(key);
    }
    throw error;
  });

  aqCache.set(key, { expiresAt: now + AQ_TTL_MS, promise });
  return promise;
}

type OpenMeteoAqRaw = {
  current?: {
    pm2_5?: number | null;
    pm10?: number | null;
    us_aqi?: number | null;
    european_aqi?: number | null;
    ozone?: number | null;
    nitrogen_dioxide?: number | null;
  };
  hourly?: {
    time?: Array<number | null>;
    pm2_5?: Array<number | null>;
    us_aqi?: Array<number | null>;
  };
};

export async function getOpenMeteoAirQuality(
  lat: number,
  lon: number,
  timezone = "auto",
  options?: { forceRefresh?: boolean },
): Promise<OpenMeteoAirQuality> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0)) {
    throw new Error("Koordinat tidak valid untuk data kualitas udara.");
  }

  const latKey = lat.toFixed(4);
  const lonKey = lon.toFixed(4);
  const tzParam = timezone?.trim() || "auto";
  const cacheKey = `open-meteo-aq:${latKey},${lonKey},${tzParam}`;

  return cachedAq(
    cacheKey,
    async () => {
      const params = new URLSearchParams({
        latitude: latKey,
        longitude: lonKey,
        current: "pm2_5,pm10,us_aqi,european_aqi,ozone,nitrogen_dioxide",
        hourly: "pm2_5,us_aqi",
        forecast_days: "2",
        timezone: tzParam,
        timeformat: "unixtime",
      });

      const response = await fetchWithTimeout(`${OPEN_METEO_AQ_ENDPOINT}?${params.toString()}`, {
        cache: options?.forceRefresh ? "no-cache" : undefined,
        retries: 1,
      });
      if (!response.ok) {
        throw new Error(`Open-Meteo AQ ${response.status}`);
      }

      const payload = (await response.json()) as OpenMeteoAqRaw;
      const times = payload.hourly?.time ?? [];
      const hourly: OpenMeteoAirQualityHourly[] = [];

      for (let i = 0; i < times.length; i += 1) {
        const unixSeconds = finiteOrNull(times[i]);
        if (unixSeconds === null) continue;
        hourly.push({
          timestampMs: unixSeconds * 1000,
          pm25: finiteOrNull(payload.hourly?.pm2_5?.[i]),
          usAqi: finiteOrNull(payload.hourly?.us_aqi?.[i]),
        });
      }

      return {
        pm25: finiteOrNull(payload.current?.pm2_5),
        pm10: finiteOrNull(payload.current?.pm10),
        usAqi: finiteOrNull(payload.current?.us_aqi),
        europeanAqi: finiteOrNull(payload.current?.european_aqi),
        ozone: finiteOrNull(payload.current?.ozone),
        no2: finiteOrNull(payload.current?.nitrogen_dioxide),
        fetchedAt: Date.now(),
        hourly,
      };
    },
    options?.forceRefresh,
  );
}

function findNearestBmkgStation(
  stations: BmkgPm25Station[],
  lat: number,
  lon: number,
): AirQualityReport["bmkgStation"] {
  let best: BmkgPm25Station | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const station of stations) {
    if (!Number.isFinite(station.lat) || !Number.isFinite(station.lon)) continue;
    const distanceKm = calculateDistanceKm(lat, lon, station.lat, station.lon);
    if (distanceKm < bestDistance) {
      best = station;
      bestDistance = distanceKm;
    }
  }

  if (!best || !Number.isFinite(bestDistance)) return null;
  return {
    station: best,
    distanceKm: bestDistance,
    isNearby: bestDistance <= NEARBY_BMKG_MAX_KM,
  };
}

export async function getAirQualityForLocation(
  location: Pick<Village, "lat" | "lon"> & { timezone?: string },
  options?: { forceRefresh?: boolean },
): Promise<AirQualityReport> {
  const [bmkgResult, aqResult] = await Promise.allSettled([
    getBmkgPm25Stations({ forceRefresh: options?.forceRefresh }),
    getOpenMeteoAirQuality(location.lat, location.lon, location.timezone ?? "auto", {
      forceRefresh: options?.forceRefresh,
    }),
  ]);

  const stations = bmkgResult.status === "fulfilled" ? bmkgResult.value : [];
  const bmkgStation = findNearestBmkgStation(stations, location.lat, location.lon);
  const openMeteo = aqResult.status === "fulfilled" ? aqResult.value : null;

  let effectivePm25: number | null = null;
  let sourceLabel = "Belum tersedia";

  if (bmkgStation?.isNearby && Number.isFinite(bmkgStation.station.pm25)) {
    effectivePm25 = bmkgStation.station.pm25;
    sourceLabel = `Stasiun BMKG ${bmkgStation.station.location}`;
  } else if (openMeteo?.pm25 !== null && openMeteo?.pm25 !== undefined) {
    effectivePm25 = openMeteo.pm25;
    sourceLabel = "Model CAMS (Open-Meteo)";
  } else if (bmkgStation && Number.isFinite(bmkgStation.station.pm25)) {
    effectivePm25 = bmkgStation.station.pm25;
    sourceLabel = `Stasiun BMKG ${bmkgStation.station.location}`;
  }

  return {
    bmkgStation,
    openMeteo,
    effectivePm25,
    sourceLabel,
    category: classifyPm25(effectivePm25),
    fetchedAt: Date.now(),
  };
}
