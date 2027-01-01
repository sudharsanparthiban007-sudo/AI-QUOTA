
function visibleLimits(labels){
 const rows=new Map(),conflicts=new Set()
 for(const text of labels){
  const match=/^(5[- ‐‑–]hour|weekly|current session|current usage|all models|sonnet only|opus only|gemini models weekly|gemini pro|gemini flash|claude models|gpt-oss)(?: usage)?(?: limit| quota)?(?: remaining)?\s*[:·-]?\s*(\d{1,3}(?:[.,]\d+)?)\s*%\s*(left|remaining|used)?$/i.exec(text)
  if(!match||!match[3]&&!/\bremaining\b/i.test(text)||/remaining.*% *used/i.test(text))continue
  const metric=match[1].startsWith('5')?'5-hour':({'weekly':'Weekly','current session':'Session','current usage':'Current','all models':'Weekly','sonnet only':'Sonnet','opus only':'Opus','gemini models weekly':'Gemini weekly','gemini pro':'Gemini Pro','gemini flash':'Gemini Flash','claude models':'Claude models','gpt-oss':'GPT-OSS'})[match[1].toLowerCase()]
  const value=Number(match[2].replace(',','.'))
  if(value>100)continue
  const used=match[3]?.toLowerCase()==='used'?value:Number((100-value).toFixed(3))
  if(rows.has(metric)&&rows.get(metric)!==used)conflicts.add(metric)
  rows.set(metric,used)
 }
 return [...rows].filter(([metric])=>!conflicts.has(metric)).map(([metric,used])=>({metric,used}))
}
// Only read short, explicit balances in application controls outside conversation regions.
function creditLabel(root,labels=[]){
 const amounts=new Set()
 const selector='[role="banner"] button, [role="navigation"] button, [role="toolbar"] [role="status"], aside [role="status"], header button, nav button, aside button, [role="toolbar"] button, [role="banner"] [role="status"], nav [role="status"], header [role="status"]'
 for(const el of root.querySelectorAll(selector)){
  if(el.closest('article,main,[role="log"],[role="feed"],[contenteditable="true"],[data-message-author-role],a')||
    !el.getClientRects().length||!el.checkVisibility({visibilityProperty:true,opacityProperty:true}))continue
  for(const label of [el.getAttribute('aria-label'),el.getAttribute('title'),el.innerText]){
   if(!label||label.length>70)continue
   const text=label.replace(/\s+/g,' ').trim()
   labels.push(text)
   const match=/^(?:AI )?credits? (?:remaining|left|balance|available)\s*:?\s*(\d+(?:\.\d+)?)$/i.exec(text)||
    /^(\d+(?:\.\d+)?) (?:AI )?credits? (?:remaining|left|available)$/i.exec(text)
   const reversed=/^(?:remaining|available) (?:AI )?credits?\s*:\s*(\d+(?:\.\d+)?)$/i.exec(text)||
    /^(\d+(?:\.\d+)?) (?:remaining|available) (?:AI )?credits?$/i.exec(text)
   const value=match||reversed
   if(value&&Number(value[1])<=1e12)amounts.add(Number(value[1]))
  }
 }
 return amounts.size===1?[...amounts][0]:null
}
if(typeof window!=='undefined')(()=>{
 if(window.limitlyCreditsStarted)return
 window.limitlyCreditsStarted=true
 let baseline=false,signature="",reported=0
 let last=null,seen=0,busy=false
 async function sample(){
  if(busy||!chrome.runtime?.id||/\/usage(?:\/|$)/.test(location.pathname))return
  const hidden=document.hidden
  const labels=[],amount=creditLabel(document,labels)
  const rows=visibleLimits(labels),key=JSON.stringify(rows)
  if(hidden&&!baseline){baseline=true;signature=key;last=amount;return}
  baseline=true
  if(rows.length&&(key!==signature||!hidden&&Date.now()-reported>=60000)){
   busy=true
   try{if(await chrome.runtime.sendMessage({type:'normal-limits',rows})){signature=key;reported=Date.now()}}catch{}finally{busy=false}
  }
  if(!rows.length&&!hidden)signature=''
  if(amount===null){if(!hidden)last=null;return}
  if(last===amount&&(hidden||Date.now()-seen<60000))return
  busy=true
  try{if(await chrome.runtime.sendMessage({type:'credit-label',amount})){last=amount;seen=Date.now()}}catch{}finally{busy=false}
 }
 document.addEventListener('visibilitychange',sample)
 setInterval(sample,5000)
 sample()
})()
