"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, EllipsisVertical, Share, SquarePlus } from "lucide-react";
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
import { cn } from "@/lib/utils";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt(): Promise<void>;
}

type Platform = "ios" | "android" | "other";

type PwaStoreState = {
  deferredPrompt: BeforeInstallPromptEvent | null;
  installedInSession: boolean;
  guideOpen: boolean;
};

const pwaState: PwaStoreState = {
  deferredPrompt: null,
  installedInSession: false,
  guideOpen: false,
};

const pwaListeners = new Set<() => void>();

function emitPwaStore() {
  for (const listener of pwaListeners) {
    listener();
  }
}

function subscribePwaStore(onStoreChange: () => void) {
  pwaListeners.add(onStoreChange);
  return () => {
    pwaListeners.delete(onStoreChange);
  };
}

function getDeferredPromptSnapshot() {
  return pwaState.deferredPrompt;
}

function getInstalledInSessionSnapshot() {
  return pwaState.installedInSession;
}

function getGuideOpenSnapshot() {
  return pwaState.guideOpen;
}

function getNullSnapshot() {
  return null;
}

function getFalseSnapshot() {
  return false;
}

function getOtherPlatformSnapshot(): Platform {
  return "other";
}

function setInstallGuideOpen(open: boolean) {
  if (pwaState.guideOpen === open) return;
  pwaState.guideOpen = open;
  emitPwaStore();
}

async function triggerInstallAction() {
  const promptEvent = pwaState.deferredPrompt;
  if (promptEvent) {
    pwaState.deferredPrompt = null;
    emitPwaStore();
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === "accepted") {
        pwaState.installedInSession = true;
        pwaState.guideOpen = false;
        emitPwaStore();
      }
    } catch {
      pwaState.guideOpen = true;
      emitPwaStore();
    }
    return;
  }

  setInstallGuideOpen(true);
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

function subscribeStandalone(onStoreChange: () => void) {
  const media = window.matchMedia("(display-mode: standalone)");
  media.addEventListener("change", onStoreChange);
  return () => {
    media.removeEventListener("change", onStoreChange);
  };
}

function getIsStandaloneSnapshot() {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    iosStandalone
  );
}

function getPlatformSnapshot(): Platform {
  const ua = navigator.userAgent;
  const isIosDevice =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (isIosDevice) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "other";
}

function getIsInAppBrowserSnapshot() {
  const ua = navigator.userAgent;
  return /FBAN|FBAV|Instagram|Threads|Barcelona|Line\/|MicroMessenger|WhatsApp|Snapchat|Twitter|LinkedInApp|; wv\)/i.test(
    ua,
  );
}

function usePwaInstallState() {
  const isStandalone = useSyncExternalStore(
    subscribeStandalone,
    getIsStandaloneSnapshot,
    getFalseSnapshot,
  );
  const installedInSession = useSyncExternalStore(
    subscribePwaStore,
    getInstalledInSessionSnapshot,
    getFalseSnapshot,
  );
  const deferredPrompt = useSyncExternalStore(
    subscribePwaStore,
    getDeferredPromptSnapshot,
    getNullSnapshot,
  );
  const guideOpen = useSyncExternalStore(
    subscribePwaStore,
    getGuideOpenSnapshot,
    getFalseSnapshot,
  );
  const platform = useSyncExternalStore(
    noopSubscribe,
    getPlatformSnapshot,
    getOtherPlatformSnapshot,
  );
  const isInAppBrowser = useSyncExternalStore(
    noopSubscribe,
    getIsInAppBrowserSnapshot,
    getFalseSnapshot,
  );

  return {
    isHidden: isStandalone || installedInSession,
    deferredPrompt,
    platform,
    isInAppBrowser,
    guideOpen,
  };
}

export function openPwaInstallGuide() {
  setInstallGuideOpen(true);
}

export function useIsIosBrowser() {
  const isStandalone = useSyncExternalStore(
    subscribeStandalone,
    getIsStandaloneSnapshot,
    getFalseSnapshot,
  );
  const platform = useSyncExternalStore(
    noopSubscribe,
    getPlatformSnapshot,
    getOtherPlatformSnapshot,
  );
  return platform === "ios" && !isStandalone;
}

export function useIsOffline() {
  return useSyncExternalStore(subscribeOnline, getIsOfflineSnapshot, getFalseSnapshot);
}

export function PwaRegistrar() {
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    let removeControllerChange: (() => void) | undefined;

    if ("serviceWorker" in navigator) {
      const swUrl = withBasePath("/sw.js");
      const scope = withBasePath("/");
      const hadController = Boolean(navigator.serviceWorker.controller);

      const onControllerChange = () => {
        if (!hadController) return;
        setUpdateReady(true);
      };

      navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
      navigator.serviceWorker
        .register(swUrl, { scope, updateViaCache: "none" })
        .catch(() => {
          // Ignore registration failures in unsupported or restricted browsing contexts.
        });

      removeControllerChange = () => {
        navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      };
    }

    function handleBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      pwaState.deferredPrompt = event as BeforeInstallPromptEvent;
      emitPwaStore();
    }

    function handleAppInstalled() {
      pwaState.deferredPrompt = null;
      pwaState.installedInSession = true;
      pwaState.guideOpen = false;
      emitPwaStore();
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      removeControllerChange?.();
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (!updateReady) return null;

  return (
    <div className="fixed inset-x-0 bottom-4 z-50 mx-auto flex w-[min(28rem,calc(100%-2rem))] items-center justify-between gap-3 rounded-2xl border border-white/20 bg-slate-950/90 px-4 py-3 text-sm text-white shadow-lg backdrop-blur">
      <p>Versi baru Langit siap digunakan.</p>
      <Button
        type="button"
        size="sm"
        className="rounded-full"
        onClick={() => window.location.reload()}
      >
        Muat ulang
      </Button>
    </div>
  );
}

export function PwaInstallButton({ className }: { className?: string }) {
  const { isHidden } = usePwaInstallState();

  if (isHidden) {
    return null;
  }

  return (
    <Button
      type="button"
      variant="secondary"
      className={cn(
        "h-9 w-9 rounded-full bg-white/15 px-0 text-white hover:bg-white/25 sm:w-auto sm:gap-1.5 sm:px-3.5",
        className,
      )}
      onClick={() => void triggerInstallAction()}
      aria-label="Tambah Langit ke layar utama"
      title="Tambah ke layar utama"
    >
      <Download className="size-4" />
      <span className="hidden sm:inline">Pasang</span>
    </Button>
  );
}

export function PwaInstallCard() {
  const { isHidden } = usePwaInstallState();

  if (isHidden) {
    return null;
  }

  return (
    <section className="mt-4 rounded-3xl bg-white/10 p-4 backdrop-blur">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <LangitLogo variant="tile" className="size-11 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-base font-medium text-white">Pasang Langit di Layar Utama</h2>
            <p className="mt-0.5 text-sm text-white/75">
              Akses prakiraan cuaca BMKG lebih cepat dari layar utama iOS maupun Android.
            </p>
          </div>
        </div>
        <Button
          type="button"
          onClick={() => void triggerInstallAction()}
          className="h-10 shrink-0 rounded-full bg-white px-4 text-slate-900 hover:bg-white/90"
        >
          <Download className="size-4" />
          Tambah ke Layar Utama
        </Button>
      </div>
    </section>
  );
}

export function PwaInstallSheet() {
  const { isHidden, deferredPrompt, platform, isInAppBrowser, guideOpen } = usePwaInstallState();
  const [selectedTab, setSelectedTab] = useState<"ios" | "android" | null>(null);
  const activeTab: "ios" | "android" = selectedTab ?? (platform === "android" ? "android" : "ios");

  return (
    <Sheet open={!isHidden && guideOpen} onOpenChange={setInstallGuideOpen}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[85dvh] max-w-lg overflow-y-auto rounded-t-3xl sm:bottom-6 sm:rounded-3xl"
      >
        <SheetHeader>
          <div className="flex items-center gap-3">
            <LangitLogo variant="tile" className="size-12 shrink-0" />
            <div className="text-left">
              <SheetTitle>Tambah Langit ke Layar Utama</SheetTitle>
              <SheetDescription>
                Simpan ikon Langit agar bisa dibuka langsung seperti aplikasi di iOS maupun Android.
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <div className="space-y-4 px-4 pb-6">
          <div
            role="tablist"
            aria-label="Pilih perangkat"
            className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1"
          >
            <button
              type="button"
              role="tab"
              id="pwa-tab-ios"
              aria-selected={activeTab === "ios"}
              aria-controls="pwa-panel-ios"
              onClick={() => setSelectedTab("ios")}
              className={cn(
                "rounded-full px-3 py-1.5 text-sm font-medium transition",
                activeTab === "ios"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              iOS
            </button>
            <button
              type="button"
              role="tab"
              id="pwa-tab-android"
              aria-selected={activeTab === "android"}
              aria-controls="pwa-panel-android"
              onClick={() => setSelectedTab("android")}
              className={cn(
                "rounded-full px-3 py-1.5 text-sm font-medium transition",
                activeTab === "android"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Android
            </button>
          </div>

          {isInAppBrowser ? (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-foreground">
              Anda membuka Langit dari peramban dalam aplikasi (seperti Threads atau Instagram).
              Ketuk menu pojok lalu pilih <strong>Buka di Safari</strong> (iOS) atau{" "}
              <strong>Buka di Chrome</strong> (Android) terlebih dahulu.
            </div>
          ) : null}

          {activeTab === "ios" ? (
            <ol
              id="pwa-panel-ios"
              role="tabpanel"
              aria-labelledby="pwa-tab-ios"
              className="space-y-3 text-sm text-foreground"
            >
              <li className="flex items-start gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
                  1
                </span>
                <span className="pt-0.5">
                  Buka halaman ini di <strong>Safari</strong> (atau <strong>Chrome</strong> di iOS
                  16.4 ke atas).
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
                  2
                </span>
                <span className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  Ketuk tombol <strong>Bagikan</strong>
                  <Share className="inline size-4 text-muted-foreground" aria-hidden />
                  di bilah menu browser.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
                  3
                </span>
                <span className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  Gulir lalu pilih <strong>Tambah ke Layar Utama</strong>
                  <SquarePlus className="inline size-4 text-muted-foreground" aria-hidden />.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
                  4
                </span>
                <span className="pt-0.5">
                  Ketuk <strong>Tambah</strong> di pojok kanan atas untuk menyimpan ikon Langit.
                </span>
              </li>
            </ol>
          ) : (
            <div
              id="pwa-panel-android"
              role="tabpanel"
              aria-labelledby="pwa-tab-android"
              className="space-y-3"
            >
              {deferredPrompt ? (
                <Button
                  type="button"
                  className="h-10 w-full rounded-full"
                  onClick={() => void triggerInstallAction()}
                >
                  <Download className="size-4" />
                  Pasang Langit Sekarang
                </Button>
              ) : null}
              <ol className="space-y-3 text-sm text-foreground">
                <li className="flex items-start gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
                    1
                  </span>
                  <span className="pt-0.5">
                    Buka halaman ini di <strong>Chrome</strong>, <strong>Samsung Internet</strong>,
                    atau <strong>Edge</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
                    2
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    Ketuk ikon menu <strong>titik tiga</strong>
                    <EllipsisVertical className="inline size-4 text-muted-foreground" aria-hidden />
                    di pojok kanan atas browser.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
                    3
                  </span>
                  <span className="pt-0.5">
                    Pilih <strong>Tambahkan ke layar utama</strong> atau{" "}
                    <strong>Instal aplikasi</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
                    4
                  </span>
                  <span className="pt-0.5">
                    Ketuk <strong>Instal</strong> atau <strong>Tambah</strong> untuk memasang ikon
                    Langit di layar utama.
                  </span>
                </li>
              </ol>
            </div>
          )}

          {!isInAppBrowser ? (
            <p className="text-xs leading-relaxed text-muted-foreground">
              Membuka dari tautan Threads, Instagram, atau WhatsApp? Pilih opsi buka di Safari (iOS)
              atau Chrome (Android) terlebih dahulu.
            </p>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

