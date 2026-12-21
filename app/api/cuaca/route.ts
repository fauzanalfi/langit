import { getForecast, isAdm4 } from "@/lib/bmkg";

export async function GET(request: Request) {
  const adm4 = new URL(request.url).searchParams.get("adm4")?.trim() ?? "";
  if (!isAdm4(adm4)) {
    return Response.json({ error: "Kode kelurahan tidak valid." }, { status: 400 });
  }

  try {
    const forecast = await getForecast(adm4);
    return Response.json(forecast);
  } catch {
    return Response.json(
      { error: "Prakiraan BMKG untuk lokasi ini belum bisa diambil." },
      { status: 502 },
    );
  }
}
