import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { formatBmkgLocalDatetime } from "@/lib/local-datetime";
import { buildSummary } from "@/lib/summary";
import type {
  BmkgPm25Station,
  CapCertainty,
  CapSeverity,
  CapUrgency,
  Earthquake,
  EarthquakesResponse,
  ForecastDay,
  ForecastResponse,
  ForecastSlot,
  MaritimeForecast,
  MaritimeSlot,
  MaritimeZone,
  Village,
  WarningsResponse,
  WeatherWarning,
} from "@/lib/types";

const BMKG_FORECAST = "https://www.bmkg.go.id/publik/cuaca";
const BMKG_QUAKE = "https://www.bmkg.go.id/publik/gempa";
const BMKG_QUAKE_M5 = "https://www.bmkg.go.id/publik/gempa/m5";
const BMKG_QUAKE_FELT = "https://www.bmkg.go.id/publik/gempa/dirasakan";
const BMKG_NOWCAST = "https://www.bmkg.go.id/alerts/nowcast/id/rss.xml";
const BMKG_PM25 = "https://www.bmkg.go.id/publik/pm25";
const BMKG_MARITIM = "https://www.bmkg.go.id/publik/maritim";

const ADM4_PATTERN = /^\d{2}\.\d{2}\.\d{2}\.\d{4}$/;

const FORECAST_TTL_MS = 5 * 60_000;
const EARTHQUAKE_TTL_MS = 2 * 60_000;
const WARNING_TTL_MS = 2 * 60_000;
const PM25_TTL_MS = 15 * 60_000;
const MARITIME_ZONES_TTL_MS = 6 * 3600_000;
const MARITIME_FORECAST_TTL_MS = 30 * 60_000;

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
  const response = await fetchWithTimeout(url, {
    cache: forceRefresh ? "no-cache" : undefined,
    retries: 1,
  });
  if (!response.ok) {
    throw new Error(`BMKG ${response.status}`);
  }
  return response.text();
}

export function warningMatchesLocation(
  description: string,
  polygons: Array<Array<[number, number]>>,
  location: { desa: string; kecamatan: string; lat: number; lon: number },
) {
  const names = normalizeName(description);
  const kecamatan = normalizeName(location.kecamatan);
  const desa = normalizeName(location.desa);
  const named =
    (kecamatan.length > 2 && names.includes(kecamatan)) ||
    (desa.length > 2 && names.includes(desa));
  const inside = polygons.some((polygon) => pointInPolygon(location.lat, location.lon, polygon));
  return named || inside;
}

export function isWeatherWarningActive(
  warning: { expires: string | null; urgency: string },
  nowMs = Date.now(),
) {
  if (warning.urgency === "Past") return false;
  if (!warning.expires) return true;
  const expiresMs = Date.parse(warning.expires);
  if (!Number.isFinite(expiresMs)) return true;
  return expiresMs > nowMs;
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
  return formatBmkgLocalDatetime(
    localDatetime,
    {
      weekday: "long",
      day: "numeric",
      month: "short",
    },
    timeZone,
  );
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

function hasTsunamiPotential(potential?: string | null): boolean {
  if (!potential) return false;
  const normalized = potential.toLowerCase();
  if (!normalized.includes("tsunami")) return false;
  return !/tidak\s+berpotensi\s+tsunami|tanpa\s+potensi\s+tsunami|bukan\s+tsunami|tsunami\s+telah\s+berakhir/.test(
    normalized,
  );
}

function mapQuake(item: BmkgQuake): Earthquake {
  const coords = parseCoordinates(item.Coordinates);
  const parsedMag = Number.parseFloat(item.Magnitude ?? "");
  const magnitudeValue = Number.isFinite(parsedMag) ? parsedMag : null;
  const timestampKey = item.DateTime || `${item.Tanggal ?? ""}-${item.Jam ?? ""}`;
  return {
    id: `${timestampKey}|${item.Coordinates ?? ""}|${item.Magnitude ?? ""}`,
    datetime: item.DateTime ?? "",
    dateLabel: item.Tanggal ?? "",
    timeLabel: item.Jam ?? "",
    magnitude: item.Magnitude ?? "-",
    magnitudeValue,
    depth: item.Kedalaman ?? "-",
    region: item.Wilayah ?? "Wilayah tidak tersedia",
    felt: item.Dirasakan ?? null,
    potential: item.Potensi ?? null,
    tsunamiPotential: hasTsunamiPotential(item.Potensi),
    lat: coords.lat,
    lon: coords.lon,
    shakemap: item.Shakemap ? `https://cdn.bmkg.go.id/${item.Shakemap}` : null,
  };
}

export async function getEarthquakes(options?: {
  forceRefresh?: boolean;
}): Promise<EarthquakesResponse> {
  return cached(
    "earthquakes",
    EARTHQUAKE_TTL_MS,
    async () => {
      const [latestResult, feltResult, m5Result] = await Promise.allSettled([
        fetchText(BMKG_QUAKE, options?.forceRefresh),
        fetchText(BMKG_QUAKE_FELT, options?.forceRefresh),
        fetchText(BMKG_QUAKE_M5, options?.forceRefresh),
      ]);

      if (
        latestResult.status === "rejected" &&
        feltResult.status === "rejected" &&
        m5Result.status === "rejected"
      ) {
        throw latestResult.reason instanceof Error
          ? latestResult.reason
          : new Error("Data gempa BMKG tidak tersedia.");
      }

      const latest =
        latestResult.status === "fulfilled"
          ? (JSON.parse(latestResult.value) as { Infogempa?: { gempa?: BmkgQuake } })
          : null;
      const felt =
        feltResult.status === "fulfilled"
          ? (JSON.parse(feltResult.value) as { Infogempa?: { gempa?: BmkgQuake[] } })
          : null;
      const m5 =
        m5Result.status === "fulfilled"
          ? (JSON.parse(m5Result.value) as { Infogempa?: { gempa?: BmkgQuake[] } })
          : null;

      return {
        latest: latest?.Infogempa?.gempa ? mapQuake(latest.Infogempa.gempa) : null,
        m5: (m5?.Infogempa?.gempa ?? []).slice(0, 10).map(mapQuake),
        felt: (felt?.Infogempa?.gempa ?? []).slice(0, 5).map(mapQuake),
        fetchedAt: Date.now(),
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

export function normalizeBmkgProvince(value: string) {
  return value
    .toUpperCase()
    .replace(/DAERAH KHUSUS IBUKOTA|DAERAH ISTIMEWA/g, " ")
    .replace(/\bSUMATERA\b/g, "SUMATRA")
    .replace(/\bKEP\.?(?=\s|$)/g, "KEPULAUAN")
    .replace(/KABUPATEN|KOTA ADMINISTRASI|KOTA|ADMINISTRASI/g, " ")
    .replace(/\b(DKI|DI)\b/g, " ")
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

function normalizeName(value: string) {
  return normalizeBmkgProvince(value);
}

function normalizeEnum<T extends string>(
  raw: string,
  allowed: readonly T[],
  fallback: T,
): T {
  const cleaned = raw.trim().toLowerCase();
  return allowed.find((item) => item.toLowerCase() === cleaned) ?? fallback;
}

const CAP_SEVERITIES: readonly CapSeverity[] = [
  "Extreme",
  "Severe",
  "Moderate",
  "Minor",
  "Unknown",
];
const CAP_URGENCIES: readonly CapUrgency[] = [
  "Immediate",
  "Expected",
  "Future",
  "Past",
  "Unknown",
];
const CAP_CERTAINTIES: readonly CapCertainty[] = [
  "Observed",
  "Likely",
  "Possible",
  "Unlikely",
  "Unknown",
];

function capXmlToWarning(
  cap: string,
  item: string,
  link: string,
  fallbackProvince: string,
): { warning: WeatherWarning; polygons: Array<Array<[number, number]>> } {
  const description = tagValue(cap, "description") || tagValue(item, "description");
  const polygons = parsePolygons(cap).filter((ring) => ring.length >= 3);
  return {
    polygons,
    warning: {
      id: tagValue(cap, "identifier") || link,
      headline: tagValue(cap, "headline") || tagValue(item, "title"),
      event: tagValue(cap, "event") || "Peringatan dini cuaca",
      description,
      province: tagValue(cap, "areaDesc") || fallbackProvince,
      effective: tagValue(cap, "effective") || null,
      expires: tagValue(cap, "expires") || null,
      infographic: tagValue(cap, "web") || null,
      url: link,
      severity: normalizeEnum(tagValue(cap, "severity"), CAP_SEVERITIES, "Unknown"),
      urgency: normalizeEnum(tagValue(cap, "urgency"), CAP_URGENCIES, "Unknown"),
      certainty: normalizeEnum(tagValue(cap, "certainty"), CAP_CERTAINTIES, "Unknown"),
      senderName: tagValue(cap, "senderName") || null,
      polygons: polygons.length > 0 ? polygons : undefined,
    },
  };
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
      const parsed = capXmlToWarning(cap, item, link, location.provinsi);
      if (!warningMatchesLocation(parsed.warning.description, parsed.polygons, location)) continue;
      if (!isWeatherWarningActive(parsed.warning)) continue;

      warnings.push(parsed.warning);
    } catch {
      // Skip a single unreadable CAP so other official warnings can still appear.
    }
  }

  return { warnings, updatedAt };
}

export async function getActiveNationalWarnings(options?: {
  forceRefresh?: boolean;
  priorityProvince?: string;
  maxItems?: number;
}): Promise<WarningsResponse> {
  const maxItems = options?.maxItems ?? 12;
  const rss = await cached(
    "nowcast-rss",
    WARNING_TTL_MS,
    () => fetchText(BMKG_NOWCAST, options?.forceRefresh),
    options?.forceRefresh,
  );
  const updatedAt = tagValue(rss, "lastBuildDate") || null;
  const items = rssItems(rss).filter((item) =>
    tagValue(item, "link").startsWith("https://www.bmkg.go.id/alerts/nowcast/"),
  );

  const priorityNeedle = options?.priorityProvince
    ? normalizeBmkgProvince(options.priorityProvince)
    : "";

  const prioritized = priorityNeedle
    ? [...items].sort((a, b) => {
        const aHay = normalizeBmkgProvince(`${tagValue(a, "title")} ${tagValue(a, "description")}`);
        const bHay = normalizeBmkgProvince(`${tagValue(b, "title")} ${tagValue(b, "description")}`);
        const aMatch = aHay.includes(priorityNeedle) ? 0 : 1;
        const bMatch = bHay.includes(priorityNeedle) ? 0 : 1;
        return aMatch - bMatch;
      })
    : items;

  const selected = prioritized.slice(0, maxItems);
  const warnings: WeatherWarning[] = [];
  const batchSize = 4;

  for (let i = 0; i < selected.length; i += batchSize) {
    const batch = selected.slice(i, i + batchSize);
    const results = await Promise.allSettled(
      batch.map(async (item) => {
        const link = tagValue(item, "link");
        const cap = await cached(
          `cap:${link}`,
          WARNING_TTL_MS,
          () => fetchText(link, options?.forceRefresh),
          options?.forceRefresh,
        );
        const warning = capXmlToWarning(cap, item, link, tagValue(item, "title")).warning;
        if (!isWeatherWarningActive(warning)) {
          throw new Error("Peringatan sudah berakhir");
        }
        return warning;
      }),
    );
    for (const res of results) {
      if (res.status === "fulfilled") {
        warnings.push(res.value);
      }
    }
  }

  return { warnings, updatedAt };
}

type RawBmkgPm25 = {
  location?: string;
  lat?: number;
  lon?: number;
  time?: string;
  pm25?: number;
  category?: string;
};

export async function getBmkgPm25Stations(options?: {
  forceRefresh?: boolean;
}): Promise<BmkgPm25Station[]> {
  return cached(
    "bmkg-pm25",
    PM25_TTL_MS,
    async () => {
      const payload = JSON.parse(
        await fetchText(BMKG_PM25, options?.forceRefresh),
      ) as unknown;
      if (!Array.isArray(payload)) {
        return [];
      }
      return (payload as RawBmkgPm25[])
        .filter(
          (item) =>
            typeof item?.location === "string" &&
            typeof item?.lat === "number" &&
            Number.isFinite(item.lat) &&
            typeof item?.lon === "number" &&
            Number.isFinite(item.lon) &&
            typeof item?.pm25 === "number" &&
            Number.isFinite(item.pm25),
        )
        .map((item) => ({
          location: item.location!.trim(),
          lat: item.lat!,
          lon: item.lon!,
          time: typeof item.time === "string" ? item.time : "",
          pm25: item.pm25!,
          category: typeof item.category === "string" ? item.category : "",
        }));
    },
    options?.forceRefresh,
  );
}

type RawMaritimeZone = {
  code?: string;
  name?: string;
  province?: string;
};

type RawMaritimeSlot = {
  utc_datetime?: string;
  local_datetime?: string;
  weather?: string;
  temp_avg?: number | null;
  rh_avg?: number | null;
  wind_from?: string;
  wind_speed?: number | null;
  wind_gust?: number | null;
  wave_cat?: string;
  wave_height?: number | null;
  current_to?: string;
  current_speed?: number | null;
};

type RawMaritimeForecast = {
  code?: string;
  name?: string;
  issued?: string;
  valid_from?: string;
  valid_to?: string;
  time_zone?: string;
  forecast?: RawMaritimeSlot[];
};

function finiteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function parseUtcSlotMs(utcDatetime: string): number {
  const trimmed = utcDatetime.trim();
  if (!trimmed) return NaN;
  const hasZone = /[Zz]|[+-]\d{2}:?\d{2}$/.test(trimmed);
  const normalized = hasZone ? trimmed : `${trimmed.replace(" ", "T")}Z`;
  return Date.parse(normalized);
}

export async function getMaritimeZones(options?: {
  forceRefresh?: boolean;
}): Promise<MaritimeZone[]> {
  return cached(
    "bmkg-maritime-zones",
    MARITIME_ZONES_TTL_MS,
    async () => {
      const payload = JSON.parse(
        await fetchText(BMKG_MARITIM, options?.forceRefresh),
      ) as unknown;
      if (!Array.isArray(payload)) return [];
      return (payload as RawMaritimeZone[])
        .filter(
          (item) =>
            typeof item?.code === "string" &&
            typeof item?.name === "string" &&
            typeof item?.province === "string",
        )
        .map((item) => ({
          code: item.code!.trim(),
          name: item.name!.trim(),
          province: item.province!.trim(),
        }));
    },
    options?.forceRefresh,
  );
}

export async function getMaritimeForecast(
  code: string,
  options?: { forceRefresh?: boolean },
): Promise<MaritimeForecast> {
  const trimmedCode = code.trim();
  if (!trimmedCode) {
    throw new Error("Kode perairan tidak valid.");
  }

  return cached(
    `bmkg-maritime:${trimmedCode}`,
    MARITIME_FORECAST_TTL_MS,
    async () => {
      const payload = JSON.parse(
        await fetchText(
          `${BMKG_MARITIM}/${encodeURIComponent(trimmedCode)}`,
          options?.forceRefresh,
        ),
      ) as RawMaritimeForecast;

      const rawSlots = Array.isArray(payload.forecast) ? payload.forecast : [];
      const slots: MaritimeSlot[] = rawSlots
        .filter((slot) => typeof slot?.utc_datetime === "string" || typeof slot?.local_datetime === "string")
        .map((slot) => ({
          utcDatetime: slot.utc_datetime ?? "",
          localDatetime: slot.local_datetime ?? slot.utc_datetime ?? "",
          weather: slot.weather ?? "-",
          tempAvg: finiteOrNull(slot.temp_avg),
          rhAvg: finiteOrNull(slot.rh_avg),
          windFrom: slot.wind_from ?? "-",
          windSpeed: finiteOrNull(slot.wind_speed),
          windGust: finiteOrNull(slot.wind_gust),
          waveCat: slot.wave_cat ?? "-",
          waveHeight: finiteOrNull(slot.wave_height),
          currentTo: slot.current_to ?? "-",
          currentSpeed: finiteOrNull(slot.current_speed),
        }));

      const nowMs = Date.now();
      let current: MaritimeSlot | null = slots[0] ?? null;
      let bestDelta = Number.POSITIVE_INFINITY;
      for (const slot of slots) {
        const ms = parseUtcSlotMs(slot.utcDatetime);
        if (!Number.isFinite(ms)) continue;
        const delta = Math.abs(ms - nowMs);
        if (delta < bestDelta) {
          bestDelta = delta;
          current = slot;
        }
      }

      return {
        code: payload.code ?? trimmedCode,
        name: payload.name ?? trimmedCode,
        issued: payload.issued ?? null,
        validFrom: payload.valid_from ?? null,
        validTo: payload.valid_to ?? null,
        timeZone: payload.time_zone ?? "WIB",
        slots,
        current,
        fetchedAt: Date.now(),
      };
    },
    options?.forceRefresh,
  );
}

const STOP_PLACE_WORDS = new Set([
  "KOTA",
  "KAB",
  "KABUPATEN",
  "ADMINISTRASI",
  "JAKARTA",
  "UTARA",
  "SELATAN",
  "TIMUR",
  "BARAT",
  "PUSAT",
  "TENGAH",
  "KEPULAUAN",
]);

export function matchProvinceMaritimeZones(
  zones: MaritimeZone[],
  location: Pick<Village, "provinsi" | "kotkab" | "kecamatan">,
): { provinceZones: MaritimeZone[]; recommended: MaritimeZone | null } {
  const provinceNeedle = normalizeBmkgProvince(location.provinsi);
  const provinceZones = provinceNeedle
    ? zones.filter((zone) => normalizeBmkgProvince(zone.province) === provinceNeedle)
    : [];

  if (provinceZones.length === 0) {
    return { provinceZones: [], recommended: null };
  }

  const rawTokens = `${normalizeBmkgProvince(location.kotkab)} ${normalizeBmkgProvince(location.kecamatan)}`
    .split(" ")
    .filter((token) => token.length >= 4);
  const specificTokens = rawTokens.filter((token) => !STOP_PLACE_WORDS.has(token));
  const tokensToScore = specificTokens.length > 0 ? specificTokens : rawTokens;

  let best = provinceZones[0];
  let bestScore = -1;

  for (const zone of provinceZones) {
    const zoneNorm = normalizeBmkgProvince(zone.name);
    let score = 0;
    for (const token of tokensToScore) {
      if (zoneNorm.includes(token)) {
        score += 10;
      }
    }
    if (zoneNorm.includes("SELAT") || zoneNorm.includes("TELUK")) {
      score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = zone;
    }
  }

  return { provinceZones, recommended: best };
}
