"use client";

import { formatBmkgDateTime, zoneLabel } from "@/lib/bmkg-time";
import { formatDistanceLabel, type EmergencyAlert } from "@/lib/emergency-alerts";
import { formatBmkgLocalDatetime } from "@/lib/local-datetime";
import type { AdviceCard } from "@/lib/recommendations";
import type { ForecastResponse, ForecastSlot } from "@/lib/types";
import type { SlotComparison } from "@/lib/weather-comparison";
import { themeColors, weatherMood } from "@/lib/weather-theme";

const CARD_WIDTH = 1080;
const CARD_HEIGHT = 1350;
const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  if (words.length === 0 || !words[0]) return [];
  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = word;
      if (lines.length >= maxLines - 1) {
        break;
      }
    }
  }

  if (line) {
    if (lines.length === maxLines - 1) {
      const remainingStart = lines
        .join(" ")
        .split(" ")
        .filter(Boolean).length;
      const tail = words.slice(remainingStart).join(" ");
      let trimmed = tail;
      if (ctx.measureText(trimmed).width > maxWidth) {
        while (trimmed.length > 3 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
          trimmed = trimmed.slice(0, -1);
        }
        trimmed = `${trimmed}…`;
      }
      lines.push(trimmed);
    } else {
      lines.push(line);
    }
  }

  return lines.slice(0, maxLines);
}

function drawWeatherGlyph(
  ctx: CanvasRenderingContext2D,
  weatherCode: number,
  localDatetime: string,
  cx: number,
  cy: number,
) {
  const mood = weatherMood(weatherCode);
  const hour = Number(localDatetime.slice(11, 13));
  const night = hour < 6 || hour >= 18;

  ctx.save();
  ctx.translate(cx, cy);

  if (mood === "clear") {
    if (night) {
      ctx.fillStyle = "#fef3c7";
      ctx.beginPath();
      ctx.arc(0, 0, 40, 0.35 * Math.PI, 1.85 * Math.PI, false);
      ctx.quadraticCurveTo(-8, -8, Math.cos(0.35 * Math.PI) * 40, Math.sin(0.35 * Math.PI) * 40);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = "#fde68a";
      ctx.beginPath();
      ctx.arc(0, 0, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(253, 230, 138, 0.85)";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      for (let i = 0; i < 8; i += 1) {
        const angle = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * 48, Math.sin(angle) * 48);
        ctx.lineTo(Math.cos(angle) * 62, Math.sin(angle) * 62);
        ctx.stroke();
      }
    }
  } else {
    if (mood === "partly" && !night) {
      ctx.fillStyle = "#fde68a";
      ctx.beginPath();
      ctx.arc(24, -22, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.beginPath();
    ctx.arc(-22, 8, 26, 0, Math.PI * 2);
    ctx.arc(4, -6, 32, 0, Math.PI * 2);
    ctx.arc(32, 8, 24, 0, Math.PI * 2);
    ctx.fillRect(-24, 8, 56, 26);
    ctx.fill();

    if (mood === "rain" || mood === "storm") {
      ctx.strokeStyle = "#93c5fd";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      for (const rx of [-22, 0, 22]) {
        ctx.beginPath();
        ctx.moveTo(rx, 46);
        ctx.lineTo(rx - 8, 66);
        ctx.stroke();
      }
    }
    if (mood === "storm") {
      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      ctx.moveTo(8, 36);
      ctx.lineTo(-8, 62);
      ctx.lineTo(4, 62);
      ctx.lineTo(-4, 84);
      ctx.lineTo(18, 52);
      ctx.lineTo(6, 52);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  sourceLine: string,
  hostLabel: string,
) {
  ctx.strokeStyle = "rgba(255,255,255,0.2)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(72, CARD_HEIGHT - 132);
  ctx.lineTo(CARD_WIDTH - 72, CARD_HEIGHT - 132);
  ctx.stroke();

  ctx.fillStyle = "rgba(255,255,255,0.82)";
  ctx.font = `500 24px ${FONT_STACK}`;
  ctx.fillText(sourceLine, 72, CARD_HEIGHT - 84);

  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.font = `400 22px ${FONT_STACK}`;
  ctx.fillText(hostLabel, 72, CARD_HEIGHT - 48);

  const badgeText = "LANGIT";
  ctx.font = `700 22px ${FONT_STACK}`;
  const tw = ctx.measureText(badgeText).width;
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  roundRect(ctx, CARD_WIDTH - 72 - tw - 36, CARD_HEIGHT - 96, tw + 36, 48, 24);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(badgeText, CARD_WIDTH - 72 - tw - 18, CARD_HEIGHT - 64);
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("Gagal membuat gambar PNG."));
      }
    }, "image/png");
  });
}

export async function renderWeatherShareCard(input: {
  forecast: ForecastResponse;
  slot: ForecastSlot;
  comparison?: SlotComparison | null;
  minTemp: number;
  maxTemp: number;
  pm25?: number | null;
  pm25Label?: string | null;
  advice: AdviceCard[];
  activeAlert?: EmergencyAlert | null;
  hostLabel?: string;
}): Promise<Blob> {
  const {
    forecast,
    slot,
    comparison,
    minTemp,
    maxTemp,
    pm25,
    pm25Label,
    advice,
    activeAlert,
    hostLabel = "fauzan.ai.id/langit",
  } = input;

  const canvas = document.createElement("canvas");
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak didukung di peramban ini.");

  const colors = themeColors(slot.weather, slot.localDatetime);
  const bg = ctx.createLinearGradient(0, 0, 0, CARD_HEIGHT);
  bg.addColorStop(0, colors.from);
  bg.addColorStop(0.55, colors.via);
  bg.addColorStop(1, colors.to);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  const glow = ctx.createRadialGradient(
    CARD_WIDTH * 0.82,
    CARD_HEIGHT * 0.14,
    20,
    CARD_WIDTH * 0.82,
    CARD_HEIGHT * 0.14,
    460,
  );
  glow.addColorStop(0, "rgba(255,255,255,0.22)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  ctx.fillStyle = "rgba(0,0,0,0.12)";
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Header brand
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = `700 24px ${FONT_STACK}`;
  ctx.fillText("LANGIT  ·  CUACA INDONESIA", 72, 92);

  // Location
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 54px ${FONT_STACK}`;
  const desaLines = wrapLines(ctx, forecast.location.desa, CARD_WIDTH - 144, 2);
  let y = 168;
  for (const line of desaLines) {
    ctx.fillText(line, 72, y);
    y += 62;
  }

  ctx.fillStyle = "rgba(255,255,255,0.82)";
  ctx.font = `400 28px ${FONT_STACK}`;
  ctx.fillText(
    `${forecast.location.kecamatan}, ${forecast.location.kotkab}`,
    72,
    y - 12,
  );
  y += 28;

  const slotLabel = formatBmkgLocalDatetime(
    slot.localDatetime,
    { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" },
    forecast.location.timezone,
  );
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.font = `400 24px ${FONT_STACK}`;
  ctx.fillText(`${slotLabel} ${zoneLabel(forecast.location.timezone)}`, 72, y);
  y += 38;

  // Optional active alert chip
  if (activeAlert) {
    ctx.fillStyle =
      activeAlert.severity === "critical"
        ? "rgba(220, 38, 38, 0.9)"
        : "rgba(217, 119, 6, 0.88)";
    roundRect(ctx, 72, y, CARD_WIDTH - 144, 68, 22);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = `600 24px ${FONT_STACK}`;
    const alertText = wrapLines(
      ctx,
      `⚠ ${activeAlert.categoryLabel}: ${activeAlert.title}`,
      CARD_WIDTH - 196,
      1,
    )[0];
    ctx.fillText(alertText, 98, y + 43);
    y += 96;
  } else {
    y += 16;
  }

  // Hero temperature & icon
  const heroY = Math.max(y + 150, 460);
  ctx.fillStyle = "#ffffff";
  ctx.font = `200 210px ${FONT_STACK}`;
  ctx.fillText(`${Math.round(slot.temperature)}°`, 64, heroY);

  drawWeatherGlyph(ctx, slot.weather, slot.localDatetime, CARD_WIDTH - 180, heroY - 72);

  let subY = heroY + 58;
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 46px ${FONT_STACK}`;
  ctx.fillText(slot.weatherDesc, 72, subY);
  subY += 44;

  const extraBits: string[] = [
    `Tertinggi ${Math.round(maxTemp)}° / Terendah ${Math.round(minTemp)}°`,
  ];
  if (comparison) {
    extraBits.push(`Terasa ${Math.round(comparison.external.apparentTemperature)}°`);
    if (comparison.external.precipitationProbability !== null) {
      extraBits.push(`Hujan ${comparison.external.precipitationProbability}%`);
    }
  }
  ctx.fillStyle = "rgba(255,255,255,0.86)";
  ctx.font = `400 28px ${FONT_STACK}`;
  ctx.fillText(extraBits.join("  ·  "), 72, subY);

  // Metrics 4-card grid
  const gridY = subY + 56;
  const gap = 20;
  const cardW = (CARD_WIDTH - 144 - gap) / 2;
  const cardH = 128;

  const metrics: Array<{ label: string; value: string }> = [
    { label: "Kelembapan", value: `${slot.humidity}%` },
    { label: "Angin", value: `${Math.round(slot.windSpeed)} km/j` },
    { label: "Tutupan awan", value: `${slot.cloudCover}%` },
    pm25 !== null && pm25 !== undefined && Number.isFinite(pm25)
      ? {
          label: "PM2.5 Udara",
          value: `${Math.round(pm25)} µg/m³${pm25Label ? ` · ${pm25Label}` : ""}`,
        }
      : { label: "Jarak pandang", value: slot.visibility ?? "Baik" },
  ];

  metrics.forEach((metric, index) => {
    const col = index % 2;
    const row = Math.floor(index / 2);
    const mx = 72 + col * (cardW + gap);
    const my = gridY + row * (cardH + gap);

    ctx.fillStyle = "rgba(255,255,255,0.14)";
    roundRect(ctx, mx, my, cardW, cardH, 28);
    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.font = `500 24px ${FONT_STACK}`;
    ctx.fillText(metric.label, mx + 28, my + 48);

    ctx.fillStyle = "#ffffff";
    ctx.font = `600 34px ${FONT_STACK}`;
    const fitted = wrapLines(ctx, metric.value, cardW - 56, 1)[0] ?? metric.value;
    ctx.fillText(fitted, mx + 28, my + 96);
  });

  // Top 2 advice cards
  const adviceStartY = gridY + cardH * 2 + gap + 36;
  const topAdvice = advice.slice(0, 2);
  if (topAdvice.length > 0 && adviceStartY < CARD_HEIGHT - 220) {
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    roundRect(ctx, 72, adviceStartY, CARD_WIDTH - 144, 210, 32);
    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.font = `600 20px ${FONT_STACK}`;
    ctx.fillText("SARAN HARIAN", 104, adviceStartY + 46);

    let ay = adviceStartY + 92;
    for (const item of topAdvice) {
      ctx.fillStyle = "#ffffff";
      ctx.font = `600 28px ${FONT_STACK}`;
      const line = wrapLines(ctx, `${item.label}: ${item.title}`, CARD_WIDTH - 208, 1)[0];
      ctx.fillText(line, 104, ay);
      ay += 34;
      ctx.fillStyle = "rgba(255,255,255,0.78)";
      ctx.font = `400 22px ${FONT_STACK}`;
      const detail = wrapLines(ctx, item.detail, CARD_WIDTH - 208, 1)[0];
      ctx.fillText(detail, 104, ay);
      ay += 44;
    }
  }

  drawFooter(ctx, "Sumber data: Data Terbuka BMKG · Open-Meteo", hostLabel);
  return canvasToPngBlob(canvas);
}

export async function renderAlertShareCard(input: {
  alert: EmergencyAlert;
  timeZone: string;
  hostLabel?: string;
}): Promise<Blob> {
  const { alert, timeZone, hostLabel = "fauzan.ai.id/langit" } = input;
  const canvas = document.createElement("canvas");
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak didukung di peramban ini.");

  const bg = ctx.createLinearGradient(0, 0, 0, CARD_HEIGHT);
  if (alert.severity === "critical") {
    bg.addColorStop(0, "#7f1d1d");
    bg.addColorStop(0.55, "#450a0a");
    bg.addColorStop(1, "#1f0707");
  } else if (alert.severity === "high") {
    bg.addColorStop(0, "#78350f");
    bg.addColorStop(0.55, "#1e293b");
    bg.addColorStop(1, "#0f172a");
  } else {
    bg.addColorStop(0, "#1e293b");
    bg.addColorStop(0.6, "#0f172a");
    bg.addColorStop(1, "#020617");
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Header
  ctx.fillStyle = "rgba(255,255,255,0.82)";
  ctx.font = `700 24px ${FONT_STACK}`;
  ctx.fillText("LANGIT  ·  INFO PERINGATAN BMKG", 72, 92);

  // Category badge
  const badgeText = alert.isSimulated
    ? `${alert.categoryLabel}  ·  SIMULASI`
    : alert.categoryLabel;
  ctx.font = `700 24px ${FONT_STACK}`;
  const bw = ctx.measureText(badgeText).width + 44;
  ctx.fillStyle = alert.severity === "critical" ? "#ef4444" : "#f59e0b";
  roundRect(ctx, 72, 132, bw, 56, 28);
  ctx.fill();
  ctx.fillStyle = alert.severity === "critical" ? "#ffffff" : "#111827";
  ctx.fillText(badgeText, 94, 169);

  let y = 268;
  const isQuake = alert.kind === "tsunami" || alert.kind === "earthquake";

  if (isQuake && alert.magnitude) {
    ctx.fillStyle = "#ffffff";
    ctx.font = `200 168px ${FONT_STACK}`;
    ctx.fillText(`M ${alert.magnitude}`, 68, y + 66);
    y += 130;
  }

  ctx.fillStyle = "#ffffff";
  ctx.font = `700 46px ${FONT_STACK}`;
  const titleLines = wrapLines(ctx, alert.title, CARD_WIDTH - 144, 3);
  for (const line of titleLines) {
    ctx.fillText(line, 72, y);
    y += 58;
  }

  y += 8;
  ctx.fillStyle = "rgba(255,255,255,0.82)";
  ctx.font = `400 28px ${FONT_STACK}`;
  const subLines = wrapLines(ctx, alert.subtitle, CARD_WIDTH - 144, 2);
  for (const line of subLines) {
    ctx.fillText(line, 72, y);
    y += 38;
  }

  y += 28;
  const issuedText = alert.issuedAt
    ? `${formatBmkgDateTime(alert.issuedAt, timeZone)} ${zoneLabel(timeZone)}`
    : "-";
  const distText = formatDistanceLabel(alert.distanceKm);

  const metricItems: Array<{ label: string; value: string }> = isQuake
    ? [
        { label: "Waktu kejadian", value: issuedText },
        { label: "Kedalaman", value: alert.depth ?? "-" },
        { label: "Jarak lokasi", value: distText ? `±${distText}` : "Nasional" },
        { label: "Potensi", value: alert.potential ?? "-" },
      ]
    : [
        { label: "Dirilis", value: issuedText },
        {
          label: "Berlaku hingga",
          value: alert.expiresAt
            ? `${formatBmkgDateTime(alert.expiresAt, timeZone)} ${zoneLabel(timeZone)}`
            : "Pantau berkala",
        },
      ];

  const gap = 20;
  const cardW = (CARD_WIDTH - 144 - gap) / 2;
  const cardH = 132;
  metricItems.forEach((metric, index) => {
    const col = index % 2;
    const row = Math.floor(index / 2);
    const mx = 72 + col * (cardW + gap);
    const my = y + row * (cardH + gap);

    ctx.fillStyle = "rgba(255,255,255,0.1)";
    roundRect(ctx, mx, my, cardW, cardH, 24);
    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.68)";
    ctx.font = `500 22px ${FONT_STACK}`;
    ctx.fillText(metric.label, mx + 24, my + 44);

    ctx.fillStyle = "#ffffff";
    ctx.font = `600 26px ${FONT_STACK}`;
    const vLines = wrapLines(ctx, metric.value, cardW - 48, 2);
    let vy = my + 82;
    for (const vl of vLines) {
      ctx.fillText(vl, mx + 24, vy);
      vy += 32;
    }
  });

  const rows = Math.ceil(metricItems.length / 2);
  let nextY = y + rows * (cardH + gap) + 18;

  if (alert.felt) {
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    roundRect(ctx, 72, nextY, CARD_WIDTH - 144, 112, 24);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.font = `600 20px ${FONT_STACK}`;
    ctx.fillText("DIRASAKAN (MMI)", 98, nextY + 38);
    ctx.fillStyle = "#ffffff";
    ctx.font = `400 24px ${FONT_STACK}`;
    const feltLines = wrapLines(ctx, alert.felt, CARD_WIDTH - 196, 2);
    feltLines.forEach((line, idx) => ctx.fillText(line, 98, nextY + 72 + idx * 30));
    nextY += 136;
  }

  // Guidance box
  const guidanceBoxH = Math.max(150, Math.min(220, CARD_HEIGHT - 170 - nextY));
  if (guidanceBoxH >= 120) {
    ctx.fillStyle =
      alert.severity === "critical"
        ? "rgba(239, 68, 68, 0.24)"
        : "rgba(245, 158, 11, 0.2)";
    ctx.strokeStyle =
      alert.severity === "critical"
        ? "rgba(252, 165, 165, 0.45)"
        : "rgba(252, 211, 77, 0.45)";
    ctx.lineWidth = 2;
    roundRect(ctx, 72, nextY, CARD_WIDTH - 144, guidanceBoxH, 28);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = `700 24px ${FONT_STACK}`;
    ctx.fillText("Langkah keselamatan", 104, nextY + 46);

    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.font = `400 25px ${FONT_STACK}`;
    const gLines = wrapLines(ctx, alert.guidance, CARD_WIDTH - 208, 4);
    gLines.forEach((line, idx) => ctx.fillText(line, 104, nextY + 88 + idx * 34));
  }

  drawFooter(
    ctx,
    "Sumber: Data Terbuka BMKG · Bukan kanal resmi pemerintah",
    hostLabel,
  );
  return canvasToPngBlob(canvas);
}

export function downloadCardBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function shareCardImage(params: {
  blob: Blob;
  filename: string;
  title: string;
  text: string;
  url: string;
}): Promise<"shared" | "cancelled" | "fallback-download"> {
  const { blob, filename, title, text, url } = params;
  const file = new File([blob], filename, { type: "image/png" });

  if (
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    (!navigator.canShare || navigator.canShare({ files: [file] }))
  ) {
    try {
      await navigator.share({ title, text, url, files: [file] });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return "cancelled";
      }
    }
  }

  downloadCardBlob(blob, filename);
  return "fallback-download";
}

export async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy execCommand fallback.
    }
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}
