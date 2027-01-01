// One laptop publishes an encrypted summary. Reading never modifies local usage.
const transfers=(()=>{
 const encode=new TextEncoder()
 const bytes=n=>crypto.getRandomValues(new Uint8Array(n))
 const b64=a=>btoa(Array.from(a,x=>String.fromCharCode(x)).join(''))
 const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
 async function key(password,salt){
  if(typeof password!=='string'||password.length<12||password.length>256)throw Error('Use a passphrase of 12 to 256 characters.')
  const base=await crypto.subtle.importKey('raw',encode.encode(password),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 }
 const names=['Codex','Local Codex','Gemini','Claude','Antigravity','ChatGPT']
 const num=x=>Number.isFinite(x)&&x>=0&&x<=1e12
 const validTime=t=>Number.isSafeInteger(t)&&t>0&&t<=Date.now()+60000
 function clean(data){
  if(!validTime(data.time)||!Array.isArray(data.rows)||data.rows.length>48||!Array.isArray(data.totals)||data.totals.length!==5||!data.totals.every(n=>num(n)&&Number.isInteger(n)))throw Error('Invalid snapshot')
  const rows=data.rows.map(({name,metric,value,time,reset})=>{
   if(!names.includes(name)||!['Credits','Weekly','5-hour','Current','Session','Sonnet','Opus','Gemini weekly','Gemini 5-hour','Claude/GPT weekly','Claude/GPT 5-hour','Gemini Pro','Gemini Flash','Claude models','GPT-OSS'].includes(metric)||
    !validTime(time)||!num(value)||metric!=='Credits'&&value>100||!(reset===null||Number.isSafeInteger(reset)&&reset>0&&reset<=time+8*86400000))throw Error('Invalid reading')
   return {name,metric,value,time,reset}
  })
  return {time:data.time,totals:data.totals,rows}
 }
 async function seal(data,password){
  const salt=bytes(16),iv=bytes(12)
  const raw=encode.encode(JSON.stringify(clean(data)))
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(password,salt),raw)
  return JSON.stringify({format:'Limitly-1',salt:b64(salt),iv:b64(iv),data:b64(new Uint8Array(cipher))})
 }
 async function open(text,password){
  if(typeof text!=='string'||text.length>32000)throw Error('Invalid file size')
  const pack=JSON.parse(text),salt=unb64(pack.salt),iv=unb64(pack.iv)
  if(pack.format!=='Limitly-1'||salt.length!==16||iv.length!==12)throw Error('Invalid snapshot')
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv},await key(password,salt),unb64(pack.data))
  return clean(JSON.parse(new TextDecoder().decode(raw)))
 }
 function capture(){
  const today=new Date().toDateString()
  const totals=[0,0,0,0,0]
  for(const e of JSON.parse(localStorage.getItem('limitly.manual')||'{}').events||[]){
   if(new Date(e.time).toDateString()!==today)continue
   const i=e.metric==='Upload'?3:e.metric==='Generation'?4:['ChatGPT','Gemini','Claude'].indexOf(e.provider||'ChatGPT')
   if(i>=0)totals[i]+=e.quantity??1
  }
  return clean({time:Date.now(),totals,rows:JSON.parse(document.getElementById('deviceData').textContent||'[]')})
 }
 return {seal,open,capture,clean}
})()
if(typeof document!=='undefined')(()=>{
 const get=id=>document.getElementById(id)
 const feedback=text=>get('transferStatus').textContent=text
 const password=()=>get('passphrase').value
 const panel=get('received')
 let current=null
 function render(data,fresh=true){
  current=data
  const add=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;panel.append(n)}
  panel.replaceChildren()
  add('h2','Laptop snapshot')
  add('p','Captured '+new Date(data.time).toLocaleString()+' | Totals for that day on the laptop')
  const [chat,gem,claude,photos,images]=data.totals
  add('p','ChatGPT '+chat+' | Gemini '+gem+' | Claude '+claude+' | Photos '+photos+' | Generated '+images)
  if(!data.rows.length)add('p','No provider readings in this snapshot.')
  const grid=document.createElement('div');grid.className='phoneCards';panel.append(grid)
  for(const r of data.rows){
   const expired=r.reset&&r.reset<=Date.now()
   const card=document.createElement('article')
   const text=(tag,value)=>{const node=document.createElement(tag);node.textContent=value;card.append(node)}
   text('small',r.name+' / '+r.metric)
   text('b',expired?'Reset passed':r.value+(r.metric==='Credits'?' credits':'% remaining'))
   if(!expired&&r.metric!=='Credits'){
    const bar=document.createElement('progress')
    bar.max=100;bar.value=r.value;bar.style.accentColor=r.value<=10?'#b83b29':r.value<=20?'#bf7400':'#6751db'
    bar.setAttribute('aria-label',r.name+' '+r.metric+' remaining')
    card.append(bar)
   }
   text('small',(Date.now()-r.time>900000?'Stale | ':'')+'Seen '+new Date(r.time).toLocaleString())
   if(r.reset)text('small','Reset '+new Date(r.reset).toLocaleString())
   grid.append(card)
  }
  panel.hidden=false
  if(fresh)document.dispatchEvent(new CustomEvent('limitly-received',{detail:data}))
 }
 async function receive(raw,pass){
  const data=await transfers.open(raw,pass)
  localStorage.setItem('limitly.encrypted',raw)
  render(data)
  feedback('Snapshot unlocked. Only the encrypted copy is saved.')
  return data
 }
 const action=fn=>async()=>{try{await fn()}catch{feedback('Check the file and passphrase. Use at least 12 characters.')}finally{get('passphrase').value=''}}
 get('saveDevice').onclick=action(async()=>{
  const raw=await transfers.seal(transfers.capture(),password())
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([raw],{type:'application/octet-stream'}))
  link.download='Limitly-phone.limitly'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  feedback('Encrypted snapshot created. Send it to your phone and enter the same passphrase there.')
 })
 get('loadDevice').onclick=action(async()=>{
  const file=get('phoneFile').files[0]
  if(!file||file.size>32000)throw Error()
  await receive(await file.text(),password())
  get('phoneFile').value=''
 })
 get('unlockDevice').onclick=action(()=>receive(localStorage.getItem('limitly.encrypted'),password()))
 get('lockDevice').onclick=()=>{current=null;panel.replaceChildren();panel.hidden=true;get('passphrase').value='';feedback('Snapshot locked.')}
 get('forgetDevice').onclick=()=>{get('lockDevice').click();localStorage.removeItem('limitly.encrypted');feedback('Saved snapshot removed from this browser.')}
 setInterval(()=>{if(current&&!document.hidden)render(current,false)},30000)
 window.limitlyReceiver={receive,feedback,password,render}
})()

// Group the latest observation for each provider and metric. Never add balances across devices.
function creditGroups(local,remote,now){
 const groups=['ChatGPT','Codex','Claude','Gemini','Antigravity'].map(name=>({name,metrics:new Map()}))
 for(const [rows,source] of [[local,'This browser'],[remote,'Laptop snapshot']]){
  for(const row of rows){
   const group=groups.find(g=>g.name===(row.name==='Local Codex'?'Codex':row.name))
   if(!group||group.metrics.get(row.metric)?.time>=row.time)continue
   const expired=!!row.reset&&row.reset<=now
   group.metrics.set(row.metric,{...row,source:source+(row.name==='Local Codex'?' / desktop':''),
    label:expired?'Reset passed':row.value+(row.metric==='Credits'?' credits':'% left'),
    stale:now-row.time>900000,expired})
  }
 }
 return groups
}
if(typeof document!=='undefined')(()=>{
 const board=document.getElementById('credits')
 let remote=[]
 function draw(){
  let local=[]
  try{local=transfers.capture().rows}catch{ /* The extension can be unavailable on mobile. */ }
  const groups=creditGroups(local,remote,Date.now())
  board.replaceChildren()
  const add=(parent,tag,text)=>{const el=document.createElement(tag);el.textContent=text;parent.append(el);return el}
  for(const {name,metrics} of groups){
   const card=add(board,'article','')
   add(card,'h2',name)
   if(!metrics.size)add(card,'small','No reading yet')
   if(name==='Codex'&&(!metrics.has('5-hour')||metrics.get('5-hour').expired)){
    add(card,'small','5-hour: waiting for a current reading')
   }
   const entries=Array.from(metrics.values()).sort((a,b)=>Number(b.metric==='Credits')-Number(a.metric==='Credits'))
   for(const r of entries){
    const line=add(card,'div','')
    add(line,'span',r.metric)
    const value=add(line,'b',r.label)
    if(r.reset&&!r.expired)add(card,'small','Resets '+new Date(r.reset).toLocaleString())
    if(!r.expired&&r.value===0)value.className='emptyBalance'
    add(card,'small',(r.stale?'Stale / ':'')+r.source+' / '+new Date(r.time).toLocaleString())
   }
  }
  document.getElementById('noCredits').hidden=groups.some(g=>g.metrics.size)
 }
 new MutationObserver(draw).observe(document.getElementById('deviceData'),{childList:true,characterData:true,subtree:true})
 document.addEventListener('limitly-received',event=>{remote=event.detail.rows;draw()})
 document.getElementById('lockDevice').addEventListener('click',()=>{remote=[];draw()})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)draw()})
 setInterval(draw,30000)
 draw()
})()
