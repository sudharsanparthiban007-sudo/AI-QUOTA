async function releaseSite(provider,origin){
 if(provider==='ChatGPT')return
 const keys=['watch','inline','activity'].map(p=>p+provider)
 const flags=await chrome.storage.local.get(keys)
 if(!keys.some(k=>flags[k]))await chrome.permissions.remove({origins:[origin]})
}
document.querySelector('h1').textContent='Limitly v'+chrome.runtime.getManifest().version
const box=document.getElementById('desktop')
chrome.storage.local.get('desktop').then(({desktop})=>{
 box.checked=!!desktop
 box.disabled=false
})
box.onchange=async()=>{
 try{
  await chrome.storage.local.set({desktop:box.checked})
  document.getElementById('state').textContent='Saved'
 }catch{
  box.checked=!box.checked
  document.getElementById('state').textContent='Could not save'
 }
}

for(const [provider,origin] of Object.entries({ChatGPT:'https://chatgpt.com/*',Claude:'https://claude.ai/*',Gemini:'https://gemini.google.com/*',Antigravity:'https://antigravity.google.com/*'})){
 const key='watch'+provider,id=key.toLowerCase()
 const line=document.createElement('p'),label=document.createElement('label'),toggle=document.createElement('input')
 toggle.type='checkbox'
 label.append(toggle,' '+provider)
 line.append(label);document.getElementById('adapters').append(line)
 chrome.storage.local.get(key).then(data=>toggle.checked=!!data[key])
 toggle.onchange=async()=>{
  try{
   if(toggle.checked&&provider!=='ChatGPT'&&!await chrome.permissions.request({origins:[origin]}))throw Error()
   if((await chrome.scripting.getRegisteredContentScripts({ids:[id]})).length)await chrome.scripting.unregisterContentScripts({ids:[id]})
   if(toggle.checked)await chrome.scripting.registerContentScripts([{id,matches:[origin],js:['Gemini','Claude','Antigravity'].includes(provider)?['provider-read.js','provider-watch.js']:['scan.js','watch.js'],runAt:'document_idle'}])
   await chrome.storage.local.set({[key]:toggle.checked})
   if(!toggle.checked)await releaseSite(provider,origin)
   document.getElementById('state').textContent='Saved. Reload the provider tab.'
  }catch{toggle.checked=false;await chrome.storage.local.set({[key]:false});document.getElementById('state').textContent='Permission unavailable or registration failed.'}
 }
}

const plan=document.getElementById('plan')
chrome.storage.local.get('planEnabled').then(data=>plan.checked=data.planEnabled!==false)
plan.onchange=()=>chrome.storage.local.set({planEnabled:plan.checked})
document.getElementById('forget').onclick=async()=>{
 if(confirm('Clear browser quota history? Desktop records and pending deliveries are separate.')){
  await chrome.storage.local.remove(['planHistory','localCodex','balanceChatGPT','balanceClaude','balanceGemini','balanceAntigravity','quotaGemini','quotaClaude','quotaAntigravity'])
  document.getElementById('state').textContent='Cleared. Pause tracking to stop new readings.'
 }
}

for(const mode of ['inline','activity'])for(const [name,origin] of Object.entries({ChatGPT:'https://chatgpt.com/*',Claude:'https://claude.ai/*',Gemini:'https://gemini.google.com/*',Antigravity:'https://antigravity.google.com/*'})){
 if(mode==='activity'&&!['Gemini','Claude'].includes(name))continue
 const key=mode+name,id=key.toLowerCase(),box=document.createElement('input')
 const line=document.createElement('p'),label=document.createElement('label')
 box.type='checkbox'
 label.append(box,' '+name);line.append(label);document.getElementById(mode).append(line)
 chrome.storage.local.get(key).then(data=>box.checked=!!data[key])
 box.onchange=async()=>{
  box.disabled=true
  try{
   if(box.checked&&name!=='ChatGPT'&&!await chrome.permissions.request({origins:[origin]}))throw Error()
   if((await chrome.scripting.getRegisteredContentScripts({ids:[id]})).length)await chrome.scripting.unregisterContentScripts({ids:[id]})
   if(box.checked)await chrome.scripting.registerContentScripts([{id,matches:[origin],js:[mode==='inline'?'credit-label.js':'chat-activity.js'],runAt:'document_idle'}])
   await chrome.storage.local.set({[key]:box.checked})
   if(!box.checked)await releaseSite(name,origin)
   document.getElementById('state').textContent='Saved. Reload existing tabs.'
  }catch{box.checked=false;await chrome.storage.local.set({[key]:false});document.getElementById('state').textContent='Site permission unavailable.'}
  finally{box.disabled=false}
 }
}

const notify=document.getElementById('notify')
const permission={permissions:['notifications']}
chrome.storage.local.get('alertsEnabled').then(async data=>{
 notify.checked=!!data.alertsEnabled&&await chrome.permissions.contains(permission)
})
notify.onchange=async()=>{
 const state=document.getElementById('notifyState')
 try{
  if(notify.checked&&!await chrome.permissions.request(permission))throw Error()
  await chrome.storage.local.set({alertsEnabled:notify.checked})
  if(!notify.checked)await chrome.permissions.remove(permission)
  state.textContent=notify.checked?'Notifications on.':'Notifications off.'
 }catch{
  notify.checked=false
  await chrome.storage.local.set({alertsEnabled:false})
  state.textContent='Notifications unavailable. Check browser permissions.'
 }
}

const directLimits=document.getElementById('directLimits')
chrome.storage.local.get('directLimits').then(data=>directLimits.checked=!!data.directLimits)
directLimits.onchange=()=>chrome.storage.local.set({directLimits:directLimits.checked})

const agyLimits=document.getElementById('agyLimits')
chrome.storage.local.get('agyLimits').then(data=>agyLimits.checked=!!data.agyLimits)
agyLimits.onchange=()=>chrome.storage.local.set({agyLimits:agyLimits.checked})
