// Per-sortie storage, an unmodified game server, and a separate client origin.
// No user save, config, cookie or launcher state is needed to start a sortie.
import {createHash,randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {spawn,execFileSync} from 'node:child_process'
import {rmSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createInterface} from 'node:readline'
import {readFile,writeFile,mkdir,mkdtemp,readdir,rm,symlink,copyFile,chmod,constants} from 'node:fs/promises'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {Cohort,radio,role} from './cohort.mjs'

export const files=fileURLToPath(new URL('.',import.meta.url))
const serverHash='901c0c238433309f749a4f67dad429fdbec5bbb2caea7251138112d0ef418498'
const sha=buf=>createHash('sha256').update(buf).digest('hex')
async function checked(path, hash){
  const bytes=await readFile(path)
  if (sha(bytes)!==hash) throw Error('演习入口需要同一版游戏和演习资料。请核对 0.512.11 文件。')
  return bytes
}

export async function loadGame(root=resolve(files,'../..'),binary=join(root,'.build/starwake')){
  if (+process.versions.node.split('.')[0]<22 || typeof WebSocket!=='function') throw Error('请使用支持 WebSocket 的 Node.js 22.4 或更新版本')
  const web=join(root,'web')
  // A source checkout has no signed-off Mac binary. Build only on an
  // explicit CLI request, in a fresh private directory. Do not overwrite
  // a live server or weaken the normal launcher's pinned build check.
  let buildHash=serverHash
  if (process.argv.includes('--source')) {
    const dir=await mkdtemp(join(tmpdir(),'starwake-build-'))
    process.once('exit',()=>rmSync(dir,{recursive:true,force:true}))
    binary=join(dir,process.platform==='win32'?'starwake.exe':'starwake')
    execFileSync('go',['build','-trimpath','-buildvcs=false','-mod=readonly','-o',binary,'./cmd/server'],
      {cwd:root,stdio:'inherit',env:{...process.env,GOWORK:'off'}})
    buildHash=sha(await readFile(binary))
  } else await checked(binary,serverHash)
  const client=await checked(join(web,'client.js'),'0b1bdb2a406a76a23ede50b3d28d55e14d8299778052a7267ec1aec4b99856f5')
  await checked(join(web,'deepguide.js'),'9e3d7fe23eb936a7a250309b33afb8f41aafecd9b6e77a0ab589d726cebca663')
  await checked(join(web,'operationflight.js'),'b1b013538d35505f55a86189615cbab97dc0acb49a87c471637e7c4a99e5163b')
  const roster=await checked(join(files,'sorties.json.gz'),'63130cb36242025264527053e5af35848ff9b4c32a78a64c583475ef76c5c3e9')
  const seed=join(root,'tests/fixtures.mjs'), wire=join(web,'stream.js')
  await checked(seed,'94e3cf2bf7e4988634b3b3113ab98afedbc60dbe457cdb18583a3da7ea5e5f8d')
  await checked(wire,'5f090df0ba294e41535659f1c1fe957aba29f792d0c8da5aa6aa72a965f1db15')
  const {fixtures}=await import(pathToFileURL(seed).href)
  const {sceneDecoder}=await import(pathToFileURL(wire).href)
  const inventory=JSON.parse(gunzipSync(roster))
  const catalog=inventory.map(({plan,ships,star,place},i)=>{
    if (plan.id!==i+1 || ships.length!==plan.team) throw Error('演习阵容不完整')
    return {plan,ships,star,place,roles:ships.map((_,k)=>role(plan.id,k))}
  })
  if (catalog.length!==26 || catalog.reduce((n,c)=>n+c.ships.length,0)!==105) throw Error('演习目录不完整')
  const attach=await readFile(join(files,'instructor.js'),'utf8')
  const bridge=await readFile(join(files,'board.html'),'utf8')
  const assets=(await readdir(web,{withFileTypes:true})).filter(item=>item.name!=='client.js'&&!item.name.startsWith('.'))
  if (assets.some(i=>i.isSymbolicLink() || (!i.isDirectory()&&!i.isFile()))) throw Error('网页路径异常')
  return {web,binary,buildHash,client,roster:inventory,assets,catalog,fixtures,sceneDecoder,attach,bridge}
}

// Keep pre-cleared front positions valid when a pilot launches the room later.
// These are relative dates in a private training checkpoint, never live data.
export function prepared(card, date=Math.floor(Date.now()/1000)-1){
  const value=structuredClone(card.profiles)
  value.universe.surveySchool=true
  for (const f of Object.values(value.universe.fronts||{})){
    if (f.until-f.began!==86400 || f.cleared!==card.plan.id-18) throw Error('前置战役不完整')
    f.began=date
    f.until=date+86400
  }
  for (const p of value.states) {
    if (!p.Docked || p.Sector!==card.star) throw Error('演习出发地失效')
    p.Career.institute.last=date
    for (const e of p.Career.journal||[]) if (e.at===1797625705) e.at=date
  }
  return value
}
export class Sortie {
  constructor(game,plan,controller){
    this.game=game
    this.id=randomBytes(12).toString('hex')
    this.plan=plan
    this.controller=controller
  }
  async init(){
    const g=this.game
    const item=g.roster[this.plan-1]
    if (!item || item.plan.id!==this.plan) throw Error('找不到演习项目')
    this.path=await mkdtemp(join(tmpdir(),'starwake-sortie-'))
    const web=join(this.path,'sky'),data=join(this.path,'profiles')
    const bin=join(this.path,'starwake')
    await mkdir(web,{mode:0o700})
    // The child never reads a PID file or a writable directory of an installed server.
    // On APFS, share unchanged executable blocks. Check the private copy
    // again in case the installed executable changed after the lobby opened.
    await copyFile(g.binary,bin,constants.COPYFILE_EXCL|constants.COPYFILE_FICLONE)
    await checked(bin,g.buildHash)
    await chmod(bin,0o700)
    // A harbor class is generated by the verified, isolated executable.
    // Only explicitly designated partners in this private world may connect.
    const packet=g.blueprint ? await g.blueprint(bin,item) : prepared(item)
    const {states,pilotIds,universe,stops}=packet
    const codes=packet.pilotNames??pilotIds.map((_,idx)=>idx?'僚舰'+String(idx).padStart(2,'0'):'演习领航员')
    const options=JSON.stringify({portal:this.controller,plan:this.plan,code:radio,
      course:packet.course,stops,exercise:g.blueprint?this.id:undefined,
      size:states.length,id:pilotIds[0],family:item.plan.family})
    const patch=g.attach.replace('__FLIGHT_OPTIONS__',()=>options)
    await writeFile(join(web,'client.js'),Buffer.concat([g.client,Buffer.from('\n\n'+patch+'\n')]),{flag:'wx'})
    await writeFile(join(web,'training.html'),g.bridge.replace('__PARENT_ORIGIN__',JSON.stringify(this.controller)),{flag:'wx'})
    for (const item of g.assets) await symlink(join(g.web,item.name),join(web,item.name),item.isDirectory()?'dir':'file')
    const tokens=await g.fixtures(data,states,pilotIds,codes,universe)
    this.key=tokens[0]
    const proc=this.server=spawn(bin,['-data',data,'-web',web,'-addr','127.0.0.1:0'],
      {cwd:this.path,stdio:['ignore','ignore','pipe']})
    const lines=createInterface({input:proc.stderr})
    this.base=await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('演习服启动超时')),18000)
      const fail=()=>{clearTimeout(timeout);reject(Error('演习服未能启动'))}
      proc.once('error',fail)
      proc.once('exit',()=>{
        if (!this.closing) this.error='演习服已退出'
        fail()
      })
      lines.on('line',line=>{
        const addr=line.match(/http:\/\/127\.0\.0\.1:\d+\//)
        if (addr) {clearTimeout(timeout);resolve(addr[0])}
      })
    })
    this.origin=new URL(this.base).origin
    if (g.blueprint) {
      if(g.receivers)this.partner=await g.receivers(this.base,g.sceneDecoder,packet,tokens)
      return this
    }
    this.wing=new Cohort(this.base,g.sceneDecoder,this.plan,pilotIds)
    await this.wing.recruit(tokens)
    return this
  }
  brief(){
    return {id:this.id,plan:this.plan,origin:this.origin,pass:this.key,order:this.wing?.order}
  }
  sync(pilot,order){
    if (this.error) throw Error(this.error)
    return this.partner?.update(pilot,order)??this.wing?.update(pilot,order)??{}
  }
  close(){
    if (!this.closing) this.closing=this.dispose()
    return this.closing
  }
  async dispose(){
    this.partner?.close()
    this.wing?.close()
    this.key=''
    const p=this.server
    if (p?.pid && p.exitCode===null && p.signalCode===null) {
      const exited=once(p,'exit')
      const stop=setTimeout(()=>{if(p.exitCode===null&&p.signalCode===null)p.kill('SIGKILL')},12000)
      try {p.kill('SIGINT');await exited} finally {clearTimeout(stop)}
    }
    // rm unlinks the temporary asset links, it never follows their targets.
    if(this.path) await rm(this.path,{recursive:true,force:true,maxRetries:4,retryDelay:120})
  }
}

