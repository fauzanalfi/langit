"use client";

import { useSyncExternalStore } from "react";
import { withBasePath } from "@/lib/base-path";
import {
  DEFAULT_ALERT_PREFERENCES,
  formatDistanceLabel,
  type AlertPreferences,
  type EmergencyAlert,
  type EmergencyAlertSeverity,
} from "@/lib/emergency-alerts";

export type NotificationStatus = "unsupported" | "default" | "granted" | "denied";

const PREFS_STORAGE_KEY = "langit.alertPreferences";
const SEEN_STORAGE_KEY = "langit.seenAlerts";
const SEEN_RETENTION_MS = 7 * 24 * 3600_000;
const SEEN_MAX_ENTRIES = 100;

const VALID_MAGNITUDES = new Set<AlertPreferences["minMagnitude"]>([4.5, 5, 5.5, 6]);
const VALID_DISTANCES = new Set<AlertPreferences["maxDistanceKm"]>([0, 150, 300, 500]);

let cachedPrefs: AlertPreferences | null = null;
let cachedNotificationStatus: NotificationStatus | null = null;
let storageListenerAttached = false;

const prefsListeners = new Set<() => void>();
const permissionListeners = new Set<() => void>();

function normalizePreferences(raw: unknown): AlertPreferences {
  if (!raw || typeof raw !== "object") {
    return DEFAULT_ALERT_PREFERENCES;
  }
  const input = raw as Partial<Record<keyof AlertPreferences, unknown>>;
  const minMagnitude =
    typeof input.minMagnitude === "number" &&
    VALID_MAGNITUDES.has(input.minMagnitude as AlertPreferences["minMagnitude"])
      ? (input.minMagnitude as AlertPreferences["minMagnitude"])
      : DEFAULT_ALERT_PREFERENCES.minMagnitude;
  const maxDistanceKm =
    typeof input.maxDistanceKm === "number" &&
    VALID_DISTANCES.has(input.maxDistanceKm as AlertPreferences["maxDistanceKm"])
      ? (input.maxDistanceKm as AlertPreferences["maxDistanceKm"])
      : DEFAULT_ALERT_PREFERENCES.maxDistanceKm;

  return {
    browserNotifications:
      typeof input.browserNotifications === "boolean"
        ? input.browserNotifications
        : DEFAULT_ALERT_PREFERENCES.browserNotifications,
    tsunamiEnabled:
      typeof input.tsunamiEnabled === "boolean"
        ? input.tsunamiEnabled
        : DEFAULT_ALERT_PREFERENCES.tsunamiEnabled,
    earthquakeEnabled:
      typeof input.earthquakeEnabled === "boolean"
        ? input.earthquakeEnabled
        : DEFAULT_ALERT_PREFERENCES.earthquakeEnabled,
    weatherEnabled:
      typeof input.weatherEnabled === "boolean"
        ? input.weatherEnabled
        : DEFAULT_ALERT_PREFERENCES.weatherEnabled,
    minMagnitude,
    maxDistanceKm,
    soundEnabled:
      typeof input.soundEnabled === "boolean"
        ? input.soundEnabled
        : DEFAULT_ALERT_PREFERENCES.soundEnabled,
    vibrateEnabled:
      typeof input.vibrateEnabled === "boolean"
        ? input.vibrateEnabled
        : DEFAULT_ALERT_PREFERENCES.vibrateEnabled,
  };
}

function readPreferencesFromStorage(): AlertPreferences {
  if (typeof window === "undefined") return DEFAULT_ALERT_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_ALERT_PREFERENCES;
    return normalizePreferences(JSON.parse(raw));
  } catch {
    return DEFAULT_ALERT_PREFERENCES;
  }
}

function emitPrefs() {
  for (const listener of prefsListeners) {
    listener();
  }
}

function emitPermission() {
  for (const listener of permissionListeners) {
    listener();
  }
}

function ensureStorageListener() {
  if (storageListenerAttached || typeof window === "undefined") return;
  storageListenerAttached = true;
  window.addEventListener("storage", (event) => {
    if (event.key === PREFS_STORAGE_KEY || event.key === null) {
      cachedPrefs = readPreferencesFromStorage();
      emitPrefs();
    }
  });
}

function getPrefsSnapshot(): AlertPreferences {
  if (cachedPrefs === null) {
    cachedPrefs = readPreferencesFromStorage();
  }
  return cachedPrefs;
}

function getServerPrefsSnapshot(): AlertPreferences {
  return DEFAULT_ALERT_PREFERENCES;
}

function subscribePrefs(onStoreChange: () => void) {
  ensureStorageListener();
  prefsListeners.add(onStoreChange);
  return () => {
    prefsListeners.delete(onStoreChange);
  };
}

export function getAlertPreferences(): AlertPreferences {
  if (typeof window === "undefined") return DEFAULT_ALERT_PREFERENCES;
  return getPrefsSnapshot();
}

export function updateAlertPreferences(patch: Partial<AlertPreferences>) {
  const next = normalizePreferences({ ...getPrefsSnapshot(), ...patch });
  cachedPrefs = next;
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private mode or restricted storage; keep updated value in memory.
  }
  emitPrefs();
}

export function useAlertPreferences(): AlertPreferences {
  return useSyncExternalStore(subscribePrefs, getPrefsSnapshot, getServerPrefsSnapshot);
}

function readNotificationStatus(): NotificationStatus {
  if (typeof window === "undefined" || typeof Notification === "undefined") {
    return "unsupported";
  }
  const permission = Notification.permission;
  if (permission === "granted" || permission === "denied" || permission === "default") {
    return permission;
  }
  return "unsupported";
}

function getNotificationStatusSnapshot(): NotificationStatus {
  const live = readNotificationStatus();
  cachedNotificationStatus = live;
  return live;
}

function getServerNotificationStatusSnapshot(): NotificationStatus {
  return "unsupported";
}

function subscribeNotificationStatus(onStoreChange: () => void) {
  permissionListeners.add(onStoreChange);
  const handleVisibility = () => {
    if (document.visibilityState !== "visible") return;
    const next = readNotificationStatus();
    if (next !== cachedNotificationStatus) {
      cachedNotificationStatus = next;
      emitPermission();
    }
  };
  document.addEventListener("visibilitychange", handleVisibility);
  return () => {
    permissionListeners.delete(onStoreChange);
    document.removeEventListener("visibilitychange", handleVisibility);
  };
}

export function useNotificationStatus(): NotificationStatus {
  return useSyncExternalStore(
    subscribeNotificationStatus,
    getNotificationStatusSnapshot,
    getServerNotificationStatusSnapshot,
  );
}

export async function requestBrowserNotificationPermission(): Promise<NotificationStatus> {
  if (typeof window === "undefined" || typeof Notification === "undefined") {
    cachedNotificationStatus = "unsupported";
    emitPermission();
    return "unsupported";
  }

  try {
    const result = await Notification.requestPermission();
    const status: NotificationStatus =
      result === "granted" || result === "denied" || result === "default"
        ? result
        : "unsupported";
    cachedNotificationStatus = status;
    emitPermission();
    if (status === "granted") {
      updateAlertPreferences({ browserNotifications: true });
    }
    return status;
  } catch {
    const status = readNotificationStatus();
    cachedNotificationStatus = status;
    emitPermission();
    return status;
  }
}

type SeenEntry = { id: string; seenAt: number };

function readSeenAlerts(nowMs = Date.now()): SeenEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SEEN_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SeenEntry =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as SeenEntry).id === "string" &&
          typeof (item as SeenEntry).seenAt === "number",
      )
      .filter((item) => nowMs - item.seenAt <= SEEN_RETENTION_MS)
      .slice(-SEEN_MAX_ENTRIES);
  } catch {
    return [];
  }
}

const memorySeenIds = new Set<string>();

export function hasSeenAlert(id: string): boolean {
  if (memorySeenIds.has(id)) return true;
  return readSeenAlerts().some((entry) => entry.id === id);
}

export function markAlertSeen(id: string): void {
  const nowMs = Date.now();
  memorySeenIds.add(id);
  const current = readSeenAlerts(nowMs).filter((entry) => entry.id !== id);
  current.push({ id, seenAt: nowMs });
  const trimmed = current.slice(-SEEN_MAX_ENTRIES);
  try {
    window.localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Keep seen state in memory when storage is unavailable.
  }
}

async function getReadyRegistrationWithTimeout(
  timeoutMs = 1500,
): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (!existing) return null;
    const timeout = new Promise<null>((resolve) => {
      window.setTimeout(() => resolve(null), timeoutMs);
    });
    return await Promise.race([navigator.serviceWorker.ready, timeout]);
  } catch {
    return null;
  }
}

export async function dispatchSystemNotification(alert: EmergencyAlert): Promise<boolean> {
  if (
    typeof window === "undefined" ||
    typeof Notification === "undefined" ||
    Notification.permission !== "granted"
  ) {
    return false;
  }

  const title = alert.isSimulated ? `[SIMULASI] ${alert.categoryLabel}` : alert.title;
  const distanceText = formatDistanceLabel(alert.distanceKm);
  const bodyParts = [alert.isSimulated ? alert.title : alert.subtitle];
  if (!alert.isSimulated && distanceText && !alert.subtitle.includes(distanceText)) {
    bodyParts.push(`±${distanceText}`);
  }
  bodyParts.push(alert.guidance);
  const body = bodyParts.join(" — ").slice(0, 260);

  const iconUrl = withBasePath("/icons/icon-192.png");
  const options: NotificationOptions & { renotify?: boolean } = {
    body,
    icon: iconUrl,
    badge: iconUrl,
    tag: alert.id,
    renotify: alert.severity === "critical",
    requireInteraction: alert.severity === "critical",
    data: {
      url: withBasePath("/"),
      alertId: alert.id,
      sourceUrl: alert.sourceUrl,
    },
  };

  const registration = await getReadyRegistrationWithTimeout(1500);
  if (registration && typeof registration.showNotification === "function") {
    try {
      await registration.showNotification(title, options);
      return true;
    } catch {
      // Fall through to window Notification fallback.
    }
  }

  try {
    const notification = new Notification(title, options);
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}

export function playEmergencyTone(severity: EmergencyAlertSeverity): void {
  if (typeof window === "undefined") return;
  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => undefined);
    }

    const pattern: Array<{ freq: number; start: number; duration: number; gain: number }> =
      severity === "critical"
        ? [
            { freq: 880, start: 0, duration: 0.2, gain: 0.16 },
            { freq: 660, start: 0.27, duration: 0.2, gain: 0.16 },
            { freq: 880, start: 0.54, duration: 0.28, gain: 0.18 },
          ]
        : [
            { freq: 660, start: 0, duration: 0.16, gain: 0.12 },
            { freq: 880, start: 0.22, duration: 0.2, gain: 0.13 },
          ];

    const now = ctx.currentTime + 0.02;
    for (const note of pattern) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = severity === "critical" ? "triangle" : "sine";
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(note.gain, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.02);
    }

    const totalMs = severity === "critical" ? 1100 : 650;
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, totalMs);
  } catch {
    // Autoplay policies or unsupported audio contexts should never break alerting.
  }
}

export function canVibrate(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
}

export function triggerEmergencyVibration(severity: EmergencyAlertSeverity): void {
  if (!canVibrate()) return;
  try {
    navigator.vibrate(
      severity === "critical" ? [240, 120, 240, 120, 380] : [180, 90, 180],
    );
  } catch {
    // Ignore vibration errors in restricted browsers.
  }
}
