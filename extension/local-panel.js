(()=>{
 const panel=document.createElement('section')
 panel.style.cssText='border:1px solid #9282d977;border-radius:14px;padding:16px;margin:12px 0'
 const web=location.origin==='https://limitly-rho.vercel.app'
 if(web)document.querySelector('main')?.before(panel)
 else document.querySelector('#settings').after(panel)
 const line=(tag,value)=>{const el=document.createElement(tag);el.textContent=value;panel.append(el)}
 async function update(){
  const {desktop,planEnabled,localCodex:q}=await chrome.storage.local.get(['desktop','planEnabled','localCodex'])
  panel.hidden=!desktop||planEnabled===false
  panel.replaceChildren()
  if(panel.hidden)return
  line('h2','Codex on this PC')
  if(!q)return line('small','Waiting for a local Codex quota record and Windows pairing.')
  line('p','Extra credits: '+(q.balance??'Unknown'))
  for(const r of q.rows)line('p',r.metric+' plan: '+(r.reset<=Date.now()?'Reset passed':Number((100-r.used).toFixed(2))+'% left'))
  line('small',(Date.now()-q.time>900000?'Stale | ':'')+'Last recorded '+new Date(q.time).toLocaleString()+' | Local session, possibly a different account')
 }
 chrome.storage.onChanged.addListener(c=>{if(c.desktop||c.planEnabled||c.localCodex)update()})
 update();setInterval(update,30000)
})()
