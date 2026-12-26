import {existsSync,readFileSync,lstatSync,mkdirSync,rmSync,readdirSync,statSync} from 'node:fs'
import {posix as path} from 'node:path'
import assert from 'node:assert/strict'
import {archives,articles,chapters,sections,exhibits,rootURL} from './catalog.mjs'
import {out,href,guide,source,movie,filmURL,clips,text,edition,revision} from './paths.mjs'
import {assets,put,list,copy,galleryImages} from './assets.mjs'
import {landing,library,atlas,chapter,player,reel,markdown,movieData,missing} from './render.mjs'

const marker=path.join(out,'.managed')
const fast=process.argv.includes('--pages-only')
if(existsSync(out)){
  assert(!lstatSync(out).isSymbolicLink()&&existsSync(marker)&&readFileSync(marker,'utf8')==='starwake-library\n','Refusing to replace an unrelated _site directory')
  if(!fast)rmSync(out,{recursive:true})
}
mkdirSync(out,{recursive:true})
put('.managed','starwake-library\n')
put('.nojekyll','')
for(const name of readdirSync(source('docs')).filter(x=>x.endsWith('.md'))){
  assert(articles.has('docs/'+name),'Add docs/'+name+' to site/catalog.mjs')
}
assert.equal(articles.size,Object.keys(chapters).length)
if(!fast)await assets()
else for(const file of ['theme.css','bridge.js','reader.js'])copy('site/'+file,file)

const films=movieData()
const links=new Map()
const index=[]
const search=(url,title,label,body,category='手册')=>index.push([url,title,label,body.replace(/\s+/g,' ').trim(),category])
const addresses=[]
function page(route,html){
  put(route+'index.html',html)
  addresses.push(rootURL+route)
}
page('',landing(films))
page('library/',library())
page('atlas/',atlas())
page('films/',reel(films))
for(const [path,info] of articles){
  const record=markdown(path,info)
  for(const target of record.films){
    if(!links.has(target))links.set(target,[])
    links.get(target).push(info)
  }
  page('read/'+info.key+'/',chapter(path,info,record,films))
  const url=guide(info.key)
  const group=sections.find(x=>x.key===info.category)?.name||'版本'
  search(url,info.name,group,info.deck+' '+info.key+' '+(info.original||''))
  for(const s of record.records) {
    if(!s.hash&&!s.text.length)continue
    search(url+s.hash,s.hash?s.name:info.name,info.name,s.text.join(' '))
  }
}
for(const [url,title,topic,subtitle]of exhibits)search(href(url),title,topic,subtitle,'图鉴')
for(const [url,type,title,id] of archives)search(href(url),title,type,chapters[id].name,'图册')
for(const film of films){
  const route='films/'+film.file.slice(0,-4)+'/'
  const body=player(film,films,links)
  page(route,body)
  search(movie(film),film.title,film.family,film.source,'影像')
}
put('search.json',JSON.stringify(index))
put('404.html',missing())
put('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+addresses.map(url=>'<url><loc>'+text(url)+'</loc></url>').join('\n')+'\n</urlset>')
put('library.json',JSON.stringify({edition,articles:articles.size-1,films:films.length,exhibits:exhibits.length,archives:archives.length,revision}))
// Include literal references from the chapter pages as well as the exhibits.
if(!fast)for(const name of galleryImages())copy(name)
const files=list(out)
console.log('Starwake',edition,'·',addresses.length,'pages +',exhibits.length,'exhibits,',index.length,'search rows,',files.length,'files,',Math.round(files.reduce((n,f)=>n+statSync(f).size,0)/1e6),'MB')
