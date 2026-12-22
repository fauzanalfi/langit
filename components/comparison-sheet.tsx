"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Droplets,
  ExternalLink,
  Info,
  LayoutPanelTop,
  PanelBottomOpen,
  RefreshCw,
  Scale,
  Sun,
  Wind,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { WeatherIcon } from "@/components/weather-icon";
import type { ComparisonDisplayMode } from "@/lib/comparison-preferences";
import type { OpenMeteoForecast } from "@/lib/open-meteo";
import type { ForecastDay, ForecastResponse, ForecastSlot } from "@/lib/types";
import type { ConsensusLevel, SlotComparison } from "@/lib/weather-comparison";
import { isNightHour } from "@/lib/weather-theme";
import { cn } from "@/lib/utils";

type ComparisonSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  forecast: ForecastResponse | null;
  activeSlot: ForecastSlot | null;
  externalForecast: OpenMeteoForecast | null;
  comparisonMap: ReadonlyMap<string, SlotComparison>;
  loading: boolean;
  error: string | null;
  mode: ComparisonDisplayMode;
  onChangeMode: (mode: ComparisonDisplayMode) => void;
  onSelectSlot: (day: ForecastDay | null, slot: ForecastSlot) => void;
  onRetry: () => void;
};

function formatHour(localDatetime: string) {
  return localDatetime.slice(11, 16);
}

function statusBadgeStyle(level: ConsensusLevel) {
  if (level === "agree") {
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  }
  if (level === "slight_diff") {
    return "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300";
  }
  return "border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300";
}

function compactStatusLabel(level: ConsensusLevel) {
  if (level === "agree") return "Sepakat";
  if (level === "slight_diff") return "Sedikit";
  return "Beda";
}

function bannerStyle(level: ConsensusLevel) {
  if (level === "agree") {
    return {
      icon: CheckCircle2,
      classes: "border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200",
    };
  }
  if (level === "slight_diff") {
    return {
      icon: Info,
      classes: "border-sky-500/30 bg-sky-500/10 text-sky-950 dark:text-sky-200",
    };
  }
  return {
    icon: AlertTriangle,
    classes: "border-amber-500/35 bg-amber-500/15 text-amber-950 dark:text-amber-200",
  };
}

export function ComparisonSheet({
  open,
  onOpenChange,
  forecast,
  activeSlot,
  externalForecast,
  comparisonMap,
  loading,
  error,
  mode,
  onChangeMode,
  onSelectSlot,
  onRetry,
}: ComparisonSheetProps) {
  const activeComparison = activeSlot ? comparisonMap.get(activeSlot.datetime) ?? null : null;
  const activeDayLabel = activeSlot
    ? forecast?.days.find((day) => day.date === activeSlot.localDatetime.slice(0, 10))?.label
    : null;
  const showUv = Boolean(
    activeComparison &&
      !isNightHour(activeComparison.localDatetime) &&
      activeComparison.external.uvIndex !== null &&
      activeComparison.external.uvIndex >= 1,
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[85dvh] max-w-lg overflow-y-auto rounded-t-3xl sm:bottom-6 sm:rounded-3xl"
      >
        <SheetHeader className="pr-12">
          <div className="flex items-center gap-2">
            <Scale className="size-4 text-primary" aria-hidden />
            <SheetTitle>Pembanding Prakiraan Cuaca</SheetTitle>
          </div>
          <SheetDescription>
            Perbandingan BMKG (resmi RI) dan Open-Meteo (model global) untuk membantu keputusan
            harian seperti pakaian dan payung.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5 px-4 pb-6">
          <section className="space-y-2.5 rounded-2xl border bg-muted/40 p-3.5">
            <h3 className="text-xs font-medium tracking-wide text-muted-foreground">
              TAMPILAN PEMBANDING
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={mode === "inline"}
                onClick={() => onChangeMode("inline")}
                className={cn(
                  "flex items-start gap-2.5 rounded-xl border p-3 text-left transition",
                  mode === "inline"
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-background text-foreground hover:bg-muted",
                )}
              >
                <LayoutPanelTop className="mt-0.5 size-4 shrink-0" aria-hidden />
                <div className="min-w-0">
                  <p className="text-xs font-semibold">Pola A · Lengkap</p>
                  <p
                    className={cn(
                      "mt-0.5 text-[11px] leading-snug",
                      mode === "inline" ? "text-primary-foreground/80" : "text-muted-foreground",
                    )}
                  >
                    Kartu pembanding &amp; tanda di linimasa 3 jam (default).
                  </p>
                </div>
              </button>

              <button
                type="button"
                aria-pressed={mode === "compact"}
                onClick={() => onChangeMode("compact")}
                className={cn(
                  "flex items-start gap-2.5 rounded-xl border p-3 text-left transition",
                  mode === "compact"
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-background text-foreground hover:bg-muted",
                )}
              >
                <PanelBottomOpen className="mt-0.5 size-4 shrink-0" aria-hidden />
                <div className="min-w-0">
                  <p className="text-xs font-semibold">Pola B · Ringkas</p>
                  <p
                    className={cn(
                      "mt-0.5 text-[11px] leading-snug",
                      mode === "compact" ? "text-primary-foreground/80" : "text-muted-foreground",
                    )}
                  >
                    Halaman utama lebih bersih; buka detail lewat panel ini.
                  </p>
                </div>
              </button>
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-medium tracking-wide text-muted-foreground">
                PERBANDINGAN SLOT TERPILIH
              </h3>
              {activeSlot ? (
                <span className="text-xs text-muted-foreground">
                  {activeDayLabel ? `${activeDayLabel}, ` : ""}pukul {formatHour(activeSlot.localDatetime)}
                </span>
              ) : null}
            </div>

            {loading && !activeComparison ? (
              <div className="rounded-2xl border bg-muted/30 p-4 text-xs text-muted-foreground">
                Memuat data pembanding Open-Meteo...
              </div>
            ) : error && !activeComparison ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-foreground">
                <p className="min-w-0 flex-1">
                  Open-Meteo sedang tidak dapat dijangkau. Prakiraan resmi BMKG tetap berjalan
                  normal.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={onRetry}
                >
                  <RefreshCw className="size-3.5" />
                  Coba lagi
                </Button>
              </div>
            ) : activeComparison ? (
              <div className="space-y-3">
                {(() => {
                  const banner = bannerStyle(activeComparison.level);
                  const Icon = banner.icon;
                  return (
                    <div
                      className={cn(
                        "flex items-start gap-2 rounded-2xl border px-3.5 py-2.5 text-xs leading-relaxed",
                        banner.classes,
                      )}
                    >
                      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <p>
                        <strong className="font-semibold">{activeComparison.statusLabel}:</strong>{" "}
                        {activeComparison.summary}
                      </p>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-2xl border bg-background p-3">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-muted-foreground">BMKG</span>
                      <Badge variant="secondary" className="text-[10px] font-normal">
                        Resmi RI
                      </Badge>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <WeatherIcon
                        code={activeComparison.bmkg.weather}
                        localDatetime={activeComparison.localDatetime}
                        className="size-6 text-foreground"
                      />
                      <span className="text-xl font-semibold tabular-nums">
                        {Math.round(activeComparison.bmkg.temperature)}°
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      {activeComparison.bmkg.weatherDesc}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      RH {activeComparison.bmkg.humidity}% · Angin{" "}
                      {Math.round(activeComparison.bmkg.windSpeed)} km/j
                    </p>
                  </div>

                  <div className="rounded-2xl border bg-background p-3">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-muted-foreground">
                        Open-Meteo
                      </span>
                      <Badge variant="outline" className="text-[10px] font-normal">
                        Global
                      </Badge>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <WeatherIcon
                        mood={activeComparison.external.mood}
                        localDatetime={activeComparison.localDatetime}
                        className="size-6 text-foreground"
                      />
                      <span className="text-xl font-semibold tabular-nums">
                        {Math.round(activeComparison.external.temperature)}°
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      {activeComparison.external.weatherDesc}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      RH {activeComparison.external.humidity}% · Angin{" "}
                      {Math.round(activeComparison.external.windSpeed)} km/j
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <MetricTile
                    label="Suhu terasa"
                    value={`${Math.round(activeComparison.external.apparentTemperature)}°C`}
                  />
                  <MetricTile
                    icon={<Droplets className="size-3" aria-hidden />}
                    label="Peluang hujan"
                    value={
                      activeComparison.external.precipitationProbability !== null
                        ? `${activeComparison.external.precipitationProbability}%`
                        : "—"
                    }
                  />
                  <MetricTile
                    label="Curah hujan"
                    value={`${activeComparison.external.precipitationMm} mm`}
                  />
                  <MetricTile
                    icon={<Wind className="size-3" aria-hidden />}
                    label="Hembusan angin"
                    value={`${Math.round(activeComparison.external.windGusts)} km/j`}
                  />
                  <MetricTile
                    icon={<Sun className="size-3" aria-hidden />}
                    label="Indeks UV"
                    value={
                      showUv
                        ? `${Math.round(activeComparison.external.uvIndex!)}`
                        : activeComparison.external.uvIndex !== null &&
                            activeComparison.external.uvIndex < 1
                          ? "0"
                          : "—"
                    }
                  />
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Pilih lokasi dan slot waktu untuk melihat perbandingan.
              </p>
            )}
          </section>

          {forecast && comparisonMap.size > 0 ? (
            <section className="space-y-3 border-t pt-4">
              <div>
                <h3 className="text-xs font-medium tracking-wide text-muted-foreground">
                  PERBANDINGAN 3 HARI (PER 3 JAM)
                </h3>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Ketuk baris waktu untuk langsung melihat saran harian pada jam tersebut.
                </p>
              </div>

              <div className="space-y-3">
                {forecast.days.map((day) => {
                  const rows = day.slots
                    .map((slot) => ({
                      slot,
                      comp: comparisonMap.get(slot.datetime),
                    }))
                    .filter((item): item is { slot: ForecastSlot; comp: SlotComparison } =>
                      Boolean(item.comp),
                    );
                  if (rows.length === 0) return null;

                  return (
                    <div key={day.date} className="overflow-hidden rounded-2xl border bg-background">
                      <div className="border-b bg-muted/40 px-3 py-2 text-xs font-medium capitalize text-foreground">
                        {day.label}
                      </div>
                      <div className="divide-y">
                        {rows.map(({ slot, comp }) => {
                          const isActive = activeSlot?.datetime === slot.datetime;
                          return (
                            <button
                              key={slot.datetime}
                              type="button"
                              onClick={() => {
                                onSelectSlot(day, slot);
                                onOpenChange(false);
                              }}
                              className={cn(
                                "grid w-full grid-cols-[3.2rem_1fr_1fr_auto] items-center gap-2 px-3 py-2.5 text-left text-xs transition hover:bg-muted/60",
                                isActive && "bg-muted",
                              )}
                            >
                              <span className="font-medium tabular-nums text-foreground">
                                {formatHour(slot.localDatetime)}
                              </span>

                              <span className="flex min-w-0 items-center gap-1.5 text-foreground">
                                <WeatherIcon
                                  code={comp.bmkg.weather}
                                  localDatetime={comp.localDatetime}
                                  className="size-4 text-muted-foreground"
                                />
                                <span className="tabular-nums font-medium">
                                  {Math.round(comp.bmkg.temperature)}°
                                </span>
                                <span className="truncate text-[11px] text-muted-foreground">
                                  BMKG
                                </span>
                              </span>

                              <span className="flex min-w-0 items-center gap-1.5 text-foreground">
                                <WeatherIcon
                                  mood={comp.external.mood}
                                  localDatetime={comp.localDatetime}
                                  className="size-4 text-muted-foreground"
                                />
                                <span className="tabular-nums font-medium">
                                  {Math.round(comp.external.temperature)}°
                                </span>
                                {comp.external.precipitationProbability !== null ? (
                                  <span className="truncate text-[11px] text-muted-foreground tabular-nums">
                                    {comp.external.precipitationProbability}%
                                  </span>
                                ) : null}
                              </span>

                              <span
                                className={cn(
                                  "rounded-full border px-2 py-0.5 text-[10px] font-medium",
                                  statusBadgeStyle(comp.level),
                                )}
                              >
                                {compactStatusLabel(comp.level)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          <footer className="space-y-2 border-t pt-3 text-xs leading-relaxed text-muted-foreground">
            <p>
              <strong className="font-medium text-foreground">BMKG</strong> adalah sumber resmi
              untuk Indonesia dan peringatan dini cuaca ekstrem (<em>nowcast</em>) selalu menjadi
              prioritas utama.{" "}
              <strong className="font-medium text-foreground">Open-Meteo</strong> menggabungkan
              model cuaca global terbuka ({externalForecast?.source.modelsLabel ?? "ECMWF IFS · ICON · GFS"})
              dengan lisensi{" "}
              <a
                href="https://open-meteo.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 underline underline-offset-4 hover:text-foreground"
              >
                CC BY 4.0
                <ExternalLink className="size-3" aria-hidden />
              </a>
              .
            </p>
            <p>
              Perbedaan prakiraan wajar terjadi karena skala grid lokal vs global, hujan konvektif
              tropis yang cepat berubah, dan jadwal pembaruan model yang berbeda.
            </p>
          </footer>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function MetricTile({
  icon,
  label,
  value,
}: {
  icon?: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border bg-muted/30 px-3 py-2">
      <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
        {icon}
        {label}
      </p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">{value}</p>
    </div>
  );
}
