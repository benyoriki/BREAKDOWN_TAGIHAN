'use strict';
// Offline + pembaruan otomatis
(()=>{
const pil=document.createElement('div');pil.id='net';pil.hidden=true;document.body.append(pil);
let timer,menunggu=false,manual=false,terakhir=0;
const tampil=(teks,jenis,lama,aksi)=>{clearTimeout(timer);pil.className=jenis;pil.textContent=teks;pil.onclick=aksi||null;pil.hidden=false;if(lama)timer=setTimeout(()=>pil.hidden=true,lama)};
const offline=()=>tampil('Mode offline, data tetap tersimpan','off');
// jangan memuat ulang saat pengguna sedang mengisi sesuatu
const sibuk=()=>document.querySelector('dialog[open]')||document.activeElement?.matches('input,textarea')||[...document.querySelectorAll('#app form:not(#login):not(#filter) input')].some(i=>i.value!==i.defaultValue);
const muat=()=>{if(sibuk()){menunggu=true;return tampil('Versi baru siap. Ketuk untuk memuat ulang','new',0,()=>location.reload())}
tampil('Memperbarui aplikasi…','new');setTimeout(()=>location.reload(),900)};
addEventListener('hashchange',()=>{if(menunggu)setTimeout(muat,100)});
const bisa='serviceWorker' in navigator&&/^https?:/.test(location.protocol);
const periksa=async paksa=>{if(!bisa||!navigator.onLine||(!paksa&&Date.now()-terakhir<6e4))return;terakhir=Date.now();const r=await navigator.serviceWorker.ready;r.update().catch(()=>0);r.active.postMessage('periksa')};
A.cek=()=>{if(!bisa)say('Pembaruan otomatis aktif jika dibuka lewat alamat https.');else if(!navigator.onLine)say('Sedang offline. Akan dicek saat tersambung.');else{manual=true;say('Memeriksa pembaruan…');periksa(true)}return 1};
addEventListener('offline',offline);
addEventListener('online',()=>{tampil('Tersambung kembali','on',3000);periksa(true)});
if(!navigator.onLine)offline();
if(!bisa)return;
const sw=navigator.serviceWorker,sudahAda=!!sw.controller;
sw.addEventListener('message',e=>{if(e.data==='baru')muat();else if(manual)say(e.data==='terkini'?'Aplikasi sudah versi terbaru.':'Gagal memeriksa. Coba lagi nanti.');manual=false});
sw.addEventListener('controllerchange',()=>{if(sudahAda)muat()});
sw.register('sw.js',{updateViaCache:'none'}).then(()=>periksa(true)).catch(()=>0);
navigator.storage?.persist?.().catch(()=>0);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)periksa()});
setInterval(periksa,18e5);
})();
