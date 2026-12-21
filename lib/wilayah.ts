import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Village } from "@/lib/types";

type WilayahFile = {
  villages: Array<[string, string, string, string, string, number, number]>;
};

let villagesPromise: Promise<Village[]> | null = null;

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

async function loadVillages() {
  if (!villagesPromise) {
    villagesPromise = readFile(path.join(process.cwd(), "data", "wilayah.json"), "utf8").then((raw) => {
      const parsed = JSON.parse(raw) as WilayahFile;
      return parsed.villages.map(([adm4, desa, kecamatan, kotkab, provinsi, lat, lon]) => ({
        adm4,
        desa,
        kecamatan,
        kotkab,
        provinsi,
        lat,
        lon,
      }));
    });
  }
  return villagesPromise;
}

export async function findVillage(adm4: string) {
  const villages = await loadVillages();
  return villages.find((village) => village.adm4 === adm4) ?? null;
}

export async function searchVillages(query: string, limit = 8) {
  const needle = normalize(query);
  if (needle.length < 2) return [];
  const villages = await loadVillages();
  const scored: Array<{ village: Village; score: number }> = [];

  for (const village of villages) {
    const desa = normalize(village.desa);
    const kecamatan = normalize(village.kecamatan);
    const kotkab = normalize(village.kotkab);
    const provinsi = normalize(village.provinsi);
    const haystack = `${desa} ${kecamatan} ${kotkab} ${provinsi}`;
    if (!haystack.includes(needle)) continue;

    let score = 0;
    if (desa === needle) score += 100;
    else if (desa.startsWith(needle)) score += 70;
    else if (desa.includes(needle)) score += 50;
    if (kecamatan === needle || kotkab === needle) score += 40;
    else if (kecamatan.startsWith(needle) || kotkab.startsWith(needle)) score += 25;
    if (provinsi.startsWith(needle)) score += 10;
    scored.push({ village, score });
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

export async function nearestVillage(lat: number, lon: number) {
  const villages = await loadVillages();
  let best: Village | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const village of villages) {
    const distance = distanceKm(lat, lon, village.lat, village.lon);
    if (distance < bestDistance) {
      best = village;
      bestDistance = distance;
    }
  }

  if (!best || bestDistance > 80) return null;
  return { village: best, distanceKm: Number(bestDistance.toFixed(1)) };
}

export const FEATURED_PLACES = [
  { label: "Jakarta", adm4: "31.71.03.1001", query: "Kemayoran", city: "Jakarta" },
  { label: "Bandung", adm4: "32.73.19.1001", query: "Braga", city: "Bandung" },
  { label: "Surabaya", adm4: "35.78.07.1001", query: "Embong Kaliasin", city: "Surabaya" },
  { label: "Medan", adm4: "12.71.05.1001", query: "Kesawan", city: "Medan" },
  { label: "Denpasar", adm4: "51.71.03.1005", query: "Dauh Puri", city: "Denpasar" },
  { label: "Makassar", adm4: "73.71.01.1001", query: "Bontorannu", city: "Makassar" },
  { label: "Jayapura", adm4: "91.71.01.1001", query: "Gurabesi", city: "Jayapura" },
] as const;

export async function featuredVillages() {
  const villages = await loadVillages();
  const results: Village[] = [];
  for (const place of FEATURED_PLACES) {
    if (place.adm4) {
      const exact = villages.find((village) => village.adm4 === place.adm4);
      if (exact) {
        results.push(exact);
        continue;
      }
    }
    const city = normalize(place.city);
    const query = normalize(place.query);
    const match =
      villages.find(
        (village) => normalize(village.desa) === query && normalize(village.kotkab).includes(city),
      ) ??
      villages.find((village) => normalize(village.kotkab).includes(city));
    if (match) results.push(match);
  }
  return results;
}
