import {date,record} from './ledger.js'
import {scopeOf} from './economy.js'
import {vault} from './provider.js'
export async function bill(scope,period,key,request=fetch){
 if(!key||!date(period)||Date.parse(period)+86400000>Date.now()||!['ChatGPT','Claude'].includes(scope.provider))throw Error()
 const start=Date.parse(period)/1000,end=start+86400
 const iso=t=>new Date(t*1000).toISOString()
 const claude=scope.provider==='Claude'
 const url=claude?'https://api.anthropic.com/v1/organizations/cost_report?'+new URLSearchParams({starting_at:iso(start),ending_at:iso(end)}):
 'https://api.openai.com/v1/organization/costs?'+new URLSearchParams({start_time:start,end_time:end,bucket_width:'1d'})
 const headers=claude?{'x-api-key':key,'anthropic-version':'2023-06-01'}:{Authorization:'Bearer '+key}
 const res=await request(url,{headers,redirect:'error',signal:AbortSignal.timeout(15000)})
 if(!res.ok)throw Error()
 const body=await res.json()
 if(body.has_more||body.next_page||!Array.isArray(body.data)||body.data.length!==1||!body.data[0].results?.length)throw Error()
 let amount=0
 for(const item of body.data[0].results){
  const value=claude?item.amount:item.amount?.value
  if((claude?item.currency:item.amount?.currency)?.toUpperCase()!=='USD'||!/^\d+(\.\d+)?$/.test(String(value)))throw Error()
  amount+=Number(value)/(claude?100:1)
 }
 return record({...scopeOf(scope),model:'Organization',kind:'Bill',period,amount,currency:'USD'},'Verified')
}
export async function syncBill(store,scope,period){
 const row=await bill(scope,period,await vault(scope,'billing','read'))
 const old=store.all().find(r=>r.source==='Verified'&&r.kind==='Bill'&&r.profile===row.profile&&r.account===row.account&&r.provider===row.provider&&r.period===row.period)
 if(old){
  row.id=old.id
  store.db.prepare('UPDATE ledger SET time=?,body=? WHERE id=?').run(row.time,JSON.stringify(row),row.id)
 }else store.put(row)
 return row
}
export function polling(store){
 const active=new Map()
 const yesterday=()=>new Date(Date.now()-86400000).toISOString().slice(0,10)
 const tick=async entry=>{
  if(entry.busy)return
  entry.busy=true
  try{await syncBill(store,entry.scope,yesterday());entry.status='Synced'}
  catch{entry.status='No results or provider error'}
  finally{entry.busy=false;entry.time=Date.now()}
 }
 const timer=setInterval(()=>{for(const e of active.values())tick(e)},3600000)
 timer.unref()
 return {close:()=>clearInterval(timer),list:()=>Array.from(active.values()),change(scope,on){
  const id=JSON.stringify([scope.provider,scope.profile,scope.account])
  if(!on){active.delete(id);return}
  if(!['ChatGPT','Claude'].includes(scope.provider)||active.size>=10)throw Error()
  const entry={scope:scopeOf(scope),status:'Starting'}
  active.set(id,entry);tick(entry)
 }}
}
