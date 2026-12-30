const cacheName='limitly-shell-__VERSION__'
const assets=['/','/manifest.webmanifest','/icon-192.png','/icon-512.png','/connections.js','/mobile.js','/transfer.js','/drive.js']
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(cacheName)
 await cache.addAll(assets.map(path=>new Request(path,{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('limitly-shell-')&&key!==cacheName)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url)
 if(request.method!=='GET'||url.origin!==self.location.origin||url.search||!assets.includes(url.pathname))return
 event.respondWith((async()=>{
  try{
   const response=await fetch(request)
   if(response.ok)return response
  }catch{}
  return (await caches.open(cacheName)).match(url.pathname).then(r=>r||Response.error())
 })())
})
