"use client";

import { Coffee, ExternalLink } from "lucide-react";
import { formatBmkgDateTime, zoneLabel } from "@/lib/bmkg-time";
import type { ForecastResponse } from "@/lib/types";

type WeatherFooterProps = {
  forecast: ForecastResponse | null;
  onOpenComparison: () => void;
  onOpenEmbed: () => void;
  onOpenInfo: () => void;
};

export function WeatherFooter({
  forecast,
  onOpenComparison,
  onOpenEmbed,
  onOpenInfo,
}: WeatherFooterProps) {
  return (
    <footer className="mt-8 text-sm text-white/80">
      <p>
        Langit adalah aplikasi pendamping berbasis Data Terbuka BMKG, bukan kanal peringatan resmi
        pemerintah. Saat cuaca ekstrem, gempa, atau potensi tsunami, ikuti arahan BMKG, InaTEWS, dan
        BPBD setempat.
      </p>
      <p className="mt-2">
        Sumber utama:{" "}
        <a
          className="underline underline-offset-4"
          href="https://www.bmkg.go.id/data/prakiraan-cuaca"
          target="_blank"
          rel="noreferrer"
        >
          BMKG
        </a>{" "}
        (Cuaca, Gempa, PM2.5, Maritim). Pembanding, AQI &amp; laut:{" "}
        <a
          className="underline underline-offset-4"
          href="https://open-meteo.com/"
          target="_blank"
          rel="noreferrer"
        >
          Open-Meteo
        </a>{" "}
        (CC BY 4.0). Radar:{" "}
        <a
          className="underline underline-offset-4"
          href="https://www.rainviewer.com/"
          target="_blank"
          rel="noreferrer"
        >
          RainViewer
        </a>
        . Peta: © Esri.{" "}
        <button
          type="button"
          onClick={onOpenComparison}
          className="underline underline-offset-4 transition hover:text-white"
        >
          Pembanding prakiraan
        </button>
        {" · "}
        <button
          type="button"
          onClick={onOpenEmbed}
          className="underline underline-offset-4 transition hover:text-white"
        >
          Widget Embed
        </button>
      </p>
      {forecast?.analysisDate ? (
        <p className="mt-1">
          Prakiraan terakhir diperbarui BMKG{" "}
          {formatBmkgDateTime(forecast.analysisDate, forecast.location.timezone)}{" "}
          {zoneLabel(forecast.location.timezone)} (diperbarui 2 kali sehari).{" "}
          <button
            type="button"
            onClick={onOpenInfo}
            className="underline underline-offset-4 transition hover:text-white"
          >
            Info pembaruan
          </button>
        </p>
      ) : (
        <p className="mt-1">
          <button
            type="button"
            onClick={onOpenInfo}
            className="underline underline-offset-4 transition hover:text-white"
          >
            Info pembaruan data BMKG
          </button>
        </p>
      )}
      <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="font-medium text-white">Langit gratis &amp; bebas iklan mengganggu.</p>
          <p className="mt-0.5 text-xs text-white/75">
            Dukung pengembangan dengan traktir kopi lewat Saweria (QRIS, GoPay, OVO, Dana).
          </p>
        </div>
        <a
          href="https://saweria.co/fauzanalfi"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-white px-4 text-xs font-semibold text-slate-900 transition hover:bg-white/90"
        >
          <Coffee className="size-3.5" aria-hidden />
          Traktir Kopi via Saweria
          <ExternalLink className="size-3 opacity-70" aria-hidden />
        </a>
      </div>
      <p className="mt-3 border-t border-white/15 pt-3 text-white/75">
        Dibuat oleh <span className="font-medium text-white">Fauzan Alfi</span> ·{" "}
        <a
          className="underline underline-offset-4 transition hover:text-white"
          href="https://www.threads.com/@fauzanalfi"
          target="_blank"
          rel="noopener noreferrer"
        >
          Threads (@fauzanalfi)
        </a>
      </p>
    </footer>
  );
}
