import {DatabaseSync} from 'node:sqlite'
import {createServer} from 'node:http'
import {readFileSync,mkdirSync} from 'node:fs'
import {randomUUID} from 'node:crypto'

export function app(file,port=14767){
 const db=new DatabaseSync(file)
 db.exec(`CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY, time INTEGER, source TEXT);
 CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY, goal INTEGER);
 INSERT OR IGNORE INTO settings VALUES(1,0)`)
 const host='127.0.0.1:'+port
 const server=createServer(async(req,res)=>{
  const send=(value,status=200)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value))}
  const origin=req.headers.origin
  const ext=/^chrome-extension:\/\/[a-p]{32}$/.test(origin)
  if(req.headers.host!==host || (origin && origin!=='http://'+host && !ext))return send(false,403)
  try{
   if(req.method==='GET' && !ext){
    if(req.url==='/'){
     res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
     return res.end(readFileSync(new URL('./web/index.html',import.meta.url)))
    }
    if(req.url==='/state')return send({goal:db.prepare('SELECT goal FROM settings').get().goal,events:db.prepare('SELECT * FROM events ORDER BY time DESC').all()})
   }
   if(req.method!=='POST'||!origin||req.headers['content-type']!=='application/json')return send(false,403)
   let body=''
   for await(const chunk of req){body+=chunk;if(body.length>512)return send(false,413)}
   const {goal,id,time=Date.now()}=JSON.parse(body)
   if(ext){
    if(req.url!='/observe'||!/^([a-f0-9-]{36})$/.test(id))return send(false,403)
    if(!Number.isSafeInteger(time)||time<0||time>Date.now()+60000)return send(false,400)
    db.prepare("INSERT OR IGNORE INTO events VALUES(?,?,'Observed')").run(id,time)
   }else if(req.url==='/add')db.prepare("INSERT INTO events VALUES(?,?,'Manual')").run(randomUUID(),Date.now())
   else if(req.url==='/remove')db.prepare('DELETE FROM events WHERE id=?').run(id)
   else if(req.url==='/goal'&&Number.isInteger(goal)&&goal>=0&&goal<=100000)db.prepare('UPDATE settings SET goal=?').run(goal)
   else return send(false,400)
   send(true)
  }catch{send(false,400)}
 })
 server.on('close',()=>db.close())
 return server
}
if(import.meta.main){
 mkdirSync('data',{recursive:true})
 app('data/usage.sqlite').listen(14767,'127.0.0.1',()=>console.log('Limitly http://127.0.0.1:14767'))
}


