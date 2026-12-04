const cacheName = "bijoux-shell-v1";
const offline = "/offline.html";
const assets = [offline, "/icons/bijoux-192.png", "/icons/bijoux-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(assets)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith("bijoux-shell-") && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data === "BIJOUX_ACTIVATE_UPDATE") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.mode !== "navigate" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  event.respondWith(fetch(event.request).catch(async () =>
    await caches.match(offline) || new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain" } })));
});

function pauseUrl(value, adjust = false) {
  const target = new URL("/pause", self.location.origin);
  try {
    const input = new URL(value, self.location.origin);
    if (input.origin !== self.location.origin || input.pathname !== "/pause") return target.href;
    const menu = input.searchParams.get("menu");
    const notice = input.searchParams.get("notice");
    if (["yoga", "ballet", "stretch", "breath", "walk"].includes(menu)) target.searchParams.set("menu", menu);
    if (/^[0-9a-f-]{36}$/i.test(notice ?? "")) target.searchParams.set("notice", notice);
    target.hash = adjust ? "pause-push-actions" : input.hash === "#pause-recommendation" ? "pause-recommendation" : "pause-menu";
  } catch { target.hash = "pause-menu"; }
  return target.href;
}

self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    let data;
    try { data = event.data?.json(); } catch { return; }
    if (!data || typeof data.title !== "string" || typeof data.body !== "string" ||
      !/^[A-Za-z0-9_-]{30}$/.test(data.tag) || !Number.isFinite(data.expiresAt) || data.expiresAt <= Date.now()) return;
    if (!await firstDelivery(data.tag, data.expiresAt).catch(() => true)) return;
    if ((await self.registration.getNotifications({ tag: data.tag })).length) return;
    await self.registration.showNotification(data.title, {
      body: data.body, icon: "/icons/bijoux-192.png", badge: "/icons/bijoux-192.png",
      tag: data.tag, renotify: false, data: { destination: pauseUrl(data.destination) },
      actions: [{ action: "adjust", title: "休憩の予定を調整" }],
    });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destination = pauseUrl(event.notification.data?.destination, event.action === "adjust");
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const current = clients.find((client) => client.url === destination);
    if (current) return current.focus();
    return self.clients.openWindow(destination);
  })());
});

async function firstDelivery(tag, expiresAt) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open("bijoux-push-deliveries", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("seen").createIndex("expiresAt", "expiresAt");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction("seen", "readwrite");
      const store = transaction.objectStore("seen");
      const request = store.add({ expiresAt }, tag);
      const expired = store.index("expiresAt").openKeyCursor(IDBKeyRange.upperBound(Date.now()));
      expired.onsuccess = () => {
        const cursor = expired.result;
        if (cursor) { store.delete(cursor.primaryKey); cursor.continue(); }
      };
      transaction.oncomplete = () => resolve(true);
      transaction.onabort = () => request.error?.name === "ConstraintError" ? resolve(false) : reject(transaction.error);
    });
  } finally { db.close(); }
}
