import {randomBytes,createCipheriv,createDecipheriv,scrypt} from 'node:crypto'
import {promisify} from 'node:util'
import {validate} from './ledger.js'
const derive=async(password,salt)=>{
 if(typeof password!=='string'||password.length<12||password.length>256)throw Error()
 return promisify(scrypt)(password,salt,32,{N:65536,r:8,p:1,maxmem:128*1024*1024})
}
export async function seal(rows,password){
 const salt=randomBytes(16),iv=randomBytes(12)
 const cipher=createCipheriv('aes-256-gcm',await derive(password,salt),iv)
 const raw=Buffer.from(JSON.stringify(rows))
 if(raw.length>5500000)throw Error('Split backup by profile')
 const enc=Buffer.concat([cipher.update(raw),cipher.final()])
 return {version:1,data:Buffer.concat([salt,iv,cipher.getAuthTag(),enc]).toString('base64')}
}
export async function unseal(pack,password){
 if(pack.version!==1||typeof pack.data!=='string'||pack.data.length>7500000)throw Error()
 const b=Buffer.from(pack.data,'base64')
 const dec=createDecipheriv('aes-256-gcm',await derive(password,b.subarray(0,16)),b.subarray(16,28))
 dec.setAuthTag(b.subarray(28,44))
 return JSON.parse(Buffer.concat([dec.update(b.subarray(44)),dec.final()]).toString()).map(validate)
}
export function csv(rows){
 const keys=[...new Set(rows.flatMap(r=>Object.keys(r)))]
 const cell=x=>{
  let s=String(x??'')
  if(/^[=+@\-\t\r]/.test(s))s="'"+s
  return '"'+s.replaceAll('"','""')+'"'
 }
 return [keys,...rows.map(r=>keys.map(k=>r[k]))].map(row=>row.map(cell).join(',')).join('\r\n')
}
