"use client";

import { useMemo, useState } from "react";
import { Anchor, Compass, Navigation, RefreshCw, Waves, Wind } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import type { AirQualityReport, AirQualityTone } from "@/lib/air-quality";
import { formatRelativeTime } from "@/lib/bmkg-time";
import {
  formatWaveDirection,
  waveCategoryTone,
  type OpenMeteoMarineCurrent,
} from "@/lib/maritime";
import type { MaritimeForecast, MaritimeZone } from "@/lib/types";
import { cn } from "@/lib/utils";

type EnvironmentPanelProps = {
  airQuality: AirQualityReport | null;
  airQualityLoading: boolean;
  airQualityError: string | null;
  onRetryAirQuality: () => void;
  maritimeZones: MaritimeZone[];
  allMaritimeZones: MaritimeZone[];
  selectedZoneCode: string | null;
  onSelectZoneCode: (code: string) => void;
  maritimeForecast: MaritimeForecast | null;
  maritimeLoading: boolean;
  maritimeError: string | null;
  onRetryMaritime: () => void;
  marineCurrent: OpenMeteoMarineCurrent | null;
  nowMs: number | null;
};

function aqBadgeClasses(tone: AirQualityTone) {
  if (tone === "good") return "border-emerald-300/35 bg-emerald-400/20 text-emerald-50";
  if (tone === "moderate") return "border-sky-200/35 bg-sky-300/20 text-white";
  if (tone === "unhealthy") return "border-amber-300/45 bg-amber-400/25 text-amber-50";
  if (tone === "very_unhealthy" || tone === "hazardous") {
    return "border-red-300/50 bg-red-500/30 text-red-50";
  }
  return "border-white/20 bg-white/15 text-white/80";
}

function waveBadgeClasses(tone: "calm" | "moderate" | "high") {
  if (tone === "calm") return "border-emerald-300/35 bg-emerald-400/20 text-emerald-50";
  if (tone === "moderate") return "border-amber-300/45 bg-amber-400/25 text-amber-50";
  return "border-red-300/50 bg-red-500/30 text-red-50";
}

function formatMaritimeHour(localDatetime: string) {
  const match = localDatetime.match(/(\d{2}:\d{2})/);
  return match ? match[1] : localDatetime.slice(11, 16);
}

function getUpcomingMaritimeSlots(forecast: MaritimeForecast | null) {
  if (!forecast || forecast.slots.length === 0) return [];
  const activeUtc = forecast.current?.utcDatetime;
  const currentIdx = activeUtc
    ? forecast.slots.findIndex((slot) => slot.utcDatetime === activeUtc)
    : 0;
  const start = Math.max(0, currentIdx);
  return forecast.slots.slice(start, start + 4);
}

export function EnvironmentPanel({
  airQuality,
  airQualityLoading,
  airQualityError,
  onRetryAirQuality,
  maritimeZones,
  allMaritimeZones,
  selectedZoneCode,
  onSelectZoneCode,
  maritimeForecast,
  maritimeLoading,
  maritimeError,
  onRetryMaritime,
  marineCurrent,
  nowMs,
}: EnvironmentPanelProps) {
  const [zoneFilter, setZoneFilter] = useState("");
  const [showAllZones, setShowAllZones] = useState(false);

  const visibleZones = useMemo(() => {
    const source = showAllZones || maritimeZones.length === 0 ? allMaritimeZones : maritimeZones;
    const needle = zoneFilter.trim().toLowerCase();
    if (!needle) return source.slice(0, showAllZones ? 60 : source.length);
    return allMaritimeZones
      .filter(
        (z) =>
          z.name.toLowerCase().includes(needle) ||
          z.province.toLowerCase().includes(needle) ||
          z.code.toLowerCase().includes(needle),
      )
      .slice(0, 40);
  }, [showAllZones, maritimeZones, allMaritimeZones, zoneFilter]);

  const hourlyTrend = useMemo(() => {
    const points = airQuality?.openMeteo?.hourly ?? [];
    if (points.length === 0) return [];
    const startMs = nowMs ?? airQuality?.fetchedAt ?? null;
    if (startMs === null) return [];
    return points
      .filter((pt) => pt.timestampMs >= startMs - 3600_000 && pt.pm25 !== null)
      .slice(0, 12);
  }, [airQuality?.openMeteo?.hourly, airQuality?.fetchedAt, nowMs]);

  const maxTrendPm = useMemo(() => {
    if (hourlyTrend.length === 0) return 1;
    return Math.max(25, ...hourlyTrend.map((p) => p.pm25 ?? 0));
  }, [hourlyTrend]);

  const upcomingMaritimeSlots = getUpcomingMaritimeSlots(maritimeForecast);

  const activeMaritime = maritimeForecast?.current ?? null;
  const waveTone = activeMaritime
    ? waveCategoryTone(activeMaritime.waveCat, activeMaritime.waveHeight)
    : "calm";

  return (
    <section
      aria-label="Kualitas udara dan cuaca maritim"
      className="mt-6 grid gap-4 lg:grid-cols-2"
    >
      {/* Air Quality Card */}
      <article className="flex flex-col rounded-3xl bg-white/10 p-4 backdrop-blur">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-medium tracking-wide text-white/75">
              KUALITAS UDARA (PM2.5)
            </h2>
            <p className="mt-0.5 text-xs text-white/60">
              {airQuality ? airQuality.sourceLabel : "Stasiun BMKG & model CAMS Open-Meteo"}
            </p>
          </div>
          {airQuality && airQuality.category.tone !== "unknown" ? (
            <span
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-xs font-medium",
                aqBadgeClasses(airQuality.category.tone),
              )}
            >
              {airQuality.category.label}
            </span>
          ) : null}
        </div>

        {airQualityLoading && !airQuality ? (
          <div className="mt-4 space-y-2.5">
            <Skeleton className="h-12 w-36 bg-white/15" />
            <Skeleton className="h-12 w-full bg-white/15" />
          </div>
        ) : airQualityError && !airQuality ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-black/15 px-3.5 py-3 text-xs text-white/80">
            <span>Data kualitas udara sementara tidak tersedia.</span>
            <button
              type="button"
              onClick={onRetryAirQuality}
              className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 font-medium text-white hover:bg-white/25"
            >
              <RefreshCw className="size-3" />
              Coba lagi
            </button>
          </div>
        ) : airQuality ? (
          <div className="mt-3 flex flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex items-baseline gap-2">
                <p className="text-4xl font-light tabular-nums">
                  {airQuality.effectivePm25 !== null
                    ? airQuality.effectivePm25.toFixed(1)
                    : "—"}
                </p>
                <span className="text-sm text-white/70">µg/m³</span>
              </div>
              {airQuality.openMeteo?.usAqi !== null &&
              airQuality.openMeteo?.usAqi !== undefined ? (
                <div className="rounded-2xl bg-black/15 px-3 py-1.5 text-right">
                  <p className="text-[10px] tracking-wide text-white/60">US AQI (CAMS)</p>
                  <p className="text-base font-medium tabular-nums">
                    {Math.round(airQuality.openMeteo.usAqi)}
                  </p>
                </div>
              ) : null}
            </div>

            <p className="text-xs leading-relaxed text-white/80">{airQuality.category.guidance}</p>

            {airQuality.bmkgStation ? (
              <div className="rounded-2xl bg-black/15 px-3 py-2 text-xs text-white/80">
                <p>
                  Stasiun BMKG terdekat:{" "}
                  <strong className="font-medium text-white">
                    {airQuality.bmkgStation.station.location}
                  </strong>{" "}
                  (±{airQuality.bmkgStation.distanceKm} km) ·{" "}
                  <span className="tabular-nums font-medium text-white">
                    {airQuality.bmkgStation.station.pm25} µg/m³
                  </span>
                </p>
                <p className="mt-0.5 text-[11px] text-white/60">
                  {airQuality.bmkgStation.station.category || "Terukur"}
                  {airQuality.bmkgStation.station.time
                    ? ` · ${formatRelativeTime(airQuality.bmkgStation.station.time, nowMs) ?? airQuality.bmkgStation.station.time.slice(11, 16)}`
                    : ""}
                  {!airQuality.bmkgStation.isNearby
                    ? " · Jarak >50 km, angka utama memakai model lokal CAMS"
                    : ""}
                </p>
              </div>
            ) : null}

            {airQuality.openMeteo ? (
              <div className="grid grid-cols-4 gap-2 text-center">
                <MiniMetric
                  label="PM2.5"
                  value={
                    airQuality.openMeteo.pm25 !== null
                      ? `${airQuality.openMeteo.pm25.toFixed(0)}`
                      : "—"
                  }
                />
                <MiniMetric
                  label="PM10"
                  value={
                    airQuality.openMeteo.pm10 !== null
                      ? `${airQuality.openMeteo.pm10.toFixed(0)}`
                      : "—"
                  }
                />
                <MiniMetric
                  label="O₃"
                  value={
                    airQuality.openMeteo.ozone !== null
                      ? `${Math.round(airQuality.openMeteo.ozone)}`
                      : "—"
                  }
                />
                <MiniMetric
                  label="NO₂"
                  value={
                    airQuality.openMeteo.no2 !== null
                      ? `${Math.round(airQuality.openMeteo.no2)}`
                      : "—"
                  }
                />
              </div>
            ) : null}

            {hourlyTrend.length > 0 ? (
              <div className="mt-auto pt-1">
                <div className="mb-1.5 flex items-center justify-between text-[11px] text-white/60">
                  <span>Tren PM2.5 12 jam ke depan</span>
                  <span>model CAMS (µg/m³)</span>
                </div>
                <div className="flex h-12 items-end gap-1 rounded-2xl bg-black/15 px-2.5 py-2">
                  {hourlyTrend.map((point) => {
                    const val = point.pm25 ?? 0;
                    const heightPct = Math.max(12, Math.min(100, (val / maxTrendPm) * 100));
                    const barColor =
                      val <= 15.5
                        ? "bg-emerald-300/80"
                        : val <= 55.4
                          ? "bg-sky-200/80"
                          : val <= 150.4
                            ? "bg-amber-300/90"
                            : "bg-red-400/90";
                    return (
                      <div
                        key={point.timestampMs}
                        title={`PM2.5 ${val.toFixed(1)} µg/m³`}
                        className="flex h-full flex-1 items-end"
                      >
                        <div
                          className={cn("w-full rounded-t-sm transition-all", barColor)}
                          style={{ height: `${heightPct}%` }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </article>

      {/* Maritime Card */}
      <article className="flex flex-col rounded-3xl bg-white/10 p-4 backdrop-blur">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="flex items-center gap-1.5 text-sm font-medium tracking-wide text-white/75">
              <Anchor className="size-3.5" aria-hidden />
              CUACA MARITIM &amp; GELOMBANG
            </h2>
            <p className="mt-0.5 truncate text-xs text-white/60">
              {maritimeForecast ? `${maritimeForecast.name} · BMKG` : "Data perairan resmi BMKG"}
            </p>
          </div>
          {activeMaritime ? (
            <span
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-xs font-medium",
                waveBadgeClasses(waveTone),
              )}
            >
              {activeMaritime.waveCat}
            </span>
          ) : null}
        </div>

        {/* Zone selector */}
        {allMaritimeZones.length > 0 ? (
          <div className="mt-3 flex flex-col gap-2">
            <div className="flex gap-2">
              <select
                aria-label="Pilih wilayah perairan BMKG"
                value={selectedZoneCode ?? ""}
                onChange={(event) => onSelectZoneCode(event.target.value)}
                className="h-8 min-w-0 flex-1 rounded-full border border-white/20 bg-black/25 px-3 text-xs text-white outline-none focus:border-white/50"
              >
                {visibleZones.map((zone) => (
                  <option key={zone.code} value={zone.code} className="bg-slate-900 text-white">
                    {showAllZones ? `${zone.name} (${zone.province})` : zone.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  setShowAllZones((prev) => !prev);
                  setZoneFilter("");
                }}
                className="shrink-0 rounded-full border border-white/15 bg-white/10 px-2.5 text-[11px] font-medium text-white/85 transition hover:bg-white/20"
              >
                {showAllZones ? "Provinsi ini" : "Semua"}
              </button>
            </div>
            {showAllZones ? (
              <input
                type="search"
                value={zoneFilter}
                onChange={(event) => setZoneFilter(event.target.value)}
                placeholder="Cari perairan (mis. Selat Sunda, Bali)..."
                className="h-8 rounded-full border border-white/15 bg-black/20 px-3 text-xs text-white placeholder:text-white/50 outline-none focus:border-white/45"
              />
            ) : null}
          </div>
        ) : null}

        {maritimeLoading && !maritimeForecast ? (
          <div className="mt-4 space-y-2.5">
            <Skeleton className="h-12 w-40 bg-white/15" />
            <Skeleton className="h-16 w-full bg-white/15" />
          </div>
        ) : maritimeError && !maritimeForecast ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-black/15 px-3.5 py-3 text-xs text-white/80">
            <span>Prakiraan perairan BMKG sementara tidak tersedia.</span>
            <button
              type="button"
              onClick={onRetryMaritime}
              className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 font-medium text-white hover:bg-white/25"
            >
              <RefreshCw className="size-3" />
              Coba lagi
            </button>
          </div>
        ) : activeMaritime ? (
          <div className="mt-3 flex flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex items-baseline gap-2">
                <Waves className="size-5 self-center text-white/80" aria-hidden />
                <p className="text-4xl font-light tabular-nums">
                  {activeMaritime.waveHeight !== null ? activeMaritime.waveHeight.toFixed(1) : "—"}
                </p>
                <span className="text-sm text-white/70">m</span>
              </div>
              <p className="text-xs text-white/80">{activeMaritime.weather}</p>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-2xl bg-black/15 px-3 py-2">
                <p className="flex items-center gap-1 text-[11px] text-white/60">
                  <Wind className="size-3" aria-hidden />
                  Angin laut
                </p>
                <p className="mt-1 font-medium tabular-nums">
                  {activeMaritime.windSpeed !== null ? `${activeMaritime.windSpeed} kt` : "—"}
                  {activeMaritime.windGust !== null ? ` (gust ${activeMaritime.windGust})` : ""}
                </p>
                <p className="text-[11px] text-white/65">dari {activeMaritime.windFrom}</p>
              </div>
              <div className="rounded-2xl bg-black/15 px-3 py-2">
                <p className="flex items-center gap-1 text-[11px] text-white/60">
                  <Navigation className="size-3" aria-hidden />
                  Arus laut
                </p>
                <p className="mt-1 font-medium tabular-nums">
                  {activeMaritime.currentSpeed !== null ? `${activeMaritime.currentSpeed} kt` : "—"}
                </p>
                <p className="text-[11px] text-white/65">ke {activeMaritime.currentTo}</p>
              </div>
            </div>

            {marineCurrent ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-white/10 bg-black/15 px-3 py-2 text-xs text-white/80">
                <span className="inline-flex items-center gap-1">
                  <Compass className="size-3.5 text-white/65" aria-hidden />
                  Open-Meteo Pesisir:
                </span>
                {marineCurrent.seaSurfaceTemperature !== null ? (
                  <span className="tabular-nums">
                    SST <strong>{marineCurrent.seaSurfaceTemperature.toFixed(1)}°C</strong>
                  </span>
                ) : null}
                {marineCurrent.wavePeriod !== null ? (
                  <span className="tabular-nums">
                    Periode <strong>{marineCurrent.wavePeriod.toFixed(1)} dtk</strong>
                  </span>
                ) : null}
                {marineCurrent.waveDirection !== null ? (
                  <span>Arah {formatWaveDirection(marineCurrent.waveDirection)}</span>
                ) : null}
              </div>
            ) : null}

            {upcomingMaritimeSlots.length > 0 ? (
              <div className="mt-auto grid grid-cols-4 gap-1.5 pt-1">
                {upcomingMaritimeSlots.map((slot) => (
                  <div
                    key={slot.utcDatetime || slot.localDatetime}
                    className="rounded-xl bg-black/15 px-2 py-2 text-center"
                  >
                    <p className="text-[10px] text-white/60">
                      {formatMaritimeHour(slot.localDatetime)}
                    </p>
                    <p className="mt-0.5 text-sm font-medium tabular-nums">
                      {slot.waveHeight !== null ? `${slot.waveHeight.toFixed(1)}m` : "—"}
                    </p>
                    <p className="truncate text-[10px] text-white/65">{slot.waveCat}</p>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <p className="mt-3 text-xs text-white/70">
            Pilih wilayah perairan untuk melihat prakiraan gelombang, angin, dan arus dari BMKG.
          </p>
        )}
      </article>
    </section>
  );
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-black/15 px-2 py-1.5">
      <p className="text-[10px] text-white/60">{label}</p>
      <p className="mt-0.5 text-xs font-medium tabular-nums">{value}</p>
    </div>
  );
}
