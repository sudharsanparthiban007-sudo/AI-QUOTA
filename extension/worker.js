const site='https://limitly-rho.vercel.app/'
const storage=chrome.storage.local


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
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
 const {id,provider,metric,used}=message
 if(sender.url&&sender.url===chrome.runtime.getURL('popup.html')&&sender.id===chrome.runtime.id){
  if(!['ChatGPT','Claude','Gemini'].includes(provider)||metric!=='Percent'||!Number.isFinite(used)||used<0||used>100)return
  const key=crypto.randomUUID()
  storage.set({['send:'+key]:{id:key,time:Date.now(),provider,metric,used,limit:100,reset:null}})
   .then(()=>{reply(true);retry()},()=>reply(false))
  return true
 }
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
    const r=await chrome.runtime.sendNativeMessage('app.limitly.bridge',event)
    if(r?.ok!==true)throw Error()
   }catch{await chrome.action.setBadgeText({text:'!'});continue}
   await storage.remove(key)
  }
  if(Object.keys(await storage.get(null)).some(k=>k.startsWith('send:')))return
  await chrome.action.setBadgeText({text:''})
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
