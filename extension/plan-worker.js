let planTail=Promise.resolve()
function acceptPlan(message,sender,reply){
 if(message?.type!=='plan'||sender.frameId!==0||sender.origin!=='https://chatgpt.com'||
 !/^https:\/\/chatgpt\.com\/(?:codex\/)?settings\/usage\/?([?#].*)?$/.test(sender.url))return
 const rows=message.rows,now=Date.now()
 if(!Array.isArray(rows)||rows.length<1||rows.length>2||
 rows.some(r=>!r||!['5-hour','Weekly'].includes(r.metric)||!Number.isFinite(r.used)||r.used<0||r.used>100||
 !(r.reset===null||Number.isSafeInteger(r.reset)&&r.reset>now-5000&&r.reset<=now+8*86400000))||
 new Set(rows.map(r=>r.metric)).size!==rows.length)return
 planTail=planTail.then(async()=>{
  const {desktop,planHistory=[],planEnabled}=await chrome.storage.local.get(['desktop','planHistory','planEnabled'])
  if(planEnabled===false)return false
  const updates={}
  for(const {metric,used,reset} of rows){
   const previous=planHistory.find(r=>r.metric===metric)
   const tolerance=metric==='Weekly'?3600000:60000
   const sameWindow=previous&&(!previous.reset||previous.reset>now)&&
    (reset===null||previous.reset!==null&&Math.abs(previous.reset-reset)<=tolerance)
   const row={id:crypto.randomUUID(),time:now,provider:'Codex',metric,used,limit:100,reset:sameWindow?previous.reset:reset}
   if(sameWindow&&previous.used===used&&(!desktop||previous.queued)){
    previous.time=now
    continue
   }
   planHistory.unshift({...row,queued:!!desktop})
   if(desktop)updates['send:'+row.id]=row
  }
  updates.planHistory=planHistory.slice(0,500)
  await chrome.storage.local.set(updates)
  if(desktop&&Object.keys(updates).length>1)retry()
  return true
 }).catch(()=>false)
 planTail.then(reply)
 return true
}
chrome.runtime.onMessage.addListener(acceptPlan)
