import { getEarthquakes } from "@/lib/bmkg";

export async function GET() {
  try {
    const earthquakes = await getEarthquakes();
    return Response.json(earthquakes);
  } catch {
    return Response.json({ error: "Data gempa BMKG belum bisa diambil." }, { status: 502 });
  }
}
