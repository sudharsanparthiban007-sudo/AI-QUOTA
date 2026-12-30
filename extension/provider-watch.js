(()=>{
 let last='',seen=0,running=false
 async function collect(){
  if(running||document.hidden||!chrome.runtime?.id)return
  const snapshot=readProvider()
  if(!snapshot){last='';return}
  const key=JSON.stringify(snapshot.rows.map(r=>[r.metric,r.used,!!r.reset]))+snapshot.status
  if(key===last&&Date.now()-seen<60000)return
  running=true
  try{
   if(await chrome.runtime.sendMessage(snapshot)){last=key;seen=Date.now()}
  }catch{}finally{running=false}
 }
 document.addEventListener('visibilitychange',collect)
 setInterval(collect,3500)
 collect()
})()
