"use client";

import { useState, useSyncExternalStore } from "react";
import {
  Activity,
  Bell,
  BellOff,
  BellRing,
  CloudLightning,
  LayoutPanelTop,
  Palette,
  PanelBottomOpen,
  Settings,
  Sparkles,
  Trash2,
  Volume2,
  Vibrate,
  Waves,
} from "lucide-react";
import { openPwaInstallGuide, useIsIosBrowser } from "@/components/pwa-controls";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { ComparisonDisplayMode } from "@/lib/comparison-preferences";
import type { AlertPreferences, EmergencyAlertKind } from "@/lib/emergency-alerts";
import {
  canVibrate,
  requestBrowserNotificationPermission,
  updateAlertPreferences,
  useAlertPreferences,
  useNotificationStatus,
} from "@/lib/emergency-notifications";
import {
  setWeatherIconStyle,
  useWeatherIconStyle,
  type WeatherIconStyle,
} from "@/lib/icon-preferences";
import {
  clearAllWeatherConfirmations,
  setConfirmationCalibrationEnabled,
  useConfirmationCalibrationEnabled,
  useWeatherConfirmations,
} from "@/lib/weather-confirmations";
import { cn } from "@/lib/utils";

type SettingsSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  comparisonMode: ComparisonDisplayMode;
  onChangeComparisonMode: (mode: ComparisonDisplayMode) => void;
  onSimulateAlert: (kind: EmergencyAlertKind) => void;
};

const MAGNITUDE_OPTIONS: Array<{ value: AlertPreferences["minMagnitude"]; label: string }> = [
  { value: 4.5, label: "4.5+" },
  { value: 5, label: "5.0+" },
  { value: 5.5, label: "5.5+" },
  { value: 6, label: "6.0+" },
];

const DISTANCE_OPTIONS: Array<{ value: AlertPreferences["maxDistanceKm"]; label: string }> = [
  { value: 150, label: "150 km" },
  { value: 300, label: "300 km" },
  { value: 500, label: "500 km" },
  { value: 0, label: "Semua" },
];

const emptySubscribe = () => () => {};
const getFalseSnapshot = () => false;

export function SettingsSheet({
  open,
  onOpenChange,
  comparisonMode,
  onChangeComparisonMode,
  onSimulateAlert,
}: SettingsSheetProps) {
  const prefs = useAlertPreferences();
  const notificationStatus = useNotificationStatus();
  const iconStyle = useWeatherIconStyle();
  const calibrationEnabled = useConfirmationCalibrationEnabled();
  const confirmations = useWeatherConfirmations();
  const isIosBrowser = useIsIosBrowser();
  const vibrateSupported = useSyncExternalStore(emptySubscribe, canVibrate, getFalseSnapshot);
  const [requesting, setRequesting] = useState(false);
  const [confirmingClearAll, setConfirmingClearAll] = useState(false);

  async function handleEnableNotifications() {
    setRequesting(true);
    try {
      await requestBrowserNotificationPermission();
    } finally {
      setRequesting(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[85dvh] max-w-lg overflow-y-auto rounded-t-3xl sm:bottom-6 sm:rounded-3xl"
      >
        <SheetHeader className="pr-12">
          <div className="flex items-center gap-2">
            <Settings className="size-4 text-primary" aria-hidden />
            <SheetTitle>Pengaturan</SheetTitle>
          </div>
          <SheetDescription>
            Atur tampilan, pembanding prakiraan, dan preferensi peringatan darurat di satu tempat.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5 px-4 pb-6">
          <section className="space-y-3">
            <h3 className="text-xs font-medium tracking-wide text-muted-foreground">TAMPILAN</h3>
            <div className="space-y-3 rounded-2xl border bg-background p-3.5">
              <div>
                <p className="text-sm font-medium text-foreground">Ikon cuaca</p>
                <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
                  Pilih ikon garis bawaan atau ikon berwarna.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <IconStyleButton
                  style="outline"
                  active={iconStyle === "outline"}
                  onSelect={setWeatherIconStyle}
                />
                <IconStyleButton
                  style="color"
                  active={iconStyle === "color"}
                  onSelect={setWeatherIconStyle}
                />
              </div>
            </div>

            <div className="space-y-2.5 rounded-2xl border bg-background p-3.5">
              <div>
                <p className="text-sm font-medium text-foreground">Tampilan pembanding</p>
                <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
                  Atur seberapa lengkap perbandingan BMKG dan Open-Meteo di halaman utama.
                </p>
              </div>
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
                      Kartu pembanding dan tanda di linimasa (default).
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
                      Halaman utama lebih bersih; detail ada di panel pembanding.
                    </p>
                  </div>
                </button>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-medium tracking-wide text-muted-foreground">
              PERINGATAN DARURAT
            </h3>
            <div className="rounded-2xl border bg-muted/40 p-3.5">
              {notificationStatus === "default" ? (
                <Button
                  type="button"
                  className="h-9 w-full rounded-full"
                  onClick={() => void handleEnableNotifications()}
                  disabled={requesting}
                >
                  <Bell className="size-4" />
                  {requesting ? "Meminta izin..." : "Aktifkan Notifikasi Browser"}
                </Button>
              ) : notificationStatus === "granted" ? (
                <SwitchRow
                  icon={<BellRing className="size-4 text-emerald-600 dark:text-emerald-400" />}
                  title="Notifikasi Sistem Browser"
                  description="Tampilkan notifikasi OS saat peringatan baru terdeteksi."
                  checked={prefs.browserNotifications}
                  onToggle={() =>
                    updateAlertPreferences({
                      browserNotifications: !prefs.browserNotifications,
                    })
                  }
                />
              ) : notificationStatus === "denied" ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-foreground">
                  <BellOff className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
                  <p>
                    Izin notifikasi diblokir di peramban. Aktifkan kembali lewat pengaturan situs
                    jika ingin menerima notifikasi OS. Peringatan dalam aplikasi tetap berjalan.
                  </p>
                </div>
              ) : isIosBrowser ? (
                <div className="space-y-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-foreground">
                  <p>
                    Di iOS, notifikasi peramban hanya tersedia setelah Langit ditambahkan ke Layar
                    Utama (iOS 16.4 ke atas).
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    onClick={() => {
                      onOpenChange(false);
                      openPwaInstallGuide();
                    }}
                  >
                    Cara Pasang di iOS
                  </Button>
                </div>
              ) : (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Peramban ini tidak mendukung notifikasi sistem. Banner, suara, dan dialog darurat
                  di dalam aplikasi tetap aktif.
                </p>
              )}
            </div>

            <div className="divide-y divide-border rounded-2xl border bg-background px-3.5 py-1">
              <div className="py-3">
                <SwitchRow
                  icon={<Waves className="size-4 text-red-600 dark:text-red-400" />}
                  title="Potensi Tsunami"
                  description="Seluruh Indonesia, tanpa batas jarak."
                  checked={prefs.tsunamiEnabled}
                  onToggle={() =>
                    updateAlertPreferences({ tsunamiEnabled: !prefs.tsunamiEnabled })
                  }
                />
              </div>

              <div className="space-y-3 py-3">
                <SwitchRow
                  icon={<Activity className="size-4 text-amber-600 dark:text-amber-400" />}
                  title="Gempa Bumi Signifikan"
                  description="Gempa terbaru dalam 2 jam sesuai ambang batas atau dirasakan di wilayah Anda."
                  checked={prefs.earthquakeEnabled}
                  onToggle={() =>
                    updateAlertPreferences({ earthquakeEnabled: !prefs.earthquakeEnabled })
                  }
                />

                {prefs.earthquakeEnabled ? (
                  <div className="space-y-2.5 pl-6">
                    <div>
                      <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">
                        Magnitudo minimum
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {MAGNITUDE_OPTIONS.map((option) => (
                          <button
                            key={option.value}
                            type="button"
                            aria-pressed={prefs.minMagnitude === option.value}
                            onClick={() =>
                              updateAlertPreferences({ minMagnitude: option.value })
                            }
                            className={cn(
                              "rounded-full border px-2.5 py-1 text-xs font-medium transition",
                              prefs.minMagnitude === option.value
                                ? "border-primary bg-primary text-primary-foreground"
                                : "bg-background text-foreground hover:bg-muted",
                            )}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">
                        Radius dari lokasi
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {DISTANCE_OPTIONS.map((option) => (
                          <button
                            key={option.value}
                            type="button"
                            aria-pressed={prefs.maxDistanceKm === option.value}
                            onClick={() =>
                              updateAlertPreferences({ maxDistanceKm: option.value })
                            }
                            className={cn(
                              "rounded-full border px-2.5 py-1 text-xs font-medium transition",
                              prefs.maxDistanceKm === option.value
                                ? "border-primary bg-primary text-primary-foreground"
                                : "bg-background text-foreground hover:bg-muted",
                            )}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="py-3">
                <SwitchRow
                  icon={<CloudLightning className="size-4 text-sky-600 dark:text-sky-400" />}
                  title="Cuaca Ekstrem & Badai"
                  description="Peringatan dini nowcast BMKG (hujan lebat, petir, angin kencang)."
                  checked={prefs.weatherEnabled}
                  onToggle={() =>
                    updateAlertPreferences({ weatherEnabled: !prefs.weatherEnabled })
                  }
                />
              </div>

              <div className="py-3">
                <SwitchRow
                  icon={<Volume2 className="size-4 text-muted-foreground" />}
                  title="Suara Peringatan"
                  description="Nada peringatan singkat lewat Web Audio saat ada ancaman baru."
                  checked={prefs.soundEnabled}
                  onToggle={() =>
                    updateAlertPreferences({ soundEnabled: !prefs.soundEnabled })
                  }
                />
              </div>

              {vibrateSupported ? (
                <div className="py-3">
                  <SwitchRow
                    icon={<Vibrate className="size-4 text-muted-foreground" />}
                    title="Getar Perangkat"
                    description="Pola getaran singkat saat peringatan darurat muncul."
                    checked={prefs.vibrateEnabled}
                    onToggle={() =>
                      updateAlertPreferences({ vibrateEnabled: !prefs.vibrateEnabled })
                    }
                  />
                </div>
              ) : null}
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-medium tracking-wide text-muted-foreground">
              KONFIRMASI CUACA
            </h3>
            <div className="space-y-3 rounded-2xl border bg-background p-3.5">
              <SwitchRow
                icon={<Sparkles className="size-4 text-sky-600 dark:text-sky-400" />}
                title="Kalibrasi saran dari riwayat konfirmasi"
                description="Sesuaikan Saran Harian berdasarkan laporan Anda di perangkat ini. Angka resmi BMKG tidak pernah diubah."
                checked={calibrationEnabled}
                onToggle={() => setConfirmationCalibrationEnabled(!calibrationEnabled)}
              />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs">
                <p className="text-muted-foreground">
                  {confirmations.length > 0
                    ? `${confirmations.length} laporan tersimpan lokal di peramban ini.`
                    : "Belum ada riwayat konfirmasi tersimpan."}
                </p>
                {confirmations.length > 0 ? (
                  <div className="flex items-center gap-1.5">
                    {confirmingClearAll ? (
                      <button
                        type="button"
                        onClick={() => setConfirmingClearAll(false)}
                        className="rounded-full px-2.5 py-1 text-xs font-medium text-muted-foreground transition hover:text-foreground"
                      >
                        Batal
                      </button>
                    ) : null}
                    <Button
                      type="button"
                      variant={confirmingClearAll ? "destructive" : "outline"}
                      size="sm"
                      className="rounded-full text-xs"
                      onClick={() => {
                        if (!confirmingClearAll) {
                          setConfirmingClearAll(true);
                          return;
                        }
                        clearAllWeatherConfirmations();
                        setConfirmingClearAll(false);
                      }}
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                      {confirmingClearAll ? "Yakin hapus semua?" : "Hapus semua riwayat"}
                    </Button>
                  </div>
                ) : null}
              </div>
            </div>
          </section>

          <details className="border-t pt-4">
            <summary className="cursor-pointer text-xs font-medium tracking-wide text-muted-foreground">
              Opsi lanjutan
            </summary>
            <section className="mt-3 space-y-2.5">
              <h3 className="text-xs font-medium tracking-wide text-muted-foreground">
                UJI PERINGATAN
              </h3>
              <p className="text-xs text-muted-foreground">
                Coba tampilan banner, dialog detail, suara, getar, dan notifikasi browser dengan data
                simulasi yang aman.
              </p>
              <div className="grid grid-cols-3 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full text-xs"
                  onClick={() => {
                    onOpenChange(false);
                    onSimulateAlert("tsunami");
                  }}
                >
                  Uji Tsunami
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full text-xs"
                  onClick={() => {
                    onOpenChange(false);
                    onSimulateAlert("earthquake");
                  }}
                >
                  Uji Gempa
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full text-xs"
                  onClick={() => {
                    onOpenChange(false);
                    onSimulateAlert("weather");
                  }}
                >
                  Uji Badai
                </Button>
              </div>
            </section>
          </details>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function IconStyleButton({
  style,
  active,
  onSelect,
}: {
  style: WeatherIconStyle;
  active: boolean;
  onSelect: (style: WeatherIconStyle) => void;
}) {
  const colored = style === "color";
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => onSelect(style)}
      className={cn(
        "flex items-center gap-2.5 rounded-2xl border p-3 text-left transition",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "bg-background text-foreground hover:bg-muted",
      )}
    >
      {colored ? (
        <Palette className="size-4 shrink-0" aria-hidden />
      ) : (
        <span
          className={cn(
            "inline-flex size-4 shrink-0 items-center justify-center rounded-full border",
            active ? "border-primary-foreground/70" : "border-foreground/40",
          )}
          aria-hidden
        />
      )}
      <div className="min-w-0">
        <p className="text-xs font-semibold">{colored ? "Berwarna" : "Garis"}</p>
        <p
          className={cn(
            "mt-0.5 text-[11px] leading-snug",
            active ? "text-primary-foreground/80" : "text-muted-foreground",
          )}
        >
          {colored ? "Matahari, awan, dan hujan berwarna." : "Ikon monokrom seperti sekarang."}
        </p>
      </div>
    </button>
  );
}

function SwitchRow({
  icon,
  title,
  description,
  checked,
  onToggle,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="mt-0.5 shrink-0">{icon}</span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">{title}</p>
          <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{description}</p>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        onClick={onToggle}
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          checked ? "bg-primary" : "bg-muted-foreground/30",
        )}
      >
        <span
          className={cn(
            "inline-block size-5 rounded-full bg-background shadow-xs transition-transform",
            checked ? "translate-x-5.5" : "translate-x-0.5",
          )}
        />
      </button>
    </div>
  );
}
