import {app} from './server.js'
import {mkdirSync} from 'node:fs'
import {spawn} from 'node:child_process'
const home='http://127.0.0.1:14767'
async function openDashboard(){
 try{
  const page=await fetch(home,{signal:AbortSignal.timeout(4000)})
  if(!page.ok||!(await page.text()).includes('<title>Limitly'))throw Error('Port 14767 is occupied by another application.')
  console.log('Limitly is ready at '+home+' — keep this window open.')
  if(process.argv.includes('--check'))return server.close(); spawn('explorer.exe',[home],{windowsHide:true}).on('error',()=>console.log('Open '+home+' manually.'))
 }catch(error){console.error(error);process.exitCode=1;server.close()}
}
mkdirSync('data',{recursive:true})
const server=app('data/usage.sqlite')
server.on('error',error=>{
 if(error.code==='EADDRINUSE')return openDashboard()
 console.error(error);process.exitCode=1
})
server.listen(14767,'127.0.0.1',openDashboard)


