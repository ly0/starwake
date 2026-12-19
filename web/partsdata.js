// Market and hangar share the part IDs used by the fitting simulator. A
// shopping list is derived from the draft each time, never a stock cache.
import {
  actual,
  bill,
  chooseHead,
  counts,
  free,
  idOf,
  incompatibility,
  localUnits,
  pack,
  trialSeat,
  unpack,
  slots,
} from './fitdata.js'
import { fmt, inspectFit, initialModes, missing, numbers } from './fitphysics.js'
import { herePort, portName } from './galaxy.js'
import { items, roman } from './ui.js'
import { num } from './icons.js'

export const editions = {
  one: '科技 I',
  two: '科技 II',
  compact: '紧凑型',
  enduring: '持久型',
  restrained: '受限型',
  focused: '聚焦型',
  optimized: '增效型',
  scoped: '远距型',
  fleet: '势力型',
}
export function variant(g, id) {
  return free(id)
    ? '民用'
    : g.series === 5 && g.edition === 'restrained'
      ? '轻量型'
      : g.edition === 'restrained'
        ? '低辐射型'
        : editions[g.edition] || (!g.cost ? '制造型' : '标准型')
}
export const company = (s, g) => s.catalog.workshops[g.corp - 1]
export const series = (g, id) => g?.series || id
export const based = (s, id) => series(s.catalog.hardware[id], id)
export const relation = (s, id) =>
  s.catalog.hardware.flatMap((g, j) => (j && based(s, id) === series(g, j) ? [j] : []))
export const training = (s, g) =>
  g.requires ? s.catalog.skills[g.requires[0]].name + ' ' + roman[g.requires[1]] : '无额外要求'
export const wallet = (s, corp) => s.brief.career.equipment?.loyalty?.[corp - 1] || 0
export const rarity = (g) =>
  g.corp ? 'fleet' : g.edition === 'two' ? 'two' : g.edition && g.edition !== 'one' ? 'named' : 'core'
export function label(s, g, id) {
  return free(id)
    ? '初始配备'
    : g.corp
      ? g.lp + ' LP + ' + num(g.cost) + ' CR'
      : g.cost
        ? num(g.cost) + ' CR'
        : '工业制造'
}
export const listingPrice = (g) => (!g.corp && g.cost ? Math.floor((g.cost * 45) / 100) : 0)
export function selected(s, v) {
  if (v.item > 0 && s.catalog?.hardware?.[v.item]) return v.item
  if (v.page === 'cargo') {
    const c = s.brief?.career?.equipment
    const k = s.brief?.parts?.findIndex((n) => n > 0) ?? -1
    if (k > 0) return k
    const u = c?.cargo?.findIndex((n) => n > 0) ?? -1
    if (u > 0) return u
  }
  return 77
}
export function warehouse(s, v) {
  const data = s.parts?.sector === herePort(s) ? s.parts : null
  const equipment = s.brief.career.equipment || {}
  const aligned = !!data && data.order === (equipment.order || 0)
  const stock = data && data.order >= (equipment.order || 0) ? data.stock : localUnits(s)
  const cargo = equipment.cargo || []
  const fitted = [],
    sum = [],
    units = [],
    remote = [],
    listed = []
  for (const [i, str] of (equipment.ships || []).entries()) {
    const plan = unpack(s, str)
    if (!plan) continue
    plan.slots.forEach((raw, j) => {
      if (!raw) return
      const id = idOf(raw)
      sum[id] = (sum[id] || 0) + 1
      const paid = !!(equipment.paid?.[i] & (1 << j))
      if (paid) units[id] = (units[id] || 0) + 1
      fitted.push({ id, hull: i, slot: j, paid, off: raw >= 128 })
    })
  }
  for (const r of data?.assets || []) remote[r.item] = (remote[r.item] || 0) + r.units
  for (const r of data?.open || []) if (r.side === 'sell') listed[r.item] = (listed[r.item] || 0) + r.units
  const all = (id) =>
    (stock[id] || 0) + (cargo[id] || 0) + (sum[id] || 0) + (remote[id] || 0) + (listed[id] || 0)
  return { data, stock, cargo, equipment, fitted, sum, units, remote, listed, aligned, all }
}

export function catalogRows(s, v, box) {
  const query = (v.term || '').trim().toLowerCase().split(/\s+/).filter(Boolean)
  const rows = []
  for (const [k, g] of s.catalog.hardware.entries()) {
    if (!k) continue
    if (v.rack >= 0 && v.rack !== g.position) continue
    if (v.filter === 'have' && !box.all(k)) continue
    if (v.filter === 'ready' && missing(s, g)) continue
    if (v.filter === 'studio' && g.corp !== v.corp) continue
    if (['fleet', 'two', 'named'].includes(v.filter) && v.filter !== rarity(g)) continue
    const root = s.catalog.hardware[based(s, k)]
    const text = [
      g.name,
      g.category,
      root.name,
      variant(g, k),
      company(s, g)?.name,
      slots[g.position],
      g.active === 'boost' ? '推进器 ' + (k === 19 ? 'MWD' : 'AB') : '',
      g.active === 'emitter' ? '交战 武器' : '',
      g.active === 'mine' ? '采矿' : '',
      g.corp ? '忠诚 势力 LP faction' : g.edition === 'two' ? 'T2 tech 2' : '',
      training(s, g),
    ]
      .join(' ')
      .toLowerCase()
    if (!query.every((q) => text.includes(q))) continue
    rows.push(k)
  }
  const weight = (k) => {
    const group = [32, 19, 5, 42, 30, 28, 17, 37, 39].indexOf(based(s, k))
    return (
      (group < 0 ? 100 + s.catalog.hardware[k].position * 100 + based(s, k) : group) * 1000 +
      (free(k) ? 800 : k)
    )
  }
  return rows.sort((a, b) => weight(a) - weight(b))
}

// Put a family member in the same slot for a like-for-like comparison.
// If no free slot exists, name the part that would be replaced. The plan
// remains a simulation until the separate fitting invoice is accepted.
export function trial(s, id, preferred, source) {
  const plan = source ? { ...source, slots: source.slots.slice() } : actual(s),
    g = s.catalog.hardware[id]
  const reason = incompatibility(s, plan.hull, id)
  if (reason) return { reason }
  const { indices: allowed, where: idx } = trialSeat(s, plan, id, preferred)
  if (idx == null) return { reason: '当前舰型没有相应槽位' }
  const previous = idOf(plan.slots[idx])
  // Compare the selected drive, even when another propulsion module
  // is fitted. A single drive is active on each side of the comparison.
  const sample = () => {
    const modes = initialModes(s, plan)
    if (g.active === 'boost' && modes[idx] && s.catalog.hardware[plan.slots[idx]]?.active === 'boost')
      modes[idx] = 2
    return numbers(s, plan, modes)
  }
  const before = sample()
  plan.slots[idx] = id
  chooseHead(plan)
  const after = sample()
  return { previous, idx, allowed, before, after, plan, code: pack(plan) }
}

export function basket(s, v, box) {
  const plan = v.basket && unpack(s, v.basket)
  if (!plan) return null
  const ctx = { ...s, brief: { ...s.brief, parts: box.stock, partsPort: herePort(s) + 1 } }
  const q = bill(ctx, plan, inspectFit(s, plan))
  const rows = []
  for (const [id, count] of counts(plan)) {
    const g = s.catalog.hardware[id]
    const n = Math.max(0, count - q.stock[id])
    rows.push({
      id,
      count,
      n,
      avail: Math.min(count, q.stock[id]),
      unit: g.cost,
      locked: !!(g.corp || !g.cost),
    })
  }
  const comparison = box.data?.basket
  const offers =
    s.features?.stationQuotes && box.aligned && comparison?.plan === v.basket ? comparison.quotes : []
  const choice = offers.find((a) => a.port === v.delivery) || offers[0]
  const map = new Map((choice?.rows || []).map((line) => [line.item, line]))
  const current =
    choice &&
    rows.every((r) => r.n === (map.get(r.id)?.need || 0)) &&
    map.size === rows.filter((r) => r.n).length
  return {
    q,
    plan,
    rows,
    total: q.needed.reduce((m, x) => m + x.cost, 0),
    offers,
    offer: current ? choice : null,
    map,
  }
}

export function quote(s, v, box, mode, listing) {
  const id = listing?.item || selected(s, v)
  const g = s.catalog.hardware[id]
  const port = herePort(s),
    here = portName(port)
  const action = {
    buy: '采购',
    counter: '本港成品采购',
    sell: '回收',
    redeem: '兑换',
    ask: '挂出售单',
    bid: '挂收购单',
    takeAsk: '买入',
    takeBid: '卖出',
    pack: '装入货舱',
    unpack: '存入机库',
    bulk: '购买清单',
    cancel: '撤销委托',
  }[mode]
  const n = mode === 'cancel' ? listing?.units : Number(v.quantity ?? 1)
  const c = {
    op: 'partTrade',
    mode,
    item: id,
    value: n,
    origin: port + 1,
    ref: (box.equipment.order || 0) + 1,
  }
  const denied = (reason) => ({ action, reason })
  if (!s.self.docked) return denied('请先停靠空间站')
  if (!box.aligned || !g) return denied('等待本港库存同步')
  if (mode !== 'bulk' && (!Number.isInteger(n) || n < 1 || n > 10000)) return denied('请输入 1 至 10,000 件')
  if (mode !== 'bulk' && free(id)) return denied('民用配备不可交易')
  const who = company(s, g)
  const location = listing ? portName(listing.sector) : here
  const stock = box.stock[id] || 0
  const intro = [g.name + ' × ' + num(n)]
  let cost = 0,
    receive = 0
  if (mode === 'counter') {
    const q=box.data?.counter
    const source=q?.rows?.[0]
    if(!source||q.port!==port||source.item!==id||source.need!==n)return denied('正在核对本港卖单')
    if(q.blocked)return denied(q.blocked)
    if(q.missing||q.count!==n||!q.total||!q.key)return denied('本港无法整批交割')
    c.note=q.key
    c.slot=port+1
    c.price=cost=q.total
    const range=source.min===source.max?num(source.min):num(source.min)+' 至 '+num(source.max)
    intro.push(here+' · 单价 '+range+' CR')
    intro.push([source.peer?'玩家卖单 '+num(source.peer)+' 件':'',source.local?'供应处 '+num(source.local)+' 件':''].filter(Boolean).join('　'))
    intro.push('按卖价从低到高整批买入，存入本站机库。报价变化会取消整单。')
  } else if (mode === 'buy' || mode === 'redeem') {
    if (!g.cost || !!g.corp !== (mode === 'redeem')) return denied('请核对供货渠道')
    c.price = cost = n * g.cost
    if (g.corp) {
      c.slot = n * g.lp
      if (c.slot > wallet(s, g.corp))
        return denied(who.name + ' 尚缺 ' + num(c.slot - wallet(s, g.corp)) + ' LP')
      intro.push(who.name + '  ·  −' + num(c.slot) + ' LP')
    }
    intro.push('交付至 ' + location + ' · 装备机库')
  } else if (mode === 'bulk') {
    const b = basket(s, v, box)
    if (s.features?.stationQuotes) {
      const selected = b?.offer
      if (!selected) return denied('正在核对各站报价')
      if (selected.blocked) return denied(selected.blocked)
      if (!selected.count) return denied(selected.missing ? '本站缺货' : '清单已备齐')
      c.mode = 'source'
      c.item = c.value = 0
      c.target = v.basket
      c.slot = selected.port + 1
      c.note = selected.key
      c.price = cost = selected.total
      intro.length = 0
      const place = portName(selected.port)
      intro.push('交割站　' + place)
      if (port !== selected.port) intro.push('异地交割。装备留在该站，需自行提货。')
      for (const a of selected.rows) {
        const item = s.catalog.hardware[a.item]
        if (!a.amount) continue
        const source = [a.peer ? '玩家 ×' + a.peer : '', a.local ? '供应处 ×' + a.local : '']
          .filter(Boolean)
          .join('、')
        intro.push(item.name + '　' + source + '　' + num(a.amount) + ' CR')
      }
      if (selected.missing) intro.push('尚缺 ' + selected.missing + ' 件，仅结算以上现货。')
      intro.push('保留当前装配。库存或卖单变化时，整单取消。')
    } else {
      if (!b?.q.needed.length) return denied('清单中没有待采购的普通件')
      c.parts = b.q.needed.map((x) => [x.id, x.n])
      c.item = c.value = 0
      c.price = cost = b.total
      intro.length = 0
      intro.push(...b.q.needed.map((x) => x.name + ' ×' + x.n + '　' + num(x.cost) + ' CR'))
      if (b.q.locked.length) intro.push('制造件及势力件需另外取得。')
      intro.push('送入 ' + here + ' · 装备机库，保留当前装配。')
    }
  } else if (mode === 'sell') {
    if (!listingPrice(g)) return denied('该型号仅限玩家间交易')
    if (stock < n) return denied('本港可出售 ' + stock + ' 件')
    c.price = receive = listingPrice(g) * n
    intro.push('按本港回收价每件 ' + num(listingPrice(g)) + ' CR 出售')
  } else if (mode === 'pack' || mode === 'unpack') {
    const load = mode === 'pack'
    const amount = load ? stock : box.cargo[id] || 0
    if (amount < n) return denied((load ? '本港机库' : '随船货舱') + '仅有 ' + amount + ' 件')
    const freeVolume = s.self.capacity - items(s.self)
    if (load && n * g.volume > freeVolume) return denied('货舱还差 ' + num(n * g.volume - freeVolume) + ' m³')
    intro.push(
      (load ? '本港机库 → 随船货舱　占用 ' : '随船货舱 → 本港机库　腾出 ') + num(n * g.volume) + ' m³',
    )
  } else if (mode === 'ask' || mode === 'bid') {
    c.price = Number(v.limit ?? (g.cost || 10000))
    if (!Number.isInteger(c.price) || c.price <= 0 || c.price > 1000000)
      return denied('单价须为 1 至 1,000,000 CR 的整数')
    if (mode === 'ask' && stock < n) return denied('需要先将装备存入本港机库')
    if (mode === 'bid') cost = n * c.price
    intro.push(
      here + ' · 单价 ' + num(c.price) + ' CR · 有效 72 小时',
      ...(mode === 'ask' ? ['委托总额　' + num(n * c.price) + ' CR'] : []),
      mode === 'ask' ? '托管实物，成交后在市场提取货款。' : '托管全款，成交后在市场提取差额。',
    )
  } else if (listing) {
    c.slot = listing.sector + 1
    c.trade = listing.id
    c.price = listing.price
    if (mode === 'cancel') {
      intro.push(
        location + ' · 仅撤销未成交部分。',
        listing.side === 'sell' ? '余货将退回原站机库。' : '托管款可在任意星港清算。',
      )
    } else {
      if (n > listing.units) return denied('本单剩余 ' + num(listing.units) + ' 件')
      intro.push('单价 ' + num(c.price) + ' CR　·　交割站 ' + location)
      if (mode === 'takeAsk') {
        cost = c.price * n
        if (port !== listing.sector) intro.push('这是异地订单。装备留在交割站机库，需前往该站提货。')
      } else if (mode === 'takeBid') {
        if (listing.sector !== port) return denied('请前往收购站交货')
        if (stock < n) return denied('本港机库存货不足')
        receive = c.price * n
        intro.push('成交货款在市场清算后到账。')
      }
    }
  } else return denied('订单已变化')
  if (cost > s.self.credits) return denied('还差 ' + num(cost - s.self.credits) + ' CR')
  if (cost) intro.push('支付　' + num(cost) + ' CR')
  if (receive) intro.push('收入　' + num(receive) + ' CR')
  if (['buy', 'takeAsk', 'redeem','counter'].includes(mode) && missing(s, g))
    intro.push('启用该装备仍需 ' + missing(s, g))
  return { action, packet: c, body: intro.join('\n'), cost, receive }
}

export function specialty(s, g, id) {
  const signed = (n) => (n > 0 ? '+' : '') + fmt(n)
  if (g.burn || id === 32) return '加力 ×' + fmt((g.burn || 100) / 100) + ' · ' + g.energy + ' GJ'
  const old = s.catalog.modules[id]
  const e = { ...old?.effects, ...g.effect }
  if (g.mass) return num(g.mass / 1000) + ' t · 装甲 ' + signed(e.armor)
  if (id === 5) return '质量 +' + fmt(100 * old.drive.plating) + '% · 装甲 ' + signed(e.armor)
  const pair = (x, a, y, b) => x + signed(a) + (b ? ' · ' + y + signed(b) + '%' : '')
  if (e.shield) return pair('护盾 ', e.shield, '信号 ', e.signature)
  if (e.scan) return pair('分析 ', e.scan, '分辨率 ', e.resolution)
  if (e.mine) return '产量 ' + signed(e.mine) + ' m³'
  const agility = e.agility || 100 * old?.drive?.agility
  if (agility)
    return '惯性 ' + signed(-agility) + '%' + (e.signature ? ' · 信号 ' + signed(e.signature) + '%' : '')
  if (e.grid) return '栅格 ' + signed(e.grid) + '%'
  if (e.lockRange) return '距离 ' + signed(e.lockRange) + '%'
  return ''
}
