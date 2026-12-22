"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Download, Link2, Share2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AirQualityReport } from "@/lib/air-quality";
import type { EmergencyAlert } from "@/lib/emergency-alerts";
import type { AdviceCard } from "@/lib/recommendations";
import {
  copyText,
  downloadCardBlob,
  renderAlertShareCard,
  renderWeatherShareCard,
  shareCardImage,
} from "@/lib/share-card";
import type { ForecastResponse, ForecastSlot } from "@/lib/types";
import type { SlotComparison } from "@/lib/weather-comparison";
import { cn } from "@/lib/utils";

type ShareCardTab = "weather" | "alert";

type ShareCardDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTab?: ShareCardTab;
  forecast: ForecastResponse | null;
  slot: ForecastSlot | null;
  comparison: SlotComparison | null;
  minTemp: number;
  maxTemp: number;
  airQuality: AirQualityReport | null;
  advice: AdviceCard[];
  alert: EmergencyAlert | null;
  shareUrl: string;
};

export function ShareCardDialog({
  open,
  onOpenChange,
  initialTab = "weather",
  forecast,
  slot,
  comparison,
  minTemp,
  maxTemp,
  airQuality,
  advice,
  alert,
  shareUrl,
}: ShareCardDialogProps) {
  const [tabOverride, setTabOverride] = useState<ShareCardTab | null>(null);
  const [previewState, setPreviewState] = useState<{
    key: string;
    url: string | null;
    blob: Blob | null;
    error: string | null;
  }>({ key: "", url: null, blob: null, error: null });
  const [copied, setCopied] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const effectiveTab: ShareCardTab =
    tabOverride ?? (initialTab === "alert" && alert ? "alert" : "weather");

  const activeTab: ShareCardTab = effectiveTab === "alert" && !alert ? "weather" : effectiveTab;

  const hostLabel = useMemo(() => {
    try {
      const parsed = new URL(shareUrl);
      return `${parsed.host}${parsed.pathname}`.replace(/\/+$/, "");
    } catch {
      return "fauzan.ai.id/langit";
    }
  }, [shareUrl]);

  const renderKey = useMemo(() => {
    if (!open) return "";
    if (activeTab === "alert" && alert) {
      return `alert:${alert.id}:${forecast?.location.timezone ?? "Asia/Jakarta"}`;
    }
    if (forecast && slot) {
      return `weather:${forecast.location.adm4}:${slot.datetime}:${Math.round(minTemp)}:${Math.round(maxTemp)}:${Math.round(airQuality?.effectivePm25 ?? -1)}:${alert?.id ?? ""}`;
    }
    return "";
  }, [open, activeTab, alert, forecast, slot, minTemp, maxTemp, airQuality?.effectivePm25]);

  useEffect(() => {
    if (!open || !renderKey) return;
    let cancelled = false;
    let createdUrl: string | null = null;

    async function generate() {
      try {
        let blob: Blob;
        if (activeTab === "alert" && alert) {
          blob = await renderAlertShareCard({
            alert,
            timeZone: forecast?.location.timezone ?? "Asia/Jakarta",
            hostLabel,
          });
        } else if (forecast && slot) {
          blob = await renderWeatherShareCard({
            forecast,
            slot,
            comparison,
            minTemp,
            maxTemp,
            pm25: airQuality?.effectivePm25 ?? null,
            pm25Label:
              airQuality && airQuality.category.tone !== "unknown"
                ? airQuality.category.label
                : null,
            advice,
            activeAlert: alert,
            hostLabel,
          });
        } else {
          return;
        }

        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setPreviewState({ key: renderKey, url: createdUrl, blob, error: null });
      } catch {
        if (!cancelled) {
          setPreviewState({
            key: renderKey,
            url: null,
            blob: null,
            error: "Gagal membuat pratinjau kartu gambar.",
          });
        }
      }
    }

    void generate();
    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [
    open,
    renderKey,
    activeTab,
    alert,
    forecast,
    slot,
    comparison,
    minTemp,
    maxTemp,
    airQuality,
    advice,
    hostLabel,
  ]);

  const isCurrent = previewState.key === renderKey;
  const previewUrl = isCurrent ? previewState.url : null;
  const previewBlob = isCurrent ? previewState.blob : null;
  const renderError = isCurrent ? previewState.error : null;

  const filename = useMemo(() => {
    if (activeTab === "alert" && alert) {
      return `langit-${alert.kind}-${alert.isSimulated ? "simulasi" : "info"}.png`;
    }
    const slug = (forecast?.location.desa ?? "cuaca")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    return `langit-${slug || "cuaca"}.png`;
  }, [activeTab, alert, forecast?.location.desa]);

  const shareText = useMemo(() => {
    if (activeTab === "alert" && alert) {
      return `${alert.title} — ${alert.subtitle}. Cek detail di Langit: ${shareUrl}`;
    }
    if (forecast && slot) {
      return `Cuaca ${forecast.location.desa}, ${forecast.location.kotkab}: ${Math.round(slot.temperature)}°C, ${slot.weatherDesc}. Lihat prakiraan lengkap BMKG di Langit.`;
    }
    return "Cek prakiraan cuaca kelurahan Indonesia dari BMKG di Langit.";
  }, [activeTab, alert, forecast, slot, shareUrl]);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setTabOverride(null);
      setStatusMessage(null);
      setCopied(false);
    }
    onOpenChange(nextOpen);
  }

  async function handleShare() {
    if (!previewBlob) return;
    setStatusMessage(null);
    const result = await shareCardImage({
      blob: previewBlob,
      filename,
      title: activeTab === "alert" && alert ? alert.title : `Cuaca ${forecast?.location.desa ?? "Indonesia"}`,
      text: shareText,
      url: shareUrl,
    });
    if (result === "fallback-download") {
      setStatusMessage("Gambar PNG diunduh (berbagi langsung tidak didukung di peramban ini).");
    } else if (result === "shared") {
      setStatusMessage("Kartu siap dibagikan.");
    }
  }

  function handleDownload() {
    if (!previewBlob) return;
    downloadCardBlob(previewBlob, filename);
    setStatusMessage("Kartu PNG berhasil diunduh.");
  }

  async function handleCopyLink() {
    const ok = await copyText(shareUrl);
    if (ok) {
      setCopied(true);
      setStatusMessage("Tautan lokasi disalin.");
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      setStatusMessage("Gagal menyalin tautan.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[90dvh] overflow-y-auto rounded-3xl p-5 shadow-2xl sm:max-w-md"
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
          <DialogTitle>Bagikan Kartu &amp; Tautan</DialogTitle>
          <DialogDescription>
            Format 4:5 (1080×1350 px) siap dibagikan ke WhatsApp, Instagram Story, dan Threads.
          </DialogDescription>
        </DialogHeader>

        {alert ? (
          <div className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "weather"}
              onClick={() => {
                setTabOverride("weather");
                setStatusMessage(null);
              }}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-medium transition",
                activeTab === "weather"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Kartu Cuaca
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "alert"}
              onClick={() => {
                setTabOverride("alert");
                setStatusMessage(null);
              }}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-medium transition",
                activeTab === "alert"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Kartu Gempa/Peringatan
            </button>
          </div>
        ) : null}

        <div className="flex justify-center rounded-2xl border bg-muted/40 p-3">
          {renderError ? (
            <p className="py-12 text-center text-xs text-muted-foreground">{renderError}</p>
          ) : previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt={activeTab === "alert" ? "Pratinjau kartu peringatan BMKG" : "Pratinjau kartu cuaca BMKG"}
              className="max-h-[46dvh] w-auto rounded-xl object-contain shadow-md"
            />
          ) : (
            <div className="flex aspect-4/5 h-72 items-center justify-center rounded-xl bg-muted text-xs text-muted-foreground">
              Menyiapkan kartu PNG...
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            className="rounded-full"
            onClick={() => void handleShare()}
            disabled={!previewBlob}
          >
            <Share2 className="size-4" />
            Bagikan
          </Button>
          <Button
            type="button"
            variant="outline"
            className="rounded-full"
            onClick={handleDownload}
            disabled={!previewBlob}
          >
            <Download className="size-4" />
            Unduh PNG
          </Button>
        </div>

        <Button
          type="button"
          variant="secondary"
          className="w-full rounded-full"
          onClick={() => void handleCopyLink()}
        >
          {copied ? <Check className="size-4" /> : <Link2 className="size-4" />}
          {copied ? "Tautan Tersalin" : "Salin Tautan Lokasi"}
        </Button>

        {statusMessage ? (
          <p role="status" className="text-center text-xs text-muted-foreground">
            {statusMessage}
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
