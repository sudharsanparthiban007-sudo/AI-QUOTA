// Optional adapters for normal chat pages. Do not inspect message bodies.
(()=>{
 if(window.limitlyActivity)return
 window.limitlyActivity=true
 const gemini=location.origin==='https://gemini.google.com'
 if(!gemini&&location.origin!=='https://claude.ai')return
 const editor=gemini?'rich-textarea [contenteditable="true"]':'[data-testid="chat-input"],div.ProseMirror[contenteditable="true"]'
 const send=gemini?'button.send-button,button[aria-label="Send message" i]':'button[data-testid="send-button"],button[aria-label="Send message" i]'
 const turns=gemini?'user-query, [data-test-id="user-query"]':'[data-testid="user-message"]'
 const chat=()=>gemini?/^\/(?:u\/\d+\/)?app(?:\/|$)/.test(location.pathname):/^\/(?:new|chat)(?:\/|$)/.test(location.pathname)
 let pending,last=-Infinity
 function check(){
  if(!pending)return
  if(!chat()||Date.now()>pending.end){pending=null;return}
  if(document.querySelectorAll(turns).length<=pending.count)return
  const {id}=pending
  last=Date.now()
  pending=null
  chrome.runtime.sendMessage({type:'chat-send',id}).catch(()=>{})
 }
 function arm(e){
  if(!e.isTrusted||!chat()||!e.target?.closest||Date.now()-last<600)return
  if(e.type==='keydown'){
   if(e.key!=='Enter'||e.shiftKey||e.isComposing||e.repeat||!e.target.closest(editor))return
  }else{
   const button=e.target.closest(send)
   if(!button||button.disabled||button.matches('[aria-disabled="true"]'))return
  }
  if(pending&&pending.end>Date.now()+29200)return
  pending={id:crypto.randomUUID(),count:document.querySelectorAll(turns).length,end:Date.now()+30000}
 }
 window.addEventListener('keydown',arm,true)
 window.addEventListener('click',arm,true)
 new MutationObserver(check).observe(document.documentElement,{childList:true,subtree:true})
})()
