"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type * as LeafletNS from "leaflet";
import { buildRainViewerTileUrl, type RadarFrame } from "@/lib/radar";
import type { SavedLocation } from "@/lib/saved-locations";
import type { Earthquake, Village, WeatherWarning } from "@/lib/types";
import { cn } from "@/lib/utils";

type MapFocusRequest = {
  center: [number, number];
  zoom: number;
  nonce: number;
} | null;

type WeatherMapCanvasProps = {
  location: Village | null;
  savedLocations: SavedLocation[];
  radarHost: string;
  activeFrame: RadarFrame | null;
  showRadar: boolean;
  showNowcast: boolean;
  showQuakes: boolean;
  warnings: WeatherWarning[];
  quakes: Earthquake[];
  focusRequest: MapFocusRequest;
  onSelectQuake: (quake: Earthquake) => void;
  onSelectWarning: (warning: WeatherWarning) => void;
  className?: string;
};

const INDONESIA_CENTER: [number, number] = [-2.5, 118];
const INDONESIA_ZOOM = 5;

function warningColor(warning: WeatherWarning): string {
  if (warning.severity === "Extreme" || warning.severity === "Severe") return "#ef4444";
  if (warning.severity === "Moderate") return "#f59e0b";
  return "#fbbf24";
}

function quakeStyle(quake: Earthquake): { color: string; radius: number } {
  const mag = quake.magnitudeValue ?? 4.5;
  const radius = Math.max(6, Math.min(18, (mag - 3) * 4));
  if (quake.tsunamiPotential) {
    return { color: "#ef4444", radius: Math.max(10, radius) };
  }
  if (mag >= 5) {
    return { color: "#f97316", radius };
  }
  return { color: "#facc15", radius };
}

function createPopupButton(label: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.style.cssText =
    "margin-top:8px;display:inline-flex;align-items:center;border-radius:9999px;background:#0f172a;color:#ffffff;padding:4px 10px;font-size:11px;font-weight:600;border:none;cursor:pointer;";
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    onClick();
  });
  return button;
}

export function WeatherMapCanvas({
  location,
  savedLocations,
  radarHost,
  activeFrame,
  showRadar,
  showNowcast,
  showQuakes,
  warnings,
  quakes,
  focusRequest,
  onSelectQuake,
  onSelectWarning,
  className,
}: WeatherMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletNS.Map | null>(null);
  const leafletRef = useRef<typeof LeafletNS | null>(null);
  const radarLayerRef = useRef<LeafletNS.TileLayer | null>(null);
  const nowcastGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const quakesGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const pinsGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const lastCenteredAdm4Ref = useRef<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const onSelectQuakeRef = useRef(onSelectQuake);
  const onSelectWarningRef = useRef(onSelectWarning);

  useEffect(() => {
    onSelectQuakeRef.current = onSelectQuake;
    onSelectWarningRef.current = onSelectWarning;
  }, [onSelectQuake, onSelectWarning]);

  // Initialize Leaflet map once on client via dynamic import.
  useEffect(() => {
    let cancelled = false;
    const element = containerRef.current;
    if (!element) return;

    async function init() {
      const L = await import("leaflet");
      if (cancelled || !containerRef.current) return;

      leafletRef.current = L;
      const startCenter: [number, number] = location
        ? [location.lat, location.lon]
        : INDONESIA_CENTER;
      const startZoom = location ? 8 : INDONESIA_ZOOM;

      const map = L.map(containerRef.current, {
        center: startCenter,
        zoom: startZoom,
        minZoom: 4,
        maxZoom: 16,
        attributionControl: false,
      });

      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
        {
          maxZoom: 16,
          maxNativeZoom: 16,
        },
      ).addTo(map);

      nowcastGroupRef.current = L.layerGroup().addTo(map);
      quakesGroupRef.current = L.layerGroup().addTo(map);
      pinsGroupRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;

      if (location) {
        lastCenteredAdm4Ref.current = location.adm4;
      }

      setMapReady(true);

      window.setTimeout(() => {
        if (!cancelled) map.invalidateSize();
      }, 150);
    }

    void init();

    return () => {
      cancelled = true;
      setMapReady(false);
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      leafletRef.current = null;
      radarLayerRef.current = null;
      nowcastGroupRef.current = null;
      quakesGroupRef.current = null;
      pinsGroupRef.current = null;
      lastCenteredAdm4Ref.current = null;
    };
    // Intentionally initialize once per canvas mount; subsequent updates run in separate effects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Center when map becomes ready or when active location changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || !location) return;
    if (lastCenteredAdm4Ref.current === location.adm4) return;
    lastCenteredAdm4Ref.current = location.adm4;
    map.setView([location.lat, location.lon], 8);
  }, [mapReady, location]);

  // Explicit zoom/focus buttons.
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || !focusRequest) return;
    map.flyTo(focusRequest.center, focusRequest.zoom, { duration: 0.6 });
  }, [mapReady, focusRequest]);

  // Radar tile layer updates.
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!mapReady || !map || !L) return;

    if (!showRadar || !activeFrame || !radarHost) {
      if (radarLayerRef.current) {
        map.removeLayer(radarLayerRef.current);
        radarLayerRef.current = null;
      }
      return;
    }

    const tileUrl = buildRainViewerTileUrl(radarHost, activeFrame.path);
    const nextLayer = L.tileLayer(tileUrl, {
      opacity: 0.65,
      tileSize: 256,
      maxNativeZoom: 7,
      maxZoom: 18,
      zIndex: 200,
    });
    nextLayer.addTo(map);

    if (radarLayerRef.current) {
      map.removeLayer(radarLayerRef.current);
    }
    radarLayerRef.current = nextLayer;
  }, [mapReady, showRadar, activeFrame, radarHost]);

  // Nowcast CAP polygon layer.
  useEffect(() => {
    const L = leafletRef.current;
    const group = nowcastGroupRef.current;
    if (!mapReady || !L || !group) return;

    group.clearLayers();
    if (!showNowcast) return;

    for (const warning of warnings) {
      if (!warning.polygons || warning.polygons.length === 0) continue;
      const color = warningColor(warning);

      for (const ring of warning.polygons) {
        if (ring.length < 3) continue;
        const polygon = L.polygon(ring, {
          color,
          fillColor: color,
          fillOpacity: 0.24,
          weight: 2,
        });

        const popup = document.createElement("div");
        popup.style.cssText = "min-width:180px;max-width:240px;font-family:system-ui,sans-serif;";
        const titleEl = document.createElement("p");
        titleEl.style.cssText = "margin:0;font-weight:700;font-size:12px;color:#0f172a;";
        titleEl.textContent = warning.headline;
        const metaEl = document.createElement("p");
        metaEl.style.cssText = "margin:4px 0 0;font-size:11px;color:#475569;";
        metaEl.textContent = warning.province;
        popup.appendChild(titleEl);
        popup.appendChild(metaEl);
        popup.appendChild(
          createPopupButton("Lihat detail", () => onSelectWarningRef.current(warning)),
        );

        polygon.bindPopup(popup);
        polygon.addTo(group);
      }
    }
  }, [mapReady, showNowcast, warnings]);

  // Earthquake epicenter markers.
  useEffect(() => {
    const L = leafletRef.current;
    const group = quakesGroupRef.current;
    if (!mapReady || !L || !group) return;

    group.clearLayers();
    if (!showQuakes) return;

    for (const quake of quakes) {
      if (quake.lat === null || quake.lon === null) continue;
      const style = quakeStyle(quake);
      const marker = L.circleMarker([quake.lat, quake.lon], {
        radius: style.radius,
        color: "#ffffff",
        weight: quake.tsunamiPotential ? 2.5 : 1.5,
        fillColor: style.color,
        fillOpacity: 0.82,
      });

      const popup = document.createElement("div");
      popup.style.cssText = "min-width:180px;max-width:240px;font-family:system-ui,sans-serif;";
      const titleEl = document.createElement("p");
      titleEl.style.cssText = "margin:0;font-weight:700;font-size:12px;color:#0f172a;";
      titleEl.textContent = `Gempa M ${quake.magnitude}${quake.tsunamiPotential ? " · Potensi Tsunami" : ""}`;
      const regionEl = document.createElement("p");
      regionEl.style.cssText = "margin:4px 0 0;font-size:11px;color:#334155;";
      regionEl.textContent = quake.region;
      const timeEl = document.createElement("p");
      timeEl.style.cssText = "margin:3px 0 0;font-size:11px;color:#64748b;";
      timeEl.textContent = `${quake.dateLabel}, ${quake.timeLabel} · ${quake.depth}`;
      popup.appendChild(titleEl);
      popup.appendChild(regionEl);
      popup.appendChild(timeEl);
      popup.appendChild(
        createPopupButton("Detail & shakemap", () => onSelectQuakeRef.current(quake)),
      );

      marker.bindPopup(popup);
      marker.addTo(group);
    }
  }, [mapReady, showQuakes, quakes]);

  // Active & saved location pins (using divIcon, never default marker PNGs).
  useEffect(() => {
    const L = leafletRef.current;
    const group = pinsGroupRef.current;
    if (!mapReady || !L || !group) return;

    group.clearLayers();

    for (const saved of savedLocations) {
      if (location && saved.adm4 === location.adm4) continue;
      const savedIcon = L.divIcon({
        className: "",
        html: '<span style="display:block;width:10px;height:10px;border-radius:9999px;background:#e2e8f0;border:2px solid #0f172a;box-shadow:0 0 0 2px rgba(255,255,255,0.4);"></span>',
        iconSize: [10, 10],
        iconAnchor: [5, 5],
      });
      L.marker([saved.lat, saved.lon], { icon: savedIcon })
        .bindTooltip(saved.label ? `${saved.label} · ${saved.desa}` : saved.desa, {
          direction: "top",
          offset: [0, -6],
        })
        .addTo(group);
    }

    if (location) {
      const activeIcon = L.divIcon({
        className: "",
        html: '<span style="display:block;width:14px;height:14px;border-radius:9999px;background:#38bdf8;border:2.5px solid #ffffff;box-shadow:0 0 0 6px rgba(56,189,248,0.35);"></span>',
        iconSize: [14, 14],
        iconAnchor: [7, 7],
      });
      L.marker([location.lat, location.lon], { icon: activeIcon })
        .bindTooltip(`${location.desa} (Lokasi aktif)`, {
          direction: "top",
          offset: [0, -8],
        })
        .addTo(group);
    }
  }, [mapReady, location, savedLocations]);

  return (
    <div
      className={cn(
        "relative isolate z-0 overflow-hidden rounded-2xl border border-white/15 bg-slate-950",
        className,
      )}
    >
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
