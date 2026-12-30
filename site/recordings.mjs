// Optional restoration for the historical local manuals and portable builds.
import {createHash} from 'node:crypto'
import {constants,createWriteStream} from 'node:fs'
import {lstat,open,readlink,realpath,link,mkdir,mkdtemp,rm} from 'node:fs/promises'
import {basename,dirname,isAbsolute,join} from 'node:path'
import {pipeline} from 'node:stream/promises'
import {clips,filmURL,project} from './paths.mjs'

const [mode,...names]=process.argv.slice(2)
const rows=Object.entries(clips)
const wanted=new Set(names)
const selected=rows.filter(([file,clip])=>!wanted.size||wanted.has(file)||wanted.has(clip.file))
if(!['--check','--restore'].includes(mode)||names.some(n=>!rows.some(([f,v])=>f===n||v.file===n))){
  console.log('node site/recordings.mjs --check|--restore [文件名…]')
  console.log('不指定文件时将处理全部 '+rows.length+' 段录像。只有 --restore 会下载缺少的文件。')
  process.exit(mode&&mode!=='--help'?1:0)
}
const inspect=file=>lstat(file).catch(error=>{if(error.code!=='ENOENT')throw error})
async function destination(file){
  const parts=file.split('/')
  if(!['docs','output'].includes(parts[0])||!file.endsWith('.mp4')||parts.some(p=>!p||p.startsWith('.')||/[\\:]/.test(p)))throw Error('录像路径无效')
  let dir=project
  for(const part of parts.slice(0,-1)){
    dir=join(dir,part)
    if(mode==='--restore'&&!await inspect(dir))await mkdir(dir)
    const data=await inspect(dir)
    if(data&&!data.isDirectory())throw Error('父目录为文件或符号链接')
  }
  return join(project,file)
}
// Only the final file may be a link. A disconnected drive must never look
// like a missing local movie to --restore. Never open a target for writing.
async function verify(file,clip){
  const entry=await inspect(file)
  if(!entry)return false
  let source=file, data=entry
  if(entry.isSymbolicLink()){
    source=await readlink(file)
    if(!isAbsolute(source)||basename(source)!==clip.file)throw Error('外置录像须直接指向同名发布文件')
    data=await inspect(source)
    if(!data)throw Error('无法找到外置录像，请连接存储设备。已保留链接')
    if(!data.isFile()||await realpath(source)!==source)throw Error('外置录像须为原始文件，已保留链接')
  }
  if(!data.isFile()||data.size!==clip.bytes)throw Error('文件类型或大小不匹配，已保留原文件')
  const handle=await open(source,constants.O_RDONLY|(constants.O_NOFOLLOW||0)|(constants.O_NONBLOCK||0))
  try{
    const actual=await handle.stat()
    if(!actual.isFile()||actual.dev!==data.dev||actual.ino!==data.ino||actual.size!==clip.bytes)
      throw Error('录像在核对期间已更换，已保留原文件')
    const hash=createHash('sha256')
    for await(const chunk of handle.createReadStream({autoClose:false}))hash.update(chunk)
    if(hash.digest('hex')!==clip.sha256)throw Error('校验值不匹配，已保留原文件')
  }finally{await handle.close()}
  return true
}

async function restore(file,clip){
  // Use a sibling temporary file. Only create the destination once the
  // downloaded bytes have been verified, without replacing a concurrent edit.
  const tmp=await mkdtemp(join(dirname(file),'.starwake-video-'))
  try{
    const partial=join(tmp,'recording')
    const response=await fetch(filmURL(clip),{signal:AbortSignal.timeout(900000)})
    if(!response.ok||!response.body)throw Error('下载失败，HTTP '+response.status)
    const hash=createHash('sha256')
    let count=0
    await pipeline(response.body,async function* (body){
      for await(const chunk of body){
        count+=chunk.length
        if(count>clip.bytes)throw Error('下载超过登记大小')
        hash.update(chunk)
        yield chunk
      }
    },createWriteStream(partial,{flags:'wx'}))
    if(count!==clip.bytes||hash.digest('hex')!==clip.sha256)throw Error('下载不完整或与登记值不符')
    await link(partial,file)
  }finally{await rm(tmp,{recursive:true,force:true})}
}
let restored=0,ok=0
for(const [file,clip]of selected){
  try{
    const dest=await destination(file)
    if(!await verify(dest,clip)){
      if(mode==='--check')throw Error('缺少文件')
      await restore(dest,clip)
      restored++
      console.log('已恢复',file)
    }
    ok++
  }catch(error){
    process.exitCode=1
    console.error(file,error.message.split('?')[0])
  }
}
console.log('核对通过 '+ok+' / '+selected.length+'，新下载 '+restored+' 段。')
