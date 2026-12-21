import { getWarningsForLocation, isAdm4 } from "@/lib/bmkg";
import { findVillage } from "@/lib/wilayah";

export async function GET(request: Request) {
  const adm4 = new URL(request.url).searchParams.get("adm4")?.trim() ?? "";
  if (!isAdm4(adm4)) {
    return Response.json({ error: "Kode kelurahan tidak valid." }, { status: 400 });
  }

  try {
    const village = await findVillage(adm4);
    if (!village) {
      return Response.json({ warnings: [] });
    }
    const warnings = await getWarningsForLocation(village);
    return Response.json({
      warnings,
      source: { name: "BMKG", url: "https://www.bmkg.go.id/alerts/nowcast/id" },
    });
  } catch {
    return Response.json(
      { error: "Peringatan dini BMKG belum bisa diambil." },
      { status: 502 },
    );
  }
}
