"use client";

import { useSyncExternalStore } from "react";

const MINUTE_MS = 60_000;
const NAIVE_ISO_PATTERN = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?$/;

export function zoneLabel(timeZone: string): string {
  if (timeZone === "Asia/Makassar") return "WITA";
  if (timeZone === "Asia/Jayapura") return "WIT";
  return "WIB";
}

export function parseBmkgDate(value: string): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const normalized = NAIVE_ISO_PATTERN.test(trimmed)
    ? `${trimmed.replace(" ", "T")}Z`
    : trimmed;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatBmkgDateTime(value: string, timeZone: string): string {
  const date = parseBmkgDate(value);
  if (!date) return value;
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(date);
}

export function formatClockTime(timestampMs: number, timeZone: string): string {
  const date = new Date(timestampMs);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(date);
}

export function formatRelativeTime(value: string | number, nowMs: number | null): string | null {
  if (nowMs === null) return null;
  const dateMs = typeof value === "number" ? value : parseBmkgDate(value)?.getTime() ?? NaN;
  if (!Number.isFinite(dateMs)) return null;

  const diffSec = Math.floor((nowMs - dateMs) / 1000);
  if (diffSec < -300) return null;
  if (diffSec < 60) return "baru saja";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} menit lalu`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} jam lalu`;
  return `${Math.floor(diffSec / 86400)} hari lalu`;
}

export function getForecastCycleHours(timeZone: string): { morning: string; evening: string } {
  const formatter = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });
  return {
    morning: formatter.format(new Date("2026-01-01T00:00:00Z")),
    evening: formatter.format(new Date("2026-01-01T12:00:00Z")),
  };
}

let clockSnapshot: number | null = null;
let clockInterval: number | null = null;
const clockListeners = new Set<() => void>();

function emitClock() {
  for (const listener of clockListeners) {
    listener();
  }
}

export function refreshMinuteClock() {
  clockSnapshot = Date.now();
  emitClock();
}

function subscribeClock(onStoreChange: () => void) {
  clockListeners.add(onStoreChange);
  if (clockInterval === null) {
    clockInterval = window.setInterval(refreshMinuteClock, MINUTE_MS);
  }
  return () => {
    clockListeners.delete(onStoreChange);
    if (clockListeners.size === 0 && clockInterval !== null) {
      window.clearInterval(clockInterval);
      clockInterval = null;
    }
  };
}

function getClockSnapshot() {
  if (clockSnapshot === null) {
    clockSnapshot = Date.now();
  }
  return clockSnapshot;
}

function getServerClockSnapshot() {
  return null;
}

export function useMinuteClock(): number | null {
  return useSyncExternalStore(subscribeClock, getClockSnapshot, getServerClockSnapshot);
}
