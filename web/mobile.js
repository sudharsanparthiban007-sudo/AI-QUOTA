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
