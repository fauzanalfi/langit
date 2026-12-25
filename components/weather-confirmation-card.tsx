"use client";

import { useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  History,
  Settings,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import { WeatherIcon } from "@/components/weather-icon";
import { formatRelativeTime } from "@/lib/bmkg-time";
import { formatBmkgLocalDatetime } from "@/lib/local-datetime";
import type { ForecastSlot } from "@/lib/types";
import {
  ACTUAL_TEMP_FEEL_OPTIONS,
  ACTUAL_WEATHER_OPTIONS,
  actualConditionInfo,
  actualTempFeelLabel,
  MIN_CALIBRATION_SAMPLES,
  type ActualTempFeel,
  type ActualWeatherCondition,
  type ConfirmationVerdict,
  type LocationCalibrationSummary,
  type WeatherConfirmation,
} from "@/lib/weather-confirmations";
import { cn } from "@/lib/utils";

type WeatherConfirmationCardProps = {
  location: { adm4: string; desa: string; kotkab: string; timezone: string };
  slot: ForecastSlot;
  confirmation: WeatherConfirmation | null;
  recentHistory: ReadonlyArray<WeatherConfirmation>;
  calibration: LocationCalibrationSummary;
  calibrationEnabled: boolean;
  nowMs: number | null;
  onSave: (payload: {
    verdict: ConfirmationVerdict;
    actualCondition?: ActualWeatherCondition | null;
    actualTempFeel?: ActualTempFeel | null;
  }) => void;
  onRemove: () => void;
  onClearLocationHistory: () => void;
  onOpenSettings: () => void;
};

function formatHour(localDatetime: string) {
  return localDatetime.slice(11, 16);
}

function formatHistoryTimestamp(localDatetime: string, timeZone: string) {
  return formatBmkgLocalDatetime(
    localDatetime,
    {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    },
    timeZone,
  );
}

function describeReportedOutcome(entry: WeatherConfirmation): string {
  if (entry.verdict === "match") {
    return "Sesuai prakiraan";
  }
  const parts: string[] = [];
  if (entry.actualCondition) {
    parts.push(actualConditionInfo(entry.actualCondition).shortLabel);
  }
  if (entry.actualTempFeel && entry.actualTempFeel !== "accurate") {
    parts.push(actualTempFeelLabel(entry.actualTempFeel).toLowerCase());
  }
  if (parts.length === 0) {
    return "Tidak sesuai (belum dirinci)";
  }
  return `Aktual: ${parts.join(" · ")}`;
}

export function WeatherConfirmationCard({
  location,
  slot,
  confirmation,
  recentHistory,
  calibration,
  calibrationEnabled,
  nowMs,
  onSave,
  onRemove,
  onClearLocationHistory,
  onOpenSettings,
}: WeatherConfirmationCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);

  const relativeTime = confirmation ? formatRelativeTime(confirmation.confirmedAt, nowMs) : null;
  const showDetailEditor = isEditing;
  const remainingSamples = Math.max(0, MIN_CALIBRATION_SAMPLES - calibration.total);
  const isAdaptingAdvice =
    calibrationEnabled &&
    (calibration.isCalibrationActive ||
      Boolean(
        confirmation?.verdict === "mismatch" &&
          (confirmation.actualCondition !== null ||
            (confirmation.actualTempFeel !== null && confirmation.actualTempFeel !== "accurate")),
      ));

  function handleQuickMatch() {
    onSave({ verdict: "match" });
    setIsEditing(false);
  }

  function handleQuickMismatch() {
    onSave({
      verdict: "mismatch",
      actualCondition:
        confirmation?.verdict === "mismatch" ? confirmation.actualCondition : null,
      actualTempFeel:
        confirmation?.verdict === "mismatch" ? confirmation.actualTempFeel : null,
    });
    setIsEditing(true);
  }

  function handleSelectCondition(condition: ActualWeatherCondition) {
    const nextCondition = confirmation?.actualCondition === condition ? null : condition;
    onSave({
      verdict: "mismatch",
      actualCondition: nextCondition,
      actualTempFeel:
        confirmation?.verdict === "mismatch" ? confirmation.actualTempFeel : null,
    });
  }

  function handleSelectTempFeel(feel: ActualTempFeel) {
    const nextFeel = confirmation?.actualTempFeel === feel ? null : feel;
    onSave({
      verdict: "mismatch",
      actualCondition:
        confirmation?.verdict === "mismatch" ? confirmation.actualCondition : null,
      actualTempFeel: nextFeel,
    });
  }

  function handleRemove() {
    onRemove();
    setIsEditing(false);
  }

  function handleClearHistory() {
    if (!confirmingClear) {
      setConfirmingClear(true);
      return;
    }
    onClearLocationHistory();
    setConfirmingClear(false);
    setHistoryOpen(false);
    setIsEditing(false);
  }

  return (
    <section
      id="konfirmasi-cuaca"
      aria-label="Konfirmasi cuaca saat ini"
      className="mt-6 rounded-3xl bg-white/10 p-4 backdrop-blur"
    >
      {!confirmation && !showDetailEditor ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-sm font-medium text-white">
              Apakah cuaca di {location.desa} saat ini sesuai?
            </h2>
            <p className="mt-0.5 text-xs text-white/70">
              Prakiraan BMKG pukul {formatHour(slot.localDatetime)} · {slot.weatherDesc},{" "}
              {Math.round(slot.temperature)}°
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleQuickMatch}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-emerald-300/35 bg-emerald-400/20 px-4 text-xs font-medium text-emerald-50 transition hover:bg-emerald-400/30"
            >
              <ThumbsUp className="size-3.5" aria-hidden />
              Sesuai
            </button>
            <button
              type="button"
              onClick={handleQuickMismatch}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-amber-300/35 bg-amber-400/20 px-4 text-xs font-medium text-amber-50 transition hover:bg-amber-400/30"
            >
              <ThumbsDown className="size-3.5" aria-hidden />
              Tidak sesuai
            </button>
          </div>
        </div>
      ) : confirmation && !showDetailEditor ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-2.5">
            <span
              className={cn(
                "mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full border",
                confirmation.verdict === "match"
                  ? "border-emerald-300/35 bg-emerald-400/20 text-emerald-100"
                  : "border-amber-300/35 bg-amber-400/20 text-amber-100",
              )}
              aria-hidden
            >
              {confirmation.verdict === "match" ? (
                <Check className="size-3.5" />
              ) : (
                <ThumbsDown className="size-3" />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-white">
                {confirmation.verdict === "match"
                  ? `Terkonfirmasi sesuai (${formatHour(slot.localDatetime)})`
                  : describeReportedOutcome(confirmation)}
                {relativeTime ? (
                  <span className="ml-1.5 text-xs font-normal text-white/65">
                    · {relativeTime}
                  </span>
                ) : null}
              </p>
              <p className="mt-0.5 text-xs text-white/70">
                {isAdaptingAdvice && confirmation.verdict === "mismatch"
                  ? "Saran Harian disesuaikan dengan laporan Anda. Angka resmi BMKG tetap utuh."
                  : confirmation.verdict === "mismatch" && !confirmation.actualCondition
                    ? "Ketuk Ubah untuk merinci kondisi aktual agar saran lokal lebih tepat."
                    : "Laporan tersimpan lokal di perangkat ini untuk kalibrasi saran."}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="inline-flex h-8 items-center rounded-full bg-white/15 px-3 text-xs font-medium text-white transition hover:bg-white/25"
            >
              Ubah
            </button>
            <button
              type="button"
              onClick={handleRemove}
              className="inline-flex h-8 items-center rounded-full border border-white/15 bg-black/15 px-3 text-xs font-medium text-white/80 transition hover:bg-white/15 hover:text-white"
            >
              Batalkan
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-medium text-white">
                Perbarui konfirmasi cuaca · {location.desa}
              </h2>
              <p className="mt-0.5 text-xs text-white/70">
                Prakiraan BMKG pukul {formatHour(slot.localDatetime)} · {slot.weatherDesc},{" "}
                {Math.round(slot.temperature)}°
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              aria-label="Tutup form konfirmasi"
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/80 transition hover:bg-white/20 hover:text-white"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={confirmation?.verdict === "match"}
              onClick={handleQuickMatch}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition",
                confirmation?.verdict === "match"
                  ? "border-emerald-300/60 bg-emerald-400/30 text-white"
                  : "border-white/20 bg-white/10 text-white/85 hover:bg-white/20",
              )}
            >
              <ThumbsUp className="size-3.5" aria-hidden />
              Sesuai
            </button>
            <button
              type="button"
              aria-pressed={confirmation?.verdict === "mismatch"}
              onClick={handleQuickMismatch}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition",
                confirmation?.verdict === "mismatch"
                  ? "border-amber-300/60 bg-amber-400/30 text-white"
                  : "border-white/20 bg-white/10 text-white/85 hover:bg-white/20",
              )}
            >
              <ThumbsDown className="size-3.5" aria-hidden />
              Tidak sesuai
            </button>
          </div>

          {confirmation?.verdict === "mismatch" ? (
            <div className="space-y-3 rounded-2xl bg-black/15 p-3">
              <div>
                <p className="text-xs font-medium text-white/85">
                  Kondisi sebenarnya saat ini (opsional)
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {ACTUAL_WEATHER_OPTIONS.map((option) => {
                    const selected = confirmation.actualCondition === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => handleSelectCondition(option.value)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition",
                          selected
                            ? "border-white bg-white font-medium text-slate-900"
                            : "border-white/15 bg-white/10 text-white/90 hover:bg-white/20",
                        )}
                      >
                        <WeatherIcon
                          mood={option.mood}
                          localDatetime={slot.localDatetime}
                          className={cn("size-3.5", selected ? "text-slate-700" : "text-white/90")}
                        />
                        <span>{option.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-white/85">Rasa suhu (opsional)</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {ACTUAL_TEMP_FEEL_OPTIONS.map((option) => {
                    const selected = confirmation.actualTempFeel === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => handleSelectTempFeel(option.value)}
                        className={cn(
                          "inline-flex items-center rounded-full border px-3 py-1.5 text-xs transition",
                          selected
                            ? "border-white bg-white font-medium text-slate-900"
                            : "border-white/15 bg-white/10 text-white/90 hover:bg-white/20",
                        )}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleRemove}
              className="text-xs font-medium text-white/70 underline-offset-4 transition hover:text-white hover:underline"
            >
              Batalkan laporan
            </button>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-semibold text-slate-900 transition hover:bg-white/90"
            >
              <Check className="size-3.5" aria-hidden />
              Selesai
            </button>
          </div>
        </div>
      )}

      {calibration.total > 0 ? (
        <div className="mt-3 border-t border-white/10 pt-3">
          <button
            type="button"
            aria-expanded={historyOpen}
            onClick={() => {
              setHistoryOpen((prev) => !prev);
              setConfirmingClear(false);
            }}
            className="flex w-full items-center justify-between gap-2 text-left text-xs text-white/80 transition hover:text-white"
          >
            <span className="flex min-w-0 flex-wrap items-center gap-1.5">
              <History className="size-3.5 shrink-0 text-white/70" aria-hidden />
              <span className="truncate">
                Riwayat di {location.desa}:{" "}
                <strong className="font-medium text-white">
                  {calibration.matches}/{calibration.total} sesuai
                </strong>
                {calibration.bmkgMatchRate !== null ? ` (${calibration.bmkgMatchRate}%)` : ""}
              </span>
              {calibrationEnabled && calibration.isCalibrationActive ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-sky-200/30 bg-sky-300/15 px-2 py-0.5 text-[10px] font-medium text-sky-50">
                  <Sparkles className="size-2.5" aria-hidden />
                  Kalibrasi aktif
                </span>
              ) : null}
            </span>
            {historyOpen ? (
              <ChevronUp className="size-4 shrink-0 text-white/65" aria-hidden />
            ) : (
              <ChevronDown className="size-4 shrink-0 text-white/65" aria-hidden />
            )}
          </button>

          {historyOpen ? (
            <div className="mt-3 space-y-3 rounded-2xl bg-black/15 p-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <div className="rounded-xl bg-white/10 px-3 py-2">
                  <p className="text-[11px] text-white/65">Kesesuaian BMKG</p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-white">
                    {calibration.bmkgMatchRate !== null ? `${calibration.bmkgMatchRate}%` : "—"}
                  </p>
                  <p className="text-[10px] text-white/60">
                    {calibration.matches}/{calibration.total} laporan
                  </p>
                </div>

                {calibration.comparedCount > 0 ? (
                  <div className="rounded-xl bg-white/10 px-3 py-2">
                    <p className="text-[11px] text-white/65">Skor BMKG vs OM</p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-white">
                      {calibration.bmkgConditionScore}% vs {calibration.externalConditionScore}%
                    </p>
                    <p className="text-[10px] text-white/60">
                      {calibration.comparedCount} laporan pembanding
                    </p>
                  </div>
                ) : null}

                <div
                  className={cn(
                    "rounded-xl bg-white/10 px-3 py-2",
                    calibration.comparedCount > 0 ? "col-span-2 sm:col-span-1" : "",
                  )}
                >
                  <p className="text-[11px] text-white/65">Status kalibrasi</p>
                  <p className="mt-0.5 text-xs font-semibold text-white">
                    {!calibrationEnabled
                      ? "Dimatikan"
                      : calibration.isCalibrationActive
                        ? "Aktif"
                        : `${calibration.total}/${MIN_CALIBRATION_SAMPLES} laporan`}
                  </p>
                  <p className="text-[10px] text-white/60">
                    {!calibrationEnabled
                      ? "Aktifkan di Pengaturan"
                      : calibration.isCalibrationActive
                        ? "Menyesuaikan Saran Harian"
                        : `Butuh ${remainingSamples} lagi`}
                  </p>
                </div>
              </div>

              {calibration.insights.length > 0 ? (
                <ul className="space-y-1.5 text-xs leading-relaxed text-white/85">
                  {calibration.insights.map((insight) => (
                    <li key={insight} className="flex items-start gap-1.5">
                      <Sparkles className="mt-0.5 size-3 shrink-0 text-sky-200" aria-hidden />
                      <span>{insight}</span>
                    </li>
                  ))}
                </ul>
              ) : null}

              <div className="divide-y divide-white/10 border-t border-white/10 pt-1">
                {recentHistory.slice(0, 5).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-white/90">
                        {formatHistoryTimestamp(entry.localDatetime, location.timezone)}
                      </p>
                      <p className="text-[11px] text-white/65">
                        BMKG: {entry.bmkg.weatherDesc}, {Math.round(entry.bmkg.temperature)}°
                      </p>
                    </div>
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[10px] font-medium",
                        entry.verdict === "match"
                          ? "border-emerald-300/30 bg-emerald-400/15 text-emerald-50"
                          : "border-amber-300/35 bg-amber-400/15 text-amber-50",
                      )}
                    >
                      {describeReportedOutcome(entry)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-2 border-t border-white/10 pt-2.5">
                <p className="text-[11px] leading-relaxed text-white/60">
                  Data disimpan lokal di peramban ini (<code>localStorage</code>) dan tidak mengubah
                  angka prakiraan resmi BMKG.
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-medium text-white/90 transition hover:bg-white/20"
                  >
                    <Settings className="size-3" aria-hidden />
                    Pengaturan
                  </button>
                  <div className="flex items-center gap-1.5">
                    {confirmingClear ? (
                      <button
                        type="button"
                        onClick={() => setConfirmingClear(false)}
                        className="rounded-full px-2.5 py-1 text-[11px] font-medium text-white/75 transition hover:text-white"
                      >
                        Batal
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={handleClearHistory}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-medium transition",
                        confirmingClear
                          ? "border-red-300/50 bg-red-500/30 text-white hover:bg-red-500/40"
                          : "border-white/15 bg-black/20 text-white/80 hover:bg-white/15 hover:text-white",
                      )}
                    >
                      <Trash2 className="size-3" aria-hidden />
                      {confirmingClear ? "Yakin hapus?" : `Hapus riwayat ${location.desa}`}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
