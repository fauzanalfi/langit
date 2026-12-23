import type {
  Earthquake,
  EarthquakesResponse,
  Village,
  WeatherWarning,
} from "@/lib/types";

export type EmergencyAlertKind = "tsunami" | "earthquake" | "weather";
export type EmergencyAlertSeverity = "critical" | "high" | "advisory";

export type EmergencyAlert = {
  id: string;
  kind: EmergencyAlertKind;
  severity: EmergencyAlertSeverity;
  categoryLabel: string;
  title: string;
  subtitle: string;
  description: string;
  issuedAt: string | null;
  expiresAt: string | null;
  distanceKm: number | null;
  magnitude: string | null;
  depth: string | null;
  potential: string | null;
  felt: string | null;
  imageUrl: string | null;
  sourceLabel: string;
  sourceUrl: string;
  guidance: string;
  isSimulated?: boolean;
};

export type AlertPreferences = {
  browserNotifications: boolean;
  tsunamiEnabled: boolean;
  earthquakeEnabled: boolean;
  weatherEnabled: boolean;
  minMagnitude: 4.5 | 5 | 5.5 | 6;
  maxDistanceKm: 0 | 150 | 300 | 500;
  soundEnabled: boolean;
  vibrateEnabled: boolean;
};

export const DEFAULT_ALERT_PREFERENCES: AlertPreferences = {
  browserNotifications: false,
  tsunamiEnabled: true,
  earthquakeEnabled: true,
  weatherEnabled: true,
  minMagnitude: 5,
  maxDistanceKm: 300,
  soundEnabled: true,
  vibrateEnabled: true,
};

export const OFFICIAL_EMERGENCY_LINKS = [
  {
    label: "InaTEWS Tsunami BMKG",
    description: "Peringatan dini tsunami & gempa signifikan resmi",
    href: "https://inatews.bmkg.go.id/",
  },
  {
    label: "Siklon Tropis TCWC Jakarta",
    description: "Pantauan bibit siklon dan badai tropis (belum ada endpoint Data Terbuka standar)",
    href: "https://www.bmkg.go.id/cuaca/siklon-tropis",
  },
  {
    label: "Peringatan Dini Cuaca BMKG",
    description: "Daftar lengkap nowcast cuaca ekstrem per provinsi",
    href: "https://www.bmkg.go.id/cuaca/peringatan-dini-cuaca",
  },
  {
    label: "Gempa Bumi Terkini BMKG",
    description: "Katalog gempa terkini, M 5,0+, dan gempa dirasakan",
    href: "https://www.bmkg.go.id/gempabumi/gempabumi-terkini",
  },
] as const;

const TSUNAMI_WINDOW_MS = 6 * 3600_000;
const QUAKE_WINDOW_MS = 2 * 3600_000;
const FUTURE_SKEW_MS = 5 * 60_000;

const SEVERITY_RANK: Record<EmergencyAlertSeverity, number> = {
  critical: 0,
  high: 1,
  advisory: 2,
};

const KIND_RANK: Record<EmergencyAlertKind, number> = {
  tsunami: 0,
  earthquake: 1,
  weather: 2,
};

const STORM_PATTERN = /badai|angin kencang|puting beliung|petir|hujan lebat/i;

function toRadians(value: number): number {
  return (value * Math.PI) / 180;
}

export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2;
  const raw = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(raw * 10) / 10;
}

export function quakeDistanceKm(
  quake: Earthquake,
  location: { lat: number; lon: number } | null,
): number | null {
  if (
    !location ||
    quake.lat === null ||
    quake.lon === null ||
    !Number.isFinite(location.lat) ||
    !Number.isFinite(location.lon)
  ) {
    return null;
  }
  return calculateDistanceKm(location.lat, location.lon, quake.lat, quake.lon);
}

export function formatDistanceLabel(distanceKm: number | null): string | null {
  if (distanceKm === null || !Number.isFinite(distanceKm)) return null;
  if (distanceKm < 1) return "< 1 km";
  if (distanceKm >= 100) return `${Math.round(distanceKm)} km`;
  return `${Math.round(distanceKm * 10) / 10} km`;
}

function parseIsoMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

function isWithinWindow(
  isoValue: string | null | undefined,
  windowMs: number,
  nowMs: number,
): boolean {
  const ms = parseIsoMs(isoValue);
  if (ms === null) return false;
  const ageMs = nowMs - ms;
  return ageMs >= -FUTURE_SKEW_MS && ageMs <= windowMs;
}

function normalizePlaceName(value: string): string {
  return value
    .toUpperCase()
    .replace(/DAERAH KHUSUS IBUKOTA|DAERAH ISTIMEWA/g, " ")
    .replace(/\bKEP\.?(?=\s|$)/g, "KEPULAUAN")
    .replace(/KOTA ADMINISTRASI|KABUPATEN|KOTA|ADMINISTRASI/g, " ")
    .replace(/\b(DKI|DI)\b/g, " ")
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

function isFeltInLocation(felt: string | null, location: Village | null): boolean {
  if (!felt || !location) return false;
  const normalizedFelt = normalizePlaceName(felt);
  if (!normalizedFelt) return false;
  const kotkab = normalizePlaceName(location.kotkab);
  const provinsi = normalizePlaceName(location.provinsi);
  if (kotkab.length >= 4 && normalizedFelt.includes(kotkab)) return true;
  if (provinsi.length >= 4 && normalizedFelt.includes(provinsi)) return true;
  return false;
}

function mergeQuakePair(base: Earthquake, incoming: Earthquake): Earthquake {
  return {
    ...base,
    felt: base.felt || incoming.felt,
    potential: base.potential || incoming.potential,
    tsunamiPotential: base.tsunamiPotential || incoming.tsunamiPotential,
    shakemap: base.shakemap || incoming.shakemap,
    lat: base.lat ?? incoming.lat,
    lon: base.lon ?? incoming.lon,
    magnitudeValue: base.magnitudeValue ?? incoming.magnitudeValue,
  };
}

function deduplicateQuakes(quakes: EarthquakesResponse): Earthquake[] {
  const ordered: Earthquake[] = [];
  if (quakes.latest) ordered.push(quakes.latest);
  ordered.push(...quakes.m5, ...quakes.felt);

  const unique: Earthquake[] = [];
  const indexByKey = new Map<string, number>();

  for (const quake of ordered) {
    const fallbackKey = quake.datetime ? `${quake.datetime}|${quake.magnitude}` : "";
    const existingIndex =
      indexByKey.get(quake.id) ?? (fallbackKey ? indexByKey.get(fallbackKey) : undefined);

    if (existingIndex !== undefined) {
      unique[existingIndex] = mergeQuakePair(unique[existingIndex], quake);
      indexByKey.set(quake.id, existingIndex);
      if (fallbackKey) indexByKey.set(fallbackKey, existingIndex);
      continue;
    }

    const nextIndex = unique.length;
    unique.push(quake);
    indexByKey.set(quake.id, nextIndex);
    if (fallbackKey) indexByKey.set(fallbackKey, nextIndex);
  }
  return unique;
}

export function earthquakeToAlert(
  quake: Earthquake,
  location: Village | null,
  options?: {
    forceKind?: "tsunami" | "earthquake";
    severityOverride?: EmergencyAlertSeverity;
  },
): EmergencyAlert {
  const kind: "tsunami" | "earthquake" =
    options?.forceKind ?? (quake.tsunamiPotential ? "tsunami" : "earthquake");
  const distanceKm = quakeDistanceKm(quake, location);
  const distanceText = formatDistanceLabel(distanceKm);

  const isTsunami = kind === "tsunami";
  const severity: EmergencyAlertSeverity =
    options?.severityOverride ??
    (isTsunami
      ? "critical"
      : (quake.magnitudeValue !== null &&
            quake.magnitudeValue >= 6 &&
            (distanceKm === null || distanceKm <= 300)) ||
          (quake.magnitudeValue !== null &&
            quake.magnitudeValue >= 5.5 &&
            distanceKm !== null &&
            distanceKm <= 120)
        ? "critical"
        : "high");

  const subtitleParts = [`${quake.dateLabel}, ${quake.timeLabel}`, `Kedalaman ${quake.depth}`];
  if (distanceText && location) {
    subtitleParts.push(`±${distanceText} dari ${location.desa}`);
  }

  const descriptionLines = [quake.region];
  if (quake.potential) descriptionLines.push(quake.potential);
  if (quake.felt) descriptionLines.push(`Dirasakan (MMI): ${quake.felt}`);

  const guidance = isTsunami
    ? "Segera jauhi pantai, muara sungai, dan dataran rendah. Ikuti jalur evakuasi menuju tempat yang lebih tinggi serta pantau arahan resmi BMKG InaTEWS dan BPBD setempat."
    : "Tetap tenang dan waspada terhadap kemungkinan gempa susulan. Periksa keamanan bangunan sebelum masuk kembali dan ikuti informasi resmi BMKG.";

  return {
    id: `${isTsunami ? "tsunami" : "quake"}:${quake.id}`,
    kind,
    severity,
    categoryLabel: isTsunami
      ? "POTENSI TSUNAMI"
      : severity === "critical"
        ? "GEMPA SIGNIFIKAN"
        : "GEMPA TERDEKAT",
    title: isTsunami
      ? `Potensi Tsunami · M ${quake.magnitude}`
      : `Gempa M ${quake.magnitude} · ${quake.region}`,
    subtitle: subtitleParts.join(" · "),
    description: descriptionLines.join(". "),
    issuedAt: quake.datetime || null,
    expiresAt: null,
    distanceKm,
    magnitude: quake.magnitude,
    depth: quake.depth,
    potential: quake.potential,
    felt: quake.felt,
    imageUrl: quake.shakemap,
    sourceLabel: isTsunami ? "BMKG InaTEWS" : "BMKG Gempa Bumi",
    sourceUrl: isTsunami
      ? "https://inatews.bmkg.go.id/"
      : "https://www.bmkg.go.id/gempabumi/gempabumi-terkini",
    guidance,
  };
}

function warningToAlert(warning: WeatherWarning): EmergencyAlert {
  const combinedText = `${warning.event} ${warning.headline} ${warning.description}`;
  const isStorm = STORM_PATTERN.test(combinedText);
  const severity: EmergencyAlertSeverity =
    warning.severity === "Extreme" || warning.severity === "Severe"
      ? "critical"
      : warning.severity === "Moderate" || isStorm
        ? "high"
        : "advisory";

  const categoryLabel =
    severity === "critical"
      ? "CUACA EKSTREM"
      : isStorm
        ? "PERINGATAN BADAI & CUACA"
        : "PERINGATAN DINI CUACA";

  const subtitleParts = [warning.event];
  if (warning.province) subtitleParts.push(warning.province);

  const guidance = isStorm
    ? "Kurangi aktivitas di luar ruangan, hindari berteduh di bawah pohon atau papan reklame, dan waspadai angin kencang, petir, serta genangan lokal."
    : "Waspadai perubahan cuaca mendadak di sekitar Anda dan ikuti pembaruan resmi peringatan dini BMKG.";

  return {
    id: `weather:${warning.id}`,
    kind: "weather",
    severity,
    categoryLabel,
    title: warning.headline,
    subtitle: subtitleParts.join(" · "),
    description: warning.description,
    issuedAt: warning.effective,
    expiresAt: warning.expires,
    distanceKm: null,
    magnitude: null,
    depth: null,
    potential: null,
    felt: null,
    imageUrl: warning.infographic,
    sourceLabel: warning.senderName || "BMKG Nowcast",
    sourceUrl: warning.url,
    guidance,
  };
}

export function evaluateEmergencyAlerts(input: {
  quakes: EarthquakesResponse | null;
  warnings: WeatherWarning[];
  location: Village | null;
  preferences: AlertPreferences;
  nowMs: number;
}): EmergencyAlert[] {
  const { quakes, warnings, location, preferences, nowMs } = input;
  const alerts: EmergencyAlert[] = [];
  const tsunamiQuakeIds = new Set<string>();

  if (quakes) {
    const uniqueQuakes = deduplicateQuakes(quakes);
    const latestId = quakes.latest?.id ?? null;

    if (preferences.tsunamiEnabled) {
      for (const quake of uniqueQuakes) {
        if (!quake.tsunamiPotential) continue;
        const isLatestUnparseable =
          quake.id === latestId && parseIsoMs(quake.datetime) === null;
        if (!isLatestUnparseable && !isWithinWindow(quake.datetime, TSUNAMI_WINDOW_MS, nowMs)) {
          continue;
        }
        tsunamiQuakeIds.add(quake.id);
        alerts.push(
          earthquakeToAlert(quake, location, {
            forceKind: "tsunami",
            severityOverride: "critical",
          }),
        );
      }
    }

    if (preferences.earthquakeEnabled) {
      for (const quake of uniqueQuakes) {
        if (tsunamiQuakeIds.has(quake.id)) continue;
        if (!isWithinWindow(quake.datetime, QUAKE_WINDOW_MS, nowMs)) continue;

        const distanceKm = quakeDistanceKm(quake, location);
        const feltHere = isFeltInLocation(quake.felt, location);
        const meetsMag =
          quake.magnitudeValue !== null && quake.magnitudeValue >= preferences.minMagnitude;
        const meetsDistance =
          preferences.maxDistanceKm === 0 ||
          (distanceKm !== null && distanceKm <= preferences.maxDistanceKm);

        const includeByThreshold = meetsMag && meetsDistance;
        const includeByFelt =
          feltHere && (quake.magnitudeValue === null || quake.magnitudeValue >= 4.0);

        if (!includeByThreshold && !includeByFelt) continue;
        alerts.push(earthquakeToAlert(quake, location, { forceKind: "earthquake" }));
      }
    }
  }

  if (preferences.weatherEnabled) {
    for (const warning of warnings) {
      if (warning.urgency === "Past") continue;
      if (warning.expires) {
        const expiresMs = parseIsoMs(warning.expires);
        if (expiresMs !== null && expiresMs <= nowMs) continue;
      }
      alerts.push(warningToAlert(warning));
    }
  }

  return alerts.sort((a, b) => {
    const severityDiff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    if (severityDiff !== 0) return severityDiff;

    const kindDiff = KIND_RANK[a.kind] - KIND_RANK[b.kind];
    if (kindDiff !== 0) return kindDiff;

    const aMs = parseIsoMs(a.issuedAt) ?? 0;
    const bMs = parseIsoMs(b.issuedAt) ?? 0;
    return bMs - aMs;
  });
}

export function createSimulatedAlert(
  kind: EmergencyAlertKind,
  location: Village | null,
): EmergencyAlert {
  const nowIso = new Date().toISOString();
  const areaName = location
    ? `${location.desa}, ${location.kotkab}`
    : "Wilayah Indonesia";
  const shortPlace = location ? location.desa : "lokasi terpilih";

  if (kind === "tsunami") {
    return {
      id: `sim:tsunami:${Date.now()}`,
      kind: "tsunami",
      severity: "critical",
      categoryLabel: "POTENSI TSUNAMI",
      title: `Simulasi: Potensi Tsunami · M 7.4`,
      subtitle: `Contoh pengujian untuk ${areaName} · ±145 km dari ${shortPlace}`,
      description:
        "Ini adalah peringatan simulasi untuk menguji tampilan darurat, suara, getar, dan notifikasi peramban di Langit. Tidak ada ancaman tsunami nyata saat ini.",
      issuedAt: nowIso,
      expiresAt: null,
      distanceKm: 145,
      magnitude: "7.4",
      depth: "18 km",
      potential: "SIMULASI — Peringatan dini tsunami (uji coba tampilan)",
      felt: "IV-V Wilayah pesisir (contoh simulasi)",
      imageUrl: null,
      sourceLabel: "Simulasi Langit",
      sourceUrl: "https://inatews.bmkg.go.id/",
      guidance:
        "Dalam kejadian nyata, segera evakuasi ke tempat tinggi menjauhi garis pantai dan ikuti instruksi resmi BMKG InaTEWS / BPBD setempat.",
      isSimulated: true,
    };
  }

  if (kind === "earthquake") {
    return {
      id: `sim:earthquake:${Date.now()}`,
      kind: "earthquake",
      severity: "high",
      categoryLabel: "GEMPA TERDEKAT",
      title: `Simulasi: Gempa M 5.6 dekat ${shortPlace}`,
      subtitle: `Contoh pengujian untuk ${areaName} · ±82 km dari ${shortPlace}`,
      description:
        "Ini adalah peringatan simulasi gempa bumi untuk menguji banner, dialog detail, suara, dan notifikasi peramban. Tidak ada kejadian gempa nyata dari pengujian ini.",
      issuedAt: nowIso,
      expiresAt: null,
      distanceKm: 82,
      magnitude: "5.6",
      depth: "24 km",
      potential: "SIMULASI — Tidak berpotensi tsunami (contoh pengujian)",
      felt: `III-IV ${location?.kotkab ?? "Wilayah sekitar"} (contoh simulasi)`,
      imageUrl: null,
      sourceLabel: "Simulasi Langit",
      sourceUrl: "https://www.bmkg.go.id/gempabumi/gempabumi-terkini",
      guidance:
        "Dalam kejadian nyata, lindungi kepala, menjauh dari kaca atau benda gantung, dan waspadai gempa susulan.",
      isSimulated: true,
    };
  }

  return {
    id: `sim:weather:${Date.now()}`,
    kind: "weather",
    severity: "high",
    categoryLabel: "PERINGATAN BADAI & CUACA",
    title: `Simulasi: Hujan Lebat & Angin Kencang di ${location?.provinsi ?? "Sekitar Anda"}`,
    subtitle: `Contoh pengujian untuk ${areaName}`,
    description:
      "Ini adalah peringatan simulasi cuaca ekstrem/badai untuk menguji banner, dialog detail, suara, dan notifikasi peramban. Tidak ada ancaman badai nyata dari pengujian ini.",
    issuedAt: nowIso,
    expiresAt: new Date(Date.now() + 2 * 3600_000).toISOString(),
    distanceKm: null,
    magnitude: null,
    depth: null,
    potential: null,
    felt: null,
    imageUrl: null,
    sourceLabel: "Simulasi Langit",
    sourceUrl: "https://www.bmkg.go.id/cuaca/peringatan-dini-cuaca",
    guidance:
      "Dalam kejadian nyata, kurangi aktivitas di luar ruangan, hindari berteduh di bawah pohon besar, dan pantau pembaruan resmi BMKG.",
    isSimulated: true,
  };
}
