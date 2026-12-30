document.querySelector('h2').textContent='Limitly v'+chrome.runtime.getManifest().version
const $=id=>document.getElementById(id)
$('open').onclick=()=>chrome.tabs.create({url:'https://limitly-rho.vercel.app/'})
$('settings').onclick=()=>chrome.runtime.openOptionsPage()
async function run(preview,opening=false){
 try{
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
  const provider=({'https://chatgpt.com':'ChatGPT','https://claude.ai':'Claude','https://gemini.google.com':'Gemini','https://antigravity.google.com':'Antigravity'})[new URL(tab.url).origin]

  if(!preview&&['Gemini','Claude','Antigravity'].includes(provider)){
   const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:readProvider})
   if(!result){
    if(opening)return
    throw Error('Open the usage page linked below first.')
   }
   const ok=await chrome.runtime.sendMessage(result)
   $('result').textContent=ok?(result.rows.length?provider+' usage saved.':'Check the '+provider+' status below.'):'Could not save reading.'
   return
  }
  if(opening)return
  if(preview&&provider==='Antigravity')throw Error('Draft preview unavailable for Antigravity.')
  if(!provider)throw Error('Open a supported usage page.')
  if(!preview&&!(await chrome.storage.local.get('desktop')).desktop)throw Error('Enable desktop pairing first.')
  const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:scan,args:[provider,preview]})
  if(!result)throw Error(preview?'No supported draft found.':'Unsupported or ambiguous usage panel. Enter a manual snapshot.')
  if(preview)return $('result').textContent='Estimated input: '+result.low+'–'+result.high+' tokens. Low confidence, 2–5 UTF-8 bytes per token, draft only.'
  const ok=await chrome.runtime.sendMessage({provider,...result})
  $('result').textContent=ok?provider+' · '+result.used+'% used · Observed, queued':'Could not queue observation.'
 }catch(e){if(opening)return;$('result').textContent=e.message}
}
$('preview').onclick=()=>run(true)
$('scan').onclick=()=>run(false)
chrome.storage.local.get(null).then(data=>$('info').textContent=Object.keys(data).filter(k=>k.startsWith('send:')).length+' awaiting desktop delivery')

run(false,true)
