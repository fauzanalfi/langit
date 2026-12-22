import { buildSummary } from "@/lib/summary";
import type {
  Earthquake,
  ForecastDay,
  ForecastResponse,
  ForecastSlot,
  Village,
  WarningsResponse,
  WeatherWarning,
} from "@/lib/types";

const BMKG_FORECAST = "https://www.bmkg.go.id/publik/cuaca";
const BMKG_QUAKE = "https://www.bmkg.go.id/publik/gempa";
const BMKG_QUAKE_FELT = "https://www.bmkg.go.id/publik/gempa/dirasakan";
const BMKG_NOWCAST = "https://www.bmkg.go.id/alerts/nowcast/id/rss.xml";

const ADM4_PATTERN = /^\d{2}\.\d{2}\.\d{2}\.\d{4}$/;

const FORECAST_TTL_MS = 5 * 60_000;
const EARTHQUAKE_TTL_MS = 2 * 60_000;
const WARNING_TTL_MS = 2 * 60_000;

type CacheEntry<T> = {
  expiresAt: number;
  promise: Promise<T>;
};

const responseCache = new Map<string, CacheEntry<unknown>>();

function cached<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  forceRefresh = false,
): Promise<T> {
  const now = Date.now();
  const existing = responseCache.get(key) as CacheEntry<T> | undefined;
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

  responseCache.set(key, { expiresAt: now + ttlMs, promise });
  return promise;
}

type BmkgSlot = {
  datetime?: string;
  local_datetime?: string;
  t?: number;
  hu?: number;
  weather?: number;
  weather_desc?: string;
  ws?: number;
  wd?: string;
  wd_to?: string;
  wd_deg?: number;
  tcc?: number;
  vs_text?: string | null;
  image?: string | null;
  analysis_date?: string;
};

type BmkgForecast = {
  lokasi?: {
    adm4?: string;
    desa?: string;
    kecamatan?: string;
    kotkab?: string;
    provinsi?: string;
    lat?: number;
    lon?: number;
    timezone?: string;
  };
  data?: Array<{
    cuaca?: BmkgSlot[][];
  }>;
};

type BmkgQuake = {
  Tanggal?: string;
  Jam?: string;
  DateTime?: string;
  Coordinates?: string;
  Magnitude?: string;
  Kedalaman?: string;
  Wilayah?: string;
  Potensi?: string;
  Dirasakan?: string;
  Shakemap?: string;
};

export function isAdm4(value: string) {
  return ADM4_PATTERN.test(value);
}

async function fetchText(url: string, forceRefresh = false) {
  const response = await fetch(url, forceRefresh ? { cache: "no-cache" } : undefined);
  if (!response.ok) {
    throw new Error(`BMKG ${response.status}`);
  }
  return response.text();
}

function slotFromBmkg(slot: BmkgSlot): ForecastSlot | null {
  if (!slot.datetime || typeof slot.t !== "number" || typeof slot.weather !== "number") {
    return null;
  }
  return {
    datetime: slot.datetime,
    localDatetime: slot.local_datetime ?? slot.datetime,
    temperature: slot.t,
    humidity: slot.hu ?? 0,
    weather: slot.weather,
    weatherDesc: slot.weather_desc ?? "Tidak diketahui",
    windSpeed: slot.ws ?? 0,
    windFrom: slot.wd ?? "-",
    windTo: slot.wd_to ?? "-",
    windDeg: slot.wd_deg ?? 0,
    cloudCover: slot.tcc ?? 0,
    visibility: slot.vs_text ?? null,
    image: slot.image ?? null,
  };
}

function dayLabel(localDatetime: string, timeZone: string) {
  const date = new Date(localDatetime.replace(" ", "T"));
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone,
  }).format(date);
}

function dominantWeather(slots: ForecastSlot[]) {
  const counts = new Map<number, { count: number; desc: string }>();
  for (const slot of slots) {
    const current = counts.get(slot.weather) ?? { count: 0, desc: slot.weatherDesc };
    current.count += 1;
    counts.set(slot.weather, current);
  }
  return [...counts.entries()].sort((a, b) => b[1].count - a[1].count)[0];
}

function nearestSlot(slots: ForecastSlot[], now = Date.now()) {
  return slots.reduce((best, slot) => {
    const bestDelta = Math.abs(new Date(best.datetime).getTime() - now);
    const delta = Math.abs(new Date(slot.datetime).getTime() - now);
    return delta < bestDelta ? slot : best;
  });
}

export async function getForecast(
  adm4: string,
  options?: { forceRefresh?: boolean },
): Promise<ForecastResponse> {
  if (!isAdm4(adm4)) {
    throw new Error("Kode kelurahan tidak valid.");
  }

  return cached(
    `forecast:${adm4}`,
    FORECAST_TTL_MS,
    async () => {
      const payload = JSON.parse(
        await fetchText(`${BMKG_FORECAST}/${encodeURIComponent(adm4)}`, options?.forceRefresh),
      ) as BmkgForecast;
      const location = payload.lokasi;
      const groups = payload.data?.[0]?.cuaca ?? [];
      const rawSlots = groups.flat();
      const slots = rawSlots
        .map(slotFromBmkg)
        .filter((slot): slot is ForecastSlot => slot !== null);

      if (!location?.adm4 || slots.length === 0) {
        throw new Error("Prakiraan BMKG tidak tersedia");
      }

      const timezone = location.timezone?.includes("/") ? location.timezone : "Asia/Jakarta";
      const current = nearestSlot(slots);
      const days: ForecastDay[] = groups
        .map((group) => group.map(slotFromBmkg).filter((slot): slot is ForecastSlot => slot !== null))
        .filter((group) => group.length > 0)
        .map((group) => {
          const temps = group.map((slot) => slot.temperature);
          const dominant = dominantWeather(group);
          const date = group[0].localDatetime.slice(0, 10);
          return {
            date,
            label: dayLabel(group[0].localDatetime, timezone),
            minTemp: Math.min(...temps),
            maxTemp: Math.max(...temps),
            weather: dominant?.[0] ?? group[0].weather,
            weatherDesc: dominant?.[1].desc ?? group[0].weatherDesc,
            slots: group,
          };
        });

      const village: Village & { timezone: string } = {
        adm4: location.adm4,
        desa: location.desa ?? "",
        kecamatan: location.kecamatan ?? "",
        kotkab: location.kotkab ?? "",
        provinsi: location.provinsi ?? "",
        lat: location.lat ?? 0,
        lon: location.lon ?? 0,
        timezone,
      };

      return {
        location: village,
        analysisDate: rawSlots.find((slot) => Boolean(slot.analysis_date))?.analysis_date ?? null,
        fetchedAt: Date.now(),
        current,
        slots,
        days,
        summary: buildSummary(slots, current),
        source: {
          name: "BMKG",
          url: "https://www.bmkg.go.id/cuaca/prakiraan-cuaca",
        },
      };
    },
    options?.forceRefresh,
  );
}

function parseCoordinates(value?: string) {
  if (!value) return { lat: null, lon: null };
  const [lat, lon] = value.split(",").map((part) => Number(part.trim()));
  return {
    lat: Number.isFinite(lat) ? lat : null,
    lon: Number.isFinite(lon) ? lon : null,
  };
}

function mapQuake(item: BmkgQuake): Earthquake {
  const coords = parseCoordinates(item.Coordinates);
  return {
    datetime: item.DateTime ?? "",
    dateLabel: item.Tanggal ?? "",
    timeLabel: item.Jam ?? "",
    magnitude: item.Magnitude ?? "-",
    depth: item.Kedalaman ?? "-",
    region: item.Wilayah ?? "Wilayah tidak tersedia",
    felt: item.Dirasakan ?? null,
    potential: item.Potensi ?? null,
    lat: coords.lat,
    lon: coords.lon,
    shakemap: item.Shakemap ? `https://cdn.bmkg.go.id/${item.Shakemap}` : null,
  };
}

export async function getEarthquakes(options?: { forceRefresh?: boolean }) {
  return cached(
    "earthquakes",
    EARTHQUAKE_TTL_MS,
    async () => {
      const [latestText, feltText] = await Promise.all([
        fetchText(BMKG_QUAKE, options?.forceRefresh),
        fetchText(BMKG_QUAKE_FELT, options?.forceRefresh),
      ]);
      const latest = JSON.parse(latestText) as { Infogempa?: { gempa?: BmkgQuake } };
      const felt = JSON.parse(feltText) as { Infogempa?: { gempa?: BmkgQuake[] } };

      return {
        latest: latest.Infogempa?.gempa ? mapQuake(latest.Infogempa.gempa) : null,
        felt: (felt.Infogempa?.gempa ?? []).slice(0, 5).map(mapQuake),
        source: {
          name: "BMKG",
          url: "https://www.bmkg.go.id/gempabumi/gempabumi-terkini",
        },
      };
    },
    options?.forceRefresh,
  );
}

function decodeXml(value: string) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function tagValue(xml: string, tag: string) {
  const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return match ? decodeXml(match[1]) : "";
}

function rssItems(xml: string) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].map((match) => match[1]);
}

function pointInPolygon(lat: number, lon: number, polygon: Array<[number, number]>) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [latI, lonI] = polygon[i];
    const [latJ, lonJ] = polygon[j];
    const intersects =
      lonI > lon !== lonJ > lon &&
      lat < ((latJ - latI) * (lon - lonI)) / (lonJ - lonI || Number.EPSILON) + latI;
    if (intersects) inside = !inside;
  }
  return inside;
}

function parsePolygons(xml: string) {
  return [...xml.matchAll(/<polygon>([\s\S]*?)<\/polygon>/gi)].map((match) =>
    match[1]
      .trim()
      .split(/\s+/)
      .map((pair) => {
        const [lat, lon] = pair.split(",").map(Number);
        return [lat, lon] as [number, number];
      })
      .filter(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon)),
  );
}

function normalizeName(value: string) {
  return value
    .toUpperCase()
    .replace(/DAERAH KHUSUS IBUKOTA|DAERAH ISTIMEWA/g, " ")
    .replace(/\bKEP\.?(?=\s|$)/g, "KEPULAUAN")
    .replace(/KABUPATEN|KOTA ADMINISTRASI|KOTA|ADMINISTRASI/g, " ")
    .replace(/\b(DKI|DI)\b/g, " ")
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

export async function getWarningsForLocation(
  location: {
    desa: string;
    kecamatan: string;
    provinsi: string;
    lat: number;
    lon: number;
  },
  options?: { forceRefresh?: boolean },
): Promise<WarningsResponse> {
  const rss = await cached(
    "nowcast-rss",
    WARNING_TTL_MS,
    () => fetchText(BMKG_NOWCAST, options?.forceRefresh),
    options?.forceRefresh,
  );
  const updatedAt = tagValue(rss, "lastBuildDate") || null;
  const items = rssItems(rss);
  const provinceNeedle = normalizeName(location.provinsi);
  const candidates = items.filter((item) => {
    const haystack = normalizeName(`${tagValue(item, "title")} ${tagValue(item, "description")}`);
    return provinceNeedle.length > 0 && haystack.includes(provinceNeedle);
  });

  const warnings: WeatherWarning[] = [];
  for (const item of candidates) {
    const link = tagValue(item, "link");
    if (!link.startsWith("https://www.bmkg.go.id/alerts/nowcast/")) continue;
    try {
      const cap = await cached(
        `cap:${link}`,
        WARNING_TTL_MS,
        () => fetchText(link, options?.forceRefresh),
        options?.forceRefresh,
      );
      const description = tagValue(cap, "description") || tagValue(item, "description");
      const names = normalizeName(description);
      const kecamatan = normalizeName(location.kecamatan);
      const desa = normalizeName(location.desa);
      const named =
        (kecamatan.length > 2 && names.includes(kecamatan)) ||
        (desa.length > 2 && names.includes(desa));
      const polygons = parsePolygons(cap);
      const inside = polygons.some((polygon) => pointInPolygon(location.lat, location.lon, polygon));
      if (!named && !inside) continue;

      warnings.push({
        id: tagValue(cap, "identifier") || link,
        headline: tagValue(cap, "headline") || tagValue(item, "title"),
        event: tagValue(cap, "event") || "Peringatan dini cuaca",
        description,
        province: tagValue(cap, "areaDesc") || location.provinsi,
        effective: tagValue(cap, "effective") || null,
        expires: tagValue(cap, "expires") || null,
        infographic: tagValue(cap, "web") || null,
        url: link,
      });
    } catch {
      // Skip a single unreadable CAP so other official warnings can still appear.
    }
  }

  return { warnings, updatedAt };
}
