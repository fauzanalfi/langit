"use client";

import {
  BellRing,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  MapPin,
  RefreshCw,
  Settings,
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
import { formatClockTime, formatRelativeTime, zoneLabel } from "@/lib/bmkg-time";
import {
  OFFICIAL_EMERGENCY_LINKS,
  type EmergencyAlert,
} from "@/lib/emergency-alerts";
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
  onOpenSettings: () => void;
  savedLocationAlerts?: SavedLocationAlertSummary[];
  onSelectSavedLocation?: (location: SavedLocation) => void;
};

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
  onOpenSettings,
  savedLocationAlerts = [],
  onSelectSavedLocation,
}: EmergencyAlertSheetProps) {
  const zone = zoneLabel(timeZone);
  const lastCheckedClock = lastCheckedAt
    ? `${formatClockTime(lastCheckedAt, timeZone)} ${zone}`
    : null;
  const lastCheckedAge = lastCheckedAt ? formatRelativeTime(lastCheckedAt, nowMs) : null;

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

            <Button
              type="button"
              variant="outline"
              className="h-9 w-full rounded-full"
              onClick={() => {
                onOpenChange(false);
                onOpenSettings();
              }}
            >
              <Settings className="size-4" />
              Atur peringatan di Pengaturan
            </Button>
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
