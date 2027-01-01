import {homedir} from 'node:os'
import {join} from 'node:path'
import {open,readdir,stat} from 'node:fs/promises'

// The file also holds conversation events. Keep only the explicit rate-limit fields.
export function quotaEvent(line,now=Date.now()){
 if(!line.includes('"rate_limits"')||!line.includes('"token_count"'))return null
 let event
 try{event=JSON.parse(line)}catch{return null}
 const data=event?.payload,r=data?.rate_limits,time=Date.parse(event?.timestamp)
 if(event?.type!=='event_msg'||data?.type!=='token_count'||r?.limit_id!=='codex'||!Number.isFinite(time)||time<=0||time>now+60000)return null
 const credits=r.credits
 const balance=credits?.unlimited===true?'Unlimited':
  /^(0|[1-9]\d{0,11})(\.\d{1,8})?$/.test(String(credits?.balance))?Number(credits.balance):null
 const rows=[]
 for(const entry of [r.primary,r.secondary]){
  const metric=entry?.window_minutes===300?'5-hour':entry?.window_minutes===10080?'Weekly':null
  const used=entry?.used_percent,reset=entry?.resets_at*1000
  if(metric&&Number.isFinite(used)&&used>=0&&used<=100&&Number.isSafeInteger(reset)&&reset>time&&reset<=time+entry.window_minutes*60000+60000&&!rows.some(x=>x.metric===metric))
   rows.push({metric,used,reset})
 }
 return balance===null&&!rows.length?null:{time,balance,rows}
}
export async function localQuota(root=join(process.env.CODEX_HOME||join(homedir(),'.codex'),'sessions')){
 try{
  const files=[]
  async function search(dir,depth){
   const entries=await readdir(dir,{withFileTypes:true})
   for(const e of entries){
    const file=join(dir,e.name)
    if(depth<3&&e.isDirectory()&&/^\d{2,4}$/.test(e.name))await search(file,depth+1)
    if(e.isFile()&&/^rollout-[\w.-]+\.jsonl$/.test(e.name))files.push({file,mtime:(await stat(file)).mtimeMs})
   }
  }
  await search(root,0)
  let latest=null
  for(const {file} of files.sort((a,b)=>b.mtime-a.mtime).slice(0,6)){
   const fd=await open(file,'r')
   try{
    const {size}=await fd.stat(),buf=Buffer.alloc(Math.min(size,1024*1024))
    const {bytesRead}=await fd.read(buf,0,buf.length,size-buf.length)
    const lines=buf.toString('utf8',0,bytesRead).split('\n')
    if(size>buf.length)lines.shift()
    for(const line of lines.reverse()){
     const sample=quotaEvent(line)
     if(!sample)continue
     if(!latest||sample.time>latest.time)latest=sample
     break
    }
   }finally{await fd.close()}
  }
  return latest
 }catch{return null}
}

import {spawn} from 'node:child_process'
import {isAbsolute} from 'node:path'
import {mkdir,readFile,writeFile} from 'node:fs/promises'

export function directQuota(result,now=Date.now()){
 const r=result?.rateLimitsByLimitId?.codex??result?.rateLimits
 if(!r||r.limitId&&r.limitId!=='codex')return null
 const rows=[]
 for(const w of [r.primary,r.secondary]){
  const metric=w?.windowDurationMins===300?'5-hour':w?.windowDurationMins===10080?'Weekly':null
  const used=w?.usedPercent,reset=w?.resetsAt==null?null:w.resetsAt*1000
  if(metric&&Number.isFinite(used)&&used>=0&&used<=100&&
   (reset===null||Number.isSafeInteger(reset)&&reset>now&&reset<=now+w.windowDurationMins*60000+60000)&&!rows.some(x=>x.metric===metric))
   rows.push({metric,used,reset})
 }
 const c=r.credits
 const balance=c?.unlimited===true?'Unlimited':/^\d{1,12}(\.\d{1,8})?$/.test(String(c?.balance))?Number(c.balance):null
 return rows.length||balance!==null?{time:now,rows,balance,direct:true}:null
}
// Only a locally configured executable can be launched. No command or path from the browser.
export function liveCodex(exe=process.env.LIMITLY_CODEX_EXE,start=spawn){
 if(!exe||!isAbsolute(exe)||!/[\\/]codex\.exe$/i.test(exe))return Promise.resolve(null)
 return new Promise(resolve=>{
  const child=start(exe,['app-server'],{windowsHide:true,stdio:['pipe','pipe','ignore'],cwd:homedir()})
  let buffer='',ready=false,done=false
  const finish=value=>{
   if(done)return
   done=true;clearTimeout(timer);child.kill();resolve(value)
  }
  const timer=setTimeout(()=>finish(null),5000)
  const send=message=>child.stdin.write(JSON.stringify(message)+'\n')
  child.once('error',()=>finish(null))
  child.once('close',()=>finish(null))
  child.stdin.on('error',()=>finish(null))
  child.stdout.setEncoding('utf8').on('data',chunk=>{
   buffer+=chunk
   if(buffer.length>524288)return finish(null)
   let pos
   while(!done&&(pos=buffer.indexOf('\n'))>=0){
    let msg
    try{msg=JSON.parse(buffer.slice(0,pos))}catch{return finish(null)}
    buffer=buffer.slice(pos+1)
    if(msg?.error)return finish(null)
    if(msg?.id===1&&msg.result&&!ready){
     ready=true
     send({method:'initialized'})
     send({id:2,method:'account/rateLimits/read'})
    }else if(ready&&msg?.id===2)return finish(directQuota(msg.result))
   }
  })
  send({id:1,method:'initialize',params:{clientInfo:{name:'limitly',version:'1.0.0'}}})
 })
}

const cache=join(homedir(),'.limitly')
export function claudeRows(limits,now=Date.now()){
 const rows=[]
 for(const [key,metric,minutes] of [['five_hour','5-hour',300],['seven_day','Weekly',10080]]){
  const w=limits?.[key],used=w?.used_percentage,reset=w?.resets_at*1000
  if(Number.isFinite(used)&&used>=0&&used<=100&&Number.isSafeInteger(reset)&&reset>now&&reset<=now+minutes*60000+60000)
   rows.push({metric,used,reset,time:now})
 }
 return rows
}
export async function cachedClaude(){
 try{
  const data=JSON.parse(await readFile(join(cache,'claude.json'),'utf8'))
  if(Number.isSafeInteger(data.time)&&data.time>0&&data.time<=Date.now())
   return claudeRows(data.limits,data.time)
 }catch{}
 return []
}
if(import.meta.main&&process.argv[2]==='--claude'){
 let input=''
 for await(const chunk of process.stdin){input+=chunk;if(input.length>1048576)process.exit(1)}
 const time=Date.now(),rows=claudeRows(JSON.parse(input).rate_limits,time)
 const limits={}
 for(const row of rows)limits[row.metric==='Weekly'?'seven_day':'five_hour']={used_percentage:row.used,resets_at:row.reset/1000}
 await mkdir(cache,{recursive:true})
 await writeFile(join(cache,'claude.json'),JSON.stringify({time,limits}),{mode:0o600})
 console.log(rows.map(r=>r.metric+' '+Number((100-r.used).toFixed(2))+'% left').join(' | ')||'Claude limits unavailable')
}

// Discovery never launches PATH entries or returns local paths.
export async function appHealth(env=process.env,exists=async file=>{
 try{return (await stat(file)).isFile()}catch{return false}
}){
 const dirs=(env.PATH||'').split(';').filter(d=>isAbsolute(d)).slice(0,100)
 const found=async names=>{
  for(const dir of dirs)for(const name of names)if(await exists(join(dir,name)))return true
  return false
 }
 const configured=!!(env.LIMITLY_CODEX_EXE&&isAbsolute(env.LIMITLY_CODEX_EXE)&&
  /[\\/]codex\.exe$/i.test(env.LIMITLY_CODEX_EXE)&&await exists(env.LIMITLY_CODEX_EXE))
 const [codex,claude,antigravity]=await Promise.all([
  found(['codex.exe','codex.cmd']),found(['claude.exe','claude.cmd']),found(['agy.exe','agy.cmd','antigravity.exe','antigravity.cmd'])
 ])
 return {configured,codex:configured||codex,claude,antigravity}
}

// Parse only explicit remaining percentages from the agy usage table.
// Missing limits, counts and unsupported model groups are not percentages.
import {execFile} from 'node:child_process'
export function agyRows(text,now=Date.now()){
 const rows=new Map(),ambiguous=new Set()
 let group=''
 for(const raw of text.replace(/\x1b\[[0-9;]*m/g,'').split(/\r?\n/)){
  const line=raw.replace(/[│|]/g,' ').replace(/\s+/g,' ').trim()
  const m=/^(?:(Gemini(?: models?)?|Claude(?: and | & | \/ |\/)GPT(?: models?)?) )?(5[- ]hour|5h|weekly|7[- ]day)(?: limit| quota)?\s*:?\s+(\d{1,3}(?:\.\d+)?)%(?:\s+(.*))?$/i.exec(line)
  if(!m){group='';continue}
  if(m[1])group=/^gemini/i.test(m[1])?'Gemini':'Claude/GPT'
  if(!group||+m[3]>100||/\bused\b|%/i.test(m[4]||''))continue
  const metric=group+(/^5/.test(m[2])?' 5-hour':' weekly')
  if(rows.has(metric))ambiguous.add(metric)
  rows.set(metric,{metric,used:Number((100-Number(m[3])).toFixed(3)),time:now,reset:null})
 }
 return [...rows.values()].filter(r=>!ambiguous.has(r.metric))
}

export function liveAgy(run=execFile){
 const cli=join(homedir(),'.gemini','bin','agy.exe')
 return new Promise(resolve=>{
  run(cli,['usage'],{cwd:homedir(),windowsHide:true,timeout:5500,maxBuffer:131072,encoding:'utf8'},(error,out)=>{
   if(error)return resolve({status:error.code==='ENOENT'?'missing':'unavailable',rows:[]})
   const rows=agyRows(out)
   resolve({status:rows.length?'observed':'unsupported',rows})
  })
 })
}
