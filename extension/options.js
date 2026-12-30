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

for(const [provider,origin] of Object.entries({ChatGPT:'https://chatgpt.com/*',Claude:'https://claude.ai/*',Gemini:'https://gemini.google.com/*'})){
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
   if(toggle.checked)await chrome.scripting.registerContentScripts([{id,matches:[origin],js:['scan.js','watch.js'],runAt:'document_idle'}])
   else if(provider!=='ChatGPT')await chrome.permissions.remove({origins:[origin]})
   await chrome.storage.local.set({[key]:toggle.checked})
   document.getElementById('state').textContent='Saved. Reload the provider tab.'
  }catch{toggle.checked=false;await chrome.storage.local.set({[key]:false});document.getElementById('state').textContent='Permission unavailable or registration failed.'}
 }
}
