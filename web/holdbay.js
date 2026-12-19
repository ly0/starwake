// The server exposes capacities and acceptable cargo for this ship only.
// Inventory is re-read on confirmation. Never infer carried hull ownership
// from the contents of a maintenance bay.
import {
  esc, num, cubic, go, when, title, note, pads, empty,
  jump, modify, quote, item, rowItems, loadOf, pileSize, form, qty, field, pct, meter,
} from './chartkit.js'
import { shipImg, good } from './ui.js'
import { pressSource, pressLink, pressData } from './pressmenu.js'
import { plate } from './batchcard.js'

const bays = [
  ['舰船维护舱', '保留已组装舰的装配、涂装和自带机群。载舰被击毁时，舱内舰船可能损毁或落入太空。'],
  ['舰队机库', '可装入星港物资。所在舰船离港时，这些物资与舰船一同转移。'],
  ['基础设施舱', '装运建筑、建筑设备、改装件、行星设施和适用的工业原料。'],
  ['矿物舱', '采矿器、采矿无人机与采气设备自动把采集物存入此舱。进站可直接交存矿石。'],
]
const stockKeys = ['', 'fleet', 'plant', 'mining']
const surfaces = { station: '本站仓库', vault: '设施私仓', hold: '随舰货舱' }

function used(s, m, slot) {
  if (slot === 0) return m.taken * 1000
  return pileSize(s, m[stockKeys[slot]]) + (slot === 3 ? m.ore.reduce((a,b)=>a + b * 1000,0) : 0)
}
const terms = (m, n, node = 0) => ({ ticket:m.site||0, link:m.hull, count:n, node })
function berth(s, b, m, wait) {
  const left = m.capacities[0] - m.taken
  const row = (id, frame) => {
    const h = s.catalog.hulls[id]
    const launch = frame && !b.docked
    const reason = wait || (!frame && left < h.volume ? '剩余空间不足' : '')
    const action = frame
      ? quote(launch ? '释放至太空' : '卸入机库', launch ? 'yardLaunchShip' : 'yardShipOut', terms(m, 1, frame.serial), 0, launch ? 'danger' : 'primary', reason)
      : quote(left < h.volume ? '空间不足' : '装入维护舱', 'yardShipIn', terms(m, 1, id), 0, '', reason)
    const label = frame ? `设备 ${frame.modules} 件 · 机群 ${frame.craft} 组` : esc(h.role)
    return `<div class="sb-row" data-vessel="${id}">
        ${shipImg(id)}<div><b>${esc(h.name)}</b><small>${label}</small></div>
        <div class="sb-amount">${num(h.volume)} m³<small>${esc(h.code)}</small></div>${action}</div>`
  }
  return title('已装载', (m.frames?.length || 0) + ' 艘') +
    (m.frames?.map(f=>row(f.hull, f)).join('') || empty('维护舱为空','ship','停靠后可装入本站符合条件的已组装舰船')) +
    (b.docked ? title('本地可装载', (m.candidates?.length || 0) + ' 艘') +
      (m.candidates?.map(i=>row(i)).join('') || note('本地没有适用舰船。请先组装并清空待运舰船的专用舱。')) :
      note('释放后舰船会以无人状态留在附近，其他符合条件的驾驶员可以登舰。','alert'))
}

function stores(s,v,b,m,slot,wait) {
  const choices = [...(b.docked ? [m.site ? 'vault' : 'station'] : []), 'hold']
  const mode = choices.includes(v.surface) ? v.surface : choices[0]
  const source = mode === 'hold' ? b.cargo : mode === 'vault' ? m.vault : b.stock
  const minerals = mode === 'hold' ? m.loose : mode === 'station' ? m.portOre : []
  const cargo = m[stockKeys[slot]]
  const keys = new Set([...rowItems(cargo),...rowItems(source)].map(([id])=>id).filter(id=>(m.slots?.[id]||0)&(1<<slot)))
  if (slot===3) m.ore.forEach((n,id)=>{if(n || minerals[id])keys.add(id)})
  const choose = pads(...choices.map(k=>modify(surfaces[k],{surface:k},k===mode?'selected':'')))
  const left = m.capacities[slot]*1000 - used(s,m,slot)
  const free = Math.max(0,b.room*1000 + (1000-((b.cargoLitres??pileSize(s,b.cargo))%1000))%1000)
  const order = Array.from(keys).sort((i,j)=>Number(j===+v.product)-Number(i===+v.product)||i-j)
  const lines = order.map(id=>{
    const raw = id<4
    const a = raw ? s.catalog.goods[id] : item(s,id)
    const have = raw ? m.ore[id] : loadOf(cargo,id)
    const n = raw ? minerals[id]||0 : loadOf(source,id) - (mode==='hold'?loadOf(b.reserved,id):0)
    const each = raw ? 1000 : a.volume
    const inside = Math.max(0, Math.min(n, Math.floor(left/each)))
    const outside = mode==='hold' ? Math.min(have,raw ? b.room : Math.floor(free/each)) : have
    const key = `lot-${slot}-${mode}-${id}`
    const limit = Math.max(n,have)
    const initial = Math.max(1, outside || inside)
    const count = Number(field(v,key,initial))
    const why = wait || (count<1 || !Number.isSafeInteger(count) ? '请填写正整数' : raw && mode==='vault' ? '散装矿石请转入随舰货舱' : '')
    const button = into => quote(into?'装入':'卸出', (raw?'yardOre':'yardKit') + (into?'In':'Out'),
      { ...terms(m,count,raw?id:0),slot,mode },raw?0:id,'',
      why || (into ? (count>n ? '所选来源库存不足' : count>inside ? '专用舱容量不足' : '') :
        (count>have ? '专用舱库存不足' : count>outside ? '普通货舱容量不足' : '')))
    const mining=slot===3&&pressSource('hold',id,have)
    const loose=slot===3&&mode!=='station'&&pressSource(mode==='hold'?'cargo':'vault',id,n)
    const choices=pressData([mining,loose])
    return `<div class="sb-row sb-store ${id===+v.product?'sb-highlight':''}" data-product="${id}" ${choices}>
      ${raw?good(id):plate(a)}<div><b>${esc(a.name)}</b><small>每份 ${cubic(each)}</small></div>
      <div class="sb-amount" ${pressData([loose])}>${num(n)}<small>${surfaces[mode]}</small>${pressLink(s,loose)}</div>
      <div class="sb-amount sb-cyan" ${pressData([mining])}>${num(have)}<small>舱内</small>${pressLink(s,mining)}</div>
      ${form('数量',qty(v,key,initial,limit,1,a.name+' 数量'))}
      ${pads(button(true),button(false))}</div>`
  })
  return `<div class="sb-picker">${title('装卸地点')}${choose}</div>` +
    (slot===3&&mode==='vault' ? note('设施私仓接收成件星港物资。将散装矿石卸到随舰货舱，或在常规站整批交存。') : '') +
    (lines.join('') || empty('这里没有适用货物', 'cargo', '可选择其他装卸地点或到市场购买物资')) +
    pads(jump('cargo','物资库存'), jump('market','浏览市场',v.product?{product:v.product}:{}))
}

export function render(s,v,b) {
  const m=b.holds
  if(!m) return empty('正在读取专用舱','cargo')
  const h=s.catalog.hulls[m.hull]
  const slots=m.capacities.flatMap((c,i)=>c>0?[i]:[])
  if(!h || !slots.length) return `<div class="ct-pad">${empty(h?esc(h.name)+'没有专用舱':'当前没有可用的专用舱','cargo','可在舰船信息中查看各舰型的机库与专用舱容量。')}${pads(go('ship','查看舰船',{tab:'fleet'}),jump('cargo','物资库存'))}</div>`
  const selected = slots.find(k=>k===v.holdSlot) ?? slots.find(k=>v.product && (m.slots?.[v.product] & (1<<k))) ?? slots[0]
  const wait=m.until>s.now()?'换乘冷却剩余 '+when(s,m.until):''
  const left=m.capacities[selected]*1000-used(s,m,selected)
  const buttons = slots.map(k=>{
    const full=m.capacities[k]*1000, volume=used(s,m,k)
    return modify(`<b>${bays[k][0]}</b>${meter(pct(volume,full))}<small>${cubic(volume)} / ${cubic(full)}</small>`,{holdSlot:k},k===selected?'selected':'')
  })
  const hint = selected===0 && h.line==='CI' ? '此舰只接收符合条件的工业舰和采矿舰。' : ''
  return `<div class="sb-panel">
    <div class="sb-banner">${shipImg(m.hull)}<div><small>${esc(h.code)}　/　${esc(h.role)}</small><h2>${esc(h.name)}</h2></div>
      <div class="sb-right"><small>${b.docked?'停靠中':'太空作业'}　·　普通货舱剩余</small><b>${num(b.room)} m³</b></div></div>
    <div class="sb-tabs" role="group" aria-label="选择专用舱">${buttons.join('')}</div>
    <div class="ct-card">
    ${title(bays[selected][0], '可用 '+cubic(left))}<small>${esc(bays[selected][1]+hint)}</small>
    ${note(wait,'alert')}
    ${selected===0?berth(s,b,m,wait):stores(s,v,b,m,selected,wait)}</div>
  </div>`
}

