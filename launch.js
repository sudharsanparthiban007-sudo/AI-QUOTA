import {windowsRuntime} from './windows-runtime.js'
import {desktop,paths,token} from './desktop.js'
import {spawn} from 'node:child_process'
const check=process.argv.includes('--check')
const config=check?{file:':memory:',secret:token(),port:14769}:paths()
const session=token()
const server=desktop(config.file,config.port,config.secret,session)
server.on('error',err=>{console.error('Unable to start Limitly:',err.code);process.exitCode=1})
server.listen(config.port,'127.0.0.1',async()=>{
 const home='http://127.0.0.1:'+config.port
 if(check){
  try{for(const route of ['/','/app.js','/style.css','/health'])if(!(await fetch(home+route)).ok)throw Error(route)
   console.log('Desktop self-check passed')
  }finally{server.close()}
  return
 }
 const url=home+'/#'+session
 console.log('Keep this window open. Ctrl+C to stop. Private session link (do not share):',url)
 if(process.argv.includes('--background'))return
 const {edge}=windowsRuntime()
 const standalone=!!edge&&!process.argv.includes('--browser')
 spawn(standalone?edge:'explorer.exe',[standalone?'--app='+url:url],{windowsHide:false}).on('error',()=>console.log('Open the private link manually.'))
})
