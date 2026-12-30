import {join} from 'node:path'
import {existsSync} from 'node:fs'
export function windowsRuntime(env=process.env,arch=process.arch,exists=existsSync){
 const hardware=(env.PROCESSOR_ARCHITEW6432||env.PROCESSOR_ARCHITECTURE||arch).toLowerCase()
 if(!['arm64','x64'].includes(arch))throw Error('Install 64-bit Node.js 26 for your PC.')
 const roots=[env.ProgramW6432,env.ProgramFiles,env['ProgramFiles(x86)'],env.LOCALAPPDATA].filter(Boolean)
 const edge=roots.map(dir=>join(dir,'Microsoft','Edge','Application','msedge.exe')).find(exists)
 return {edge,hardware,node:arch,emulated:hardware==='arm64'&&arch==='x64'}
}
if(import.meta.main){
 const r=windowsRuntime()
 console.log('Windows hardware',r.hardware,'| Node.js',r.node)
 if(r.emulated)console.log('For native performance install Node.js 26 for Windows ARM64.')
}
