const site='https://limitly-rho.vercel.app/'
const storage=chrome.storage.local
chrome.action.onClicked.addListener(()=>chrome.tabs.create({url:site}))

// The hosted dashboard and optional SQLite mirror consume independent queues.
async function record(id){
 const event={id,time:Date.now()}
 const {desktop}=await storage.get('desktop')
 const updates={['web:'+id]:event}
 if(desktop)updates['send:'+id]=event
 await storage.set(updates)
 if(desktop)retry()
 else await chrome.action.setBadgeText({text:''})
}
chrome.runtime.onMessage.addListener(({id},sender,reply)=>{
 if(sender.origin!=='https://chatgpt.com'||sender.frameId!==0||
    typeof id!=='string'||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))return
 record(id).then(()=>reply(true),()=>{
  chrome.action.setBadgeText({text:'!'})
  reply(false)
 })
 return true
})

let tail=Promise.resolve()
function retry(){
 tail=tail.then(async()=>{
  const queue=Object.entries(await storage.get(null)).filter(([key])=>key.startsWith('send:'))
  if(queue.length && !await chrome.alarms.get('retry'))
   await chrome.alarms.create('retry',{periodInMinutes:1})
  for(const [key,event] of queue){
   try{
    const r=await fetch('http://127.0.0.1:14767/observe',{method:'POST',
     headers:{'Content-Type':'application/json'},body:JSON.stringify(event),signal:AbortSignal.timeout(5000)})
    if(!r.ok||await r.json()!==true)return
   }catch{return}
   await storage.remove(key)
  }
  await chrome.alarms.clear('retry')
 }).catch(()=>chrome.action.setBadgeText({text:'!'}))
 return tail
}
chrome.alarms.onAlarm.addListener(a=>{if(a.name==='retry')retry()})
chrome.runtime.onStartup.addListener(retry)
chrome.runtime.onInstalled.addListener(async details=>{
 if(details.previousVersion?.startsWith('1.'))await storage.set({desktop:true})
 await retry()
})
