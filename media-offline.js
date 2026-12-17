const name='flny-media-v3',home=new URL('./',self.location).href;
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.add(new Request(home,{cache:'reload'}))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(Promise.all([self.clients.claim(),caches.delete('flny-media-v1'),caches.delete('flny-media-v2')])));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.mode!=='navigate'||r.method!=='GET'||u.origin!==location.origin||!['/','/index.html'].includes(u.pathname))return;
 e.respondWith((async()=>{const cache=await caches.open(name);try{const res=await fetch(r);if(res.ok&&!u.search&&!res.redirected){try{await cache.put(home,res.clone())}catch{}}return res}catch{return (await cache.match(home))||Response.error()}})())
});