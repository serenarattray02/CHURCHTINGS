// Cache the public offline shell atomically; activate updates as soon as it is complete.
const version='flny-media-v17'
const files=['/','/qrcode.js','/qrcode.js?v=16','/workspace.js','/workspace.js?v=16','/studio.css','/studio.css?v=17','/manifest.webmanifest','/camera.webp','/icon-192.png','/icon-512.png']
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(version)
 await cache.addAll(files.map(path=>new Request(path,{cache:'reload',credentials:'omit'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('flny-media-v')&&key!==version)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url)
 if(req.method!=='GET'||url.origin!==location.origin||req.headers.has('authorization'))return
 // Never intercept auth/recovery query parameters or cache authenticated responses.
 const path=url.pathname==='/index.html'?'/':url.pathname
 if(req.mode==='navigate'&&path==='/'&&!url.search){
  event.respondWith((async()=>{
   try{const response=await fetch(req,{cache:'no-store'});if(response.ok)return response
    return (await (await caches.open(version)).match('/'))||response
   }catch(error){const cached=await (await caches.open(version)).match('/');if(cached)return cached;throw error}
  })())
  return
 }
 const key=path+url.search
 if(!files.includes(key))return
 event.respondWith((async()=>{
  const cached=await (await caches.open(version)).match(key)
  return cached||fetch(req)
 })())
})
