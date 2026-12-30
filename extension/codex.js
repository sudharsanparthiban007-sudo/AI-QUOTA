// Only inspect plan limit controls on the signed-in usage page.
function parseReset(text,now){
 const m=/\bresets?\s+in\s+((?:\d+\s*[dhms]\s*){1,4})\b/i.exec(text)
 if(!m)return null
 let ms=0
 for(const [,n,u] of m[1].toLowerCase().matchAll(/(\d+)\s*([dhms])/g))
  ms+=Number(n)*({d:86400,h:3600,m:60,s:1})[u]*1000
 return ms>0&&ms<=8*86400000?now+ms:null
}
function planRow(text,now){
 const s=text.replace(/[‐‑–—]/g,'-').replace(/\s+/g,' ').trim()
 const labels=[...s.matchAll(/\b(5[- ]hour|weekly)(?: usage)? limit\b/gi)]
 const values=[...s.matchAll(/(?:^|\s)(\d{1,3}(?:[.,]\d+)?)\s*%\s*(left|remaining|used)\b/gi)]
 if(labels.length!==1||values.length!==1)return null
 const value=Number(values[0][1].replace(',','.'))
 if(value>100)return null
 const metric=labels[0][1].startsWith('5')?'5-hour':'Weekly'
 return {metric,used:values[0][2].toLowerCase()==='used'?value:Number((100-value).toFixed(3)),reset:parseReset(s,now)}
}
function readPlan(root,now){
 const rows=new Map(),ambiguous=new Set()
 const anchors=new Set(root.querySelectorAll('[role="progressbar"],progress'))
 // Some versions use a decorative bar and plain text for the label.
 for(const el of root.querySelectorAll('span,div,p,h2,h3,h4')){
  if(!el.childElementCount&&/^(5[- ‐‑–]hour|weekly)( usage)? limit$/i.test(el.textContent.trim()))anchors.add(el)
 }
 for(const anchor of anchors){
  if(!anchor.getClientRects().length||!anchor.checkVisibility({visibilityProperty:true,opacityProperty:true}))continue
  for(let node=anchor.parentElement,level=0;node&&level<7;node=node.parentElement,level++){
   if(node===root.body||node===root.documentElement||node.tagName==='MAIN')break
   const text=node.innerText||''
   if(text.length>450)break
   const row=planRow(text,now)
   if(!row)continue
   const clock=node.querySelector('time[datetime],[aria-description*="GMT"],[title*="GMT"]')
   if(clock){
    const value=clock.dateTime||clock.getAttribute('aria-description')||clock.title
    const exact=Date.parse(value.replace(' at ',' '))
    if(exact>now&&exact<now+8*86400000)row.reset=exact
   }
   const last=rows.get(row.metric)
   if(last&&last.used!==row.used)ambiguous.add(row.metric)
   if(!last||row.reset)rows.set(row.metric,row)
   break
  }
 }
 return [...rows.values()].filter(r=>!ambiguous.has(r.metric))
}
if(typeof window!=='undefined')(()=>{
 const route=()=>/^\/(?:codex\/)?settings\/usage\/?$/.test(location.pathname)
 let signature='',last=0,busy=false
 async function sample(){
  if(!route()||document.hidden||busy)return
  const now=Date.now()
  const rows=readPlan(document,now)
  if(!rows.length)return
  const key=rows.map(x=>x.metric+':'+x.used+':'+!!x.reset).join(',')
  if(key===signature&&now-last<60000)return
  busy=true
  try{
   if(await chrome.runtime.sendMessage({type:'plan',rows})){signature=key;last=now}
  }catch{}finally{busy=false}
 }
 document.addEventListener('visibilitychange',sample)
 setInterval(sample,3000)
 sample()
})()
