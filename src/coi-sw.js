// Cross-origin isolation for the wall studio only. GitHub Pages cannot send headers, so this service worker adds
// COOP / COEP (credentialless) to the studio pages' own HTML and to same-origin worker scripts. An isolated page may use
// SharedArrayBuffer, so the AI that reads a visitor's photo runs on several cores (measured 3x faster on the depth step).
// Everything else passes through untouched. Not registered on Safari / iOS (no 'credentialless' there).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  const page = r.mode === 'navigate' && /\/experience\/(index\.html)?$/.test(u.pathname);
  const worker = r.destination === 'worker' && u.origin === location.origin;
  if (!page && !worker) return;
  e.respondWith(fetch(r).then((res) => {
    if (!res || res.status !== 200 || res.type === 'opaqueredirect') return res;
    const h = new Headers(res.headers);
    h.set('Cross-Origin-Embedder-Policy', 'credentialless');
    h.set('Cross-Origin-Opener-Policy', 'same-origin');
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  }).catch(() => fetch(r)));
});
