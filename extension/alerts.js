// Only use already observed balances. No provider network or tab access.
const alertKeys=['planHistory','planEnabled','localCodex','quotaGemini','quotaClaude','quotaAntigravity','alertsEnabled']
function alertRows(data){
 const rows=[]
 function latest(name,history,metrics){
  const seen=new Set()
  for(const r of history||[]){
   if(seen.has(r.metric)||metrics&&!metrics.includes(r.metric))continue
   seen.add(r.metric)
   rows.push({...r,name})
  }
 }
 if(data.planEnabled!==false){
  latest('ChatGPT + Codex',data.planHistory)
  if(data.localCodex)latest('Codex on this PC',data.localCodex.rows.map(r=>({...r,time:data.localCodex.time})))
 }
 for(const name of ['Gemini','Claude','Antigravity']){
  const q=data['quota'+name]
  if(q?.status==='observed')latest(name,q.history,q.metrics)
 }
 return rows
}
let alertTail=Promise.resolve()
function checkAlerts(){
 alertTail=alertTail.then(async()=>{
  const data=await chrome.storage.local.get([...alertKeys,'notified'])
  if(!data.alertsEnabled||!await chrome.permissions.contains({permissions:['notifications']})){
   await chrome.alarms.clear('quota-resets')
   return
  }
  const now=Date.now(),notified={}
  let next=Infinity
  for(const r of alertRows(data)){
   const id=r.name+' '+r.metric,old=data.notified?.[id]
   const reset=r.reset&&r.reset<=now
   if(r.reset>now)next=Math.min(next,r.reset)
   const level=reset?'reset':[95,90,80].find(n=>r.used>=n)
   if(!level)continue
   const same=old&&old.level===level&&Math.abs((old.reset||0)-(r.reset||0))<120000
   if(!same){
    if(reset?now-r.reset>3600000:now-r.time>900000)continue
    await chrome.notifications.create('limitly-'+id,{type:'basic',iconUrl:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAAhklEQVR4nO3ZsRGAIBBEUYqzEhu3FI0dEE8Jbhc+M5sR/JdC2bejOC968UzaECAr+hPGJf4R4RTfRLjFVwjH+BsCgAogO+Y3Yk1A7wAAAAAAAAAAAAAAAAAAgCzA6AEAAACABQBCA5C9eZ7XASgAnBDzfrOqI0If3aqIZmcPoIB5bYsCZHcB7eksAkDBC3YAAAAASUVORK5CYII=',title:id,
     message:reset?'The recorded reset time has passed. Check for a fresh reading.':level+'% threshold reached. Last observed usage was '+r.used+'%.'})
   }
   notified[id]={level,reset:r.reset}
  }
  await chrome.storage.local.set({notified})
  if(Number.isFinite(next))await chrome.alarms.create('quota-resets',{when:next})
  else await chrome.alarms.clear('quota-resets')
 }).catch(()=>console.warn('Limitly could not update notifications. Check notification permissions.'))
 return alertTail
}
chrome.storage.onChanged.addListener((changes,area)=>{
 if(area==='local'&&alertKeys.some(k=>changes[k]))checkAlerts()
})
chrome.alarms.onAlarm.addListener(a=>{if(a.name==='quota-resets')checkAlerts()})
chrome.runtime.onStartup.addListener(checkAlerts)
chrome.runtime.onInstalled.addListener(checkAlerts)
