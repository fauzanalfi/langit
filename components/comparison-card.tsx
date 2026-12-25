"use client";

import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Droplets,
  Info,
  RefreshCw,
  Sparkles,
  Sun,
  Wind,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { WeatherIcon } from "@/components/weather-icon";
import type { ConsensusLevel, SlotComparison } from "@/lib/weather-comparison";
import {
  MIN_CALIBRATION_SAMPLES,
  type LocationCalibrationSummary,
} from "@/lib/weather-confirmations";
import { isNightHour } from "@/lib/weather-theme";
import { cn } from "@/lib/utils";

type ComparisonCardProps = {
  comparison: SlotComparison | null;
  calibration?: LocationCalibrationSummary | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenSheet: () => void;
  onOpenSettings: () => void;
};

function formatHour(localDatetime: string) {
  return localDatetime.slice(11, 16);
}

function bannerMeta(level: ConsensusLevel) {
  if (level === "agree") {
    return {
      icon: CheckCircle2,
      label: "Sepakat",
      classes: "border-emerald-300/25 bg-emerald-400/15 text-emerald-50",
    };
  }
  if (level === "slight_diff") {
    return {
      icon: Info,
      label: "Sedikit berbeda",
      classes: "border-sky-200/30 bg-sky-300/15 text-white",
    };
  }
  return {
    icon: AlertTriangle,
    label: "Berbeda — jaga-jaga",
    classes: "border-amber-300/40 bg-amber-400/20 text-amber-50",
  };
}

export function ComparisonCard({
  comparison,
  calibration,
  loading,
  error,
  onRetry,
  onOpenSheet,
  onOpenSettings,
}: ComparisonCardProps) {
  const showUv = Boolean(
    comparison &&
      !isNightHour(comparison.localDatetime) &&
      comparison.external.uvIndex !== null &&
      comparison.external.uvIndex >= 1,
  );

  return (
    <section
      id="pembanding-prakiraan"
      className="mt-6 rounded-3xl bg-white/10 p-4 backdrop-blur"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-medium tracking-wide text-white/75">
            PEMBANDING PRAKIRAAN
          </h2>
          <p className="mt-0.5 text-xs text-white/60">
            {comparison
              ? `Slot pukul ${formatHour(comparison.localDatetime)} · BMKG vs Open-Meteo`
              : "BMKG (resmi RI) vs Open-Meteo (model global)"}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenSheet}
            className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/25"
          >
            Detail 3 hari
            <ChevronRight className="size-3.5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            title="Ubah tampilan pembanding di Pengaturan"
            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/15 px-3 py-1.5 text-xs font-medium text-white/85 transition hover:bg-white/20 hover:text-white"
          >
            Pengaturan
          </button>
        </div>
      </div>

      {loading && !comparison ? (
        <div className="mt-3 space-y-2.5">
          <Skeleton className="h-12 w-full rounded-2xl bg-white/15" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-28 rounded-2xl bg-white/15" />
            <Skeleton className="h-28 rounded-2xl bg-white/15" />
          </div>
          <p className="text-xs text-white/60">Memuat pembanding Open-Meteo...</p>
        </div>
      ) : error && !comparison ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-black/15 px-4 py-3 text-sm text-white/80">
          <p className="min-w-0 flex-1">
            Data pembanding Open-Meteo sementara tidak tersedia. Prakiraan resmi BMKG tetap aktif.
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/25"
          >
            <RefreshCw className="size-3.5" aria-hidden />
            Coba lagi
          </button>
        </div>
      ) : comparison ? (
        <>
          {(() => {
            const meta = bannerMeta(comparison.level);
            const StatusIcon = meta.icon;
            return (
              <div
                className={cn(
                  "mt-3 flex items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 text-sm leading-snug",
                  meta.classes,
                )}
              >
                <StatusIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                <p className="min-w-0">
                  <strong className="font-semibold">{meta.label}:</strong>{" "}
                  {comparison.summary}
                </p>
              </div>
            );
          })()}

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <article className="rounded-2xl bg-black/15 px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium tracking-wide text-white/70">
                  BMKG
                </p>
                <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] text-white/85">
                  Resmi RI
                </span>
              </div>
              <div className="mt-2.5 flex items-center gap-3">
                <WeatherIcon
                  code={comparison.bmkg.weather}
                  localDatetime={comparison.localDatetime}
                  className="size-8 text-white"
                />
                <div className="min-w-0">
                  <p className="text-2xl leading-none font-medium tabular-nums">
                    {Math.round(comparison.bmkg.temperature)}°
                  </p>
                  <p className="mt-1 truncate text-sm text-white/80">
                    {comparison.bmkg.weatherDesc}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/70">
                <span>Kelembapan {comparison.bmkg.humidity}%</span>
                <span className="inline-flex items-center gap-1">
                  <Wind className="size-3.5" aria-hidden />
                  {Math.round(comparison.bmkg.windSpeed)} km/j
                </span>
                <span>Awan {comparison.bmkg.cloudCover}%</span>
              </div>
            </article>

            <article className="rounded-2xl bg-black/15 px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium tracking-wide text-white/70">
                  Open-Meteo
                </p>
                <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] text-white/85">
                  Model global
                </span>
              </div>
              <div className="mt-2.5 flex items-center gap-3">
                <WeatherIcon
                  mood={comparison.external.mood}
                  localDatetime={comparison.localDatetime}
                  className="size-8 text-white"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <p className="text-2xl leading-none font-medium tabular-nums">
                      {Math.round(comparison.external.temperature)}°
                    </p>
                    <p className="text-xs text-white/70 tabular-nums">
                      Terasa {Math.round(comparison.external.apparentTemperature)}°
                    </p>
                  </div>
                  <p className="mt-1 truncate text-sm text-white/80">
                    {comparison.external.weatherDesc}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/70">
                <span className="inline-flex items-center gap-1">
                  <Droplets className="size-3.5" aria-hidden />
                  {comparison.external.precipitationProbability !== null
                    ? `${comparison.external.precipitationProbability}%`
                    : "—"}
                  {comparison.external.precipitationMm > 0
                    ? ` (${comparison.external.precipitationMm} mm)`
                    : ""}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Wind className="size-3.5" aria-hidden />
                  {Math.round(comparison.external.windSpeed)} km/j
                  {comparison.external.windGusts >= 25
                    ? ` (hembusan ${Math.round(comparison.external.windGusts)})`
                    : ""}
                </span>
                {showUv ? (
                  <span className="inline-flex items-center gap-1">
                    <Sun className="size-3.5" aria-hidden />
                    UV {Math.round(comparison.external.uvIndex!)}
                  </span>
                ) : null}
              </div>
            </article>
          </div>
          {calibration?.isCalibrationActive &&
          calibration.comparedCount >= MIN_CALIBRATION_SAMPLES &&
          calibration.preferredSource ? (
            <p className="mt-3 flex items-start gap-1.5 rounded-2xl bg-black/15 px-3 py-2 text-xs leading-snug text-white/85">
              <Sparkles className="mt-0.5 size-3.5 shrink-0 text-sky-200" aria-hidden />
              <span>
                {calibration.preferredSource === "open-meteo"
                  ? `Berdasarkan ${calibration.comparedCount} konfirmasi Anda di lokasi ini, Open-Meteo lebih sering sesuai (skor ${calibration.externalConditionScore}% vs BMKG ${calibration.bmkgConditionScore}%).`
                  : calibration.preferredSource === "bmkg"
                    ? `Berdasarkan ${calibration.comparedCount} konfirmasi Anda di lokasi ini, BMKG lebih sering sesuai (skor ${calibration.bmkgConditionScore}% vs Open-Meteo ${calibration.externalConditionScore}%).`
                    : `Berdasarkan ${calibration.comparedCount} konfirmasi Anda di lokasi ini, BMKG (${calibration.bmkgConditionScore}%) dan Open-Meteo (${calibration.externalConditionScore}%) cukup seimbang.`}
              </span>
            </p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
