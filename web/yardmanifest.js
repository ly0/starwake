import { shipImg } from './ui.js'
import { esc, go, credit, num, pair, title, item, rowItems, loadOf, cubic, pads, note, jump,
  quote, learn, remaining, modify, pileSize, meter, pct } from './chartkit.js'
import { preflight } from './batchcard.js'

export const hasKeel = (a) => ['keelPatterns','keelPieces'].includes(a?.branch)
export const buildRoute = (s, v) => {
  if (!v.keel || !s.products) return
  const a = s.products.articles.find(a => a.role==='keel' && a.stats?.body===v.keel)
  if(!a) return
  v.product = a.id
  v.stall = 'build'
  delete v.keel
}

const shop = m => m.service==='drydock'?'巨构船台':m.service==='yard'?'重载船台':'制造中心'
const destination = (m, h) => h?.capital===2?'零安 XL 工程坞'
  : h?.capital?'低安或零安 L / XL 工程坞'
  : h?'常规空间站或制造中心':'设施制造中心'

export function assemblyHeading(s, m, site = false) {
  const h = m.hull ? s.catalog.hulls[m.hull] : null, parent = m.parent ? s.catalog.hulls[m.parent] : null
  const c = m.hull
    ? `<div class="sw-hull-order">
       ${shipImg(m.hull)}
       <div><small>${esc(h.family)}　/　${esc(h.code)}</small>
       <strong>${esc(h.name)}</strong>
       <small>全长 ${num(h.length)} m　·　整舰 1 艘</small></div>
       ${go('ship','舰型',{tab:'fleet',item:m.hull},'small')}
       </div>`
    : ''
  return c + `<div class="ct-facts">
     ${pair('地点',site?esc(m.area):destination(m,h))}
     ${pair('服务',site?shop(m):h&&!h.capital?'整舰建造':shop(m))}
     ${pair('标准工时',remaining(m.baseSeconds*m.batches))}
     ${pair(site?'实际工时':'预计工时',remaining(m.seconds))}
     ${pair(site?'开工费':'基础费用',credit(m.fee))}
     ${pair('投料体积',cubic(pileSize(s,m.inputs)))}
  </div>`
    + (parent ? note('开工时拆解本港「'+esc(parent.name)+'」1 艘。先换乘并卸下它的设备、燃料与载机。','caution') : '')
    + (m.launchOnly ? note('仅首航出港。'+(h.capital===2?'离港后请停靠有权限的 XL 城塞。':'本坞无法接纳此级别舰船返泊。'),'caution') : '')
}

export function supplies(s, b, m, stock, atStation, vault = null, ticket = 0) {
  let ready = 0, missing = 0
  const inputs = rowItems(m.inputs)
  const rows = inputs.map(([id, need]) => {
    const a = item(s, id)
    const saved = loadOf(vault, id), available = loadOf(stock, id) + saved
    const short = Math.max(0,need - available)
    if (!short) ready++
    else missing += short
    const order = hasKeel(a) && a.role!=='keel'
    return `<li data-key="draw-${id}" data-material="${id}">
      <span class="sw-required">
        <b>${esc(a.name)}</b>
        <small class="${short?'ct-gold':'ct-good'}">${num(available)} / ${num(need)}
        ${saved?' · 私仓 '+num(saved):''}${short?' · 缺 '+num(short):' · 已齐'}</small>
      </span>
      <div>${order?jump('stead','制造',{product:id,focusPost:ticket,yardTab:'workshop'},'small text'):''}
      ${short && !a.field && atStation && b.port>=0
         ? quote('补齐','dealer',{count:Math.min(short,10000),price:a.price},id,'small')
         : ''}${learn(id,'市场','small text')}</div></li>`
  })
  return `<div class="sw-keel-parts">
    ${title('原料清单', ready+' / '+inputs.length+' 种备齐')}
    ${meter(pct(ready,inputs.length),missing?'':'good')}
    <ul>${rows.join('')}</ul></div>`
}

export function buildPanel(s, b, a) {
  const m=b.item===a.id && b.shipyard
  if (!m) return note('正在读取船台工单…')
  const h=m.hull?s.catalog.hulls[m.hull]:null
  const assembly = h && !h.capital && b.port>=0
  const target = s.self?.citadel || 0
  return `<section class="sw-work-order" data-job="${a.id}">
   ${assemblyHeading(s,m)}
   ${preflight(s,b,a)}
   ${m.hull ? note('每次开工消耗图匣 1 份。'+(assembly?'完工后在本站工业台领取。':h.capital===2?'还需要主权中枢的重工网持续供能。':'请在船台核对折扣和实际工时。')):''}
   ${assembly && m.why ? note(esc(m.why),'caution'):''}
   ${pads(
     assembly?quote('空间站建造','keelStart',{count:1},a.id,'primary',m.why):'',
     jump('stead','设施生产',{product:a.id,yardTab:'workshop',focusPost:target},assembly?'':'primary'),
     m.hull ? go('industry','本站生产队列',{tab:'jobs'},'small') : '',
     modify('前往买卖',{stall:'trade'},'small'))}
   ${supplies(s,b,m,b.stock,true)}
   ${note(b.port>=0?'显示本站仓库库存。设施生产另计个人仓库、改装和驳运费。':'以上为基础用量。请选择船台核对私仓库存和实际用量。')}
  </section>`
}

export const planPill = (s, a, active) => hasKeel(a) && !active ?
  modify(a.role==='keel'?'建造整舰':'制造部件',{stall:'build', narrow:false},'small') : ''

export const orderMaterial = (s,v,b,y,d,m) => {
  const passenger = b.port<0 && b.docked && s.self.citadel===d.id
  const via = passenger && !!v.orderBarge
  const sourced = passenger || (b.port>=0 && b.sector===d.realm)
  const stock = b.port>=0 ? b.stock : via ? b.other?.[d.realm] : b.cargo
  return `<div class="ct-card">
    ${passenger?pads(modify('随舰货舱',{orderBarge:false},via?'small':'small selected'),modify('委托主站驳运',{orderBarge:true},via?'small selected':'small')):''}
    ${note((sourced?'先使用本设施个人仓库，余量从':'从')+(via?'本星系主站个人仓库驳运，费用在确认前列出。':b.port>=0?'当前空间站仓库调拨。':'随舰货舱提取。'))}
    ${supplies(s,b,m,stock,b.port>=0,sourced?y.private:null,d.id)}
  </div>`
}

