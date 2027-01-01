// Account setup uses only diagnostic flags and numeric observations.
function providerHealth(name,rows,report,now){
 const own=rows.filter(r=>r.name===name||name==='Codex'&&r.name==='Local Codex')
 const active=own.filter(r=>!r.reset||r.reset>now)
 const newest=Math.max(0,...active.map(r=>r.time))
 const state=!own.length?'No reading':!active.length?'Reset passed':now-newest>900000?'Stale':'Current'
 const steps=[]
 if(name==='Codex'&&!active.some(r=>r.metric==='5-hour'&&now-r.time<=900000))steps.push('Waiting for a fresh 5-hour limit.')
 if(!report)return {state,newest,steps:[...steps,'Run the connection check on your computer.']}
 if(name!=='Codex'){
  const site=report.sites[name]
  steps.push(site==='ready'?'Browser enabled. Reload existing tabs and use the app normally. Only visible quota labels count.':
   site==='repair'?'Site access missing. Turn this site off and back on in extension options.':
   'Browser off. Enable '+name+' under Read credits and limits during normal use.')
 }
 if(name==='Antigravity')steps.push(({observed:'CLI quota received.',missing:'Antigravity CLI missing from .gemini/bin.',unavailable:'CLI check failed. Check your CLI sign-in.',unsupported:'No supported percentage rows returned.',pending:'Waiting for the next desktop check.'})[report.agy]||'Enable Antigravity CLI in Desktop quota refresh for independent checks.')
 if(name==='Codex'||name==='Claude'){
  if(report.bridge!=='ready')steps.push('For desktop readings, complete Windows setup above.')
  else{
   if(!report.plan||!report.direct)steps.push('Enable plan tracking and Desktop quota refresh in extension options.')
   if(name==='Codex'){
    if(!report.apps.configured)steps.push((report.apps.codex?'CLI found.':'CLI not found on PATH.')+' Set LIMITLY_CODEX_EXE to the signed-in codex.exe path and restart the browser.')
    else if(report.plan&&report.direct)steps.push(report.live?'Last desktop source was the Codex CLI.':'CLI configured. Waiting for a direct response. Check CLI sign-in.')
   }else steps.push((report.apps.claude?'Claude CLI found. ':'Claude CLI not found on PATH. ')+(report.claudeCache?'Status line data received.':'Configure the Claude Code status line and wait for a response.'))
  }
 }
 return {state,newest,steps}
}
if(typeof document!=='undefined')(()=>{
 const get=id=>document.getElementById(id)
 const state=get('wizardState'),list=get('healthList')
 let remote=[]
 function draw(){
  if(get('connections').hidden)return
  const version=state.dataset.version
  const report=state.dataset.report?JSON.parse(state.dataset.report):null
  get('checkApps').disabled=!version||state.textContent.startsWith('Checking')
  get('openOptions').disabled=!version
  get('extensionCheck').textContent=version?'Extension v'+version+' detected':document.documentElement.dataset.limitly?'Update your extension to v5':'Extension not detected'
  get('setupHint').textContent=version?'Choose providers in extension options. Return here and check again after changes.':'Use the extension below in the same browser profile, then reload this page. On a phone, use Sync phone & laptop below.'
  get('bridgeCheck').textContent=report?({off:'Windows connection off. Pair the browser and enable Windows in extension options.',ready:'Windows bridge connected.',update:'Update the Windows bridge to v5 and pair again.',offline:'Bridge unavailable. Run Pair-Browser.cmd for this profile and retry.'})[report.bridge]:'Check extension access and, if paired, look for desktop apps on Windows PATH. No apps or usage tabs open.'
  let rows=[]
  try{rows=transfers.capture().rows}catch{}
  list.replaceChildren()
  const add=(parent,tag,text)=>{const node=document.createElement(tag);node.textContent=text;parent.append(node);return node}
  for(const name of ['ChatGPT','Codex','Claude','Gemini','Antigravity']){
   const {state:status,newest,steps}=providerHealth(name,rows.concat(remote),report,Date.now())
   const item=add(list,'details',''),heading=add(item,'summary','')
   add(heading,'span',name)
   const badge=add(heading,'span',status)
   badge.className=status==='Current'?'fresh':''
   if(newest)add(item,'p','Last observed '+new Date(newest).toLocaleString())
   for(const text of steps)add(item,'p',text)
   item.open=expanded.has(name)
   item.ontoggle=()=>{if(item.isConnected)item.open?expanded.add(name):expanded.delete(name)}
  }
 }
 const expanded=new Set()
 document.addEventListener('limitly-ready',draw)
 document.addEventListener('limitly-sync',draw)
 document.addEventListener('limitly-received',e=>{remote=e.detail.rows;draw()})
 get('lockDevice').addEventListener('click',()=>{remote=[];draw()})
 window.addEventListener('hashchange',draw)
 new MutationObserver(draw).observe(get('deviceData'),{childList:true})
 setInterval(draw,30000)
 draw()
})()
