import {copyFileSync,existsSync,mkdirSync,readFileSync,readdirSync,rmdirSync,unlinkSync,writeFileSync} from 'node:fs'
import {join,dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
const here=dirname(fileURLToPath(import.meta.url))
const version=JSON.parse(readFileSync(join(here,'package.json'))).version
const safe=/^(?:extension\/|web\/)?[a-zA-Z0-9._-]+\.(?:cmd|js|html|css|cs|json|exe|path|md)$/
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
export function install(base){
 const dir=join(base,'Limitly','releases',version)
 if(existsSync(dir))throw Error('This version already has a folder. Start it there or uninstall it first.')
 mkdirSync(dir,{recursive:true})
 const files=JSON.parse(readFileSync(join(here,'distribution.json')))
 for(const file of files){
  if(!safe.test(file))throw Error('Invalid release file')
  mkdirSync(dirname(join(dir,file)),{recursive:true})
  copyFileSync(join(here,file),join(dir,file))
 }
 const build=join(dir,'build-host.cmd')
 execFileSync(process.env.ComSpec||'cmd.exe',['/d','/c','build-host.cmd'],{cwd:dir,windowsHide:true})
 execFileSync(process.execPath,['launch.js','--check'],{cwd:dir,windowsHide:true})
 const hashes=Object.fromEntries([...files,'LimitlyHost.exe','node.path'].map(f=>[f,hash(join(dir,f))]))
 writeFileSync(join(dir,'installed.json'),JSON.stringify(hashes))
 return dir
}
export function uninstall(dir){
 const manifest=join(dir,'installed.json')
 const items=Object.entries(JSON.parse(readFileSync(manifest)))
 for(const [file,digest] of items){
  if(!safe.test(file))throw Error()
  const path=join(dir,file)
  if(existsSync(path)&&hash(path)===digest)unlinkSync(path)
 }
 unlinkSync(manifest)
 for(const sub of ['web','extension',''])try{rmdirSync(join(dir,sub))}catch{}
}
if(import.meta.main){
 if(process.argv.includes('--remove')){uninstall(here);console.log('Unchanged app files removed. Local data preserved.')}
 else console.log('Installed. Open Start-Limitly.cmd in',install(process.env.LOCALAPPDATA))
}
