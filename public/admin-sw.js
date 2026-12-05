/* Admin app service worker: new-order notifications (Web Push). Scope: /admin/ */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "طلب جديد", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "🛒 طلب جديد";
  event.waitUntil(
    (async () => {
      // Tell open app windows so they ring the cash register right away.
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      wins.forEach((w) => w.postMessage({ type: "new-order", orderId: data.orderId || null }));
      // iOS requires a visible notification for every push.
      await self.registration.showNotification(title, {
        body: data.body || "",
        tag: data.tag || undefined,
        icon: "/icons/admin-192.png",
        badge: "/icons/admin-192.png",
        data: { url: data.url || "/admin/orders" },
        lang: "ar",
        dir: "rtl",
        renotify: !!data.tag,
      });
      if (self.navigator && "setAppBadge" in self.navigator) self.navigator.setAppBadge().catch(() => {});
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/admin/orders", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const w of wins) {
        if (w.url.includes("/admin")) {
          await w.focus();
          if ("navigate" in w) return w.navigate(url).catch(() => {});
          return;
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});
