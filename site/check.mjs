import {parse} from 'parse5'
import {readFileSync,statSync,lstatSync} from 'node:fs'
import {relative,extname,join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {out,home,href,project,source,clips,filmURL,edition,guide,resource} from './paths.mjs'
import {list} from './assets.mjs'
import {archives,articles,exhibits,rootURL,repo} from './catalog.mjs'
import assert from 'node:assert/strict'

const files=new Map(list(out).map(f=>[relative(out,f),statSync(f).size]))
const siteSize=[...files.values()].reduce((sum,n)=>sum+n)
assert(siteSize<980000000,'The Pages artifact is approaching the 1 GB limit')
const errors=[]
const ids=new Map()
const anchors=[]
const clipsSeen=new Set()
const recorded=new Set(Object.values(clips).map(f=>filmURL(f)))
let links=0,pages=0,local=0
const tracked=new Set(execFileSync('git',['ls-files','-z'],{cwd:project,encoding:'utf8',maxBuffer:8*1024*1024}).split('\0'))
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
console.log({edition,pages,files:files.size,siteSize,links,sections:anchors.length,local,search:search.length,clips:clipsSeen.size,issues:errors.length})
if(errors.length){
  const unique=new Map(errors.map(e=>[JSON.stringify(e),e]))
  for(const e of [...unique.values()].slice(0,80))console.error(e.join('  '))
  process.exitCode=1
}
