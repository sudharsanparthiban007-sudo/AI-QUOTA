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
