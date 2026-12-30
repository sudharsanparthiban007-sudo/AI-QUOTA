const creditSites={'https://chatgpt.com':'ChatGPT','https://gemini.google.com':'Gemini','https://claude.ai':'Claude','https://antigravity.google.com':'Antigravity'}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(msg?.type!=='credit-label'||sender.frameId!==0||!Object.hasOwn(creditSites,sender.origin))return
 const name=creditSites[sender.origin],amount=msg.amount
 if(!Number.isFinite(amount)||amount<0||amount>1e12)return
 const key='inline'+name
 chrome.storage.local.get(key).then(async settings=>{
  if(!settings[key])return false
  await chrome.storage.local.set({['balance'+name]:{amount,time:Date.now()}})
  return true
 }).then(reply,()=>reply(false))
 return true
})
