import MarkdownIt from 'markdown-it'
import {archives,chapters,entries,exhibits,rootURL,repo,sections} from './catalog.mjs'
import {source,out,get,href,resource,guide,movie,filmURL,slug,thumb,time,cover,clips,resolveLink,text as h,edition,external} from './paths.mjs'

const md=new MarkdownIt({html:false,typographer:false,linkify:false})
const anchor=(path,body,cls='')=>`<a${cls?` class="${cls}"`:''} href="${h(path)}">${body}</a>`
const count=x=>String(x).padStart(2,'0')
const icon=(id,cls='')=>`<svg class="${cls?'ico '+cls:'ico'}" aria-hidden="true"><use href="#i-${id}"/></svg>`
const arrows=icon('arrow')
const logo=`<img src="${href('web/logo.svg')}" width="33" height="30" alt=""><span>星潮 <b>STARWAKE</b></span>`
export const group=id=>sections.find(s=>s.key===id)||{name:'版本记录',entries:[chapters.changes]}
export const routes=[['首页',''],['航行手册','library/'],['互动图鉴','atlas/'],['实飞影像','films/'],['版本记录','read/changes/']]
// Share the menu and search controls on every page. Include the other
// symbols only on pages that use them, leaving room for 3D assets.
const paths={
  search:'<circle cx="10.5" cy="10.5" r="7.25"/><path d="m16 16 5 5"/>',
  arrow:'<path d="M3 12h17m-7-7 7 7-7 7"/>',
  up:'<path d="M5 19 19 5M6 5h13v13"/>',
  play:'<path fill="currentColor" d="M6 4 20 12 6 20Z"/>',
  cross:'<path d="M5 5 19 19M5 19 19 5"/>',
  trail:'<path d="m8 5 7 7-7 7"/>',
  menu:'<path d="M2 6h20M2 12h20M2 18h20"/>',
  link:'<path d="m9 15 6-6m-3-2 3-3a4 4 0 0 1 6 6l-3 3m-12-2-3 3a4 4 0 0 0 6 6l3-3"/>',
  guide:'<path d="M12 6v15C8 18 4 18 2 18V3q6 0 10 3 4-3 10-3v15c-2 0-6 0-10 3Z"/>',
  check:'<path d="m4 13 5 5L20 6"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 3"/>'
}
function icons(content){
  const fixed=['search','menu','cross','up']
  const symbols=Object.keys(paths).filter(id=>fixed.includes(id)||content.includes('#i-'+id+'"'))
  // Inline HTML enters the SVG namespace here. Symbols can sit directly
  // under the hidden SVG, without a second container on every page.
  return `<svg class="defs" aria-hidden="true">${symbols.map(id=>
    `<symbol id="i-${id}" viewBox="0 0 24 24">${paths[id]}</symbol>`
  ).join('')}</svg>`
}
export function shell({title,route='',summary,content,section=0,mode='',image='web/media/regatta.webp'}){
  const description=summary||'星潮中文航行手册。查阅作战行动、星图、配装、制造、舰队与星港，观看游戏实录。'
  const url=rootURL+route
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#070e17"><meta name="color-scheme" content="dark">
<title>${h(title)} · 星潮 STARWAKE</title>
<meta name="description" content="${h(description)}"><link rel="canonical" href="${h(url)}">
<meta property="og:title" content="${h(title)} · 星潮"><meta property="og:type" content="${mode==='reading'?'article':'website'}">
<meta property="og:description" content="${h(description)}"><meta property="og:image" content="${rootURL+image}"><meta property="og:url" content="${h(url)}">
<link rel="icon" type="image/svg+xml" href="${href('web/logo.svg')}">
<link rel="stylesheet" href="${resource('theme.css')}">
<script src="${resource('reader.js')}" defer></script>
<script src="${resource('bridge.js')}" defer></script></head>
<body class="${mode}">${icons(content)}<a href="#main" class="skip">跳到正文</a>
<header class="top"><div class="wrap top-row">
${anchor(href(''),logo,'brand')}
<nav id="nav" aria-label="站点目录">${routes.map(([name,key],i)=>`<a${section===i?' aria-current="page"':''} href="${href(key)}">${name}</a>`).join('')}</nav>
<div class="header-tools"><button id="find" class="find" aria-label="搜索手册">${icon('search')}<span>搜索手册</span><kbd>/</kbd></button>
<a class="github" href="${repo}" target="_blank" rel="noopener">GitHub ${icon('up')}</a>
<button id="menu" aria-controls="nav" aria-label="菜单" aria-expanded="false">${icon('menu')}</button></div></div>
<div id="progress"></div></header>
<main id="main">${content}</main>
<footer class="foot"><div class="wrap"><div>${anchor(href(''),logo,'brand')}<span>中文航行手册　/　v${edition}</span></div>
<nav>${anchor(guide('welcome'),'启动指南')}${anchor(guide('changes'),'版本记录')}${anchor(repo,'GitHub '+icon('up'))}${anchor('#main','回到顶部 ↑')}</nav>
</div></footer>
<dialog id="finder" aria-label="搜索手册"><form method="dialog"><label for="query">${icon('search')}</label>
<input id="query" type="search" aria-label="搜索内容" placeholder="搜索舰型、操作或关键词" autocomplete="off" spellcheck="false">
<button aria-label="关闭搜索">${icon('cross')}</button></form><p id="search-hint" aria-live="polite"></p>
<div id="results"></div><div class="search-note">↑ ↓ 选择　　回车打开　　Esc 关闭</div></dialog>
<dialog id="lightbox" aria-label="实机截图"><form method="dialog"><button aria-label="关闭大图">${icon('cross')}</button></form><img alt=""><div></div></dialog>
<div id="snack" role="status"></div></body></html>`
}

function formatHeading(t){return t.children?.map(x=>x.type==='softbreak'?' ':x.content).join('').trim()||t.content}
function customBlock(tokens,i,options,env,self){
  const t=tokens[i]
  let out=self.renderToken(tokens,i,options)
  if(t.type==='table_open')out='<div class="table-scroll" tabindex="0" role="region" aria-label="横向滚动表格">'+out
  if(t.type==='table_close')out+='</div>'
  if(t.type==='heading_close'&&t.meta?.anchor)out=`<a class="anchor" href="#${h(t.meta.anchor)}" aria-label="本节链接">${icon('link')}</a>`+out
  return out
}
for(const key of ['table_open','table_close','heading_close'])md.renderer.rules[key]=customBlock
const originalFence=md.renderer.rules.fence
md.renderer.rules.fence=(tokens,i,opts,env,self)=>`<div class="code"><button data-copy-code>复制</button>${originalFence(tokens,i,opts,env,self)}</div>`
export function markdown(origin,info){
  const raw=get(origin)
  const env={},tokens=md.parse(raw,env),toc=[],used=new Set(),records=[],images=new Set()
  const allClips=new Set()
  let initial=true,section={name:info.name,hash:'',text:[]}
  records.push(section)
  for (let i=0;i<tokens.length;i++){
    const t=tokens[i]
    if(t.type==='heading_open'){
      const name=formatHeading(tokens[i+1])
      if(t.tag==='h1'&&initial){
        initial=false
        info.original=name
        tokens.splice(i,3);i--
        continue
      }
      const base=slug(name)||'chapter'
      let id=base,number=0
      while(used.has(id))id=base+'-'+(++number)
      used.add(id)
      t.attrSet('id',id);tokens[i+2].meta={anchor:id}
      if(['h1','h2','h3'].includes(t.tag)){
        toc.push({id,name,sub:t.tag==='h3'})
        section={name,hash:'#'+id,text:[]};records.push(section)
      }
    }
    if(t.type!=='inline')continue
    for(const x of t.children){
      if(['text','code_inline','image'].includes(x.type)&&x.content.trim())section.text.push(x.content)
      if(!['link_open','image'].includes(x.type))continue
      const image=x.type==='image'
      const key=image?'src':'href'
      const route=resolveLink(origin,x.attrGet(key))
      x.attrSet(key,route.url)
      if(image){
        x.attrSet('loading','lazy');x.attrSet('decoding','async')
        x.attrSet('tabindex','0');x.attrSet('role','button')
        x.attrSet('aria-label','放大查看 '+x.content)
        images.add(route.url)
      }else if(route.kind){
        x.attrSet('data-kind',route.kind)
        if(route.kind==='film')allClips.add(route.url.split('#')[0])
        if(route.kind==='web'||route.kind==='source'||route.kind==='model'){
          x.attrSet('rel','noopener noreferrer');x.attrSet('target','_blank')
        }
        if(route.kind==='photo')images.add(route.url)
        if(route.kind==='alternative')x.attrSet('title','历史导出的配套图文')
        if(route.kind==='local')x.attrSet('title','需要启动本机服务')
      }
    }
  }
  const render=md.renderer.render(tokens,md.options,env)
  return {toc,records,render,images:[...images],films:[...allClips],words:raw.replace(/\]\(.*?\)/g,']').replace(/```.*?```/gs,'').length}
}
export function poster(v,high=false){
  return `<a class="film-card" data-filter="${h([v.title,v.file,v.family].join(' '))}" href="${movie(v)}"><div class="thumb"><img loading="${high?'eager':'lazy'}" src="${thumb(v.file.slice(0,-4))}" alt="" width="600" height="338">${icon('play','play')}<time>${time(v.duration)}</time></div>
  <span>${h(v.family)} · ${v.h}p</span><h3>${h(v.title)}</h3></a>`
}
export function exhibit(x){
  const [url,title,genre,deck,id,key]=x
  return `<div class="feature" data-filter="${h(title+genre+deck)}"><a class="feature-img" href="${href(url)}"><img src="${cover(key)}" width="600" height="338" loading="lazy" alt="${title}"><b>${icon('up')}</b></a><div class="feature-body"><span>${genre}</span><h3>${anchor(href(url),title)}</h3><p>${deck}</p>${anchor(guide(id),'阅读手册 '+arrows,'trail')}</div></div>`
}
function row(item,n,here=''){
  return `<a href="${guide(item.key)}"${item.key===here?' aria-current="true"':''}><span>${count(n+1)}</span>${h(item.name)}</a>`
}
function back(item,scope){
  const at=scope.entries.indexOf(item)
  const nav=[scope.entries[at-1],scope.entries[at+1]]
  return `<nav class="further" aria-label="相邻章节">${nav.map((a,i)=>a?anchor(guide(a.key),`<small>${i?'下一章 →':'← 上一章'}</small>${h(a.name)}`):anchor(href('library/#'+scope.key),`<small>${i?'查看目录':'返回目录'}</small>${scope.name}`)).join('')}</nav>`
}
export function chapter(origin,item,docs,films){
  const {render,toc,images,words}=docs
  const changelog=item.key==='changes'
  const groupInfo=group(item.category)
  const navigation=changelog?sections.map((c,i)=>anchor(href('library/#'+c.key),`<span>${count(i+1)}</span>${c.name}`)).join(''):groupInfo.entries.map((c,i)=>row(c,i,item.key)).join('')
  const alternate=item.original?.replace(/^星潮(?:\s*0\.\d+(?:\.\d+)?)?[\s·]*/,'')
  const prev=alternate&&alternate!==item.name?alternate:''
  const numbered=toc.filter(t=>!t.sub)
  const related=exhibits.filter(x=>x[4]===item.key)
  const extras=archives.filter(x=>x[3]===item.key)
  const tocs=(numbered.length&&toc.length>18?numbered:toc)
  const links=tocs.map(t=>`<a href="#${h(t.id)}"${t.sub?' class="sub"':''}>${h(t.name)}</a>`).join('')
  const details=`<details class="narrow-toc"><summary>本页目录</summary>${links}</details>`
  const part=changelog?'版本记录':groupInfo.name
  const pinned=origin.startsWith('site/')?undefined:item.original?.match(/0\.\d{2,3}(?:\.\d+)?/)?.[0]||item.key.match(/-(1\d\d)$/)?.[1]
  const latest=guide('changes')
  const top=`<div class="wrap reading-grid">
    <aside class="section-index"><a class="toc-back" href="${href('library/')}">← 全部手册</a><h2>${changelog?'手册目录':groupInfo.name}</h2><nav>${navigation}</nav></aside>
    <article>
    <nav class="crumbs">${anchor(href(''),'首页')}${icon('trail')}${anchor(href('library/'),'航行手册')}${icon('trail')}<span>${part}</span></nav>
    <h1>${h(item.name)}</h1>
    <div class="read-meta">${pinned?`<a href="${latest}">版本 v${pinned.startsWith('0.')?pinned:'0.'+pinned}</a> · `:''}${icon('clock')} 约 ${Math.max(1,Math.ceil(words/520))} 分钟 ${images.length>0?`<span>·　${images.length} 张图</span>`:''}
    <button data-copy-link>${icon('link')} 复制链接</button></div>
    ${prev?`<div class="original">${h(prev)}</div>`:''}
    ${related.length?`<div class="chapter-tools">${related.map(e=>anchor(href(e[0]),e[1]+' · '+e[2]+' '+icon('up'),'see')).join('')}</div>`:''}
    ${links?details:''}
    <div class="prose">${render}</div>
    ${images.length&&!changelog?`<section id="gallery" class="contact"><h2>本章图集 <small>${images.length}</small></h2><div>${images.map((x,i)=>`<a href="${h(x)}" data-kind="photo" aria-label="放大第 ${i+1} 张图"><img src="${h(x)}" loading="lazy" decoding="async" alt="" width="260" height="148"></a>`).join('')}</div></section>`:''}
    ${extras.length?`<section class="archived"><h2>配套图册</h2>${archiveList(extras)}</section>`:''}
    <p class="edit-ref">${anchor(external(origin),'在 GitHub 阅读原文 '+icon('up'))}</p>
    ${!changelog?back(item,groupInfo):''}</article>
    <aside class="article-jump">${links?'<h2>本页目录</h2><nav>'+links+'</nav>':''}
    ${anchor('#main','↑ 回到顶部','scroll-top')}</aside>
    </div>`
  return shell({title:item.name,summary:item.deck,mode:'reading',route:'read/'+item.key+'/',section:changelog?4:1,content:top})
}

const linkArrow=(url,title)=>anchor(url,title+arrows,'route-link')
const headline=(en,title,more='')=>`<div class="headline"><div><small class="kicker">${en}</small><h2>${title}</h2></div>${more}</div>`
const intro=(label,title,deck)=>`<header class="page-heading"><div class="wrap"><span class="kicker">${label}</span><h1>${title}</h1><p>${deck}</p></div></header>`
const launch=`<div class="launch-row">${anchor(guide('operations-171')+'#首战图解',icon('guide')+'首战图解','btn primary')}${anchor(guide('welcome'),'从源码启动 '+arrows,'btn ghost')}</div>`
const searchbar=label=>`<label class="filter-box">${icon('search')}<input type="search" aria-label="${label}" placeholder="${label}" id="filter" autocomplete="off"></label>`
const empty=`<div class="empty" hidden><strong>没有找到匹配的条目</strong><p>换个关键词，或按 / 搜索手册正文。</p><button data-clear>清空筛选</button></div>`
function catalogue(){
  return `<div class="category-grid">${sections.map((s,i)=>`<div><a href="${href('library/#'+s.key)}"><small>${count(i+1)}</small><span>${s.name}</span><b>${count(s.entries.length)} 篇</b>${icon('arrow')}</a>
   <p>${s.entries.slice(0,3).map(x=>anchor(guide(x.key),x.name)).join('<i>·</i>')}</p></div>`).join('')}</div>`
}
export function landing(films){
  const picks=[
    ['作战行动','失联的巡灯艇','两波敌舰与第一次结算','gallery-mothership',href('docs/operations-171/index.html#op-01-0')],
    ['舰港对照','空间站有多大？','查净空、泊位与进港许可','harbours-172-pair',href('output/星潮-空间站尺度.html')],
    ['装配图鉴','装好第一件装备','从技能门槛到槽位选择','stowage',href('docs/fitting-139.html')],
    ['深空探索','穿过虫洞以后','探针、信号与返程航标','field-145-plates-back',guide('field-145')]
  ]
  const spotlight=films.find(v=>v.file===volley)
  const content=`<section class="hero"><img src="${href('docs/armada-512/volley-command.avif')}" alt="" width="2160" height="1080" fetchpriority="high">
  <div class="wrap hero-stage"><div class="intro">
  <div class="version"><i></i> STARWAKE　/　v${edition}</div>
  <h1>星潮<span>航行手册</span></h1>
  <p>从岚港第一次离港，到在曙光 I 接管无畏舰。<br>在这里查舰型、选泊位，或跟着实机回放学习操作。</p>
  ${launch}</div>
  <a href="${movie(spotlight)}" class="hero-film"><span>${icon('play')}</span><div><small>实机短片　·　${time(spotlight.duration)}</small><strong>${h(spotlight.title)}</strong></div></a></div>
  </section>
  <div class="wrap home-flow">
    <section>${headline('FLIGHT DECK','从这里开始',linkArrow(href('atlas/'),'全部互动图鉴'))}
      <div class="picks">${picks.map(([tag,name,deck,img,url],i)=>`<a href="${url}" class="pick"><div class="pick-img"><img src="${cover(img)}" width="600" height="336" alt=""><b>${icon('up')}</b></div><div class="pick-info"><span>${count(i+1)}　/　${tag}</span><h3>${name}</h3><p>${deck}</p></div></a>`).join('')}</div>
    </section>
    <section class="topic-section">${headline('PILOT LIBRARY','手册目录',linkArrow(href('library/'),'全部 '+(entries.length-1)+' 篇'))}${catalogue()}</section>
    <section>${headline('MISSION RECORDS','实飞影像',linkArrow(href('films/'),'全部 '+films.length+' 段'))}
      <div class="cards films">${['gallery-Starwake-164-titans.mp4','gallery-Starwake-165-carriers.mp4','first-order-141.mp4'].map(n=>poster(films.find(v=>v.file===n))).join('')}</div>
    </section>
    <section class="bar-new"><div><small>v${edition}</small><h2>坐进泰坦舰桥</h2><p>按 0 进入驾驶席，转头看军官传令，抬头看上层廊桥。指挥舰队攻城时，留意舱内灯光和两翼值班席的变化。</p></div>${linkArrow(guide('armada-512')+'#坐进泰坦舰桥','查看驾驶操作')}</section>
  </div>`
  return shell({title:'航行手册',content,mode:'home',image:'docs/armada-512/volley-command.avif'})
}
export function library(){
  const content=intro('PILOT LIBRARY','航行手册',`${entries.length-1} 篇手册 · 从新手操作到服务端验证，按主题查找。`)+`<div class="wrap library-grid"><aside>
    ${searchbar('筛选标题与简介')}<nav>${sections.map((s,i)=>anchor('#'+s.key,`<span>${count(i+1)}</span>${s.name}<b>${s.entries.length}</b>`)).join('')}</nav>
    </aside><div class="shelves">${empty}${sections.map((s,i)=>`<section id="${s.key}" class="shelf"><header><span>${count(i+1)}</span><h2>${s.name}</h2><small>${s.deck}</small></header>
      <div>${s.entries.map(c=>`<a class="guide-link" href="${guide(c.key)}" data-filter="${h(c.name+c.deck+c.key+s.name)}"><h3>${h(c.name)}</h3><p>${h(c.deck)}</p>${arrows}</a>`).join('')}</div></section>`).join('')}</div></div>`
  return shell({title:'全部手册',mode:'catalog',section:1,route:'library/',content})
}
function archiveList(data){
  return `<div class="more-albums">${data.map(([url,type,name])=>
   `<a data-filter="${h(type+name)}" href="${href(url)}"><span>${h(type)}</span><b>${h(name)}</b>${icon('up')}</a>`
  ).join('')}</div>`
}
export function atlas(){
  const content=intro('INTERACTIVE ATLAS','互动图鉴',`${exhibits.length} 个互动页面与 ${archives.length} 本配套图册 · 无需登录，切换舰型、查询星港或按波次复盘战斗。`)+`<div class="wrap list-view">
    <div class="filters">${searchbar('查找互动页面')}<small id="listed" aria-live="polite"></small></div>${empty}
    <div class="cards">${exhibits.map(exhibit).join('')}</div>
   <section class="archived" id="archives">${headline('VISUAL ARCHIVE','配套图册')}${archiveList(archives)}</section></div>`
  return shell({title:'互动图鉴',mode:'atlas',section:2,route:'atlas/',content})
}
const joined='armada-512.mp4'
const observed='armada-5122-watch-4k.mp4'
const bridgeCut='armada-5124-bridge.mp4'
const pursuit='armada-5128-pursuit.mp4'
const volley='armada-5136-volley.mp4'
const battleNames=new Map([[volley,'弹群 · 旗舰'],[pursuit,'穿阵 · 1080p'],[bridgeCut,'舰桥短片 · 45 秒'],[joined,'参战 · 1440p'],[observed,'观战 · 4K']])
const battles=[...battleNames.keys()]
export function movieData(){
  const data=Object.entries(clips).map(([file,clip])=>{
    const family=file.startsWith('output/')||battles.includes(clip.file)?'精选战例':file.includes('stroke.mp4')?'舰体特写':file.includes('terminal-170')?'星港':'实飞记录'
    return {...clip,source:file,family}
  })
  const featured=['starwake-514-score.mp4',...battles,'gallery-mothership.mp4','gallery-Starwake-164-titans.mp4','gallery-Starwake-165-carriers.mp4','harbor.mp4','foundry.mp4','first-order-141.mp4','flight-school.mp4','helm-140.mp4','circuit-137.mp4','castoff.mp4','stowage.mp4','abyss.mp4']
  const rank=v=>featured.includes(v.file)?featured.indexOf(v.file):v.file.endsWith('-stroke.mp4')?100:50
  return data.sort((a,b)=>rank(a)-rank(b))
}
export function reel(films){
  const content=intro('MISSION RECORDS','实飞影像',`${films.length} 段实录 · 共 ${Math.round(films.reduce((n,c)=>n+c.duration,0)/60)} 分钟，保留不同版本的操作与画面。`)+`<div class="wrap list-view">
   <div class="filters">${searchbar('查找影片或舰船编号')}<div class="chips">${['全部','精选战例','实飞记录','舰体特写','星港'].map((name,i)=>`<button data-family="${i?name:''}" aria-pressed="${!i}">${name}</button>`).join('')}</div><small id="listed" aria-live="polite"></small></div>${empty}
   <div class="cards films">${films.map((f,i)=>poster(f,i<3)).join('')}</div></div>`
  return shell({title:'实飞影像',mode:'reel',section:3,route:'films/',content})
}
// Time codes are cuts in the published film, in seconds. The local
// exercise opens only after the reader follows the ordinary launch link.
function industrialFlight(){
  const places=[
    ['海洋','harbor',[
      [0,'蒸馏塔遗迹','frontier'],
      [5,'深海蒸馏塔','tidal',1,'dusk'],
      [12,'潮汐泵闸','tidal',2,'dawn'],
      [21,'海流发电坞','tidal',3,'dawn']
    ]],
    ['温带','canopy',[
      [29,'林冠培育穹顶','landfall',1,'dawn'],
      [38,'云雨收集翼','landfall',2],
      [45,'层林生物电站','landfall',3,'dusk']
    ]],
    ['沙漠','wind',[
      [53,'螺旋风电塔','redsalt',3,'dawn'],
      [60,'风沙分选机','redsalt',1,'dawn'],
      [68,'日冕聚光场','redsalt',2,'dusk']
    ]],
    ['熔岩','foundry',[
      [75,'地热冷却塔','cinder',6,'dawn'],
      [83,'地幔裂解堆','cinder',4,'dusk'],
      [90,'熔河铸造桥','cinder',5,'dawn']
    ]],
    ['冰雪','rime',[
      [100,'冰芯钻井架','blueice',5],
      [107,'升华冷凝廊','blueice',4,'dawn'],
      [118,'极光聚能门','blueice',6,'dusk']
    ]],
    ['岩质','rings',[
      [126,'恒星聚能阵列','mare',6,'dawn'],
      [133,'斗轮采掘场','mare',5],
      [141,'质量投射阵列','mare',4,'dawn'],
      [151,'机外看投射环','mare',4,'dawn']
    ]]
  ]
  const regions=places.map(([label,art,shots])=>`<button type="button" data-jump="${shots[0][0]}">
    <img loading="lazy" alt="" src="${href('docs/monuments-511/'+art+'.avif')}">
    <span>${label}</span><small>${time(shots[0][0])}</small>
  </button>`).join('')
  const cuts=places.map(([label,,shots])=>`<div class="fly-cuts" role="group" aria-label="${label}航点" hidden>
    ${shots.map(([at,name])=>`<button type="button" data-jump="${at}"><small>${time(at)}</small>${name}</button>`).join('')}
  </div>`).join('')
  const routes=places.flatMap(([,,shots])=>shots).map(([at,name,yard,vista,sky])=>{
    const path='http://127.0.0.1:8793/?yard='+yard+(sky?'&sky='+sky:'')+(vista?'&vista='+vista:'')
    return `<a hidden class="trail" data-takeoff="${at}" title="需要启动本机服务" href="${h(path)}">${vista?'本机试飞':'本机勘察'} · ${name}${icon('up')}</a>`
  }).join('')
  return `<section class="fly-index" aria-label="选择地貌和巨构片段" hidden>
    <div class="fly-band"><b>跳转航段</b>${routes}</div>
    <div class="fly-worlds" role="group" aria-label="选择地貌">${regions}</div>
    ${cuts}
  </section>`
}

function fleetBattle(file){
  const watch=file===observed
  const cuts=file===volley?[
    [0, '交火', 'volley-opening', '两翼交火'],
    [8.867, '弹群', 'volley-salvo', '导弹逼近护盾'],
    [19.85, '旗舰', 'volley-watch', '登上永昼王座'],
    [48.65, '驾驶席', 'volley-helm', '回到恒火级驾驶席'],
    [75.783, '解体', 'volley-escort', '巡洋舰解体'],
    [79.783, '决胜', 'volley-end', '初始奇点沉没']
  ]:file===pursuit?[
    [0, '伴飞', 'run-start', '贴近金阶级巡洋舰'],
    [8, '转向', 'run-bow', '从星港前转向'],
    [15.5, '交火', 'run-cross', '穿过两军交叉火力'],
    [42, '护盾', 'run-screen', '炮光照亮护盾'],
    [62, '擦身', 'run-breach', '从友舰的金色护盾下掠过'],
    [79, '解体', 'run-dust', '目击巡洋舰解体']
  ]:file===bridgeCut?[
    [0, '交火', 'helm-approach', '晨昏线交火'],
    [3.2, '舰桥', 'helm-crossfire', '恒火级舰桥'],
    [11.2, '穿阵', 'helm-screen', '巡洋舰穿阵'],
    [19.2, '侧窗', 'helm-traverse', '转头追踪炮线'],
    [25.9, '齐射', 'helm-volleys', '旗舰对射'],
    [34.3, '决胜', 'helm-ignition', '目击初始奇点解体']
  ]:watch?[
    [0, '交火', 'watch-duel', '晨昏线交火'],
    [7.234, '舰尾', 'watch-dread', '恒火级舰尾'],
    [20.084, '穿阵', 'watch-pass', '巡洋舰穿阵'],
    [31.284, '侧舷', 'watch-titan', '蚀日旗舰'],
    [46.784, '合围', 'watch-flank', '两翼合围'],
    [60.884, '护盾', 'watch-crown', '白昼护盾'],
    [82.784, '引擎', 'watch-drive', '掠过主引擎'],
    [91.184, '围攻', 'watch-siege', '围攻初始奇点'],
    [105.384, '还击', 'watch-counter', '白昼还击'],
    [111.484, '齐射', 'watch-barrage', '最后一轮齐射'],
    [115.884, '永昼王座解体', 'watch-ember']
  ]:[
    [0, '开火', 'horizon'],
    [6.888, '舰尾', 'salvo'],
    [19.738, '穿阵', 'escort'],
    [30.937, '侧舷', 'capital'],
    [46.437, '合围', 'formation'],
    [84.335, '决胜', 'break']
  ]
  return `<section class="fly-index" aria-label="日冕会战片段" hidden>
    <div class="fly-band"><b>会战时刻</b><a class="trail" href="http://127.0.0.1:8793/?yard=armada" title="需要启动本机训练大厅">本机参战 · 日冕会战${icon('up')}</a></div>
    <div class="fly-worlds${watch?' watch-cuts':''}" role="group" aria-label="跳转会战片段">${cuts.map(([at,label,art,title=label])=>`<button type="button" data-jump="${at}" title="${title}" aria-label="${title} · ${time(at)}">
      <img loading="lazy" src="${href('docs/armada-512/'+art+'.avif')}" alt="">
      <span>${label}</span><small>${time(at)}</small>
    </button>`).join('')}</div>
  </section>`
}

function flightSongs(){
  const cues=[
    [0.0, '再入', 'cloudbank', '越过云底'],
    [20.0, '林海', 'greenhouse', '林间风道'],
    [61.8, '炽川', 'cinder', '熔幔下的钟'],
    [105.0, '齐射', 'battle', '日冕深处'],
    [121.1, '旗舰', 'command', '日冕深处'],
    [217.85, '余晖', 'return', '归航名册']
  ]
  return `<section class="fly-index" aria-label="选择配乐片段" hidden>
    <div class="fly-band"><b>随航配乐</b><a class="trail" href="${guide('score-514')}">原声带 · 28 首${icon('trail')}</a></div>
    <div class="fly-worlds" role="group" aria-label="跳到配乐片段">${cues.map(([at,label,art,title])=>`<button type="button" data-jump="${at}" title="${title}" aria-label="${label} · ${title} · ${time(at)}">
      <img loading="lazy" src="${href('docs/score-514/'+art+'.avif')}" alt="">
      <span>${label}</span><small>${time(at)}</small>
    </button>`).join('')}</div>
  </section>`
}

export function player(v,films,links){
  const chapters=links.get(movie(v))||[]
  const section=chapters.filter(x=>x.key!=='changes').slice(0,4)
  const related=films.filter(f=>f!==v&&f.family===v.family).slice(0,3)
  const posterPath='covers/'+v.file.slice(0,-4)+'.jpg'
  const src=filmURL(v)
  const battle=battles.includes(v.file)
  const watch=v.file===observed
  const alternate=battle?`<nav aria-label="其他会战影片" class="battle-editions">${battles.filter(file=>file!==v.file).map(file=>
    `<a class="alternate-battle" href="${movie(clips['docs/'+file])}">${battleNames.get(file)} ${icon('trail')}</a>`
  ).join('')}</nav>`:''
  const formats=v.master?[v,v.master]:[]
  const size=clip=>clip.bytes>=1e9?(clip.bytes/1e9).toFixed(2)+' GB':(clip.bytes/1e6).toFixed(1)+' MB'
  const quality=formats.length?`<div class="film-quality" role="group" aria-label="播放画质" hidden>${formats.map((clip,i)=>
    `<button type="button" data-quality="${i?'4k':'hd'}" aria-pressed="${!i}"><b>${i?'4K':'高清'} · ${size(clip)}</b><small>${clip.w} × ${clip.h}</small></button>`
  ).join('')}</div>`:''
  const files=formats.length?`<div class="film-downloads">${formats.map((clip,i)=>
    `<a class="trail" data-download="${i?'4k':'hd'}" href="${filmURL(clip)}">下载${i?' 4K 原片':'高清版'} · ${size(clip)} ${icon('up')}</a>`
  ).join('')}</div>`:anchor(src,'下载原片 · '+size(v)+' '+icon('up'),'trail')
  const digest=formats.length?formats.map((clip,i)=>
    `<p>${i?'4K':'高清'}　${h(clip.file)}　SHA-256　<code>${clip.sha256}</code></p>`
  ).join(''):`<p>${h(v.source)}</p><p>SHA-256　<code>${v.sha256}</code></p>`
  const rail=(related.length?related:films.slice(0,3)).map(f=>poster(f)).join('')
  const content=`<div class="wrap player">
    <nav class="crumbs">${anchor(href(''),'首页')}${icon('trail')}${anchor(href('films/'),'实飞影像')}${icon('trail')}<span>${h(v.family)}</span></nav>
    <h1>${h(v.title)}</h1><div class="read-meta"><span>${time(v.duration)}　·　${v.master?'60 帧/秒 · MP4':v.file==='starwake-514-score.mp4'?'1920 × 960　·　60 帧/秒　·　MP4　·　'+size(v):v.w+' × '+v.h+'　·　MP4'+(watch||v.file===bridgeCut||v.file===pursuit?'　·　'+size(v):'')}</span>${alternate}<button data-copy-link>${icon('link')} 复制链接</button></div>
    ${quality}<div class="player-frame">
    <video controls playsinline preload="none"${v.file===volley||v.file==='starwake-514-score.mp4'?' style="aspect-ratio:2/1"':''} poster="${href(posterPath)}" src="${src}" aria-label="${h(v.title)}">${v.file==='first-order-141.mp4'?`<track src="${href('docs/first-order-141.vtt')}" kind="captions" srclang="zh" label="中文">`:''}</video>
    <button type="button" class="poster-play" aria-label="播放${h(v.title)}" hidden>${icon('play')}</button></div>
    ${battle?fleetBattle(v.file):v.file==='starwake-514-score.mp4'?flightSongs():v.file==='monuments-511.mp4'?industrialFlight():''}
    <div class="source-row"><span id="media-state" role="status">原片来自 GitHub Releases。点击播放后加载。</span>${files}</div>
    <div class="chapter-tools">${(section.length?section:[{name:'实飞影像索引',key:'flights'}]).map(x=>anchor(guide(x.key),h(x.name)+' '+arrows,'see')).join('')}</div>
    <details class="digest"><summary>核对原始文件</summary>${digest}</details>
    ${headline('CONTINUE','继续观看',linkArrow(href('films/'),'全部影像'))}<div class="cards films">${rail}</div>
  </div>`
  return shell({title:v.title,mode:'playback',route:'films/'+v.file.slice(0,-4)+'/',section:3,content,image:posterPath})
}
export function missing(){
  return shell({title:'未找到页面',section:-1,mode:'missing',route:'404.html',content:`<div class="wrap"><span class="kicker">404</span><h1>未找到这个页面</h1><p>手册可能已移到其他章节。按 / 搜索标题或内容。</p>${linkArrow(href('library/'),'返回手册目录')}</div>`})
}
