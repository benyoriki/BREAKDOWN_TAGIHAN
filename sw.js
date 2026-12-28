const C='breakdown-tagihan-v5';
self.oninstall=e=>e.waitUntil(caches.open(C).then(c=>c.addAll(['./','index.html','baru.css','baru.js','manifest.json','premium.js','premium.css','exceljs.min.js','icons/icon-192.png','icons/icon-512.png','icons/icon-maskable-512.png'].map(u=>new Request(u,{cache:'reload'})))).then(()=>skipWaiting()));
self.onactivate=e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('breakdown-')&&n!==C).map(n=>caches.delete(n)))).then(()=>clients.claim()));
self.onfetch=e=>{if(e.request.method!=='GET')return;e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok){const k=r.clone();caches.open(C).then(c=>c.put(e.request,k))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(m=>m||caches.match('index.html'))))};
