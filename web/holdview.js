import { vehicleSpec } from './capspec.js'
import { icon, num, escapeHTML as esc } from './icons.js'
import { tile as partTile } from './fitmedia.js'
import { good, shipImg, deadline, loc } from './ui.js'
import { product, recipeFor } from './controls.js'
import { systemOf, gridOf, stars, portName } from './galaxy.js'
import { installation } from './installation.js'
import { portDesign } from './dockplans.js'
import { sum, maxUnits, freeUnits, inventoryRows, selection } from './holdplan.js'

const tool = (action, label, glyph, pressed, hint = label) =>
  `<button type="button" data-store="${action}" title="${esc(hint)}" aria-label="${esc(label)}"${pressed == null ? '' : ' aria-pressed="' + pressed + '"'}>${glyph ? icon(glyph, 15) : ''}<span>${label}</span></button>`
const shortcut = (action, label, glyph, extra = '') =>
  `<button type="button" class="hold-link" data-store="${action}" ${extra}>${glyph ? icon(glyph, 14) : ''}${label}</button>`
const pct = (n, cap) => Math.max(0, Math.min(100, (n * 100) / Math.max(1, cap))) + '%'

export function holdTools(d, floating, lift) {
  return `<div class="hold-tools">
    <label>${icon('search', 15)}<input id="holdSearch" type="search" maxlength="32" aria-label="搜索两边货物" placeholder="货名或类别" autocomplete="off" value="${esc(d.filter)}"></label>
    <select id="holdSort" aria-label="货物排序" title="选择货物排序方式">${[
      ['index', '默认'],
      ['units', '数量↓'],
      ['value', '估价↓'],
      ['family', '类别'],
    ]
      .map(([key, title]) => `<option value="${key}"${d.sort === key ? ' selected' : ''}>${title}</option>`)
      .join('')}</select>
    ${tool('list', d.list ? '图标' : '清单', d.list ? 'overview' : 'log', null, d.list ? '切换为图标' : '切换为清单，查看分类和估价')}
    ${tool('empty', '空项', null, d.empty, '显示尚无库存的货品')}
    ${tool('multi', '多选', 'check', d.multi, '选择同一侧的多项货物。也可以用 Ctrl 或 ⌘ 点选')}
    ${lift ? tool('lift', '货梯', 'lift', null, '查看实景货梯和最近一次装卸回放') : ''}
    ${floating ? '' : tool('detach', '分离窗口', 'expand', null, '分离为独立货舱 [Alt + Shift + C]')}
  </div>`
}

function tile({ i, g, count, available, value }, selected, side, list) {
  const reserved = count - available
  const tip =
    g.name +
    ' · ' +
    g.family +
    '　' +
    num(count) +
    ' m³' +
    (reserved ? '，挂单占用 ' + num(reserved) + ' m³' : '') +
    (value ? '　约 ' + num(value) + ' CR' : '') +
    '\n' +
    g.description
  return `<button type="button" class="store-tile hold-stack${selected ? ' chosen' : ''}${count ? '' : ' vacant'}" data-store="select" data-key="${side}-${i}" data-item="${i}" title="${esc(tip)}" aria-label="${esc(g.name + ' × ' + num(count))}" aria-pressed="${selected}">
    ${good(i, g.name)}<span>${esc(g.name)}</span>${list ? `<small>${esc(g.family)}</small>` : ''}
    <b>${num(count)}</b>${list ? `<em>${value ? num(value) : '—'}</em>` : ''}
    ${reserved ? `<i title="同港挂单已占用 ${reserved} m³">${icon('lock', 12)}${num(reserved)}</i>` : ''}
  </button>`
}

function vacant(v, side, filtered) {
  const ship = side === 'ship'
  const title = filtered ? '没有匹配的货品' : ship ? '暂无随舰物资' : '本港暂无库存'
  const detail = filtered
    ? '换个货名或类别试试'
    : !v.docked
      ? ship
        ? '到矿带采集，或停靠空间站采购'
        : '停靠后可存取货物'
      : ship
        ? '将仓库里的货物拖到这里装船'
        : '将随舰物资拖到这里寄存'
  const action = filtered
    ? shortcut('clear', '清除搜索')
    : ship
      ? v.docked
        ? shortcut('market', '前往市场', 'market')
        : shortcut('mine', '选择矿脉', 'mine')
      : shortcut('assets', '星际资产', 'location')
  return `<div class="hold-vacant">${icon(filtered ? 'search' : ship ? 'cargo' : 'building', 32)}
    <strong>${title}</strong><span>${detail}</span>${action}</div>`
}
function sealedLoad(action, label, units, dest, until) {
  const place = dest ? '送往 ' + dest : '正在核对收件站…'
  return `<button type="button" class="hold-seal" data-store="${action}" title="${esc(place)} · 查看运输委托">
    ${icon('lock', 17)}
    <span>${label}　${num(units)} m³</span>${deadline({ until })}
    <strong>${esc(place)}</strong>
  </button>`
}

function protectedLoads(s, v) {
  const c = s.brief.career,
    parcel = c.task
  const loads = []
  if (s.brief.printCargo) loads.push(shortcut('drawings', '随舰蓝图 ' + num(s.brief.printCargo) + ' m³', 'infoBook'))
  if (v.reserved) loads.push(shortcut('quay', '挂单 ' + num(v.reserved) + ' m³', 'lock'))
  if (parcel?.units) {
    // Port 0 is a real delivery address, even for two stops in the same system.
    const dest = parcel.ports?.to != null ? portName(parcel.ports.to) : loc(parcel.dest)
    loads.push(sealedLoad('task', '密封快件', parcel.units, dest, parcel.until))
  }
  if (s.self.manifest) {
    const bill = s.freight?.active
    const dest = bill?.id === s.self.manifest ? portName(bill.dest) : null
    loads.push(sealedLoad('freight', '保税货箱', s.self.sealed, dest, s.self.arrival))
  }
  if (c.reserve) loads.push(shortcut('reserve', '领取潮汐结晶 × ' + num(c.reserve), 'plus'))
  return loads.join('')
}

// Books have their own consumption and location rules. They appear
// beside ordinary stacks but may never enter a goods-only trade packet.
function skillStacks(s, v, d, ship) {
  const books = s.brief.career.books
  const counts = ship ? books?.hold : books?.depots?.[v.port]
  const shown = []
  let total = 0
  if (s.features?.skillbooks && counts) {
    const filter = d.filter.trim().toLowerCase()
    counts.forEach((n, i) => {
      if (!n) return
      total += n
      const g = s.catalog.skills[i]
      if (filter && !['技能书', g.name, g.group].join(' ').toLowerCase().includes(filter)) return
      const stored = ship || v.docked
      const tip = stored ? '点击查看技能书，右键注入' : '请在该空间站停靠后注入'
      shown.push(`<button type="button" class="hold-book" data-store="book" data-skill="${i}" title="${tip}">
        ${icon('infoBook', 19)}<span>${esc(g.name)}<small>技能书　·　${esc(g.group)}</small></span>
        <b>× ${n}</b>${icon('right', 13)}</button>`)
    })
  }
  return { total, html: shown.join(''), count: shown.length }
}

function partStacks(s, v, d, ship) {
  const parts = ship ? s.brief.career.equipment?.cargo : v.parts
  let total = 0
  const shown = []
  if (s.features?.equipmentMarket && parts) {
    const filter = d.filter.trim().toLowerCase()
    parts.forEach((n, i) => {
      if (!n) return
      const g = s.catalog.hardware[i]
      total += n * g.volume
      if (filter && !['装备', g.name, g.category].join(' ').toLowerCase().includes(filter)) return
      shown.push(`<button type="button" class="hold-book hold-gear" data-store="gear" data-gear="${i}" title="${esc(g.name)} · 查看装备与转运">
        ${partTile(i)}<span>${esc(g.name)}<small>装备　·　${num(n * g.volume)} m³</small></span>
        <b>× ${num(n)}</b>${icon('right', 13)}</button>`)
    })
  }
  return { total, html: shown.join(''), count: shown.length }
}
function standardGoods(s,v,d,side){
  const filter=d.filter.trim().toLowerCase(),items=[]
  let total=0
  for (const g of v.parcels||[]){
    const n=g[side]
    if(!n) continue
    total+=n*g.volume
    const kind={hull:'舰船',pack:'补给',book:'技能书',plate:'原件'}[g.kind]
    if(filter && !['包装',kind,g.name].join(' ').toLowerCase().includes(filter))continue
    const image=g.kind==='hull'?shipImg(g.item):g.kind==='book'?icon('infoBook',22):partTile(g.item+(g.kind==='pack'?21:0))
    items.push(`<button type="button" class="hold-book hold-gear" data-store="standard" data-product="${g.key}" title="${esc(g.name)} · 包装商品与转运">
    ${image}<span>${esc(g.name)}<small>包装${kind} · ${num(n*g.volume)} m³</small></span>
    <b>× ${num(n)}</b>${icon('right',13)}</button>`)
  }
  return {html:items.join(''),total,count:items.length}
}
function serialStock(v,d,ship){
  const q=d.filter.trim().toLowerCase()
  let total=0
  const items=(v.prisms||[]).filter(f=>f.ship===ship).filter(f=>{
    total+=f.volume
    return f.name.toLowerCase().includes(q)
  })
  const html=items.map(f=>`<button type="button" class="hold-book hold-gear" data-store="refraction" data-serial="${f.serial}" title="${esc(f.name)} · 检视实际属性">
  <img width="32" height="32" src="/art/mill/${f.art}.webp" alt=""><span>${esc(f.name)}<small>${f.locked?'合同封存':'重构设备'}　·　${num(f.volume)} m³</small></span><b>× 1</b>${icon('right',13)}</button>`).join('')
  return {html,count:items.length,total}
}
export function holdPane(s, v, d, side) {
  const ship = side === 'ship'
  const active = side === d.side
  const rows = inventoryRows(
    v,
    s.catalog,
    side,
    d.filter,
    d.sort,
    active && d.explicit ? d.item : -1,
    d.empty,
  )
  const books = skillStacks(s, v, d, ship),
    parts = partStacks(s, v, d, ship),
    packs = standardGoods(s,v,d,side),serials=serialStock(v,d,ship)
  const total = ship ? v.used : sum(v.vault) + books.total + parts.total + packs.total + serials.total
  const worth = sum(v[side].map((n, i) => n * v.bid[i]))
  const name = ship ? vehicleSpec(s.catalog, v.class).name : portName(v.port)
  const way = gridOf(v.port),
    star = stars[systemOf(v.port)]
  const model = !ship && portDesign(star, way, installation(star, way, s.catalog).variant)
  const photo = ship ? shipImg(v.class) : `<img class="store-yard" src="media/plan/port${model}.webp" alt="">`
  const loads = (ship ? protectedLoads(s, v) : '') + serials.html + books.html + parts.html + packs.html
  const sealed = ship && (s.self.manifest || s.brief.career.task?.units)
  const amount = ship ? num(total) + ' / ' + num(v.capacity) : num(total)
  const label = ship ? '随舰货舱' : '港内仓库'
  return `<section class="hold-bin${active ? ' hold-active' : ''}" data-bin="${side}" aria-label="${label}">
    <div class="hold-head">
      ${photo}<button type="button" data-store="focus" aria-label="${label}" title="${esc(name)}"><span>${label}</span><strong>${esc(name)}</strong></button>
      <div class="hold-amount"><strong>${amount} <small>m³</small></strong>
        <span title="按本港收购价估算可交易物资，不含装备、包装商品、技能书、密封快件和保税货箱">≈ ${num(worth)} CR</span></div>
      ${ship ? `<div class="hold-meter" aria-label="已用舱位 ${amount} m³"><i style="width:${pct(total, v.capacity)}"></i><u></u></div>` : ''}
    </div>
    <div class="hold-caption"><span>${d.filter ? '筛选出 ' : ''}${rows.filter((r) => r.count).length + books.count + parts.count + packs.count + serials.count} 种${sealed ? '散货' : ''}</span>
      <span>${ship ? '可用舱位 ' + num(v.capacity - v.used) + ' m³' : v.docked ? '已停靠' : '仅查看'}</span>
      ${rows.some((r) => r.available > 0) ? shortcut('all', '全选', null) : ''}
      ${ship && !d.filter ? `<button type="button" data-store="unload" data-do="warehouse" title="仅卸下可转移的散货，技能书与装备单独存取" ${!v.docked || !v.ship.some((n, i) => freeUnits(v, 'ship', i) > 0) ? 'disabled' : ''}>全部卸货</button>` : ''}
      ${!ship ? shortcut('assets', '全部星港') : ''}
    </div>
    <div class="hold-rack${d.list ? ' hold-table' : ''}" data-rack="${side}">
      ${loads ? `<div class="hold-loads">${loads}</div>` : ''}
      ${rows.length && d.list ? '<div class="hold-labels"><span>货品</span><span>类别</span><span>数量</span><span>估价 · CR</span></div>' : ''}
      ${rows.length ? rows.map((row) => tile(row, active && d.ids.includes(row.i), side, d.list)).join('') : serials.count || books.count || parts.count || packs.count || (sealed && !d.filter) ? '' : vacant(v, side, !!d.filter)}
    </div><div class="hold-target"></div>
  </section>`
}

export function holdInfo(s, v, d, busy) {
  const i = d.item,
    g = s.catalog.goods[i],
    ship = d.side === 'ship'
  const many = d.ids.length > 1
  const have = sum(d.ids.map((k) => freeUnits(v, d.side, k)))
  const max = many ? have : maxUnits(v, d.side, i)
  const forecast = selection(v, d.side, d.ids)
  const error = busy
    ? '正在装卸'
    : !v.docked
      ? '停靠后可装卸'
      : many
        ? forecast.reason
        : !have || !d.ids.length
          ? '没有可用库存'
          : max < 1
            ? ship
              ? '超出港内上限'
              : '货舱已满'
            : ''
  const images = d.ids
    .slice(0, 3)
    .map((n) => good(n, s.catalog.goods[n].name))
    .join('')
  const name = many ? '已选 ' + d.ids.length + ' 种货物' : d.ids.length ? g.name : '选择货物'
  const detail = many
    ? d.ids.map((n) => s.catalog.goods[n].name).join('、')
    : d.ids.length
      ? g.family + '　/　' + (v.bid[i] ? '本港收购 ' + num(v.bid[i]) + ' CR' : '绑定物资')
      : '点选货品查看详情'
  const recipe = recipeFor(s, 'good', i)
  const uses = s.catalog.recipes.findIndex((r) => r.inputs[i] > 0)
  const current = !many && d.ids.length > 0
  const industry =
    current && (recipe >= 0 || uses >= 0)
      ? shortcut(
          'design',
          recipe >= 0 ? '制造' : '用作原料',
          'industry',
          'data-index="' + (recipe >= 0 ? recipe : uses) + '"',
        )
      : ''
  const processable=ship&&s.features?.workshop&&!busy&&d.ids.length>0&&d.ids.every(k=>k>=0&&k<=3&&freeUnits(v,d.side,k)>0)
  const process=processable?shortcut('compress',many?'批量压缩':'压缩','quarry'):''
  const market = current && g.tradable ? shortcut('market', '市场详情', 'market') : ''
  const sale = s.features?.shipMarket && v.docked && current && have && g.tradable && !ship ? shortcut('listGoods', '仓库挂单', 'market') : ''
  const job = current && ship && have && g.tradable ? shortcut('issue', '委托运输', 'cargo') : ''
  const use =
    current && ship && have && (i === 14 || i === 15) && !v.docked
      ? shortcut('consume', '使用补给', 'plus')
      : ''
  const start = Math.max(1, max)
  return `<div class="hold-info" data-key="${d.side}-${d.ids.join('-')}-${d.selection}-${v.port}-${v.class}">
    <div class="hold-summary">
      <span class="hold-icons">${images || icon('cargo', 23)}</span>
      <div><strong>${esc(name)}</strong><span title="${esc(detail)}">${esc(detail)}</span></div>
      <div class="hold-stock"><span>随舰　<b>${num(sum(d.ids.map((n) => v.ship[n])))}</b></span>
      <span>本港　<b>${num(sum(d.ids.map((n) => v.vault[n])))}</b></span></div>
    </div>
    <div class="hold-command">
      ${
        many
          ? `<strong>${num(have)} m³</strong>`
          : `<label>数量 <input id="moveQty" type="number" min="1" max="${start}" step="1" aria-label="转移数量" value="${start}" inputmode="numeric" ${error ? 'disabled' : ''}></label>
        <button type="button" data-store="full" ${error ? 'disabled' : ''} title="最大可转移量">最大</button>`
      }
      <button type="button" data-store="move" data-do="move" class="hold-primary" ${error ? 'disabled' : ''} title="${error || (ship ? '存入本港' : '装船')}">${icon(ship ? 'right' : 'left', 15)}${many ? '整批' : ''}${ship ? '存入本港' : '装船'}</button>
    </div>
    <div class="hold-detail">${current ? esc(g.description) : many ? esc(detail) : ''}</div>
    <div class="hold-actions">${process}${market}${sale}${industry}${job}${use}
      ${!v.docked ? shortcut('dock', '返回空间站', 'dock') : ''}
      ${s.exchange?.clearing ? shortcut('settle', '提取 ' + num(s.exchange.clearing) + ' CR', 'wallet') : ''}
      ${many ? shortcut('clearSelection', '取消选择', 'close') : ''}
    </div>
    <div class="hold-next" aria-live="polite">${error}</div>
  </div>`
}

export function loadMeter(v, next) {
  const a = pct(Math.min(v.used, next), v.capacity)
  const b = pct(Math.max(v.used, next), v.capacity)
  return `<div class="hold-calculation${next > v.capacity ? ' over' : ''}">
    <span>随舰　${num(v.used)} → <b>${num(next)}</b> / ${num(v.capacity)} m³</span>
    <div class="hold-meter"><i style="width:${a}"></i><u style="left:${a};width:calc(${b} - ${a})" class="${next < v.used ? 'out' : ''}"></u></div>
  </div>`
}

export function orderRows(s, v, o) {
  const rows = o.needs
    ? o.needs.flatMap((n, i) => {
        const line = o.stow.lines.find((l) => l.item === i)
        return n || line ? [{ item: i, move: line?.move || 0 }] : []
      })
    : o.stow.lines
  return `<div class="hold-lines">
    <div><span>货物</span><span>随舰可用</span><span>本港</span><span>${o.needs ? '所需' : '随舰变动'}</span></div>
    ${rows
      .map(({ item: i, move }) => {
        const n = o.missing?.[i] || 0
        const label = move > 0 ? '装船 +' : move < 0 ? '卸下 −' : '已备齐'
        return `<div><span>${good(i)}${esc(s.catalog.goods[i].name)}</span>
        <span>${num(freeUnits(v, 'ship', i))}</span><span>${num(v.vault[i])}</span>
        <span class="${n ? 'short' : move < 0 ? 'release' : 'supply'}">${o.needs ? num(o.needs[i]) + '　' : ''}${n ? '缺 ' + num(n) : label + (move ? num(Math.abs(move)) : '')}</span></div>`
      })
      .join('')}
  </div>`
}
export function recipeHeading(s, id, count) {
  const { image, meta } = product(s, id)
  return `<div class="hold-product">${image}<span>${esc(meta.name)}　× ${count} 批</span></div>`
}
