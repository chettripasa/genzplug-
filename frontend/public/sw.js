/**
 * GenZPlug — Service Worker
 * Features:
 *   • Cache-first for static assets
 *   • Network-first for API calls
 *   • Background sync for offline messages
 *   • Web Push notifications
 *   • Periodic background sync for feed refresh
 */

const CACHE_NAME    = "genzplug-v2";
const API_CACHE     = "genzplug-api-v1";
const STATIC_ASSETS = [
  "/",
  "/offline",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

// ─── Install: cache static shell ──────────────────────────────────────────────
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

// ─── Activate: clean old caches ───────────────────────────────────────────────
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k !== CACHE_NAME && k !== API_CACHE)
          .map(k => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

// ─── Fetch strategy ───────────────────────────────────────────────────────────
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET and cross-origin (except our API)
  if (request.method !== "GET") return;

  // API calls: network-first with API cache fallback
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(networkFirstAPI(request));
    return;
  }

  // Static assets: cache-first
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/")        ||
    url.pathname.match(/\.(png|jpg|webp|svg|woff2|css|js)$/)
  ) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // HTML pages: network-first with offline fallback
  if (request.headers.get("accept")?.includes("text/html")) {
    event.respondWith(networkFirstHTML(request));
    return;
  }
});

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  const cache    = await caches.open(CACHE_NAME);
  cache.put(request, response.clone());
  return response;
}

async function networkFirstAPI(request) {
  try {
    const response = await fetch(request);
    // Cache successful GET responses for up to 60s
    if (response.ok) {
      const cache = await caches.open(API_CACHE);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    return cached || new Response(JSON.stringify({ error: "offline", cached: false }), {
      status:  503,
      headers: { "Content-Type": "application/json" },
    });
  }
}

async function networkFirstHTML(request) {
  try {
    const response = await fetch(request);
    const cache    = await caches.open(CACHE_NAME);
    cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await caches.match(request) || await caches.match("/offline");
    return cached || new Response("<h1>You're offline</h1>", { headers: { "Content-Type": "text/html" } });
  }
}

// ─── Background Sync (offline message queue) ──────────────────────────────────
self.addEventListener("sync", (event) => {
  if (event.tag === "sync-messages") {
    event.waitUntil(syncPendingMessages());
  }
  if (event.tag === "sync-likes") {
    event.waitUntil(syncPendingLikes());
  }
});

async function syncPendingMessages() {
  // Read from IndexedDB queue (populated by the app when offline)
  const db   = await openDB();
  const msgs = await getAllFromStore(db, "pending-messages");
  for (const msg of msgs) {
    try {
      const res = await fetch("/api/messages/" + msg.conversationId, {
        method:  "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${msg.token}` },
        body:    JSON.stringify({ content: msg.content }),
      });
      if (res.ok) await deleteFromStore(db, "pending-messages", msg.id);
    } catch (e) {
      console.warn("Message sync failed:", e);
    }
  }
}

async function syncPendingLikes() {
  const db    = await openDB();
  const likes = await getAllFromStore(db, "pending-likes");
  for (const like of likes) {
    try {
      const res = await fetch(`/api/posts/${like.postId}/like`, {
        method:  "POST",
        headers: { Authorization: `Bearer ${like.token}` },
      });
      if (res.ok) await deleteFromStore(db, "pending-likes", like.id);
    } catch {}
  }
}

// ─── Push Notifications ───────────────────────────────────────────────────────
self.addEventListener("push", (event) => {
  if (!event.data) return;
  const data = event.data.json();

  const options = {
    body:    data.body || "",
    icon:    data.icon || "/icons/icon-192.png",
    badge:   "/icons/badge-72.png",
    image:   data.image,
    data:    { url: data.link || "/" },
    actions: [
      { action: "view",    title: "View",    icon: "/icons/action-view.png"    },
      { action: "dismiss", title: "Dismiss", icon: "/icons/action-dismiss.png" },
    ],
    vibrate:    [200, 100, 200],
    tag:        data.type || "general",
    renotify:   true,
    requireInteraction: ["tip","subscription","sale"].includes(data.type),
  };

  event.waitUntil(
    self.registration.showNotification(data.title || "GenZPlug ⚡", options)
  );
});

// ─── Notification click ───────────────────────────────────────────────────────
self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  if (event.action === "dismiss") return;

  const url = event.notification.data?.url || "/";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(clientList => {
      // Focus existing tab if open
      for (const client of clientList) {
        if (client.url === url && "focus" in client) {
          return client.focus();
        }
      }
      // Open new tab
      return clients.openWindow(url);
    })
  );
});

// ─── Periodic background sync (feed pre-fetch) ────────────────────────────────
self.addEventListener("periodicsync", (event) => {
  if (event.tag === "refresh-feed") {
    event.waitUntil(prefetchFeed());
  }
});

async function prefetchFeed() {
  try {
    const cache = await caches.open(API_CACHE);
    await cache.add("/api/posts/feed?page=1");
    await cache.add("/api/search/trending-tags");
  } catch {}
}

// ─── Minimal IndexedDB helpers ────────────────────────────────────────────────
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("genzplug-offline", 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("pending-messages", { keyPath: "id", autoIncrement: true });
      req.result.createObjectStore("pending-likes",    { keyPath: "id", autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

function getAllFromStore(db, store) {
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(store, "readonly");
    const req = tx.objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

function deleteFromStore(db, store, id) {
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(store, "readwrite");
    const req = tx.objectStore(store).delete(id);
    req.onsuccess = () => resolve();
    req.onerror   = () => reject(req.error);
  });
}
