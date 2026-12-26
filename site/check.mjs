import {parse} from 'parse5'
import MarkdownIt from 'markdown-it'
import {readFileSync,statSync,lstatSync} from 'node:fs'
import {relative,extname,join,dirname} from 'node:path'
import {execFileSync} from 'node:child_process'
import {out,home,href,project,source,clips,filmURL,edition,guide,resource,figurePath,guidePicture} from './paths.mjs'
import {list,galleryImage,galleryImages} from './assets.mjs'
import {archives,articles,exhibits,rootURL,repo} from './catalog.mjs'
import assert from 'node:assert/strict'

const files=new Map(list(out).map(f=>[relative(out,f),statSync(f).size]))
const siteSize=[...files.values()].reduce((sum,n)=>sum+n)
assert(siteSize<980000000,'The Pages artifact is approaching the 1 GB limit')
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
let links=0,pages=0,local=0
const tracked=new Set(execFileSync('git',['ls-files','-z'],{cwd:project,encoding:'utf8',maxBuffer:8*1024*1024}).split('\0'))
// Each loose or chapter figure has exactly one web representation. Keep the original
// JPEG name for static exhibits that build their own links at runtime.
const slides=[...files.keys()].filter(k=>/^frames\/[0-9a-f]{64}\.avif$/.test(k))
assert.equal(slides.length,187)
for(const k of slides){
  assert(!files.has(k.slice(0,-4)+'jpg'),k)
  assert.equal(readFileSync(join(out,k)).toString('ascii',4,12),'ftypavif',k)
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
  while(stack.length){
    const node=stack.pop()
    if(node.tagName==='title')title=true
    if(node.tagName==='main')visible=true
    if(node.childNodes)stack.push(...node.childNodes)
    if(!node.attrs)continue
    if(node.tagName==='script'&&node.attrs.some(a=>a.name==='src'&&a.value===resource('bridge.js')))bridge++
    if(node.tagName==='button'&&node.attrs.some(a=>a.name==='class'&&a.value==='poster-play'))controls++
    for(const {name,value}of node.attrs){
      if(name==='id'){
        if(seen.has(value))errors.push([file,'duplicate id',value])
        seen.add(value)
      }else if(['href','src','poster'].includes(name))check(file,value,node.tagName==='a')
      else if(name==='style')cssLinks(file,value)
    }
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
console.log({edition,pages,files:files.size,siteSize,links,repositoryLinks,sections:anchors.length,local,search:search.length,clips:clipsSeen.size,issues:errors.length})
if(errors.length){
  const unique=new Map(errors.map(e=>[JSON.stringify(e),e]))
  for(const e of [...unique.values()].slice(0,80))console.error(e.join('  '))
  process.exitCode=1
}
