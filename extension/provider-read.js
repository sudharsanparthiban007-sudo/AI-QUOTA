// This function also runs on demand in the active tab. Keep it self-contained.
function readProvider(){
 const provider=({'https://gemini.google.com':'Gemini','https://claude.ai':'Claude','https://antigravity.google.com':'Antigravity'})[location.origin]
 const path=location.pathname
 if(!provider||document.hidden)return null
 const now=Date.now()
 const visible=el=>el.getClientRects().length&&el.checkVisibility({visibilityProperty:true,opacityProperty:true})
 const clean=s=>s.replace(/\s+/g,' ').trim()
 function resetOf(text){
  const relative=/\bresets?\s+in\s+((?:\d+\s*(?:days?|hours?|minutes?|mins?|hrs?|[dhms])\s*){1,4})\b/i.exec(text)
  if(relative){
   let seconds=0
   for(const [,n,unit] of relative[1].toLowerCase().matchAll(/(\d+)\s*([dhms])/g))
    seconds+=Number(n)*({d:86400,h:3600,m:60,s:1})[unit]
   if(seconds>0&&seconds<=8*86400)return now+seconds*1000
  }
  const m=/\bresets?\s+(?:(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2})|(?:on )?(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*)?[,]?\s*(?:at\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i.exec(text)
  if(!m||+m[4]<1||+m[4]>12||+m[5]>59)return null
  const d=new Date(now)
  d.setHours(+m[4]%12+(m[6].toLowerCase()==='pm'?12:0),+(m[5]||0),0,0)
  if(m[1]){
   const month='janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[1].toLowerCase())/3
   d.setMonth(month,+m[2])
   if(d.getMonth()!==month)return null
   if(+d<=now)d.setFullYear(d.getFullYear()+1)
  }else if(m[3]){
   const day='sunmontuewedthufrisat'.indexOf(m[3].toLowerCase())/3
   d.setDate(d.getDate()+(day-d.getDay()+7)%7)
   if(+d<=now)d.setDate(d.getDate()+7)
  }else if(+d<=now)d.setDate(d.getDate()+1)
  return +d>now&&+d-now<=8*86400000?+d:null
 }
 const outcome=(status,rows=[])=>({type:'provider-snapshot',provider,status,rows})
 let scope=document,labels
 if(provider==='Gemini'){
  if(!/^\/(?:u\/\d+\/)?usage\/?$/.test(path))return null
  labels={'current usage':'Current','weekly limit':'Weekly'}

 }else if(provider==='Claude'){
  if(/^\/upgrade(?:\/|$)/.test(path)){
   return [...document.querySelectorAll('[role="dialog"],dialog,h1,h2,p,div')].some(el=>visible(el)&&/^Usage settings are only available on .{1,100} plans\./i.test(clean(el.innerText||'')))?outcome('restricted'):null
  }
  if(!/^\/settings\/usage\/?$/.test(path))return null
  labels={'current session':'Session','all models':'Weekly','sonnet only':'Sonnet','opus only':'Opus'}

 }else if(provider==='Antigravity'){
  const route=new URLSearchParams(location.search).get('path')||location.hash.slice(1)||path
  if(/^\/onboarding\b/.test(route))return outcome('setup')
  if(!/^\/?(?:settings\/)?usage\/?(?:[?#]|$)/i.test(route)){
   scope=[...document.querySelectorAll('dialog,[role="dialog"]')].find(d=>visible(d)&&
    [...d.querySelectorAll('h1,h2,h3,[role="heading"],[role="tab"][aria-selected="true"]')].some(n=>visible(n)&&/^(models? & )?usage$/i.test(clean(n.innerText))))
   if(!scope)return null
  }
  const weekly=[...clean(scope.innerText||'').matchAll(/\bGemini Models\s*Weekly Limit Remaining\s*:?\s*(\d{1,3}(?:\.\d+)?)\s*%/gi)]
  if(weekly.length){
   if(weekly.length!==1||Number(weekly[0][1])>100)return outcome('unsupported')
   return outcome('observed',[{metric:'Gemini weekly',used:Number((100-Number(weekly[0][1])).toFixed(3)),reset:null}])
  }
  labels={'gemini pro':'Gemini Pro','gemini flash':'Gemini Flash','claude':'Claude models','claude models':'Claude models','gpt-oss':'GPT-OSS'}
  for(const node of scope.querySelectorAll('h2,h3,h4,div,p,span,strong')){
   if(node.childElementCount||!visible(node))continue
   const k=clean(node.textContent).toLowerCase()
   const model=/^gemini [0-9.]+ (pro|flash)$/.exec(k)
   if(model)labels[k]=labels['gemini '+model[1]]
   if(/^claude (opus|sonnet|haiku)( [0-9.]+)?$/.test(k))labels[k]='Claude models'
  }
 }else return null
 const found=new Map(),conflicts=new Set()
 const anchors=scope.querySelectorAll('h1,h2,h3,h4,h5,span,p,div,strong,summary,[role="heading"]')
 for(const el of anchors){
  if(!visible(el))continue
  const label=clean(el.childElementCount?[...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join(" "):el.textContent).toLowerCase()
  if(!Object.hasOwn(labels,label))continue
  const metric=labels[label]
  let best=null
  for(let node=el.parentElement,i=0;node&&node!==scope&&node!==document.body&&i<7;i++,node=node.parentElement){
   const text=clean(node.innerText||'')
   if(text.length>480)break
   if(Object.keys(labels).some(k=>k!==label&&!label.includes(k)&&text.toLowerCase().includes(k)))break
   const values=[...text.matchAll(/(?:^|\s)(\d{1,3}(?:[.,]\d+)?)\s*%\s*(used|left|remaining|consumed|available)\b/gi)]
   if(values.length>1)break
   if(values.length!==1)continue
   const n=Number(values[0][1].replace(',','.'))
   if(n>100)break
   const used=/used|consumed/i.test(values[0][2])?n:Number((100-n).toFixed(3))
   best={metric,used,reset:resetOf(text)}
   if(best.reset)break
  }
  if(!best)continue
  if(found.has(metric)&&found.get(metric).used!==best.used)conflicts.add(metric)
  found.set(metric,best)
 }
 const rows=[...found.values()].filter(r=>!conflicts.has(r.metric))
 return outcome(rows.length?'observed':'unsupported',rows)
}
