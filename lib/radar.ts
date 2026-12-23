import { fetchWithTimeout } from "@/lib/fetch-timeout";

const RAINVIEWER_MAPS_URL = "https://api.rainviewer.com/public/weather-maps.json";
const RADAR_TTL_MS = 5 * 60_000;

export type RadarFrame = {
  time: number;
  path: string;
};

export type RadarMapsData = {
  host: string;
  generated: number;
  frames: RadarFrame[];
};

type CacheEntry = {
  expiresAt: number;
  promise: Promise<RadarMapsData>;
};

let radarCache: CacheEntry | null = null;

type RainViewerRaw = {
  host?: string;
  generated?: number;
  radar?: {
    past?: Array<{ time?: number; path?: string }>;
  };
};

export async function getRainViewerFrames(options?: {
  forceRefresh?: boolean;
}): Promise<RadarMapsData> {
  const now = Date.now();
  if (!options?.forceRefresh && radarCache && radarCache.expiresAt > now) {
    return radarCache.promise;
  }

  const promise = (async () => {
    const response = await fetchWithTimeout(RAINVIEWER_MAPS_URL, {
      cache: options?.forceRefresh ? "no-cache" : undefined,
      retries: 1,
    });
    if (!response.ok) {
      throw new Error(`RainViewer ${response.status}`);
    }
    const payload = (await response.json()) as RainViewerRaw;
    const host =
      typeof payload.host === "string" && payload.host.startsWith("https://")
        ? payload.host.replace(/\/+$/, "")
        : "https://tilecache.rainviewer.com";
    const past = Array.isArray(payload.radar?.past) ? payload.radar.past : [];
    const frames: RadarFrame[] = past
      .filter(
        (item): item is RadarFrame =>
          typeof item?.time === "number" &&
          Number.isFinite(item.time) &&
          typeof item?.path === "string" &&
          item.path.startsWith("/"),
      )
      .map((item) => ({ time: item.time, path: item.path }));

    return {
      host,
      generated:
        typeof payload.generated === "number" && Number.isFinite(payload.generated)
          ? payload.generated
          : Math.floor(Date.now() / 1000),
      frames,
    };
  })().catch((error) => {
    if (radarCache?.promise === promise) {
      radarCache = null;
    }
    throw error;
  });

  radarCache = { expiresAt: now + RADAR_TTL_MS, promise };
  return promise;
}

/**
 * RainViewer 2026 API uses color scheme 2 (Universal Blue) and max native zoom 7.
 */
export function buildRainViewerTileUrl(host: string, framePath: string): string {
  const cleanHost = host.replace(/\/+$/, "");
  const cleanPath = framePath.startsWith("/") ? framePath : `/${framePath}`;
  return `${cleanHost}${cleanPath}/256/{z}/{x}/{y}/2/1_1.png`;
}
