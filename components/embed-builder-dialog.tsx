"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { Check, Code2, Copy, ExternalLink, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { withBasePath } from "@/lib/base-path";
import { copyText } from "@/lib/share-card";
import { cn } from "@/lib/utils";

type EmbedBuilderDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  adm4: string;
  locationLabel: string;
};

const emptySubscribe = () => () => {};
const getOriginSnapshot = () => window.location.origin;
const getServerOriginSnapshot = () => "https://fauzan.ai.id";

export function EmbedBuilderDialog({
  open,
  onOpenChange,
  adm4,
  locationLabel,
}: EmbedBuilderDialogProps) {
  const origin = useSyncExternalStore(
    emptySubscribe,
    getOriginSnapshot,
    getServerOriginSnapshot,
  );
  const [theme, setTheme] = useState<"sky" | "dark" | "light">("sky");
  const [layout, setLayout] = useState<"standard" | "compact">("standard");
  const [showAdvice, setShowAdvice] = useState(true);
  const [showPm25, setShowPm25] = useState(true);
  const [showQuake, setShowQuake] = useState(false);
  const [copied, setCopied] = useState(false);

  const queryString = useMemo(() => {
    const params = new URLSearchParams({
      adm4,
      theme,
      layout,
      advice: showAdvice ? "1" : "0",
      pm25: showPm25 ? "1" : "0",
      quake: showQuake ? "1" : "0",
    });
    return params.toString();
  }, [adm4, theme, layout, showAdvice, showPm25, showQuake]);

  const relativeUrl = withBasePath(`/embed/?${queryString}`);
  const fullUrl = `${origin}${relativeUrl}`;
  const iframeHeight = layout === "compact" ? 116 : 360;

  const embedCode = `<iframe src="${fullUrl}" title="Cuaca ${locationLabel} — Langit BMKG" width="100%" height="${iframeHeight}" style="border:0;border-radius:16px;overflow:hidden;max-width:420px;" loading="lazy"></iframe>`;

  async function handleCopy() {
    const ok = await copyText(embedCode);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[90dvh] overflow-y-auto rounded-3xl p-5 shadow-2xl sm:max-w-lg"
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
          <div className="flex items-center gap-2">
            <Code2 className="size-4 text-primary" aria-hidden />
            <DialogTitle>Pembuat Widget Embed</DialogTitle>
          </div>
          <DialogDescription>
            Tempel prakiraan cuaca <strong className="font-medium text-foreground">{locationLabel}</strong> di blog, portal berita, situs villa, atau halaman komunitas Anda.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-muted-foreground">Tema tampilan</p>
              <div className="grid grid-cols-3 gap-1 rounded-full bg-muted p-1">
                {(
                  [
                    { id: "sky", label: "Langit" },
                    { id: "dark", label: "Gelap" },
                    { id: "light", label: "Terang" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTheme(item.id)}
                    className={cn(
                      "rounded-full py-1 text-xs font-medium transition",
                      theme === item.id
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-muted-foreground">Tata letak</p>
              <div className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
                {(
                  [
                    { id: "standard", label: "Standar" },
                    { id: "compact", label: "Ringkas" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLayout(item.id)}
                    className={cn(
                      "rounded-full py-1 text-xs font-medium transition",
                      layout === item.id
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <ToggleChip
              label="Saran Harian"
              active={showAdvice}
              onClick={() => setShowAdvice((v) => !v)}
              disabled={layout === "compact"}
            />
            <ToggleChip
              label="PM2.5"
              active={showPm25}
              onClick={() => setShowPm25((v) => !v)}
            />
            <ToggleChip
              label="Gempa Terbaru"
              active={showQuake}
              onClick={() => setShowQuake((v) => !v)}
              disabled={layout === "compact"}
            />
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-muted-foreground">Pratinjau langsung</p>
            <div className="overflow-hidden rounded-2xl border bg-muted/40 p-2">
              {open ? (
                <iframe
                  key={relativeUrl}
                  src={relativeUrl}
                  title="Pratinjau widget cuaca Langit"
                  className="mx-auto block w-full max-w-[420px] rounded-xl border-0"
                  style={{ height: iframeHeight }}
                />
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-muted-foreground">Kode HTML iframe</p>
            <textarea
              readOnly
              value={embedCode}
              rows={3}
              aria-label="Kode HTML embed widget"
              className="w-full rounded-2xl border bg-muted/40 p-3 font-mono text-[11px] leading-relaxed text-foreground outline-none"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <a
              href={relativeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border bg-background px-4 text-xs font-medium text-foreground transition hover:bg-muted"
            >
              Buka Pratinjau
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
            <Button type="button" className="rounded-full" onClick={() => void handleCopy()}>
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? "Kode Tersalin" : "Salin Kode Embed"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ToggleChip({
  label,
  active,
  disabled,
  onClick,
}: {
  label: string;
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-medium transition disabled:opacity-45",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "bg-background text-foreground hover:bg-muted",
      )}
    >
      {label}
    </button>
  );
}
