(()=>{
 const panel=document.createElement('section')
 panel.style.cssText='border:1px solid #9282d977;border-radius:14px;padding:16px;margin:12px 0'
 const web=location.origin==='https://limitly-rho.vercel.app'
 if(web)document.querySelector('main')?.before(panel)
 else document.querySelector('#settings').after(panel)
 const line=(tag,value)=>{const el=document.createElement(tag);el.textContent=value;panel.append(el)}
 const balances=document.createElement('section')
 panel.after(balances)
 async function update(){
  const names=['ChatGPT','Gemini','Claude','Antigravity']
  const data=await chrome.storage.local.get(names.flatMap(n=>['inline'+n,'balance'+n]))
  balances.replaceChildren()
  balances.hidden=!names.some(n=>data['inline'+n])
  if(!balances.hidden){const h=document.createElement('h2');h.textContent='Last observed credit balances';balances.append(h)}
  for(const name of names){
   if(!data['inline'+name])continue
   const r=data['balance'+name],p=document.createElement('p')
   p.textContent=name+' credits: '+(r?r.amount+' | '+(Date.now()-r.time>900000?'Stale | ':'')+'Last seen '+new Date(r.time).toLocaleString():'Unknown until the app shows a balance')
   balances.append(p)
  }
  const {desktop,planEnabled,localCodex:q}=await chrome.storage.local.get(['desktop','planEnabled','localCodex'])
  panel.hidden=!desktop||planEnabled===false
  panel.replaceChildren()
  if(panel.hidden)return
  line('h2','Codex on this PC')
  if(!q)return line('small','Waiting for a local Codex quota record and Windows pairing.')
  line('small',q.direct?'Codex CLI / direct':'Saved session / no live response')
  line('p','Extra credits: '+(q.balance??'Unknown'))
  for(const r of q.rows)line('p',r.metric+' plan: '+(r.reset&&r.reset<=Date.now()?'Reset passed':Number((100-r.used).toFixed(2))+'% left'))
  line('small',(Date.now()-q.time>900000?'Stale | ':'')+'Last recorded '+new Date(q.time).toLocaleString()+' | Local session, possibly a different account')
 }
 chrome.storage.onChanged.addListener(c=>{if(Object.keys(c).some(k=>/^(inline|balance)/.test(k))||c.desktop||c.planEnabled||c.localCodex)update()})
 update();setInterval(update,30000)
})()
