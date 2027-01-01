import test from 'node:test'
import assert from 'node:assert/strict'
import {app} from './server.js'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
test('dashboard, origin checks, deduplication, persistence and correction',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'limitly-'))
 const start=()=>app(join(dir,'test.db'),14765).listen(14765,'127.0.0.1')
 let s=start()
 t.after(()=>{s.close(()=>rmSync(dir,{recursive:true}))})
 await once(s,'listening')
 const url='http://127.0.0.1:14765'
 const post=(path,data,origin=url)=>fetch(url+path,{method:'POST',headers:{connection:'close',origin,'Content-Type':'application/json'},body:JSON.stringify(data)})
 const state=()=>fetch(url+'/state',{headers:{connection:'close'}}).then(r=>r.json())
 const page=await (await fetch(url)).text()
 new Function(page.split('<script>')[1].split('</script>')[0])
 assert.equal((await post('/add',{},'https://example.org')).status,403)
 assert.equal((await post('/goal',{goal:-1})).status,400)
 await post('/goal',{goal:10})
 await post('/add',{})
 const id=crypto.randomUUID()
 for(let i=0;i<2;i++)await post('/observe',{id},'chrome-extension://'+'a'.repeat(32))
 assert.equal((await state()).events.length,2)
 await post('/remove',{id})
 await new Promise(resolve=>s.close(resolve))
 s=start();await once(s,'listening')
 const data=await state()
 assert.equal(data.goal,10)
 assert.deepEqual(data.events.map(e=>e.source),['Manual'])
})


import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
test('extension retains original time across offline retry and restart',async()=>{
 JSON.parse(readFileSync('extension/manifest.json','utf8'))
 const saved={desktop:true},listeners={},sent=[]
 let online=false,alarm,badge
 const on=name=>({addListener:f=>listeners[name]=f})
 const chrome={
  storage:{local:{get:()=>({...saved}),set:obj=>Object.assign(saved,obj),remove:key=>delete saved[key]}},
  alarms:{get:()=>alarm,create:()=>alarm=true,clear:()=>alarm=false,onAlarm:on('alarm')},
  action:{onClicked:on('click'),setBadgeText:o=>badge=o.text,setTitle:()=>{}},
  runtime:{sendNativeMessage:async(_,event)=>{sent.push(JSON.parse(JSON.stringify(event)));if(!online)throw Error();return {ok:true}},onStartup:on('start'),onInstalled:on('install'),onMessage:on('message')}
 }
 const boot=()=>runInNewContext(readFileSync('extension/worker.js','utf8'),{chrome,AbortSignal,fetch:async(_,opts)=>{
  sent.push(JSON.parse(opts.body))
  if(!online)throw Error()
  return {ok:true,json:async()=>true}
 }})
 boot()
 const id=crypto.randomUUID()
 await new Promise(resolve=>listeners.message({id},{origin:'https://chatgpt.com',frameId:0},resolve))
 await listeners.start()
 assert.equal(alarm,true)
 assert.equal(saved['send:'+id].id,id)
 online=true
 boot()
 await listeners.start()
 assert.deepEqual(sent[0],sent.at(-1))
 assert.deepEqual({...saved['web:'+id]},sent[0])
 assert.equal(alarm,false)
 assert.equal(saved['send:'+id],undefined)
})
test('hosted page works without network and merges exports once',async()=>{
 const elements={},data={}
 const getElementById=id=>elements[id]??={replaceChildren(){},append(){}}
 const document={getElementById,body:{classList:{toggle(){}}},querySelector:()=>({}),createElement:()=>({append(){}})}
 const localStorage={getItem:k=>data[k],setItem:(k,v)=>data[k]=v}
 runInNewContext(readFileSync('web/index.html','utf8').split('<script>')[1].split('</script>')[0],
  {document,location:{origin:'https://example.vercel.app'},localStorage,crypto,setInterval(){}})
 await elements.add.onclick()
 const event={id:crypto.randomUUID(),time:Date.now(),source:'Observed'}
 elements.file.files=[{size:150,text:()=>JSON.stringify({events:[event]})}]
 await elements.file.onchange()
 await elements.file.onchange()
 assert.equal(elements.total.textContent,2)
 assert.equal(elements.feedback.textContent,'Added 0 messages.')
 assert.equal(elements.weekly.textContent,'2 messages')
})

test('V2 capture, delayed dashboard, retry, live updates and no desktop dependency',async()=>{
 const listeners={},saved={}
 const on=name=>({addListener:f=>listeners[name]=f})
 const chrome={
  action:{onClicked:on('click'),setBadgeText(){}},
  alarms:{onAlarm:on('alarm')},
  runtime:{onInstalled:on('installed'),onStartup:on('startup'),onMessage:on('message')},
  storage:{onChanged:on('change'),local:{
   get:()=>({...saved}),set:updates=>Object.assign(saved,updates),
   remove:keys=>keys.forEach(key=>delete saved[key])
  }}
 }
 runInNewContext(readFileSync('extension/worker.js','utf8'),{chrome})
 const send=id=>new Promise(resolve=>listeners.message({id},{origin:'https://chatgpt.com',frameId:0},resolve))
 assert.equal(listeners.message({id:crypto.randomUUID()},{origin:'https://example.com',frameId:0}),undefined)
 const id=crypto.randomUUID()
 assert.equal(await send(id),true)
 assert.deepEqual(Object.keys(saved),['web:'+id])
 let raw=JSON.stringify({goal:12,events:[{source:'Manual',time:1,id:crypto.randomUUID()}]}),blocked=true
 const document={documentElement:{dataset:{}},addEventListener(){},dispatchEvent(){}}
 const ctx={chrome,document,Event,navigator:{locks:{request:(_,fn)=>fn()}},
  localStorage:{getItem:()=>raw,setItem:(_,value)=>{if(blocked)throw Error();raw=value}}}
 await runInNewContext(readFileSync('extension/dashboard.js','utf8'),ctx)
 assert.equal(document.documentElement.dataset.limitly,'pending')
 assert.ok(saved['web:'+id])
 blocked=false
 await ctx.drain()
 assert.equal(document.documentElement.dataset.limitly,'connected')
 assert.equal(JSON.parse(raw).goal,12)
 assert.equal(JSON.parse(raw).events.length,2)
 assert.deepEqual(saved,{})
 await send(id)
 await ctx.drain()
 assert.equal(JSON.parse(raw).events.length,2)
 const next=crypto.randomUUID()
 await send(next)
 listeners.change({['web:'+next]:{newValue:saved['web:'+next]}},'local')
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(JSON.parse(raw).events.length,3)
 assert.deepEqual(saved,{})
})

test('ChatGPT capture uses fallback markers, rejects Shift+Enter and deduplicates gestures',()=>{
 for(const mode of ['turn','route','stop','article','role']){
  const listeners={},sent=[],location={pathname:'/'}
  let mutate,changed=false
  const document={documentElement:{},querySelector:()=>changed&&mode==='stop',
   querySelectorAll:selector=>({length:Number(changed&&!selector.includes('img')&&selector.includes(mode))})}
  const target={closest:()=>target,matches:()=>false,querySelector:()=>true}
  const ctx={crypto,location,document,window:{addEventListener:(name,fn)=>listeners[name]=fn},
   MutationObserver:class{constructor(fn){mutate=fn}observe(){}},setInterval(){},clearInterval(){},
   chrome:{runtime:{sendMessage:async msg=>sent.push(msg)}}}
  runInNewContext(readFileSync('extension/counter.js','utf8'),ctx)
  const fire=(type,extra={})=>listeners[type]({type,target,isTrusted:true,button:0,key:'Enter',...extra})
  fire('keydown',{shiftKey:true})
  fire('keydown',{isTrusted:false})
  changed=true
  mutate()
  assert.equal(sent.length,0)
  changed=false
  fire(mode==='role'?'keydown':'pointerdown')
  mutate()
  assert.equal(sent.length,0)
  if(mode==='route')location.pathname='/c/new'
  changed=true
  mutate()
  fire('click')
  fire('submit')
  mutate()
  assert.equal(sent.length,1,mode)
  assert.deepEqual(Object.keys(sent[0]),['id'])
 }
})

import {ledger,record} from './ledger.js'
test('local ledger rejects unknown fields, bad units and duplicate events, rolls back invalid imports',()=>{
 const l=ledger(':memory:')
 const r=record({kind:'Usage',metric:'Messages',quantity:1})
 assert.equal(l.put(r),1);assert.equal(l.put(r),0)
 assert.throws(()=>l.put({...r,prompt:'not allowed'}))
 assert.throws(()=>l.merge([{...r,id:crypto.randomUUID()},{...r,metric:'bad'}]))
 assert.deepEqual(l.all(),[r])
 assert.throws(()=>record({kind:'Quota',metric:'Percent',used:120,limit:100,reset:null}))
 l.close()
})

import {desktop} from './desktop.js'
import {relay,frame} from './native.js'
test('native frames reach authenticated desktop SQLite, block wrong origin, invalid sizes and replay',async t=>{
 const config={port:14764,secret:'test-secret',origin:'chrome-extension://'+'a'.repeat(32)+'/'}
 const s=desktop(':memory:',14764,config.secret,'session').listen(14764,'127.0.0.1')
 t.after(()=>s.close())
 await once(s,'listening')
 const f=frame({id:crypto.randomUUID(),time:Date.now()})
 for(let i=0;i<2;i++)assert.equal(await relay([f.subarray(0,2),f.subarray(2)],config.origin,config),true)
 await assert.rejects(relay([f],'wrong',config))
 await assert.rejects(relay([Buffer.alloc(2053)],config.origin,config))
 await assert.rejects(relay([frame({bogus:true})],config.origin,config))
 const origin='http://127.0.0.1:14764'
 const state=key=>fetch(origin+'/state',{method:'POST',headers:{origin,authorization:'Bearer '+key,'content-type':'application/json'},body:'{}'})
 assert.equal((await state('bad')).status,403)
 const rows=await (await state('session')).json()
 assert.equal(rows.length,1);assert.equal(rows[0].source,'Observed')
})

test('extension uses native transport without loopback permissions',()=>{
 const m=JSON.parse(readFileSync('extension/manifest.json'))
 assert.ok(m.permissions.includes('nativeMessaging'))
 assert.equal(m.host_permissions,undefined)
 assert.match(readFileSync('LimitlyHost.cs','utf8'),/native.js/)
})

test('provider adapters support visible percent only, decimal commas, missing and ambiguous panels, private preview',()=>{
 const el={getClientRects:()=>[1],checkVisibility:()=>true,getAttribute:key=>({'aria-label':'Session usage','aria-valuenow':'41,5','aria-valuemax':'100'})[key],innerText:'private draft'}
 let nodes=[el]
 const ctx={TextEncoder,location:{pathname:'/settings/usage'},document:{querySelector:()=>el,querySelectorAll:()=>nodes}}
 runInNewContext(readFileSync('extension/scan.js','utf8'),ctx)
 for(const p of ['Claude','Gemini','ChatGPT']){
  nodes=[el]
  ctx.location.pathname='/settings/usage'
  if(p==='ChatGPT'){assert.equal(ctx.scan(p,false),null);ctx.location.pathname='/'}
  assert.equal(ctx.scan(p,false).used,41.5)
  assert.deepEqual(Object.keys(ctx.scan(p,true)),['low','high'])
  nodes=[el,el];assert.equal(ctx.scan(p,false),null)
  nodes=[];assert.equal(ctx.scan(p,false),null)
 }
})

import {estimate,totals,cost} from './economy.js'
test('versioned prices, cache discounts, media and tools, distinct currencies and recurring fees',()=>{
 const p=record({kind:'Price',currency:'USD',input:2,output:5,cached:1,media:0.1,tool:1,effective:'2025-01-01',url:'https://example.org/rates'})
 const u={input:1000000,cached:500000,output:1000000,media:5,tool:1}
 const e=estimate([p],p,u)
 assert.equal(e.amount,8);assert.equal(e.priceId,p.id)
 assert.throws(()=>cost(p,{...u,cached:1000001}))
 assert.equal(estimate([{...p,effective:'2026-01-01',input:4},p],p,u).amount,9)
 assert.equal(e.amount,8)
 assert.deepEqual(totals([e,record({kind:'Bill',currency:'INR',period:'2026-01-01',amount:90}),record({kind:'Subscription',amount:20,cycle:'Monthly',currency:'USD',renewal:'2026-01-03'})]),{'USD Estimate ':8,'INR Bill ':90,'USD Subscription Monthly':20})
})

import {predict,accuracy,pairs} from './meter.js'
test('meter preserves no draft, needs five matching quota samples, measures coverage and model isolation',()=>{
 const scope=record({kind:'Usage',metric:'Credits',quantity:1})
 const req={scope,task:'Coding',bytes:120,budget:500,prompt:'private'}
 const rows=[]
 for(let i=0;i<5;i++){
  const p=predict(rows,req)
  assert.equal(p.impact,null)
  assert.ok(!JSON.stringify(p).includes('private'))
  rows.push(p,record({kind:'Actual',input:30,output:300,amount:null,currency:'USD',delta:i,predictionId:p.id}))
 }
 assert.deepEqual(predict(rows,req).impact,[0,2,4])
 assert.equal(predict(rows,{...req,scope:{...scope,model:'Next'}}).samples,0)
 assert.equal(accuracy(pairs(rows)).coverage,100)
 assert.equal(accuracy(pairs(rows)).mae,25)
})

import {report} from './report.js'
test('reports isolate profiles, warn at threshold and discard expired quota forecasts',()=>{
 const now=Date.now()
 const q=record({kind:'Quota',metric:'Credits',used:85,limit:100,reset:now+3600000})
 const rows=[q,{...q,time:now-120000,used:65},record({kind:'Usage',metric:'Upload',profile:'Team',quantity:3})]
 const a=report(rows,{metric:'Upload'},now+100)
 assert.equal(a.quotas[0].remaining,15);assert.ok(a.quotas[0].eta)
 assert.equal(a.alerts.length,1);assert.equal(a.members.length,2);assert.equal(a.bars.at(-1).value,3)
 assert.equal(report(rows,{},now+7200000).quotas[0].remaining,null)
 assert.equal(report(rows,{period:'Monthly'}).bars.length,12)
})

import {seal,unseal,csv} from './backup.js'
test('encrypted export restores to a clean ledger, rejects tampering and wrong password',async()=>{
 const row=record({kind:'Profile',profile:'Private name',role:'Owner'})
 const password='local fixture only'
 const pack=await seal([row],password)
 assert.ok(!JSON.stringify(pack).includes(row.profile))
 const l=ledger(':memory:')
 assert.equal(l.merge(await unseal(pack,password)),1)
 assert.deepEqual(l.all(),[row])
 await assert.rejects(unseal(pack,password+'x'))
 await assert.rejects(unseal({...pack,data:'xxxx'+pack.data.slice(4)},password))
 assert.ok(csv([{profile:'=123'}]).includes("'=123"))
 l.close()
})

test('desktop HTTP integration renders all ten screens, records a quota, calculates a preview and exports',async t=>{
 const url='http://127.0.0.1:14760',session='test-only'
 const s=desktop(':memory:',14760,'test-secret',session).listen(14760,'127.0.0.1')
 await once(s,'listening');t.after(()=>s.close())
 const elements={},document={getElementById:id=>elements[id]??={}}
 const ctx={document,sessionStorage:{key:session},location:{hash:''},TextEncoder,setInterval(){},
  history:{},fetch:(p,opts)=>fetch(url+p,{...opts,headers:{...opts.headers,origin:url}})}
 const script=await (await fetch(url+'/app.js')).text()
 assert.ok((await (await fetch(url+'/')).text()).includes('id="view"'))
 runInNewContext(script,ctx)
 await ctx.api('add',{kind:'Quota',used:5,limit:30,metric:'Messages',reset:null})
 await ctx.api('add',{kind:'Usage',metric:'Upload',quantity:2})
 const prediction=await ctx.api('meter',{scope:{profile:'Personal',account:'Default',provider:'ChatGPT',model:'Default'},task:'Writing',bytes:60,budget:100,save:true})
 assert.equal(prediction.input[0],12)
 for(const title of runInNewContext('pages',ctx)){
  await elements.nav.onclick({target:{tagName:'BUTTON',textContent:title}})
  assert.equal(elements.title.textContent,title,elements.message.textContent)
  assert.ok(elements.view.innerHTML.length>80)
  if(title==='Overview')assert.match(elements.view.innerHTML,/25<\/strong>Messages remaining/)
  if(title==='Images')assert.match(elements.view.innerHTML,/<strong>2<\/strong>/)
 }
 assert.equal((await ctx.api('export')).rows.length,3)
 await assert.rejects(ctx.api('add',{kind:'Usage',quantity:0,metric:'Tokens'}))
})

import {countInput} from './provider.js'
test('opt-in API counting uses fixed provider hosts, blocks redirects, rejects malformed results',async()=>{
 for(const [provider,host] of [['ChatGPT','api.openai.com'],['Gemini','generativelanguage.googleapis.com'],['Claude','api.anthropic.com']]){
  const scope={provider,model:'example'}
  assert.equal(await countInput(scope,'test','dummy',async(url,opts)=>{
   assert.equal(new URL(url).hostname,host);assert.equal(opts.redirect,'error')
   assert.ok(!url.includes('dummy'));assert.ok(!opts.body.includes('dummy'))
   return {ok:true,json:async()=>({totalTokens:9,input_tokens:9})}
  }),9)
  await assert.rejects(countInput(scope,'test','dummy',async()=>({ok:true,json:async()=>({})})))
 }
 await assert.rejects(countInput({provider:'Antigravity',model:'test'},'test','dummy'))
})


import {vault} from './provider.js'
test('Windows protected credential round trip and deletion',{skip:process.platform!=='win32'},async()=>{
 const scope={provider:'Claude',account:crypto.randomUUID(),profile:'Test'}
 try{
  await vault(scope,'count','save','test-value-only')
  assert.equal(await vault(scope,'count','read'),'test-value-only')
 }finally{await vault(scope,'count','clear')}
 await assert.rejects(vault(scope,'count','read'))
})

import {bill} from './billing.js'
test('organization costs normalize cents, separate account scope and reject partial or absent reports',async()=>{
 const scope={provider:'Claude',account:'Work',model:'Example',profile:'Personal'}
 const mock=data=>async()=>({ok:true,json:async()=>data})
 const data={data:[{results:[{currency:'USD',amount:'135.5'}]}]}
 const r=await bill(scope,'2025-01-01','test',mock(data))
 assert.equal(r.amount,1.355);assert.equal(r.source,'Verified');assert.equal(r.model,'Organization')
 await assert.rejects(bill(scope,'2025-01-01','test',mock({...data,has_more:true})))
 await assert.rejects(bill(scope,'2025-01-01','test',mock({data:[]})))
 const open=await bill({...scope,provider:'ChatGPT'},'2025-01-01','test',mock({data:[{results:[{amount:{value:3.5,currency:'usd'}}]}]}))
 assert.equal(open.amount,3.5)
})


import {publish,restore} from './release.js'
import {registration} from './pair.js'
import {execFileSync} from 'node:child_process'
test('per-user registration binds one exact browser origin',()=>{
 const r=registration('Brave','c'.repeat(32))
 assert.equal(r.key,registration('Chrome','c'.repeat(32)).key)
 assert.equal(r.key.split(String.fromCharCode(92)).slice(2,4).join('/'),'Google/Chrome')
 assert.equal(r.manifest.allowed_origins.length,1)
 assert.match(r.key,/^HKCU/)
 assert.throws(()=>registration('Unknown','*'))
 assert.throws(()=>registration('Chrome','bad'))
})
test('portable tagged bundle recovery to a separate tree',()=>{
 const d=mkdtempSync(join(tmpdir(),'limitly-git-'))
 try{
  const repo=join(d,'repo'),target=join(d,'remote')
  const git=(...args)=>execFileSync('git',args,{stdio:'pipe'})
  git('init','-b','main',repo)
  const at=(...args)=>git('-C',repo,'-c','user.email=test@localhost','-c','user.name=Test',...args)
  at('commit','--allow-empty','-m','test');at('tag','-a','v1.0.0','-m','first')
  at('commit','--allow-empty','-m','next')
  at('bundle','create',target+'.bundle','--all')
  git('clone','--bare',target+'.bundle',target)
  const copy=restore(target,'v1.0.0',d)
  assert.equal(git('-C',copy,'rev-parse','HEAD').toString(),at('rev-parse','v1.0.0^{}').toString())
 }finally{rmSync(d,{recursive:true})}
})

test('automatic quota capture is opt-in, rejects mismatched providers and queues a single repeated snapshot',async()=>{
 const listeners={},saved={desktop:true,watchClaude:true}
 const on=key=>({addListener:f=>listeners[key]=f})
 const chrome={action:{setBadgeText(){}},storage:{local:{get:()=>({...saved}),set:v=>Object.assign(saved,v)}},
  alarms:{onAlarm:on('alarm'),get:()=>true},runtime:{onInstalled:on('install'),onMessage:on('message'),onStartup:on('start'),getURL:()=> 'chrome-extension://test/popup.html',sendNativeMessage:async()=>({ok:false})}}
 runInNewContext(readFileSync('extension/worker.js','utf8'),{chrome,crypto})
 const message={provider:'Claude',metric:'Percent',used:55,limit:100,reset:null}
 const sender={frameId:0,origin:'https://claude.ai',url:'https://claude.ai/settings/usage'}
 const send=()=>new Promise(resolve=>listeners.message(message,sender,resolve))
 assert.equal(listeners.message({...message,provider:'Gemini'},sender,()=>{}),undefined)
 assert.equal(await send(),true);assert.equal(await send(),true)
 assert.equal(Object.keys(saved).filter(k=>k.startsWith('send:')).length,1)
 saved.watchClaude=false;assert.equal(await send(),false)
})

import {install,uninstall} from './install.js'
import {writeFileSync,existsSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
test('clean versioned installation, duplicate protection, launcher and non-destructive uninstall',{skip:process.platform!=='win32'},()=>{
 const d=mkdtempSync(join(tmpdir(),'Limitly install '))
 try{
  const dir=install(d)
  assert.throws(()=>install(d))
  writeFileSync(join(dir,'personal.txt'),'keep')
  uninstall(dir)
  assert.ok(existsSync(join(dir,'personal.txt')))
  assert.ok(!existsSync(join(dir,'launch.js')))
 }finally{rmSync(d,{recursive:true})}
})
test('legacy V2 data migrates exactly once across restart',()=>{
 const d=mkdtempSync(join(tmpdir(),'Limitly-migrate-')),file=join(d,'old.db')
 try{
  const db=new DatabaseSync(file)
  db.exec('CREATE TABLE events(id TEXT PRIMARY KEY,time INTEGER,source TEXT)')
  db.prepare('INSERT INTO events VALUES(?,?,?)').run(crypto.randomUUID(),Date.now(),'Observed')
  db.close()
  for(let i=0;i<2;i++){const l=ledger(file);assert.equal(l.all().length,1);l.close()}
 }finally{rmSync(d,{recursive:true})}
})

import {observation} from './native.js'
test('shared plan reads both live label formats, ignores unrelated progress, rejects ambiguous readings',()=>{
 const ctx={}
 runInNewContext(readFileSync('extension/codex.js','utf8'),ctx)
 const now=Date.now()
 const fixture=['5-hour limit\nResets in 4h 45m\n51% left','Weekly limit\nResets in 6d 23h\n92% left','Vercel has used 0% of its limit 100%']
 const root={querySelectorAll:s=>s.includes('progressbar')?fixture.map(innerText=>({getClientRects:()=>[1],checkVisibility:()=>true,parentElement:{innerText,querySelector:()=>null}})):[]}
 const values=ctx.readPlan(root,now)
 assert.equal(values.length,2);assert.equal(values[0].used,49);assert.equal(values[1].used,8)
 assert.equal(values[0].reset,now+285*60000);assert.equal(values[1].reset,now+167*3600000)
 assert.equal(ctx.planRow('Weekly limit 0% left',now).used,100)
 assert.equal(ctx.planRow('5-hour limit 100% remaining',now).used,0)
 assert.equal(ctx.planRow('Weekly limit 90% used',now).used,90)
 assert.equal(ctx.planRow('Weekly limit 101% left',now),null)
 assert.equal(ctx.planRow('Weekly limit 10% left 5-hour limit 15% left',now),null)
 assert.equal(ctx.planRow('Weekly limit',now),null)
 fixture.push('Weekly limit 13% left')
 assert.equal(ctx.readPlan(root,now).length,1)
})
test('Codex worker restricts origin and route, deduplicates and sends distinct SQLite windows',async()=>{
 const saved={desktop:true}
 let handle
 const chrome={storage:{local:{get:async()=>({...saved}),set:async data=>Object.assign(saved,data)}},runtime:{onMessage:{addListener:fn=>handle=fn}}}
 runInNewContext(readFileSync('extension/plan-worker.js','utf8'),{chrome,crypto,retry(){}})
 const now=Date.now()
 const msg={type:'plan',rows:[{metric:'5-hour',used:85,reset:now+3600000},{metric:'Weekly',used:96,reset:now+86400000}]}
 const sender={frameId:0,origin:'https://chatgpt.com',url:'https://chatgpt.com/settings/usage?tab=overview'}
 assert.equal(handle(msg,{...sender,url:'https://chatgpt.com/c/test'},()=>{}),undefined)
 assert.equal(handle(msg,{...sender,frameId:2},()=>{}),undefined)
 assert.equal(handle({...msg,rows:[{metric:'Weekly',used:-5,reset:null}]},sender,()=>{}),undefined)
 const send=()=>new Promise(resolve=>handle(msg,sender,resolve))
 assert.ok(await send());assert.ok(await send())
 const rows=Object.keys(saved).filter(k=>k.startsWith('send:')).map(k=>observation(saved[k]))
 assert.equal(rows.length,2);assert.equal(saved.planHistory.length,2)
 const status=report(rows)
 assert.deepEqual(status.quotas.map(q=>q.remaining).sort((a,b)=>a-b),[4,15])
 assert.match(JSON.stringify(status.alerts),/95% alert/);assert.match(JSON.stringify(status.alerts),/80% alert/)
 assert.equal(report(rows,{},now+2*86400000).quotas.every(q=>q.remaining===null),true)
 msg.rows[0].used=90;await send()
 assert.equal(saved.planHistory.length,3)
 assert.match(JSON.stringify(report([observation(saved['send:'+saved.planHistory[0].id])]).alerts),/90% alert/)
 saved.planEnabled=false;assert.equal(await send(),false)
})


test('extension dispatch and hosted panel show remaining, countdown and stale reset without the desktop',async()=>{
 const nodes=[],listeners={},saved={}
 class Element {
  constructor(tag){this.tag=tag;this.style={};this.children=[];nodes.push(this)}
  append(...items){this.children.push(...items)}
  before(box){this.children.unshift(box)}
  replaceChildren(){this.children=[]}
 }
 const chrome={storage:{onChanged:{addListener:fn=>listeners.update=fn},local:{get:async()=>saved,set:async data=>Object.assign(saved,data)}},
  runtime:{onMessage:{addListener:fn=>listeners.receive=fn},sendMessage:msg=>new Promise(reply=>listeners.receive(msg,{origin:'https://chatgpt.com',frameId:0,url:'https://chatgpt.com/settings/usage?tab=overview'},reply))}}
 runInNewContext(readFileSync('extension/plan-worker.js','utf8'),{chrome,crypto})
 const anchor={getClientRects:()=>[1],checkVisibility:()=>true,parentElement:{innerText:'5-hour limit\nResets in 2h 15m\n9% left',querySelector:()=>null}}
 const document={addEventListener(){},querySelectorAll:s=>s.includes('progressbar')?[anchor]:[]}
 runInNewContext(readFileSync('extension/codex.js','utf8'),{window:{},location:{pathname:'/settings/usage'},document,chrome,setInterval(){}})
 await new Promise(r=>setImmediate(r))
 assert.equal(saved.planHistory[0].used,91)
 assert.deepEqual(Object.keys(saved),['planHistory'])
 const main=new Element('main')
 runInNewContext(readFileSync('extension/plan-panel.js','utf8'),{chrome,location:{origin:'https://limitly-rho.vercel.app'},document:{createElement:tag=>new Element(tag),querySelector:()=>main},setInterval(){}})
 await new Promise(r=>setImmediate(r))
 assert.equal(main.children.length,1)
 const text=()=>nodes.map(n=>n.textContent).join(' ')
 assert.match(text(),/9% left/);assert.match(text(),/90% alert/);assert.match(text(),/2h 15m/);assert.match(text(),/Weekly · Unknown/)
 saved.planHistory[0].reset=Date.now()-1
 listeners.update({planHistory:{}})
 await new Promise(r=>setImmediate(r))
 assert.match(text(),/Refresh after reset/)
})

function readUsage(url,items,now=Date.now()){
 const anchors=items.map(([label,text])=>({innerText:text,textContent:label,parentElement:{innerText:text},getClientRects:()=>[1],checkVisibility:()=>true}))
 return runInNewContext(readFileSync('extension/provider-read.js','utf8')+'\nreadProvider()',{location:new URL(url),URLSearchParams,document:{querySelectorAll:()=>anchors},Date:class extends Date{static now(){return now}}})
}
async function saveUsage(msg){
 const saved={desktop:true},chrome={runtime:{id:'test',getURL:p=>'ext://test/'+p,onMessage:{addListener:f=>chrome.send=f}},storage:{local:{get:async()=>saved,set:async o=>Object.assign(saved,o)}}}
 runInNewContext(readFileSync('extension/provider-worker.js','utf8'),{chrome,crypto,URL,retry(){}})
 const popup={id:'test',url:chrome.runtime.getURL('popup.html')}
 assert.equal(chrome.send(msg,{origin:'https://example.com'},()=>{}),undefined)
 for(let i=0;i<2;i++)assert.ok(await new Promise(resolve=>{if(!chrome.send(msg,popup,resolve))resolve(false)}))
 const rows=Object.keys(saved).filter(k=>k.startsWith('send:')).map(k=>observation(saved[k]))
 assert.equal(rows.length,msg.rows.length)
 return rows
}
test('Gemini Usage handles year rollover, true zero and ambiguous text',async()=>{
 const url='https://gemini.google.com/usage?pli=1'
 const items=[['Current usage','Current usage 0% used Resets at 6:16 PM'],['Weekly limit','Weekly limit Resets Jan 5 at 11:16 PM 10% left']]
 const m=readUsage(url,items,+new Date(2026,11,30,10))
 assert.equal(m.rows[0].used,0)
 assert.equal(m.rows[1].reset,+new Date(2027,0,5,23,16))
 assert.equal(readUsage('https://gemini.google.com/app',items),null)
 assert.equal(readUsage(url,[['Weekly limit','0% used 40% used']]).status,'unsupported')
 const rows=await saveUsage(readUsage(url,items))
 assert.match(JSON.stringify(report(rows).alerts),/90% alert/)
})

test('Claude separates session, all models and model limits from plan restrictions',async()=>{
 const url='https://claude.ai/settings/usage'
 const items=[['Current session','Current session Resets in 2 hr 5 min 11% used'],['All models','All models 81% used'],['Sonnet only','Sonnet only 25% remaining']]
 const m=readUsage(url,items)
 assert.ok(Math.abs(m.rows[0].reset-Date.now()-7500000)<5000)
 const rows=await saveUsage(m)
 assert.deepEqual(rows.map(r=>r.used),[11,81,75])
 assert.equal(readUsage('https://claude.ai/chat/123',items),null)
 const gate=readUsage('https://claude.ai/upgrade',[['','Usage settings are only available on Pro, Max, and Ultra plans.']])
 assert.equal(gate.status,'restricted')
 assert.equal((await saveUsage(gate)).length,0)
})

test('Antigravity only accepts explicit model percentages inside usage views',async()=>{
 const url='https://antigravity.google.com/remote?path=%2F'
 const items=[['Gemini 3 Pro','Gemini 3 Pro 5% remaining Resets in 4h'],['Claude Sonnet','Claude Sonnet 50% used']]
 assert.equal(readUsage(url+'onboarding',items).status,'setup')
 assert.equal(readUsage(url+'chat',[]),null)
 const rows=await saveUsage(readUsage(url+'settings%2Fusage',items))
 assert.deepEqual(rows.map(r=>r.used),[95,50])
 assert.match(JSON.stringify(report(rows).alerts),/95% alert/)
 assert.throws(()=>observation({...rows[0],metric:'Percent'}))
 assert.equal(readUsage(url+'usage',[['Gemini Pro','Gemini Pro 45%']]).status,'unsupported')
})

test('Antigravity remote Settings dialog reports Gemini weekly remaining without guessing resets',async()=>{
 const visible={getClientRects:()=>[1],checkVisibility:()=>true}
 const dialog={...visible,innerText:'Plan\nGemini Models\nWeekly Limit Remaining\n100%',querySelectorAll:()=>[{...visible,innerText:'Usage'}]}
 const read=()=>runInNewContext(readFileSync('extension/provider-read.js','utf8')+'\nreadProvider()',{location:new URL('https://antigravity.google.com/remote'),URLSearchParams,document:{querySelectorAll:()=>[dialog]}})
 const [row]=await saveUsage(read())
 assert.equal(row.metric,'Gemini weekly')
 assert.equal(row.used,0)
 assert.equal(row.reset,null)
 dialog.innerText+='\nGemini Models Weekly Limit Remaining 5%'
 assert.equal(read().status,'unsupported')
 dialog.querySelectorAll=()=>[]
 assert.equal(read(),null)
})

test('release versions and packaged browser files agree',()=>{
 const {version}=JSON.parse(readFileSync('package.json'))
 assert.equal(JSON.parse(readFileSync('extension/manifest.json')).version,version)
 for(const path of ['web/home.html','web/index.html','README.md'])assert.ok(readFileSync(path,'utf8').includes(version),path)
 assert.ok(readFileSync('web/index.html','utf8').includes('/Limitly-Extension-v'+version+'.zip'))
 const files=JSON.parse(readFileSync('distribution.json'))
 const scripts=JSON.parse(readFileSync('extension/manifest.json')).content_scripts.flatMap(entry=>entry.js)
 for(const file of [...scripts,'provider-worker.js','provider-read.js','provider-watch.js'])assert.ok(files.includes('extension/'+file))
})

import {quotaEvent,localQuota} from './local-quota.js'
import {writeFileSync as writeQuotaFixture} from 'node:fs'
test('local Codex reads only explicit usage fields and keeps zero separate from missing credits',async t=>{
 const root=mkdtempSync(join(tmpdir(),'limitly-quota-'))
 t.after(()=>rmSync(root,{recursive:true}))
 const time=Date.now()-40000,reset=Math.floor(time/1000)+300
 const event={type:'event_msg',timestamp:new Date(time).toISOString(),payload:{type:'token_count',private:'secret',rate_limits:{limit_id:'codex',credits:{balance:'0'},primary:{used_percent:44,window_minutes:300,resets_at:reset}}}}
 const line=JSON.stringify(event)
 writeQuotaFixture(join(root,'rollout-test.jsonl'),line+'\n{partial')
 assert.deepEqual(await localQuota(root),{time,balance:0,rows:[{metric:'5-hour',used:44,reset:reset*1000}]})
 assert.equal(quotaEvent(line.replace('"0"','null')).balance,null)
 assert.equal(quotaEvent(line.replace('"codex"','"other"')),null)
 assert.equal(quotaEvent(line.replace('"event_msg"','"message"')),null)
 assert.equal(quotaEvent(line.replace('"0"','"12.25"')).balance,12.25)
})
test('paired quota sync uses native messaging without opening tabs and respects pause',async()=>{
 let calls=0
 const saved={desktop:true},on={addListener(){}}
 const chrome={storage:{local:{get:async()=>saved,set:async o=>Object.assign(saved,o),remove:async keys=>{for(const k of [keys].flat())delete saved[k]}}},alarms:{onAlarm:on,clear:async()=>{},get:async()=>true},runtime:{onInstalled:on,onStartup:on,onMessage:on,sendNativeMessage:async(_,req)=>{calls++;assert.equal(req.type,'local-quota');return {localCodex:{balance:0}}}}}
 const context={chrome}
 runInNewContext(readFileSync('extension/worker.js','utf8'),context)
 await context.syncLocalCodex()
 assert.equal(saved.localCodex.balance,0)
 saved.planEnabled=false
 await context.syncLocalCodex()
 assert.equal(calls,1)
 assert.equal(saved.localCodex,undefined)
})

test('toolbar credits ignore message text, costs, percentages and ambiguous balances',()=>{
 const context={}
 runInNewContext(readFileSync('extension/credit-label.js','utf8'),context)
 const read=(values,inChat=false)=>context.creditLabel({querySelectorAll:()=>values.map(innerText=>({innerText,closest:()=>inChat,getAttribute:()=>null,getClientRects:()=>[1],checkVisibility:()=>true}))})
 assert.equal(read(['0 credits remaining']),0)
 assert.equal(read(['AI credits balance: 18.75']),18.75)
 assert.equal(read(['5 credits left','6 credits left']),null)
 assert.equal(read(['5 credits left'],true),null)
 assert.equal(read(['Buy 200 credits','90% left','3 credits used','1,000 credits left']),null)
})
test('only an enabled provider can save a credit label in its own slot',async()=>{
 const saved={inlineGemini:true}
 let receive
 const chrome={runtime:{onMessage:{addListener:fn=>receive=fn}},storage:{local:{get:async()=>saved,set:async data=>Object.assign(saved,data)}}}
 runInNewContext(readFileSync('extension/credit-worker.js','utf8'),{chrome})
 const send=(origin,amount)=>new Promise(resolve=>{if(!receive({type:'credit-label',amount},{origin,frameId:0},resolve))resolve(false)})
 assert.equal(await send('https://example.org',7),false)
 assert.equal(await send('https://claude.ai',7),false)
 assert.equal(await send('https://gemini.google.com',-1),false)
 assert.equal(await send('https://gemini.google.com',0),true)
 assert.equal(saved.balanceGemini.amount,0)
})

import {buildWeb} from './build-web.js'
import {readdirSync as listOutput} from 'node:fs'
test('Vercel publishes only the mobile shell and matching extension',t=>{
 const dir=mkdtempSync(join(tmpdir(),'limitly-build-'))
 t.after(()=>rmSync(dir,{recursive:true}))
 buildWeb(dir)
 const name='Limitly-Extension-v'+JSON.parse(readFileSync('package.json')).version+'.zip'
 assert.deepEqual(listOutput(dir).sort(),[name,'connections.js','drive.js','google.html','icon-192.png','icon-512.png','index.html','manifest.webmanifest','mobile.js','sw.js','transfer.js'])
 assert.deepEqual(readFileSync(join(dir,'index.html')),readFileSync('web/index.html'))
 const zip=readFileSync(join(dir,name))
 let offset=0
 for(const file of JSON.parse(readFileSync('distribution.json')).filter(f=>f.startsWith('extension/'))){
  assert.equal(zip.readUInt32LE(offset),0x04034b50)
  const start=offset+30+zip.readUInt16LE(offset+26)
  assert.equal(zip.toString('utf8',offset+30,start),file.slice(10))
  offset=start+zip.readUInt32LE(offset+18)
  assert.deepEqual(zip.subarray(start,offset),readFileSync(file))
 }
 assert.equal(zip.readUInt32LE(offset),0x02014b50)
})

test('media counts require a confirmed send, ignore old images and deduplicate repeated mutations',()=>{
 let mutate,turns=1,uploads=3,outputs=2
 const listeners={},sent=[]
 const document={querySelector:()=>null,querySelectorAll:q=>({length:q.includes('img')?(q.includes('assistant')?outputs:uploads):turns})}
 const ctx={document,crypto,location:{pathname:'/c/1'},window:{addEventListener:(k,f)=>listeners[k]=f},setInterval(){},clearInterval(){},MutationObserver:class{constructor(f){mutate=f}observe(){}},chrome:{runtime:{sendMessage:async msg=>sent.push(msg)}}}
 runInNewContext(readFileSync('extension/counter.js','utf8'),ctx)
 mutate()
 assert.equal(sent.length,0)
 listeners.keydown({isTrusted:true,key:'Enter',type:'keydown',target:{closest:()=>true}})
 uploads+=2;mutate()
 assert.equal(sent.length,0)
 turns++;mutate();outputs++;mutate();mutate()
 const rows=sent.filter(m=>m.type==='activity').map(({type,...m})=>observation({...m,provider:'ChatGPT',time:Date.now()}))
 assert.deepEqual(rows.map(x=>[x.metric,x.quantity]),[['Upload',2],['Generation',1]])
 assert.equal(sent.length,3)
 assert.throws(()=>observation({provider:'ChatGPT',metric:'Upload',quantity:21,id:crypto.randomUUID(),time:Date.now()}))
})

test('optional chat counters require trusted sends and new turns without reading conversation content',()=>{
 for(const [provider,origin,pathname] of [['Claude','https://claude.ai','/chat/1'],['Gemini','https://gemini.google.com','/app/1']]){
  const events={},sent=[]
  let change,n=4
  const ctx={crypto,location:{origin,pathname},window:{addEventListener:(k,f)=>events[k]=f},document:{querySelectorAll:()=>({length:n})},MutationObserver:class{constructor(f){change=f}observe(){}},chrome:{runtime:{sendMessage:async m=>sent.push(m)}}}
  runInNewContext(readFileSync('extension/chat-activity.js','utf8'),ctx)
  const enter={type:'keydown',key:'Enter',isTrusted:true,target:{closest:()=>true}}
  events.keydown({...enter,shiftKey:true});n++;change()
  events.keydown({...enter,isTrusted:false});n++;change()
  events.keydown(enter);change()
  assert.equal(sent.length,0)
  n++;change();change()
  assert.equal(sent.length,1)
  assert.deepEqual(Object.keys(sent[0]),['type','id'])
  const body={provider,id:sent[0].id,time:Date.now(),metric:'Messages',quantity:1}
  assert.equal(observation(body).kind,'Usage')
  assert.throws(()=>observation({...body,quantity:2}))
 }
})

test('web prompt meter shows ranges, separates blank rates from free use and keeps drafts out of storage',()=>{
 const nodes={},el=id=>nodes[id]??={value:'',replaceChildren(){},append(){}}
 const document={getElementById:el,body:{classList:{toggle(){}}},querySelector:()=>({}),createElement:()=>({append(){}})}
 const ctx={TextEncoder,document,location:{origin:'https://example.vercel.app'},localStorage:{getItem(){},setItem(){throw Error('Unexpected write')}},setInterval(){}}
 runInNewContext(readFileSync('web/index.html','utf8').split('<script>')[1].split('</script>')[0],ctx)
 const p=ctx.promptEstimate(100,'Summary',1000,2,5,1)
 assert.deepEqual(Array.from(p.input),[20,29,50])
 assert.equal(p.output[1],250)
 assert.equal(p.cost[1],1308/1e6)
 assert.equal(p.credits[2],1.05)
 assert.equal(ctx.promptEstimate(10,'Coding',0),null)
 assert.equal(ctx.promptEstimate(10,'Coding',500,0,0).cost[1],0)
 el('draft').value='private draft'
 el('cap').valueAsNumber=1000
 el('creditRate').valueAsNumber=2
 el('available').valueAsNumber=0
 el('predict').oninput()
 assert.match(el('confidence').textContent,/shortfall/)
 assert.equal(el('costBand').textContent,'Unknown')
 el('clearDraft').onclick()
 assert.equal(el('draft').value,'')
 assert.equal(el('creditBand').textContent,'Unknown')
})

test('opt-in alerts deduplicate readings, ignore stale data, handle escalation, reset and pause',async()=>{
 const sent=[],row={metric:'Weekly',time:Date.now(),reset:Date.now()+100000,used:80}
 const saved={alertsEnabled:true,planHistory:[row,{...row,used:99}]}
 const on={addListener(){}}
 let next=null
 const chrome={storage:{local:{get:async()=>saved,set:async o=>Object.assign(saved,o)},onChanged:on},permissions:{contains:async()=>true},
  alarms:{onAlarm:on,clear:async()=>next=null,create:async(_,a)=>next=a.when},notifications:{create:async(_,o)=>sent.push(o.message)},runtime:{onStartup:on,onInstalled:on}}
 const ctx={chrome}
 runInNewContext(readFileSync('extension/alerts.js','utf8'),ctx)
 await ctx.checkAlerts();await ctx.checkAlerts()
 assert.equal(sent.length,1);assert.equal(next,row.reset)
 row.used=92;await ctx.checkAlerts();assert.match(sent[1],/90%/)
 row.reset=Date.now()-1000;await ctx.checkAlerts();await ctx.checkAlerts()
 assert.match(sent[2],/reset time/);assert.equal(next,null)
 row.reset=null;row.time-=3600000;await ctx.checkAlerts()
 row.time=Date.now();saved.alertsEnabled=false;await ctx.checkAlerts()
 assert.equal(sent.length,3)
})

import {teamPack,readTeam} from './team.js'
test('team snapshots encrypt one profile, suppress private fields, reject tampering and incorrect passphrases',async()=>{
 const password='passphrase for tests',device=crypto.randomUUID()
 const data=[record({kind:'Usage',quantity:2,metric:'Upload',account:'Private',model:'Private'}),record({kind:'Usage',quantity:42,metric:'Messages',profile:'Work'}),record({kind:'Quota',metric:'Credits',used:3,limit:7,reset:null})]
 const pack=await teamPack(data,{password,device,alias:'Sam',profile:'Personal'})
 const snapshot=await readTeam(pack,password,device)
 assert.equal(snapshot.rows.length,1)
 assert.equal(snapshot.rows[0].quantity,2)
 assert.equal(snapshot.rows[0].time%86400000,0)
 assert.ok(!JSON.stringify(snapshot).includes('Private'))
 await assert.rejects(readTeam(pack,password,crypto.randomUUID()))
 await assert.rejects(readTeam(pack,password+'x',device))
 await assert.rejects(readTeam({...pack,data:pack.data.slice(0,-8)+'AAAAAAAA'},password,device))
})
test('two devices exchange encrypted files, deduplicate overlapping events and disconnect without new writes',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'limitly-share-'))
 t.after(()=>rmSync(dir,{recursive:true}))
 const folder={
  async *entries(){for(const name of listOutput(dir))yield [name,{kind:'file',getFile:async()=>({size:readFileSync(join(dir,name)).length,text:async()=>readFileSync(join(dir,name),'utf8')})}]},
  async getFileHandle(name){let raw;return {createWritable:async()=>({write:async data=>raw=data,close:async()=>writeFileSync(join(dir,name),raw),abort:async()=>{}})}}
 }
 const shared=record({kind:'Usage',metric:'Messages',quantity:4})
 const device=alias=>{
  const records=[shared,record({kind:'Usage',metric:'Messages',quantity:1})]
  const context={setInterval(){},startWorkspace(){},stamp:String,page:'Overview',api:(path,args)=>path==='team-pack'?teamPack(records,args):readTeam(args.pack,args.password,args.device)}
  runInNewContext('let team=null'+readFileSync('web/app.js','utf8').split('let team=null')[1],context)
  const session={alias,profile:'Personal',dir:folder,device:crypto.randomUUID(),password:'test team passphrase',members:[]}
  context.session=session
  runInNewContext('team=session',context)
  return {session,run:()=>context.syncFolder(session),stop:()=>runInNewContext('team=null',context)}
 }
 const a=device('Alice'),b=device('Bob')
 await a.run();await b.run();await a.run()
 assert.equal(listOutput(dir).length,2)
 assert.equal(a.session.members.length,2)
 assert.equal(a.session.members.reduce((s,m)=>s+m.totals.get('ChatGPT / Messages'),0),6)
 const bytes=()=>listOutput(dir).map(p=>readFileSync(join(dir,p),'utf8')).join('')
 const prev=bytes()
 b.session.password+='wrong'
 await b.run()
 assert.match(b.session.status,/failed/)
 a.stop();await a.run()
 assert.equal(bytes(),prev)
})

test('credit labels refresh unchanged zero only while visible and ignore conflicting values',async()=>{
 let tick,now=1000,labels=['Remaining AI credits: 0']
 const seen=[]
 const document={hidden:false,addEventListener(){},querySelectorAll:()=>labels.map(innerText=>({innerText,getAttribute(){},closest:()=>false,getClientRects:()=>[1],checkVisibility:()=>true}))}
 const context={window:{},document,location:{pathname:'/app'},setInterval:f=>tick=f,Date:{now:()=>now},chrome:{runtime:{id:'test',sendMessage:async msg=>{seen.push(msg.amount);return true}}}}
 runInNewContext(readFileSync('extension/credit-label.js','utf8'),context)
 await new Promise(resolve=>setImmediate(resolve))
 now+=30000;await tick()
 assert.deepEqual(seen,[0])
 now+=30000;await tick()
 document.hidden=true;now+=60000;await tick()
 assert.deepEqual(seen,[0,0])
 document.hidden=false;labels=['8 available credits','AI credits available: 5'];await tick()
 assert.equal(seen.length,2)
 labels=['8 available credits'];await tick()
 assert.deepEqual(seen,[0,0,8])
 context.location.pathname='/settings/usage';now+=60000;await tick()
 assert.equal(seen.length,3)
})

import {windowsRuntime} from './windows-runtime.js'
test('Windows runtime handles native ARM, emulation, alternate Edge locations and unsupported Node',()=>{
 const env={ProgramFiles:'native','ProgramFiles(x86)':'fallback',PROCESSOR_ARCHITECTURE:'ARM64'}
 const arm=windowsRuntime(env,'arm64',p=>p.startsWith('native'))
 assert.equal(arm.emulated,false)
 assert.ok(arm.edge.startsWith('native'))
 assert.equal(windowsRuntime(env,'x64',()=>false).emulated,true)
 assert.equal(windowsRuntime(env,'arm64',()=>false).edge,undefined)
 assert.throws(()=>windowsRuntime(env,'ia32'))
 assert.match(readFileSync('build-host.cmd','utf8'),/platform:anycpu/i)
})

test('mobile icons have declared dimensions and offline cache excludes private requests',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'limitly-mobile-'))
 t.after(()=>rmSync(dir,{recursive:true}));buildWeb(dir)
 const manifest=JSON.parse(readFileSync(join(dir,'manifest.webmanifest')))
 assert.equal(manifest.display,'standalone')
 for(const icon of manifest.icons){
  const data=readFileSync(join(dir,icon.src))
  assert.equal(data.readUInt32BE(16)+'x'+data.readUInt32BE(20),icon.sizes)
 }
 const events={},origin='https://limitly-rho.vercel.app'
 runInNewContext(readFileSync(join(dir,'sw.js'),'utf8'),{URL,self:{location:{origin},addEventListener:(k,f)=>events[k]=f},fetch:async()=>{throw Error()},caches:{open:async()=>({match:async()=>42})}})
 const get=(url,method='GET')=>{let response;events.fetch({request:{url,method},respondWith:p=>response=p});return response}
 assert.equal(await get(origin+'/'),42)
 assert.equal(get(origin+'/?private=1'),undefined)
 assert.equal(get(origin+'/','POST'),undefined)
 assert.equal(get('https://example.org/'),undefined)
 assert.equal(get(origin+'/auth'),undefined)
})

test('phone transfer encrypts only validated readings and daily activity, excludes private fields and rejects a wrong passphrase',async()=>{
 const ctx={crypto,TextEncoder,TextDecoder,btoa,atob}
 const tx=runInNewContext(readFileSync('web/transfer.js','utf8')+'\ntransfers',ctx)
 const time=Date.now(),pass='test credentials only'
 const data={time,totals:[4,3,1,2,0],draft:'private',rows:[{name:'Gemini',metric:'Weekly',value:0,time,reset:null,account:'private'}]}
 const raw=await tx.seal(data,pass)
 assert.ok(!raw.includes('Gemini'))
 const result=await tx.open(raw,pass)
 assert.equal(result.rows[0].value,0)
 assert.ok(!JSON.stringify(result).includes('private'))
 await assert.rejects(tx.open(raw,pass+'y'))
 await assert.rejects(tx.seal(data,'short'))
 data.rows[0].value=200
 assert.throws(()=>tx.clean(data))
})

test('Drive transport encrypts uploads, reads without overwriting and refuses a mismatched passphrase',async()=>{
 const ctx={crypto,TextEncoder,TextDecoder,URLSearchParams,btoa,atob}
 const tx=runInNewContext(readFileSync('web/transfer.js','utf8')+'\ntransfers',ctx)
 const sync=runInNewContext(readFileSync('web/drive.js','utf8')+'\ndriveSync',ctx)
 const session={controller:new AbortController(),password:'sample passphrase',token:'test',publish:true}
 const data={time:Date.now(),totals:[3,2,0,1,0],rows:[]}
 let file,writes=0
 const mock=async(url,opts)=>{
  assert.equal(new URL(url).hostname,'www.googleapis.com')
  assert.equal(opts.headers.Authorization,'Bearer test')
  if(opts.method==='POST'){writes++;file=opts.body.split('\r\n')[7];return {ok:true}}
  if(opts.method==='PATCH'){writes++;file=opts.body;return {ok:true}}
  if(url.includes('alt=media'))return {ok:true,text:async()=>file}
  return {ok:true,json:async()=>({files:file?[{id:'id1'}]:[]})}
 }
 tx.capture=()=>data
 await sync(session,tx,mock)
 assert.ok(!file.includes('totals'))
 const got=await sync({...session,publish:false},tx,mock)
 assert.equal(got.data.totals[0],3)
 await assert.rejects(sync({...session,password:'bad password 123'},tx,mock))
 assert.equal(writes,1)
 data.totals[0]=4
 await sync(session,tx,mock)
 assert.equal(writes,2)
})

test('phone warnings include fresh thresholds and zero credits and omit old or reset balances',()=>{
 const code=readFileSync('web/mobile.js','utf8')
 const warn=runInNewContext(code.slice(code.indexOf('function phoneWarnings'))+'\nphoneWarnings',{})
 const now=Date.now(),row={name:'Codex',metric:'Weekly',time:now,value:20}
 const results=warn([row,{...row,value:10},{...row,value:5},{...row,value:21},{...row,metric:'Credits',value:0},{...row,time:now-900001},{...row,reset:now}],now)
 assert.deepEqual(Array.from(results,r=>r.level),[80,90,95,0])
 assert.equal(readFileSync('web/index.html','utf8').split('id=phoneNotify').length,2)
})

test('hosted connections are separate and support back navigation',()=>{
 const html=readFileSync('web/index.html','utf8')
 const home=html.split('<div id=overview>')[1].split('<div id=connections')[0]
 assert.ok(home.includes('id=total')&&!home.includes('id=devices')&&!home.includes('id=setup'))
 const nodes={},ctx={location:{hash:''},document:{},window:{scrollTo(){},addEventListener(){}},$:id=>nodes[id]??={setAttribute(){},removeAttribute(){}}}
 runInNewContext(html.split('<script>')[2].split('</script>')[0],ctx)
 for(const hash of ['','#connections','#overview']){
  ctx.location.hash=hash;ctx.showPage()
  assert.equal(nodes.overview.hidden,hash==='#connections')
  assert.equal(nodes.connections.hidden,hash!=='#connections')
 }
})

test('overview keeps zero, missing, expired, stale and snapshot balances distinct',()=>{
 const groups=runInNewContext(readFileSync('web/transfer.js','utf8')+'\ncreditGroups',{TextEncoder})
 const row={name:'Local Codex',metric:'Credits',value:0,time:1000000}
 const result=groups([row,{...row,name:'Claude',metric:'Weekly',reset:1000001}], [{...row,name:'Codex',value:12,time:1},{...row,name:'Gemini',time:1}],1000002)
 assert.equal(result.length,5)
 assert.equal(result[0].metrics.size,0)
 assert.equal(result[1].metrics.get('Credits').label,'0 credits')
 assert.equal(result[2].metrics.get('Weekly').label,'Reset passed')
 assert.equal(result[3].metrics.get('Credits').stale,true)
 assert.equal(groups([],[],1000002)[3].metrics.size,0)
})

import {directQuota,claudeRows,liveCodex} from './local-quota.js'
import {PassThrough} from 'node:stream'
test('direct limits isolate buckets, timestamps and zero without prompts',async()=>{
 const now=Date.now(),reset=Math.floor(now/1000)+1800
 const r={limitId:'codex',primary:{usedPercent:0,windowDurationMins:300,resetsAt:reset},credits:{balance:'0'}}
 assert.equal(directQuota({rateLimits:{...r,limitId:'other'}}),null)
 assert.equal(directQuota({rateLimits:r}).balance,0)
 assert.equal(claudeRows({five_hour:{used_percentage:0,resets_at:reset}},now)[0].used,0)
 assert.equal(claudeRows({seven_day:{used_percentage:10,resets_at:1}},now).length,0)
 assert.equal(await liveCodex('codex.exe'),null)
 const calls=[]
 const result=await liveCodex(join(tmpdir(),'codex.exe'),()=>{
  const p=new PassThrough();p.stdin=new PassThrough();p.stdout=new PassThrough();p.kill=()=>{}
  p.stdin.on('data',chunk=>{
   const msg=JSON.parse(chunk);calls.push(msg.method)
   if(msg.id)setImmediate(()=>p.stdout.write(JSON.stringify({id:msg.id,result:msg.id===1?{}:{rateLimitsByLimitId:{codex:r}}})+'\n'))
  })
  return p
 })
 assert.equal(result.rows[0].used,0)
 assert.deepEqual(calls,['initialize','initialized','account/rateLimits/read'])
})

test('normal-use quotas validate site, opt-in, direction, conflicts and zero for every browser provider',async()=>{
 let receive
 const saved={}
 const ctx={chrome:{runtime:{onMessage:{addListener:fn=>receive=fn}},storage:{local:{get:async()=>saved,set:async data=>Object.assign(saved,data)}}}}
 for(const script of ['credit-label','credit-worker'])runInNewContext(readFileSync('extension/'+script+'.js','utf8'),ctx)
 const send=(origin,labels)=>new Promise(resolve=>{if(!receive({type:'normal-limits',rows:ctx.visibleLimits(labels)},{origin:'https://'+origin,frameId:0},resolve))resolve(false)})
 for(const [origin,name,label,used] of [['chatgpt.com','ChatGPT','5-hour limit 40% left',60],['gemini.google.com','Gemini','Current usage 0% used',0],['claude.ai','Claude','Current session 100% remaining',0],['antigravity.google.com','Antigravity','Gemini Models Weekly Limit Remaining: 0%',100]]){
  assert.equal(await send(origin,[label]),false)
  saved['inline'+name]=true
  assert.equal(await send(origin,[label]),true)
  assert.equal(saved['normal'+name][0].used,used)
 }
 assert.equal(await send('claude.ai',['Gemini Pro 4% left']),false)
 assert.equal(await send('gemini.google.com',['Weekly 5% left','Weekly 9% left']),false)
 assert.equal(await send('chatgpt.com',['Weekly 30%','Weekly 200% left','2% left']),false)
})

import {appHealth} from './local-quota.js'
test('account wizard detects CLI files without returning private paths',async()=>{
 const dir=tmpdir(),exe=join(dir,'codex.exe')
 const flags=await appHealth({PATH:dir,LIMITLY_CODEX_EXE:exe},async f=>f===exe||f===join(dir,'claude.cmd'))
 assert.deepEqual(flags,{codex:true,configured:true,claude:true,antigravity:false})
 assert.equal((await appHealth({PATH:'relative',LIMITLY_CODEX_EXE:'codex.exe'},async()=>true)).configured,false)
})
test('wizard distinguishes active, expired, stale and missing sources',()=>{
 const check=runInNewContext(readFileSync('web/connections.js','utf8')+'\nproviderHealth',{})
 const now=2000000,row={name:'Local Codex',metric:'5-hour',time:now,reset:now+100,value:0}
 assert.equal(check('Codex',[row],null,now).state,'Current')
 assert.equal(check('Codex',[row],null,now+100).state,'Reset passed')
 assert.equal(check('Codex',[{...row,time:1,reset:null}],null,now).state,'Stale')
 const report={sites:{Gemini:'repair'},bridge:'ready',apps:{configured:false}}
 assert.match(check('Gemini',[],report,now).steps[0],/Site access missing/)
 assert.equal(check('Claude',[],report,now).state,'No reading')
 assert.match(check('Codex',[],report,now).steps.join(' '),/LIMITLY_CODEX_EXE/)
})
test('wizard checks pairing only when enabled and filters native metadata',async()=>{
 let paired=false,calls=0
 const chrome={storage:{local:{get:async()=>({desktop:paired,inlineGemini:true,inlineClaude:true})}},runtime:{getManifest:()=>({version:'5'}),sendNativeMessage:async()=>{calls++;return {apps:{configured:true,private:'secret'}}}},scripting:{getRegisteredContentScripts:async()=>[{id:'inlinegemini'}]},permissions:{contains:async()=>true}}
 const code=readFileSync('extension/worker.js','utf8')
 const check=runInNewContext('async function connectionCheck'+code.split('async function connectionCheck')[1]+'\nconnectionCheck',{chrome,storage:chrome.storage.local})
 assert.equal((await check()).bridge,'off')
 assert.equal(calls,0)
 paired=true
 const result=await check()
 assert.equal(result.bridge,'ready')
 assert.equal(result.sites.Gemini,'ready')
 assert.equal(result.sites.Claude,'repair')
 assert.equal(result.apps.private,undefined)
 chrome.runtime.sendNativeMessage=async()=>{throw Error()}
 assert.equal((await check()).bridge,'offline')
})
test('background tabs record changes without renewing old labels',async()=>{
 for(const label of ['Weekly 60% left','Current session 60% left','Current usage 60% left','Gemini Pro 60% left']){
  let tick,now=1000,labels=[label,'AI credits left: 3']
  const seen=[],document={hidden:true,addEventListener(){},querySelectorAll:()=>labels.map(innerText=>({innerText,getAttribute(){},closest:()=>false,getClientRects:()=>[1],checkVisibility:()=>true}))}
  runInNewContext(readFileSync('extension/credit-label.js','utf8'),{window:{},document,location:{pathname:'/app'},setInterval:f=>tick=f,Date:{now:()=>now},chrome:{runtime:{id:'test',sendMessage:async msg=>{seen.push(msg);return true}}}})
  now+=120000;await tick();assert.equal(seen.length,0)
  labels=[label.replace('60','50'),'AI credits left: 0'];await tick()
  assert.equal(seen[0].rows[0].used,50);assert.equal(seen[1].amount,0)
  now+=120000;await tick();assert.equal(seen.length,2)
 }
})

import {agyRows,liveAgy} from './local-quota.js'
test('Antigravity CLI separates model groups, refuses counts, duplicates and stale errors',async()=>{
 const sample='Gemini Models | 5-hour | 0% | 4h\n Weekly 80.5% 1d\nClaude and GPT Weekly 90% 3d'
 assert.deepEqual(agyRows(sample,1).map(r=>[r.metric,r.used]),[['Gemini 5-hour',100],['Gemini weekly',19.5],['Claude/GPT weekly',10]])
 assert.deepEqual(agyRows('Gemini Weekly 20% used\nGemini Weekly 101%\nGemini Weekly 4 left\nGemini Weekly 10%\nGemini Weekly 40%'),[])
 const ok=await liveAgy((exe,args,opts,cb)=>{
  assert.match(exe,/agy\.exe$/);assert.deepEqual(args,['usage']);assert.equal(opts.windowsHide,true)
  cb(null,sample)
 })
 assert.equal(ok.status,'observed')
 assert.equal((await liveAgy((e,a,o,cb)=>cb({code:'ENOENT'},sample))).status,'missing')
 assert.equal((await liveAgy((e,a,o,cb)=>cb(null,'sign in'))).status,'unsupported')
})
test('Antigravity independent opt-in drops data after disabling and clears failed readings',async()=>{
 const state={desktop:true},calls=[]
 const storage={get:async()=>state,set:async x=>Object.assign(state,x),remove:async k=>delete state[k]}
 const code=readFileSync('extension/worker.js','utf8')
 const runtime={sendNativeMessage:async(id,msg)=>{calls.push(msg.type);return {status:'observed',rows:[{time:Date.now(),metric:'Gemini weekly',used:0,extra:'omit'}]}}}
 const sync=runInNewContext(code.slice(code.indexOf('let agySerial='))+'\nsyncAgy',{storage,chrome:{runtime}})
 await sync();assert.equal(calls.length,0)
 state.agyLimits=true;await sync();assert.equal(state.localAgy.rows[0].used,0);assert.equal(state.localAgy.rows[0].extra,undefined)
 runtime.sendNativeMessage=async()=>{throw Error()};await sync();assert.equal(state.localAgy.status,'unavailable');assert.equal(state.localAgy.rows.length,0)
 state.planEnabled=false;await sync();assert.equal(state.localAgy,undefined)
})
