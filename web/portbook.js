// The port book is a read-only page of the pilot's existing travel log.
// Only the serial travels in the ordinary private brief. Ask for the
// archived samples while this page is visible, never on the scene stream.
import { icon, escapeHTML as esc } from './icons.js'
import { stars, systemCount, portName, portAt } from './galaxy.js'
import { bearingName } from './astrometry.js'
import { capsuleClass, vehicleSpec } from './capspec.js'
import { shipImg } from './ui.js'
import { plotApproach, attachPlot } from './portplot.js'

const step = (t) => (t / 5).toFixed(1) + ' s'
const length = (n) => (n || 0).toLocaleString('en-US') + ' m'
const stamp = (at) => {
  const dt = new Date(at)
  const pad = (n) => String(n).padStart(2, '0')
  return pad(dt.getMonth() + 1) + '/' + pad(dt.getDate()) + '　' +
    [dt.getHours(), dt.getMinutes(), dt.getSeconds()].map(pad).join(':')
}
const code = (r) => [r.at, r.system, r.from, r.to, r.hull, r.kind, r.ticks || 0, r.gap || 0].join('/')
const title = (r) => ({
  coast: r.stand ? '仅折航 · ' + r.stand + ' km' : '仅折航',
  withdraw: '已撤销自动停靠',
  requested: '抵达航区 · 申请停靠',
  auto: '折航并停靠',
  local: '本地停靠',
  passenger: r.boarded === capsuleClass + 1 ? '客运 · 仅到站' : '客运 · 到站登舰',
})[r.kind]
const glyph = (r) => r.kind === 'passenger' ? 'convoy' : r.path ? 'dock' : 'slip'
const gap = (r) => r.outside ? '略超 1 km' : length(r.gap)
const vessel = (s, id) => {
  const h = vehicleSpec(s.catalog, id)
  return h ? h.name + '　' + h.code : '未知载具'
}
const label = (s, id) => vehicleSpec(s.catalog, id)?.name || '未知载具'
const total = (e) => (e.align || 0) + (e.warp || 0) + (e.ticks || 0)
const metric = (name, value) => `<div><small>${name}</small><b>${esc(value)}</b></div>`
const edge = (r) => r.citadel && r.ticks === 1 && !r.outside && (r.gap || 0) <= 1000
export function visitsLink(s) {
  return s.features?.portbook
    ? `<button type="button" data-do="visitOpen" aria-label="到港记录" title="到港记录 · 自驾与客运">${icon('dock',17)}<span>到港记录</span></button>`
    : ''
}
const arrivalMessage = (r) => {
  switch (r.kind) {
    case 'coast': return '本次只折航，抵达时保留退出速度，没有自动申请泊位。'
    case 'withdraw': return '途中撤销了停靠申请。折航继续，退出后在站外滑行。'
    case 'requested': return '到达后申请了停靠。尚未收到这条指令的进港许可，记录截至退出折航。'
    case 'local': return '在当前航区请求停靠。这里只统计本次指令到进港的时间。'
    default: return edge(r)
      ? '退出时已在停靠圈内，下一步获准入港。想留在外面，可以选「仅折航」。'
      : r.citadel
        ? '退出后继续向城塞接近。进入距外缘 1 km 的停靠圈并获准入港。'
        : '退出后完成最后的接近和制动，在空间站获准入港。'
  }
}
function shipTile(s, id, caption, place) {
  return `<section class="visit-craft">${shipImg(id)}<div><small>${caption}</small><b>${esc(vessel(s,id))}</b><span>${esc(place)}</span></div></section>`
}
function passenger(s, r) {
  const pod = r.boarded === capsuleClass + 1
  const parked = r.hull === capsuleClass ? '出发时的载具' : '原舰留在出发港'
  return `<section class="visit-passenger">
    <div class="visit-passage">
      ${shipTile(s, r.hull, parked, r.origin)}
      <div aria-hidden="true">${icon('convoy',24)}</div>
      ${shipTile(s, r.boarded-1, pod ? '到站时的载具' : '到站后登上自有舰', r.name)}
    </div>
    <div class="visit-measures">${metric('班次用时',step(r.ticks))}${metric('运送对象','驾驶员') + metric('票价','0 CR')}</div>
    <p>本趟班次只运送驾驶员。${r.hull===capsuleClass?'出发时你已在太空舱中。':'「'+esc(label(s,r.hull))+'」和装配留在'+esc(r.origin)+'。'}${pod?'到站后使用太空舱。':'到站时登上了原本停在目的港的自有舰。'}</p>
    <small>这里显示抵达时的状态。此后的换船和移库不会改变这条记录。</small>
  </section>`
}
function flight(s, r) {
  const phases = []
  const local = r.kind === 'local'
  if (r.align) phases.push(['校准', r.align, 'align'])
  if (r.warp) phases.push(['折航', r.warp, 'warp'])
  if (r.ticks) phases.push([edge(r)?'接入':'接近', r.ticks, 'dock'])
  const end = r.path?.at(-1)
  const when = local ? '请求时' : '退出时'
  return `<section class="visit-flight">
   <div class="visit-phases">
     <header><b>${esc(vessel(s,r.hull))}</b><span>${end?'共':'至抵达'} <strong>${step(total(r))}</strong></span></header>
     <div aria-hidden="true">${phases.map(([,n,k])=>`<i class="${k}" style="flex-grow:${n}"></i>`).join('')}</div>
     <ol>${phases.map(([name,n,k])=>`<li class="${k}">${name}<b>${step(n)}</b></li>`).join('')}</ol>
   </div>
   <div class="visit-measures">
     ${metric(when+(r.citadel?'距外缘':'距泊位'), gap(r))}
     ${metric(when+'航速', (r.speed||0)+' m/s')}
     ${end?metric('获准时距离',length(end[1])):metric('抵达时状态','留在站外')}
   </div>
   <p>${arrivalMessage(r)}</p>
   ${r.path?plotApproach(r):shipTile(s,r.hull,r.kind==='requested'?'抵达时的载具':'站外载具', r.name)}
  </section>`
}

function selection(s,v) {
  const rows=s.portbook?.entries || []
  return rows.find(r=>code(r)===v.visitKey) || rows[0]
}
function visitPlace(s, way, id) {
  const port=portAt(id,way)
  const known=s.brief?.citadels?.find(site=>site.port===port)
  if(known)return portName(port,s)
  const label=bearingName(s,way,id)
  return label==='—'?'深空航区':label
}
function previous(s) {
  const r=s.brief?.career?.travel?.legs?.[0]
  if(!r)return ''
  const a=stars[r.from%systemCount],b=stars[r.to%systemCount]
  if(!a||!b)return ''
  const from=visitPlace(s,Math.floor(r.from/systemCount),a.id)
  const to=visitPlace(s,Math.floor(r.to/systemCount),b.id)
  return `<section class="visit-prior">
    <small>最近航段　·　${stamp(r.at)}</small><h4>${esc(vessel(s,r.hull))}</h4>
    <div>${esc(a===b?from:a.name)}　→　${esc(a===b?to:b.name)}</div>
    <p>航迹簿保留了起止航区和舰型，名称按当前星图显示。单凭这条航段无法判断停靠指令、退出速度或入港用时。</p>
    <button data-do="visitBack">查看航迹簿</button>
  </section>`
}
export function portHistory(s,v) {
  const rows=s.portbook?.entries||[]
  const chosen=selection(s,v)
  const list=rows.map(r=>`<button type="button" data-do="visitChoose" data-visit-key="${code(r)}" aria-pressed="${r===chosen}" data-kind="${r.kind}">
    <span><time>${stamp(r.at)}</time><b>${step(total(r))}</b></span>
    <strong>${icon(glyph(r),16)}<span>${esc(r.name)}</span></strong>
    <small>${title(r)}　·　${esc(label(s,r.hull))}</small></button>`).join('')
  let body=''
  if(chosen){
    const r=chosen
    const home=stars[r.system].name
    const origin=r.origin||visitPlace(s,r.from,r.system)
    body=`<div class="visit-body"><div class="visit-list" role="group" aria-label="最近到港行程">${list}</div>
     <article data-key="visit-${code(r)}">
      <div class="visit-place">
        <div><small>${icon(glyph(r),15)} ${title(r)}　·　${stamp(r.at)}</small>
        <h3>${esc(r.name)}</h3>
        <div>${esc(r.kind==='local'?home+' · 当前航区内':origin+' → '+r.name)}</div></div>
        ${shipImg(r.kind==='passenger'?r.boarded-1:r.hull)}
      </div>
      ${r.kind==='passenger'?passenger(s,r):flight(s,r)}
     </article></div>`
  }else{
    const loading=!s.portbook&&s.brief?.portSerial
    body=`<div class="visit-empty">${icon('dock',36)}
      <h3>${loading?'正在读取到港记录':'还没有到港明细'}</h3>
      <p>${loading?'正在向服务器请求本人的记录。':'完成一次停靠、折航到港或客运到站后，这里会记录当次行程。'}</p>
      ${loading?'<button data-do="visitReload">重新读取</button>':previous(s)}
    </div>`
  }
  return `<div class="travel-book visit-book" data-key="portbook"><header>
    <button type="button" data-do="visitBack">${icon('left',16)} 航迹簿</button>
    <h2>到港记录</h2><small><span>仅自己可见　·　</span>${rows.length} / 12</small>
   </header>${body}</div>`
}

export function visitAction(op,d,{s,update}) {
  if(op==='visitBack')return update({portBook:false,visitKey:null})
  if(op==='visitOpen')return update({portBook:true,visitKey:null})
  if(op==='visitReload'){s.portRequested=0;return update({portBook:true})}
  if(op==='visitChoose'&&s.portbook?.entries.some(r=>code(r)===d.visitKey)){
    update({visitKey:d.visitKey})
    const panel=document.querySelector('.visit-book article')
    if(panel)panel.scrollTop=0
  }
}
export function showVisit({s,v,send}) {
  const panel=document.querySelector('.visit-book')
  if(!panel)return
  const serial=s.brief?.portSerial||0
  const cached=s.portbook?.serial||0
  if(serial>cached && (!s.portRequested||performance.now()-s.portRequested>4000)){
    if(send('brief',{mode:'portbook'}))s.portRequested=performance.now()
  }
  const current=panel.querySelector('.visit-list [aria-pressed=true]')
  if(current&&!current._active){
    current._active=true
    current.scrollIntoView({block:'nearest',inline:'nearest'})
    for(const other of panel.querySelectorAll('.visit-list [aria-pressed=false]'))other._active=false
  }
  const r=selection(s,v)
  if(r?.path)attachPlot(panel.querySelector('.visit-plot'),r,s)
}
