// This isolated content script runs only on the production dashboard.
const storage=chrome.storage.local
function signal(state){
 document.documentElement.dataset.limitly=state
 document.dispatchEvent(new Event('limitly-sync'))
 const legacy=document.querySelector?.('#setup a[href="/limitly-extension-v2.zip"]')
 if(legacy){
  legacy.hidden=true
  document.querySelector('h1').textContent='AI usage'
  document.querySelector('h1 + p').textContent='Limitly extension v'+chrome.runtime.getManifest().version+' | '+(state==='connected'?'Connected':'Sync pending')+' | This browser only'
 }
}
async function drain(){
 try{
  await navigator.locks.request('limitly-import',async()=>{
   const pending=Object.entries(await storage.get(null)).filter(([key])=>key.startsWith('web:'))
   if(!pending.length)return
   const data=JSON.parse(localStorage.getItem('limitly.manual')||'{"goal":0,"events":[]}')
   const ids=new Set(data.events.map(e=>e.id))
   for(const [, {id,time,provider,metric,quantity}] of pending){
    if(!ids.has(id))data.events.push({id,time,source:'Observed',...(metric?{provider,metric,quantity}:{})})
   }
   data.events.sort((a,b)=>b.time-a.time)
   localStorage.setItem('limitly.manual',JSON.stringify(data))
   await storage.remove(pending.map(([key])=>key))
  })
  signal('connected')
 }catch{signal('pending')}
}
chrome.storage.onChanged.addListener((changes,area)=>{
 if(area==='local'&&Object.keys(changes).some(k=>k.startsWith('web:')&&changes[k].newValue))drain()
})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)drain()})


// Export only numeric readings already displayed on the hosted dashboard.
async function deviceSnapshot(){
 const target=document.getElementById?.('deviceData')
 if(!target)return
 const names=['ChatGPT','Gemini','Claude','Antigravity']
 const data=await storage.get(['planHistory','planEnabled','desktop','localCodex','localClaude','localAgy','agyLimits','directLimits',...names.flatMap(n=>['normal'+n,'quota'+n,'balance'+n,'inline'+n])])
 const rows=[]
 function add(name,items,metrics){
  const seen=new Set()
  for(const r of items||[]){
   if(seen.has(r.metric)||metrics&&!metrics.includes(r.metric))continue
   seen.add(r.metric)
   rows.push({name,metric:r.metric,time:r.time,value:Number((100-r.used).toFixed(3)),reset:r.reset??null})
  }
 }
 if(data.planEnabled!==false){
  add('Codex',data.planHistory)
  if(data.desktop&&data.agyLimits)add('Antigravity',data.localAgy?.rows)
  if(data.desktop&&data.directLimits)add('Claude',data.localClaude)
  const q=data.localCodex
  if(data.desktop&&q){
   add('Local Codex',q.rows.map(r=>({...r,time:q.time})))
   if(Number.isFinite(q.balance))rows.push({name:'Local Codex',metric:'Credits',value:q.balance,time:q.time,reset:null})
  }
 }
 for(const name of names){
  const q=data['quota'+name],b=data['balance'+name]
  if(data['inline'+name])add(name,data['normal'+name])
  if(q?.status==='observed')add(name,q.history,q.metrics)
  if(data['inline'+name]&&b)rows.push({name,metric:'Credits',value:b.amount,time:b.time,reset:null})
 }
 target.textContent=JSON.stringify(rows)
}
if(document.getElementById?.('deviceData')){
 deviceSnapshot()
 chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&Object.keys(changes).some(k=>/^(normal|quota|plan|inline|balance|localCodex|localAgy|agyLimits|localClaude|directLimits|desktop)/.test(k)))deviceSnapshot()})
}



if(document.getElementById?.('accountWizard')){
 const state=document.getElementById('wizardState')
 const scan=document.getElementById('checkApps')
 const options=document.getElementById('openOptions')
 const mark=()=>{state.dataset.version=chrome.runtime.getManifest().version;document.dispatchEvent(new Event('limitly-ready'))}
 mark()
 options.addEventListener('click',async e=>{
  if(e.isTrusted)try{await chrome.runtime.sendMessage({type:'limitly-options'})}catch{state.textContent='Reload this page to reconnect the extension.'}
 })
 scan.addEventListener('click',async e=>{
  if(!e.isTrusted||scan.disabled)return
  scan.disabled=true
  state.textContent='Checking connections…'
  try{
   const result=await chrome.runtime.sendMessage({type:'limitly-check'})
   if(!result?.sites)throw Error()
   state.dataset.report=JSON.stringify(result)
   state.textContent='Checked at '+new Date().toLocaleTimeString()
  }catch{delete state.dataset.report;state.textContent='Check failed. Reload the extension and this page.'}
  finally{scan.disabled=false;mark()}
 })
}

drain()
