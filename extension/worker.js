if(typeof importScripts==='function')importScripts('plan-worker.js','provider-worker.js','credit-worker.js','alerts.js')
const site='https://limitly-rho.vercel.app/'
const storage=chrome.storage.local


// The hosted dashboard and optional SQLite mirror consume independent queues.
async function record(id,activity={}){
 const event={id,time:Date.now(),...activity}
 const {desktop}=await storage.get('desktop')
 const updates={['web:'+id]:event}
 if(desktop)updates['send:'+id]=event
 await storage.set(updates)
 if(desktop)retry()
 else await chrome.action.setBadgeText({text:''})
}
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
 if(message?.type==='provider-snapshot'||message?.type==='credit-label')return
 const {id,provider,metric,used}=message
 const popup=sender.url&&sender.url===chrome.runtime.getURL('popup.html')&&sender.id===chrome.runtime.id
 const allowed=({'https://claude.ai':'Claude','https://chatgpt.com':'ChatGPT','https://gemini.google.com':'Gemini'})[sender.origin]
 if(message.type==='chat-send'){
  if(!['Gemini','Claude'].includes(allowed)||sender.frameId!==0||typeof id!=='string'||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))return
  const key='activity'+allowed
  storage.get(key).then(async state=>{
   if(!state[key])return false
   await record(id,{provider:allowed,metric:'Messages',quantity:1})
   return true
  }).then(reply,()=>reply(false))
  return true
 }
 if(popup||provider&&provider===allowed&&sender.frameId===0){
  if(!popup&&provider==='Claude'&&!/^https:\/\/claude\.ai\/settings\/usage\/?([?#].*)?$/.test(sender.url))return
  if(!['ChatGPT','Claude','Gemini'].includes(provider)||metric!=='Percent'||!Number.isFinite(used)||used<0||used>100)return
  const marker='last'+provider
  ;(async()=>{
   const state=await storage.get(['desktop','watch'+provider,marker])
   if(!state.desktop||!popup&&!state['watch'+provider])return false
   const last=state[marker],time=Date.now()
   if(last?.used===used&&time-last.time<60000)return true
   const key=crypto.randomUUID()
   await storage.set({[marker]:{used,time},['send:'+key]:{id:key,time,provider,metric,used,limit:100,reset:null}})
   retry()
   return true
  })().then(reply,()=>reply(false))
  return true
 }
 if(sender.origin!=='https://chatgpt.com'||sender.frameId!==0||
    typeof id!=='string'||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))return
 const activity=message.type==='activity'
 if(activity&&(!['Upload','Generation'].includes(metric)||!Number.isInteger(message.quantity)||message.quantity<1||message.quantity>20))return
 record(id,activity?{provider:'ChatGPT',metric,quantity:message.quantity}:{}).then(()=>reply(true),()=>{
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
 if(chrome.scripting){
  const scripts=await chrome.scripting.getRegisteredContentScripts()
  for(const {id} of scripts)if(['watchgemini','watchclaude'].includes(id))await chrome.scripting.updateContentScripts([{id,js:['provider-read.js','provider-watch.js']}])
 }
 await retry()
})

// Direct reads require explicit local configuration and browser opt-in.
async function syncLocalCodex(){
 const enabled=async()=>{
  const {desktop,planEnabled}=await storage.get(['desktop','planEnabled'])
  return desktop&&planEnabled!==false
 }
 if(!await enabled()){
  await chrome.alarms.clear('local-codex')
  await storage.remove(['localCodex','localClaude'])
  return
 }
 if(!await chrome.alarms.get('local-codex'))await chrome.alarms.create('local-codex',{periodInMinutes:2})
 try{
  const {directLimits}=await storage.get('directLimits')
  const reply=await chrome.runtime.sendNativeMessage('app.limitly.bridge',{type:directLimits?'provider-quota':'local-quota'})
  if(!!(await storage.get('directLimits')).directLimits!==!!directLimits)return
  if(directLimits&&await enabled())await storage.set({localClaude:reply?.localClaude||[]})
  else await storage.remove('localClaude')
  if(await enabled())await storage.set({localCodex:reply?.localCodex??null})
 }catch{await storage.remove(['localCodex','localClaude'])}
}
if(typeof importScripts==='function'){
 chrome.runtime.onStartup.addListener(syncLocalCodex)
 chrome.runtime.onInstalled.addListener(syncLocalCodex)
 chrome.alarms.onAlarm.addListener(a=>{if(a.name==='local-codex')syncLocalCodex()})
 chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local'&&(changes.desktop||changes.planEnabled||changes.directLimits))syncLocalCodex()
 })
}
