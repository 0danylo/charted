// The web version used to be a Flutter app that installed an offline cache under this name.
// Browsers that still have it fetch this file on their next visit: it clears the Flutter
// caches, removes itself and reloads the page so the current version shows.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of ['flutter-app-manifest', 'flutter-temp-cache', 'flutter-app-cache']) await caches.delete(key);
    await self.registration.unregister();
    for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url);
  })());
});
