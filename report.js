import {rules,number,providers,one} from './ledger.js'
import {same,totals} from './economy.js'
import {accuracy,pairs} from './meter.js'
rules.Rule={threshold:v=>number(v)&&v>0&&v<=100,staleHours:v=>number(v)&&v>0,enabled:v=>typeof v==='boolean'}
rules.Profile={role:one('Owner','Member','Guest')}
rules.Retention={days:v=>Number.isInteger(v)&&v>=1&&v<=36500}
export const dayKey=t=>new Date(t).toLocaleDateString('sv-SE')
export function series(rows,metric,period,now=Date.now()){
 const days=period==='Monthly'?12:period==='Weekly'?8:14
 const start=new Date(now);start.setHours(0,0,0,0)
 if(period==='Monthly')start.setDate(1)
 if(period==='Weekly')start.setDate(start.getDate()-(start.getDay()+6)%7)
 const bars=Array.from({length:days},(_,i)=>{
  const d=new Date(start),offset=i-days+1
  if(period==='Monthly')d.setMonth(d.getMonth()+offset)
  else d.setDate(d.getDate()+offset*(period==='Weekly'?7:1))
  return {start:d.getTime(),label:dayKey(d),value:0}
 })
 for(const r of rows)if(r.kind==='Usage'&&r.metric===metric&&r.time<=now){
  const bucket=bars.findLast(b=>r.time>=b.start)
  if(bucket)bucket.value+=r.quantity
 }
 return bars
}
const unique=(rows,key)=>[...new Map([...rows].reverse().map(r=>[key(r),r])).values()]
const group=r=>JSON.stringify([r.profile,r.provider,r.account,r.model])
export function report(rows,{metric='Messages',period='Daily'}={},now=Date.now()){
 const alerts=[],find=(kind,r)=>rows.find(x=>x.kind===kind&&same(x,r))
 const quotas=unique(rows.filter(x=>x.kind==='Quota'),r=>group(r)+r.metric).map(r=>{
  const rule=find('Rule',r),pct=r.limit?r.used/r.limit*100:null
  const expired=!!r.reset&&r.reset<=now
  const prior=rows.find(x=>x.kind==='Quota'&&same(x,r)&&x.metric===r.metric&&x.reset===r.reset&&x.limit===r.limit&&x.used<r.used&&x.time<r.time-60000)
  const remaining=r.limit===null||expired?null:Math.max(0,r.limit-r.used)
  const eta=prior&&remaining!==null&&r.reset?r.time+remaining*(r.time-prior.time)/(r.used-prior.used):null
  if(rule?.enabled!==false){
   if(expired)alerts.push([r,'Reset due. Refresh snapshot'])
   else if(['Gemini weekly','Gemini Pro','Gemini Flash','Claude models','GPT-OSS','Percent','Session','Sonnet','Opus','Current','Weekly','5-hour'].includes(r.metric)&&pct>=80)alerts.push([r,r.metric+' limit · '+[95,90,80].find(v=>pct>=v)+'% alert · '+pct.toFixed(1)+'% used'])
   else if(pct!==null&&pct>=(rule?.threshold??80))alerts.push([r,r.metric+' at '+pct.toFixed(1)+'%'])
   if(now-r.time>(rule?.staleHours??24)*3600000)alerts.push([r,'Stale snapshot'])
  }
  return {...r,pct,remaining,expired,eta:eta&&eta<r.reset?eta:null}
 })
 const month=dayKey(now).slice(0,7)
 for(const b of unique(rows.filter(x=>x.kind==='Budget'),r=>group(r)+r.currency)){
  const spent=rows.filter(x=>same(b,x)&&x.kind==='Bill'&&x.currency===b.currency&&x.period.startsWith(month)).reduce((a,x)=>a+x.amount,0)
  if(spent>=b.amount)alerts.push([b,'API bills reached '+spent+' '+b.currency])
 }
 for(const r of unique(rows.filter(x=>x.kind==='Usage'),r=>group(r)+r.metric)){
  if(find('Rule',r)?.enabled===false)continue
  const counts=series(rows.filter(x=>same(r,x)),r.metric,'Daily',now).slice(-8).map(x=>x.value)
  const avg=counts.slice(0,-1).reduce((a,b)=>a+b,0)/7
  if(avg>0&&counts.at(-1)>Math.max(4,3*avg))alerts.push([r,'Unusual '+r.metric+' activity today'])
 }
 const matches=pairs(rows)
 const members=[...new Set(rows.map(x=>x.profile))].map(profile=>{
  const items=rows.filter(x=>x.profile===profile)
  return {profile,role:items.find(x=>x.kind==='Profile')?.role||'Member',totals:totals(items),quantity:items.reduce((n,r)=>n+(r.kind==='Usage'&&r.metric===metric?r.quantity:0),0)}
 })
 return {alerts,quotas,members,totals:totals(rows),bars:series(rows,metric,period,now),
  comparison:providers.map(provider=>({provider,count:rows.reduce((n,r)=>n+(r.provider===provider&&r.kind==='Usage'&&r.metric===metric?r.quantity:0),0)})),
  output:accuracy(matches),quota:accuracy(matches,'impact','delta')}
}
