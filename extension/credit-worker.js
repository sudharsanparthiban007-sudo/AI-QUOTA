
const inlineMetrics={
 ChatGPT:['5-hour','Weekly'],
 Claude:['5-hour','Weekly','Session','Sonnet','Opus'],
 Gemini:['Current','Weekly'],
 Antigravity:['Gemini weekly','Gemini Pro','Gemini Flash','Claude models','GPT-OSS']
}
async function saveLimits(name,rows){
 const allowed=inlineMetrics[name],key='normal'+name,flag='inline'+name
 if(!Array.isArray(rows)||!rows.length||rows.length>allowed.length||
   rows.some(r=>!r||!allowed.includes(r.metric)||!Number.isFinite(r.used)||r.used<0||r.used>100)||
   new Set(rows.map(r=>r.metric)).size!==rows.length)return false
 const data=await chrome.storage.local.get([key,flag])
 if(!data[flag])return false
 const time=Date.now(),updated=rows.map(({metric,used})=>({metric,used,time,reset:null}))
 const prior=(data[key]||[]).filter(r=>!updated.some(u=>u.metric===r.metric))
 await chrome.storage.local.set({[key]:updated.concat(prior)})
 return true
}
const creditSites={'https://chatgpt.com':'ChatGPT','https://gemini.google.com':'Gemini','https://claude.ai':'Claude','https://antigravity.google.com':'Antigravity'}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(!['normal-limits','credit-label'].includes(msg?.type)||sender.frameId!==0||!Object.hasOwn(creditSites,sender.origin))return
 const name=creditSites[sender.origin],amount=msg.amount
 if(msg.type==='normal-limits'){
  saveLimits(name,msg.rows).then(reply,()=>reply(false))
  return true
 }
 if(!Number.isFinite(amount)||amount<0||amount>1e12)return
 const key='inline'+name
 chrome.storage.local.get(key).then(async settings=>{
  if(!settings[key])return false
  await chrome.storage.local.set({['balance'+name]:{amount,time:Date.now()}})
  return true
 }).then(reply,()=>reply(false))
 return true
})
