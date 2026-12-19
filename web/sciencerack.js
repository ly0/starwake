import { pilotingPod } from './capspec.js'
import {
  esc,
  icon,
  go,
  title,
  modify,
  pads,
  stat,
  pair,
  meter,
  pct,
  note,
  empty,
  quote,
  learn,
  item,
  loadOf,
  credit,
  option,
  jump,
} from './chartkit.js'
import { badge, preflight, dataSheet, plate } from './batchcard.js'
import { labelOf } from './fitdata.js'

import { emitterRoles, glyph, waveDetail, waveMetric } from './waves.js'

const lanes = ['高槽', '中槽']
const labels = {
  ...Object.fromEntries(Object.entries(emitterRoles).map(([k,v])=>[k,v[0]])),
  shade: '光学遮蔽',
  lunarRack:'月面取样',
  reclaimer:'残骸打捞',
  scanner: '核心扫描',
  deep: '远场扫描',
  gas: '采气',
  relic: '遗迹',
  data: '数据',
  hybrid: '双频分析',
}
const few = (s, lane) => s.products.articles.filter((x) => (x.branch === 'kit' || x.group === 'electronic') && x.stats?.rack === lane + 1)
const loadout = () => go('ship', '舰船装配', { tab: 'outfit' })
const getSeat = (d, s, i) => {
  const name = labelOf(i),
    a = item(s, Math.abs(d.slots[i]))
  const regular = s.catalog.hardware[d.base[i] & 127]
  const online = d.slots[i] > 0
  if (d.base[i])
    return `<div class="ct-existing"><span>${name}</span>${icon('tune', 19)}<b>${esc(regular.name)}</b>${go('ship', '装配环', { tab: 'outfit' }, 'text small')}</div>`
  const nameplate = `<span>${name}</span>${a ? plate(a) : icon('plus', 17)}<b>${a ? esc(a.name) : '空槽'}</b><small class="${online ? 'ct-good' : ''}">${a ? (online ? '在线' : '离线') : '可安装'}</small>`
  return nameplate
}
function seatIndex(m, part) {
  const first = (part.stats.rack - 1) * 8
  const indices = Array.from({ length: m.width[first / 8] }, (_, i) => first + i)
  return (
    indices.find((i) => Math.abs(m.slots[i]) === part.id) ??
    indices.find((i) => !m.base[i] && !m.slots[i]) ??
    indices.find((i) => !m.base[i]) ??
    first
  )
}
// The receiver bank shares the real mid sockets, stock and service
// quote with exploration equipment. No extra virtual sockets are created.
export function source(s,v){return {item:v.product||7340}}
export function change(key,el,c){if(key==='instrument')c.v.product=Number(el.value)}
export function render(s,v,b){
  const installed=b.pages.instruments?.slots?.find(k=>item(s,Math.abs(k))?.group==='electronic')
  const product=item(s,v.product)?.group==='electronic'?v.product:Math.abs(installed)||7340
  return instruments(s,{...v,product},b,true)
}
function grades(s,rows,a,pos){
  return `<div class="ew-grades">${rows.filter(n=>n.role===a.role).map(n=>{
    const label=['','标准 I','改进 II','势力'][n.tier]
    const cost=n.stats.cpu+' tf · '+n.stats.mw+' MW'
    return modify(`${plate(n,'',false)}<span><small>${label}</small><b>${waveMetric(n)}</b></span><small>${cost}</small>`,
      {product:n.id,kitSlot:pos},a.id===n.id?'selected':'')
  }).join('')}</div>`
}
export function instruments(s, v, b, bank=false) {
  if (pilotingPod(s)) return empty('太空舱没有装备槽', 'ship', '请先登上舰船，再安装舰载设备。')
  const m = b.pages.instruments
  if (!m) return empty('同步装配清单')
  if (!m.fitted)
    return `<div class="ct-pad">${empty('该舰尚未启用装备槽位', 'equipment', '在舰船装配中启用槽位后，舰载设备可以使用空闲的高槽和中槽。')}${loadout()}</div>`
  const requested = item(s, v.product)
  const seed = (requested?.branch === 'kit'||requested?.group==='electronic') && requested.stats?.rack ? requested : item(s, 7067)
  const pos = Number.isInteger(v.kitSlot) && v.kitSlot >= 0 && v.kitSlot < 16 ? v.kitSlot : seatIndex(m, seed)
  if (pos%8>=m.width[pos>>3]) return `<div class="ct-pad">${empty('当前舰型没有可用的'+lanes[pos>>3])}${loadout()}</div>`
  const lane = pos >> 3,
    has = m.slots[pos],
    occupied = m.base[pos]
  const rows = few(s, lane),
    current = item(s, Math.abs(has))
  const a = rows.find((n) => n.id === v.product) || current || rows[0]
  const electronic=a.group==='electronic'
  const installed=m.slots.findIndex((n,i)=>i!==pos && n && item(s,Math.abs(n))?.role===a.role)
  const exclusive=electronic&&['surge','resolve'].includes(a.role)&&installed>=0?labelOf(installed)+' 已装配同类设备':''
  const same = a.id === current?.id
  const field = !b.docked
  const blocked = occupied
    ? '请先在装配环卸下常规装备'
    : !field
      ? ''
      : b.service
        ? b.service.blocked || ''
        : '请停靠空间站或接近整备设施至 2,500 m'
  const station = loadOf(b.stock, a.id),
    cargo = loadOf(b.cargo, a.id)
  const spec = a.stats
  const enough = a.need.every(([skill, lvl]) => b.ranks[skill] >= lvl)
  const incompatible =
    spec.specialist && m.hull !== 3 ? '限折镜舰型' : spec.heavyGas && m.hull !== 2 ? '需要凿岩鲸级矿船' : ''
  const choose = station ? 'vault' : cargo || field ? 'cargo' : 'buy'
  const operation = has ? '替换' : '安装'
  const why = blocked || exclusive || incompatible || (field && !same && !cargo ? '请先将这件设备装入货舱' : '')
  const needStock = a.field && !same && !station && !cargo
  const action = needStock? pads(learn(a.id,'查询玩家卖单','primary')) : same
    ? pads(
        quote(
          has > 0 ? '离线' : '上线',
          has > 0 ? 'rackOff' : 'rackOn',
          { slot: pos },
          a.id,
          'primary',
          blocked,
        ),
        quote(field ? '卸入货舱' : '卸入机库', 'rackLeave', { slot: pos }, a.id, '', blocked),
      )
    : pads(
        ...[
          ...(station ? ['vault'] : []),
          ...(cargo || field ? ['cargo'] : []),
          ...(field||a.field ? [] : ['buy']),
        ].map((mode) =>
          quote(
            mode === 'buy'
              ? '购买并' + operation
              : mode === 'vault'
                ? '从机库' + operation
                : '从货舱' + operation,
            'rackMount',
            { slot: pos, mode },
            a.id,
            mode === choose ? 'primary' : '',
            why || (!enough ? '技能不足，可离线安装' : ''),
          ),
        ),
        quote(
          choose === 'buy' ? '购入并离线安装' : '离线安装',
          'rackDark',
          { slot: pos, mode: choose },
          a.id,
          '',
          why,
        ),
      )
  const use = (name, n, t, u) =>
    pair(name, n + ' / ' + t + ' ' + u) + meter(pct(n, t), n >= t ? 'ct-gold' : '')
  const active = s.catalog.hulls[m.hull]
  const slots = lanes
    .map(
      (label, k) => !k&&bank?'':`<div class="ct-racklist">${title(label, k ? (bank?'装配在当前舰船':'电子战　/　数据　/　遗迹') : '勘探　/　采气　/　打捞')}
  ${Array.from({ length: m.width[k] }, (_, i) => {
    const j = i + k * 8
    const content = getSeat(m, s, j)
    if (m.base[j]) return content
    if (!bank&&item(s,Math.abs(m.slots[j]))?.group==='electronic')
      return jump('electronic',content,{kitSlot:j,product:Math.abs(m.slots[j])},'ct-kitseat')
    if (bank&&m.slots[j]&&item(s,Math.abs(m.slots[j]))?.group!=='electronic')
      return jump('survey',content,{kitSlot:j,product:Math.abs(m.slots[j]),signalPane:'gear'},'ct-kitseat')
    return modify(
      content,
      { kitSlot: j, product: Math.abs(m.slots[j]) || (electronic&&k===1?a.id:0) },
      'ct-kitseat' + (pos === j ? ' selected' : ''),
    )
  }).join('')}</div>`,
    )
    .join('')
  const detail = `<div class="ct-card ct-gearbank">
   ${title(labelOf(pos), current ? esc(current.name) : '待安装')}
   ${!bank&&lane===1?pads(jump('electronic','电子战设备',{kitSlot:pos,product:7340})):''}
   ${electronic?`<div class="ew-selector">${Object.entries(emitterRoles).map(([key,[label,color]])=>{
     const type=rows.find(x=>x.role===key&&x.tier===a.tier)
     return modify(`<i style="color:${color}">${glyph(key,17)}</i>${label}`,{product:type.id,kitSlot:pos},'ew-picker'+(key===a.role?' chosen':''))
   }).join('')}</div>`:''}
   ${bank?grades(s,rows,a,pos):option(
     { ...v, fields: {} },
     'instrument',
     rows.filter(n=>electronic?n.role===a.role:n.group!=='electronic').map((n) => [n.id, electronic?(n.tier===3?'势力':'T'+n.tier)+'　/　'+n.name:labels[n.role]+'　/　'+n.name]),
     a.id,
     electronic?'选择电子战设备型号':'选择勘探设备',
   )}
   ${badge(s, a, true)}
   ${preflight(s, b, a)}
   ${note(why, 'caution')}
   ${!enough ? note('技能不足时可离线安装。满足要求后可在此上线。', 'caution') : ''}
   ${pair('本站机库　/　随舰货舱', station + '　/　' + cargo)}
   ${needStock?note('港务不直接出售此设备。请从玩家市场或物资来源获取，随后从机库或货舱装配。','caution'):!same && choose === 'buy' ? pair('港务供货价', credit(a.price), 'ct-gold') : ''}
   ${action}
   ${pads(learn(a.id, '市场订单', 'text small'), jump('cargo', '物资库存', { product: a.id }, 'text small'))}
   ${electronic&&!bank?waveDetail(a):''}
   ${dataSheet(s, a)}
   ${electronic?note('离港后点击中槽或按 Alt + F'+(pos%8+1)+' 循环启动，右键可选仅运行一轮。'):a.role==='reclaimer'?note('锁定无声织群残骸后，按对应高槽快捷键启动打捞。每 10 秒尝试一次，重新按键即可停止。取货范围为 2.5 km，单独计算。'):a.role==='lunarRack'?note('一台测样台占一个高槽。携带月面取样探针，抵达卫星后将船头对准月面再释放。'):a.role === 'gas' ? note('每级云气采集允许安装一台。常规采集器还需一个炮台挂点。进入 1.5 km 后锁定云气并启动。') : a.stats.rack === 1 ? note('全舰共用一套阵列。核心探针适合搜寻自然信号，远场探针需要专用探测阵。') : note('靠近并锁定密封节点后启动分析仪。多件可用时优先选择强度高的设备。')}
 </div>`
  if (bank) {
    const key='Alt + F'+(pos-7)
    const h=active.line==='DT'?2:0
    return `<div class="ct-top ew-top"><div><strong>${esc(active.name)}　/　电子战</strong><small>${esc(active.family)} · ${b.docked?'停靠中':b.service?'现场整备':'航行中'}　/　核心稳定 ${h} 点</small></div>
    ${pads(loadout(),jump('market','市场订单',{product:a.id}),jump('survey','勘探装配',{signalPane:'gear',product:7067}))}</div>
    <div class="ct-dual ct-science ew-workbench"><div>
    <div class="ct-card ct-shipmeter">${use('CPU',m.usedCPU,m.cpu,'tf')}${use('能量栅格',m.usedPG,m.pg,'MW')}
      ${b.service?pair('现场整备',esc(b.service.title)):''}</div>
    <div class="ct-card ct-surveysockets">${slots}</div>
    <div class="ew-now">${waveDetail(a)}
    ${note(`${key} 控制中槽 ${pos-7}。主动干扰会触发交战计时，锁定目标会解除系留。`)}</div>
    </div><div>${detail}</div></div>`
  }
  return `<div class="ct-dual ct-science"><div><div class="ct-card ct-shipmeter">
   ${title(esc(active.name), b.docked ? '停靠中' : b.service ? '现场整备' : '航行中')}
   ${b.service ? pair('现场整备', esc(b.service.title)) + note('卸下的设备直接进入随舰货舱。') : ''}
${use('CPU', m.usedCPU, m.cpu, 'tf')}${use('能量栅格', m.usedPG, m.pg, 'MW')}
   ${pair('炮台挂点', m.turrets + ' / ' + m.total)}
   ${electronic?pads(loadout(),modify('探针与勘探',{kitSlot:undefined,product:7067})):pads(loadout(), quote('补齐套装', 'supplyScan', {}, 0, '', b.docked ? '' : '请停靠空间站'), modify('探针阵列', { signalPane: 'scan' }))}
 </div>
 <div class="ct-card ct-surveysockets">${slots}</div></div><div>${detail}
 ${electronic?'':`<div class="ct-card">${title('探针储备', '随舰货舱')}
  <div class="ct-stats">${stat('核心探针', count(s, b.cargo, 'probe'))}${stat('远场探针', count(s, b.cargo, 'tracker'))}${stat('单阵列', '4–8 枚')}</div>
  ${pads(learn(7065, '采购核心探针'), learn(7066, '采购远场探针'))}</div>`}</div></div>`
}
function count(s, pile, role) {
  return (
    s.products.articles
      .filter((x) => x.branch === 'kit' && x.role === role)
      .reduce((n, x) => n + loadOf(pile, x.id), 0) + ' 枚'
  )
}
