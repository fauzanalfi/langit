import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const SOURCE = path.join(process.cwd(), "public", "data", "wilayah.json");
const OUT_DIR = path.join(process.cwd(), "public", "data", "wilayah");

const raw = JSON.parse(await readFile(SOURCE, "utf8"));
const villages = Array.isArray(raw.villages) ? raw.villages : [];
const provinces = new Map();

for (const row of villages) {
  const adm4 = row[0];
  const provinceId = String(adm4).slice(0, 2);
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

const index = {
  source: raw.source,
  updatedAt: raw.updatedAt,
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
};

await writeFile(path.join(OUT_DIR, "index.json"), JSON.stringify(index));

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

console.log(`Split ${villages.length} villages into ${provinces.size} province files`);
