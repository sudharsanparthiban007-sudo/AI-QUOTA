import {crc32,deflateSync} from 'node:zlib'
const number=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
function chunk(name,data){
 const payload=Buffer.concat([Buffer.from(name),data])
 return Buffer.concat([number(data.length),payload,number(crc32(payload))])
}
export function appIcon(n){
 const line=1+n*3,pixels=Buffer.alloc(n*line)
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=x/n,j=y/n,k=y*line+x*3+1
  const mark=i>.27&&i<.74&&j>.22&&j<.77&&(i<.41||j>.63)
  const dot=Math.hypot(i-.655,j-.39)<.09
  pixels.set(dot?[147,248,197]:mark?[255,255,255]:[64+40*i,43+27*j,168+55*i],k)
 }
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([number(n),number(n),Buffer.from([8,2,0,0,0])])),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))])
}
