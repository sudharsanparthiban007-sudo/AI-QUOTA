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
