"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, Share, SquarePlus } from "lucide-react";
import { LangitLogo } from "@/components/langit-logo";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { withBasePath } from "@/lib/base-path";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt(): Promise<void>;
}

const noopSubscribe = () => () => {};

function subscribeOnline(onStoreChange: () => void) {
  window.addEventListener("online", onStoreChange);
  window.addEventListener("offline", onStoreChange);
  return () => {
    window.removeEventListener("online", onStoreChange);
    window.removeEventListener("offline", onStoreChange);
  };
}

function getIsOfflineSnapshot() {
  return !navigator.onLine;
}

function getFalseSnapshot() {
  return false;
}

function subscribeStandalone(onStoreChange: () => void) {
  const media = window.matchMedia("(display-mode: standalone)");
  media.addEventListener("change", onStoreChange);
  return () => {
    media.removeEventListener("change", onStoreChange);
  };
}

function getIsStandaloneSnapshot() {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return window.matchMedia("(display-mode: standalone)").matches || iosStandalone;
}

function getIsIosSafariSnapshot() {
  const ua = navigator.userAgent;
  const isIosDevice =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isOtherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  const isSafari = /Safari/.test(ua) && !isOtherBrowser;
  return isIosDevice && isSafari;
}

export function useIsOffline() {
  return useSyncExternalStore(subscribeOnline, getIsOfflineSnapshot, getFalseSnapshot);
}

export function PwaRegistrar() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    const swUrl = withBasePath("/sw.js");
    const scope = withBasePath("/");

    navigator.serviceWorker
      .register(swUrl, { scope, updateViaCache: "none" })
      .catch(() => {
        // Ignore registration failures in unsupported or restricted browsing contexts.
      });
  }, []);

  return null;
}

export function PwaInstallButton() {
  const isStandalone = useSyncExternalStore(
    subscribeStandalone,
    getIsStandaloneSnapshot,
    getFalseSnapshot,
  );
  const isIosSafari = useSyncExternalStore(
    noopSubscribe,
    getIsIosSafariSnapshot,
    getFalseSnapshot,
  );
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  useEffect(() => {
    function handleBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    }

    function handleAppInstalled() {
      setDeferredPrompt(null);
      setIosGuideOpen(false);
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (isStandalone || (!deferredPrompt && !isIosSafari)) {
    return null;
  }

  async function handleInstallClick() {
    if (deferredPrompt) {
      const promptEvent = deferredPrompt;
      try {
        await promptEvent.prompt();
        await promptEvent.userChoice;
      } finally {
        setDeferredPrompt(null);
      }
      return;
    }

    if (isIosSafari) {
      setIosGuideOpen(true);
    }
  }

  return (
    <>
      <Button
        variant="secondary"
        size="icon-lg"
        className="rounded-full bg-white/15 text-white hover:bg-white/25"
        onClick={handleInstallClick}
        aria-label="Pasang aplikasi Langit"
        title="Pasang aplikasi"
      >
        <Download />
      </Button>

      <Sheet open={iosGuideOpen} onOpenChange={setIosGuideOpen}>
        <SheetContent
          side="bottom"
          className="mx-auto max-h-[85dvh] max-w-lg rounded-t-3xl sm:bottom-6 sm:rounded-3xl"
        >
          <SheetHeader>
            <div className="flex items-center gap-3">
              <LangitLogo variant="tile" className="size-12 shrink-0" />
              <div className="text-left">
                <SheetTitle>Pasang Langit di Layar Utama</SheetTitle>
                <SheetDescription>
                  Buka prakiraan cuaca BMKG langsung seperti aplikasi di iPhone atau iPad.
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>
          <ol className="space-y-3 px-4 pb-6 text-sm text-foreground">
            <li className="flex items-start gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
                1
              </span>
              <span className="flex flex-wrap items-center gap-1.5 pt-0.5">
                Ketuk tombol <strong>Bagikan</strong>
                <Share className="inline size-4 text-muted-foreground" aria-hidden />
                di bilah menu Safari.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
                2
              </span>
              <span className="flex flex-wrap items-center gap-1.5 pt-0.5">
                Gulir lalu pilih <strong>Tambah ke Layar Utama</strong>
                <SquarePlus className="inline size-4 text-muted-foreground" aria-hidden />.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
                3
              </span>
              <span className="pt-0.5">
                Ketuk <strong>Tambah</strong> di pojok kanan atas untuk menyimpan ikon Langit.
              </span>
            </li>
          </ol>
        </SheetContent>
      </Sheet>
    </>
  );
}
