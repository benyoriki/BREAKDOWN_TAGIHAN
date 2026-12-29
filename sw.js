// Breakdown Tagihan v14: buka dari cache (cepat, bisa offline), perbarui saat ada internet
const C='breakdown-tagihan-v14';
const ASET=['index.html','tampilan.css','baru.js','premium.js','pwa.js','exceljs.min.js','manifest.json','favicon.ico','icons/apple-touch-icon.png','icons/icon-192.png','icons/icon-512.png','icons/icon-maskable-512.png'];
const url=u=>new URL(u,self.registration.scope).href;
const ambil=u=>fetch(url(u),{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error(u);return r});
self.oninstall=e=>e.waitUntil(caches.open(C).then(c=>Promise.all(ASET.map(u=>ambil(u).then(r=>c.put(url(u),r))))).then(()=>skipWaiting()));
self.onactivate=e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('breakdown-')&&n!==C).map(n=>caches.delete(n)))).then(()=>clients.claim()));
self.onfetch=e=>{const q=e.request;if(q.method!=='GET')return;const u=new URL(q.url);u.search=u.hash='';
const k=u.href===self.registration.scope?url('index.html'):u.href;
if(ASET.some(a=>url(a)===k))e.respondWith(caches.open(C).then(c=>c.match(k)).then(m=>m||fetch(q)))};
// ambil semua file terbaru; cache hanya diganti kalau SEMUA berhasil diunduh
async function periksa(){const c=await caches.open(C),baru=await Promise.all(ASET.map(async u=>{const r=await ambil(u),a=new Uint8Array(await r.clone().arrayBuffer()),m=await c.match(url(u)),b=m&&new Uint8Array(await m.arrayBuffer());
return{u,r,beda:!b||a.length!==b.length||a.some((x,i)=>x!==b[i])}}));
const ubah=baru.filter(x=>x.beda);await Promise.all(ubah.map(x=>c.put(url(x.u),x.r)));return ubah.length>0}
self.onmessage=e=>{if(e.data!=='periksa')return;const balas=h=>e.source.postMessage(h);e.waitUntil(periksa().then(b=>balas(b?'baru':'terkini'),()=>balas('gagal')))};
