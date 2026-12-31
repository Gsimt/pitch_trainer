'use strict';
const prefix = 'pitchlab:' + self.registration.scope + ':';
const version = prefix + 'v2';
const assets = ['./','./index.html','./app.js','./studio.js','./pitch.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
const urls = assets.map(path => new URL(path,self.registration.scope).href);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache=>cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})))));
});
self.addEventListener('activate', event => {
  event.waitUntil((async()=>{
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key!==version) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method!=='GET' || !urls.includes(event.request.url)) return;
  event.respondWith(caches.open(version).then(async cache=>(await cache.match(event.request)) || fetch(event.request)));
});
