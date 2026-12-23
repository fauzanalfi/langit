import { withBasePath } from "@/lib/base-path";
import { isAdm4 } from "@/lib/bmkg";

export const LOCATION_STORAGE_KEY = "langit.location";
export const DEFAULT_ADM4 = "31.71.03.1001";

function readStoredAdm4() {
  try {
    return localStorage.getItem(LOCATION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function storeAdm4(adm4: string) {
  try {
    localStorage.setItem(LOCATION_STORAGE_KEY, adm4);
    window.dispatchEvent(new Event("langit-location"));
  } catch {
    // Private mode can block storage; the session still works.
  }
}

export function subscribeLocation(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener("langit-location", onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener("langit-location", onStoreChange);
  };
}

export function getStoredAdm4() {
  return readStoredAdm4() ?? DEFAULT_ADM4;
}

export function getServerAdm4() {
  return DEFAULT_ADM4;
}

export function subscribeUrlAdm4(onStoreChange: () => void) {
  window.addEventListener("popstate", onStoreChange);
  window.addEventListener("langit-url", onStoreChange);
  return () => {
    window.removeEventListener("popstate", onStoreChange);
    window.removeEventListener("langit-url", onStoreChange);
  };
}

export function getUrlAdm4Snapshot(): string | null {
  try {
    const param = new URLSearchParams(window.location.search).get("adm4")?.trim() ?? "";
    return isAdm4(param) ? param : null;
  } catch {
    return null;
  }
}

export function getServerUrlAdm4Snapshot(): string | null {
  return null;
}

export function updateUrlAdm4(adm4: string) {
  try {
    const nextUrl = `${withBasePath("/")}?adm4=${encodeURIComponent(adm4)}`;
    if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
      window.history.pushState(null, "", nextUrl);
      window.dispatchEvent(new Event("langit-url"));
    }
  } catch {
    // Ignore history API restrictions in sandboxed environments.
  }
}

export function buildLocationShareUrl(adm4: string): string {
  const path = `${withBasePath("/")}?adm4=${encodeURIComponent(adm4)}`;
  if (typeof window === "undefined") {
    return `https://fauzan.ai.id${path}`;
  }
  return `${window.location.origin}${path}`;
}
