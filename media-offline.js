// Keep one atomic public shell. A new worker waits for open tabs to close.
const version='flny-media-v13'
const files=['/','/qrcode.js','/workspace.js','/studio.css','/manifest.webmanifest','/camera.webp','/icon-192.png','/icon-512.png']
self.addEventListener('install',event=>event.waitUntil(
 caches.open(version).then(cache=>cache.addAll(files.map(path=>new Request(path,{cache:'reload',credentials:'omit'}))))
))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('flny-media-v')&&key!==version)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url)
 if(req.method!=='GET'||url.origin!==location.origin||url.search||req.headers.has('authorization'))return
 const path=url.pathname==='/index.html'?'/':url.pathname
 if(!files.includes(path))return
 event.respondWith((async()=>{
  const cached=await (await caches.open(version)).match(path)
  return cached||fetch(req)
 })())
})
