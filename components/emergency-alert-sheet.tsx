"use client";

import { useState, useSyncExternalStore } from "react";
import {
  Activity,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  ChevronRight,
  CloudLightning,
  ExternalLink,
  MapPin,
  RefreshCw,
  Volume2,
  Vibrate,
  Waves,
} from "lucide-react";
import { openPwaInstallGuide, useIsIosBrowser } from "@/components/pwa-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatClockTime, formatRelativeTime, zoneLabel } from "@/lib/bmkg-time";
import {
  OFFICIAL_EMERGENCY_LINKS,
  type AlertPreferences,
  type EmergencyAlert,
  type EmergencyAlertKind,
} from "@/lib/emergency-alerts";
import {
  canVibrate,
  requestBrowserNotificationPermission,
  updateAlertPreferences,
  useAlertPreferences,
  useNotificationStatus,
} from "@/lib/emergency-notifications";
import type { SavedLocation } from "@/lib/saved-locations";
import { cn } from "@/lib/utils";

export type SavedLocationAlertSummary = {
  location: SavedLocation;
  count: number;
  critical: boolean;
  topTitle: string;
};

type EmergencyAlertSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  alerts: EmergencyAlert[];
  locationLabel: string;
  timeZone: string;
  nowMs: number | null;
  lastCheckedAt: number | null;
  checking: boolean;
  isOffline: boolean;
  onCheckNow: () => void;
  onSelectAlert: (alert: EmergencyAlert) => void;
  onSimulateAlert: (kind: EmergencyAlertKind) => void;
  savedLocationAlerts?: SavedLocationAlertSummary[];
  onSelectSavedLocation?: (location: SavedLocation) => void;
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

export function EmergencyAlertSheet({
  open,
  onOpenChange,
  alerts,
  locationLabel,
  timeZone,
  nowMs,
  lastCheckedAt,
  checking,
  isOffline,
  onCheckNow,
  onSelectAlert,
  onSimulateAlert,
  savedLocationAlerts = [],
  onSelectSavedLocation,
}: EmergencyAlertSheetProps) {
  const prefs = useAlertPreferences();
  const notificationStatus = useNotificationStatus();
  const isIosBrowser = useIsIosBrowser();
  const vibrateSupported = useSyncExternalStore(emptySubscribe, canVibrate, getFalseSnapshot);
  const [requesting, setRequesting] = useState(false);

  const zone = zoneLabel(timeZone);
  const lastCheckedClock = lastCheckedAt
    ? `${formatClockTime(lastCheckedAt, timeZone)} ${zone}`
    : null;
  const lastCheckedAge = lastCheckedAt ? formatRelativeTime(lastCheckedAt, nowMs) : null;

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
            <BellRing className="size-4 text-primary" aria-hidden />
            <SheetTitle>Peringatan Darurat</SheetTitle>
          </div>
          <SheetDescription>
            Pemantauan tsunami, gempa bumi, dan cuaca ekstrem/badai BMKG untuk{" "}
            <span className="font-medium text-foreground">{locationLabel}</span>.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5 px-4 pb-6">
          <section className="space-y-3 rounded-2xl border bg-muted/40 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "size-2 rounded-full",
                    isOffline ? "bg-amber-500" : "bg-emerald-500",
                  )}
                  aria-hidden
                />
                <span className="text-xs font-medium text-foreground">
                  {isOffline ? "Mode luring" : "Aktif tiap 2 menit"}
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 rounded-full px-3 text-xs"
                onClick={onCheckNow}
                disabled={checking || isOffline}
              >
                <RefreshCw className={cn("size-3", checking && "animate-spin")} />
                {checking ? "Memeriksa..." : "Cek sekarang"}
              </Button>
            </div>

            <p className="text-xs text-muted-foreground">
              {lastCheckedClock
                ? `Terakhir diperiksa pukul ${lastCheckedClock}${lastCheckedAge ? ` (${lastCheckedAge})` : ""}`
                : "Belum ada pemeriksaan otomatis pada sesi ini."}
            </p>

            <div className="border-t pt-3">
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
                    (ikon gembok/info di bilah alamat) jika ingin menerima notifikasi OS. Peringatan
                    dalam aplikasi tetap berjalan.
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

              <p className="mt-2.5 text-[11px] leading-relaxed text-muted-foreground">
                Notifikasi sistem berjalan saat Langit sedang terbuka (termasuk di tab latar
                belakang desktop). Jika aplikasi ditutup total, pemantauan dijeda.
              </p>
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-medium tracking-wide text-muted-foreground">
              FILTER &amp; PREFERENSI
            </h3>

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
                  title="Cuaca Ekstrem &amp; Badai"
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

          <section className="space-y-2.5">
            <h3 className="text-xs font-medium tracking-wide text-muted-foreground">
              PERINGATAN AKTIF SEKARANG
            </h3>

            {alerts.length === 0 ? (
              <div className="flex items-center gap-2.5 rounded-2xl border bg-muted/30 px-3.5 py-3 text-xs text-muted-foreground">
                <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                <span>Tidak ada peringatan darurat aktif di sekitar lokasi Anda.</span>
              </div>
            ) : (
              <div className="space-y-2">
                {alerts.map((alert) => {
                  const isCritical = alert.severity === "critical";
                  return (
                    <button
                      key={alert.id}
                      type="button"
                      onClick={() => {
                        onOpenChange(false);
                        onSelectAlert(alert);
                      }}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition hover:bg-muted/50",
                        isCritical
                          ? "border-red-500/40 bg-red-500/10"
                          : "border-amber-500/35 bg-amber-500/10",
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            className={cn(
                              "rounded-full text-[10px]",
                              isCritical ? "bg-red-600 text-white" : "bg-amber-500 text-white",
                            )}
                          >
                            {alert.categoryLabel}
                          </Badge>
                          {alert.isSimulated ? (
                            <Badge variant="secondary" className="rounded-full text-[10px]">
                              SIMULASI
                            </Badge>
                          ) : null}
                        </div>
                        <p className="mt-1 truncate text-sm font-medium text-foreground">
                          {alert.title}
                        </p>
                      </div>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {savedLocationAlerts.length > 0 ? (
            <section className="space-y-2.5">
              <h3 className="text-xs font-medium tracking-wide text-muted-foreground">
                LOKASI TERSIMPAN LAIN YANG TERDAMPAK
              </h3>
              <div className="space-y-2">
                {savedLocationAlerts.map((item) => (
                  <button
                    key={item.location.adm4}
                    type="button"
                    onClick={() => {
                      onOpenChange(false);
                      onSelectSavedLocation?.(item.location);
                    }}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition hover:bg-muted/50",
                      item.critical
                        ? "border-red-500/40 bg-red-500/10"
                        : "border-amber-500/35 bg-amber-500/10",
                    )}
                  >
                    <MapPin className="size-4 shrink-0 text-foreground" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {item.location.label ? `${item.location.label} · ` : ""}
                        {item.location.desa}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {item.count} peringatan · {item.topTitle}
                      </p>
                    </div>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </button>
                ))}
              </div>
            </section>
          ) : null}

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

          <section className="space-y-2 border-t pt-4">
            <h3 className="text-xs font-medium tracking-wide text-muted-foreground">
              PORTAL RESMI BMKG
            </h3>
            <div className="space-y-1.5">
              {OFFICIAL_EMERGENCY_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-start justify-between gap-3 rounded-xl px-2.5 py-2 transition hover:bg-muted/60"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-foreground">{link.label}</p>
                    <p className="text-[11px] leading-snug text-muted-foreground">
                      {link.description}
                    </p>
                  </div>
                  <ExternalLink className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                </a>
              ))}
            </div>
          </section>
        </div>
      </SheetContent>
    </Sheet>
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
