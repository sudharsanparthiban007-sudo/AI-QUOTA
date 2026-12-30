const providerRules={
 Antigravity:{origin:'https://antigravity.google.com',route:/^\//,metrics:['Gemini weekly','Gemini Pro','Gemini Flash','Claude models','GPT-OSS'],states:['setup']},
 Claude:{origin:'https://claude.ai',route:/^\/(?:settings\/usage\/?$|upgrade(?:\/|$))/,metrics:['Session','Weekly','Sonnet','Opus'],states:['restricted']},
 Gemini:{origin:'https://gemini.google.com',route:/^\/(?:u\/\d+\/)?usage\/?$/,metrics:['Current','Weekly']}
}
let providerTail=Promise.resolve()
function providerSnapshot(msg,sender,reply){
 if(msg?.type!=='provider-snapshot'||!Object.hasOwn(providerRules,msg.provider))return
 const {provider,status,rows}=msg,rule=providerRules[provider]
 const popup=sender.id===chrome.runtime.id&&sender.url===chrome.runtime.getURL('popup.html')
 if(!popup&&(sender.origin!==rule.origin||sender.frameId!==0||!sender.url||!rule.route.test(new URL(sender.url).pathname)))return
 const now=Date.now()
 if(!Array.isArray(rows)||rows.length>rule.metrics.length||!['observed','unsupported',...(rule.states||[])].includes(status)||
  (status==='observed')!==!!rows.length||rows.some(r=>!r||!rule.metrics.includes(r.metric)||
  !Number.isFinite(r.used)||r.used<0||r.used>100||!(r.reset===null||Number.isSafeInteger(r.reset)&&r.reset>now-5000&&r.reset<=now+8*86400000))||
  new Set(rows.map(r=>r.metric)).size!==rows.length)return
 providerTail=providerTail.then(async()=>{
  const key='quota'+provider,watch='watch'+provider
  const data=await chrome.storage.local.get([key,watch,'desktop'])
  if(!popup&&!data[watch])return false
  const history=data[key]?.history||[],updates={}
  for(const {metric,used,reset} of rows){
   const last=history.find(r=>r.metric===metric)
   const same=last&&last.used===used&&(!last.reset||last.reset>now)&&
    ((reset===null&&last.reset===null)||(last.reset&&reset&&Math.abs(last.reset-reset)<90000))
   if(same&&(!data.desktop||last.queued)){last.time=now;continue}
   const row={id:crypto.randomUUID(),provider,metric,used,limit:100,reset,time:now}
   if(data.desktop)updates['send:'+row.id]=row
   history.unshift({...row,queued:!!data.desktop})
  }
  const queued=Object.keys(updates).length
  updates[key]={status,time:now,metrics:rows.map(r=>r.metric),history:history.slice(0,500)}
  await chrome.storage.local.set(updates)
  if(queued)retry()
  return true
 }).catch(()=>false)
 providerTail.then(reply)
 return true
}
chrome.runtime.onMessage.addListener(providerSnapshot)
