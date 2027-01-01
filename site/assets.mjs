import {constants,readdirSync,existsSync,lstatSync,readFileSync,copyFileSync,writeFileSync,mkdirSync,statSync} from 'node:fs'
import {posix as path} from 'node:path'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {gzipSync,gunzipSync} from 'node:zlib'
import sharp from 'sharp'
import {rearrange,castingArchive} from '../web/profilemesh.js'
import {out,project,source,get,href,resource,guide,figurePath,photos,displays,home,external,filmURL,clips} from './paths.mjs'

const stage=path.resolve(project,'.build/library-assets')
export function target(name){
  const dest=path.resolve(out,name)
  if(!dest.startsWith(out+'/'))throw Error('Invalid path '+name)
  mkdirSync(path.dirname(dest),{recursive:true})
  return dest
}
export function put(name,data){writeFileSync(target(name),data)}
// Allow independent preview builds to share immutable media blocks on
// copy-on-write filesystems. Other hosts fall back to a normal copy.
function publishAsset(src,dest){
  const to=target(dest)
  // libuv can silently fall back to copying on Darwin even on APFS.
  // Let the native utility request a clone for large first writes only.
  if(process.platform==='darwin'&&statSync(src).size>=32768&&!existsSync(to)){
    const result=spawnSync('/bin/cp',['-c',src,to])
    if(result.status===0)return
  }
  copyFileSync(src,to,constants.COPYFILE_FICLONE)
}
export function copy(src,name=src){publishAsset(source(src),name)}
export function list(dir){
  return readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name,'en')).flatMap(item=>{
    const p=path.join(dir,item.name)
    if(item.isSymbolicLink())throw Error('Symlink '+p)
    return item.isDirectory()?list(p):[p]
  })
}
function filmPrefix(key){
  const v=clips[Object.keys(clips).find(k=>k.startsWith('output/'+key+'/'))]
  if(!v)throw Error('No recordings for '+key)
  return filmURL(v).slice(0,-v.file.length)+'gallery-'+key+'-'
}
// In the two 156 exhibits, the offline viewer loads one script per
// casting. Use the shared casting codec on these packets too. One
// earlier model is already stored as an exact exhibit data block.
function castingReader(table,decoder){
  const requests=new Map()
  async function fetchModel(path){
    const reply=await fetch(path,{mode:'same-origin'})
    if(!reply.ok)throw Error('Missing casting '+reply.status)
    const body=reply.body.pipeThrough(new DecompressionStream('gzip'))
    const bytes=await new Response(body).arrayBuffer()
    if(path.endsWith('.swz'))return bytes
    const {castingArchive}=await import(decoder)
    return castingArchive(bytes,true)
  }
  return id=>{
    if(!requests.has(id)){
      const job=fetchModel(table[id]).catch(error=>{
        requests.delete(id)
        throw error
      })
      requests.set(id,job)
    }
    return requests.get(id)
  }
}
function castingViewer(){
  const table={},current='site/archive/Starwake-156/'
  for(const file of list(source(current+'mesh'))){
    const match=/^castingPacket\((\d+),"([A-Za-z0-9+/]+={0,2})"\);\s*$/.exec(readFileSync(file,'utf8'))
    if(!match||path.basename(file)!==match[1]+'.js')throw Error('Unknown casting packet '+file)
    const [,id,payload]=match
    const data=gunzipSync(Buffer.from(payload,'base64'))
    const old='blocks/'+createHash('sha256').update(data).digest('hex')+'.swz'
    if(existsSync(target(old))){
      if(!data.equals(gunzipSync(readFileSync(target(old)))))throw Error('Mismatched exhibit '+id)
      table[id]=href(old)
    }else{
      const dest='output/Starwake-156/mesh/'+id+'.swd'
      storeModel(file,dest,castingArchive,data)
      table[id]=href(dest)
    }
  }
  const js=get(current+'cast.js')
  const start=js.indexOf('var No=new Map,fa=new Map;window.castingPacket=')
  const end=js.indexOf('function vm(i)',start)
  if(Object.keys(table).length!==31||start<0||end<0||!js.slice(start,end).includes('function xm(i)'))
    throw Error('Check the 156 model index and decoder')
  const prefix='const castFiles='+JSON.stringify(table)+';'
  const reader='const xm=('+castingReader.toString()+')(castFiles,'+JSON.stringify(href('web/profilemesh.js'))+');'
  put('output/Starwake-156/cast.js',js.slice(0,start)+prefix+reader+js.slice(end))
}
function script(name,js){
  if(name==='output/Starwake-156-approach/phase.js')
    js=js.replace("video.src=root+key+'.mp4'",`video.src='${filmPrefix('Starwake-156-approach')}'+key+'.mp4'`)
  if(name.endsWith('/catalogue.js'))js=js.replace(/"models\/([A-Z]+-\d+\.blend)"/g,(_,file)=>JSON.stringify(external('tools/ship/hangar/'+file)))
  if(name==='output/Starwake-162/album.js')
    js=js.replace("e.blend + '.blend'",`'${external('tools/ship/hangar/')}' + e.blend + '.blend'`)
  return js
}
// Keep the offline exhibits self contained. On Pages the selected frame can
// load independently and two exhibits can share the exact same image bytes.
const galleries=new Map([
  ['output/白鹿庭医研院-同尺实测.html',54], ['output/Starwake-151.html',27],
  ['output/Starwake-return.html',18], ['output/白鹿径-星门实测.html',229],
  ['output/Starwake-150.html',18], ['output/Starwake-boarding.html',5],
  ['docs/squadrons-165.html',49], ['docs/overview-166.html',6],
  ['docs/traits-161.html',26], ['output/Starwake-161/traits-161.html',26],
  ['docs/fitting-139.html',2], ['output/Starwake-152.html',21],
  ['docs/circuit-137-replay.html',9], ['output/Starwake-151-3D.html',12]
])
const albums=new Map([
  ['docs/flight-school.html',27], ['output/曙光-星港实景.html',27],
  ['output/星潮-作战实测.html',26], ['output/白鹿径-初次出击.html',18]
])
function publishFrames(name,html,{slides,shared,aliases}){
  if(!galleries.has(name)&&!albums.has(name))return html
  let count=0
  const store=(kind,payload)=>{
    const bytes=Buffer.from(payload,'base64')
    if(bytes.toString('base64')!==payload)throw Error(name+' has malformed image data')
    const id=createHash('sha256').update(bytes).digest('hex')
    const file='frames/'+id+'.'+(kind==='jpeg'?'avif':kind)
    // An identical slide can appear in several exhibits. Queue one
    // conversion per source, independent of the exhibit order.
    count++
    if(kind==='jpeg')slides.set(file,bytes)
    else if(shared.has(file)){
      const url=shared.get(file)
      if(!bytes.equals(readFileSync(path.join(out,url))))throw Error('Mismatched exhibit image '+file)
      aliases.set(file,url)
      return href(url)
    }else put(file,bytes)
    return href(file)
  }
  if(albums.has(name)){
    // Older slide decks kept bare JPEG/PNG bytes in JSON and added the
    // data URL prefix in the click handler. Only rewrite those albums.
    const page=html.replace(/"(\/9j\/|iVBOR)[0-9a-zA-Z+/]{3000,}={0,2}"/g,(quoted,start)=>
      JSON.stringify(store(start==='/9j/'?'jpeg':'png',quoted.slice(1,-1))))
      .replace(/'data:image\/(?:jpeg|png);base64,'\+/g,'')
    if(count!==albums.get(name))throw Error(name+' changed. Inspect its '+count+' slides.')
    return page
  }
  const page=html.replace(/data:image\/(jpeg|webp|png);base64,([0-9a-zA-Z+/]{5000,}={0,2})/g,(_,kind,payload)=>store(kind,payload))
  if(count!==galleries.get(name))throw Error(name+' changed. Check its '+count+' frames before publishing.')
  return page
}
// Every assembled and exploded view in the early fitting simulator has an
// exact counterpart in the component archive. Never infer it from the ID:
// two successive editions can have the same part number but different art.
function componentURLs(html){
  const images=new Map()
  for(const dir of ['modules','drive','resonance'])for(const f of list(source('web/media/'+dir))){
    if(f.endsWith('.webp'))images.set(createHash('sha256').update(readFileSync(f)).digest('hex'),path.relative(project,f))
  }
  let count=0
  const page=html.replace(/"(UklGR[0-9a-zA-Z+/]{3000,}={0,2})"/g,(_,payload)=>{
    const bytes=Buffer.from(payload,'base64')
    const file=images.get(createHash('sha256').update(bytes).digest('hex'))
    if(!file||!readFileSync(source(file)).equals(bytes))throw Error('Fitting photograph missing from archive')
    count++
    return JSON.stringify(href(file))
  })
  const start=page.indexOf('const blobURLs=new Map()')
  const end=page.indexOf('const icon=id=>',start)
  if(count!==208||start<0||end<=start)throw Error('Inspect fitting photograph loader and '+count+' images')
  return page.slice(0,start)+'function picture(id,exploded=false){return images[media[id]][+exploded]}\n'+page.slice(end)
}
// The offline viewers carry their own compressed models, textures,
// scripts and replay data. On Pages fetch just the selected resources.
// Preserve the viewer's original gzip decoder and all bytes it receives.
const yardLoader='Uint8Array.fromBase64?Uint8Array.fromBase64(b):Uint8Array.from(atob(b),s=>s.charCodeAt(0))'
export const embedded=new Map([
  ['output/Starwake-151-3D.html',[18,
    'const str=atob(a), bytes=new Uint8Array(str.length)\n  for(let i=0;i<str.length;i++)bytes[i]=str.charCodeAt(i)',
    'a']],
  ['output/Starwake-152.html',[1,'Uint8Array.from(atob(e),L=>L.charCodeAt(0))','e']],
  ['output/Starwake-153.html',[6,'Uint8Array.from(atob(n.textContent.trim()),r=>r.charCodeAt(0))','n.textContent.trim()']],
  ['docs/circuit-137-replay.html',[14,'Uint8Array.from(atob(base64), (b) => b.charCodeAt(0))','base64']],
  ['output/星潮-星港分级.html',[13,yardLoader,'b']],
  ['output/星潮-星港改型试验.html',[50,yardLoader,'b']],
])
// Inlined at the one existing decoding site in each viewer.
async function readBlock(url){
  const reply=await fetch(url,{mode:'same-origin'})
  if(!reply.ok)throw Error('Missing exhibit data '+reply.status)
  return reply.arrayBuffer()
}
function separateBlocks(name,html){
  if(!embedded.has(name))return html
  const [expected,decoder,key]=embedded.get(name)
  if(html.split(decoder).length!==2)throw Error(name+' changed its archive reader')
  let count=0
  const page=html.replace(/(?<=["\x3e])H4sI[A-Za-z0-9+/]+={0,2}(?=["<])/g,text=>{
    const bytes=Buffer.from(text,'base64')
    if(bytes.toString('base64')!==text)throw Error(name+' has malformed model data')
    // Keep the smaller gzip stream when two encoders packed the same asset.
    const raw=gunzipSync(bytes)
    const file='blocks/'+createHash('sha256').update(raw).digest('hex')+'.swz'
    const dest=target(file)
    const prior=existsSync(dest)&&readFileSync(dest)
    if(prior&&!raw.equals(gunzipSync(prior)))throw Error('Block mismatch '+name)
    if(!prior||bytes.length<prior.length)put(file,bytes)
    count++
    return href(file)
  })
  if(count!==expected)throw Error(name+' changed. Inspect its '+count+' blocks.')
  const read='await ('+readBlock.toString()+')('+key+')'
  // Only the online copy needs same-origin reads. Preserve blob access
  // where the original viewer imports modules from its private bundle.
  return page.replace(decoder,key==='a'?'const bytes='+read:read)
    .replace("connect-src 'none'","connect-src 'self'")
    .replace("connect-src blob:","connect-src 'self' blob:")
    .replace("default-src 'none'; img-src", "default-src 'none'; connect-src 'self'; img-src")
}
function adapt(name,html,images){
  const from=path.dirname(name)
  // Preserve each self-contained exhibit's original event handlers and hashes.
  const icon=embedded.has(name)&&html.includes('<link rel="icon" href="data:image/')?'':`<link rel="icon" href="${href('web/logo.svg')}">`
  const bridge=icon+`<script src="${resource('bridge.js')}" defer></script>`
  // Some archived documents use an implicit head.
  html=html.replace(/<\/title\s*>/i,tag=>tag+bridge)
    .replaceAll("script-src 'unsafe-inline'", "script-src 'self' 'unsafe-inline'")
    .replaceAll('img-src data:', "img-src 'self' data:")
    .replaceAll("img-src 'self' data: 'self'", "img-src 'self' data:")
    .replaceAll("Starwake-155-docking/'+d.name+'.mp4",filmPrefix('Starwake-155-docking')+"'+d.name+'.mp4")
    .replaceAll("Starwake-157/'+clip.key+'.mp4",filmPrefix('Starwake-157')+"'+clip.key+'.mp4")
    .replaceAll('href="./白鹿径.html"', 'href="'+href('')+'"')
    .replaceAll('href="白鹿径.html"', 'href="'+href('')+'"')
    .replaceAll('href="'+href('')+'">白鹿径</a>', 'href="'+href('')+'">手册首页</a>')
    .replace(/((?:\.\.\/)+docs\/)([\w-]+)\.md/g,(_,path,id)=>guide(id))
    .replaceAll('ballistics.html',href('docs/ballistics-160.html'))
  if(name.startsWith('output/Starwake-156-')){
    html=html.replace("url('../Starwake-156-approach/mist.jpg')",`url('${href('output/Starwake-156-approach/mist.jpg')}')`)
     .replace(/url\('(deer01-coast|wavefilm01-emitter)\.jpg'\)/g,(_,img)=>`url('${href('output/Starwake-156/'+img+'.jpg')}')`)
  }
  html=html.replaceAll('../tools/ship/hangar/',external('tools/ship/hangar/'))
    .replaceAll('白鹿径-作战行动.html',href('docs/operations-171/index.html'))
  html=html.replace(/(\bhref=["'])([a-z0-9-]+)\.md(?=[#?"'])/g,(_,q,id)=>q+guide(id))
  html=html.replace(/\b(src|href)=("|')([a-zA-Z0-9./_-]+\.mp4)\2/g,(full,attr,q,file)=>{
    const video=clips[path.join(from,file)]
    if(!video)throw Error('Unknown clip '+file)
    return attr+'='+q+filmURL(video)+q
  })
  // These three viewers assemble the film name after a ship has been selected.
  if(name==='docs/berth-197.html')html=html.replace('data-casting="raw"', 'data-casting="gzip"')
  if(name==='docs/siege-167.html'){
    const root=filmURL(clips['docs/siege-167/XD-11-stroke.mp4']).replace(/[^/]+$/,'')
    const pattern="const base=(row,suffix)=>'siege-167/'+row.code+'-'+suffix"
    if(!html.includes(pattern))throw Error(name+' changed')
    html=html.replace(pattern,`const base=(row,suffix)=>(suffix==='stroke.mp4'?'${root}':'siege-167/')+row.code+'-'+suffix`)
  }
  if(name==='docs/foundry-169.html'||name==='docs/clinic-168.html'){
    const clip=Object.keys(clips).find(k=>k.startsWith(name.slice(0,-5)+'/')&&k.endsWith('stroke.mp4'))
    const root=filmURL(clips[clip]).replace(/[^/]+$/,'')
    const next=html.replace(/film\.src\s*=\s*root\s*\+\s*s\.code\s*\+\s*'-stroke\.mp4'/g,`film.src='${root}'+s.code+'-stroke.mp4'`)
    if(next===html)throw Error(name+' changed')
    html=next
  }
  if(name==='docs/fitting-139.html')html=componentURLs(html)
  return separateBlocks(name,publishFrames(name,html,images))
}
async function picture(key,name,small,slide){
  const bytes=slide||readFileSync(source(key))
  const options=small?{width:620,height:370,fit:'inside'}:{width:2160,height:1920,fit:'inside'}
  const dest=slide?name:figurePath(name), avif=!!slide||dest!==name
  // Keep the three quality levels and full-resolution chroma. Spend
  // extra encoder time on dense maps and aerial views of the works.
  // This keeps their fine lettering and graticules at native resolution.
  const archive=avif&&!slide&&Number(/^docs\/[\w-]+-(\d{3,})\//.exec(key)?.[1])<495
  const quality=slide?65:archive?55:58
  const chart=/(?:^|[-/])(?:atlas|map|globe|chart|orbit|terrain|monuments)(?:[-./0-9_]|$)/.test(key)
  const effort=avif&&!slide&&chart?6:3
  const group=archive?'album':slide?'slide':'avif'
  const preset=avif?`${group}-v1-${quality}-e${effort}-444`:'v3-'+(small?'cover':'figure')
  const sig=createHash('sha256').update(preset).update(bytes).digest('hex')
  const stored=path.join(stage,sig+(avif?'.avif':'.jpg'))
  if(!existsSync(stored)){
    const image=sharp(bytes,{limitInputPixels:80000000})
    if(!slide)image.resize({...options,withoutEnlargement:true})
    // Fine coloured text and in-world ranging marks need full resolution
    // chroma. Encode once from the original, never from a web thumbnail.
    const buf=await (avif?image.avif({quality,effort,chromaSubsampling:'4:4:4'}):
      image.jpeg({quality:small?82:84,mozjpeg:true})).toBuffer()
    writeFileSync(stored,avif||buf.length<bytes.length?buf:bytes)
  }
  publishAsset(stored,dest)
}
// Validate the actual archived bytes, including the gzip stream, before
// exposing any model. Both the desktop and public readers use this codec.
function storeModel(src,dest,transform,raw=readFileSync(source(src))){
  const packed=transform(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length))
  // Smaller DEFLATE blocks follow the transitions between position,
  // normal and index streams. Leave room for full-size combat plates
  // without dropping any viewer geometry or reducing image quality.
  const file=gzipSync(packed,{level:9,memLevel:6})
  const plain=gunzipSync(file)
  const decoded=transform(plain.buffer.slice(plain.byteOffset,plain.byteOffset+plain.length),true)
  if(!raw.equals(Buffer.from(decoded)))throw Error('Model round trip failed '+src)
  put(dest,file)
  return file.length
}
// Keep texture collections out of the handbook unless an exhibit uses them. Match
// literal paths in the finished exhibits, including slide data inside scripts.
// The facility viewer also builds portrait URLs from its catalogue at runtime.
export function galleryImage(name){
  return /^web\/(?:art\/mill|media\/(?:sections|plan|bridge))\/[\w.-]+\.(?:webp|png|jpg|svg)$/.test(name)
}
export function galleryImages(){
  const images=new Set()
  for(const {id} of JSON.parse(get('web/fieldbook.json')))images.add('web/art/mill/'+id+'.webp')
  for(const file of list(out)){
    if(!/\.(?:html|js|json|css|svg)$/.test(file))continue
    const text=readFileSync(file,'utf8')
    for(const [name] of text.matchAll(/\b(?:art\/mill|media\/(?:sections|plan|bridge))\/[\w.-]+\.(?:webp|png|jpg|svg)\b/g)){
      images.add('web/'+name)
    }
  }
  return images
}
// Keep the source files and raw exhibit aliases byte-for-byte.
// For plain PNG screenshots the handbook can use a smaller DEFLATE
// stream. Never strip a colour profile, animation or other ancillary data.
async function packPicture(key){
  const bytes=readFileSync(source(key))
  if(bytes.length<40000)return
  for(let i=8;i<bytes.length;i+=12+bytes.readUInt32BE(i)){
    if(!['IHDR','IDAT','IEND'].includes(bytes.toString('latin1',i+4,i+8)))return
  }
  const image=sharp(bytes)
  const meta=await image.metadata()
  if(meta.depth!=='uchar'||meta.space!=='srgb')return
  const packed=await image.png({compressionLevel:9,adaptiveFiltering:true,palette:false}).toBuffer()
  if(packed.length>=bytes.length)return
  const raw=input=>sharp(input).ensureAlpha().raw().toBuffer()
  if(!(await raw(bytes)).equals(await raw(packed)))throw Error('PNG mismatch '+key)
  put(key,packed)
}

export async function assets(){
  const pending=[],pages=[],slides=new Map(),shared=new Map(),aliases=new Map()
  const pageHTML=(name,html)=>adapt(name,html,{slides,shared,aliases})
  // A legacy exhibit may embed the same plate that the ship viewer already
  // serves. Index only files actually copied into the public tree. Deferring
  // the HTML pass avoids relying on the enumeration order of either archive.
  function publish(key,name=key){
    copy(key,name)
    if(!/^(?:web|docs|output)\/[\w./-]+\.(?:webp|png)$/.test(name))return
    const id=createHash('sha256').update(readFileSync(source(key))).digest('hex')
    const frame='frames/'+id+path.extname(name)
    if(!shared.has(frame))shared.set(frame,name)
  }
  mkdirSync(stage,{recursive:true})
  for(const f of list(source('docs'))){
    const k=path.relative(project,f), ext=path.extname(k)
    if(k.includes('-src/')||k.includes('-template-')||k.includes('/.'))continue
    if(ext==='.html')pages.push([k,k])
    else if(ext==='.jpg')pending.push([k,k,false])
    else if(/\.(?:js|css|json|csv|png|webp|svg|sha256|vtt|txt)$/.test(k))publish(k)
  }
  for(const f of list(source('site/archive'))){
    const sub=path.relative(source('site/archive'),f), name='output/'+sub, key='site/archive/'+sub
    if(name==='output/Starwake-156/cast.js'||name.startsWith('output/Starwake-156/mesh/'))continue
    if(path.extname(name)==='.html')pages.push([key,name])
    else if(path.extname(name)==='.js')put(name,script(name,get(key)))
    else if(path.extname(name)==='.jpg')pending.push([key,name,false])
    else publish(key,name)
  }
  for(const name of displays){
    const k='output/'+name+'.html'
    pages.push([k,k])
  }
  for(const pattern of ['Starwake-151/Chrome-8791','Starwake-153/flight','Starwake-154','Starwake-155']){
    const dir=source('output/'+pattern)
    for(const name of readdirSync(dir)){
      if(!name.endsWith('.jpg'))continue
      if(pattern==='Starwake-153/flight'&&!['03-ferry.jpg','04-orders.jpg'].includes(name))continue
      if(pattern==='Starwake-154'&&name!=='menu.jpg')continue
      if(pattern==='Starwake-155'&&!/^(live|lock|parallel|settings|titan-.+)\.jpg$/.test(name))continue
      const k='output/'+pattern+'/'+name
      pending.push([k,k,false])
    }
  }
  copy('output/Starwake-157-scale.jpg')
  for(const [key,p] of Object.entries(photos))pending.push([p,'covers/'+key+'.jpg',true])
  for(const f of Object.values(clips)){
    const img=f.file.slice(0,-4)+'.jpg'
    copy('site/posters/'+img,'covers/'+img)
  }
  for(const dir of ['web/media','web/art']){
    for(const f of list(source(dir))){
      const name=path.relative(project,f)
      if(/\.(webp|png|jpg|svg)$/.test(name)&&!galleryImage(name))publish(name)
    }
  }
  for(const [key,name] of pages)put(name,pageHTML(name,get(key)))
  put('frames/shared.json',JSON.stringify(Object.fromEntries(aliases)))
  const original=new Set(aliases.values())
  for(const name of shared.values()){
    if(name.startsWith('docs/')&&name.endsWith('.png')&&!original.has(name))await packPicture(name)
  }
  // Only the public model reader and its textures are needed in the orbital gallery.
  for(const f of ['partsweep.js','pressmetal.js','quaymetal.js','casttextures.js',
    'vendor/three.core.js','vendor/three.module.js','vendor/three.LICENSE'])copy('web/'+f)
  // Keep the game's 3D comparison view at a relative URL. The public
  // archive reorders only bytes and restores the exact SWF1 geometry.
  for(const f of ['ship.js','torch.js','keelscale.js','keel.js','battlelight.js','steel.js','modelrequest.js','profilemesh.js',
    'flightgroups.js','flightline.js','flightline.choice.js','flightline.css','flightline.json','flightline.studio.js']) copy('web/'+f)
  const page='web/flightline.html'
  put(page,pageHTML(page,get(page).replace('data-mesh="raw"','data-mesh="gzip"')))
  let bytes=0, models=0
  for(const {model} of JSON.parse(get('web/flightline.json')).ships){
    const base='web/media/hulls/'+model
    bytes+=storeModel(base+'.bin',base+'.swh',rearrange)
    models++
  }
  for (const f of ['fieldbook.js','fieldbook.studio.js','fieldbook.signal.js','fieldbook.beacon.js','fieldbook.court.js','fieldbook.css','fieldbook.json','fieldmetal.js','fieldtypes.js'])copy('web/'+f)
  // One material path for the in-flight models and both inspection rooms.
  for(const f of ['castfinish.js','orbitfinish.js','surfacestock.js',
    'media/yards/shielding.webp','media/yards/belly.webp','media/yards/quarters.webp'])copy('web/'+f)
  const decks='web/fieldbook.html'
  put(decks,pageHTML(decks,get(decks).replace('data-mesh="raw"','data-mesh="gzip"')))
  for(const {id} of JSON.parse(get('web/fieldbook.json'))){
    const base='web/art/mill/'+id
    bytes+=storeModel(base+'.bin',base+'.swd',castingArchive)
    models++
  }
  for(let id=5332;id<=5345;id++){
    bytes+=storeModel('web/art/mill/'+id+'.bin','docs/ramparts-197/'+id+'.swd',castingArchive)
    models++
  }
  castingViewer()
  console.log('Verified',models,'lossless 3D archives,',bytes,'bytes')
  for(const f of ['web/logo.svg','tools/ship/Courier.png'])copy(f)
  for(const f of ['theme.css','reader.js','bridge.js'])copy('site/'+f,f)
  for(const [name,bytes] of slides)pending.push([null,name,false,bytes])
  let next=0
  const jobs=async()=>{while(next<pending.length){const i=next++;await picture(...pending[i]);if((i+1)%300===0)console.log('Figures',i+1,'/',pending.length)}}
  await Promise.all(Array.from({length:4},jobs))
  console.log('Figures',pending.length,'· webp, application assets and film covers copied')
}
