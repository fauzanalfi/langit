"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, AlertTriangle, CheckCircle2, CloudRain, Route, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { WeatherIcon } from "@/components/weather-icon";
import { getForecast, getWarningsForLocation } from "@/lib/bmkg";
import {
  evaluateCommute,
  updateCommuteConfig,
  useCommuteConfig,
  type CommuteLegEvaluation,
  type CommuteLegStatus,
} from "@/lib/commute";
import { getOpenMeteoForecast, type OpenMeteoForecast } from "@/lib/open-meteo";
import type { SavedLocation } from "@/lib/saved-locations";
import type { ForecastResponse, Village, WeatherWarning } from "@/lib/types";
import { buildComparisonMap } from "@/lib/weather-comparison";
import { FEATURED_VILLAGES, preloadVillages, searchVillages } from "@/lib/wilayah";
import { cn } from "@/lib/utils";

type CommuteSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentLocation: Village | null;
  savedLocations: SavedLocation[];
};

const DEPART_PRESETS = [6, 7, 8, 9];
const RETURN_PRESETS = [16, 17, 18, 19, 20];
const HOUR_OPTIONS = Array.from({ length: 24 }, (_, hour) => hour);

function formatHourOption(hour: number) {
  return `${String(hour).padStart(2, "0")}:00`;
}

function legStatusMeta(status: CommuteLegStatus) {
  if (status === "badai") {
    return {
      classes: "border-red-500/35 bg-red-500/10 text-red-900 dark:text-red-200",
      badge: "bg-red-600 text-white",
      icon: AlertTriangle,
    };
  }
  if (status === "hujan") {
    return {
      classes: "border-amber-500/35 bg-amber-500/10 text-amber-950 dark:text-amber-200",
      badge: "bg-amber-500 text-white",
      icon: CloudRain,
    };
  }
  if (status === "waspada") {
    return {
      classes: "border-sky-500/35 bg-sky-500/10 text-sky-950 dark:text-sky-200",
      badge: "bg-sky-600 text-white",
      icon: AlertTriangle,
    };
  }
  return {
    classes: "border-emerald-500/30 bg-emerald-500/10 text-emerald-950 dark:text-emerald-200",
    badge: "bg-emerald-600 text-white",
    icon: CheckCircle2,
  };
}

export function CommuteSheet({
  open,
  onOpenChange,
  currentLocation,
  savedLocations,
}: CommuteSheetProps) {
  const config = useCommuteConfig();
  const origin = config.origin ?? currentLocation;
  const destination = config.destination;

  const [pickingSide, setPickingSide] = useState<"origin" | "destination" | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Village[]>([]);
  const [searching, setSearching] = useState(false);

  const [dataState, setDataState] = useState<{
    key: string;
    loading: boolean;
    error: string | null;
    originForecast: ForecastResponse | null;
    destForecast: ForecastResponse | null;
    originExternal: OpenMeteoForecast | null;
    destExternal: OpenMeteoForecast | null;
    originWarnings: WeatherWarning[];
    destWarnings: WeatherWarning[];
  }>({
    key: "",
    loading: false,
    error: null,
    originForecast: null,
    destForecast: null,
    originExternal: null,
    destExternal: null,
    originWarnings: [],
    destWarnings: [],
  });

  const pairKey =
    open && origin && destination ? `${origin.adm4}->${destination.adm4}` : "";

  useEffect(() => {
    if (!pickingSide) return;
    preloadVillages();
  }, [pickingSide]);

  useEffect(() => {
    if (!pickingSide) return;
    let cancelled = false;
    const handle = window.setTimeout(async () => {
      const trimmed = query.trim();
      if (trimmed.length < 2) {
        if (!cancelled) setResults([]);
        return;
      }
      if (!cancelled) setSearching(true);
      try {
        const matches = await searchVillages(trimmed, 8);
        if (!cancelled) setResults(matches);
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [query, pickingSide]);

  useEffect(() => {
    if (!open || !origin || !destination || !pairKey) return;
    let cancelled = false;
    const targetOrigin = origin;
    const targetDest = destination;

    async function loadPair() {
      try {
        const [origFc, destFc] = await Promise.all([
          getForecast(targetOrigin.adm4),
          getForecast(targetDest.adm4),
        ]);
        const [origExt, destExt, origWarn, destWarn] = await Promise.all([
          getOpenMeteoForecast(
            origFc.location.lat,
            origFc.location.lon,
            origFc.location.timezone,
          ).catch(() => null),
          getOpenMeteoForecast(
            destFc.location.lat,
            destFc.location.lon,
            destFc.location.timezone,
          ).catch(() => null),
          getWarningsForLocation(origFc.location)
            .then((r) => r.warnings)
            .catch(() => [] as WeatherWarning[]),
          getWarningsForLocation(destFc.location)
            .then((r) => r.warnings)
            .catch(() => [] as WeatherWarning[]),
        ]);
        if (cancelled) return;
        setDataState({
          key: pairKey,
          loading: false,
          error: null,
          originForecast: origFc,
          destForecast: destFc,
          originExternal: origExt,
          destExternal: destExt,
          originWarnings: origWarn,
          destWarnings: destWarn,
        });
      } catch {
        if (!cancelled) {
          setDataState({
            key: pairKey,
            loading: false,
            error: "Prakiraan rute belum bisa diambil dari BMKG. Coba lagi sesaat lagi.",
            originForecast: null,
            destForecast: null,
            originExternal: null,
            destExternal: null,
            originWarnings: [],
            destWarnings: [],
          });
        }
      }
    }

    void loadPair();
    return () => {
      cancelled = true;
    };
  }, [open, origin, destination, pairKey]);

  const activeData = dataState.key === pairKey ? dataState : null;
  const isLoading = Boolean(pairKey) && !activeData;

  const report = useMemo(() => {
    if (!activeData?.originForecast || !activeData?.destForecast) return null;
    const origComp = buildComparisonMap(
      activeData.originForecast.slots,
      activeData.originExternal,
    );
    const destComp = buildComparisonMap(
      activeData.destForecast.slots,
      activeData.destExternal,
    );
    return evaluateCommute({
      originForecast: activeData.originForecast,
      destinationForecast: activeData.destForecast,
      originComparisons: origComp,
      destinationComparisons: destComp,
      departHour: config.departHour,
      returnHour: config.returnHour,
      dayOffset: config.dayOffset,
    });
  }, [activeData, config.departHour, config.returnHour, config.dayOffset]);

  function handleSelectVillage(village: Village) {
    if (pickingSide === "origin") {
      updateCommuteConfig({ origin: village });
    } else if (pickingSide === "destination") {
      updateCommuteConfig({ origin: origin ?? currentLocation, destination: village });
    }
    setPickingSide(null);
    setQuery("");
    setResults([]);
  }

  function handleSwap() {
    if (!origin || !destination) return;
    updateCommuteConfig({ origin: destination, destination: origin });
  }

  const quickChoices = useMemo(() => {
    const map = new Map<string, { village: Village; badge?: string }>();
    for (const loc of savedLocations) {
      map.set(loc.adm4, { village: loc, badge: loc.label });
    }
    for (const v of FEATURED_VILLAGES) {
      if (!map.has(v.adm4)) {
        map.set(v.adm4, { village: v });
      }
    }
    return [...map.values()].slice(0, 8);
  }, [savedLocations]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[88dvh] max-w-lg overflow-y-auto rounded-t-3xl sm:bottom-6 sm:rounded-3xl"
      >
        <SheetHeader className="pr-12">
          <div className="flex items-center gap-2">
            <Route className="size-4 text-primary" aria-hidden />
            <SheetTitle>Cek Cuaca Rute Komuter</SheetTitle>
          </div>
          <SheetDescription>
            Bandingkan cuaca titik berangkat dan tujuan untuk jadwal pergi–pulang Anda.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-4 px-4 pb-6">
          {/* Origin & Destination selectors */}
          <div className="rounded-2xl border bg-muted/35 p-3">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setPickingSide("origin");
                    setQuery("");
                  }}
                  className={cn(
                    "flex w-full flex-col rounded-xl border bg-background px-3 py-2 text-left transition hover:bg-muted/60",
                    pickingSide === "origin" && "border-primary ring-1 ring-primary",
                  )}
                >
                  <span className="text-[10px] font-medium tracking-wide text-muted-foreground">
                    TITIK ASAL
                  </span>
                  <span className="truncate text-sm font-medium text-foreground">
                    {origin ? `${origin.desa}, ${origin.kotkab}` : "Pilih kelurahan asal"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPickingSide("destination");
                    setQuery("");
                  }}
                  className={cn(
                    "flex w-full flex-col rounded-xl border bg-background px-3 py-2 text-left transition hover:bg-muted/60",
                    pickingSide === "destination" && "border-primary ring-1 ring-primary",
                  )}
                >
                  <span className="text-[10px] font-medium tracking-wide text-muted-foreground">
                    TITIK TUJUAN
                  </span>
                  <span className="truncate text-sm font-medium text-foreground">
                    {destination
                      ? `${destination.desa}, ${destination.kotkab}`
                      : "Pilih kelurahan tujuan"}
                  </span>
                </button>
              </div>

              <Button
                type="button"
                variant="outline"
                size="icon"
                className="shrink-0 rounded-full"
                onClick={handleSwap}
                disabled={!origin || !destination}
                aria-label="Tukar asal dan tujuan"
                title="Tukar asal dan tujuan"
              >
                <ArrowLeftRight className="size-4" />
              </Button>
            </div>

            {pickingSide ? (
              <div className="mt-3 space-y-2.5 border-t pt-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-foreground">
                    Pilih kelurahan {pickingSide === "origin" ? "asal" : "tujuan"}
                  </p>
                  <button
                    type="button"
                    onClick={() => setPickingSide(null)}
                    className="text-xs text-muted-foreground hover:text-foreground"
                  >
                    Batal
                  </button>
                </div>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Cari desa/kelurahan, kecamatan, kota..."
                    className="pl-8"
                    autoFocus
                  />
                </div>
                {query.trim().length < 2 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {quickChoices.map(({ village, badge }) => (
                      <button
                        key={village.adm4}
                        type="button"
                        onClick={() => handleSelectVillage(village)}
                        className="rounded-full border bg-background px-2.5 py-1 text-xs transition hover:bg-muted"
                      >
                        {badge ? `${badge} · ` : ""}
                        {village.desa}
                      </button>
                    ))}
                  </div>
                ) : searching ? (
                  <p className="text-xs text-muted-foreground">Mencari kelurahan...</p>
                ) : results.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Tidak ada hasil yang cocok.</p>
                ) : (
                  <ul className="max-h-44 divide-y overflow-y-auto rounded-xl border bg-background">
                    {results.map((village) => (
                      <li key={village.adm4}>
                        <button
                          type="button"
                          onClick={() => handleSelectVillage(village)}
                          className="flex w-full flex-col px-3 py-2 text-left hover:bg-muted/60"
                        >
                          <span className="text-sm font-medium">{village.desa}</span>
                          <span className="text-xs text-muted-foreground">
                            {village.kecamatan}, {village.kotkab}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
          </div>

          {/* Day & Time controls */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
              <button
                type="button"
                aria-pressed={config.dayOffset === 0}
                onClick={() => updateCommuteConfig({ dayOffset: 0 })}
                className={cn(
                  "rounded-full py-1.5 text-xs font-medium transition",
                  config.dayOffset === 0
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Hari ini
              </button>
              <button
                type="button"
                aria-pressed={config.dayOffset === 1}
                onClick={() => updateCommuteConfig({ dayOffset: 1 })}
                className={cn(
                  "rounded-full py-1.5 text-xs font-medium transition",
                  config.dayOffset === 1
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Besok
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">Jam Berangkat</span>
                  <select
                    aria-label="Pilih jam berangkat"
                    value={config.departHour}
                    onChange={(event) =>
                      updateCommuteConfig({ departHour: Number(event.target.value) })
                    }
                    className="rounded-md border bg-background px-2 py-0.5 text-xs font-medium"
                  >
                    {HOUR_OPTIONS.map((hour) => (
                      <option key={hour} value={hour}>
                        {formatHourOption(hour)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap gap-1">
                  {DEPART_PRESETS.map((hour) => (
                    <button
                      key={hour}
                      type="button"
                      onClick={() => updateCommuteConfig({ departHour: hour })}
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[11px] font-medium transition",
                        config.departHour === hour
                          ? "border-primary bg-primary text-primary-foreground"
                          : "bg-background hover:bg-muted",
                      )}
                    >
                      {formatHourOption(hour)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">Jam Pulang</span>
                  <select
                    aria-label="Pilih jam pulang"
                    value={config.returnHour}
                    onChange={(event) =>
                      updateCommuteConfig({ returnHour: Number(event.target.value) })
                    }
                    className="rounded-md border bg-background px-2 py-0.5 text-xs font-medium"
                  >
                    {HOUR_OPTIONS.map((hour) => (
                      <option key={hour} value={hour}>
                        {formatHourOption(hour)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap gap-1">
                  {RETURN_PRESETS.map((hour) => (
                    <button
                      key={hour}
                      type="button"
                      onClick={() => updateCommuteConfig({ returnHour: hour })}
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[11px] font-medium transition",
                        config.returnHour === hour
                          ? "border-primary bg-primary text-primary-foreground"
                          : "bg-background hover:bg-muted",
                      )}
                    >
                      {formatHourOption(hour)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Result */}
          {!destination ? (
            <div className="rounded-2xl border border-dashed p-5 text-center text-xs text-muted-foreground">
              Pilih kelurahan tujuan untuk melihat ringkasan cuaca pergi–pulang dan rekomendasi
              perlengkapan.
            </div>
          ) : isLoading ? (
            <div className="rounded-2xl border bg-muted/30 p-5 text-center text-xs text-muted-foreground">
              Memuat prakiraan BMKG untuk kedua titik rute...
            </div>
          ) : activeData?.error ? (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs">
              {activeData.error}
            </div>
          ) : report ? (
            <div className="space-y-3">
              <div className="rounded-2xl border bg-muted/40 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-medium tracking-wide text-muted-foreground">
                    RINGKASAN KOMUTER
                  </span>
                  <Badge variant="secondary" className="rounded-full text-[11px] tabular-nums">
                    ±{report.distanceKm} km garis lurus
                  </Badge>
                </div>
                <p className="mt-1.5 text-sm font-semibold leading-snug text-foreground">
                  {report.headline}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {report.gear.map((item) => (
                    <Badge key={item} variant="outline" className="rounded-full text-[11px]">
                      {item}
                    </Badge>
                  ))}
                </div>
              </div>

              {(activeData?.originWarnings.length ?? 0) > 0 ||
              (activeData?.destWarnings.length ?? 0) > 0 ? (
                <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs leading-relaxed">
                  <p className="font-semibold text-foreground">Peringatan dini Nowcast aktif</p>
                  {activeData?.originWarnings[0] ? (
                    <p className="mt-0.5 text-muted-foreground">
                      Asal ({origin?.desa}): {activeData.originWarnings[0].headline}
                    </p>
                  ) : null}
                  {activeData?.destWarnings[0] ? (
                    <p className="mt-0.5 text-muted-foreground">
                      Tujuan ({destination?.desa}): {activeData.destWarnings[0].headline}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <LegCard title="BERANGKAT" leg={report.outbound} />
              <LegCard title="PULANG" leg={report.inbound} />

              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Menggabungkan prakiraan slot 3 jam BMKG dan pembanding Open-Meteo (bila tersedia).
                Perhatikan kondisi jalan dan hujan lokal selama perjalanan.
              </p>
            </div>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function LegCard({ title, leg }: { title: string; leg: CommuteLegEvaluation }) {
  const meta = legStatusMeta(leg.status);
  const StatusIcon = meta.icon;
  return (
    <article className={cn("rounded-2xl border p-3.5", meta.classes)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <StatusIcon className="size-4 shrink-0" aria-hidden />
          <span className="text-xs font-semibold">
            {title} · {formatHourOption(leg.targetHour)}
          </span>
        </div>
        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", meta.badge)}>
          {leg.label}
        </span>
      </div>
      <p className="mt-1.5 text-xs leading-relaxed opacity-90">{leg.summary}</p>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <SlotMini
          heading={leg.fromDesa}
          slot={leg.fromSlot}
          prob={leg.fromProb}
        />
        <SlotMini
          heading={leg.toDesa}
          slot={leg.toSlot}
          prob={leg.toProb}
        />
      </div>
    </article>
  );
}

function SlotMini({
  heading,
  slot,
  prob,
}: {
  heading: string;
  slot: CommuteLegEvaluation["fromSlot"];
  prob: number | null;
}) {
  if (!slot) {
    return (
      <div className="rounded-xl bg-background/60 px-2.5 py-2 text-xs text-muted-foreground">
        {heading}: —
      </div>
    );
  }
  return (
    <div className="rounded-xl bg-background/65 px-2.5 py-2 text-foreground">
      <p className="truncate text-[10px] font-medium text-muted-foreground">
        {heading} · {slot.localDatetime.slice(11, 16)}
      </p>
      <div className="mt-1 flex items-center gap-1.5">
        <WeatherIcon
          code={slot.weather}
          localDatetime={slot.localDatetime}
          className="size-4 text-foreground"
        />
        <span className="text-sm font-semibold tabular-nums">
          {Math.round(slot.temperature)}°
        </span>
        {prob !== null ? (
          <span className="text-[10px] text-muted-foreground tabular-nums">({prob}%)</span>
        ) : null}
      </div>
      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{slot.weatherDesc}</p>
    </div>
  );
}
