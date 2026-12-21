// Only the CodeCalc navigation falls back to its installed, same-site playground.
// Other pages, API calls, keys and even the hub HTML never enter a cache here.
self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.mode !== 'navigate' ||
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname !== '/codecalc/try/'
  )
    return;
  event.respondWith(
    fetch(request).catch(() => Response.redirect('https://sandbox.the40thieves.dev/codecalc/')),
  );
});
