"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  CloudLightning,
  Crosshair,
  Globe2,
  Maximize2,
  Pause,
  Play,
  Radar,
  RefreshCw,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { WeatherMapCanvas } from "@/components/weather-map-canvas";
import { getActiveNationalWarnings } from "@/lib/bmkg";
import { formatClockTime, zoneLabel } from "@/lib/bmkg-time";
import { getRainViewerFrames, type RadarMapsData } from "@/lib/radar";
import type { SavedLocation } from "@/lib/saved-locations";
import type {
  Earthquake,
  EarthquakesResponse,
  Village,
  WeatherWarning,
} from "@/lib/types";
import { cn } from "@/lib/utils";

type WeatherMapSectionProps = {
  location: (Village & { timezone: string }) | null;
  savedLocations: SavedLocation[];
  localWarnings: WeatherWarning[];
  quakes: EarthquakesResponse | null;
  onSelectQuake: (quake: Earthquake) => void;
  onSelectWarning: (warning: WeatherWarning) => void;
};

const INDONESIA_CENTER: [number, number] = [-2.5, 118];

export function WeatherMapSection({
  location,
  savedLocations,
  localWarnings,
  quakes,
  onSelectQuake,
  onSelectWarning,
}: WeatherMapSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const [activated, setActivated] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const [radarData, setRadarData] = useState<RadarMapsData | null>(null);
  const [radarLoading, setRadarLoading] = useState(false);
  const [radarError, setRadarError] = useState<string | null>(null);
  const [frameIndex, setFrameIndex] = useState<number>(0);
  const [playing, setPlaying] = useState(false);

  const [nationalWarnings, setNationalWarnings] = useState<WeatherWarning[]>([]);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [showRadar, setShowRadar] = useState(true);
  const [showNowcast, setShowNowcast] = useState(true);
  const [showQuakes, setShowQuakes] = useState(true);
  const [focusRequest, setFocusRequest] = useState<{
    center: [number, number];
    zoom: number;
    nonce: number;
  } | null>(null);

  const priorityProvince = location?.provinsi ?? "";

  // Lazy-activate when scrolled into view so initial load stays fast.
  useEffect(() => {
    if (activated) return;
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setActivated(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [activated]);

  useEffect(() => {
    if (!activated) return;
    let cancelled = false;

    async function loadLayers() {
      setRadarLoading(true);
      setRadarError(null);
      try {
        const [radarRes, warnRes] = await Promise.allSettled([
          getRainViewerFrames({ forceRefresh: reloadNonce > 0 }),
          getActiveNationalWarnings({
            forceRefresh: reloadNonce > 0,
            priorityProvince,
            maxItems: 12,
          }),
        ]);

        if (cancelled) return;
        if (radarRes.status === "fulfilled") {
          setRadarData(radarRes.value);
          if (radarRes.value.frames.length > 0) {
            setFrameIndex(radarRes.value.frames.length - 1);
          }
        } else {
          setRadarError("Layer radar hujan belum dapat dimuat.");
        }

        if (warnRes.status === "fulfilled") {
          setNationalWarnings(warnRes.value.warnings);
        }
      } finally {
        if (!cancelled) setRadarLoading(false);
      }
    }

    void loadLayers();
    return () => {
      cancelled = true;
    };
  }, [activated, reloadNonce, priorityProvince]);

  const frames = radarData?.frames ?? [];
  const safeFrameIndex = frames.length > 0 ? Math.min(frameIndex, frames.length - 1) : 0;
  const activeFrame = frames[safeFrameIndex] ?? null;

  useEffect(() => {
    if (!playing || frames.length <= 1 || !showRadar) return;
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionQuery.matches) return;
    const id = window.setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % frames.length);
    }, 650);
    return () => window.clearInterval(id);
  }, [playing, frames.length, showRadar]);

  const mergedWarnings = useMemo(() => {
    const map = new Map<string, WeatherWarning>();
    for (const w of [...localWarnings, ...nationalWarnings]) {
      if (!map.has(w.id)) {
        map.set(w.id, w);
      }
    }
    return [...map.values()];
  }, [localWarnings, nationalWarnings]);

  const polygonCount = useMemo(
    () =>
      mergedWarnings.reduce(
        (sum, warning) => sum + (warning.polygons?.length ?? 0),
        0,
      ),
    [mergedWarnings],
  );

  const uniqueQuakes = useMemo(() => {
    if (!quakes) return [];
    const seen = new Set<string>();
    const list: Earthquake[] = [];
    const ordered = [
      ...(quakes.latest ? [quakes.latest] : []),
      ...quakes.m5,
      ...quakes.felt,
    ];
    for (const q of ordered) {
      if (q.lat === null || q.lon === null) continue;
      const key = q.datetime ? `${q.datetime}|${q.magnitude}` : q.id;
      if (seen.has(q.id) || seen.has(key)) continue;
      seen.add(q.id);
      seen.add(key);
      list.push(q);
    }
    return list;
  }, [quakes]);

  const timeZone = location?.timezone ?? "Asia/Jakarta";
  const frameTimeLabel = activeFrame
    ? `${formatClockTime(activeFrame.time * 1000, timeZone)} ${zoneLabel(timeZone)}`
    : "—";

  function handleFocusLocation() {
    if (!location) return;
    setFocusRequest({
      center: [location.lat, location.lon],
      zoom: 8,
      nonce: Date.now(),
    });
  }

  function handleFocusIndonesia() {
    setFocusRequest({
      center: INDONESIA_CENTER,
      zoom: 5,
      nonce: Date.now(),
    });
  }

  const controls = (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <LayerToggle
          active={showRadar}
          onClick={() => setShowRadar((v) => !v)}
          icon={<Radar className="size-3.5" aria-hidden />}
          label="Radar Hujan"
          dotColor="bg-sky-400"
        />
        <LayerToggle
          active={showNowcast}
          onClick={() => setShowNowcast((v) => !v)}
          icon={<CloudLightning className="size-3.5" aria-hidden />}
          label={`Nowcast${polygonCount > 0 ? ` (${polygonCount})` : ""}`}
          dotColor="bg-amber-400"
        />
        <LayerToggle
          active={showQuakes}
          onClick={() => setShowQuakes((v) => !v)}
          icon={<Activity className="size-3.5" aria-hidden />}
          label={`Gempa (${uniqueQuakes.length})`}
          dotColor="bg-red-400"
        />
      </div>

      {showRadar && frames.length > 0 ? (
        <div className="flex items-center gap-2.5 rounded-2xl bg-black/20 px-3 py-2">
          <button
            type="button"
            onClick={() => setPlaying((v) => !v)}
            aria-label={playing ? "Jeda animasi radar" : "Putar animasi radar"}
            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
          >
            {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5 translate-x-px" />}
          </button>
          <input
            type="range"
            min={0}
            max={Math.max(0, frames.length - 1)}
            value={safeFrameIndex}
            onChange={(event) => {
              setPlaying(false);
              setFrameIndex(Number(event.target.value));
            }}
            aria-label="Waktu frame radar hujan"
            className="h-1.5 min-w-0 flex-1 accent-sky-400"
          />
          <span className="shrink-0 text-[11px] font-medium tabular-nums text-white/85">
            {frameTimeLabel}
          </span>
        </div>
      ) : null}
    </div>
  );

  return (
    <section
      id="peta-radar"
      ref={sectionRef}
      className="mt-6 rounded-3xl bg-white/10 p-4 backdrop-blur"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-medium tracking-wide text-white/75">
            PETA RADAR, NOWCAST &amp; GEMPA
          </h2>
          <p className="mt-0.5 text-xs text-white/60">
            Pantau hujan 2 jam terakhir (RainViewer), poligon peringatan dini, dan episentrum gempa BMKG.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {activated ? (
            <>
              <button
                type="button"
                onClick={handleFocusLocation}
                disabled={!location}
                title="Pusatkan ke lokasi aktif"
                className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-white/25 disabled:opacity-50"
              >
                <Crosshair className="size-3.5" aria-hidden />
                <span className="hidden sm:inline">Lokasi saya</span>
              </button>
              <button
                type="button"
                onClick={handleFocusIndonesia}
                title="Lihat seluruh Indonesia"
                className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-white/25"
              >
                <Globe2 className="size-3.5" aria-hidden />
                <span className="hidden sm:inline">Indonesia</span>
              </button>
              <button
                type="button"
                onClick={() => setReloadNonce((v) => v + 1)}
                disabled={radarLoading}
                title="Muat ulang radar & nowcast"
                className="inline-flex items-center justify-center rounded-full bg-white/15 p-1.5 text-white transition hover:bg-white/25 disabled:opacity-50"
                aria-label="Muat ulang peta radar dan nowcast"
              >
                <RefreshCw className={cn("size-3.5", radarLoading && "animate-spin")} />
              </button>
              <button
                type="button"
                onClick={() => setExpanded(true)}
                title="Perbesar peta"
                className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-white/25"
              >
                <Maximize2 className="size-3.5" aria-hidden />
                <span className="hidden sm:inline">Perbesar</span>
              </button>
            </>
          ) : null}
        </div>
      </div>

      {!activated ? (
        <div className="mt-3 flex flex-col items-center justify-center gap-3 rounded-2xl border border-white/15 bg-black/20 px-4 py-12 text-center">
          <Radar className="size-7 text-white/75" aria-hidden />
          <p className="max-w-sm text-xs text-white/75">
            Peta radar hujan, poligon peringatan dini BMKG, dan titik episentrum gempa akan dimuat
            saat Anda menggulir ke bagian ini.
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="rounded-full bg-white/20 text-white hover:bg-white/30"
            onClick={() => setActivated(true)}
          >
            Muat peta sekarang
          </Button>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {controls}

          {radarError ? (
            <p className="rounded-xl bg-amber-400/15 px-3 py-2 text-xs text-amber-50">
              {radarError} Layer Nowcast dan Gempa BMKG tetap dapat digunakan.
            </p>
          ) : null}

          <WeatherMapCanvas
            location={location}
            savedLocations={savedLocations}
            radarHost={radarData?.host ?? ""}
            activeFrame={activeFrame}
            showRadar={showRadar}
            showNowcast={showNowcast}
            showQuakes={showQuakes}
            warnings={mergedWarnings}
            quakes={uniqueQuakes}
            focusRequest={focusRequest}
            onSelectQuake={onSelectQuake}
            onSelectWarning={onSelectWarning}
            className="h-72 w-full sm:h-96"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/65">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-full bg-sky-400" aria-hidden />
                Lokasi aktif
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-full bg-amber-400" aria-hidden />
                Poligon Nowcast
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-full bg-orange-400" aria-hidden />
                Gempa M 5+
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-full bg-red-500" aria-hidden />
                Potensi Tsunami
              </span>
            </div>
            <span>© Esri · RainViewer · BMKG</span>
          </div>
        </div>
      )}

      <Dialog open={expanded} onOpenChange={setExpanded}>
        <DialogContent
          showCloseButton={false}
          className="max-h-[92dvh] max-w-4xl overflow-y-auto rounded-3xl bg-slate-950 p-4 text-white ring-white/15 sm:max-w-4xl"
        >
          <DialogClose
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="absolute top-3 right-3 rounded-full text-white hover:bg-white/15 hover:text-white"
              />
            }
          >
            <X />
            <span className="sr-only">Tutup</span>
          </DialogClose>
          <DialogHeader className="pr-10">
            <DialogTitle className="text-white">Peta Radar, Nowcast &amp; Gempa</DialogTitle>
            <DialogDescription className="text-white/70">
              Ketuk poligon peringatan atau titik episentrum gempa untuk melihat rincian resmi BMKG.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {controls}
            {expanded ? (
              <WeatherMapCanvas
                location={location}
                savedLocations={savedLocations}
                radarHost={radarData?.host ?? ""}
                activeFrame={activeFrame}
                showRadar={showRadar}
                showNowcast={showNowcast}
                showQuakes={showQuakes}
                warnings={mergedWarnings}
                quakes={uniqueQuakes}
                focusRequest={focusRequest}
                onSelectQuake={(quake) => {
                  setExpanded(false);
                  onSelectQuake(quake);
                }}
                onSelectWarning={(warning) => {
                  setExpanded(false);
                  onSelectWarning(warning);
                }}
                className="h-[60dvh] min-h-80 w-full"
              />
            ) : null}
            <p className="text-right text-[11px] text-white/60">
              © Esri · RainViewer · Data Terbuka BMKG
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function LayerToggle({
  active,
  onClick,
  icon,
  label,
  dotColor,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  dotColor: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition",
        active
          ? "border-white/40 bg-white text-slate-900"
          : "border-white/15 bg-black/20 text-white/80 hover:bg-white/15",
      )}
    >
      <span className={cn("size-1.5 rounded-full", active ? dotColor : "bg-white/35")} aria-hidden />
      {icon}
      <span>{label}</span>
    </button>
  );
}
