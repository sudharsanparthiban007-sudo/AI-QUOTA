import {seal,unseal} from './backup.js'
import {name,record,validId} from './ledger.js'

// Keep usage IDs for cross-device deduplication. Drop account, model and exact time.
export async function teamPack(rows,{profile,alias,password,device}){
 if(!name(profile)||!name(alias)||!validId(device))throw Error()
 const header={...record({kind:'Profile',profile:alias,role:'Member'}),id:device}
 const usage=rows.filter(r=>r.kind==='Usage'&&r.profile===profile).map(r=>({
  kind:'Usage',id:r.id,time:Math.floor(r.time/86400000)*86400000,provider:r.provider,profile:alias,
  account:'Default',model:'Default',source:'Manual',metric:r.metric,quantity:r.quantity
 }))
 return seal([header,...usage],password)
}
export async function readTeam(pack,password,device){
 const [header,...rows]=await unseal(pack,password)
 if(!validId(device)||header?.id!==device||header.kind!=='Profile'||header.role!=='Member'||rows.some(r=>
   r.kind!=='Usage'||r.account!=='Default'||r.model!=='Default'||r.profile!==header.profile||r.time%86400000!==0))throw Error()
 return {device,alias:header.profile,time:header.time,rows:rows.map(({id,time,provider,metric,quantity})=>({id,time,provider,metric,quantity}))}
}
