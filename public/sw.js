const SHELL_CACHE = "langit-shell-v4";
const DATA_CACHE = "langit-data-v1";
const KEEP_CACHES = new Set([SHELL_CACHE, DATA_CACHE]);

function getScopeUrl() {
  return new URL(self.registration.scope);
}

function getShellUrls(scopeUrl) {
  return [
    new URL("./", scopeUrl).href,
    new URL("./manifest.webmanifest", scopeUrl).href,
    new URL("./icons/icon-192.png", scopeUrl).href,
    new URL("./icons/icon-512.png", scopeUrl).href,
  ];
}

function isBmkgHost(hostname) {
  return hostname === "www.bmkg.go.id" || hostname.endsWith(".bmkg.go.id");
}

function isOpenMeteoHost(hostname) {
  return (
    hostname === "api.open-meteo.com" ||
    hostname === "air-quality-api.open-meteo.com" ||
    hostname === "marine-api.open-meteo.com"
  );
}

function isRadarMetaHost(hostname) {
  return hostname === "api.rainviewer.com";
}

function isDevInternalPath(pathname) {
  return pathname.includes("webpack-hmr") || pathname.includes("__nextjs");
}

function extractStaticAssetUrls(html, origin) {
  const urls = new Set();
  const attrPattern = /(?:href|src)=["']([^"']*\/_next\/static\/[^"'#?]+(?:\?[^"'#]*)?)["']/gi;
  let match;
  while ((match = attrPattern.exec(html)) !== null) {
    try {
      const resolved = new URL(match[1], origin);
      if (resolved.origin === origin) {
        urls.add(resolved.href);
      }
    } catch {
      // Ignore malformed attribute values.
    }
  }
  return [...urls];
}

async function precacheShell() {
  const scopeUrl = getScopeUrl();
  const rootUrl = new URL("./", scopeUrl).href;
  const cache = await caches.open(SHELL_CACHE);

  const coreUrls = getShellUrls(scopeUrl);
  await Promise.allSettled(
    coreUrls.map(async (url) => {
      const response = await fetch(url, { cache: "no-cache" });
      if (response.ok) {
        await cache.put(url, response.clone());
      }
    }),
  );

  try {
    const cachedRoot = await cache.match(rootUrl);
    const htmlResponse = cachedRoot ?? (await fetch(rootUrl, { cache: "no-cache" }));
    if (htmlResponse.ok) {
      if (!cachedRoot) {
        await cache.put(rootUrl, htmlResponse.clone());
      }
      const html = await htmlResponse.text();
      const assetUrls = extractStaticAssetUrls(html, scopeUrl.origin);
      await Promise.allSettled(
        assetUrls.map(async (assetUrl) => {
          const assetResponse = await fetch(assetUrl);
          if (assetResponse.ok) {
            await cache.put(assetUrl, assetResponse);
          }
        }),
      );
    }
  } catch {
    // Allow install to succeed even if optional HTML parsing fails.
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    precacheShell().then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !KEEP_CACHES.has(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    if (fallbackUrl) {
      const fallback = await cache.match(fallbackUrl);
      if (fallback) return fallback;
    }
    throw new Error("Network and cache unavailable");
  }
}

async function cacheFirstWithRefresh(request, event) {
  const cache = await caches.open(DATA_CACHE);
  const cached = await cache.match(request);
  const networkFetch = fetch(request)
    .then(async (response) => {
      if (response.ok) {
        await cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    event.waitUntil(networkFetch);
    return cached;
  }

  const response = await networkFetch;
  if (response) return response;
  throw new Error("Wilayah data unavailable offline");
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return;
  if (isDevInternalPath(url.pathname)) return;

  const scopeUrl = getScopeUrl();
  const rootUrl = new URL("./", scopeUrl).href;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, SHELL_CACHE, rootUrl));
    return;
  }

  if (url.origin === scopeUrl.origin && url.pathname.endsWith("/data/wilayah.json")) {
    event.respondWith(cacheFirstWithRefresh(request, event));
    return;
  }

  if (url.origin === scopeUrl.origin) {
    event.respondWith(networkFirst(request, SHELL_CACHE));
    return;
  }

  if (isBmkgHost(url.hostname) || isOpenMeteoHost(url.hostname) || isRadarMetaHost(url.hostname)) {
    event.respondWith(networkFirst(request, DATA_CACHE));
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const scopeUrl = getScopeUrl();
  const rawTarget = event.notification.data?.url;
  let targetUrl = new URL("./", scopeUrl).href;
  if (typeof rawTarget === "string" && rawTarget.length > 0) {
    try {
      const resolved = new URL(rawTarget, scopeUrl);
      if (resolved.origin === scopeUrl.origin) {
        targetUrl = resolved.href;
      }
    } catch {
      // Keep default scope root URL if notification data is malformed.
    }
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(scopeUrl.href) && "focus" in client) {
            return client.focus();
          }
        }
        return self.clients.openWindow(targetUrl);
      }),
  );
});
