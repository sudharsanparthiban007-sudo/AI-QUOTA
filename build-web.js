import {appIcon} from './app-icon.js'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {crc32} from 'node:zlib'
import {fileURLToPath} from 'node:url'

// ZIP store mode, fixed DOS timestamp. Only the reviewed extension allowlist ships.
function extensionZip(files){
 const chunks=[],directory=[]
 let offset=0
 for(const file of files){
  if(!/^extension\/[\w.-]+\.(js|json|html|css)$/.test(file))throw Error('Invalid extension path')
  const name=Buffer.from(file.slice('extension/'.length)),data=readFileSync(file)
  const header=Buffer.alloc(30)
  header.writeUInt32LE(0x04034b50)
  header.writeUInt16LE(20,4)
  header.writeUInt16LE(33,12)
  header.writeUInt32LE(crc32(data),14)
  header.writeUInt32LE(data.length,18)
  header.writeUInt32LE(data.length,22)
  header.writeUInt16LE(name.length,26)
  const entry=Buffer.alloc(46)
  entry.writeUInt32LE(0x02014b50)
  entry.writeUInt16LE(20,4)
  header.copy(entry,6,4)
  entry.writeUInt32LE(offset,42)
  chunks.push(header,name,data)
  directory.push(entry,name)
  offset+=header.length+name.length+data.length
 }
 const end=Buffer.alloc(22),index=Buffer.concat(directory)
 end.writeUInt32LE(0x06054b50)
 end.writeUInt16LE(files.length,8)
 end.writeUInt16LE(files.length,10)
 end.writeUInt32LE(index.length,12)
 end.writeUInt32LE(offset,16)
 return Buffer.concat([...chunks,index,end])
}

export function buildWeb(out){
 const json=p=>JSON.parse(readFileSync(p,'utf8'))
 const {version}=json('package.json')
 const name='Limitly-Extension-v'+version+'.zip'
 const page=readFileSync('web/index.html','utf8')
 if(!/^\d+\.\d+\.\d+$/.test(version)||json('extension/manifest.json').version!==version||!page.includes('href="/'+name+'"'))throw Error('Release mismatch')
 const files=json('distribution.json').filter(f=>f.startsWith('extension/'))
 if(!files.includes('extension/manifest.json')||new Set(files).size!==files.length)throw Error('Invalid extension distribution')
 const zip=extensionZip(files)
 mkdirSync(out,{recursive:true})
 for(const n of [192,512])writeFileSync(join(out,'icon-'+n+'.png'),appIcon(n))
 const client=process.env.LIMITLY_GOOGLE_CLIENT_ID||''
 if(client&&!/^[\w-]+\.apps\.googleusercontent\.com$/.test(client))throw Error('Invalid public client ID')
 for(const path of ['connections.js','drive.js','google.html','sw.js','manifest.webmanifest','mobile.js','transfer.js'])writeFileSync(join(out,path),readFileSync('web/'+path,'utf8').replaceAll('__VERSION__',version).replaceAll('__GOOGLE_CLIENT_ID__',client))
 writeFileSync(join(out,name),zip)
 writeFileSync(join(out,'index.html'),page)
}
if(process.argv[1]===fileURLToPath(import.meta.url))buildWeb('dist')
