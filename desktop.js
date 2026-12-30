import {teamPack,readTeam} from './team.js'
import {localQuota} from './local-quota.js'
import {polling,syncBill} from './billing.js'
import {vault,countInput} from './provider.js'
import {seal,unseal,csv} from './backup.js'
import {report} from './report.js'
import {predict} from './meter.js'
import {same} from './economy.js'
import {estimate} from './economy.js'
import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync,existsSync,copyFileSync} from 'node:fs'
import {join} from 'node:path'
import {ledger,record,validId} from './ledger.js'
import {observation} from './native.js'
export const token=()=>randomBytes(32).toString('hex')
export function desktop(file,port,secret,session){
 if(!secret||!session||secret===session)throw Error('Missing pairing')
 const store=ledger(file),host='127.0.0.1:'+port
 const polls=polling(store)
 let since=0,hits=0
 const server=createServer(async(req,res)=>{
  function json(value,status=200){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value))}
  try{
   const origin=req.headers.origin
   if(req.headers.host!==host||origin&&origin!=='http://'+host)return json(false,403)
   if(req.method==='GET'&&['/','/app.js','/style.css'].includes(req.url)){
    const name=req.url==='/'?'home.html':req.url.slice(1)
    const body=readFileSync(new URL('./web/'+name,import.meta.url))
    res.writeHead(200,{'Content-Type':({'home.html':'text/html','app.js':'text/javascript','style.css':'text/css'})[name]+'; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",'Referrer-Policy':'no-referrer'})
    return res.end(body)
   }
   if(req.url==='/health'&&req.method==='GET')return json({name:'Limitly',schema:1})
   const native=req.url==='/native'
   if(req.method!=='POST'||req.headers.authorization!=='Bearer '+(native?secret:session)||(!native&&!origin)||req.headers['content-type']!=='application/json')return json(false,403)
   if(Date.now()-since>60000){since=Date.now();hits=0}
   if(++hits>500)return json(false,429)
   const chunks=[];let size=0
   for await(const chunk of req){size+=chunk.length;if(size>(native?2048:8000000))return json(false,413);chunks.push(chunk)}
   const body=JSON.parse(Buffer.concat(chunks).toString())
   if(native){
    const r=observation(body)
    const account=store.all().find(x=>x.kind==='Account'&&x.provider===r.provider)
    if(account&&!account.enabled)return json(false,409)
    if(account)Object.assign(r,{account:account.account,profile:account.profile,model:account.model})
    store.put(r);return json(true)
   }
   if(req.url==='/backup'||req.url==='/export'){
    const rows=store.all().filter(r=>!body.profile||body.profile===r.profile)
    if(req.url==='/backup')return json(await seal(rows,body.password))
    return json(body.csv?csv(rows):{version:1,rows})
   }
   if(req.url==='/team-pack')return json(await teamPack(store.all(),body))
   if(req.url==='/team-read')return json(await readTeam(body.pack,body.password,body.device))
   if(req.url==='/restore'){
    const rows=body.pack?await unseal(body.pack,body.password):body.data?.version===1?body.data.rows.map(r=>({...r,source:'Manual'})):null
    if(!Array.isArray(rows))throw Error()
    return json(store.merge(rows))
   }
   if(req.url==='/prune'){
    const days=store.all().find(x=>x.kind==='Retention')?.days
    if(!days||days!==body.confirmDays)throw Error()
    return json(store.db.prepare("DELETE FROM ledger WHERE time<? AND json_extract(body,'$.kind') IN ('Quota','Usage')").run(Date.now()-days*86400000).changes)
   }
   if(req.url==='/report'){
    const rows=store.all().filter(r=>['profile','account','provider','model'].every(k=>!body[k]||body[k]===r[k]))
    return json(report(rows,body))
   }
   if(req.url==='/local-quota')return json(await localQuota())
   if(req.url==='/state')return json(store.all())
   if(req.url==='/bill')return json(await syncBill(store,body.scope,body.period))
   if(req.url==='/poll'){if(body.scope)polls.change(body.scope,body.on===true);return json(polls.list())}
   if(req.url==='/credential'){
    if(!['save','clear'].includes(body.operation))throw Error()
    await vault(body.scope,body.purpose,body.operation,body.key)
    return json(true)
   }
   if(req.url==='/count'&&body.consent===true){
    const key=await vault(body.scope,'count','read')
    const exact=await countInput(body.scope,body.draft,key)
    return json({count:exact,provider:body.scope.provider,source:'Verified',time:Date.now()})
   }
   if(req.url==='/meter'){
    const r=predict(store.all(),{...body,exact:null})
    if(body.save)store.put(r)
    return json(r)
   }
   if(req.url==='/estimate'){const r=estimate(store.all(),body.scope,body.usage);store.put(r);return json(r)}
   if(req.url==='/add'){if(['Estimate','Prediction'].includes(body.kind))throw Error();const r=record(body)
    if(r.kind==='Actual'){
     const rows=store.all()
     if(!rows.some(p=>p.kind==='Prediction'&&p.id===r.predictionId&&same(p,r))||rows.some(a=>a.predictionId===r.predictionId))throw Error()
    }
    store.put(r);return json(r)}
   if(req.url==='/remove'&&validId(body.id))return json(store.db.prepare('DELETE FROM ledger WHERE id=?').run(body.id).changes)
   return json(false,404)
  }catch{return json(false,400)}
 })
 server.on('close',()=>{polls.close();store.close()})
 return server
}
export function paths(){
 const dir=join(process.env.LOCALAPPDATA||process.cwd(),'Limitly')
 mkdirSync(dir,{recursive:true})
 const file=join(dir,'usage.sqlite'),config=join(dir,'bridge.json')
 if(!existsSync(file)&&existsSync('data/usage.sqlite')){
  if(existsSync('data/usage.sqlite-wal'))throw Error('Close the old app before migration')
  copyFileSync('data/usage.sqlite',file,1)
 }
 if(!existsSync(config))writeFileSync(config,JSON.stringify({secret:token(),port:14767,origin:''}),{flag:'wx'})
 return {file,config,...JSON.parse(readFileSync(config,'utf8'))}
}
