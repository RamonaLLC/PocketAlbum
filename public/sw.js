// Cache only the public offline screen and app mark. Never store the
// authenticated application shell, account API payloads, messages or photos.
const OFFLINE_CACHE='pocketalbum-offline-v1';
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(OFFLINE_CACHE).then(cache=>cache.addAll(['/offline.html','/icons/icon-192.png'])).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('pocketalbum-offline-')&&key!==OFFLINE_CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin)return;
  if(url.pathname==='/icons/icon-192.png' || url.pathname==='/offline.html'){
    event.respondWith(fetch(event.request).catch(()=>caches.match(url.pathname)));
    return;
  }
  if(event.request.mode==='navigate'&&!url.pathname.startsWith('/api/')&&!url.pathname.startsWith('/.well-known/')){
    event.respondWith(fetch(event.request).catch(()=>caches.match('/offline.html')));
  }
});
