import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE = "https://www.emsifa.com/api-wilayah-indonesia/v2";
const OUT = path.join(process.cwd(), "public", "data", "wilayah.json");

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

await mkdir(path.dirname(OUT), { recursive: true });
await writeFile(
  OUT,
  JSON.stringify({
    source: "Kode wilayah Kemendagri via emsifa/api-wilayah-indonesia, koordinat kelurahan untuk pencarian lokasi",
    updatedAt: new Date().toISOString(),
    count: villages.length,
    villages,
  }),
);

console.log(`Wrote ${villages.length} villages to ${OUT}`);
