// Optional, offline comparison. No built file in the workspace is replaced.
import {constants} from 'node:fs'
import {cp,mkdtemp,readFile,rm,copyFile,lstat,mkdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve,basename} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {prepare,trialBook} from './field.mjs'

process.umask(0o077)
const here=fileURLToPath(new URL('.',import.meta.url))
const source=resolve(here,'../..')
const digest=async p=>createHash('sha256').update(await readFile(p)).digest('hex')
const install=process.argv.includes('--prepare')
const book=install?await trialBook():(await prepare()).book
const go=(args,cwd)=>execFileSync('go',args,{cwd,env:{...process.env,GOPROXY:'off',GOTOOLCHAIN:'local',GOWORK:'off'},encoding:'utf8',timeout:240000})
console.log(go(['version'],source).trim())
for(const version of book.variants){
  const dir=await mkdtemp(join(tmpdir(),'starwake-hull-study-'))
  try{
    for(const rel of ['go.sum','go.mod','cmd','internal']){
      await cp(join(source,rel),join(dir,rel),{recursive:true,force:false,errorOnExist:true,
        filter:async s=>{const st=await lstat(s);assert(st.isDirectory()||st.isFile());return true}})
    }
    for (const [file,hash] of Object.entries(version.files||{})){
      if(!file.startsWith('internal/'))continue
      const item=join(here,version.key,basename(file))
      assert.equal(await digest(item),hash)
      await copyFile(item,join(dir,file))
      assert.equal(await digest(join(dir,file)),hash)
    }
    const output=join(dir,'trial')
    go(['build','-trimpath','-buildvcs=false','-o',output,'./cmd/server'],dir)
    const fresh=await digest(output)
    assert.equal(fresh,version.server)
    if(install){
      const target=version.key==='live'?join(source,'.build'):join(here,version.key)
      await mkdir(target,{recursive:true})
      const path=join(target,version.key==='live'?'starwake':'engine')
      try{await copyFile(output,path,constants.COPYFILE_EXCL)}
      catch(e){if(e.code!=='EEXIST')throw e}
      assert((await lstat(path)).isFile())
      assert.equal(await digest(path),fresh,path+' 已存在不同的构建，保留原文件。')
    }
    console.log('PASS',version.key,fresh)
  }finally{await rm(dir,{recursive:true,force:true})}
}
if(install)await prepare()
