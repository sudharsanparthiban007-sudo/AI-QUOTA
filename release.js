import {execFileSync} from 'node:child_process'
import {existsSync,mkdtempSync,readdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {createInterface} from 'node:readline/promises'
const remote='https://github.com/sudharsanparthiban007-sudo/AI-QUOTA.git'
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','inherit']}).trim()
export function publish(repo,target=remote){
 const refs=git('--git-dir='+repo,'for-each-ref','--format=%(objectname) %(refname)','refs/heads/main','refs/tags').split('\n')
 if(!refs.some(r=>r.endsWith(' refs/heads/main')))throw Error('No main branch')
 git('--git-dir='+repo,'push','--atomic',target,'main:refs/heads/main','--follow-tags')
 const result=git('ls-remote','--refs',target,'refs/heads/main','refs/tags/v*').replaceAll('\t',' ').split('\n')
 if(!refs.every(ref=>result.includes(ref)))throw Error('Verify missing or changed remote refs')
 return refs.length
}
export function restore(repo,version,parent){
 if(!/^v\d+\.\d+\.\d+$/.test(version)||!git('--git-dir='+repo,'tag','--list',version))throw Error('Unknown tag')
 const dest=mkdtempSync(join(parent,'Limitly-'+version+'-'))
 const bundle=join(dest,'recovery.bundle')
 git('--git-dir='+resolve(repo),'bundle','create',bundle,'--all')
 git('init','-b','main',dest)
 git('-C',dest,'fetch',bundle,'refs/tags/*:refs/tags/*','refs/heads/main:refs/remotes/recovery/main')
 git('-C',dest,'switch','--detach',version)
 git('-C',dest,'switch','-c','restore-'+version)
 return dest
}
if(import.meta.main){
 let repo=existsSync('.history')?'.history':'.git'
 if(!existsSync(repo)){
  const bundle=readdirSync('.').filter(x=>/^Limitly-v[\d.]+\.bundle$/.test(x)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true})).at(-1)
  if(!bundle)throw Error('No Git history or release bundle')
  repo='.history';git('clone','--bare',bundle,repo)
 }
 if(process.argv[2]==='publish')console.log('Verified refs on GitHub:',publish(repo))
 if(process.argv[2]==='restore'){
  console.log(git('--git-dir='+repo,'tag','--sort=v:refname'))
  const prompt=createInterface({input:process.stdin,output:process.stdout})
  const v=await prompt.question('Version to restore into a separate folder: ');prompt.close()
  console.log(restore(repo,v.trim(),resolve('..')))
 }
}
