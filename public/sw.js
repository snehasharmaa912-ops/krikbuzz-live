// Network first; the last good page and scorecard are served when offline.
const KEEP=['/','/api/matches/demo/card','/api/matches','/manifest.json'];
self.addEventListener('install',e=>e.waitUntil(caches.open('v1').then(c=>c.addAll(KEEP)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(clients.claim()));
self.addEventListener('fetch',e=>{
  const p=new URL(e.request.url).pathname;
  if(e.request.method!=='GET'||!KEEP.includes(p))return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open('v1').then(c=>c.put(p,copy));}return r;}).catch(()=>caches.match(p)));
});
self.addEventListener('push',e=>e.waitUntil(self.registration.showNotification('Krikbuzz Live',{body:e.data.text(),icon:'/icon.svg'})));
