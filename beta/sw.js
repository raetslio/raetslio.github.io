/* Rätslio? – Service Worker (Offline-Nutzung)
   Diese Datei muss im Hauptordner neben index.html liegen und "sw.js" heißen.
   Bei Änderungen an der App die Versionsnummer erhöhen, dann wird der Zwischenspeicher erneuert. */
const VERSION = 'beta-raetslio-v724';

/* Alle Dateien der App: werden bei der Installation geladen, damit sie offline bereitstehen. */
const APP_FILES = [
  './',
  'index.html',
  'start/', 'raetslio/', 'sudoku/', 'suchsel/', 'binoxxo/', 'labyrinth/', 'hitori/', 'zahlenmauer/', 'magisches-quadrat/', 'heft/', 'spiele/', 'escape/', 'verlauf/', 'loesen/', 'support/', 'login/', 'einstellungen/', 'konto/',
  'app-body.html', 'manifest.webmanifest',
  'favicon.ico', 'icons/rl.ico', 'icons/rl-32.png', 'icons/rl-180.png', 'icons/puenktchen-support-hell.svg', 'icons/version-27.svg', 'startbildschirm/icons/heim-180.png', 'startbildschirm/icons/heim-any-192.png', 'startbildschirm/icons/heim-any-512.png', 'icons/puenktchen-support-dunkel.svg', 'icons/rl-192.png', 'icons/rl-512.png', 'icons/icon.svg', 'icons/apple-touch-icon.png',
  'css/tokens.css', 'css/base.css', 'css/components.css', 'css/board.css', 'css/modals.css', 'css/extensions.css', 'css/fonts.css', 'css/sidebar.css', 'css/maskottchen.css', 'css/start.css', 'css/escape.css', 'css/heft-polish.css', 'css/redesign.css', 'css/polish.css',
  'js/host-fallback.js', 'js/footer.js', 'js/schnee.js',
  'js/core/constants.js', 'js/core/persistence.js', 'js/core/theme-mode.js', 'js/haptic.js', 'js/core/instr-lang.js', 'js/core/instructions.js',
  'js/puzzles/sudoku.js', 'js/puzzles/wortsuche.js', 'js/print/print-modal.js', 'js/core/init.js', 'js/sidebar.js',
  'js/common.js',
  'js/puzzles/binoxxo-logic.js', 'js/puzzles/labyrinth-logic.js', 'js/puzzles/binoxxo-online.js', 'js/puzzles/labyrinth-online.js',
  'js/heft/heft-data.js', 'js/heft/heft-texts.js', 'js/heft/svg-helpers.js', 'js/heft/heft-build.js', 'js/heft/heft-ui.js', 'js/heft/heft-polish.js', 'js/heft/heft-drop.js', 'js/keep-awake.js', 'js/qr-share.js', 'js/konten.js', 'select/', 'js/vendor/jsQR.js',
  'js/print/print-extra.js', 'js/print/solution-link.js', 'js/heft/heft-loesung.js', 'js/vendor/qrcode.js', 'js/loesen.js', 'js/qr-decode.js', 'js/qr-worker.js', 'js/puzzles/sudoku-motion.js', 'js/print/pdf-export.js',
  'js/history/print-history.js', 'js/history/play-history.js', 'js/history/share.js', 'js/history/extras.js',
  'js/puzzles/new-puzzles-logic.js', 'js/puzzles/new-puzzles-online.js', 'js/puzzles/new-puzzles-print.js', 'js/puzzles/raetslio-logic.js', 'js/puzzles/raetslio-online.js', 'js/puzzles/new-puzzles-registry.js', 'js/rs-zoom.js',
  'js/escape.js', 'js/modes-init.js', 'js/pwa.js', 'js/rs-home.js', 'js/start.js', 'js/version.js', 'js/reminders.js', 'js/update-check.js', 'js/support-chat.js', 'js/stats.js', 'js/nav-config.js', 'js/favorit.js', 'js/app-menu.js', 'js/offline.js', 'js/account-utils.js', 'js/account.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => Promise.all(APP_FILES.map((f) => cache.add(new Request(f, { cache: 'reload' })).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const CDN_HOSTS = ['cdn.jsdelivr.net'];

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  /* Anmeldung und Datenbank (Supabase, Google) nie zwischenspeichern */
  if (url.origin === self.location.origin && (url.pathname.indexOf('/beta/answer/') === 0 || url.pathname.indexOf('/beta/hist/') === 0 || url.pathname === '/beta' || url.pathname.indexOf('/beta/') === 0)) return; /* Beta (eigener Service Worker) und Admin-Seiten nie zwischenspeichern */
  if (url.origin === self.location.origin && (url.pathname.indexOf('/beta/advent') === 0)) return; /* Adventskalender nie zwischenspeichern */
  if (url.hostname.endsWith('supabase.co') || url.hostname.endsWith('google.com') || url.hostname.endsWith('pwnedpasswords.com')) return;

  /* Eigene Dateien */
  if (url.origin === self.location.origin) {
    const store = (res) => { if (res && res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); } return res; };
    const fallback = () => caches.match(req, { ignoreSearch: true })
      .then((r) => r || (req.mode === 'navigate' ? caches.match(url.pathname).then((r2) => r2 || caches.match('sudoku/')) : undefined));
    if (req.mode === 'navigate') {
      /* Seiten (klein): Netzwerk zuerst, aber nach 3 s auf den Zwischenspeicher ausweichen (langsame Verbindung) */
      event.respondWith(new Promise((resolve) => {
        let done = false;
        const t = setTimeout(() => { fallback().then((r) => { if (r && !done) { done = true; resolve(r); } }); }, 3000);
        fetch(req).then((res) => { if (!done) { done = true; clearTimeout(t); resolve(store(res)); } else store(res); })
          .catch(() => { clearTimeout(t); if (!done) fallback().then((r) => { done = true; resolve(r || Response.error()); }); });
      }));
      return;
    }
    /* Skripte, Stile, Schriften, Symbole, Seitenkörper: sofort aus dem Zwischenspeicher (kein Warten auf das Netz).
       Neue Versionen kommen mit einer erhöhten VERSION (Installation lädt alles frisch). */
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((r) => r || fetch(req).then(store))
    );
    return;
  }

  /* Schriften und Bibliotheken von Fremdservern: Zwischenspeicher zuerst, im Hintergrund aktualisieren */
  if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const net = fetch(req).then((res) => {
          if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
          return res;
        }).catch(() => cached);
        return cached || net;
      })
    );
  }
});

/* Push-Benachrichtigungen (Admin-App): jede Nachricht muss angezeigt werden (iOS verlangt das). Tippen öffnet die passende Admin-Seite. */
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { body: event.data ? event.data.text() : '' }; }
  const badge = d.badge && self.navigator && self.navigator.setAppBadge ? self.navigator.setAppBadge(1).catch(() => {}) : null;
  event.waitUntil(Promise.all([badge, self.registration.showNotification(d.title || 'Rätslio Admin', {
    body: d.body || '', tag: d.tag || undefined, renotify: !!d.tag,
    icon: '/beta/icons/rl-192.png', badge: '/beta/icons/rl-192.png', data: { url: d.url || '/beta/answer/' }
  })]));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  try { if (self.navigator && self.navigator.clearAppBadge) self.navigator.clearAppBadge().catch(() => {}); } catch (e) {}
  const target = new URL((event.notification.data && event.notification.data.url) || '/beta/answer/', self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if ((target.indexOf('/beta/answer/') < 0 || new URL(c.url).pathname.indexOf('/beta/answer/') === 0) && 'focus' in c) { return c.focus().then(() => ('navigate' in c ? c.navigate(target) : undefined)).catch(() => self.clients.openWindow(target)); }
    }
    return self.clients.openWindow(target);
  }));
});
