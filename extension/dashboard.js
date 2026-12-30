// This isolated content script runs only on the production dashboard.
const storage=chrome.storage.local
function signal(state){
 document.documentElement.dataset.limitly=state
 document.dispatchEvent(new Event('limitly-sync'))
}
async function drain(){
 try{
  await navigator.locks.request('limitly-import',async()=>{
   const pending=Object.entries(await storage.get(null)).filter(([key])=>key.startsWith('web:'))
   if(!pending.length)return
   const data=JSON.parse(localStorage.getItem('limitly.manual')||'{"goal":0,"events":[]}')
   const ids=new Set(data.events.map(e=>e.id))
   for(const [, {id,time}] of pending){
    if(!ids.has(id))data.events.push({id,time,source:'Observed'})
   }
   data.events.sort((a,b)=>b.time-a.time)
   localStorage.setItem('limitly.manual',JSON.stringify(data))
   await storage.remove(pending.map(([key])=>key))
  })
  signal('connected')
 }catch{signal('pending')}
}
chrome.storage.onChanged.addListener((changes,area)=>{
 if(area==='local'&&Object.keys(changes).some(k=>k.startsWith('web:')&&changes[k].newValue))drain()
})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)drain()})
drain()
