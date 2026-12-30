(()=>{
 const dashboard=location.origin==='https://limitly-rho.vercel.app'
 const box=document.createElement('section')
 box.style.cssText='margin:14px 0;padding:16px;border:1px solid #9282d977;border-radius:14px'
 const heading=document.createElement('h2')
 heading.textContent='Codex + ChatGPT'
 const sub=document.createElement('small')
 sub.textContent='Shared plan limits · Observed in this browser'
 const display=document.createElement('div')
 const link=document.createElement('a')
 link.href='https://chatgpt.com/settings/usage?tab=overview'
 link.target='_blank';link.rel='noopener noreferrer'
 link.style.cssText='color:inherit;display:block;margin:10px 0;font-weight:600'
 link.textContent='Open Usage to refresh ↗'
 const details=document.createElement('details'),summary=document.createElement('summary'),list=document.createElement('div')
 summary.textContent='Recent changes';details.append(summary,list)
 box.append(heading,sub,display,link,details)
 if(dashboard)document.querySelector('main')?.before(box)
 else document.querySelector('#info').after(box)
 const when=t=>new Date(t).toLocaleString()
 const percent=n=>Number(n.toFixed(2))+'%'
 const timeLeft=ms=>{
  const m=Math.ceil(ms/60000)
  return [Math.floor(m/1440)+'d',Math.floor(m%1440/60)+'h',m%60+'m'].filter(x=>!x.startsWith('0')).join(' ')
 }
 let rows=[],enabled=true
 function render(){
  display.replaceChildren()
  if(!enabled){display.textContent='Paused in extension settings.';return}
  for(const metric of ['5-hour','Weekly']){
   const r=rows.find(x=>x.metric===metric)
   const card=document.createElement('div'),label=document.createElement('h3'),note=document.createElement('small')
   label.style.cssText='margin:12px 0 2px;font-size:16px'
   card.append(label)
   const now=Date.now(),expired=r?.reset&&r.reset<=now
   label.textContent=metric+' · '+(!r?'Unknown':expired?'Refresh after reset':percent(100-r.used)+' left')
   if(r){
    if(!expired){
     const meter=document.createElement('progress')
     meter.max=100;meter.value=100-r.used
     meter.style.cssText='display:block;width:100%;accent-color:'+(r.used>=90?'#c94d3b':r.used>=80?'#cc8400':'#6751db')
     card.append(meter)
     const threshold=[95,90,80].find(v=>r.used>=v)
     if(threshold){
      const warning=document.createElement('b')
      warning.textContent=threshold+'% alert · '+percent(r.used)+' used'
      warning.style.cssText='display:block;color:#c36027'
      card.append(warning)
     }
    }
    note.textContent=(expired?'Reset time passed':r.reset?'Resets in about '+timeLeft(r.reset-now):'Reset unknown')+' · '+(now-r.time>900000?'Stale · ':'')+'Seen '+when(r.time)
    card.append(note)
   }
   display.append(card)
  }
 }
 async function update(){
  const data=await chrome.storage.local.get(['planHistory','planEnabled'])
  rows=data.planHistory||[];enabled=data.planEnabled!==false
  details.hidden=!enabled||!rows.length
  list.replaceChildren()
  for(const row of rows.slice(0,20)){
   const line=document.createElement('p')
   line.textContent=row.metric+' · '+percent(100-row.used)+' left · '+when(row.time)
   list.append(line)
  }
  render()
 }
 chrome.storage.onChanged.addListener(changes=>{if(changes.planHistory||changes.planEnabled)update()})
 update();setInterval(render,15000)
})()
