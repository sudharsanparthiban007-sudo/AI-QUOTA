(()=>{
 const web=location.origin==='https://limitly-rho.vercel.app'
 const links={
  Antigravity:['https://antigravity.google.com/remote','Open Antigravity (Settings > Usage)'],
  Claude:['https://claude.ai/settings/usage','Open Usage'],
  Gemini:['https://gemini.google.com/usage','Open Usage']
 }
 const element=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n}
 const grid=element('div')
 grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr));gap:12px;margin:12px 0'
 if(web)document.querySelector('main')?.before(grid)
 else document.querySelector('#settings').after(grid)
 const states={setup:'Finish Antigravity setup to view usage.',restricted:'Claude requires an eligible paid plan to view usage.',unsupported:'No unambiguous percentage found. Refresh the usage view.'}
 const percent=n=>Number(n.toFixed(2))+'%'
 const time=t=>new Date(t).toLocaleString()
 function countdown(reset){
  const m=Math.ceil((reset-Date.now())/60000)
  return [Math.floor(m/1440)+'d',Math.floor(m%1440/60)+'h',m%60+'m'].filter(x=>!x.startsWith('0')).join(' ')
 }
 const panels=[]
 for(const [name,[url,cta]] of Object.entries(links)){
  const panel=element('section'),data=element('div'),a=element('a',cta),mode=element('small')
  a.href=url;a.target='_blank';a.rel='noopener noreferrer'
  a.style.cssText='display:block;color:inherit;font-weight:600;margin-top:12px'
  panel.style.cssText='border:1px solid #9282d977;border-radius:14px;padding:16px;min-width:0'
  const history=element('details'),log=element('div')
  history.append(element('summary','Recent changes'),log)
  panel.append(element('h2',name),mode,data,a,history)
  grid.append(panel)
  panels.push({name,mode,data,history,log})
 }
 async function render(){
  const saved=await chrome.storage.local.get(panels.flatMap(p=>['quota'+p.name,'watch'+p.name]))
  for(const {name,mode,data,history,log} of panels){
   const snapshot=saved['quota'+name]
   mode.textContent=saved['watch'+name]?'Automatic · on the usage page':'On demand · open Limitly on the usage page'
   data.replaceChildren();log.replaceChildren()
   history.hidden=!snapshot?.history.length
   for(const r of snapshot?.history.slice(0,20)||[])log.append(element('p',r.metric+' · '+percent(100-r.used)+' left · '+time(r.time)))
   if(!snapshot||snapshot.status!=='observed'){
    data.append(element('p',states[snapshot?.status]||'No reading yet.'))
    continue
   }
   for(const metric of snapshot.metrics){
    const r=snapshot.history.find(row=>row.metric===metric)
    if(!r)continue
    if(r.reset&&r.reset<=Date.now()){data.append(element('p',metric+' · Refresh after reset'));continue}
    const meter=element('progress')
    meter.max=100;meter.value=100-r.used
    meter.style.cssText='display:block;width:100%;accent-color:'+(r.used>=90?'#c94d3b':r.used>=80?'#cc8400':'#6751db')
    const h=element('h3',metric+' · '+percent(100-r.used)+' left')
    h.style.cssText='font-size:16px;margin:12px 0 2px'
    data.append(h,meter)
    const threshold=[95,90,80].find(v=>r.used>=v)
    if(threshold)data.append(element('b',threshold+'% alert · '+percent(r.used)+' used'))
    data.append(element('small',(r.reset?'Resets in about '+countdown(r.reset):'Reset unknown')+' · '+(Date.now()-r.time>900000?'Stale · ':'')+'Observed '+time(r.time)))
   }
  }
 }
 chrome.storage.onChanged.addListener(changes=>{if(Object.keys(changes).some(k=>/^(quota|watch)/.test(k)))render()})
 render();setInterval(render,30000)
})()
