// Private comparison room. Only a temporary directory is ever passed to -data.
// The same controller and disposable guest handoff are used by the fleet school.
import {createHash} from 'node:crypto'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {readFile,writeFile,mkdir,mkdtemp,readdir,symlink,copyFile,chmod,constants} from 'node:fs/promises'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {join,resolve,basename} from 'node:path'
import {tmpdir} from 'node:os'
import {Sortie,files as school} from '../舰队演习/deployment.mjs'
import {Classroom} from '../舰队演习/port.mjs'

const here=fileURLToPath(new URL('.',import.meta.url))
const base=resolve(here,'../..')
const web=join(base,'web')
const stock=join(base,'.build/starwake')
const label='u0000000000009051'
const digest=data=>createHash('sha256').update(data).digest('hex')
const releases='a0b24fa984e93a9f80f1fe80dafa9d38b918fd676fee4a1801284f807727dd37'
async function checked(path,hash){
  const bytes=await readFile(path)
  if(digest(bytes)!==hash)throw Error('试飞需要与星潮 0.512.12 对应的 '+basename(path))
  return bytes
}
function replaceOnce(bytes,from,to){
  const pieces=bytes.toString().split(from)
  if(pieces.length!==2)throw Error('试飞机位与本地版本不兼容。')
  return pieces.join(to)
}
export async function trialBook(){
  return JSON.parse(await checked(join(here,'flight.json'),releases))
}
export async function prepare(){
  if(+process.versions.node.split('.')[0]<22||typeof WebSocket!=='function')throw Error('请更新 Node.js。')
  const book=await trialBook()
  const parts={}
  for (const [name,hash] of Object.entries(book.stockFiles)){
    parts[basename(name)]=await checked(join(base,name),hash)
  }
  const {fixtures}=await import(pathToFileURL(join(base,'tests/fixtures.mjs')).href)
  const variants=[]
  for (const m of book.variants){
    const folder=join(here,m.key)
    const binary=m.key==='live'?stock:join(folder,'engine')
    await checked(binary,m.server)
    const tables={}
    for(const [file,hash] of Object.entries(m.files||{})){
      const value=await checked(join(folder,basename(file)),hash)
      if(file.startsWith('web/'))tables[basename(file)]=value
    }
    variants.push({tables,binary,hash:m.server})
  }
  const catalog=[],assets=[]
  for(const port of book.systems){
    for(const [index,model] of port.frames.entries()){
      const src=join(here,'views',model.image)
      await checked(src,model.sha256)
      assets.push(['/views/'+model.image,[src,'image/jpeg']])
      for(const point of port.views){
        catalog.push({id:catalog.length+1,orbit:port.orbit,name:port.name,site:port.site,
          index,span:model.span,image:model.image,view:point.key,caption:point.title,
          range:point.range||0,baseline:port.frames[0].span,
          flight:point.key==='sortie'?book.flights.Space:null})
      }
    }
  }
  if(catalog.length!==39||assets.length!==9)throw Error('试飞清单不完整。')
  // The two extra methods only select a camera in the PRIVATE copy.
  // Exactly the normal orbit drag and wheel limits apply. No ship orders.
  const scene=replaceOnce(parts['scene.js'],'    leaveWorld: () => gl?.leaveWorld(),',
   '    flightLens: (point) => gl?.flightLens(point),\n    flightPose: () => gl?.flightPose(),\n    leaveWorld: () => gl?.leaveWorld(),')
  const orbit=replaceOnce(parts['orbit.js'],'    rangeStart,\n    isFollowing: () => aimed,',
    '    flightPose() {\n'+
    '      if (!manual || follow || watchLane || inside || first || quayLens || exitLens || reel.active()) return null\n'+
    '      return [wantYaw, wantPitch, Math.log(wantRange / .135) / .00175]\n'+
    '    },\n'+
    '    flightLens([az,el,scroll]) {\n'+
    '      if (inside || first || !Number.isFinite(az+el+scroll)) return false\n'+
    '      reset()\n'+
    '      drag(0, 0)\n'+
    '      wantYaw = az\n'+
    '      wantPitch = clamp(el,-1.49,1.49)\n'+
    '      wheel(-9500)\n'+
    '      wheel(scroll)\n'+
    '      return true\n'+
    '    },\n    rangeStart,\n    isFollowing: () => aimed,')
  const link=await readFile(join(here,'link.js'),'utf8')
  const bridge=await readFile(join(school,'board.html'),'utf8')
  const entries=(await readdir(web,{withFileTypes:true})).filter(it=>!it.name.startsWith('.'))
  if(entries.some(e=>!e.isFile()&&!e.isDirectory()))throw Error('客户端目录异常。')
  return {book,parts,fixtures,catalog,assets,variants,scene,orbit,link,bridge,entries,web}
}
class Voyage extends Sortie {
  async init(){
    const g=this.game,c=g.catalog[this.plan-1],port=g.book.systems.find(u=>u.orbit===c.orbit)
    const v=g.variants[c.index],preset=port.views.find(p=>p.key===c.view)
    this.path=await mkdtemp(join(tmpdir(),'starwake-bay-'))
    const sky=join(this.path,'sky'),data=join(this.path,'profiles'),bin=join(this.path,'voyage')
    await mkdir(sky,{mode:0o700})
    await copyFile(v.binary,bin,constants.COPYFILE_EXCL|constants.COPYFILE_FICLONE)
    await checked(bin,v.hash)
    await chmod(bin,0o700)
    const settings={portal:this.controller,seat:this.id,pilot:label,orbit:c.orbit,
      view:c.view,lens:preset.lens,origin:preset.origin,span:c.span,radius:port.frames[c.index].radius}
    const amend=replaceOnce(g.link,'__BAY_SETTINGS__',JSON.stringify(settings))
    const extra={...v.tables,'scene.js':g.scene,'orbit.js':g.orbit,
      'client.js':Buffer.concat([g.parts['client.js'],Buffer.from('\n\n'+amend+'\n')]),
      'training.html':replaceOnce(g.bridge,'__PARENT_ORIGIN__',JSON.stringify(this.controller))}
    for(const [file,value] of Object.entries(extra))await writeFile(join(sky,file),value,{flag:'wx',mode:0o600})
    for(const item of g.entries){
      if(!Object.hasOwn(extra,item.name))await symlink(join(web,item.name),join(sky,item.name),item.isDirectory()?'dir':'file')
    }
    const [X,Y,Z]=preset.origin
    const state={...structuredClone(g.book.fit),X,Y,Z,Orbit:c.orbit,face:preset.face,Docked:c.view==='dock'}
    state.Career.institute.last=Math.floor(Date.now()/1000)-1
    const universe={fleetEdition:1,society:{},serial:0,markets:{}}
    const tokens=await g.fixtures(data,[state],[label],['曙光试航员'],universe)
    this.key=tokens[0]
    const proc=this.server=spawn(bin,['-data',data,'-web',sky,'-addr','127.0.0.1:0'],
      {cwd:this.path,stdio:['ignore','ignore','pipe']})
    const lines=createInterface({input:proc.stderr})
    this.origin=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('试飞服务超时')),16000)
      const fail=()=>{clearTimeout(timer);reject(Error('试飞服务未能启动'))}
      proc.once('error',fail)
      proc.once('exit',()=>{if (!this.closing)this.error='本次试飞已经结束';fail()})
      lines.on('line',line=>{
        const value=line.match(/http:\/\/127\.0\.0\.1:\d+\//)
        if(value){clearTimeout(timer);resolve(new URL(value[0]).origin)}
      })
    })
    return this
  }
  brief(){return {id:this.id,plan:this.plan,origin:this.origin,pass:this.key}}
  sync(){return {alive:true}}
}
export class Bay extends Classroom {
  constructor(game){
    super({web,catalog:[]})
    this.game=game
    this.assets=new Map([
      ['/',[join(here,'flight.html'),'text/html; charset=utf-8']],
      ['/bay.css',[join(here,'bay.css'),'text/css; charset=utf-8']],
      ['/panel.js',[join(here,'panel.js'),'text/javascript; charset=utf-8']],
      ['/logo.svg',[join(web,'logo.svg'),'image/svg+xml']],
      ...game.assets
    ])
  }
  async switchTo(n){
    const old=this.live
    this.live=null
    if(old)await old.close()
    if(n===0||this.closing)return null
    const next=new Voyage(this.game,n,this.origin)
    try{
      await next.init()
      if(this.closing){await next.close();return null}
      this.live=next
      return next.brief()
    }catch(e){await next.close();throw e}
  }
}

