"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Activity, AlertTriangle, Droplets, ExternalLink, MapPin, Wind } from "lucide-react";
import { LangitLogo } from "@/components/langit-logo";
import { WeatherIcon } from "@/components/weather-icon";
import { getAirQualityForLocation, type AirQualityReport } from "@/lib/air-quality";
import { withBasePath } from "@/lib/base-path";
import {
  getEarthquakes,
  getForecast,
  getWarningsForLocation,
  isAdm4,
} from "@/lib/bmkg";
import { buildRecommendations } from "@/lib/recommendations";
import type { Earthquake, ForecastResponse, WeatherWarning } from "@/lib/types";
import { themeGradient } from "@/lib/weather-theme";
import { cn } from "@/lib/utils";

const DEFAULT_ADM4 = "31.71.03.1001";

function subscribeSearch(onStoreChange: () => void) {
  window.addEventListener("popstate", onStoreChange);
  return () => window.removeEventListener("popstate", onStoreChange);
}

function getSearchSnapshot() {
  return window.location.search;
}

function getServerSearchSnapshot() {
  return "";
}

export function WeatherEmbed() {
  const search = useSyncExternalStore(
    subscribeSearch,
    getSearchSnapshot,
    getServerSearchSnapshot,
  );

  const options = useMemo(() => {
    const params = new URLSearchParams(search);
    const rawAdm4 = params.get("adm4")?.trim() ?? "";
    const adm4 = isAdm4(rawAdm4) ? rawAdm4 : DEFAULT_ADM4;
    const rawTheme = params.get("theme");
    const theme: "sky" | "dark" | "light" =
      rawTheme === "dark" || rawTheme === "light" ? rawTheme : "sky";
    const layout: "standard" | "compact" =
      params.get("layout") === "compact" ? "compact" : "standard";
    const adviceParam = params.get("advice");
    const showAdvice =
      adviceParam === "1" ? true : adviceParam === "0" ? false : layout === "standard";
    const showPm25 = params.get("pm25") === "1";
    const showQuake = params.get("quake") === "1";

    return { adm4, theme, layout, showAdvice, showPm25, showQuake };
  }, [search]);

  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  const [airQuality, setAirQuality] = useState<AirQualityReport | null>(null);
  const [warnings, setWarnings] = useState<WeatherWarning[]>([]);
  const [latestQuake, setLatestQuake] = useState<Earthquake | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setError(null);
      try {
        const fc = await getForecast(options.adm4);
        if (cancelled) return;
        setForecast(fc);

        getWarningsForLocation(fc.location)
          .then((res) => {
            if (!cancelled) setWarnings(res.warnings);
          })
          .catch(() => {
            if (!cancelled) setWarnings([]);
          });

        if (options.showPm25) {
          getAirQualityForLocation(fc.location)
            .then((report) => {
              if (!cancelled) setAirQuality(report);
            })
            .catch(() => {
              if (!cancelled) setAirQuality(null);
            });
        } else {
          setAirQuality(null);
        }

        if (options.showQuake) {
          getEarthquakes()
            .then((quakes) => {
              if (!cancelled && quakes.latest) setLatestQuake(quakes.latest);
            })
            .catch(() => {
              if (!cancelled) setLatestQuake(null);
            });
        } else {
          setLatestQuake(null);
        }
      } catch {
        if (!cancelled) {
          setError("Data cuaca BMKG belum tersedia.");
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [options.adm4, options.showPm25, options.showQuake]);

  const openAppUrl = withBasePath(`/?adm4=${encodeURIComponent(options.adm4)}`);
  const isLight = options.theme === "light";
  const isDark = options.theme === "dark";
  const current = forecast?.current ?? null;
  const gradient = current
    ? themeGradient(current.weather, current.localDatetime)
    : "from-[#14548c] via-[#2a74a8] to-[#8a6a2e]";

  const surfaceClass = isLight
    ? "bg-white text-slate-900 border border-slate-200"
    : isDark
      ? "bg-slate-950 text-white border border-white/10"
      : cn("bg-linear-to-br text-white", gradient);

  const subtleText = isLight ? "text-slate-600" : "text-white/75";
  const chipBg = isLight
    ? "bg-slate-100 text-slate-800 border-slate-200"
    : "bg-white/15 text-white border-white/15";

  const nextSlots = useMemo(() => {
    if (!forecast || !current) return [];
    const idx = forecast.slots.findIndex((slot) => slot.datetime === current.datetime);
    const start = Math.max(0, idx);
    return forecast.slots.slice(start, start + 4);
  }, [forecast, current]);

  const advice = useMemo(() => {
    if (!options.showAdvice || !forecast || !current) return [];
    return buildRecommendations(current, forecast.slots, undefined, airQuality).slice(0, 2);
  }, [options.showAdvice, forecast, current, airQuality]);

  if (error) {
    return (
      <div className={cn("flex min-h-dvh items-center justify-center p-4", surfaceClass)}>
        <div className="text-center text-xs">
          <p className="font-medium">{error}</p>
          <a
            href={openAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-1 underline underline-offset-4"
          >
            Buka Langit
            <ExternalLink className="size-3" />
          </a>
        </div>
      </div>
    );
  }

  if (!forecast || !current) {
    return (
      <div className={cn("flex min-h-dvh items-center justify-center p-4", surfaceClass)}>
        <p className={cn("text-xs", subtleText)}>Memuat cuaca BMKG...</p>
      </div>
    );
  }

  if (options.layout === "compact") {
    return (
      <div className={cn("flex min-h-dvh flex-col justify-between p-3.5", surfaceClass)}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <WeatherIcon
              code={current.weather}
              localDatetime={current.localDatetime}
              className="size-9 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-2xl leading-none font-semibold tabular-nums">
                  {Math.round(current.temperature)}°
                </p>
                <span className={cn("truncate text-xs", subtleText)}>{current.weatherDesc}</span>
              </div>
              <p className="mt-1 flex items-center gap-1 truncate text-xs font-medium">
                <MapPin className="size-3 shrink-0 opacity-75" aria-hidden />
                {forecast.location.desa}, {forecast.location.kotkab}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-1 text-[11px]">
            <span className={cn("inline-flex items-center gap-1 tabular-nums", subtleText)}>
              <Wind className="size-3" aria-hidden />
              {Math.round(current.windSpeed)} km/j
            </span>
            {options.showPm25 && airQuality?.effectivePm25 !== null && airQuality?.effectivePm25 !== undefined ? (
              <span className={cn("rounded-full border px-2 py-0.5 text-[10px] font-medium", chipBg)}>
                PM2.5 {Math.round(airQuality.effectivePm25)}
              </span>
            ) : null}
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between border-t border-current/10 pt-2 text-[10px]">
          <span className={subtleText}>Sumber: Data Terbuka BMKG</span>
          <a
            href={openAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold hover:underline"
          >
            Langit
            <ExternalLink className="size-2.5" aria-hidden />
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex min-h-dvh flex-col justify-between p-4", surfaceClass)}>
      <div className="space-y-3">
        <header className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <LangitLogo className="size-3.5 shrink-0" />
              <span className={cn("text-[10px] font-semibold tracking-[0.16em]", subtleText)}>
                LANGIT · BMKG
              </span>
            </div>
            <h1 className="mt-1 truncate text-base font-semibold">
              {forecast.location.desa}
            </h1>
            <p className={cn("truncate text-xs", subtleText)}>
              {forecast.location.kecamatan}, {forecast.location.kotkab}
            </p>
          </div>

          <a
            href={openAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition hover:opacity-90",
              chipBg,
            )}
          >
            Buka
            <ExternalLink className="size-3" aria-hidden />
          </a>
        </header>

        {warnings[0] ? (
          <div
            className={cn(
              "flex items-start gap-2 rounded-xl border px-3 py-2 text-xs",
              isLight
                ? "border-amber-300 bg-amber-50 text-amber-950"
                : "border-amber-300/45 bg-amber-500/25 text-white",
            )}
          >
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <p className="line-clamp-2 leading-snug">{warnings[0].headline}</p>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <WeatherIcon
              code={current.weather}
              localDatetime={current.localDatetime}
              className="size-11 shrink-0"
            />
            <div>
              <p className="text-4xl leading-none font-light tabular-nums">
                {Math.round(current.temperature)}°
              </p>
              <p className="mt-1 text-sm font-medium">{current.weatherDesc}</p>
            </div>
          </div>

          <div className={cn("space-y-1 text-right text-xs tabular-nums", subtleText)}>
            <p className="inline-flex items-center justify-end gap-1">
              <Droplets className="size-3.5" aria-hidden />
              {current.humidity}%
            </p>
            <p className="flex items-center justify-end gap-1">
              <Wind className="size-3.5" aria-hidden />
              {Math.round(current.windSpeed)} km/j
            </p>
            {options.showPm25 &&
            airQuality?.effectivePm25 !== null &&
            airQuality?.effectivePm25 !== undefined ? (
              <p className="font-medium">
                PM2.5 {Math.round(airQuality.effectivePm25)} µg/m³
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {nextSlots.map((slot) => (
            <div
              key={slot.datetime}
              className={cn(
                "flex flex-col items-center rounded-xl border px-2 py-2 text-center",
                chipBg,
              )}
            >
              <span className={cn("text-[10px] tabular-nums", subtleText)}>
                {slot.localDatetime.slice(11, 16)}
              </span>
              <WeatherIcon
                code={slot.weather}
                localDatetime={slot.localDatetime}
                className="my-1 size-4"
              />
              <span className="text-xs font-semibold tabular-nums">
                {Math.round(slot.temperature)}°
              </span>
            </div>
          ))}
        </div>

        {advice.length > 0 ? (
          <div className={cn("space-y-1 rounded-xl border px-3 py-2 text-[11px]", chipBg)}>
            {advice.map((item) => (
              <p key={item.id} className="truncate">
                <strong className="font-semibold">{item.label}:</strong> {item.title}
              </p>
            ))}
          </div>
        ) : null}

        {options.showQuake && latestQuake ? (
          <div
            className={cn(
              "flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px]",
              chipBg,
            )}
          >
            <Activity className="size-3.5 shrink-0" aria-hidden />
            <p className="min-w-0 truncate">
              <strong>M {latestQuake.magnitude}</strong> · {latestQuake.region}
            </p>
          </div>
        ) : null}
      </div>

      <footer className={cn("mt-3 flex items-center justify-between border-t border-current/10 pt-2 text-[10px]", subtleText)}>
        <span>Sumber: Data Terbuka BMKG</span>
        <a
          href={openAppUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium hover:underline"
        >
          Buka di Langit ↗
        </a>
      </footer>
    </div>
  );
}
