"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  BellRing,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Cloud,
  Droplets,
  Eye,
  Info,
  LocateFixed,
  MapPin,
  Scale,
  Search,
  Wind,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { BmkgInfoDialog } from "@/components/bmkg-info-dialog";
import { ComparisonCard } from "@/components/comparison-card";
import { ComparisonSheet } from "@/components/comparison-sheet";
import { EmergencyAlertBanner } from "@/components/emergency-alert-banner";
import { EmergencyAlertDialog } from "@/components/emergency-alert-dialog";
import { EmergencyAlertSheet } from "@/components/emergency-alert-sheet";
import { LangitLogo } from "@/components/langit-logo";
import {
  PwaInstallButton,
  PwaInstallCard,
  PwaInstallSheet,
  useIsOffline,
} from "@/components/pwa-controls";
import { RecommendationPanel } from "@/components/recommendation-panel";
import { WeatherBackdrop } from "@/components/weather-backdrop";
import { WeatherIcon } from "@/components/weather-icon";
import type {
  Earthquake,
  EarthquakesResponse,
  ForecastDay,
  ForecastResponse,
  ForecastSlot,
  Village,
  WeatherWarning,
} from "@/lib/types";
import {
  setComparisonDisplayMode,
  useComparisonDisplayMode,
} from "@/lib/comparison-preferences";
import { getOpenMeteoForecast, type OpenMeteoForecast } from "@/lib/open-meteo";
import { buildComparisonMap } from "@/lib/weather-comparison";
import { buildRecommendations } from "@/lib/recommendations";
import { buildSummary } from "@/lib/summary";
import { getEarthquakes, getForecast, getWarningsForLocation, isAdm4 } from "@/lib/bmkg";
import {
  createSimulatedAlert,
  earthquakeToAlert,
  evaluateEmergencyAlerts,
  formatDistanceLabel,
  quakeDistanceKm,
  type EmergencyAlert,
  type EmergencyAlertKind,
} from "@/lib/emergency-alerts";
import {
  dispatchSystemNotification,
  hasSeenAlert,
  markAlertSeen,
  playEmergencyTone,
  triggerEmergencyVibration,
  useAlertPreferences,
  useNotificationStatus,
} from "@/lib/emergency-notifications";
import {
  formatBmkgDateTime,
  formatRelativeTime,
  refreshMinuteClock,
  useMinuteClock,
  zoneLabel,
} from "@/lib/bmkg-time";
import { formatBmkgLocalDatetime } from "@/lib/local-datetime";
import { getSkyScene, themeGradient } from "@/lib/weather-theme";
import { cn } from "@/lib/utils";
import {
  FEATURED_VILLAGES,
  nearestVillage,
  preloadVillages,
  searchVillages,
} from "@/lib/wilayah";

const STORAGE_KEY = "langit.location";
const DEFAULT_ADM4 = "31.71.03.1001";
const ALERT_POLL_INTERVAL_MS = 120_000;
const VISIBILITY_POLL_COOLDOWN_MS = 45_000;

function formatHour(localDatetime: string) {
  return localDatetime.slice(11, 16);
}

function formatDayTime(localDatetime: string, timeZone = "Asia/Jakarta") {
  return formatBmkgLocalDatetime(
    localDatetime,
    {
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
    },
    timeZone,
  );
}

function readStoredAdm4() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeAdm4(adm4: string) {
  try {
    localStorage.setItem(STORAGE_KEY, adm4);
    window.dispatchEvent(new Event("langit-location"));
  } catch {
    // Private mode can block storage; the session still works.
  }
}

function subscribeLocation(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener("langit-location", onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener("langit-location", onStoreChange);
  };
}

function getStoredAdm4() {
  return readStoredAdm4() ?? DEFAULT_ADM4;
}

function getServerAdm4() {
  return DEFAULT_ADM4;
}

export function WeatherApp() {
  const storedAdm4 = useSyncExternalStore(subscribeLocation, getStoredAdm4, getServerAdm4);
  const isOffline = useIsOffline();
  const nowMs = useMinuteClock();
  const alertPrefs = useAlertPreferences();
  const notificationStatus = useNotificationStatus();
  const comparisonMode = useComparisonDisplayMode();
  const [pickedAdm4, setPickedAdm4] = useState<string | null>(null);
  const adm4 = pickedAdm4 ?? storedAdm4;
  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  const [externalForecast, setExternalForecast] = useState<OpenMeteoForecast | null>(null);
  const [externalLoading, setExternalLoading] = useState(false);
  const [externalError, setExternalError] = useState<string | null>(null);
  const [externalReloadKey, setExternalReloadKey] = useState(0);
  const [warnings, setWarnings] = useState<WeatherWarning[]>([]);
  const [warningsUpdatedAt, setWarningsUpdatedAt] = useState<string | null>(null);
  const [quakes, setQuakes] = useState<EarthquakesResponse | null>(null);
  const [selected, setSelected] = useState<ForecastSlot | null>(null);
  const [selectedDay, setSelectedDay] = useState<ForecastDay | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [locationNote, setLocationNote] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [comparisonSheetOpen, setComparisonSheetOpen] = useState(false);
  const [alertSheetOpen, setAlertSheetOpen] = useState(false);
  const [detailAlert, setDetailAlert] = useState<EmergencyAlert | null>(null);
  const [simulatedAlert, setSimulatedAlert] = useState<EmergencyAlert | null>(null);
  const [lastAlertCheckAt, setLastAlertCheckAt] = useState<number | null>(null);
  const [checkingAlerts, setCheckingAlerts] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Village[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const timelineRef = useRef<HTMLDivElement>(null);
  const latestContextRef = useRef({
    location: null as (Village & { timezone: string }) | null,
    prefs: alertPrefs,
    notificationStatus,
    lastCheckAt: null as number | null,
    quakes: null as EarthquakesResponse | null,
    warnings: [] as WeatherWarning[],
  });

  useEffect(() => {
    latestContextRef.current = {
      location: forecast?.location ?? null,
      prefs: alertPrefs,
      notificationStatus,
      lastCheckAt: lastAlertCheckAt,
      quakes,
      warnings,
    };
  }, [forecast?.location, alertPrefs, notificationStatus, lastAlertCheckAt, quakes, warnings]);

  const notifyIncomingAlerts = useCallback(
    (incoming: EmergencyAlert[], source: "poll" | "initial" | "manual" | "simulation") => {
      const { prefs, notificationStatus: permStatus } = latestContextRef.current;
      const unseen = incoming.filter((alert) => alert.isSimulated || !hasSeenAlert(alert.id));
      if (unseen.length === 0) return;

      let firstCriticalOrSim: EmergencyAlert | null = null;
      for (const alert of unseen) {
        if (!alert.isSimulated) {
          markAlertSeen(alert.id);
        }

        const shouldActivelyAlert =
          source === "simulation" ||
          source === "poll" ||
          alert.kind === "tsunami" ||
          alert.severity === "critical";

        if (!shouldActivelyAlert) continue;

        if (prefs.browserNotifications && permStatus === "granted") {
          void dispatchSystemNotification(alert);
        }
        if (prefs.soundEnabled && (alert.severity === "critical" || alert.severity === "high")) {
          playEmergencyTone(alert.severity);
        }
        if (prefs.vibrateEnabled) {
          triggerEmergencyVibration(alert.severity);
        }

        if (!firstCriticalOrSim && (alert.severity === "critical" || source === "simulation")) {
          firstCriticalOrSim = alert;
        }
      }

      if (firstCriticalOrSim) {
        setDetailAlert(firstCriticalOrSim);
      }
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const targetAdm4 = isAdm4(adm4) ? adm4 : DEFAULT_ADM4;
        const data = await getForecast(targetAdm4, { forceRefresh: reloadKey > 0 });
        if (cancelled) return;
        setForecast(data);
        setSelected(data.current);
        setSelectedDay(null);
        storeAdm4(data.location.adm4);
      } catch {
        if (!cancelled) {
          setForecast(null);
          setError("Prakiraan BMKG untuk lokasi ini belum bisa diambil.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [adm4, reloadKey]);

  useEffect(() => {
    let cancelled = false;
    async function loadQuakes() {
      try {
        const data = await getEarthquakes();
        if (!cancelled) {
          setQuakes(data);
          setLastAlertCheckAt(Date.now());
          const evaluated = evaluateEmergencyAlerts({
            quakes: data,
            warnings: latestContextRef.current.warnings,
            location: latestContextRef.current.location,
            preferences: latestContextRef.current.prefs,
            nowMs: Date.now(),
          });
          notifyIncomingAlerts(evaluated, "initial");
        }
      } catch {
        // Keep existing or empty earthquake state if BMKG feed is unavailable.
      }
    }
    loadQuakes();
    return () => {
      cancelled = true;
    };
  }, [notifyIncomingAlerts]);

  const locAdm4 = forecast?.location.adm4 ?? "";
  const locDesa = forecast?.location.desa ?? "";
  const locKecamatan = forecast?.location.kecamatan ?? "";
  const locProvinsi = forecast?.location.provinsi ?? "";
  const locLat = forecast?.location.lat ?? 0;
  const locLon = forecast?.location.lon ?? 0;
  const locTimezone = forecast?.location.timezone ?? "Asia/Jakarta";

  useEffect(() => {
    if (!locAdm4 || (locLat === 0 && locLon === 0)) return;
    let cancelled = false;
    async function loadExternal() {
      setExternalForecast(null);
      setExternalError(null);
      setExternalLoading(true);
      try {
        const data = await getOpenMeteoForecast(locLat, locLon, locTimezone, {
          forceRefresh: externalReloadKey > 0,
        });
        if (!cancelled) {
          setExternalForecast(data);
        }
      } catch {
        if (!cancelled) {
          setExternalForecast(null);
          setExternalError("Data pembanding Open-Meteo belum bisa diambil.");
        }
      } finally {
        if (!cancelled) {
          setExternalLoading(false);
        }
      }
    }
    void loadExternal();
    return () => {
      cancelled = true;
    };
  }, [locAdm4, locLat, locLon, locTimezone, externalReloadKey]);

  useEffect(() => {
    if (!locAdm4) return;
    let cancelled = false;
    async function loadWarnings() {
      setWarnings([]);
      setWarningsUpdatedAt(null);
      try {
        const result = await getWarningsForLocation({
          desa: locDesa,
          kecamatan: locKecamatan,
          provinsi: locProvinsi,
          lat: locLat,
          lon: locLon,
        });
        if (!cancelled) {
          setWarnings(result.warnings);
          setWarningsUpdatedAt(result.updatedAt);
          setLastAlertCheckAt(Date.now());
          const evaluated = evaluateEmergencyAlerts({
            quakes: latestContextRef.current.quakes,
            warnings: result.warnings,
            location: latestContextRef.current.location,
            preferences: latestContextRef.current.prefs,
            nowMs: Date.now(),
          });
          notifyIncomingAlerts(evaluated, "initial");
        }
      } catch {
        if (!cancelled) {
          setWarnings([]);
          setWarningsUpdatedAt(null);
        }
      }
    }
    loadWarnings();
    return () => {
      cancelled = true;
    };
  }, [locAdm4, locDesa, locKecamatan, locProvinsi, locLat, locLon, notifyIncomingAlerts]);

  const checkEmergencyUpdates = useCallback(
    async (source: "poll" | "manual") => {
      if (source === "manual") {
        setCheckingAlerts(true);
      }
      try {
        const { location, prefs } = latestContextRef.current;
        const [nextQuakes, nextWarnings] = await Promise.all([
          getEarthquakes({ forceRefresh: true }).catch(() => null),
          location
            ? getWarningsForLocation(location, { forceRefresh: true }).catch(() => null)
            : Promise.resolve(null),
        ]);

        const effectiveQuakes = nextQuakes ?? latestContextRef.current.quakes;
        const effectiveWarnings = nextWarnings?.warnings ?? latestContextRef.current.warnings;

        if (nextQuakes) {
          setQuakes(nextQuakes);
        }
        if (nextWarnings) {
          setWarnings(nextWarnings.warnings);
          setWarningsUpdatedAt(nextWarnings.updatedAt);
        }

        const checkedAt = Date.now();
        setLastAlertCheckAt(checkedAt);
        refreshMinuteClock();

        if (nextQuakes || nextWarnings) {
          const evaluated = evaluateEmergencyAlerts({
            quakes: effectiveQuakes,
            warnings: effectiveWarnings,
            location,
            preferences: prefs,
            nowMs: checkedAt,
          });
          notifyIncomingAlerts(evaluated, source);
        }
      } finally {
        if (source === "manual") {
          setCheckingAlerts(false);
        }
      }
    },
    [notifyIncomingAlerts],
  );

  useEffect(() => {
    if (isOffline) return;

    const intervalId = window.setInterval(() => {
      void checkEmergencyUpdates("poll");
    }, ALERT_POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      const lastCheck = latestContextRef.current.lastCheckAt ?? 0;
      if (Date.now() - lastCheck >= VISIBILITY_POLL_COOLDOWN_MS) {
        void checkEmergencyUpdates("poll");
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isOffline, checkEmergencyUpdates]);

  useEffect(() => {
    if (!searchOpen) return;
    preloadVillages();
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    let cancelled = false;
    const handle = window.setTimeout(async () => {
      const trimmed = query.trim();
      if (trimmed.length < 2) {
        if (!cancelled) setResults([]);
        return;
      }
      if (!cancelled) setSearching(true);
      try {
        const matches = await searchVillages(trimmed, 10);
        if (!cancelled) {
          setResults(matches);
        }
      } catch {
        if (!cancelled) {
          setResults([]);
        }
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [query, searchOpen]);

  useEffect(() => {
    const node = timelineRef.current?.querySelector("[data-current='true']");
    node?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [forecast?.current.datetime]);

  const active = selected ?? forecast?.current ?? null;
  const gradient = active
    ? themeGradient(active.weather, active.localDatetime)
    : "from-[#1d6fb8] via-[#4aa3dc] to-[#f6d48a]";
  const skyScene = useMemo(() => getSkyScene(active), [active]);

  useEffect(() => {
    const color = skyScene.colors.from;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      document.head.appendChild(meta);
    }
    meta.content = color;
  }, [skyScene.colors.from]);

  const daySlots = useMemo(
    () => selectedDay?.slots ?? forecast?.slots ?? [],
    [selectedDay?.slots, forecast?.slots],
  );
  const comparisonMap = useMemo(
    () => buildComparisonMap(forecast?.slots ?? [], externalForecast),
    [forecast?.slots, externalForecast],
  );
  const activeComparison = active ? comparisonMap.get(active.datetime) ?? null : null;
  const hasTimelineDisagreement = useMemo(
    () => daySlots.some((slot) => comparisonMap.get(slot.datetime)?.level === "disagree"),
    [daySlots, comparisonMap],
  );
  const summary = forecast && active ? buildSummary(forecast.slots, active) : "";
  const recommendations =
    forecast && active ? buildRecommendations(active, forecast.slots, comparisonMap) : [];
  const rangeSlots = selectedDay?.slots ?? forecast?.days[0]?.slots ?? [];
  const rangeTemps = rangeSlots.map((slot) => slot.temperature);
  const weekTemps = forecast?.slots.map((slot) => slot.temperature) ?? [];
  const weekMin = weekTemps.length ? Math.min(...weekTemps) : 0;
  const weekMax = weekTemps.length ? Math.max(...weekTemps) : 1;

  const locationLabel = useMemo(() => {
    if (!forecast) return "Memuat lokasi";
    return `${forecast.location.desa}, ${forecast.location.kotkab}`;
  }, [forecast]);

  const analysisRelative = forecast?.analysisDate
    ? formatRelativeTime(forecast.analysisDate, nowMs)
    : null;

  const activeAlerts = useMemo(() => {
    const evaluated =
      nowMs === null
        ? []
        : evaluateEmergencyAlerts({
            quakes,
            warnings,
            location: forecast?.location ?? null,
            preferences: alertPrefs,
            nowMs,
          });
    return simulatedAlert ? [simulatedAlert, ...evaluated] : evaluated;
  }, [quakes, warnings, forecast?.location, alertPrefs, nowMs, simulatedAlert]);

  const hasCriticalAlert = activeAlerts.some((alert) => alert.severity === "critical");
  const hasAnyAlert = activeAlerts.length > 0;
  const browserAlertsActive =
    notificationStatus === "granted" && alertPrefs.browserNotifications;

  const recentQuakes = useMemo(() => {
    if (!quakes) return [];
    const latestId = quakes.latest?.id ?? null;
    const seen = new Set<string>(latestId ? [latestId] : []);
    const list: Earthquake[] = [];
    for (const quake of [...quakes.m5, ...quakes.felt]) {
      const dedupeKey = quake.datetime ? `${quake.datetime}|${quake.magnitude}` : quake.id;
      if (seen.has(quake.id) || seen.has(dedupeKey)) continue;
      if (
        quakes.latest &&
        quake.datetime &&
        quake.datetime === quakes.latest.datetime &&
        quake.magnitude === quakes.latest.magnitude
      ) {
        continue;
      }
      seen.add(quake.id);
      seen.add(dedupeKey);
      list.push(quake);
    }
    return list
      .sort((a, b) => (Date.parse(b.datetime) || 0) - (Date.parse(a.datetime) || 0))
      .slice(0, 3);
  }, [quakes]);

  function handleSimulateAlert(kind: EmergencyAlertKind) {
    const simulated = createSimulatedAlert(kind, forecast?.location ?? null);
    setSimulatedAlert(simulated);
    notifyIncomingAlerts([simulated], "simulation");
  }

  function openBmkgInfo() {
    refreshMinuteClock();
    setRefreshError(null);
    setInfoOpen(true);
  }

  async function refreshAll() {
    const targetAdm4 = isAdm4(adm4) ? adm4 : DEFAULT_ADM4;
    setRefreshing(true);
    setRefreshError(null);
    try {
      const [nextForecast, nextQuakes] = await Promise.all([
        getForecast(targetAdm4, { forceRefresh: true }),
        getEarthquakes({ forceRefresh: true }).catch(() => null),
      ]);
      setForecast(nextForecast);
      setSelected((prev) =>
        prev
          ? (nextForecast.slots.find((slot) => slot.datetime === prev.datetime) ??
            nextForecast.current)
          : nextForecast.current,
      );
      setSelectedDay((prev) =>
        prev ? (nextForecast.days.find((day) => day.date === prev.date) ?? null) : null,
      );
      if (nextQuakes) {
        setQuakes(nextQuakes);
      }
      const [nextWarnings, nextExternal] = await Promise.all([
        getWarningsForLocation(nextForecast.location, {
          forceRefresh: true,
        }).catch(() => null),
        nextForecast.location.lat !== 0 || nextForecast.location.lon !== 0
          ? getOpenMeteoForecast(
              nextForecast.location.lat,
              nextForecast.location.lon,
              nextForecast.location.timezone,
              { forceRefresh: true },
            ).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (nextWarnings) {
        setWarnings(nextWarnings.warnings);
        setWarningsUpdatedAt(nextWarnings.updatedAt);
      }
      if (nextExternal) {
        setExternalForecast(nextExternal);
        setExternalError(null);
      }
      const checkedAt = Date.now();
      setLastAlertCheckAt(checkedAt);
      refreshMinuteClock();

      if (nextQuakes || nextWarnings) {
        const evaluated = evaluateEmergencyAlerts({
          quakes: nextQuakes ?? latestContextRef.current.quakes,
          warnings: nextWarnings?.warnings ?? latestContextRef.current.warnings,
          location: nextForecast.location,
          preferences: latestContextRef.current.prefs,
          nowMs: checkedAt,
        });
        notifyIncomingAlerts(evaluated, "manual");
      }
    } catch {
      setRefreshError("Gagal memeriksa pembaruan dari BMKG. Coba lagi sesaat lagi.");
    } finally {
      setRefreshing(false);
    }
  }

  function chooseVillage(village: Village) {
    storeAdm4(village.adm4);
    setPickedAdm4(village.adm4);
    setSearchOpen(false);
    setQuery("");
    setLocationNote(null);
  }

  function locateMe() {
    if (!navigator.geolocation) {
      setLocationNote("Peramban ini tidak mendukung lokasi.");
      return;
    }
    setLocating(true);
    setLocationNote(null);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const payload = await nearestVillage(position.coords.latitude, position.coords.longitude);
          if (!payload) {
            throw new Error("Lokasi ini di luar jangkauan kelurahan Indonesia.");
          }
          storeAdm4(payload.village.adm4);
          setPickedAdm4(payload.village.adm4);
          setLocationNote(
            `Lokasi dicocokkan ke ${payload.village.desa}, sekitar ${payload.distanceKm} km dari titik GPS.`,
          );
          setSearchOpen(false);
        } catch (err) {
          setLocationNote(err instanceof Error ? err.message : "Lokasi tidak dikenali");
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setLocationNote("Izin lokasi ditolak. Cari kelurahan secara manual.");
      },
      { enableHighAccuracy: false, timeout: 10000 },
    );
  }

  return (
    <div className={cn("relative min-h-dvh overflow-x-clip bg-linear-to-b text-white", gradient)}>
      <WeatherBackdrop scene={skyScene} />
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6">
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <LangitLogo className="size-5 shrink-0" />
              <p className="text-sm font-medium tracking-[0.18em] text-white/70">LANGIT</p>
            </div>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="mt-1 flex max-w-full items-center gap-2 text-left"
            >
              <MapPin className="size-4 shrink-0" />
              <span className="truncate text-lg font-medium">{locationLabel}</span>
            </button>
            {forecast ? (
              <p className="mt-1 truncate text-sm text-white/70">
                {forecast.location.kecamatan}, {forecast.location.provinsi}
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 gap-2">
            <PwaInstallButton />
            <Button
              variant="secondary"
              size="icon-lg"
              className="relative rounded-full bg-white/15 text-white hover:bg-white/25"
              onClick={() => setAlertSheetOpen(true)}
              aria-label="Pengaturan dan peringatan darurat"
              title="Pengaturan dan peringatan darurat"
            >
              {hasAnyAlert || browserAlertsActive ? <BellRing /> : <Bell />}
              {hasCriticalAlert ? (
                <span
                  aria-hidden
                  className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-red-500 ring-2 ring-white/80 motion-safe:animate-pulse"
                />
              ) : hasAnyAlert ? (
                <span
                  aria-hidden
                  className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-amber-300 ring-2 ring-slate-900/30"
                />
              ) : browserAlertsActive ? (
                <span
                  aria-hidden
                  className="absolute top-1.5 right-1.5 size-2 rounded-full bg-emerald-300 ring-2 ring-slate-900/30"
                />
              ) : null}
            </Button>
            <Button
              variant="secondary"
              size="icon-lg"
              className="rounded-full bg-white/15 text-white hover:bg-white/25"
              onClick={openBmkgInfo}
              aria-label="Info pembaruan data BMKG"
              title="Info pembaruan data BMKG"
            >
              <Info />
            </Button>
            <Button
              variant="secondary"
              size="icon-lg"
              className="rounded-full bg-white/15 text-white hover:bg-white/25"
              onClick={locateMe}
              aria-label="Gunakan lokasi saya"
            >
              <LocateFixed />
            </Button>
            <Button
              variant="secondary"
              size="icon-lg"
              className="rounded-full bg-white/15 text-white hover:bg-white/25"
              onClick={() => setSearchOpen(true)}
              aria-label="Cari lokasi"
            >
              <Search />
            </Button>
          </div>
        </header>

        {isOffline ? (
          <p role="status" className="mt-3 text-sm text-white/80">
            Mode luring — menampilkan data terakhir yang tersimpan jika tersedia.
          </p>
        ) : null}
        {locationNote ? <p className="mt-3 text-sm text-white/80">{locationNote}</p> : null}

        <EmergencyAlertBanner
          alerts={activeAlerts}
          nowMs={nowMs}
          onSelectAlert={(alert) => setDetailAlert(alert)}
          onDismissSimulated={() => {
            setSimulatedAlert(null);
            setDetailAlert((prev) => (prev?.isSimulated ? null : prev));
          }}
        />

        <main className="mt-8 flex flex-1 flex-col">
          {loading ? (
            <div className="space-y-4">
              <Skeleton className="h-28 w-48 bg-white/20" />
              <Skeleton className="h-6 w-72 bg-white/15" />
              <Skeleton className="h-36 w-full bg-white/15" />
            </div>
          ) : error ? (
            <div className="rounded-3xl bg-black/20 p-6 backdrop-blur">
              <p className="text-lg font-medium">Cuaca belum bisa ditampilkan</p>
              <p className="mt-2 text-white/75">{error}</p>
              <Button className="mt-4" onClick={() => setReloadKey((value) => value + 1)}>
                Coba lagi
              </Button>
            </div>
          ) : forecast && active ? (
            <>
              <section className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <div className="flex items-start gap-4">
                    <WeatherIcon
                      code={active.weather}
                      localDatetime={active.localDatetime}
                      className="mt-3 size-14 text-white"
                      animate
                    />
                    <p className="text-[7.5rem] leading-none font-extralight tracking-tight sm:text-[9rem]">
                      {Math.round(active.temperature)}°
                    </p>
                  </div>
                  <p className="mt-3 text-2xl font-medium">{active.weatherDesc}</p>
                  <p className="mt-2 max-w-xl text-base text-white/80">{summary}</p>
                  {activeComparison ? (
                    <p className="mt-1.5 text-sm text-white/80 tabular-nums">
                      Terasa {Math.round(activeComparison.external.apparentTemperature)}°
                      {activeComparison.external.precipitationProbability !== null
                        ? ` · Peluang hujan ${activeComparison.external.precipitationProbability}%`
                        : ""}
                      {activeComparison.external.uvIndex !== null &&
                      activeComparison.external.uvIndex >= 1 &&
                      Number(active.localDatetime.slice(11, 13)) >= 6 &&
                      Number(active.localDatetime.slice(11, 13)) < 18
                        ? ` · Indeks UV ${Math.round(activeComparison.external.uvIndex)}`
                        : ""}
                    </p>
                  ) : null}
                  <p className="mt-2 text-sm text-white/65">
                    Prakiraan BMKG untuk {formatDayTime(active.localDatetime, forecast.location.timezone)}. Bukan pengamatan stasiun.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={openBmkgInfo}
                      className="inline-flex max-w-full items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 text-left text-xs leading-snug text-white/85 backdrop-blur transition hover:bg-white/20 sm:rounded-full sm:py-1.5"
                    >
                      {forecast.analysisDate ? (
                        <>
                          <Clock3 className="size-3.5 shrink-0 text-white/75" aria-hidden />
                          <span className="min-w-0">
                            Diperbarui BMKG{" "}
                            <strong className="font-medium text-white">
                              {formatBmkgDateTime(forecast.analysisDate, forecast.location.timezone)}{" "}
                              {zoneLabel(forecast.location.timezone)}
                            </strong>
                            {analysisRelative ? ` (${analysisRelative})` : ""}
                            <span aria-hidden className="mx-1.5 text-white/50">
                              ·
                            </span>
                            <span className="inline-flex items-center gap-1 font-medium text-white">
                              Info
                              <Info className="size-3.5 shrink-0" aria-hidden />
                            </span>
                          </span>
                        </>
                      ) : (
                        <>
                          <Info className="size-3.5 shrink-0 text-white/75" aria-hidden />
                          <span>Data Terbuka BMKG · Info pembaruan</span>
                        </>
                      )}
                    </button>

                    {activeComparison ? (
                      <button
                        type="button"
                        onClick={() => setComparisonSheetOpen(true)}
                        className={cn(
                          "inline-flex max-w-full items-center gap-1.5 rounded-2xl border px-3.5 py-2 text-left text-xs leading-snug backdrop-blur transition sm:rounded-full sm:py-1.5",
                          activeComparison.level === "disagree"
                            ? "border-amber-300/45 bg-amber-400/20 text-amber-50 hover:bg-amber-400/30"
                            : activeComparison.level === "slight_diff"
                              ? "border-sky-200/35 bg-sky-300/15 text-white hover:bg-sky-300/25"
                              : "border-emerald-300/30 bg-emerald-400/15 text-emerald-50 hover:bg-emerald-400/25",
                        )}
                      >
                        {activeComparison.level === "disagree" ? (
                          <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
                        ) : activeComparison.level === "slight_diff" ? (
                          <Scale className="size-3.5 shrink-0" aria-hidden />
                        ) : (
                          <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
                        )}
                        <span className="font-medium">{activeComparison.pillLabel}</span>
                        {comparisonMode === "compact" ? (
                          <>
                            <span aria-hidden className="text-white/50">
                              ·
                            </span>
                            <span className="underline underline-offset-2">Bandingkan</span>
                          </>
                        ) : null}
                      </button>
                    ) : null}
                  </div>
                </div>
                <div className="rounded-3xl bg-white/10 px-4 py-3 text-sm backdrop-blur">
                  <p>Tertinggi {Math.round(Math.max(...rangeTemps))}°</p>
                  <p>Terendah {Math.round(Math.min(...rangeTemps))}°</p>
                </div>
              </section>

              <section className="mt-8">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h2 className="text-sm font-medium tracking-wide text-white/75">PRAKIRAAN 3 JAM</h2>
                    {comparisonMode === "inline" && hasTimelineDisagreement ? (
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-white/70">
                        <span className="size-1.5 rounded-full bg-amber-300" aria-hidden />
                        berbeda dengan Open-Meteo
                      </span>
                    ) : null}
                  </div>
                  {selectedDay ? (
                    <button
                      type="button"
                      className="text-sm text-white/80 underline-offset-4 hover:underline"
                      onClick={() => {
                        setSelectedDay(null);
                        setSelected(forecast.current);
                      }}
                    >
                      Kembali ke semua slot
                    </button>
                  ) : null}
                </div>
                <div
                  ref={timelineRef}
                  className="flex gap-2 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {daySlots.map((slot) => {
                    const isActive = slot.datetime === active.datetime;
                    const isCurrent = slot.datetime === forecast.current.datetime;
                    const slotComp =
                      comparisonMode === "inline" ? comparisonMap.get(slot.datetime) : undefined;
                    const slotProb = slotComp?.external.precipitationProbability ?? null;
                    const showInlineRow = comparisonMode === "inline" && comparisonMap.size > 0;
                    return (
                      <button
                        key={slot.datetime}
                        type="button"
                        data-current={isCurrent}
                        onClick={() => setSelected(slot)}
                        className={cn(
                          "flex min-w-[4.6rem] flex-col items-center rounded-2xl px-3 py-3 text-sm transition",
                          isActive ? "bg-white text-slate-900" : "bg-white/10 text-white hover:bg-white/20",
                        )}
                      >
                        <span>{isCurrent ? "Kini" : formatHour(slot.localDatetime)}</span>
                        <WeatherIcon
                          code={slot.weather}
                          localDatetime={slot.localDatetime}
                          className="my-2 size-6"
                        />
                        <span className="text-base font-medium">{Math.round(slot.temperature)}°</span>
                        <span className={cn("mt-1 text-[11px]", isActive ? "text-slate-500" : "text-white/65")}>
                          {Math.round(slot.windSpeed)} km/j
                        </span>
                        {showInlineRow ? (
                          <span
                            className={cn(
                              "mt-1 inline-flex h-4 items-center gap-1 text-[10px] font-medium tabular-nums",
                              isActive ? "text-slate-600" : "text-white/75",
                            )}
                          >
                            {slotComp?.level === "disagree" ? (
                              <>
                                <span
                                  className={cn(
                                    "size-1.5 rounded-full",
                                    isActive ? "bg-amber-500" : "bg-amber-300",
                                  )}
                                  aria-hidden
                                />
                                <span>
                                  {slotProb !== null && slotProb >= 20 ? `${slotProb}%` : "Beda"}
                                </span>
                              </>
                            ) : slotProb !== null && slotProb >= 30 ? (
                              <>
                                <Droplets className="size-2.5" aria-hidden />
                                <span>{slotProb}%</span>
                              </>
                            ) : (
                              <span aria-hidden>&nbsp;</span>
                            )}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </section>

              <RecommendationPanel
                items={recommendations}
                context={
                  active.datetime === forecast.current.datetime
                    ? activeComparison
                      ? "Untuk slot terdekat · BMKG + Open-Meteo"
                      : "Untuk slot terdekat · dari BMKG"
                    : activeComparison
                      ? `Untuk pukul ${formatHour(active.localDatetime)} · BMKG + Open-Meteo`
                      : `Untuk pukul ${formatHour(active.localDatetime)} · dari BMKG`
                }
                onOpenComparison={
                  activeComparison ? () => setComparisonSheetOpen(true) : undefined
                }
              />

              {comparisonMode === "inline" ? (
                <ComparisonCard
                  comparison={activeComparison}
                  loading={externalLoading}
                  error={externalError}
                  onRetry={() => setExternalReloadKey((value) => value + 1)}
                  onOpenSheet={() => setComparisonSheetOpen(true)}
                  onSwitchCompact={() => setComparisonDisplayMode("compact")}
                />
              ) : null}

              <section className="mt-6 rounded-3xl bg-white/10 p-4 backdrop-blur">
                <h2 className="text-sm font-medium tracking-wide text-white/75">3 HARI KE DEPAN</h2>
                <div className="mt-2 divide-y divide-white/10">
                  {forecast.days.map((day) => (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() => {
                        setSelectedDay(day);
                        setSelected(day.slots[0]);
                      }}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-2xl px-2 py-3 text-left",
                        selectedDay?.date === day.date ? "bg-white/15" : "hover:bg-white/10",
                      )}
                    >
                      <span className="w-[7.5rem] shrink-0 capitalize sm:w-36">{day.label}</span>
                      <WeatherIcon code={day.weather} localDatetime={day.slots[0].localDatetime} className="size-5" />
                      <span className="min-w-0 flex-1 text-sm text-white/80">{day.weatherDesc}</span>
                      <span className="w-8 text-right text-sm text-white/60">{Math.round(day.minTemp)}°</span>
                      <span className="relative mx-1 hidden h-1.5 w-16 rounded-full bg-white/20 sm:block">
                        <span
                          className="absolute h-1.5 rounded-full bg-white/85"
                          style={{
                            left: `${((day.minTemp - weekMin) / Math.max(weekMax - weekMin, 1)) * 100}%`,
                            width: `${Math.max(((day.maxTemp - day.minTemp) / Math.max(weekMax - weekMin, 1)) * 100, 12)}%`,
                          }}
                        />
                      </span>
                      <span className="w-8 text-right">{Math.round(day.maxTemp)}°</span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <DetailCard icon={<Droplets className="size-4" />} label="Kelembapan" value={`${active.humidity}%`} />
                <DetailCard
                  icon={<Wind className="size-4" />}
                  label="Angin"
                  value={`${active.windSpeed} km/j`}
                  hint={`dari ${active.windFrom} ke ${active.windTo}`}
                />
                <DetailCard icon={<Cloud className="size-4" />} label="Tutupan awan" value={`${active.cloudCover}%`} />
                <DetailCard
                  icon={<Eye className="size-4" />}
                  label="Jarak pandang"
                  value={active.visibility ?? "Tidak tersedia"}
                />
              </section>
            </>
          ) : null}

          {quakes?.latest ? (
            <section className="mt-4 rounded-3xl bg-black/20 p-4 backdrop-blur">
              <button
                type="button"
                onClick={() =>
                  setDetailAlert(earthquakeToAlert(quakes.latest!, forecast?.location ?? null))
                }
                className="group w-full rounded-2xl text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Activity className="size-4 text-white/75" aria-hidden />
                    <h2 className="text-sm font-medium tracking-wide text-white/75">
                      GEMPA TERBARU BMKG
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {quakes.latest.tsunamiPotential ? (
                      <Badge className="bg-red-600 text-white">Berpotensi Tsunami</Badge>
                    ) : null}
                    <Badge variant="secondary" className="bg-white/15 text-white">
                      M {quakes.latest.magnitude}
                    </Badge>
                  </div>
                </div>
                <p className="mt-2 text-base font-medium">{quakes.latest.region}</p>
                <p className="mt-1 text-sm text-white/70">
                  {quakes.latest.dateLabel}, {quakes.latest.timeLabel} · Kedalaman{" "}
                  {quakes.latest.depth}
                  {(() => {
                    const dist = formatDistanceLabel(
                      quakeDistanceKm(quakes.latest, forecast?.location ?? null),
                    );
                    return dist && forecast ? ` · ±${dist} dari ${forecast.location.desa}` : "";
                  })()}
                </p>
                {quakes.latest.potential ? (
                  <p
                    className={cn(
                      "mt-1 text-sm",
                      quakes.latest.tsunamiPotential
                        ? "font-medium text-red-200"
                        : "text-white/75",
                    )}
                  >
                    {quakes.latest.potential}
                  </p>
                ) : null}
                {quakes.latest.felt ? (
                  <p className="mt-1 text-sm text-white/70">Dirasakan: {quakes.latest.felt}</p>
                ) : null}
                <span className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-white/85 underline-offset-4 group-hover:text-white group-hover:underline">
                  Lihat detail &amp; peta guncangan
                  <ChevronRight className="size-3.5" aria-hidden />
                </span>
              </button>

              {recentQuakes.length > 0 ? (
                <div className="mt-3 border-t border-white/10 pt-3">
                  <p className="mb-2 text-[11px] font-medium tracking-wide text-white/60">
                    GEMPA M 5,0+ &amp; DIRASAKAN LAINNYA
                  </p>
                  <div className="divide-y divide-white/10">
                    {recentQuakes.map((quake) => {
                      const dist = formatDistanceLabel(
                        quakeDistanceKm(quake, forecast?.location ?? null),
                      );
                      return (
                        <button
                          key={quake.id}
                          type="button"
                          onClick={() =>
                            setDetailAlert(earthquakeToAlert(quake, forecast?.location ?? null))
                          }
                          className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-white/10"
                        >
                          <Badge
                            variant="secondary"
                            className={cn(
                              "shrink-0 tabular-nums",
                              quake.tsunamiPotential
                                ? "bg-red-600 text-white"
                                : "bg-white/15 text-white",
                            )}
                          >
                            M {quake.magnitude}
                          </Badge>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm text-white">{quake.region}</p>
                            <p className="truncate text-xs text-white/65">
                              {quake.dateLabel}, {quake.timeLabel}
                              {dist ? ` · ±${dist}` : ""}
                            </p>
                          </div>
                          <ChevronRight className="size-4 shrink-0 text-white/55" aria-hidden />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}
          <PwaInstallCard />
        </main>

        <footer className="mt-8 text-sm text-white/70">
          <p>
            Sumber utama:{" "}
            <a className="underline underline-offset-4" href="https://www.bmkg.go.id/data/prakiraan-cuaca" target="_blank" rel="noreferrer">
              BMKG
            </a>
            . Pembanding global:{" "}
            <a className="underline underline-offset-4" href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Open-Meteo
            </a>{" "}
            (CC BY 4.0).{" "}
            <button
              type="button"
              onClick={() => setComparisonSheetOpen(true)}
              className="underline underline-offset-4 transition hover:text-white"
            >
              Pembanding prakiraan
            </button>
          </p>
          {forecast?.analysisDate ? (
            <p className="mt-1">
              Prakiraan terakhir diperbarui BMKG{" "}
              {formatBmkgDateTime(forecast.analysisDate, forecast.location.timezone)}{" "}
              {zoneLabel(forecast.location.timezone)} (diperbarui 2 kali sehari).{" "}
              <button
                type="button"
                onClick={openBmkgInfo}
                className="underline underline-offset-4 transition hover:text-white"
              >
                Info pembaruan
              </button>
            </p>
          ) : (
            <p className="mt-1">
              <button
                type="button"
                onClick={openBmkgInfo}
                className="underline underline-offset-4 transition hover:text-white"
              >
                Info pembaruan data BMKG
              </button>
            </p>
          )}
          <p className="mt-3 border-t border-white/15 pt-3 text-white/75">
            Dibuat oleh <span className="font-medium text-white">Fauzan Alfi</span> ·{" "}
            <a
              className="underline underline-offset-4 transition hover:text-white"
              href="https://www.threads.com/@fauzanalfi"
              target="_blank"
              rel="noopener noreferrer"
            >
              Threads (@fauzanalfi)
            </a>
          </p>
        </footer>
      </div>

      <PwaInstallSheet />

      <ComparisonSheet
        open={comparisonSheetOpen}
        onOpenChange={setComparisonSheetOpen}
        forecast={forecast}
        activeSlot={active}
        externalForecast={externalForecast}
        comparisonMap={comparisonMap}
        loading={externalLoading}
        error={externalError}
        mode={comparisonMode}
        onChangeMode={setComparisonDisplayMode}
        onSelectSlot={(day, slot) => {
          setSelectedDay(day);
          setSelected(slot);
        }}
        onRetry={() => setExternalReloadKey((value) => value + 1)}
      />

      <EmergencyAlertSheet
        open={alertSheetOpen}
        onOpenChange={setAlertSheetOpen}
        alerts={activeAlerts}
        locationLabel={locationLabel}
        timeZone={forecast?.location.timezone ?? "Asia/Jakarta"}
        nowMs={nowMs}
        lastCheckedAt={lastAlertCheckAt}
        checking={checkingAlerts}
        isOffline={isOffline}
        onCheckNow={() => void checkEmergencyUpdates("manual")}
        onSelectAlert={(alert) => setDetailAlert(alert)}
        onSimulateAlert={handleSimulateAlert}
      />

      <EmergencyAlertDialog
        alert={detailAlert}
        open={detailAlert !== null}
        onOpenChange={(open) => {
          if (!open) setDetailAlert(null);
        }}
        timeZone={forecast?.location.timezone ?? "Asia/Jakarta"}
        nowMs={nowMs}
      />

      <BmkgInfoDialog
        open={infoOpen}
        onOpenChange={setInfoOpen}
        forecast={forecast}
        externalForecast={externalForecast}
        comparisonMode={comparisonMode}
        onChangeComparisonMode={setComparisonDisplayMode}
        warningsCount={warnings.length}
        warningsUpdatedAt={warningsUpdatedAt}
        latestEarthquake={quakes?.latest ?? null}
        nowMs={nowMs}
        refreshing={refreshing}
        refreshError={refreshError}
        onRefresh={() => void refreshAll()}
      />

      <Sheet open={searchOpen} onOpenChange={setSearchOpen}>
        <SheetContent
          side="bottom"
          className="mx-auto max-h-[85dvh] max-w-lg rounded-t-3xl sm:bottom-6 sm:rounded-3xl"
        >
          <SheetHeader>
            <SheetTitle>Cari lokasi</SheetTitle>
            <SheetDescription>
              Prakiraan BMKG tersedia sampai tingkat kelurahan atau desa.
            </SheetDescription>
          </SheetHeader>
          <div className="space-y-4 px-4 pb-6">
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari kelurahan, kecamatan, atau kota"
              autoFocus
            />
            <Button variant="outline" className="w-full" onClick={locateMe} disabled={locating}>
              <LocateFixed />
              {locating ? "Mencari lokasi..." : "Gunakan lokasi saya"}
            </Button>
            <div className="flex flex-wrap gap-2">
              {FEATURED_VILLAGES.map((village) => (
                <Button key={village.adm4} variant="secondary" size="sm" onClick={() => chooseVillage(village)}>
                  {village.kotkab.replace("Kota Administrasi ", "").replace("Kota ", "")}
                </Button>
              ))}
            </div>
            <div className="max-h-72 overflow-y-auto">
              {query.trim().length < 2 ? (
                <p className="text-sm text-muted-foreground">Ketik minimal 2 huruf untuk mencari.</p>
              ) : searching ? (
                <p className="text-sm text-muted-foreground">Mencari...</p>
              ) : results.length === 0 ? (
                <p className="text-sm text-muted-foreground">Tidak ada kelurahan yang cocok.</p>
              ) : (
                <ul className="divide-y">
                  {results.map((village) => (
                    <li key={village.adm4}>
                      <button
                        type="button"
                        className="flex w-full flex-col py-3 text-left"
                        onClick={() => chooseVillage(village)}
                      >
                        <span className="font-medium">{village.desa}</span>
                        <span className="text-sm text-muted-foreground">
                          {village.kecamatan}, {village.kotkab}, {village.provinsi}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function DetailCard({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-3xl bg-white/10 p-4 backdrop-blur">
      <div className="flex items-center gap-2 text-sm text-white/70">
        {icon}
        {label}
      </div>
      <p className="mt-3 text-xl font-medium">{value}</p>
      {hint ? <p className="mt-1 text-sm text-white/65">{hint}</p> : null}
    </div>
  );
}
