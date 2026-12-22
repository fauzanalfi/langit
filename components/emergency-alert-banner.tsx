"use client";

import { Activity, ChevronRight, CloudLightning, Waves, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatRelativeTime } from "@/lib/bmkg-time";
import { formatDistanceLabel, type EmergencyAlert } from "@/lib/emergency-alerts";
import { cn } from "@/lib/utils";

type EmergencyAlertBannerProps = {
  alerts: EmergencyAlert[];
  nowMs: number | null;
  onSelectAlert: (alert: EmergencyAlert) => void;
  onDismissSimulated?: () => void;
};

function AlertIcon({
  kind,
  critical,
}: {
  kind: EmergencyAlert["kind"];
  critical: boolean;
}) {
  const iconClass = cn("size-5 shrink-0", critical && "motion-safe:animate-pulse");
  if (kind === "tsunami") return <Waves className={iconClass} aria-hidden />;
  if (kind === "earthquake") return <Activity className={iconClass} aria-hidden />;
  return <CloudLightning className={iconClass} aria-hidden />;
}

export function EmergencyAlertBanner({
  alerts,
  nowMs,
  onSelectAlert,
  onDismissSimulated,
}: EmergencyAlertBannerProps) {
  if (alerts.length === 0) return null;

  const hasCritical = alerts.some((alert) => alert.severity === "critical");

  return (
    <section
      aria-label="Peringatan darurat aktif"
      aria-live={hasCritical ? "assertive" : "polite"}
      className="mt-4 space-y-2.5"
    >
      {alerts.map((alert) => {
        const isCritical = alert.severity === "critical";
        const isHigh = alert.severity === "high";
        const distanceText = formatDistanceLabel(alert.distanceKm);
        const relativeAge = alert.issuedAt ? formatRelativeTime(alert.issuedAt, nowMs) : null;

        return (
          <div
            key={alert.id}
            className={cn(
              "group relative w-full rounded-2xl border px-4 py-3.5 text-left transition",
              isCritical
                ? "border-red-200/60 bg-red-600/85 text-white shadow-lg shadow-red-950/30 backdrop-blur-md hover:bg-red-600/95"
                : isHigh
                  ? "border-amber-200/50 bg-amber-500/30 text-white backdrop-blur-md hover:bg-amber-500/40"
                  : "border-amber-200/30 bg-amber-300/15 text-white backdrop-blur hover:bg-amber-300/25",
            )}
          >
            <div className="flex items-start gap-3">
              <div
                className={cn(
                  "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl",
                  isCritical ? "bg-white/20" : isHigh ? "bg-amber-200/20" : "bg-white/15",
                )}
              >
                <AlertIcon kind={alert.kind} critical={isCritical} />
              </div>

              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => onSelectAlert(alert)}
                  className="block w-full rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wider",
                        isCritical
                          ? "bg-white text-red-700"
                          : isHigh
                            ? "bg-amber-100 text-amber-950"
                            : "bg-white/20 text-white",
                      )}
                    >
                      {alert.categoryLabel}
                    </Badge>
                    {alert.isSimulated ? (
                      <Badge className="rounded-full bg-black/35 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-white">
                        SIMULASI
                      </Badge>
                    ) : null}
                    {relativeAge ? (
                      <span className="text-xs text-white/85">{relativeAge}</span>
                    ) : null}
                    {distanceText && !alert.subtitle.includes(distanceText) ? (
                      <span className="text-xs text-white/85">· ±{distanceText}</span>
                    ) : null}
                  </div>

                  <p className="mt-1.5 text-sm font-semibold leading-snug sm:text-[15px]">
                    {alert.title}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-white/85 sm:text-sm">
                    {alert.subtitle}
                  </p>
                </button>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectAlert(alert)}
                    className="inline-flex items-center gap-1 rounded-full text-xs font-medium text-white underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    Lihat detail
                    <ChevronRight className="size-3.5" aria-hidden />
                  </button>

                  {alert.isSimulated && onDismissSimulated ? (
                    <button
                      type="button"
                      onClick={onDismissSimulated}
                      className="inline-flex items-center gap-1 rounded-full bg-black/30 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-black/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      <X className="size-3" aria-hidden />
                      Tutup simulasi
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </section>
  );
}
