// Google Drive stores one encrypted snapshot for the signed-in user.
async function driveSync(session,tx,request=fetch){
 const file='limitly-phone-v1.json',api='https://www.googleapis.com/drive/v3/files'
 const call=async(url,options={})=>{
  const res=await request(url,{...options,headers:{...options.headers,Authorization:'Bearer '+session.token},redirect:'error',signal:session.controller.signal})
  if(!res.ok)throw Error('Drive unavailable')
  return res
 }
 const params=new URLSearchParams({spaces:'appDataFolder',q:"trashed=false and name='"+file+"'",fields:'nextPageToken,files(id)',pageSize:2})
 const list=await (await call(api+'?'+params)).json()
 if(!Array.isArray(list.files)||list.files.length>1||list.nextPageToken)throw Error('Multiple copies')
 const id=list.files[0]?.id
 if(list.files.length&&!/^[a-zA-Z0-9_-]+$/.test(id||''))throw Error('Invalid file')
 let remote
 if(id){
  const raw=await (await call(api+'/'+id+'?alt=media')).text()
  remote=await tx.open(raw,session.password)
  if(!session.publish)return {raw,data:remote}
 }else if(!session.publish)return null
 const data=tx.capture()
 if(remote&&remote.time>data.time)throw Error('Newer snapshot')
 if(remote&&JSON.stringify([remote.totals,remote.rows])===JSON.stringify([data.totals,data.rows])&&remote.time>Date.now()-600000)return {data:remote}
 const raw=await tx.seal(data,session.password)
 const upload='https://www.googleapis.com/upload/drive/v3/files'
 if(id)await call(upload+'/'+id+'?uploadType=media',{method:'PATCH',headers:{'Content-Type':'application/json'},body:raw})
 else{
  const boundary='limitly-'+crypto.randomUUID()
  const metadata=JSON.stringify({name:file,parents:['appDataFolder']})
  const body=[metadata,raw].map(part=>'--'+boundary+'\r\nContent-Type: application/json\r\n\r\n'+part+'\r\n').join('')+'--'+boundary+'--'
  await call(upload+'?uploadType=multipart',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body})
 }
 return {data}
}
if(typeof document!=='undefined')(()=>{
 const get=id=>document.getElementById(id)
 const ui=window.limitlyReceiver
 const client='__GOOGLE_CLIENT_ID__'
 let session,popup,mode
 if(client){
  get('clientId').value=client
  get('clientSettings').hidden=true
 }
 function stop(){
  session?.controller.abort()
  session=null;popup=null
  get('stopDrive').hidden=true
  ui.feedback('Google sync stopped. The encrypted copy in Drive remains.')
 }
 async function tick(){
  const s=session
  if(!s||s.busy||document.hidden||!navigator.onLine)return
  if(Date.now()>=s.expires){stop();return ui.feedback('Google authorization expired. Reconnect to continue.')}
  s.busy=true
  try{
   const result=await driveSync(s,transfers)
   if(session!==s)return
   if(!result)return ui.feedback('Waiting for the laptop to publish its first snapshot.')
   if(result.raw){
    localStorage.setItem('limitly.encrypted',result.raw)
    ui.render(result.data)
   }
   ui.feedback((s.publish?'Published':'Received')+' via Google Drive at '+new Date(result.data.time).toLocaleString()+'. Checking every minute while visible.')
  }catch{
   if(session===s){stop();ui.feedback('Sync stopped. Check the account, passphrase, connection and Drive API access.')}
  }finally{s.busy=false}
 }
 get('connectDrive').onclick=()=>{
  const id=get('clientId').value.trim()
  if(!/^[\w-]+\.apps\.googleusercontent\.com$/.test(id)){
   get('clientSettings').open=true
   return ui.feedback('Google sync needs a configured public client ID. Encrypted files work without one.')
  }
  if(ui.password().length<12||ui.password().length>256)return ui.feedback('Enter the shared passphrase first (12 to 256 characters).')
  mode=get('driveMode').value==='publish'
  if(mode&&!confirm('Share the listed daily totals and quota readings as one encrypted snapshot in your Google Drive? This updates your existing Limitly snapshot every minute while this page is visible.'))return
  stop()
  popup=window.open('/google.html#'+id,'_blank','popup,width=480,height=610')
  ui.feedback(popup?'Finish Google sign-in in the new window.':'Allow the sign-in popup to connect.')
 }
 window.addEventListener('message',e=>{
  if(!popup||e.source!==popup||e.origin!==location.origin||e.data?.type!=='limitly-google'||!e.data.token||!Number.isFinite(e.data.expires))return
  popup=null
  if(ui.password().length<12)return ui.feedback('Enter your passphrase and reconnect.')
  session={controller:new AbortController(),token:e.data.token,password:ui.password(),publish:mode,expires:Date.now()+e.data.expires*1000-30000}
  get('passphrase').value=''
  get('stopDrive').hidden=false
  tick()
 })
 get('stopDrive').onclick=stop
 get('lockDevice').addEventListener('click',stop)
 window.addEventListener('pagehide',stop)
 document.addEventListener('visibilitychange',tick)
 window.addEventListener('online',tick)
 setInterval(tick,60000)
})()
