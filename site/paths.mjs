import {existsSync,readFileSync,readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {posix as path} from 'node:path'
import {articles,repo,rootURL} from './catalog.mjs'

export const project=fileURLToPath(new URL('../',import.meta.url))
export const source=k=>path.join(project,k)
export const out=source('_site')
export const get=k=>readFileSync(source(k),'utf8')
export const json=k=>JSON.parse(get(k))
export const {release,clips}=json('site/films.json')
export const edition=json('package.json').version
export const home=new URL(rootURL).pathname
export const href=path=>home+path.replace(/^\/+/,'')
export const revision=process.env.GITHUB_SHA||'local'
export const resource=path=>href(path)+(revision==='local'?'':'?v='+encodeURIComponent(revision.slice(0,12)))
export const guide=id=>href('read/'+id+'/')
export const movie=v=>href('films/'+v.file.slice(0,-4)+'/')
export const filmURL=v=>repo+'/releases/download/'+(v.release||release)+'/'+v.file
export const text=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
export const time=s=>Math.floor(Math.round(s)/60)+':'+String(Math.round(s)%60).padStart(2,'0')
export const slug=s=>s.trim().toLowerCase().normalize('NFC')
  .replace(/[^\p{L}\p{N}\p{M}_\-\s]/gu,'').replace(/\s/g,'-')
export const external=key=>repo+'/blob/main/'+key.split('/').map(encodeURIComponent).join('/')
export const displays=['白鹿径-初次出击','星潮-空间站尺度','星潮-星港分级','星潮-星港改型试验','曙光-星港实景','星潮-作战实测']
export const photos={
 'harbours-172-paid':'docs/harbours-172/paid.jpg',
 'rig-204':'docs/meridian-204/arch.jpg',
 'gear-203':'docs/equipment-203/ears.jpg',
 'line-202':'docs/merchant-202/sand.jpg',
 'line-200':'docs/broadside-200/garden.jpg',
 'line-199':'docs/lineup-199/flight.jpg',
 'fort-197':'docs/ramparts-197/rampart.jpg',
 'portwalk-196':'docs/quays-196/split.jpg',
 'terminal-170-01-face':'docs/terminal-170/01-face.jpg',
 'terminal-170-04-compare':'docs/terminal-170/04-compare.jpg',
 'harbours-172-pair':'docs/harbours-172/pair.jpg',
 'field-145-plates-back':'docs/field-145/plates/back.jpg',
 'market-142-berth':'docs/market-142-berth.jpg',
 'armada-fleet-55':'docs/armada-fleet-55.jpg',
 'fleet-148-battleship':'docs/fleet-148-battleship.jpg',
 'foundry-hull':'docs/foundry-hull.jpg',
 'foundry-port-view':'docs/foundry-port-view.jpg',
 'helm-140-arrival':'docs/helm-140-arrival.jpg',
 'circuit-137-port':'docs/circuit-137-port.jpg'
}
export const thumb=k=>href('covers/'+k+'.jpg')
export const cover=id=>thumb(id==='clinic'?'FA-11-stroke':id)
const modelAlias={
 'output/Starwake-151/Blender/TT-11.blend':'tools/ship/hangar/TT-11.blend',
 'output/Starwake-151/Blender/Citadel-5334.blend':'tools/yard/Anchorage.blend',
 'output/Starwake-162/CI-11.blend':'tools/ship/hangar/CI-11.blend',
 'output/Starwake-162/SC-74.blend':'tools/ship/hangar/SC-74.blend'
}
// Old interactive documents own their image URLs, including those
// inside inline scripts. A folder of guide illustrations can use the
// same codec as a loose figure if no standalone exhibit owns its URLs.
let fixedNames
const folders=new Map()
export function guidePicture(key){
  const folder=/^(docs\/[\w-]+-\d+)\/[\w-]+\.jpg$/i.exec(key)?.[1]
  if(!folder||!articles.has(folder+'.md'))return false
  if(!folders.has(folder)){
    const dir=source(folder)
    folders.set(folder,existsSync(dir)&&!existsSync(dir+'.html')&&
      readdirSync(dir,{withFileTypes:true}).every(f=>f.isFile()&&/\.(?:jpg|png|webp)$/i.test(f.name)))
  }
  return folders.get(folder)
}
export function figurePath(key){
  if(guidePicture(key))return key.slice(0,-4)+'.avif'
  if(!/^docs\/[a-z0-9_-]+\.jpg$/i.test(key))return key
  // helm-140, loyalty-140 and market-142 concatenate the prefix and
  // selected slide ID at runtime. These filenames have no literal URL.
  if(/^docs\/(?:helm-140|market-142)-/.test(key))return key
  if(!fixedNames){
    fixedNames=new Set()
    for(const name of readdirSync(source('docs'))){
      if(!/\.(html|css|js|json)$/.test(name))continue
      const page=get('docs/'+name)
      for(const ref of page.matchAll(/\.jpg\b/ig)){
        const stem=page.slice(Math.max(0,ref.index-255),ref.index).match(/[\w-]+$/)?.[0]
        if(stem)fixedNames.add('docs/'+stem+'.jpg')
      }
    }
  }
  return fixedNames.has(key)?key:key.slice(0,-4)+'.avif'
}
export function resolveLink(origin,raw){
  if(raw.startsWith(rootURL)){
    const path=raw.slice(rootURL.length)
    const route={url:href(path)}
    if(/^films\/[\w-]+\/(?:#|$)/.test(path))route.kind='film'
    return route
  }
  if(/^https?:\/\/(?:127\.0\.0\.1|localhost)(?=[:/]|$)/i.test(raw)){
    const local=new URL(raw)
    if(!['8791','8793','8787'].includes(local.port)||local.username||local.password)throw Error('Unknown local link in '+origin)
    return {url:raw,kind:'local'}
  }
  if(/^(?:https?:|mailto:)/.test(raw))return {url:raw,kind:'web'}
  const [_,filename,suffix]=raw.match(/^([^?#]*)(.*)$/)
  const part=decodeURIComponent(filename||'')
  const key=part?path.normalize(path.join(path.dirname(origin),part)):origin
  if(key.startsWith('../')||key.startsWith('/')||key.includes(':'))throw Error('Invalid link in '+origin+' '+raw)
  if(key==='tools/ship/hangar/')return {url:repo+'/tree/main/tools/ship/hangar',kind:'source'}
  if(articles.has(key))return {url:guide(articles.get(key).key)+suffix}
  if(clips[key])return {url:movie(clips[key])+suffix,kind:'film'}
  if(key==='output/'||key==='output')return {url:guide('welcome')}
  if(key==='web/flightline.html'||key==='web/fieldbook.html')return {url:href(key)+suffix}
  if(key==='output/白鹿径-作战行动.html')return {url:href('docs/operations-171/index.html')+suffix}
  if(key==='output/Starwake-145-field.html')return {url:href('docs/field-145.html')+suffix}
  if(key in modelAlias)return {url:external(modelAlias[key]),kind:'model'}
  if(key.endsWith('.blend'))return {url:external(key)+suffix,kind:'model'}
  if(key.endsWith('.md'))throw Error('Missing article '+key)
  if(/\.(?:jpg|jpeg|webp|png)$/i.test(key))return {url:href(figurePath(key))+suffix,kind:'photo'}
  if(key.startsWith('docs/')&&/\.(?:html|css|csv|vtt|txt|sha256|json)$/.test(key))return {url:href(key)+suffix}
  if(key.startsWith('output/')&&key.endsWith('.html'))return {url:href(key)+suffix}
  return {url:external(key)+suffix,kind:'source'}
}
