import {record} from './ledger.js'
import {scopeOf,same,cost,priceFor} from './economy.js'
export function pairs(rows){
 const predictions=new Map(rows.filter(r=>r.kind==='Prediction').map(p=>[p.id,p]))
 const out=[],seen=new Set()
 for(const a of rows){
  if(a.kind!=='Actual'||seen.has(a.predictionId))continue
  const p=predictions.get(a.predictionId)
  if(!p||!same(a,p))continue
  seen.add(p.id);out.push({p,a})
 }
 return out
}
const quantile=(values,q)=>[...values].sort((a,b)=>a-b)[Math.round((values.length-1)*q)]
const band=values=>[.1,.5,.9].map(q=>quantile(values,q))
export function predict(rows,{scope,task,bytes,context=0,budget,exact=null}){
 if(![bytes,budget,context].every(n=>Number.isInteger(n)&&n>=0&&n<=1e7)||!budget||!bytes||exact!==null&&(!Number.isInteger(exact)||exact<0))throw Error()
 const input=exact!==null?[exact,exact,exact].map(n=>n+context):[5,3.5,2].map(k=>Math.ceil(bytes/k)+context)
 const history=pairs(rows).filter(({p})=>same(p,scope)&&p.task===task&&p.input[1]>=input[1]/2&&p.input[1]<=input[1]*2)
 const samples=history.length
 const expected=['Coding','Research','Debugging'].includes(task)?.65:task==='Summary'?.25:.45
 const output=samples>=5?band(history.map(({a})=>Math.min(a.output,budget))):[.1,expected,1].map(q=>Math.ceil(q*budget))
 const deltas=history.map(({a})=>a.delta).filter(x=>x!==null)
 const price=priceFor(rows,scope)
 return record({...scopeOf(scope),kind:'Prediction',task,input,output,samples,
  impact:deltas.length>=5?band(deltas):null,
  cost:price?input.map((v,i)=>cost(price,{input:v,output:output[i]})):null,
  currency:price?.currency??null,priceId:price?.id??null},'Estimated')
}
export function accuracy(history,key='output',field='output'){
 const data=history.filter(({p,a})=>p[key]&&a[field]!==null)
 if(!data.length)return null
 const errors=data.map(({p,a})=>Math.abs(p[key][1]-a[field]))
 const mean=ns=>ns.reduce((a,b)=>a+b,0)/ns.length
 const pct=data.flatMap(({a},i)=>a[field]?[errors[i]/a[field]*100]:[])
 return {samples:data.length,mae:mean(errors),medianPct:pct.length?quantile(pct,.5):null,
 coverage:100*data.filter(({p,a})=>a[field]>=p[key][0]&&a[field]<=p[key][2]).length/data.length,
 drift:data.length>=10&&mean(errors.slice(0,5))>1.5*mean(errors.slice(5,10))}
}
