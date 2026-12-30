// Only read short, explicit balances in application controls outside conversation regions.
function creditLabel(root){
 const amounts=new Set()
 const selector='header button, nav button, aside button, [role="toolbar"] button, [role="banner"] [role="status"], nav [role="status"], header [role="status"]'
 for(const el of root.querySelectorAll(selector)){
  if(el.closest('article,main,[role="log"],[role="feed"],[contenteditable="true"],[data-message-author-role],a')||
    !el.getClientRects().length||!el.checkVisibility({visibilityProperty:true,opacityProperty:true}))continue
  for(const label of [el.getAttribute('aria-label'),el.getAttribute('title'),el.innerText]){
   if(!label||label.length>70)continue
   const text=label.replace(/\s+/g,' ').trim()
   const match=/^(?:AI )?credits? (?:remaining|left|balance)\s*:?\s*(\d+(?:\.\d+)?)$/i.exec(text)||
    /^(\d+(?:\.\d+)?) (?:AI )?credits? (?:remaining|left|available)$/i.exec(text)
   if(match&&Number(match[1])<=1e12)amounts.add(Number(match[1]))
  }
 }
 return amounts.size===1?[...amounts][0]:null
}
if(typeof window!=='undefined')(()=>{
 if(window.limitlyCreditsStarted)return
 window.limitlyCreditsStarted=true
 let last=null
 async function sample(){
  if(document.hidden||!chrome.runtime?.id||/\/usage(?:\/|$)/.test(location.pathname))return
  const amount=creditLabel(document)
  if(amount===null||last===amount)return
  try{if(await chrome.runtime.sendMessage({type:'credit-label',amount}))last=amount}catch{}
 }
 document.addEventListener('visibilitychange',sample)
 setInterval(sample,5000)
 sample()
})()
