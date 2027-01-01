import {localQuota,liveCodex,cachedClaude,appHealth,liveAgy} from './local-quota.js'
import {readFileSync} from 'node:fs'
import {validId,record,validate} from './ledger.js'
export function observation(body){
 if(body.quantity!==undefined){
  const supported=body.provider==='ChatGPT'&&['Upload','Generation'].includes(body.metric)||['Gemini','Claude'].includes(body.provider)&&body.metric==='Messages'&&body.quantity===1
  if(!supported||!Number.isInteger(body.quantity)||body.quantity<1||body.quantity>20||Object.keys(body).some(k=>!['id','time','provider','metric','quantity'].includes(k)))throw Error()
  return validate({...record({kind:'Usage',provider:body.provider,metric:body.metric,quantity:body.quantity},'Observed'),id:body.id,time:body.time})
 }
 if(!validId(body.id)||!Number.isSafeInteger(body.time)||Object.keys(body).some(k=>!['id','time','provider','metric','used','limit','reset'].includes(k)))throw Error()
 const {provider='ChatGPT',metric,used,limit,reset}=body
 if(provider==='Antigravity'&&!['Gemini weekly','Gemini Pro','Gemini Flash','Claude models','GPT-OSS'].includes(metric)||provider==='Codex'&&!['5-hour','Weekly'].includes(metric))throw Error()
 const fields=metric?{kind:'Quota',metric,used,limit,reset}:{kind:'Usage',metric:'Messages',quantity:1}
 if(!metric&&(provider!=='ChatGPT'||Object.keys(body).length>3))throw Error()
 return validate({...record({...fields,provider},'Observed'),id:body.id,time:body.time})
}
export function frame(obj){
 const data=Buffer.from(JSON.stringify(obj)),head=Buffer.alloc(4)
 head.writeUInt32LE(data.length)
 return Buffer.concat([head,data])
}
export async function relay(input,origin,config){
 if(!/^chrome-extension:\/\/[a-p]{32}\/$/.test(origin)||origin!==config.origin)throw Error()
 let buf=Buffer.alloc(0)
 for await(const chunk of input){
  if(buf.length+chunk.length>2052)throw Error()
  buf=Buffer.concat([buf,chunk])
  if(buf.length<4)continue
  const size=buf.readUInt32LE()
  if(size>2048||buf.length>size+4)throw Error()
  if(buf.length===size+4){
   const event=JSON.parse(buf.subarray(4).toString())
   if(event?.type==='agy-quota'&&Object.keys(event).length===1)return liveAgy()
   if(event?.type==='app-health'&&Object.keys(event).length===1)return {apps:await appHealth({...process.env,LIMITLY_CODEX_EXE:config.codexExe||process.env.LIMITLY_CODEX_EXE})}
   if(event?.type==='local-quota'&&Object.keys(event).length===1)return {localCodex:await localQuota()}
   if(event?.type==='provider-quota'&&Object.keys(event).length===1){
    const [live,local,claude]=await Promise.all([liveCodex(config.codexExe||undefined).catch(()=>null),localQuota(),cachedClaude()])
    return {localCodex:live??local,localClaude:claude}
   }
   observation(event)
   const r=await fetch('http://127.0.0.1:'+config.port+'/native',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+config.secret},body:JSON.stringify(event),redirect:'error',signal:AbortSignal.timeout(3500)})
   return r.ok&&await r.json()===true
  }
 }
 throw Error()
}
if(import.meta.main){
 let ok=false
 try{ok=await relay(process.stdin,process.argv[2],JSON.parse(readFileSync(process.argv[3],'utf8')))}catch{}
 process.stdout.write(frame(typeof ok==='object'?ok:{ok}),()=>process.exit(0))
}
