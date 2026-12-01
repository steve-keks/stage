/// <reference lib="webworker" />
// Service worker: precaches the whole app for offline use and receives PDFs
// shared into the installed PWA (Web Share Target API).
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { db, newId } from './db/db';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: any };

// Share target first: workbox only answers GET requests, this handles the POST.
self.addEventListener('fetch', (event: FetchEvent) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'POST' || !url.pathname.endsWith('/share-target')) return;
  event.respondWith((async () => {
    const form = await event.request.formData();
    const files = form.getAll('pdf').filter((f): f is File => f instanceof File);
    await db.inbox.bulkAdd(files.map((f) => ({ id: newId(), name: f.name, data: f, createdAt: Date.now() })));
    return Response.redirect(new URL('./?share=1#/library', self.registration.scope).href, 303);
  })());
});

// Everything (incl. "/" and "/?share=1") is served from the precache.
precacheAndRoute(self.__WB_MANIFEST, { ignoreURLParametersMatching: [/.*/] });
cleanupOutdatedCaches();
self.skipWaiting();
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
