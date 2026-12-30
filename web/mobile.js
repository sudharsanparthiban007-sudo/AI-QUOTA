(()=>{
 const byId=id=>document.getElementById(id)
 const install=byId('installApp'),status=byId('appStatus')
 let prompt,ready=false
 const update=()=>{status.textContent=navigator.onLine?(ready?'Offline access ready':'Online'):(ready?'Offline | showing saved activity':'Offline')}
 window.addEventListener('offline',update)
 window.addEventListener('online',update)
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e;install.hidden=false})
 window.addEventListener('appinstalled',()=>{install.hidden=true;prompt=null})
 install.onclick=async()=>{
  if(!prompt)return
  const pending=prompt
  prompt=null;install.hidden=true
  await pending.prompt()
 }
 update()
 if('serviceWorker' in navigator&&location.protocol==='https:'){
  navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(()=>{ready=true;update()}).catch(()=>{status.textContent='Offline mode unavailable'})
 }
 if(matchMedia('(display-mode: standalone)').matches||/Android/i.test(navigator.userAgent)){
  byId('guide').open=false
  byId('phoneHelp').hidden=false
  byId('setup').hidden=true
 }
})()

function phoneWarnings(rows,now=Date.now()){
 return rows.filter(r=>r.time<=now&&now-r.time<900000&&(!r.reset||r.reset>now)&&
  (r.metric==='Credits'?r.value===0:r.value<=20)).map(r=>({
   tag:r.name+'-'+r.metric,level:r.metric==='Credits'?0:r.value<=5?95:r.value<=10?90:80,
   label:r.name+' '+r.metric+' | '+r.value+(r.metric==='Credits'?' credits':'% left')
  }))
}
if(typeof document!=='undefined')(()=>{
 const button=document.getElementById('phoneNotify')
 const available='Notification' in window&&'serviceWorker' in navigator
 const enabled=()=>available&&Notification.permission==='granted'&&localStorage.getItem('limitly.phoneNotify')==='yes'
 const label=()=>{button.textContent=enabled()?'Turn off phone alerts':'Enable phone alerts'}
 button.hidden=!available
 label()
 button.onclick=async()=>{
  if(enabled())localStorage.removeItem('limitly.phoneNotify')
  else if(await Notification.requestPermission()==='granted')localStorage.setItem('limitly.phoneNotify','yes')
  else window.limitlyReceiver.feedback('Notifications blocked. Check browser settings.')
  label()
 }
 let levels={}
 document.addEventListener('limitly-received',async event=>{
  if(!enabled())return
  try{
   const reg=await navigator.serviceWorker.getRegistration()
   if(!reg)return
   const next={}
   for(const w of phoneWarnings(event.detail.rows)){
    if(!enabled())break
    if(levels[w.tag]!==w.level)await reg.showNotification('Limitly | Low balance',{body:w.label,tag:w.tag,icon:'/icon-192.png'})
    next[w.tag]=w.level
   }
   levels=next
  }catch{window.limitlyReceiver.feedback('Notification unavailable. Your snapshot is still open.')}
 })
})()

