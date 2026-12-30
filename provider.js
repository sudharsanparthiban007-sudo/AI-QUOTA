import {execFile} from 'node:child_process'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {providers,name} from './ledger.js'
export async function vault(scope,purpose,operation,key=''){
 if(!providers.slice(0,3).includes(scope.provider)||!name(scope.profile)||!name(scope.account)||!['read','save','clear'].includes(operation)||!['count','billing'].includes(purpose))throw Error()
 if(operation==='save'&&(typeof key!=='string'||!/^\S{10,500}$/.test(key)))throw Error()
 const id=createHash('sha256').update(JSON.stringify([scope.provider,scope.profile,scope.account,purpose])).digest('hex')
 return new Promise((resolve,reject)=>{
  const exe=join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe')
  const child=execFile(exe,['-NoProfile','-NonInteractive','-File',fileURLToPath(new URL('./vault.ps1',import.meta.url)),id,operation],{windowsHide:true,timeout:10000},(e,out)=>e?reject(Error('Credential operation failed')):resolve(out.trim()))
  child.stdin.on('error',()=>{})
  child.stdin.end(key)
 })
}
export async function countInput({provider,model},draft,key,request=fetch){
 if(!key||typeof draft!=='string'||!draft.trim()||draft.length>100000||!/^[a-zA-Z0-9][\w.:-]{0,99}$/.test(model))throw Error()
 const options={
  ChatGPT:['https://api.openai.com/v1/responses/input_tokens',{Authorization:'Bearer '+key},{model,input:draft},'input_tokens'],
  Claude:['https://api.anthropic.com/v1/messages/count_tokens',{'x-api-key':key,'anthropic-version':'2023-06-01'},{model,messages:[{role:'user',content:draft}]},'input_tokens'],
  Gemini:['https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':countTokens',{'x-goog-api-key':key},{contents:[{role:'user',parts:[{text:draft}]}]},'totalTokens']
 }
 const [url,headers,payload,field]=options[provider]
 const r=await request(url,{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(15000)})
 if(!r.ok)throw Error()
 const count=(await r.json())[field]
 if(!Number.isSafeInteger(count)||count<0)throw Error()
 return count
}
