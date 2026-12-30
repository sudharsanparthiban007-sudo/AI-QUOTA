import {paths} from './desktop.js'
import {execFileSync} from 'node:child_process'
import {writeFileSync,existsSync} from 'node:fs'
import {resolve,dirname,join} from 'node:path'
import {createInterface} from 'node:readline/promises'
const vendors={Brave:'BraveSoftware\\Brave-Browser',Chrome:'Google\\Chrome',Edge:'Microsoft\\Edge'}
export function registration(browser,id){
 if(!Object.hasOwn(vendors,browser)||!/^[a-p]{32}$/.test(id))throw Error('Invalid browser or extension ID')
 return {key:'HKCU\\Software\\'+vendors[browser]+'\\NativeMessagingHosts\\app.limitly.bridge',
 manifest:{name:'app.limitly.bridge',description:'Limitly relay',path:resolve('LimitlyHost.exe'),type:'stdio',allowed_origins:['chrome-extension://'+id+'/']}}
}
if(import.meta.main){
 const rl=createInterface({input:process.stdin,output:process.stdout})
 const browser=(await rl.question('Browser (Brave, Chrome, Edge): ')).trim()
 const id=(await rl.question('Limitly extension ID from Manage extensions: ')).trim()
 rl.close()
 const {key,manifest}=registration(browser,id)
 const reg=join(process.env.SystemRoot,'System32','reg.exe')
 if(process.argv.includes('--remove')){
  execFileSync(reg,['delete',key,'/ve','/f'])
  console.log('Registration removed. Your usage data is unchanged.')
 }else{
  if(!existsSync(manifest.path))throw Error('Build host first')
  const {config,secret,port}=paths(),path=join(dirname(config),'app.limitly.bridge.json')
  writeFileSync(config,JSON.stringify({secret,port,origin:manifest.allowed_origins[0]}))
  writeFileSync(path,JSON.stringify(manifest))
  execFileSync(reg,['add',key,'/ve','/t','REG_SZ','/d',path,'/f'])
  console.log('Paired. Turn on the Windows connection in the extension options.')
 }
}
