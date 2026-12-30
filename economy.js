import {rules,one,number,name,date,record,validId} from './ledger.js'
const currency=v=>typeof v==='string'&&/^[A-Z]{3}$/.test(v)
const unit=v=>number(v)&&Number.isSafeInteger(v)
const task=one('Coding','Debugging','Research','Writing','Summary','Analysis','Other')
const range=v=>Array.isArray(v)&&v.length===3&&v.every(number)&&v[0]<=v[1]&&v[1]<=v[2]
const optional=f=>v=>v===null||f(v)
Object.assign(rules,{
 Price:{currency,input:number,output:number,cached:number,media:number,tool:number,effective:date,url:v=>{try{return typeof v==='string'&&v.length<=300&&new URL(v).protocol==='https:'&&!new URL(v).username&&!new URL(v).password&&!new URL(v).search}catch{return false}}},
 Subscription:{currency,amount:number,cycle:one('Monthly','Yearly'),renewal:date},
 Bill:{currency,amount:number,period:date},
 Estimate:{currency,amount:number,priceId:validId,input:unit,output:unit,cached:unit,media:unit,tool:unit},
 Budget:{currency,amount:v=>number(v)&&v>0},
 Prediction:{task,input:range,output:range,impact:optional(range),cost:optional(range),priceId:optional(validId),currency:optional(currency),samples:unit},
 Actual:{predictionId:validId,input:unit,output:unit,delta:optional(number),amount:optional(number),currency}
})
export const same=(a,b)=>['provider','profile','account','model'].every(k=>a[k]===b[k])
export function scopeOf(r){return {provider:r.provider,profile:r.profile,account:r.account,model:r.model}}
export function priceFor(rows,scope,day=new Date().toISOString().slice(0,10)){
 return rows.filter(x=>x.kind==='Price'&&x.provider===scope.provider&&x.model===scope.model&&x.effective<=day)
 .sort((a,b)=>b.effective.localeCompare(a.effective)||b.time-a.time)[0]
}
export function cost(p,{input,output,cached=0,media=0,tool=0}){
 if(![input,output,cached,media,tool].every(unit)||cached>input)throw Error('Invalid usage')
 return ((input-cached)*p.input+output*p.output+cached*p.cached)/1e6+media*p.media+tool*p.tool
}
export function estimate(rows,scope,usage){
 const p=priceFor(rows,scope)
 if(!p)throw Error('Add a price first')
 return record({...scopeOf(scope),...usage,kind:'Estimate',currency:p.currency,priceId:p.id,amount:cost(p,usage)},'Estimated')
}
export function totals(rows){
 const map=new Map()
 for(const r of rows){
  if(!['Bill','Subscription','Estimate'].includes(r.kind))continue
  const key=[r.currency,r.kind,r.cycle||''].join(' ')
  map.set(key,(map.get(key)||0)+r.amount)
 }
 return Object.fromEntries(map)
}
