import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
export const providers=['ChatGPT','Claude','Gemini','Antigravity','Codex']
export const validId=v=>typeof v==='string'&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v)
export const number=v=>Number.isFinite(v)&&v>=0&&v<=1e12
export const name=v=>typeof v==='string'&&/^[\p{L}\p{N}][\p{L}\p{N} ._:/@+-]{0,79}$/u.test(v)
export const date=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v).toISOString().startsWith(v)
export const one=(...list)=>v=>list.includes(v)
const windows={...Object.fromEntries(['Gemini weekly','Gemini Pro','Gemini Flash','Claude models','GPT-OSS'].map(m=>[m,['Antigravity']])),'5-hour':['Codex'],Weekly:['Codex','Gemini','Claude'],Session:['Claude'],Sonnet:['Claude'],Opus:['Claude'],Current:['Gemini']}
export const metrics=['Messages','Credits','Tokens','Generation','Edit','Upload','Analysis','Percent',...Object.keys(windows)]
export const rules={
 Account:{plan:name,enabled:v=>typeof v==='boolean'},
 Usage:{metric:one(...metrics),quantity:v=>number(v)&&v>0&&Number.isInteger(v)},
 Quota:{metric:one(...metrics),used:number,limit:v=>v===null||number(v)&&v>0,reset:v=>v===null||Number.isSafeInteger(v)&&number(v/1000)&&v<=8640000000000000}
}
export function validate(r){
 const schema=Object.hasOwn(rules,r.kind)&&rules[r.kind]
 if(!schema||!validId(r.id)||!Number.isSafeInteger(r.time)||r.time<0||r.time>Date.now()+60000||
 !providers.includes(r.provider)||![r.account,r.model,r.profile].every(name)||!one('Manual','Observed','Estimated','Verified')(r.source))throw Error('Invalid record')
 const keys=['kind','id','time','provider','account','model','profile','source',...Object.keys(schema)]
 if(Object.keys(r).some(k=>!keys.includes(k))||Object.entries(schema).some(([k,f])=>!f(r[k])))throw Error('Invalid fields')
 if(Object.hasOwn(windows,r.metric)&&(r.kind!=='Quota'||!windows[r.metric].includes(r.provider)))throw Error('Invalid shared quota')
 if(r.kind==='Quota'&&(r.metric==='Percent'||Object.hasOwn(windows,r.metric))&&(r.limit!==100||r.used>100))throw Error('Invalid percentage')
 return r
}
export function record(fields,source='Manual'){
 return validate({profile:'Personal',account:'Default',model:'Default',provider:'ChatGPT',...fields,id:randomUUID(),time:Date.now(),source})
}
export function ledger(path){
 const db=new DatabaseSync(path)
 db.exec('PRAGMA busy_timeout=4000; PRAGMA journal_mode=WAL')
 if(db.prepare('PRAGMA user_version').get().user_version>1){db.close();throw Error('Newer database')}
 db.exec('BEGIN IMMEDIATE; CREATE TABLE IF NOT EXISTS ledger(id TEXT PRIMARY KEY,time INTEGER NOT NULL,body TEXT NOT NULL); CREATE INDEX IF NOT EXISTS recent ON ledger(time DESC);')
 const insert=db.prepare('INSERT OR IGNORE INTO ledger VALUES(?,?,?)')
 function put(r){validate(r);return insert.run(r.id,r.time,JSON.stringify(r)).changes}
 if(!db.prepare('PRAGMA user_version').get().user_version&&db.prepare("SELECT name FROM sqlite_master WHERE name='events'").get()){
  for(const e of db.prepare('SELECT * FROM events').all())put({...record({kind:'Usage',metric:'Messages',quantity:1},e.source),id:e.id,time:e.time})
 }
 db.exec('PRAGMA user_version=1; COMMIT')
 return {db,put,all:()=>db.prepare('SELECT body FROM ledger ORDER BY time DESC,rowid DESC').all().map(x=>JSON.parse(x.body)),
 merge(rows){
  db.exec('BEGIN IMMEDIATE')
  try{const count=rows.reduce((n,r)=>n+put(r),0);db.exec('COMMIT');return count}
  catch(e){db.exec('ROLLBACK');throw e}
 },close:()=>db.close()}
}
