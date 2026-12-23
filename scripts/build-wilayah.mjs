import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE = "https://www.emsifa.com/api-wilayah-indonesia/v2";
const OUT_DIR = path.join(process.cwd(), "public", "data", "wilayah");

async function getJson(url, attempt = 1) {
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "LangitPrototype/1.0" },
  });
  if (!response.ok) {
    if (attempt < 4) {
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
      return getJson(url, attempt + 1);
    }
    throw new Error(`${response.status} ${url}`);
  }
  return response.json();
}

async function mapPool(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

const provinces = (await getJson(`${BASE}/provinces.json`)).data;
const regencies = (
  await mapPool(provinces, 8, async (province) => {
    const rows = (await getJson(`${BASE}/regencies/${province.id}.json`)).data;
    return rows.map((regency) => ({ ...regency, province }));
  })
).flat();

const districts = (
  await mapPool(regencies, 12, async (regency) => {
    const rows = (await getJson(`${BASE}/districts/${regency.id}.json`)).data;
    return rows.map((district) => ({ ...district, regency }));
  })
).flat();

const villages = (
  await mapPool(districts, 16, async (district) => {
    const rows = (await getJson(`${BASE}/villages/${district.id}.json`)).data;
    return rows
      .filter((village) => typeof village.lat === "number" && typeof village.lng === "number")
      .map((village) => [
        village.id,
        village.name,
        district.name,
        district.regency.name,
        district.regency.province.name,
        Number(village.lat.toFixed(5)),
        Number(village.lng.toFixed(5)),
      ]);
  })
).flat();

villages.sort((a, b) => a[0].localeCompare(b[0]));

const provinces = new Map();
for (const row of villages) {
  const provinceId = String(row[0]).slice(0, 2);
  const current = provinces.get(provinceId) ?? {
    id: provinceId,
    name: row[4],
    villages: [],
    minLat: Number.POSITIVE_INFINITY,
    maxLat: Number.NEGATIVE_INFINITY,
    minLon: Number.POSITIVE_INFINITY,
    maxLon: Number.NEGATIVE_INFINITY,
  };
  current.villages.push(row);
  current.minLat = Math.min(current.minLat, row[5]);
  current.maxLat = Math.max(current.maxLat, row[5]);
  current.minLon = Math.min(current.minLon, row[6]);
  current.maxLon = Math.max(current.maxLon, row[6]);
  provinces.set(provinceId, current);
}

await mkdir(OUT_DIR, { recursive: true });
await writeFile(
  path.join(OUT_DIR, "index.json"),
  JSON.stringify({
    source: "Kode wilayah Kemendagri via emsifa/api-wilayah-indonesia, koordinat kelurahan untuk pencarian lokasi",
    updatedAt: new Date().toISOString(),
    count: villages.length,
    provinces: [...provinces.values()]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((province) => ({
        id: province.id,
        name: province.name,
        file: `${province.id}.json`,
        count: province.villages.length,
        minLat: province.minLat,
        maxLat: province.maxLat,
        minLon: province.minLon,
        maxLon: province.maxLon,
      })),
  }),
);

for (const province of provinces.values()) {
  await writeFile(
    path.join(OUT_DIR, `${province.id}.json`),
    JSON.stringify({
      id: province.id,
      name: province.name,
      villages: province.villages,
    }),
  );
}

console.log(`Wrote ${villages.length} villages into ${provinces.size} province files`);
