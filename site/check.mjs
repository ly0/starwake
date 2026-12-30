import {parse} from 'parse5'
import sharp from 'sharp'
import MarkdownIt from 'markdown-it'
import {readFileSync,statSync,lstatSync} from 'node:fs'
import {relative,extname,join,dirname} from 'node:path'
import {execFileSync} from 'node:child_process'
import {out,home,href,project,source,clips,filmURL,edition,guide,resource,figurePath,guidePicture} from './paths.mjs'
import {castingArchive} from '../web/profilemesh.js'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {list,galleryImage,galleryImages,embedded} from './assets.mjs'
import {archives,articles,exhibits,rootURL,repo} from './catalog.mjs'
import assert from 'node:assert/strict'

const files=new Map(list(out).map(f=>[relative(out,f),statSync(f).size]))
// A film can expose both links yet ship without the controls for switching sources.
const readerCode=readFileSync(join(out,'reader.js'),'utf8')
const playerStyle=readFileSync(join(out,'theme.css'),'utf8')
assert.match(readerCode,/quality\.hidden\s*=\s*false/,'Enable the quality picker in the published player')
assert.match(playerStyle,/\.film-quality\s+button\[aria-pressed=true\]/,'Highlight the current film quality')

const siteSize=[...files.values()].reduce((sum,n)=>sum+n)
assert(siteSize<980000000,'The Pages artifact is approaching the 1 GB limit')
// A missing relative import silently sends the 3D viewers to their
// illustration fallback. Check both static imports and lazy studios.
for(const name of files.keys()){
  if(!/^web\/[^/]+\.js$/.test(name))continue
  const js=readFileSync(join(out,name),'utf8')
  for(const [,file] of js.matchAll(/\b(?:from\s*|import\s*(?:\(\s*)?)['"](\.\.?\/[^'"]+)['"]/g)){
    assert(files.has(join(dirname(name),file)),name+' imports '+file)
  }
}
// Check each online resource against its offline counterpart in order.
// A count alone cannot detect swapping the detailed and distant meshes.
const referenced=new Set()
let uses=0
for(const [name,[count]] of embedded){
  const key=name.replace(/^output\/Starwake-/, 'site/archive/Starwake-')
  const original=readFileSync(source(key),'utf8')
  const html=readFileSync(join(out,name),'utf8')
  const before=[...original.matchAll(/(?:^|[">])(H4sI[A-Za-z0-9+/]+={0,2})["<]/gm)]
  const after=[...html.matchAll(/(blocks\/[a-f0-9]{64}\.swz)/g)]
  assert.equal(before.length,count,name)
  assert.equal(after.length,count,name)
  assert(!html.includes('atob('),name)
  for(const [i,match] of after.entries()){
    const file=match[1]
    assert.equal(html.slice(match.index-home.length,match.index),home,name)
    const data=gunzipSync(readFileSync(join(out,file)))
    assert.equal(file,'blocks/'+createHash('sha256').update(data).digest('hex')+'.swz')
    assert(data.equals(gunzipSync(Buffer.from(before[i][1],'base64'))),name+' block '+i)
    referenced.add(file)
    uses++
  }
}
assert.deepEqual(new Set([...files.keys()].filter(k=>k.startsWith('blocks/'))),referenced)
console.log({uses,blocks:referenced.size})
const portraits=galleryImages()
assert.deepEqual(new Set([...files.keys()].filter(galleryImage)),portraits)
for(const name of portraits){
  assert(readFileSync(source(name)).equals(readFileSync(join(out,name))),name)
}
const errors=[]
const ids=new Map()
const anchors=[]
const clipsSeen=new Set()
const recorded=new Set(Object.values(clips).map(f=>filmURL(f)))
for(const clip of Object.values(clips)){
  const master=clip.master
  if(!master)continue
  assert(master.w===clip.w*2&&master.h===clip.h*2&&master.duration===clip.duration)
  assert(master.bytes>clip.bytes&&/^[0-9a-f]{64}$/.test(master.sha256)&&master.sha256!==clip.sha256)
  assert(!recorded.has(filmURL(master)))
  recorded.add(filmURL(master))
}
let links=0,pages=0,local=0
const tracked=new Set(execFileSync('git',['ls-files','-z'],{cwd:project,encoding:'utf8',maxBuffer:8*1024*1024}).split('\0'))
// Each loose or chapter figure has exactly one web representation. Keep the original
// JPEG name for static exhibits that build their own links at runtime.
const slides=[...files.keys()].filter(k=>/^frames\/[0-9a-f]{64}\.avif$/.test(k))
assert.equal(slides.length,187)
const shared=JSON.parse(readFileSync(join(out,'frames/shared.json'),'utf8'))
assert(Object.keys(shared).length>=68,'Legacy images were duplicated')
for(const [key,name] of Object.entries(shared)){
  assert.match(name,/^(?:web|docs|output)\/[\w./-]+\.(?:webp|png)$/)
  assert(files.has(name)&&!files.has(key),key)
  const id=createHash('sha256').update(readFileSync(join(out,name))).digest('hex')
  assert.equal(key,'frames/'+id+extname(name))
}
for(const k of slides){
  assert(!files.has(k.slice(0,-4)+'jpg'),k)
  assert.equal(readFileSync(join(out,k)).toString('ascii',4,12),'ftypavif',k)
}
// Ensure the selection used in the browser decodes to the complete
// original packet, including the older model bearing the same ID.
const viewer=readFileSync(join(out,'output/Starwake-156/cast.js'),'utf8')
const table=JSON.parse(/const castFiles=(\{[^;]+\});/.exec(viewer)[1])
const packets=[...tracked].filter(k=>/^site\/archive\/Starwake-156\/mesh\/\d+\.js$/.test(k))
assert.equal(packets.length,31)
assert.equal(Object.keys(table).length,packets.length)
assert(!viewer.includes('window.castingPacket='))
for(const key of packets){
  const [,id,payload]=/^castingPacket\((\d+),"([^"]+)"\);/.exec(readFileSync(source(key),'utf8'))
  assert(!files.has('output/Starwake-156/mesh/'+id+'.js'))
  const asset=table[id].slice(home.length)
  assert.equal(table[id],href(asset))
  assert(asset==='output/Starwake-156/mesh/'+id+'.swd'||referenced.has(asset),key)
  const packed=gunzipSync(readFileSync(join(out,asset)))
  const model=asset.endsWith('.swd')?Buffer.from(castingArchive(Uint8Array.from(packed).buffer,true)):packed
  assert(model.equals(gunzipSync(Buffer.from(payload,'base64'))),key)
}
const formats={jpeg:0,avif:0}
for(const key of tracked){
  if(!/^docs\/[\w-]+\.jpg$/.test(key)&&!guidePicture(key))continue
  const dest=figurePath(key)
  assert(files.has(dest),dest)
  const file=readFileSync(join(out,dest))
  if(dest===key){
    assert.equal(file.readUInt16BE(0),0xffd8,dest)
    formats.jpeg++
  }else{
    assert(!files.has(key),key)
    assert.equal(file.toString('ascii',4,12),'ftypavif',dest)
    // Keep small labels at source resolution and preserve aspect ratio
    // for wider captures, even as the web compression preset changes.
    const [raw,web]=await Promise.all([sharp(source(key)).metadata(),sharp(file).metadata()])
    const scale=Math.min(1,2160/raw.width,1920/raw.height)
    assert.equal(web.compression,'av1',dest)
    assert.equal(web.width,Math.round(raw.width*scale),dest)
    assert.equal(web.height,Math.round(raw.height*scale),dest)
    formats.avif++
  }
}
assert.equal(figurePath('docs/rangeport-333/bay.jpg'),'docs/rangeport-333/bay.avif')
assert.equal(figurePath('docs/field-145/plates/back.jpg'),'docs/field-145/plates/back.jpg')
console.log('Guide illustrations',formats)
for(const key of ['docs/helm-140-pair.jpg','docs/market-142-berth.jpg'])assert(files.has(key),key)
// A successful Pages build can mask broken links in the repository's Markdown.
const markdown=new MarkdownIt()
const directories=new Set()
for(const file of tracked)for(let dir=dirname(file);dir!=='.';dir=dirname(dir))directories.add(dir)
let repositoryLinks=0
for(const file of articles.keys()){
  const tokens=markdown.parse(readFileSync(source(file),'utf8'),{})
  for(const node of tokens.flatMap(t=>t.children||[])){
    const url=node.attrGet('href')||node.attrGet('src')
    if(!url||/^(?:https?:|mailto:|#)/.test(url))continue
    const key=join(dirname(file),decodeURIComponent(url.split(/[?#]/,1)[0])).replace(/\/$/,'')
    repositoryLinks++
    if(!tracked.has(key)&&!directories.has(key))errors.push([file,'missing in Git',key])
  }
}
function check(base,url,anchor){
  if(!url||url==='#'||url.startsWith('data:'))return
  links++
  let ref
  try{ref=new URL(url,rootURL+base)}
  catch{return errors.push([base,'invalid URL',url.slice(0,180)])}
  if(ref.username||ref.password||['javascript:','file:'].includes(ref.protocol)){
    errors.push([base,'unsafe URL',url.slice(0,108)]);return
  }
  if(['localhost','127.0.0.1'].includes(ref.hostname)){
    local++
    if(!anchor||!['8793','8791','8787'].includes(ref.port)||ref.searchParams.has('pilots')&&ref.searchParams.get('pilots')!=='1')errors.push([base,'unexpected local URL'])
    return
  }
  if(ref.href.startsWith(repo+'/releases/download/')){
    if(!recorded.has(ref.href))errors.push([base,'release',ref.href])
    clipsSeen.add(ref.href)
  }
  if(ref.href.startsWith(repo+'/blob/main/')){
    const path=decodeURIComponent(ref.pathname.split('/blob/main/')[1])
    if(!tracked.has(path)&&!path.startsWith('site/'))errors.push([base,'untracked reference',path])
  }
  if(ref.origin!==new URL(rootURL).origin)return
  if(!ref.pathname.startsWith(home))return errors.push([base,'bad prefix',ref.pathname])
  let key=decodeURIComponent(ref.pathname.slice(home.length))
  if(!key||key.endsWith('/'))key+='index.html'
  if(!files.has(key))errors.push([base,'missing',key.slice(0,173)])
  if(ref.hash.length>1&&(/^(?:read\/|library\/|films\/|atlas\/|index\.html)/).test(key))anchors.push([base,key,decodeURIComponent(ref.hash.substring(1))])
}
const cssLinks=(file,css)=>{for(const [,v]of css.matchAll(/url\(['"]?([^'")\s]+)['"]?\)/gi))check(file,v,false)}
function review(file){
  const raw=readFileSync(join(out,file),'utf8')
  if(/\/Users\/[a-z0-9]|\/var\/folders\/|[?&]pilots=u[0-9a-f]{14,}|[?&](?:access_token|sessionToken)=|-----BEGIN (?:RSA |OPENSSH )?PRIVATE KEY-----/i.test(raw))errors.push([file,'sensitive metadata'])
  if(file.endsWith('.css'))cssLinks(file,raw)
  if(!file.endsWith('.html'))return
  pages++
  const seen=new Set()
  ids.set(file,seen)
  const stack=[parse(raw.replace(/data:(?:image|audio|video|font)\/[^\s"']+;base64,[+\/=0-9a-zA-Z]+/g,'data:asset'))]
  let title=false,visible=false,bridge=0,controls=0
  const jumps=[],flights=[]
  while(stack.length){
    const node=stack.pop()
    if(node.tagName==='title')title=true
    if(node.tagName==='main')visible=true
    if(node.childNodes)stack.push(...node.childNodes)
    if(!node.attrs)continue
    if(node.tagName==='script'&&node.attrs.some(a=>a.name==='src'&&a.value===resource('bridge.js')))bridge++
    if(node.tagName==='button'&&node.attrs.some(a=>a.name==='class'&&a.value==='poster-play'))controls++
    for(const {name,value}of node.attrs){
      if(name==='data-jump')jumps.push(Number(value))
      if(name==='data-takeoff'){
        const to=node.attrs.find(a=>a.name==='href')?.value
        if(node.tagName!=='a'||!to?.startsWith('http://127.0.0.1:8793/?yard='))errors.push([file,'missing exercise',value])
        flights.push(Number(value))
      }
      if(name==='id'){
        if(seen.has(value))errors.push([file,'duplicate id',value])
        seen.add(value)
      }else if(['href','src','poster'].includes(name))check(file,value,node.tagName==='a')
      else if(name==='style')cssLinks(file,value)
    }
  }
  if(file==='films/armada-5136-volley/index.html'){
    assert.deepEqual(jumps.reverse(),[0,8.867,19.85,48.65,75.783,79.783],'Volley and gallery chapter timings')
  }
  if(file==='films/starwake-514-score/index.html'){
    assert.deepEqual(jumps.reverse(),[0.0,20.0,61.8,105.0,121.1,217.85],'Soundtrack chapter timings')
  }
  if(file==='films/armada-5128-pursuit/index.html'){
    assert.deepEqual(jumps.reverse(),[0,8,15.5,42,62,79],'Cruiser flight chapter timings')
  }
  if(file==='films/armada-5124-bridge/index.html'){
    assert.deepEqual(jumps.reverse(),[0,3.2,11.2,19.2,25.9,34.3],'Bridge film chapter timings')
  }
  if(file==='films/armada-5122-watch-4k/index.html'){
    assert.deepEqual(jumps.reverse(),[0,7.234,20.084,31.284,46.784,60.884,82.784,91.184,105.384,111.484,115.884],'4K battle chapter timings')
  }
  if(file==='films/armada-512/index.html'){
    assert.deepEqual(jumps.reverse(),[0,6.888,19.738,30.937,46.437,84.335],'Battle chapter timings')
  }
  if(file==='films/monuments-511/index.html'){
    const starts=[0,5,12,21,29,38,45,53,60,68,75,83,90,100,107,118,126,133,141,151]
    assert.deepEqual(flights.reverse(),starts,'One local exercise per scene')
    assert.deepEqual(jumps.reverse(),[0,29,53,75,100,126,...starts],'Biome and scene timings')
  }
  if(!title)errors.push([file,'title'])
  if(bridge!==1)errors.push([file,'local server dialog',bridge])
  if(/^films\/[^/]+\/index\.html$/.test(file)&&controls!==1)errors.push([file,'play button',controls])
  if(file.startsWith('read/')&&!visible)errors.push([file,'main'])
}
for(const name of files.keys())if(/\.(html|js|css|json|txt|csv)$/.test(name))review(name)
for(const [file,x]of articles)assert(files.has('read/'+x.key+'/index.html'),file)
for(const [url] of [...exhibits,...archives])assert(files.has(url),url)
const search=JSON.parse(readFileSync(join(out,'search.json')))
for(const [key]of search)check('search.json',key,true)
const timing=new Map(Object.values(clips).map(x=>['films/'+x.file.slice(0,-4)+'/index.html',x.duration]))
for(const [base,file,hash] of anchors){
  if(/^t=\d+(?:\.\d+)?$/.test(hash)&&timing.has(file)&&Number(hash.slice(2))<timing.get(file))continue
  if(!ids.get(file)?.has(hash))errors.push([base,'section',file+'#'+hash])
}
assert.equal(clipsSeen.size,recorded.size)
console.log({edition,pages,files:files.size,siteSize,links,repositoryLinks,sections:anchors.length,local,search:search.length,clips:Object.keys(clips).length,recordings:clipsSeen.size,issues:errors.length})
if(errors.length){
  const unique=new Map(errors.map(e=>[JSON.stringify(e),e]))
  for(const e of [...unique.values()].slice(0,80))console.error(e.join('  '))
  process.exitCode=1
}
