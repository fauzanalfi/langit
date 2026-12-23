import { withBasePath } from "@/lib/base-path";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import type { Village } from "@/lib/types";

type VillageRow = [string, string, string, string, string, number, number];

type WilayahIndex = {
  provinces: Array<{
    id: string;
    name: string;
    file: string;
    count: number;
    minLat: number;
    maxLat: number;
    minLon: number;
    maxLon: number;
  }>;
};

type ProvinceFile = {
  villages: VillageRow[];
};

type IndexedVillage = {
  village: Village;
  desa: string;
  kecamatan: string;
  kotkab: string;
  provinsi: string;
  haystack: string;
};

const WILAYAH_INDEX_URL = withBasePath("/data/wilayah/index.json");
const GPS_RADIUS_KM = 80;

export const FEATURED_VILLAGES: readonly Village[] = [
  {
    adm4: "31.71.03.1001",
    desa: "Kemayoran",
    kecamatan: "Kemayoran",
    kotkab: "Kota Administrasi Jakarta Pusat",
    provinsi: "Daerah Khusus Ibukota Jakarta",
    lat: -6.16472,
    lon: 106.84538,
  },
  {
    adm4: "32.73.19.1001",
    desa: "Braga",
    kecamatan: "Sumur Bandung",
    kotkab: "Kota Bandung",
    provinsi: "Jawa Barat",
    lat: -6.91812,
    lon: 107.60854,
  },
  {
    adm4: "35.78.07.1001",
    desa: "Embong Kaliasin",
    kecamatan: "Genteng",
    kotkab: "Kota Surabaya",
    provinsi: "Jawa Timur",
    lat: -7.26807,
    lon: 112.74411,
  },
  {
    adm4: "12.71.05.1001",
    desa: "Kesawan",
    kecamatan: "Medan Barat",
    kotkab: "Kota Medan",
    provinsi: "Sumatera Utara",
    lat: 3.59279,
    lon: 98.67619,
  },
  {
    adm4: "51.71.03.1005",
    desa: "Dauh Puri",
    kecamatan: "Denpasar Barat",
    kotkab: "Kota Denpasar",
    provinsi: "Bali",
    lat: -8.66482,
    lon: 115.21702,
  },
  {
    adm4: "73.71.01.1001",
    desa: "Bontorannu",
    kecamatan: "Mariso",
    kotkab: "Kota Makassar",
    provinsi: "Sulawesi Selatan",
    lat: -5.16218,
    lon: 119.40425,
  },
  {
    adm4: "91.71.01.1001",
    desa: "Gurabesi",
    kecamatan: "Jayapura Utara",
    kotkab: "Kota Jayapura",
    provinsi: "Papua",
    lat: -2.52644,
    lon: 140.65689,
  },
];

let indexPromise: Promise<WilayahIndex> | null = null;
const provincePromises = new Map<string, Promise<IndexedVillage[]>>();
let allVillagesPromise: Promise<IndexedVillage[]> | null = null;

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function indexRows(rows: VillageRow[]): IndexedVillage[] {
  return rows.map(([adm4, desaName, kecamatanName, kotkabName, provinsiName, lat, lon]) => {
    const desa = normalize(desaName);
    const kecamatan = normalize(kecamatanName);
    const kotkab = normalize(kotkabName);
    const provinsi = normalize(provinsiName);
    return {
      village: {
        adm4,
        desa: desaName,
        kecamatan: kecamatanName,
        kotkab: kotkabName,
        provinsi: provinsiName,
        lat,
        lon,
      },
      desa,
      kecamatan,
      kotkab,
      provinsi,
      haystack: `${desa} ${kecamatan} ${kotkab} ${provinsi}`,
    };
  });
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetchWithTimeout(url, { retries: 1 });
  if (!response.ok) {
    throw new Error("Indeks wilayah belum siap.");
  }
  return (await response.json()) as T;
}

async function loadIndex() {
  if (!indexPromise) {
    indexPromise = fetchJson<WilayahIndex>(WILAYAH_INDEX_URL).catch((error) => {
      indexPromise = null;
      throw error;
    });
  }
  return indexPromise;
}

async function loadProvince(provinceId: string) {
  const existing = provincePromises.get(provinceId);
  if (existing) return existing;

  const promise = fetchJson<ProvinceFile>(withBasePath(`/data/wilayah/${provinceId}.json`))
    .then((parsed) => indexRows(parsed.villages))
    .catch((error) => {
      provincePromises.delete(provinceId);
      throw error;
    });
  provincePromises.set(provinceId, promise);
  return promise;
}

async function loadIndexedVillages() {
  if (!allVillagesPromise) {
    allVillagesPromise = loadIndex()
      .then(async (index) => {
        const groups = await Promise.all(index.provinces.map((province) => loadProvince(province.id)));
        return groups.flat();
      })
      .catch((error) => {
        allVillagesPromise = null;
        throw error;
      });
  }
  return allVillagesPromise;
}

export function preloadVillages() {
  void loadIndexedVillages().catch(() => undefined);
}

export async function findVillage(adm4: string) {
  const provinceId = adm4.slice(0, 2);
  try {
    const villages = await loadProvince(provinceId);
    return villages.find((item) => item.village.adm4 === adm4)?.village ?? null;
  } catch {
    const villages = await loadIndexedVillages();
    return villages.find((item) => item.village.adm4 === adm4)?.village ?? null;
  }
}

export async function searchVillages(query: string, limit = 10) {
  const needle = normalize(query);
  if (needle.length < 2) return [];
  const villages = await loadIndexedVillages();
  const scored: Array<{ village: Village; score: number }> = [];

  for (const item of villages) {
    if (!item.haystack.includes(needle)) continue;

    let score = 0;
    if (item.desa === needle) score += 100;
    else if (item.desa.startsWith(needle)) score += 70;
    else if (item.desa.includes(needle)) score += 50;
    if (item.kecamatan === needle || item.kotkab === needle) score += 40;
    else if (item.kecamatan.startsWith(needle) || item.kotkab.startsWith(needle)) score += 25;
    if (item.provinsi.startsWith(needle)) score += 10;
    scored.push({ village: item.village, score });
  }

  return scored
    .sort((a, b) => b.score - a.score || a.village.desa.localeCompare(b.village.desa, "id"))
    .slice(0, limit)
    .map((item) => item.village);
}

function toRadians(value: number) {
  return (value * Math.PI) / 180;
}

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function bboxMayContain(lat: number, lon: number, province: WilayahIndex["provinces"][number]) {
  const pad = 1.2;
  return (
    lat >= province.minLat - pad &&
    lat <= province.maxLat + pad &&
    lon >= province.minLon - pad &&
    lon <= province.maxLon + pad
  );
}

function nearestFrom(villages: IndexedVillage[], lat: number, lon: number) {
  let best: Village | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const item of villages) {
    const distance = distanceKm(lat, lon, item.village.lat, item.village.lon);
    if (distance < bestDistance) {
      best = item.village;
      bestDistance = distance;
    }
  }

  if (!best || bestDistance > GPS_RADIUS_KM) return null;
  return { village: best, distanceKm: Number(bestDistance.toFixed(1)) };
}

export async function nearestVillage(lat: number, lon: number) {
  const index = await loadIndex();
  const nearby = index.provinces.filter((province) => bboxMayContain(lat, lon, province));
  const provinceIds = nearby.length > 0 ? nearby.map((province) => province.id) : index.provinces.map((province) => province.id);
  const groups = await Promise.all(provinceIds.map((provinceId) => loadProvince(provinceId)));
  const localMatch = nearestFrom(groups.flat(), lat, lon);
  if (localMatch || nearby.length === 0) return localMatch;

  const all = await loadIndexedVillages();
  return nearestFrom(all, lat, lon);
}
