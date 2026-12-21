import { featuredVillages, nearestVillage, searchVillages } from "@/lib/wilayah";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = url.searchParams.get("q")?.trim() ?? "";
  const latRaw = url.searchParams.get("lat");
  const lonRaw = url.searchParams.get("lon");

  try {
    if (latRaw && lonRaw) {
      const lat = Number(latRaw);
      const lon = Number(lonRaw);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        return Response.json({ error: "Koordinat tidak valid." }, { status: 400 });
      }
      const nearest = await nearestVillage(lat, lon);
      if (!nearest) {
        return Response.json(
          { error: "Lokasi ini di luar jangkauan kelurahan Indonesia." },
          { status: 404 },
        );
      }
      return Response.json(nearest);
    }

    if (query) {
      if (query.length > 80) {
        return Response.json({ error: "Pencarian terlalu panjang." }, { status: 400 });
      }
      const results = await searchVillages(query, 10);
      return Response.json({ results });
    }

    const featured = await featuredVillages();
    return Response.json({ results: featured });
  } catch {
    return Response.json({ error: "Indeks wilayah belum siap." }, { status: 503 });
  }
}
