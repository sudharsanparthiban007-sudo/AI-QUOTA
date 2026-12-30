// Observe structural signals only. Never read the composer or message text.
(()=>{
 const editor='#prompt-textarea, [data-testid="composer-text-input"], main [contenteditable="true"][role="textbox"], form [contenteditable="true"], main textarea'
 const send='[data-testid="send-button"],button[aria-label="Send prompt" i],button[aria-label="Send message" i],#composer-submit-button'
 const stop='[data-testid="stop-button"],button[aria-label="Stop generating" i],button[aria-label="Stop streaming" i]'
 const markers=['[data-message-author-role="user"]','[data-turn="user"]','[data-testid^="conversation-turn-"]','main article']
 const counts=()=>markers.map(selector=>document.querySelectorAll(selector).length)
 let pending,timer,lastSend=-Infinity
 function check(){
  if(!pending)return
  if(Date.now()>pending.until){pending=null;clearInterval(timer);return}
  const grew=counts().some((n,i)=>n>pending.counts[i])
  const started=!pending.busy&&!!document.querySelector(stop)
  const created=!pending.inChat&&/\/c\/[^/]+/.test(location.pathname)
  if(!grew&&!started&&!created)return
  lastSend=Date.now()
  const {id}=pending
  pending=null
  clearInterval(timer)
  chrome.runtime.sendMessage({id}).catch(()=>console.warn('Limitly disconnected. Reload ChatGPT.'))
 }
 function watch(e){
  if(!e.isTrusted||!e.target?.closest)return
  if(e.type==='keydown'){
   if(e.key!=='Enter'||e.shiftKey||e.isComposing||e.repeat||!e.target.closest(editor))return
  }else if(e.type==='submit'){
   if(!e.target.querySelector(editor))return
  }else{
   if(e.type==='pointerdown'&&e.button!==0)return
   const button=e.target.closest(send)
   if(!button||button.disabled||button.matches(stop+', [aria-disabled="true"], [data-testid="voice-button"]'))return
  }
  // A single send can fire pointerdown, click and submit in succession.
  if(Date.now()-lastSend<600||(pending&&Date.now()-pending.at<800))return
  const at=Date.now()
  pending={at,id:crypto.randomUUID(),counts:counts(),busy:!!document.querySelector(stop),
   inChat:/\/c\/[^/]+/.test(location.pathname),until:at+30000}
  clearInterval(timer)
  timer=setInterval(check,350)
 }
 for(const type of ['keydown','pointerdown','click','submit'])window.addEventListener(type,watch,true)
 new MutationObserver(check).observe(document.documentElement,{childList:true,subtree:true,attributes:true,
  attributeFilter:['data-message-author-role','data-turn','data-testid','aria-label']})
})()

