import { mountedPrism } from './prismatic.js'
// Slot numbering and the shareable format mirror internal/sim/fitting.go.
// A fitting contains no pilot identifier, market prices, skill levels or ammunition inventory.
import { decode as legacy, codeOf, installed } from './coredata.js'
import { has, own, items } from './ui.js'
import { herePort } from './galaxy.js'
import { busy } from './controls.js'
import { foundation } from './coredata.js'

export const slots = ['高槽', '中槽', '低槽', '改装件', '无人机']
export const sizes = ['', '小型', '中型', '大型', '旗舰级']
export const mountName = { turret: '炮台挂点', launcher: '发射器挂点' }
export const rackOf = (i) => (i === 27 ? 4 : Math.floor(i / 8))
export const rackSlots = (frame, r) =>
  r === 4 ? [27] : Array.from({ length: frame.slots[r] }, (_, i) => r * 8 + i)
export const labelOf = (i) => (i === 27 ? '无人机挂舱' : slots[rackOf(i)] + ' ' + ((i % 8) + 1))
export const hotkey = (i) => (i >= 24 ? '' : 'F Alt+F Ctrl+F'.split(' ')[rackOf(i)] + ((i % 8) + 1))
export const idOf = (raw) => raw & 127
export const partNo = (n) => (n >= 21 && n <= 26 ? n - 21 : -1)
export const off = (n) => n >= 128
export const fitted = (s, h = s.self.class || 0) => s.brief.career.equipment?.ships?.[h] || ''
export const carried = (s, h) => s.brief?.career?.equipment?.instruments?.[h] || []
export const carriedAt = (s, h, i) => mountedPrism(s.products?.articles?.[Math.abs(carried(s, h)[i]) - 5000],s.brief?.career?.equipment?.prismatic?.[h]?.[i])
export const fittedKey = (s, h) => fitted(s, h) || codeOf(installed(s, h))
export const wearFee = (s, h) => 3 * (s.brief.career.equipment?.wear?.[h] || []).reduce((a, b) => a + b, 0)
export const currentFrame = (s, h) => s.catalog.frames[h]
export const headOf = (v) => partNo(v.slots[v.primary - 1])
export const emptyFit = (hull = 0, core = 0) => ({
  hull,
  core,
  primary: 0,
  lens: 0,
  slots: Array(28).fill(0),
})
export const copyFit = (v) => ({ ...v, slots: v.slots.slice() })
const pad = (n) => Math.max(0, n)
export function chooseHead(v) {
  if (headOf(v) < 0) v.primary = v.slots.findIndex((n) => partNo(n) >= 0) + 1
  return v
}
function check(bytes) {
  let x = 0
  for (const b of bytes) {
    x ^= b << 2
    for (let i = 0; i < 8; i++) {
      x <<= 1
      if (x & 1024) x ^= 0x633
    }
  }
  return x
}
export function pack(v) {
  const b = [(v.hull & 63) * 4 + v.core, v.primary, v.lens | (v.hull & 192), ...v.slots]
  const crc = check(b)
  return (
    'SW2-' +
    btoa(String.fromCharCode(...b, crc >> 8, crc & 255))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
  )
}
export function onlineBypass(s,hull){
  const i=carried(s,hull).findIndex((n,i)=>i<8&&n>0&&carriedAt(s,hull,i)?.role==='nullifier')
  return i<0?null:carriedAt(s,hull,i)
}
export function onlineStabilizer(s,hull){
  const i=carried(s,hull).findIndex((n,i)=>i>=16&&i<24&&n>0&&carriedAt(s,hull,i)?.role==='stabilizer')
  return i<0?null:carriedAt(s,hull,i)
}
export function usableBand(s,hull) {
  const raw=currentFrame(s,hull)?.bandwidth||0
  return raw*(1+(onlineBypass(s,hull)?.stats.dronePenalty||0)/100)*(1+(onlineStabilizer(s,hull)?.stats.dronePenalty||0)/100)
}
export function incompatibility(s, hull, id) {
  const f = currentFrame(s, hull),
    g = s.catalog.hardware[id]
  if (!f || !g || !id) return '未知装备'
  if (g.hulls && !g.hulls.includes(hull))
    return '仅限' + g.hulls.map((i) => s.catalog.hulls[i].name).join('、')
  if (g.position === 3 && f.size !== g.size) return '需要' + sizes[f.size] + '改装件'
  if (g.position === 4 && (f.bay < 15 || usableBand(s,hull) < 15)) return '无人机挂舱或带宽不足'
  if (g.position < 4 && !f.slots[g.position]) return '舰船缺少' + slots[g.position]
  return ''
}
// The market and the offline guide preview the same replacement. A vacant
// high slot is not a free hardpoint, even when the fitted unit is offline.
export function trialSeat(s, plan, id, preferred) {
  const frame = currentFrame(s, plan.hull)
  const catalog = s.catalog.hardware
  const item = catalog[id]
  const sockets = rackSlots(frame, item.position)
  const free = sockets.filter((i) => !carried(s, plan.hull)[i])
  const indices = free.length ? free : sockets
  if (indices.includes(preferred)) return { indices, where: preferred }
  const at = (i) => idOf(plan.slots[i])
  const same =
    indices.find((i) => at(i) === id) ??
    indices.find((i) => at(i) && (catalog[at(i)].series || at(i)) === (item.series || id))
  if (same != null) return { indices, where: same }
  if (item.mount) {
    const used = indices.filter((i) => at(i) && catalog[at(i)].mount === item.mount)
    if (used.length && used.length >= frame[item.mount + 's']) {
      // Preserve the primary group when a matching secondary unit exists.
      const spare = used.filter((i) => i !== plan.primary - 1)
      const similar = (i) => catalog[at(i)].active === item.active
      return { indices, where: spare.find(similar) ?? used.find(similar) ?? spare[0] ?? used[0] }
    }
  }
  return { indices, where: indices.find((i) => !plan.slots[i]) ?? indices[0] }
}
export function unpack(s, code) {
  if (!s.catalog?.hardware || typeof code !== 'string' || !/^SW2-[a-zA-Z0-9_-]{44}$/.test(code)) return null
  const b = [...atob(code.slice(4).replaceAll('-', '+').replaceAll('_', '/'))].map((c) => c.charCodeAt(0))
  const v = {
    hull: (b[0] >> 2) + (b[2] & 192),
    core: b[0] & 3,
    primary: b[1],
    lens: b[2] & 63,
    slots: b.slice(3, 31),
  }
  const f = currentFrame(s, v.hull)
  if (!f || !foundation[v.core] || !s.catalog.lenses[v.lens] || pack(v) !== code) return null
  if (v.primary ? headOf(v) < 0 : v.slots.some((x) => partNo(x) >= 0)) return null
  for (const [i, n] of v.slots.entries()) {
    if (!n) continue
    const id = idOf(n),
      r = rackOf(i)
    if (
      incompatibility(s, v.hull, id) ||
      s.catalog.hardware[id].position !== r ||
      !rackSlots(f, r).includes(i) ||
      (r >= 3 && off(n))
    )
      return null
  }
  return v
}
export function starter(s, hull = 0, core = 0) {
  const v = emptyFit(hull, core)
  if (hull >= 8) {
    const frame = currentFrame(s, hull)
    if (frame && !s.catalog.hulls[hull].freighter) {
      let cpu = frame.cpu,
        grid = s.catalog.hulls[hull].power
      const add = (at, n) => {
        const part = s.catalog.hardware[n]
        if (part.cpu > cpu || part.pg > grid) return
        cpu -= part.cpu
        grid -= part.pg
        v.slots[at] = n
      }
      if (frame.turrets > 0) add(0, 21)
      if (frame.slots[1]) add(8, 32)
      if (frame.slots[2]) add(16, 33)
      if (frame.turrets > 1) add(1, 27)
    }
    return chooseHead(v)
  }
  v.slots[0] = 21
  v.slots[1] = 27
  v.slots[8] = 32
  v.slots[16] = 33
  return chooseHead(v)
}
// Preserve every owned v1 module first. Fill available slots with the
// civilian systems which were previously built into every hull.
export function adapt(s, prior) {
  const { hull, core } = prior,
    f = currentFrame(s, hull),
    rack = s.self.rack || {}
  const v = emptyFit(hull, core)
  if (hull >= 8 && !prior.slots.some(Boolean) && !(rack.head?.[hull] || rack.lens?.[hull]))
    return starter(s, hull, core)
  const put = (id) => {
    const g = s.catalog.hardware[id]
    const i = rackSlots(f, g.position).find((i) => !v.slots[i])
    if (i == null) return false
    v.slots[i] = id
    return true
  }
  const head = 21 + (rack.head?.[hull] || 0)
  v.lens = rack.lens?.[hull] || 0
  const pending = []
  if (!put(head)) pending.push(head)
  for (const id of prior.slots) if (id && !put(id)) pending.push(id)
  if (!put(27)) pending.push(27)
  if (!prior.slots.includes(19) && !put(32)) pending.push(32)
  if (!put(33)) pending.push(33)
  if (pending.length) v.revisit = pending
  return chooseHead(v)
}
export function actual(s, h = s.self.class || 0) {
  return unpack(s, fitted(s, h)) || adapt(s, installed(s, h))
}
export function readFit(s, code) {
  const text = String(code || '').trim()
  const plan = unpack(s, text)
  if (plan) return plan
  const old = legacy(s, text)
  return old ? adapt(s, old) : null
}
export function recommendations(s) {
  const profiles = [
    ['基础航行', 0, [21, 27], [32], [33]],
    ['短程采矿', 0, [27, 28], [32, 9], [33, 1, 2]],
    ['快递运输', 0, [21, 8], [32], [17, 1, 18]],
    ['双联脉冲', 0, [21, 21], [32, 4, 9], [33, 6, 36]],
    ['高速截击', 1, [21, 21, 8], [19, 32, 9], [17, 18, 33], [52, 53]],
    ['矿带作业', 2, [31, 31, 29], [32, 4, 9], [2, 1, 33, 36], [58, 61]],
    ['深空勘探', 3, [21, 8, 29], [32, 9, 45, 4], [17, 18, 33], [54, 53]],
    ['驱逐编队', 4, [22, 22, 22, 22, 29], [32, 9], [6, 43, 33, 36], [47, 48]],
    ['远洋货运', 5, [21, 29], [32, 9], [1, 1, 1, 17, 33, 35], [61, 61]],
    ['舰队后勤', 6, [21, 44, 29], [32, 9, 9, 4, 45], [33, 10, 35], [57, 64]],
    ['旗舰护航', 7, [23, 23, 23, 23, 29], [32, 9, 4, 40], [33, 5, 6, 35, 41], [67, 68, 69]],
  ]
  return profiles.map(([name, hull, ...racks]) => {
    const v = emptyFit(hull)
    racks.forEach((r, i) => r.forEach((id, j) => (v.slots[i * 8 + j] = id)))
    chooseHead(v)
    return { name, code: pack(v), hull }
  })
}

// Line-based clipboard text uses familiar low, mid, high, rig, drone
// groups. Explicit empty slots preserve positions, even between twins.
export function writeList(s, v, name) {
  const h = s.catalog.hulls[v.hull],
    f = currentFrame(s, v.hull)
  const title = String(name || h.name)
    .replace(/[\r\n\[\]]/g, ' ')
    .slice(0, 40)
  const line = (i) => {
    const raw = v.slots[i]
    if (!raw) return '[' + labelOf(i) + ' 空置]'
    const g = s.catalog.hardware[idOf(raw)]
    return (
      g.name +
      (i === 27 ? ' x3' : '') +
      (v.primary === i + 1 ? ', ' + s.catalog.lenses[v.lens].name : '') +
      (off(raw) ? ' /OFFLINE' : '')
    )
  }
  const blocks = [2, 1, 0, 3, 4].map((r) => rackSlots(f, r).map(line).join('\n'))
  return [
    '[' + h.name + ', ' + title + ']',
    ...blocks,
    ...(!v.primary && v.lens ? ['[频段 ' + s.catalog.lenses[v.lens].name + ']'] : []),
    ...(v.core ? ['[' + foundation[v.core][0] + ']'] : []),
  ].join('\n\n')
}
export function readList(s, source) {
  const text = String(source).trim()
  const direct = readFit(s, text)
  if (direct) return { plan: direct }
  const fail = (error) => ({ error })
  if (text.length > 4096) return fail('方案文字过长')
  const lines = text.split(/\r?\n/).map((line) => line.trim())
  const meta = lines.shift().match(/^\[([^,，\]]+)[,，]\s*(.*?)\]$/)
  if (!meta) return fail('请粘贴方案码或带舰船名称的装配清单')
  const hull = s.catalog.hulls.findIndex((h) => h.name === meta[1].trim() || h.code === meta[1].trim())
  if (hull < 0) return fail('找不到舰船「' + meta[1] + '」')
  const v = emptyFit(hull),
    f = currentFrame(s, hull),
    used = [0, 0, 0, 0, 0]
  for (let line of lines) {
    if (!line || line.startsWith('//')) continue
    let index = foundation.findIndex((k) => '[' + k[0] + ']' === line)
    if (index >= 0) {
      v.core = index
      continue
    }
    index = s.catalog.lenses.findIndex((t) => '[频段 ' + t.name + ']' === line)
    if (index >= 0) {
      v.lens = index
      continue
    }
    const blank = line.match(/^\[(高槽|中槽|低槽|改装件|无人机挂舱)(?: \d+)? 空置\]$/)
    if (blank) {
      used[blank[1] === '无人机挂舱' ? 4 : slots.indexOf(blank[1])]++
      continue
    }
    const dark = /\s+\/OFFLINE$/i.test(line)
    line = line.replace(/\s+\/OFFLINE$/i, '')
    const [base, lens, ...rest] = line.split(/\s*[,，]\s*/)
    if (rest.length) return fail('无法识别「' + line + '」')
    const count = base.match(/\s+[x×](\d+)$/i)
    const name = count ? base.slice(0, count.index) : base
    const id = s.catalog.hardware.findIndex((g) => g.name === name)
    if (id < 1) return fail('找不到装备「' + name + '」')
    const g = s.catalog.hardware[id],
      r = g.position,
      wrong = incompatibility(s, hull, id)
    if (wrong) return fail(name + ' · ' + wrong)
    if (dark && r >= 3) return fail('改装件和无人机不能停用')
    let total = count ? +count[1] : 1
    if (r === 4 && total === 3) total = 1
    if (total < 1 || total + used[r] > rackSlots(f, r).length) return fail(slots[r] + '数量超限')
    for (let x = 0; x < total; x++) {
      const i = rackSlots(f, r)[used[r]++]
      v.slots[i] = id + (dark ? 128 : 0)
      if (lens != null) {
        v.lens = s.catalog.lenses.findIndex((t) => t.name === lens)
        if (dark || v.lens < 0 || partNo(id) < 0 || v.primary) return fail('请核对主组和频段')
        v.primary = i + 1
      }
    }
  }
  if (used.some((a, i) => a > rackSlots(f, i).length)) return fail('槽位数量超出舰船限制')
  return { plan: chooseHead(v), name: meta[2].slice(0, 20) }
}

export const free = (id) => [21, 27, 32, 33].includes(id)
// null means the local hangar is unknown. An empty array is a confirmed empty hangar.
function dockStock(s) {
  if (!s.features?.equipmentMarket || !s.self.docked || s.brief.partsPort !== herePort(s) + 1) return null
  return s.brief.parts || []
}
export const localUnits = (s) => dockStock(s) || []
export function stockCheck(s, hull, box = localUnits(s)) {
  const c = s.brief.career,
    e = c.equipment || {},
    b = s.self.rack || {}
  const owned = (id) =>
    id < 21 ? has(c, id) : id < 27 ? !!(b.owned & ~(e.retailHeads || 0) & (1 << (id - 21))) : false
  const spare = (e.copies || []).slice()
  for (const [h, code] of (e.ships || []).entries()) {
    if (!code) continue
    const plan = unpack(s, code)
    if (!plan) continue
    const paid = e.paid?.[h] || 0
    const worn = new Map()
    plan.slots.forEach((raw, i) => {
      if (!raw || rackOf(i) === 3) return
      const id = idOf(raw)
      if (free(id)) return
      if (paid & (1 << i)) {
        if (h === hull) spare[id] = (spare[id] || 0) + 1
      } else if (h !== hull) worn.set(id, (worn.get(id) || 0) + 1)
    })
    for (const [id, n] of worn) spare[id] = (spare[id] || 0) - pad(n - Number(owned(id)))
  }
  return s.catalog.hardware.map((g, id) => {
    if (!id) return 0
    if (free(id)) return Infinity
    return (box[id] || 0) + pad((spare[id] || 0) + Number(owned(id)))
  })
}
export function counts(v) {
  const result = new Map()
  for (const raw of v.slots) if (raw) result.set(idOf(raw), (result.get(idOf(raw)) || 0) + 1)
  return result
}
export function bill(s, v, figures) {
  const { self: m } = s,
    c = s.brief.career,
    store = c.equipment || {},
    frame = currentFrame(s, v.hull)
  const hangar = dockStock(s)
  const stock = stockCheck(s, v.hull, hangar || [])
  const old = unpack(s, fitted(s, v.hull))
  const installedRigs = old?.slots.slice(24, 27) || []
  for (const id of installedRigs) if (id) stock[id]++
  const needed = [],
    lost = [],
    locked = [],
    rigs = v.slots.slice(24, 27)
  let total = 0,
    destroy = 0
  installedRigs.forEach((id, i) => {
    if (!id) return
    const pos = rigs.indexOf(id)
    if (pos >= 0) rigs[pos] = 0
    else {
      destroy |= 1 << i
      lost.push(s.catalog.hardware[id].name)
    }
  })
  for (const [id, count] of counts(v)) {
    const n = pad(count - stock[id]),
      g = s.catalog.hardware[id]
    if (!n) continue
    if (!g.cost || g.corp || (!s.features?.equipmentMarket && id < 21 && busy(s, 'module', id)))
      locked.push(id)
    else {
      needed.push({ id, n, name: g.name, cost: g.cost * n })
      total += g.cost * n
    }
  }
  const repair = wearFee(s, v.hull)
  total += repair
  const code = pack(v),
    current = fittedKey(s, c.active),
    destination = fittedKey(s, v.hull)
  const blocked = !s.features?.equipment
    ? '仅可模拟'
    : !m.docked
      ? '停靠后可装配'
      : code === current
        ? '已是当前装配'
        : !own(c, v.hull)
          ? '尚未拥有舰船'
          : !(m.blueprints & (1 << v.core))
            ? '请先制造核心阵列'
            : figures.issues[0]?.text ||
              (locked.length
                ? (s.catalog.hardware[locked[0]].corp ? '需兑换或向玩家购买 ' : '需制造或向玩家购买 ') +
                  s.catalog.hardware[locked[0]].name
                : items(m) > figures.hold
                  ? '货舱不足 ' + (items(m) - figures.hold) + ' m³'
                  : total > m.credits
                    ? '余额不足 ' + (total - m.credits).toLocaleString('en-US') + ' CR'
                    : '')
  return {
    blocked,
    frame,
    code,
    current,
    destination,
    needed,
    lost,
    locked,
    total,
    destroy,
    repair,
    // Only the server's saved fit counts as mounted, including offline slots.
    // stock also contains reusable units and legacy rights. It is not a location.
    mounted: old ? counts(old) : new Map(),
    hangar,
    stock,
    packet: {
      op: 'outfit',
      origin: m.docked ? herePort(s) + 1 : 0,
      target: code,
      ref: store.order || 0,
      price: total,
      fitting: { current, destination, battery: m.rack?.order || 0, destroy },
    },
  }
}
export const switchPacket = (s, i, mode, price = 0) => ({
  op: 'switchgear',
  slot: i,
  mode,
  target: fitted(s),
  ref: s.brief.career.equipment?.order || 0,
  price,
  origin: s.scene.sector.id + 1,
  item: s.scene.sector.orbit || 0,
})
