// Enabled per provider by an explicit permission action in Options.
(()=>{
 const provider=({'https://chatgpt.com':'ChatGPT','https://claude.ai':'Claude','https://gemini.google.com':'Gemini'})[location.origin]
 if(!provider||window.top!==window)return
 let previous='',timer
 async function collect(){
  if(document.hidden)return
  const settings=await chrome.storage.local.get(['desktop','watch'+provider])
  if(!settings.desktop||!settings['watch'+provider])return
  const data=scan(provider,false)
  if(!data){previous='';return}
  const signature=JSON.stringify(data)
  if(signature===previous)return
  if(await chrome.runtime.sendMessage({provider,...data}))previous=signature
 }
 function refresh(){
  if(timer)return
  timer=setTimeout(()=>{timer=null;collect().catch(()=>{})},800)
 }
 const observer=new MutationObserver(refresh)
 observer.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-valuenow','value','aria-label']})
 document.addEventListener('visibilitychange',refresh)
 chrome.storage.onChanged.addListener(refresh)
 refresh()
})()
