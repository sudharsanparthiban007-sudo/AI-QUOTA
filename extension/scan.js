// Executed in the isolated world only after the user clicks the popup.
function scan(provider,preview){
 const map={
  ChatGPT:['#prompt-textarea','[role="dialog"] [role="progressbar"],[data-testid="usage-limit"]'],
  Claude:['[data-testid="chat-input"],div.ProseMirror[contenteditable="true"]','[role="progressbar"],progress,[data-testid="usage-percent"]'],
  Gemini:['rich-textarea [contenteditable="true"]','[role="dialog"] [role="progressbar"],[data-testid="usage-limits"] progress']
 }
 const [composer,selectors]=map[provider]
 if(preview){
  const el=document.querySelector(composer)
  if(!el||!el.getClientRects().length)return null
  const bytes=new TextEncoder().encode(el.innerText).length
  return bytes?{low:Math.ceil(bytes/5),high:Math.ceil(bytes/2)}:null
 }
 if(provider==='Claude'&&!/^\/settings\/usage\/?$/.test(location.pathname))return null
 if(provider==='ChatGPT'&&location.pathname.endsWith('/settings/usage'))return null
 const matches=[]
 for(const el of document.querySelectorAll(selectors)){
  if(!el.getClientRects().length||!el.checkVisibility({visibilityProperty:true,opacityProperty:true}))continue
  const label=el.getAttribute('aria-label')||''
  if(!/usage|used|quota|limit|session/i.test(label)||/remaining|available|left/i.test(label))continue
  const val=el.getAttribute('aria-valuenow')??el.getAttribute('value')
  const max=el.getAttribute('aria-valuemax')??el.getAttribute('max')
  if(!/^\d{1,3}([.,]\d+)?$/.test(val)||max!=='100')continue
  const used=Number(val.replace(',','.'))
  if(used<=100)matches.push(used)
 }
 return matches.length===1?{metric:'Percent',used:matches[0],limit:100,reset:null}:null
}
