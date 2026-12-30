const $=id=>document.getElementById(id)
const esc=x=>String(x??'Unknown').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const fmt=x=>x==null?'Unknown':Number(x.toPrecision(6)).toString()
const stamp=t=>t?new Date(t).toLocaleString():'Unknown'
if(location.hash){sessionStorage.key=location.hash.slice(1);history.replaceState(null,'','/')}
const pages=['Overview','Providers','Usage','Prompt Meter','Costs','Images','Analytics','Alerts','Team','Settings']
const services=['ChatGPT','Claude','Gemini','Antigravity','Codex'],media=['Generation','Edit','Upload','Analysis'],metrics=['Messages','Credits','Tokens',...media]
let page='Overview',rows=[],all=[],report,filter={},metric='Messages',period='Daily',serial=0
const defaults={profile:'Personal',provider:'ChatGPT',account:'Default',model:'Default'}
function tell(s,bad=false){$('message').className=bad?'error':'';$('message').textContent=s}
async function api(path,body={}){
 const r=await fetch('/'+path,{method:'POST',headers:{Authorization:'Bearer '+sessionStorage.key,'Content-Type':'application/json'},body:JSON.stringify(body)})
 if(!r.ok)throw Error(r.status===403?'Open the private session link from Start-Limitly.cmd.':r.status===429?'Too many requests. Retry in one minute.':'Check the fields, current pricing, or backup passphrase.')
 return r.json()
}
const guard=fn=>async e=>{try{await fn(e)}catch(err){tell(err.message,true)}}
const section=(title,s)=>'<section><h2>'+title+'</h2>'+s+'</section>'
const card=(t,s,foot='')=>'<article><h3>'+esc(t)+'</h3>'+s+'<small>'+esc(foot)+'</small></article>'
const cards=items=>'<div class="cards">'+items.join('')+'</div>'
const opts=(items,v)=>items.map(i=>'<option '+(i===v?'selected':'')+' value="'+esc(i)+'">'+esc(i||'All')+'</option>').join('')
const choice=(k,t,items,v)=>'<label>'+t+'<select name="'+k+'">'+opts(items,v)+'</select></label>'
const field=(k,label,type='text',v='',optional=false)=>'<label>'+label+'<input name="'+k+'" type="'+type+'" '+(optional?'':'required')+' value="'+esc(v)+'" '+(type==='number'?'min="0" step="any"':'')+'></label>'
const num=(k,t,v='',optional=false)=>field(k,t,'number',v,optional)
const money=()=>field('currency','Currency','text','INR')
const enabled=()=>choice('enabled','Enabled',['Yes','No'])
const scope=()=>choice('provider','Provider',services,filter.provider)+['profile','account','model'].map(k=>field(k,k[0].toUpperCase()+k.slice(1),'text',filter[k]||defaults[k])).join('')
const form=(kind,contents,button='Save',scoped=true)=>'<form autocomplete="off" data-kind="'+kind+'">'+(scoped?scope():'')+contents+'<button>'+button+'</button></form>'
const identity=r=>[r.provider,r.account,r.profile,r.model].join(' / ')
const latest=(kind,p)=>all.find(x=>x.kind===kind&&x.provider===p)
const empty='<p>No records in this view.</p>'
const band=a=>a?a.map(fmt).join(' / '):'Insufficient history'
function timeline(items){
 if(!items.length)return empty
 return '<table><thead><tr><th>When</th><th>Account</th><th>Source</th><th>Record</th><th>Details</th><th></th></tr></thead><tbody>'+items.map(r=>{
  const details=Object.entries(r).filter(([k])=>!['source','time','id','kind',...Object.keys(defaults)].includes(k)).map(([k,v])=>esc(k)+' '+esc(k==='reset'?stamp(v):v)).join(' · ')
  return '<tr><td>'+stamp(r.time)+'</td><td>'+esc(identity(r))+'</td><td><span class="tag">'+esc(r.source)+'</span></td><td>'+esc(r.kind)+'</td><td>'+details+'</td><td><button data-remove="'+esc(r.id)+'">Remove</button></td></tr>'
 }).join('')+'</tbody></table>'
}
const historyOf=(...kinds)=>timeline(rows.filter(r=>kinds.includes(r.kind)))
const warnings=()=>report.alerts.map(([r,msg])=>'<p class="warn">'+esc(identity(r))+' · '+esc(msg)+' · '+stamp(r.time)+'</p>').join('')||'<p>No current warnings from recorded data.</p>'
const totals=t=>Object.entries(t).map(([k,v])=>'<p>'+esc(k)+' <b>'+fmt(v)+'</b></p>').join('')||'No costs recorded'
const quotas=()=>cards(report.quotas.map(r=>card(identity(r),'<strong>'+fmt(r.remaining)+'</strong>'+esc(r.metric)+(r.provider==='Codex'?' shared · % remaining':['Gemini weekly','Gemini Pro','Gemini Flash','Claude models','GPT-OSS','Percent','Session','Sonnet','Opus','Current','Weekly'].includes(r.metric)?' % remaining':' remaining')+(r.pct!==null&&!r.expired?'<progress max="100" value="'+Math.min(100,r.pct)+'"></progress>':'')+'<p>'+r.used+' used of '+(r.limit??'unknown')+'<br>Reset '+stamp(r.reset)+'</p>'+(r.eta?'<p>Estimated exhaustion '+stamp(r.eta)+' · linear trend</p>':''),r.source+' · '+stamp(r.time))))
function render(){
 $('title').textContent=page
 $('date').textContent='LOCAL DATA  /  '+new Date().toLocaleDateString('en-IN',{dateStyle:'medium'})
 $('nav').innerHTML=pages.map(p=>'<button class="'+(page===p?'active':'')+'">'+p+'</button>').join('')
 $('filters').innerHTML=Object.keys(defaults).map(k=>choice(k,k[0].toUpperCase()+k.slice(1),['',...new Set(k==='provider'?services:[defaults[k],...all.map(r=>r[k]),...(filter[k]?[filter[k]]:[])])],filter[k])).join('')+choice('metric','Metric',metrics,metric)+choice('period','Interval',['Daily','Weekly','Monthly'],period)
 const providerCards=()=>cards(services.filter(p=>!filter.provider||p===filter.provider).map(p=>{
  const recent=rows.find(r=>r.provider===p&&r.source==='Observed'),a=latest('Account',p)
  return card(p,'<strong>'+ (report.quotas.some(r=>r.provider===p&&!r.expired)?'Snapshot':'Unknown')+'</strong><p>'+(a?.enabled===false?'Paused':recent?'Last observation '+stamp(recent.time):'No observations yet')+'</p>',a?identity(a)+' · '+a.plan:'No account configured')
 }))
 const log=items=>form('Usage',choice('metric','Activity',items,metric)+num('quantity','Quantity',1),'Log activity')
 const quota=items=>form('Quota',choice('metric','Unit',items,metric)+num('used','Used')+num('limit','Limit (optional)','',true)+field('reset','Reset (optional)','datetime-local','',true),'Save snapshot')
 let s=''
 switch(page){
 case 'Overview':
  s=codexStatus()+providerCards()+section('Quota snapshots',report.quotas.length?quotas():'Use Providers to enter a limit or pair the extension. Unknown limits stay blank until reported.')+section('Spending by category',totals(report.totals))+section('Warnings',warnings())+section('Latest activity',timeline(rows.slice(0,6)));break
 case 'Providers':
  s=section('Choose the active account','The latest setting per provider routes incoming observations. Pause delivery before switching accounts.'+form('Account',field('plan','Plan')+enabled(),'Set account'))+providerCards()+section('Record a quota',quota([...metrics,'Percent'])+'<small>For percentages, enter a limit of 100. Antigravity desktop usage requires manual entry.</small>')+section('Connection history',historyOf('Account','Quota'));break
 case 'Usage':
  s=section('Record activity',log(metrics))+section(metric+' timeline',timeline(rows.filter(x=>x.metric===metric)))+section('All records',timeline(rows));break
 case 'Images':
  s=cards(media.map(m=>{const activity=rows.filter(x=>x.kind==='Usage'&&x.metric===m);return card(m,'<strong>'+(activity.length?activity.reduce((n,r)=>n+r.quantity,0):'Unknown')+'</strong>','All recorded events')}))+section('Add image activity',log(media))+section('Image allowance',quota(media))+section('Media history',timeline(rows.filter(x=>media.includes(x.metric))));break
 case 'Costs':
  s=section('API costs and recurring fees',totals(report.totals)+'<small>Bills are manually entered actual charges. Estimates use the newest effective price for this model. Fees list each saved plan separately.</small>')+
  section('Organization billing','OpenAI and Claude admin keys only. Choose a completed UTC day. Refreshing the same day replaces that verified entry. Keep manually entered bills separate to avoid double counting. Use Organization as the model for budgets.'+form('SyncBill',field('period','UTC date','date'),'Fetch daily cost')+form('Poll',choice('mode','Yesterday’s costs',['Start hourly refresh','Stop refresh','Check status']),'Apply for this session'))+
  section('Record an API bill',form('Bill',money()+num('amount','Amount')+field('period','Billing date','date')))+
  section('Recurring subscription',form('Subscription',money()+num('amount','Fee')+choice('cycle','Billing',['Monthly','Yearly'])+field('renewal','Renewal date','date')))+
  section('Monthly API budget',form('Budget',money()+num('amount','Budget')))+
  section('Price version','Token rates are per million. Media and tool rates are per unit.'+form('Price',money()+num('input','Input')+num('output','Output')+num('cached','Cached input')+num('media','Media unit',0)+num('tool','Tool call',0)+field('effective','Effective from','date')+field('url','Source URL','url')))+
  section('Estimate a completed request',form('Estimate',num('input','Total input')+num('output','Output')+num('cached','Cached subset',0)+num('media','Media units',0)+num('tool','Tool calls',0),'Calculate and save'))+section('Cost history',historyOf('Price','Bill','Subscription','Estimate','Budget'));break
 case 'Prompt Meter':{
  const pending=rows.filter(r=>r.kind==='Prediction'&&!all.some(x=>x.predictionId===r.id))
  s=section('Estimate before sending','<p>The local estimate uses only draft size. The draft stays in this tab. Only ranges and task metadata are saved.</p>'+form('Prediction','<label class="wide">Draft<textarea name="draft" required rows="4" spellcheck="false"></textarea></label>'+choice('task','Task',['Coding','Debugging','Research','Writing','Summary','Analysis','Other'])+num('context','Context tokens',0)+num('budget','Output budget',1000),'Estimate and save'))+
  cards(rows.filter(x=>x.kind==='Prediction').slice(0,3).map(p=>card(identity(p),'<p>'+esc(p.task)+' · Low / expected / high</p>Input '+band(p.input)+'<br>Output '+band(p.output)+'<br>API '+(p.cost?esc(p.currency)+' '+band(p.cost):'Price unknown')+'<br>Quota units '+band(p.impact)+'<p>'+p.samples+' comparable tasks · '+(p.samples>=5?'Moderate':'Low')+' confidence</p>',stamp(p.time)+' · Estimated')))+
  section('Compare with actual usage',pending.length?form('Actual','<label>Saved prediction<select name="predictionId">'+pending.map(p=>'<option value="'+p.id+'">'+esc(identity(p))+' · '+p.task+' · '+stamp(p.time)+'</option>').join('')+'</select></label>'+num('input','Input tokens')+num('output','Output tokens')+num('delta','Quota delta (optional)','',true)+num('amount','Actual cost (optional)','',true)+money(),'Record outcome',false):'No outstanding predictions.')+
  section('Official input count','Only use this separate form to send text to the selected provider. Requires a configured key and real model ID.'+form('Count','<label class="wide">Text for provider<textarea required name="draft"></textarea></label>','Send to provider for counting'))+
  section('Assumptions','Input uses 2–5 UTF-8 bytes per token plus context. Output uses 10–100% of the budget until five comparable outcomes are available. Later bands use historical percentiles. Keep quota units consistent. Media and tools are excluded.')+section('Prediction history',historyOf('Prediction','Actual'));break}
 case 'Analytics':{
  const accuracy=a=>a?'Samples '+a.samples+' · MAE '+fmt(a.mae)+' · Median error '+fmt(a.medianPct)+'% · Coverage '+fmt(a.coverage)+'%'+(a.drift?' · Recent error rising':''):'Insufficient history'
  const max=Math.max(1,...report.bars.map(x=>x.value))
  s=section(period+' logged '+metric,report.bars.map(b=>'<div class="bar">'+b.label+'<progress max="'+max+'" value="'+b.value+'"></progress>'+b.value+'</div>').join(''))+cards(report.comparison.map(x=>card(x.provider,'<strong>'+x.count+'</strong>',metric+' logged · all time')))+section('Output accuracy',accuracy(report.output))+section('Quota accuracy',accuracy(report.quota))+section('Forecast',report.quotas.length?quotas():'Insufficient history');break}
 case 'Alerts':
  s=section('Current warnings',warnings())+section('Quota and activity alerts',form('Rule',num('threshold','Threshold (%)',80)+num('staleHours','Stale after hours',24)+enabled())+'<small>Warnings appear here while the dashboard is open. Budget limits are set in Costs. Anomalies compare today to seven prior days.</small>')+section('Rules',historyOf('Rule','Budget'));break
 case 'Team':
  s=teamView()+section('Local profiles',form('Profile',field('profile','Profile')+choice('role','Role',['Owner','Member','Guest']),'Add profile',false)+'<small>Roles group reports on this computer. They do not restrict access.</small>')+
  cards(report.members.map(m=>card(m.profile,'<strong>'+m.quantity+'</strong>'+metric+' logged<p>'+totals(m.totals)+'</p>',m.role)))+
  section('Share records','Exports include account labels and all records for the selected profile, across all providers. Clear the profile filter to include everyone.<p><button id="json">Export JSON</button> <button id="csv">Export CSV</button></p><label>Merge a JSON report as manual data<input id="import" type="file" accept=".json"></label>');break
 case 'Settings':
  s=section('Provider keys','Keys are protected for your Windows user. Select the same provider, profile and account as the meter. Antigravity usage can be read from its web usage view.'+form('Credential',choice('purpose','Key purpose',['count','billing'])+choice('operation','Action',['save','clear'])+field('key','API key','password','',true),'Apply'))+section('Local storage','<p>'+all.length+' records · Local SQLite · No telemetry</p>Run Pair-Browser.cmd with the browser name and extension ID, then enable the desktop connection under extension options. Use the private launcher link for this session.')+
  section('Encrypted backup','Save the passphrase separately. Restoring merges unique records from all profiles. Credentials are excluded.'+form('Backup',field('password','Passphrase (12+ characters)','password'),'Download backup',false)+form('Restore',field('password','Passphrase','password')+field('file','Encrypted file','file'),'Restore and merge',false))+
  section('Retention','Keep all data until you explicitly apply the saved policy. Only usage and quota snapshots are affected.'+form('Retention',num('days','Days to keep',all.find(x=>x.kind==='Retention')?.days||365),'Save policy',false)+'<button id="prune" class="danger">Apply saved policy</button>');break
 }
 $('view').innerHTML=s
}
let localSample=null
function codexStatus(){
 const q=localSample
 if(Object.values(filter).some(Boolean))return ''
 if(!q)return section('Codex on this PC','No local credit record found. Extra credits are unknown.')
 const items=[card('Extra credits','<strong>'+esc(q.balance??'Unknown')+'</strong>','Separate from plan usage')]
 for(const r of q.rows)items.push(card(r.metric+' plan','<strong>'+(r.reset<=Date.now()?'Expired':fmt(100-r.used)+'%')+'</strong>',r.reset<=Date.now()?'Waiting for new data':'Remaining until '+stamp(r.reset)))
 return section('Codex on this PC',cards(items)+'<p>'+(Date.now()-q.time>900000?'Stale | ':'')+'Recorded '+stamp(q.time)+' | Latest local session, possibly a different account.</p>')
}
async function refresh(){
 const n=++serial
 const [data,summary,local]=await Promise.all([api("state"),api("report",{...filter,metric,period}),page==="Overview"?api("local-quota"):null])
 if(n!==serial)return
 localSample=local;all=data;rows=data.filter(x=>Object.entries(filter).every(([k,v])=>!v||x[k]===v));report=summary
 render()
}
function download(data,ext){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([typeof data==='string'?data:JSON.stringify(data)]))
 a.download='Limitly-'+Date.now()+'.'+ext
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
$('nav').onclick=guard(async e=>{if(e.target.tagName==='BUTTON'){page=e.target.textContent;tell('');await refresh()}})
$('filters').onchange=guard(async e=>{
 const {name,value}=e.target
 if(name==='metric')metric=value
 else if(name==='period')period=value
 else filter[name]=value
 await refresh()
})
$('view').onsubmit=guard(async e=>{
 e.preventDefault()
 const f=e.target,kind=f.dataset.kind
 const obj=Object.fromEntries(new FormData(f))
 for(const el of f.elements)if(el.name){
  if(el.type==='number')obj[el.name]=el.value===''?null:Number(el.value)
  if(el.type==='datetime-local')obj[el.name]=el.value?new Date(el.value).getTime():null
  if(el.name==='enabled')obj.enabled=el.value==='Yes'
 }
 if(kind==='TeamSync')return connectTeam(obj,f)
 const pick=o=>Object.fromEntries(Object.keys(defaults).map(k=>[k,o[k]]))
 const scope=pick(obj)
 if(kind==='SyncBill'){
  const r=await api('bill',{scope,period:obj.period})
  filter={...scope,model:'Organization'};tell('Verified '+r.amount+' USD');return refresh()
 }
 if(kind==='Poll'){
  const jobs=await api('poll',obj.mode==='Check status'?{}:{scope,on:obj.mode.startsWith('Start')})
  return tell(jobs.map(j=>identity(j.scope)+' · '+j.status).join(' / ')||'No active refresh jobs.')
 }
 if(kind==='Credential'){
  if(obj.operation==='clear'&&!confirm('Remove this saved key?'))return
  await api('credential',{scope,purpose:obj.purpose,operation:obj.operation,key:obj.key});f.reset();return tell('Credential updated.')
 }
 if(kind==='Count'){
  if(!confirm('Send this draft to '+scope.provider+' for token counting?'))return
  const r=await api('count',{scope,draft:obj.draft,consent:true})
  return tell('Verified · '+r.provider+' · '+r.count+' input tokens · '+stamp(r.time))
 }
 if(kind==='Backup'){download(await api('backup',{password:obj.password}),'limitly');f.reset();return}
 if(kind==='Restore'){
  const n=await api('restore',{pack:JSON.parse(await obj.file.text()),password:obj.password})
  tell('Merged '+n+' records.');return refresh()
 }
 if(kind==='Prediction'){
  const {task,context,budget,draft}=obj
  await api('meter',{scope,task,context,budget,bytes:new TextEncoder().encode(draft).length,save:true})
 }else if(kind==='Estimate'){
  const {input,output,cached,media,tool}=obj
  await api('estimate',{scope,usage:{input,output,cached,media,tool}})
 }else{
  if(kind==='Actual')Object.assign(obj,pick(all.find(x=>x.id===obj.predictionId)))
  await api('add',{kind,...obj})
 }
 if(scope.provider)filter=scope
 if(kind==='Profile')filter={profile:obj.profile}
 if(obj.metric&&metrics.includes(obj.metric))metric=obj.metric
 tell('Saved locally.')
 await refresh()
})
$('view').onclick=guard(async e=>{
 const {id,dataset}=e.target
 if(id==='syncNow')return syncFolder(team)
 if(id==='stopTeam'){team=null;render();return tell('Disconnected. Previously shared files remain in the folder.')}
 if(id==='csv'||id==='json')return download(await api('export',{profile:filter.profile,csv:id==='csv'}),id)
 if(dataset.remove&&confirm('Remove this record from the local database?')){await api('remove',{id:dataset.remove});await refresh()}
 if(id==='prune'){
  const days=all.find(r=>r.kind==='Retention')?.days
  if(!days)return tell('Save a policy first.',true)
  if(confirm('Delete all usage and snapshots older than '+days+' days for every profile?')){
   const n=await api('prune',{confirmDays:days});tell('Removed '+n+' records.');await refresh()
  }
 }
})
$('view').onchange=guard(async e=>{
 if(e.target.id==='import'&&e.target.files.length){
  const n=await api('restore',{data:JSON.parse(await e.target.files[0].text())})
  tell('Imported '+n+' records.');await refresh()
 }
})
$('refresh').onclick=guard(refresh)
function startWorkspace(){guard(refresh)()}
setInterval(guard(async()=>{if(page==='Overview'&&!document.hidden)await refresh()}),15000)



let team=null
function teamTotals(snapshots){
 const seen=new Set(),members=new Map()
 for(const snapshot of [...snapshots].sort((a,b)=>a.device.localeCompare(b.device))){
  if(!members.has(snapshot.alias))members.set(snapshot.alias,{alias:snapshot.alias,time:snapshot.time,devices:0,totals:new Map()})
  const member=members.get(snapshot.alias)
  member.time=Math.max(member.time,snapshot.time)
  member.devices++
  for(const r of snapshot.rows){
   if(seen.has(r.id))continue
   seen.add(r.id)
   const key=r.provider+' / '+r.metric
   member.totals.set(key,(member.totals.get(key)||0)+r.quantity)
  }
 }
 return [...members.values()]
}
function teamView(){
 if(!team){
  const profiles=[...new Set(['Personal',...all.map(r=>r.profile)])]
  return section('Encrypted team sync','<p>Choose the same synced folder and passphrase on each PC. Only activity for the chosen profile is shared, across all providers. Others with the passphrase can see your alias, provider, daily usage, event IDs and last sync time. Use a different alias per person.</p>'+
   form('TeamSync',choice('profile','Share profile',profiles,filter.profile)+field('alias','Team alias')+
    '<label>Shared passphrase<input type="password" name="password" required minlength="12" maxlength="256" placeholder="12+ characters"></label>','Choose folder and sync',false)+
   '<small>Sync runs every minute while this app window stays open. Closing it disconnects. Use Edge or Chrome. Shared data stays separate from local records.</small>')
 }
 return section('Encrypted team sync','<p>'+esc(team.profile)+' as '+esc(team.alias)+' in '+esc(team.dir.name)+'</p><p role="status">'+esc(team.status)+'</p>'+
  '<button id="syncNow" '+(team.busy?'disabled':'')+'>Sync now</button> <button id="stopTeam">Disconnect</button><p>All shared activity, counted once per event across devices. Global filters apply only to local reports.</p>')+
  cards(team.members.map(m=>card(m.alias,[...m.totals].map(([key,value])=>'<p>'+esc(key)+' <b>'+fmt(value)+'</b></p>').join('')||'<p>No shared activity yet.</p>',m.devices+' device(s) | Last snapshot '+stamp(m.time))))
}
async function connectTeam({profile,alias,password},f){
 if(typeof window.showDirectoryPicker!=='function')return tell('Open the Windows dashboard in Edge or Chrome for folder access.',true)
 let dir
 try{dir=await window.showDirectoryPicker({mode:'readwrite',id:'limitly-team'})}catch{return tell('Folder access cancelled. No sync started.')}
 const key='limitly.device.'+JSON.stringify([profile,alias])
 const device=localStorage.getItem(key)||crypto.randomUUID()
 localStorage.setItem(key,device)
 f.reset()
 team={dir,device,profile,alias,password,members:[],status:'Connecting'}
 await syncFolder(team)
}
async function syncFolder(session){
 if(!session||session.busy||session!==team)return
 const {dir,password,profile,alias,device}=session
 session.busy=true
 session.status='Checking snapshots...'
 if(page==='Team')render()
 try{
  const snapshots=[],files=[]
  for await(const [key,handle] of dir.entries()){
   const m=/^limitly-([a-f0-9-]{36})\.team$/.exec(key)
   if(!m||handle.kind!=='file')continue
   if(files.length>=20)throw Error()
   files.push([m[1],handle])
  }
  if(files.length===20&&!files.some(([id])=>id===device))throw Error()
  for(const [id,handle] of files){
   if(session!==team)return
   const file=await handle.getFile()
   if(file.size>7600000)throw Error()
   const data=await api('team-read',{pack:JSON.parse(await file.text()),password,device:id})
   if(id!==device)snapshots.push(data)
   else if(data.alias!==alias)throw Error()
  }
  const pack=await api('team-pack',{profile,alias,password,device})
  snapshots.push(await api('team-read',{pack,password,device}))
  if(session!==team)return
  const handle=await dir.getFileHandle('limitly-'+device+'.team',{create:true})
  const writer=await handle.createWritable()
  try{
   await writer.write(JSON.stringify(pack))
   if(session!==team)return await writer.abort()
   await writer.close()
  }catch(err){await writer.abort().catch(()=>{});throw err}
  session.members=teamTotals(snapshots)
  session.status='Synced '+stamp(Date.now())+' | '+snapshots.length+' device(s)'
 }catch{
  session.status='Sync failed. Check the passphrase, alias, folder access and file integrity. Maximum 20 devices. Showing last successful results.'
 }finally{
  session.busy=false
  if(session===team&&page==='Team')render()
 }
}
setInterval(()=>syncFolder(team),60000)
startWorkspace()
