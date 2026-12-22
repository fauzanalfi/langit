"use client";

import { useState } from "react";
import {
  Activity,
  CloudLightning,
  ExternalLink,
  Share2,
  ShieldAlert,
  Waves,
  X,
} from "lucide-react";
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
import { formatBmkgDateTime, formatRelativeTime, zoneLabel } from "@/lib/bmkg-time";
import { formatDistanceLabel, type EmergencyAlert } from "@/lib/emergency-alerts";
import { cn } from "@/lib/utils";

type EmergencyAlertDialogProps = {
  alert: EmergencyAlert | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  timeZone: string;
  nowMs: number | null;
  onShareAlert?: (alert: EmergencyAlert) => void;
};

function AlertVisualImage({
  url,
  alt,
  caption,
}: {
  url: string;
  alt: string;
  caption: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;

  return (
    <figure className="overflow-hidden rounded-2xl border bg-muted/30">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt={alt}
        loading="lazy"
        onError={() => setFailed(true)}
        className="max-h-72 w-full object-contain bg-muted/40"
      />
      <figcaption className="border-t px-3 py-2 text-xs text-muted-foreground">
        {caption}
      </figcaption>
    </figure>
  );
}

function HeaderIcon({ kind }: { kind: EmergencyAlert["kind"] }) {
  if (kind === "tsunami") return <Waves className="size-4" aria-hidden />;
  if (kind === "earthquake") return <Activity className="size-4" aria-hidden />;
  return <CloudLightning className="size-4" aria-hidden />;
}

export function EmergencyAlertDialog({
  alert,
  open,
  onOpenChange,
  timeZone,
  nowMs,
  onShareAlert,
}: EmergencyAlertDialogProps) {
  const zone = zoneLabel(timeZone);
  const isCritical = alert?.severity === "critical";
  const isHigh = alert?.severity === "high";

  const issuedText = alert?.issuedAt
    ? `${formatBmkgDateTime(alert.issuedAt, timeZone)} ${zone}`
    : null;
  const issuedAge = alert?.issuedAt ? formatRelativeTime(alert.issuedAt, nowMs) : null;
  const expiresText = alert?.expiresAt
    ? `${formatBmkgDateTime(alert.expiresAt, timeZone)} ${zone}`
    : null;
  const distanceText = formatDistanceLabel(alert?.distanceKm ?? null);
  const isQuakeKind = alert?.kind === "tsunami" || alert?.kind === "earthquake";

  return (
    <Dialog open={open && alert !== null} onOpenChange={onOpenChange}>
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

        {alert ? (
          <>
            <DialogHeader className="pr-8">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge
                  className={cn(
                    "gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                    isCritical
                      ? "bg-red-600 text-white"
                      : isHigh
                        ? "bg-amber-500 text-white"
                        : "bg-slate-700 text-white",
                  )}
                >
                  <HeaderIcon kind={alert.kind} />
                  {isCritical ? "DARURAT" : isHigh ? "PERINGATAN DINI" : "INFO"}
                </Badge>
                <Badge variant="outline" className="rounded-full text-[11px]">
                  {alert.categoryLabel}
                </Badge>
                {alert.isSimulated ? (
                  <Badge variant="secondary" className="rounded-full text-[11px] font-semibold">
                    SIMULASI
                  </Badge>
                ) : null}
              </div>

              <DialogTitle className="mt-1.5 text-lg leading-snug">{alert.title}</DialogTitle>
              <DialogDescription className="text-xs leading-relaxed sm:text-sm">
                {alert.subtitle}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              {(issuedText || expiresText) ? (
                <div className="rounded-2xl border bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground">
                  {issuedText ? (
                    <p>
                      Waktu rilis:{" "}
                      <strong className="font-medium text-foreground">{issuedText}</strong>
                      {issuedAge ? ` (${issuedAge})` : ""}
                    </p>
                  ) : null}
                  {expiresText ? (
                    <p className="mt-1">
                      Berlaku hingga:{" "}
                      <strong className="font-medium text-foreground">{expiresText}</strong>
                    </p>
                  ) : null}
                </div>
              ) : null}

              {isQuakeKind ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <MetricCard label="Magnitudo" value={alert.magnitude ? `M ${alert.magnitude}` : "-"} />
                  <MetricCard label="Kedalaman" value={alert.depth ?? "-"} />
                  <MetricCard
                    label="Jarak dari lokasi"
                    value={distanceText ? `±${distanceText}` : "Tidak diketahui"}
                  />
                  <MetricCard
                    label="Status potensi"
                    value={alert.potential ?? "Tidak tersedia"}
                    emphasis={alert.kind === "tsunami" ? "critical" : "normal"}
                  />
                </div>
              ) : null}

              {isQuakeKind && alert.felt ? (
                <div className="rounded-2xl border bg-muted/30 px-3.5 py-2.5 text-xs leading-relaxed">
                  <p className="font-medium text-foreground">Wilayah Dirasakan (MMI)</p>
                  <p className="mt-0.5 text-muted-foreground">{alert.felt}</p>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <h3 className="text-xs font-medium tracking-wide text-muted-foreground">
                  RINCIAN PERINGATAN
                </h3>
                <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
                  {alert.description}
                </p>
              </div>

              {alert.imageUrl ? (
                <AlertVisualImage
                  key={alert.imageUrl}
                  url={alert.imageUrl}
                  alt={isQuakeKind ? "Peta guncangan gempa BMKG" : "Infografik peringatan dini BMKG"}
                  caption={
                    isQuakeKind
                      ? "Peta guncangan (shakemap) resmi BMKG."
                      : "Infografik peringatan dini resmi BMKG."
                  }
                />
              ) : null}

              <div
                className={cn(
                  "rounded-2xl border px-3.5 py-3 text-xs leading-relaxed",
                  isCritical
                    ? "border-red-500/35 bg-red-500/10 text-foreground"
                    : "border-amber-500/35 bg-amber-500/10 text-foreground",
                )}
              >
                <p className="flex items-center gap-1.5 font-semibold">
                  <ShieldAlert className="size-4 shrink-0" aria-hidden />
                  Langkah keselamatan
                </p>
                <p className="mt-1">{alert.guidance}</p>
              </div>

              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Data publik BMKG memiliki jeda cache sekitar 2 menit dan bersifat informasi
                pendukung. Untuk situasi darurat segera ikuti arahan resmi BMKG, InaTEWS, atau
                BPBD setempat.
              </p>

              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-full"
                  onClick={() => onOpenChange(false)}
                >
                  Tutup
                </Button>
                {onShareAlert ? (
                  <Button
                    type="button"
                    variant="secondary"
                    className="rounded-full"
                    onClick={() => {
                      const currentAlert = alert;
                      onOpenChange(false);
                      onShareAlert(currentAlert);
                    }}
                  >
                    <Share2 className="size-3.5" aria-hidden />
                    Bagikan kartu
                  </Button>
                ) : null}
                <a
                  href={alert.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
                >
                  Buka sumber resmi BMKG
                  <ExternalLink className="size-3.5" aria-hidden />
                </a>
              </div>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function MetricCard({
  label,
  value,
  emphasis = "normal",
}: {
  label: string;
  value: string;
  emphasis?: "normal" | "critical";
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border p-3",
        emphasis === "critical" ? "border-red-500/40 bg-red-500/10" : "bg-muted/35",
      )}
    >
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1 text-sm leading-snug font-semibold",
          emphasis === "critical" ? "text-red-700 dark:text-red-300" : "text-foreground",
        )}
      >
        {value}
      </p>
    </div>
  );
}
