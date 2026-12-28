import { esc, item, names, num, when, pair, title, note, pads, tab, quote, credit, qty, number } from './chartkit.js'
import { district, padCode } from './landingnames.js'

export const hasWorks = (q, b) => q.district?.stations.some(x => x && x.ready <= b.time)
export function workSlot(q, v) {
  const slots = q.district?.stations || []
  const i = v.districtSlot || 0
  return slots[i] ? i : Math.max(0, slots.findIndex(Boolean))
}

const icons = [
  'M4 28h32M8 28l6-20h5l7 20m-14-9h11M9 11l20-7 4 6-24 7m23-8v12m-3 0h6',
  'M5 13h29a6 6 0 010 12H5a6 6 0 010-12M4 19h3m10 0h4m11 0h3M12 12V5h8v7m4 0V8h7v4',
  'M4 29V14l10 5v-6l11 6 1-15h5l2 25zm6-5h4m4 0h4m4 0h3M27 1h4',
  'M24 2 7 19h11l-3 11L32 12H21z',
  'M3 29V11l17-8 17 8v18zM10 28V15h20v13M11 19h18m-18 5h18',
]
function icon(i) {
  return `<svg viewBox="0 0 40 33" width="32" height="27" fill="none" stroke="currentColor"
    stroke-width="1.65" aria-hidden="true"><path d="${icons[i]}"/></svg>`
}
function conveyor(d, w) {
  const f = w.flow, m = w.line
  const blocks = [
    num(m.pit) + ' / ' + num(f.pitLimit),
    num(m.feed) + ' / ' + num(f.feedLimit),
    m.cycles ? num(m.cycles * d.step) + ' 秒' : '等待',
    num(m.stock) + ' / ' + num(f.storeLimit),
  ]
  const active = w.built && !m.paused && f.watt <= f.power
  const supply = active && m.pit && m.feed < f.feedLimit
  const cells = [0,1,2,4].map((n,k) => {
    const live = n === 0 ? m.pit < f.pitLimit : n === 1 ? supply : n === 2 ? m.cycles : m.stock
    return `<div data-state="${active && live ? 'active' : m.levels[n] ? 'idle' : 'empty'}">
      ${icon(n)}<b>${d.names[n]}</b><small>${m.levels[n] ? blocks[k] : '待建'}</small></div>`
  })
  return `<div class="ct-works-flow">${cells.join('')}</div>`
}
function panel(s, v, b, q, i, w) {
  const d = q.district
  const m = w.line
  const visit = w.built ? pads(
    d.survey?tab('monumentArea','巨构选址',{slot:i},'small'):'',
    tab('millFind','定位厂区',{slot:i},'small'),
    m?.levels?.[0] && (m.site[0]!==w.point[0]||m.site[1]!==w.point[1]) ?
      tab('millMine','前往矿点',{slot:i},'small',!d.overhead||b.docked?'请先到该行星临空轨道':'') : '',
    tab('millVisit','前往厂区',{slot:i},'primary',
      !d.overhead || b.docked ? '请先到该行星临空轨道' : ''),
  ) + note(d.overhead && !b.docked
    ? d.title.berthOK ? '引导进近，悬停后按 F 着陆。按 7 看厂区，按 9 看设备。' + (i === 0 ? '按 8 绕港巡航，按 0 进驾驶席。' : '') : '公共港限行。可在空中按 L 定位厂区。'
    : '先驾驶母舰到这颗行星的临空轨道，再前往厂区。') : ''
  if (!m) return visit + note(esc(w.hold || w.status))
  const f = w.flow
  const ticket = d.stations[i]?.id || 0
  const hold = w.hold || w.reason
  const r = { slot: i, ticket }
  const draw = { ...r, aim: 'mine', x: m.site[0], y: m.site[1] }
  const cost = d.costs.reduce((a, b) => a + b) + f.km * 4
  const pick = !w.built
    ? `<div class="ct-ore-profile">
        ${pair(names(s, m.raw) + '　·　' + f.density + '%', '线路 ' + num(f.km) + ' km')}
        ${pair('采掘 / 运输 · 每 ' + d.step + ' 秒', f.intake + ' / ' + f.haul + ' 份')}
        ${pair('成套用电 / 供电', f.watt + ' / ' + f.power + ' MW')}
        ${pads(quote('整线投建 · ' + credit(cost), 'plantBuild', {...draw,mode:'kit'},m.raw,'primary',hold),
          tab('millHome','站边取料',{},'small'))}
        ${note('在资源图上点选矿区。富集区采得更快，长距离运输会降低运量。初次投建选定原料和路线。')}
      </div>`
    : livePanel(s,v,b,q,d,w,r)
  return `<section class="ct-worksite">
    ${title(district(d,d.pads[i]) + '　·　' + names(s,m.raw), w.status)}
    ${pair('每件 ' + names(s, f.item),f.dose + ' 份原料　·　精炼 ' + (f.ticks*d.step) + ' 秒')}
    ${visit}
    ${w.built ? conveyor(d,w) : ''}
    ${pick}
    ${note(esc(hold), 'caution')}
  </section>
  <section class="ct-card">
    ${title('设备', '单项投资 · 最高 3 级')}
    ${d.names.map((name, node) => {
      const level = m.levels[node], stage = level ? ' · ' + level + ' 级' : ''
      const price = d.costs[node] * (level + 1) + (!w.built ? f.km * 4 : 0)
      const watt = node === 3 ? '+24' : '−' + d.watts[node]
      const key = level === 3 ? '已满级' : (level ? '升级' : '建造') + ' · ' + credit(price)
      return `<div class="ct-process-row">${icon(node)}
        <span>${name}${stage}<small>${watt} MW / 级</small></span>
        ${quote(key,'plantBuild',{...draw,mode:'bay',node},m.raw,'small',hold || (level===3 ? '已满级' : ''))}</div>`
    }).join('')}
  </section>`
}
function livePanel(s,v,b,q,d,w,r) {
  const m = w.line, f = w.flow
  const key = 'shipBatch'+r.ticket
  const n = number(v,key,1,1,10000000)
  const reason = w.hold || (m.stock < n ? '当前库存不足' : '')
  const limit = f.power < f.watt
  const toggle = m.paused ? '恢复生产' : '全线暂停'
  const shipment = quote('发往私人海关仓','plantSend',{...r,count:n},f.item,'primary',reason)
  return `<div class="ct-works-power${limit ? ' dark' : ''}">
    <b>电网　${f.watt} / ${f.power} MW</b>
    <i><span style="width:${Math.min(100, 100*f.watt/Math.max(1,f.power))}%"></span></i>
    ${quote(toggle, 'plantSwitch', {...r,mode:m.paused?'run':'pause'},m.raw,'small',
      w.hold || (limit && m.paused ? '请先扩建电站' : ''))}
    </div>
    ${limit ? note('供电不足。扩建电站后，原料和在制品可继续流转。','caution') : ''}
    ${pair('采掘 / 运输 · 每 ' + d.step + ' 秒', f.intake + ' / ' + f.haul + ' 份')}
    ${pair('成品 · ' + names(s,f.item), '累计 ' + num(m.made) + '　入轨 ' + num(m.sent))}
    ${pair('地面库存', num(m.stock) + ' / ' + num(f.storeLimit) + ' 件')}
    ${pads(qty(v,key,1,Math.max(1,m.stock),1,'发运数量'),shipment)}
    ${m.sent ? pads(tab('landTab','查看海关寄存',{k:q.colony?'customs':'bond'},'small',(!q.colony&&!d.bond)?'已提清':'')) : ''}
    ${note(m.first ? '已投产。成品和原料留在地表，发往海关的私人寄存由收货人保管。' :
      '首件成品入库才算投产。停机和断电时保留进度。')}
    ${!limit && m.levels[1] && f.haul < f.intake ? note('运输量低于采掘量。矿场积压后将限产，可升级运输线。','caution') : ''}`
}

export function workList(s,v,b,q) {
  const d=q.district, i=workSlot(q,v)
  const row=d.stations.map((base,k) => base ?
    tab('millSite', k < 3 ? padCode(k) + ' ' + district(d,k) : padCode(d.pads[k]) + ' 分站 #' + base.id, {slot:k}, k===i ? 'selected' : '') : '')
  return `<div class="ct-segments ct-site-switch">${row.join('')}</div>` +
    panel(s,v,b,q,i,d.works[i])
}

export function bondList(s,v,b,q) {
  const stock=q.district.bond
  if (!stock) return note('这里没有私人寄存。')
  const reason = q.sector !== q.here || (!b.docked && !q.district.overhead)
    ? '请抵达本星系空间站或行星轨道' : ''
  const crates = (stock.launches || []).map(x =>
    pair(names(s,x.item) + ' × ' + num(x.count),when(s,x.until,'已衰变')) +
    pads(quote('取回发射箱','piReceive',{node:x.id,count:x.count},x.item,'small',
      b.docked || q.way!==s.scene.sector.orbit ? '请到主轨道取回' : '')))
  const rows=Object.entries(stock.office || {}).map(([a,total])=>{
    const id=Number(a), key='bond'+id, n=number(v,key,1,1,total)
    return pair(names(s,id),num(total) + ' 件') + pads(qty(v,key,1,total,1,'提取件数'),
      quote('提取','piCollect',{count:n},id,'small',reason),
      quote('全部提取','piCollect',{count:total},id,'primary',reason))
  })
  return `<div class="ct-card">${title('私人海关仓','轨道寄存')}${note('寄存物品不占用地面殖民地名额。到港时可委托驳船提取。')}
    ${rows.join('')}${crates.join('')}</div>`
}


export function haulRoute({g,w,h,line,ring,text},q,v,project) {
  const i=workSlot(q,v)
  const a=q.district.works[i]
  const [x,y]=project(a.point)
  const [u,z]=project(a.line?.site || a.point)
  const color=a.built ? '#74f1ce' : '#ffd490'
  if (Math.hypot(x-u,y-z)>19) {
    line('#03171e',5,x,y,u,z)
    g.save()
    if (!a.built) g.setLineDash([5,5])
    line(color,2,x,y,u,z)
    g.restore()
    const cx=(u+x)/2, cy=(z+y)/2
    text(num(a.flow.km)+' km',cx,cy-10,color,'bold 12px system-ui','center')
    ring(u,z,10,'#0c2029b3',color,1.8)
    text('矿区',u,z+26,color,'bold 12px system-ui','center')
  }
  if (x<0||y<0||x>w||y>h) return
  ring(x,y,18,'#062032ca','#7cd8f9',1.5)
  text(padCode(q.district.pads[i]),x,Math.max(16, y-24),'#ebfbff','bold 13px system-ui','center')
}
