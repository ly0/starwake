import { field, item, num, cubic, dots } from './chartkit.js'
import { scope, readings, fleetData } from './shipdevices.js'

export const bins = { hold: '矿物舱', cargo: '随舰货舱', vault: '设施私仓' }
export const materials = {
  pressRock: '矿石',
  pressIce: '冰体',
  pressRare: '虹析岩',
  pressLunar: '月矿',
  pressGas: '气云',
}
export const material = (s, id) => item(s, id) || s.catalog.goods[id]
export const aboardOnly = (role) => role === 'pressGas' || role === 'pressLunar'
const packedGas = (id) => id === 7712 || (Number.isInteger(id) && id >= 8490 && id < 8515)
export const raw = (id) =>
  Number.isInteger(id) &&
  ((id >= 0 && id <= 3) ||
    id === 7135 ||
    id === 7137 ||
    (id >= 7195 && id < 7255) ||
    (id >= 8465 && id < 8490))
export const processName = (id) =>
  raw(id) ? '压缩' : packedGas(id) ? '气云解压' : id >= 7708 && id <= 7711 ? '拆包' : ''
export const millDistance = (metres) =>
  metres < 1000 ? num(metres) + ' m' : dots(metres / 1000, 3) + ' km'
export const canProcess = (mode, id) =>
  !!processName(id) && (mode !== 'vault' || id === 7135 || packedGas(id))

export function preview(s, mode, id, selection) {
  const fields = { rawStack: mode + id, pressBay: mode }
  if (selection) Object.assign(fields, { pressPage: 'batch', pressTake: selection })
  return { sysTab: 'industry', fields, pressStart: { ...scope(s), pilot: s.id } }
}
const validPoint = (s, v) => {
  const a = v.pressStart,
    t = scope(s)
  return !a || (a.origin === t.origin && a.item === t.item && a.value === t.value && a.pilot === s.id)
}
export function stocks(s) {
  return (readings(s)?.crates || []).flatMap((x) =>
    Object.keys(bins)
      .filter((mode) => x[mode] > 0)
      .map((mode) => ({ ...x, mode, n: x[mode], k: mode + x.item })),
  )
}
export const providerId = (o) => o.pilot + ':' + (o.slot || 0)
const active = (u) => u.left > 0 && !u.cold
export function providers(s, role) {
  if (s.self.docked || role === 'unpack') return []
  const hosts = []
  const runs = s.self.systems?.runs || []
  if (runs.some((u) => active(u) && item(s, u.id)?.role === 'core')) {
    for (const u of runs) {
      const a = item(s, u.id)
      if (active(u) && a?.role === role)
        hosts.push({
          pilot: s.id,
          slot: u.slot || 0,
          key: u.key,
          unit: u.id,
          name: '本舰 · ' + a.name,
          self: true,
          seconds: Math.ceil(u.left / 5),
        })
    }
  }
  for (const o of fleetData(s)?.options || []) {
    if (!o.near || !o.key || !o.limit || item(s, o.unit)?.role !== role) continue
    const range = millDistance(o.range) + ' / ' + millDistance(o.limit)
    hosts.push({ ...o, slot: o.slot || 0, far: o.range > o.limit, name: o.name + ' · ' + range })
  }
  // Prefer a live platform in reach. An out-of-range fleet member is
  // still selectable for inspection and never hides one that can help.
  return hosts.sort(
    (a, b) =>
      Number(!!a.far) - Number(!!b.far) ||
      Number(!!b.self) - Number(!!a.self) ||
      (a.range || 0) - (b.range || 0) ||
      providerId(a).localeCompare(providerId(b)),
  )
}
export function service(s, v, role, key = 'millKey') {
  const options = providers(s, role)
  const picked = field(v, key, '')
  const choice = picked ? options.find((o) => providerId(o) === picked) : options[0]
  let why = ''
  if (s.self.docked) {
    if (aboardOnly(role)) why = '月矿和气云需要舰载压缩机'
    else if (!readings(s)?.refinery) why = '请停靠开放提炼服务的工业建筑'
  } else if (!choice)
    why = picked
      ? '所选压缩机已离线或离开，请重新选择'
      : '请启动工业核心和对应的压缩机，或靠近同舰队的压缩平台'
  else if (choice.far) why = '超出服务半径 ' + millDistance(choice.range - choice.limit)
  const who = choice ? { target: choice.pilot, slot: choice.slot, runId: choice.key } : {}
  return { key, picked, options, choice, who, why }
}
export function volumes(s, row, n, units = n) {
  const from = material(s, row.item),
    to = material(s, row.result)
  const before = n * (from.volume || 1000),
    after = units * (to.volume || 1000)
  return { from, to, before, after, saved: before - after }
}
const where = (s, mode) => ({
  ...scope(s),
  mode,
  ...(s.self.docked && readings(s)?.refinery ? { ref: readings(s).refinery } : {}),
})
const stale = '驾驶员、舰船或所在航区已变化，请重选原料'
export function stack(s, v) {
  const d = readings(s)
  const list = stocks(s)
  const pick = field(v, 'rawStack', '')
  const row = pick ? list.find((r) => r.k === pick) : list.find((r) => r.item === v.product) || list[0]
  if (!validPoint(s, v)) return { list, why: stale }
  if (!row)
    return {
      list,
      why: pick ? '原舱位的可用库存已用完或转移。请选择另一堆原料。' : '舱内暂无可处理的原料',
    }
  const { mode, n, k, item: id, role } = row
  const split = role === 'unpack',
    gas = split && packedGas(id)
  const act = gas ? '解压' : split ? '拆包' : '压缩'
  const amount = Number(field(v, 'lots' + k, n))
  const quantityOK = Number.isSafeInteger(amount) && amount >= 1 && amount <= n
  const request = quantityOK ? amount : 0
  const units = gas ? Math.floor((request * (d.gas || 0)) / 100) : request
  const link = service(s, v, role)
  const data = {
    ...where(s, mode),
    pulse: request,
    charge: id,
    ...link.who,
    ...(gas ? { price: d.gas || 0, slot: units } : {}),
  }
  const why = !quantityOK
    ? '请输入 1 至 ' + num(n) + ' 的整数'
    : split
      ? !s.self.docked
        ? '请停靠后再操作'
        : gas && !d.gas
          ? '气云解压需在启用提炼服务的建筑内进行'
          : !units
            ? '解压气云至少需要两份原料'
            : ''
      : link.why
  return {
    list,
    row,
    act,
    link,
    choice: link.choice,
    providersHere: link.options,
    data,
    why,
    units,
    gas,
    ...volumes(s, row, request, units),
  }
}

export function manifest(s, v) {
  const list = stocks(s)
  const mode = field(v, 'pressBay', 'hold')
  const rows = list.filter((x) => x.mode === mode && x.role !== 'unpack')
  const picks = field(v, 'pressTake', {})
  const links = new Map()
  const groups = new Map()
  const lines = []
  let before = 0,
    after = 0,
    units = 0,
    why = validPoint(s, v) ? '' : stale
  for (const row of rows) {
    if (!links.has(row.role)) links.set(row.role, service(s, v, row.role, 'mill-' + row.role))
    const link = links.get(row.role)
    const n = picks[row.item]
    if (n == null) continue
    if (!Number.isSafeInteger(n) || n <= 0 || n > row.n) {
      why ||= '可用库存已减少，请重新勾选原料'
      continue
    }
    if (link.why) why ||= materials[row.role] + ' · ' + link.why
    const key = link.choice ? providerId(link.choice) : 'refinery'
    if (!groups.has(key)) groups.set(key, { ...link.who, lots: [] })
    groups.get(key).lots.push([row.item, n])
    const q = volumes(s, row, n)
    units += n
    before += q.before
    after += q.after
    lines.push({ row, link, n, ...q })
  }
  if (lines.length !== Object.keys(picks).length) why ||= '清单中的一堆原料已移走，请重选'
  if (!lines.length) why ||= '请勾选要压缩的原料'
  const data = { ...where(s, mode), mills: Array.from(groups.values()) }
  return { mode, rows, picks, links, lines, units, before, after, saved: before - after, data, why }
}

export function submitPress(c, op, expected) {
  const { s, v, toast, confirm, send } = c
  const multi = op === 'millBatch'
  const read = () => (multi ? manifest(s, v) : stack(s, v))
  const valid = (q) => !q.why && JSON.stringify(q.data) === JSON.stringify(expected)
  const message = (q) => toast(q.why || '原料或压缩服务已改变，请重新确认', false)
  const q = read()
  if (!valid(q)) return message(q)
  const count = multi ? q.lines.length : 1
  const act = multi ? '批量压缩' : q.act
  const title = act + ' · ' + (multi ? num(count) + ' 种原料' : q.from.name)
  const station = multi
    ? '共 ' + num(q.units) + ' 份，' + num(q.data.mills.length) + ' 组服务。整批一起处理。'
    : num(q.data.pulse) + ' 份原料将转为 ' + q.to.name + ' × ' + num(q.units) + '。'
  const text =
    bins[q.data.mode] +
    ' · ' +
    station +
    ' ' +
    cubic(q.before) +
    ' → ' +
    cubic(q.after) +
    '。' +
    (q.gas ? '本次将损失 ' + num(q.data.pulse - q.units) + ' 份气云。' : '成品保留在原处。')
  // The running ship can move or start a new cycle while the sheet is open.
  // A change at either check requires an explicit new review. The server
  // independently verifies every leg under one inventory lock.
  confirm(
    title,
    text,
    () => {
      const latest = read()
      if (!valid(latest)) return message(latest)
      send('compress', expected)
      if (!multi) v.fields.rawStack = q.row.k
      v.lastSystems = v.requested = 0
    },
    act,
  )
}
