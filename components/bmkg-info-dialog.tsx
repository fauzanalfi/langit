"use client";

import { Clock3, Coffee, ExternalLink, LayoutPanelTop, PanelBottomOpen, RefreshCw, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  formatBmkgDateTime,
  formatClockTime,
  formatRelativeTime,
  getForecastCycleHours,
  zoneLabel,
} from "@/lib/bmkg-time";
import type { AirQualityReport } from "@/lib/air-quality";
import type { ComparisonDisplayMode } from "@/lib/comparison-preferences";
import type { OpenMeteoForecast } from "@/lib/open-meteo";
import type { Earthquake, ForecastResponse, MaritimeForecast } from "@/lib/types";
import { cn } from "@/lib/utils";

type BmkgInfoDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  forecast: ForecastResponse | null;
  externalForecast: OpenMeteoForecast | null;
  airQuality?: AirQualityReport | null;
  maritimeForecast?: MaritimeForecast | null;
  comparisonMode: ComparisonDisplayMode;
  onChangeComparisonMode: (mode: ComparisonDisplayMode) => void;
  warningsCount: number;
  warningsUpdatedAt: string | null;
  latestEarthquake: Earthquake | null;
  nowMs: number | null;
  refreshing: boolean;
  refreshError: string | null;
  onRefresh: () => void;
};

const DOC_LINKS = [
  { label: "Prakiraan Cuaca BMKG", href: "https://www.bmkg.go.id/data/prakiraan-cuaca" },
  { label: "Kualitas Udara (PM2.5) BMKG", href: "https://www.bmkg.go.id/data/kualitas-udara" },
  { label: "Cuaca Maritim BMKG", href: "https://www.bmkg.go.id/data/maritim" },
  { label: "Peringatan Dini (CAP)", href: "https://www.bmkg.go.id/data/cap" },
  { label: "Gempa Bumi BMKG", href: "https://www.bmkg.go.id/data/gempabumi" },
  { label: "Open-Meteo (CC BY 4.0)", href: "https://open-meteo.com/" },
  { label: "RainViewer Radar API", href: "https://www.rainviewer.com/api.html" },
];

export function BmkgInfoDialog({
  open,
  onOpenChange,
  forecast,
  externalForecast,
  airQuality,
  maritimeForecast,
  comparisonMode,
  onChangeComparisonMode,
  warningsCount,
  warningsUpdatedAt,
  latestEarthquake,
  nowMs,
  refreshing,
  refreshError,
  onRefresh,
}: BmkgInfoDialogProps) {
  const timeZone = forecast?.location.timezone ?? "Asia/Jakarta";
  const zone = zoneLabel(timeZone);
  const { morning, evening } = getForecastCycleHours(timeZone);

  const forecastUpdatedText = forecast?.analysisDate
    ? `${formatBmkgDateTime(forecast.analysisDate, timeZone)} ${zone}`
    : "Belum tersedia";
  const forecastAge = forecast?.analysisDate
    ? formatRelativeTime(forecast.analysisDate, nowMs)
    : null;

  const externalUpdatedText = externalForecast?.fetchedAt
    ? `${formatClockTime(externalForecast.fetchedAt, timeZone)} ${zone}`
    : "Belum dimuat";
  const externalAge = externalForecast?.fetchedAt
    ? formatRelativeTime(externalForecast.fetchedAt, nowMs)
    : null;

  const warningsUpdatedText = warningsUpdatedAt
    ? `${formatBmkgDateTime(warningsUpdatedAt, timeZone)} ${zone}`
    : "Belum tersedia";
  const warningsAge = warningsUpdatedAt ? formatRelativeTime(warningsUpdatedAt, nowMs) : null;

  const quakeTimestamp = latestEarthquake?.datetime || null;
  const quakeUpdatedText = quakeTimestamp
    ? `${formatBmkgDateTime(quakeTimestamp, timeZone)} ${zone}`
    : latestEarthquake
      ? `${latestEarthquake.dateLabel}, ${latestEarthquake.timeLabel}`
      : "Belum tersedia";
  const quakeAge = quakeTimestamp ? formatRelativeTime(quakeTimestamp, nowMs) : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[85dvh] overflow-y-auto rounded-3xl p-5 shadow-2xl sm:max-w-lg"
      >
        <DialogClose
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              className="absolute top-4 right-4 rounded-full"
            />
          }
        >
          <X />
          <span className="sr-only">Tutup</span>
        </DialogClose>

        <DialogHeader className="pr-8">
          <DialogTitle>Info &amp; Sumber Data Cuaca</DialogTitle>
          <DialogDescription>
            Waktu pembaruan terakhir dari BMKG dan pembanding global Open-Meteo beserta jadwal
            pemutakhiran resminya. Langit memakai Data Terbuka BMKG dan bukan kanal peringatan resmi
            pemerintah.
          </DialogDescription>
        </DialogHeader>

        <section className="space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-muted-foreground">
            <Clock3 className="size-3.5" aria-hidden />
            <h2>STATUS PEMBARUAN DATA</h2>
          </div>

          <div className="divide-y divide-border rounded-2xl border bg-muted/40 px-4 py-1">
            <StatusRow
              title="Prakiraan Cuaca (BMKG)"
              badge="2× sehari"
              timestamp={forecastUpdatedText}
              age={forecastAge}
              meta={
                forecast
                  ? `${forecast.location.desa} · ${forecast.days.length} hari (${forecast.slots.length} slot per 3 jam)`
                  : "Belum tersedia"
              }
            />
            <StatusRow
              title="Pembanding Global (Open-Meteo)"
              badge="Per jam"
              timestamp={externalUpdatedText}
              age={externalAge}
              meta={
                externalForecast
                  ? `${externalForecast.source.modelsLabel} · ${externalForecast.hourly.length} jam (diambil untuk koordinat lokasi ini)`
                  : "Opsional — berjalan otomatis saat lokasi termuat"
              }
            />
            <StatusRow
              title="Peringatan Dini Cuaca (Nowcast)"
              badge="Setiap saat"
              timestamp={warningsUpdatedText}
              age={warningsAge}
              meta={
                warningsCount > 0
                  ? `${warningsCount} peringatan aktif untuk lokasi ini`
                  : "Tidak ada peringatan aktif untuk lokasi ini"
              }
            />
            <StatusRow
              title="Gempa Bumi Terbaru"
              badge="Setiap saat"
              timestamp={quakeUpdatedText}
              age={quakeAge}
              meta={
                latestEarthquake
                  ? `M ${latestEarthquake.magnitude} · ${latestEarthquake.region}`
                  : "Belum tersedia"
              }
            />
            <StatusRow
              title="Kualitas Udara (PM2.5)"
              badge="Per jam"
              timestamp={
                airQuality?.fetchedAt
                  ? `${formatClockTime(airQuality.fetchedAt, timeZone)} ${zone}`
                  : "Belum dimuat"
              }
              age={airQuality?.fetchedAt ? formatRelativeTime(airQuality.fetchedAt, nowMs) : null}
              meta={
                airQuality
                  ? `${airQuality.sourceLabel}${airQuality.effectivePm25 !== null ? ` · ${airQuality.effectivePm25.toFixed(1)} µg/m³` : ""}`
                  : "Stasiun BMKG & model CAMS Open-Meteo"
              }
            />
            <StatusRow
              title="Cuaca Maritim BMKG"
              badge="2× sehari"
              timestamp={
                maritimeForecast?.fetchedAt
                  ? `${formatClockTime(maritimeForecast.fetchedAt, timeZone)} ${zone}`
                  : "Belum dimuat"
              }
              age={
                maritimeForecast?.fetchedAt
                  ? formatRelativeTime(maritimeForecast.fetchedAt, nowMs)
                  : null
              }
              meta={
                maritimeForecast
                  ? `${maritimeForecast.name}${maritimeForecast.current?.waveHeight !== null && maritimeForecast.current?.waveHeight !== undefined ? ` · Gelombang ${maritimeForecast.current.waveHeight.toFixed(1)} m (${maritimeForecast.current.waveCat})` : ""}`
                  : "Data perairan resmi BMKG"
              }
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              {forecast?.fetchedAt
                ? `Terakhir dicek aplikasi pukul ${formatClockTime(forecast.fetchedAt, timeZone)} ${zone}`
                : "Belum dicek dari aplikasi"}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={onRefresh}
              disabled={refreshing}
            >
              <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} />
              {refreshing ? "Memeriksa..." : "Cek ulang"}
            </Button>
          </div>

          {refreshError ? (
            <p
              role="alert"
              className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200"
            >
              {refreshError}
            </p>
          ) : null}
        </section>

        <section className="space-y-2.5 border-t pt-4">
          <h2 className="text-xs font-medium tracking-wide text-muted-foreground">
            TAMPILAN PEMBANDING
          </h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              aria-pressed={comparisonMode === "inline"}
              onClick={() => onChangeComparisonMode("inline")}
              className={cn(
                "flex items-start gap-2.5 rounded-2xl border p-3 text-left transition",
                comparisonMode === "inline"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-background text-foreground hover:bg-muted",
              )}
            >
              <LayoutPanelTop className="mt-0.5 size-4 shrink-0" aria-hidden />
              <div className="min-w-0">
                <p className="text-xs font-semibold">Lengkap</p>
                <p
                  className={cn(
                    "mt-0.5 text-[11px] leading-snug",
                    comparisonMode === "inline"
                      ? "text-primary-foreground/80"
                      : "text-muted-foreground",
                  )}
                >
                  Kartu pembanding &amp; tanda di linimasa (default).
                </p>
              </div>
            </button>

            <button
              type="button"
              aria-pressed={comparisonMode === "compact"}
              onClick={() => onChangeComparisonMode("compact")}
              className={cn(
                "flex items-start gap-2.5 rounded-2xl border p-3 text-left transition",
                comparisonMode === "compact"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-background text-foreground hover:bg-muted",
              )}
            >
              <PanelBottomOpen className="mt-0.5 size-4 shrink-0" aria-hidden />
              <div className="min-w-0">
                <p className="text-xs font-semibold">Ringkas</p>
                <p
                  className={cn(
                    "mt-0.5 text-[11px] leading-snug",
                    comparisonMode === "compact"
                      ? "text-primary-foreground/80"
                      : "text-muted-foreground",
                  )}
                >
                  Buka perbandingan dari pill &amp; saran harian.
                </p>
              </div>
            </button>
          </div>
        </section>

        <section className="space-y-2.5 border-t pt-4">
          <h2 className="text-xs font-medium tracking-wide text-muted-foreground">
            JADWAL PEMUTAKHIRAN &amp; PENJELASAN SUMBER
          </h2>

          <div className="space-y-2.5">
            <ScheduleItem
              title="Prakiraan Cuaca Kelurahan/Desa (BMKG)"
              frequency="2 kali sehari"
              description={`Siklus analisis pagi & malam sekitar ${morning} & ${evening} ${zone} (00:00 & 12:00 UTC). Berisi prakiraan 3 hari ke depan per interval 3 jam — bukan pengukuran sensor stasiun real-time. Cache server BMKG 1 jam (max-age=3600, CDN 60 detik).`}
            />
            <ScheduleItem
              title="Pembanding Model Global (Open-Meteo)"
              frequency="Per jam"
              description="Menggabungkan model terbuka internasional (ECMWF IFS, DWD ICON, NOAA GFS) termasuk suhu terasa, peluang hujan ensemble (%), curah hujan (mm), hembusan angin, dan indeks UV. Data berlisensi CC BY 4.0 dan di-cache 10 menit di aplikasi. Perbedaan dengan BMKG wajar terjadi karena skala grid lokal vs global, hujan konvektif tropis, dan jadwal rilis model yang berbeda."
            />
            <ScheduleItem
              title="Peringatan Dini Cuaca / Nowcast (BMKG)"
              frequency="Setiap saat"
              description="Diperbarui event-driven segera saat BMKG menerbitkan atau mengubah peringatan cuaca ekstrem di tingkat kecamatan. Selalu menjadi prioritas utama di atas prakiraan model mana pun. Langit memeriksa ulang otomatis tiap 2 menit selama aplikasi terbuka."
            />
            <ScheduleItem
              title="Gempa Bumi (BMKG)"
              frequency="Setiap saat"
              description="Diperbarui otomatis setiap ada kejadian gempa terbaru, M 5,0+, atau gempa dirasakan yang dirilis BMKG. Cache server BMKG 2 menit (max-age=120); Langit memeriksa ulang otomatis tiap 2 menit selama aplikasi terbuka."
            />
          </div>

          <p className="text-xs leading-relaxed text-muted-foreground">
            Data BMKG lain sebagai referensi: Cuaca Maritim diperbarui 2 kali sehari, sedangkan
            Kualitas Udara (PM2.5) diperbarui setiap jam.
          </p>
        </section>

        <footer className="space-y-2 border-t pt-3 text-xs text-muted-foreground">
          <p>
            Sumber utama berasal dari Data Terbuka BMKG (batas akses publik 60 permintaan/menit per
            IP). Data pembanding, AQI lokal, dan suhu laut berasal dari Open-Meteo (CC BY 4.0,
            non-komersial), sedangkan frame radar hujan berasal dari RainViewer.
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            {DOC_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 underline underline-offset-4 transition hover:text-foreground"
              >
                {link.label}
                <ExternalLink className="size-3" aria-hidden />
              </a>
            ))}
          </div>
          <div className="border-t pt-2.5">
            <a
              href="https://saweria.co/fauzanalfi"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-foreground underline underline-offset-4 transition hover:opacity-80"
            >
              <Coffee className="size-3.5" aria-hidden />
              Dukung pengembangan Langit via Saweria
              <ExternalLink className="size-3 opacity-70" aria-hidden />
            </a>
          </div>
        </footer>
      </DialogContent>
    </Dialog>
  );
}

function StatusRow({
  title,
  badge,
  timestamp,
  age,
  meta,
}: {
  title: string;
  badge: string;
  timestamp: string;
  age: string | null;
  meta: string;
}) {
  return (
    <div className="py-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-foreground">{title}</p>
        <Badge variant="secondary" className="shrink-0 text-[11px] font-normal">
          {badge}
        </Badge>
      </div>
      <p className="mt-1 text-sm text-foreground">
        {timestamp}
        {age ? <span className="text-muted-foreground"> · {age}</span> : null}
      </p>
      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{meta}</p>
    </div>
  );
}

function ScheduleItem({
  title,
  frequency,
  description,
}: {
  title: string;
  frequency: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border bg-background p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-foreground">{title}</p>
        <Badge variant="outline" className="shrink-0 text-[11px] font-normal">
          {frequency}
        </Badge>
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{description}</p>
    </div>
  );
}
