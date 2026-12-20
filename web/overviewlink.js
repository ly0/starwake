// Stable v1 wire order, independent of translated labels and catalog order.
// The maximum packet, including 20 ten-code-point UTF-8 names, stays below
// the 2 KiB command limit. Do not transmit local geometry, keys or pilot IDs.
import { allKinds, getPlan, tabLimit, decodePlan } from './watchplan.js'
import { planKey, readDesk } from './watchlayout.js'

const kinds =
  'billow pylon coffer remnant hole rail cloud archive quarry habitat depot landmark beacon ferry siphon echo breach flotsam wreck relay raider warden station gate vacant player drone guard pirate trader asteroid fieldProbe'.split(
    ' ',
  )
const fields =
  'speed driveSpeed speedChange radial cross angular passTime passRange height integrity shield stock action kind identity permit attention pursuit family model length'.split(
    ' ',
  )
const rates = ['', 'speed', 'driveSpeed', 'speedChange', 'radial', 'cross', 'angular']
const pinned = ['all', 'pirate', 'asteroid', 'base', 'other', 'signal', 'system']
const relations = ['all', 'fleet', 'outside']
const marks = ['match', 'normal', 'focus']
const interest = ['all', 'police', 'lawful', 'incoming']
const shading = ['none', 'identity', 'permit', 'incoming']
const sites = ['none', 'belts', 'ports']
const format = 'starwake-overview/2'
const magic = 'SWO1.'
const valid = (ok) => {
  if (!ok) throw Error('总览方案格式无效或版本不匹配')
}
const bit = (b, mask) => (b ? mask : 0)
function unique(plans) {
  valid(Array.isArray(plans) && plans.length <= tabLimit)
  const list = plans.map(getPlan)
  valid(list.every(Boolean) && new Set(list.map((p) => p.name)).size === plans.length)
  return list
}

export function encodeOverview(library, layout = { windows: [] }) {
  const plans = unique(library.plans)
  const keys = [...pinned, ...plans.map(planKey)]
  const active = library.active ?? -1
  const windows = layout.windows
  valid(Array.isArray(windows) && windows.length <= keys.length && (windows.length || plans.length))
  valid(Number.isInteger(active) && active >= -1 && active < plans.length)
  const bytes = [plans.length, active + 1, windows.length, bit(layout.main?.compact, 1)]
  const enc = new TextEncoder()
  for (const p of plans) {
    const name = enc.encode(p.name)
    // The original 32-bit mask is full. Reserve the two high bits of
    // the sort column for airborne ammunition. Keep old plans byte exact.
    let mask = 0, extension = 0, ordnance = 0
    for (const key of p.types) {
      if(key==='bomb'||key==='defender'){
        ordnance|=key==='bomb'?64:128
        continue
      }
      if (key === 'signalNode' || key === 'silo') {
        extension |= key === 'signalNode' ? 64 : 128
        continue
      }
      const n = kinds.indexOf(key)
      valid(n >= 0)
      mask |= 1 << n
    }
    const selected = p.fields.map((key) => fields.indexOf(key) + 1)
    valid(selected.every((x) => x > 0))
    const sort = ['distance', 'name', ...p.fields].indexOf(p.sort)
    const a =
      bit(p.ascending, 1) |
      bit(p.showDocked, 2) |
      bit(p.keepLocks, 4) |
      (relations.indexOf(p.relation) << 3) |
      (marks.indexOf(p.marks) << 5)
    const b =
      interest.indexOf(p.interest || 'all') |
      (shading.indexOf(p.shading || 'none') << 2) |
      (sites.indexOf(p.destination) << 4) | extension
    while (selected.length < 4) selected.push(0)
    bytes.push(
      name.length,
      ...name,
      mask & 255,
      (mask >>> 8) & 255,
      (mask >>> 16) & 255,
      mask >>> 24,
      ...selected,
      sort | ordnance,
      a,
      b,
      p.range & 255,
      p.range >>> 8,
    )
  }
  const seen = new Set()
  for (const w of windows) {
    valid(Array.isArray(w.tabs) && w.tabs.length && w.tabs.length <= keys.length && w.tabs.includes(w.active))
    const rate = rates.indexOf(w.rate ?? ''),
      sheet = w.directory ?? 0
    valid(rate >= 0 && Number.isInteger(sheet) && sheet >= 0 && sheet < 4)
    const flags =
      bit(w.compact, 1) |
      bit(w.ascending !== false, 2) |
      bit(w.folded?.far, 4) |
      bit(w.folded?.port !== false, 8)
    bytes.push(w.tabs.length, w.tabs.indexOf(w.active), flags, rate, sheet)
    for (const key of w.tabs) {
      const idx = keys.indexOf(key)
      valid(idx >= 0 && !seen.has(idx))
      bytes.push(idx)
      seen.add(idx)
    }
  }
  const payload = btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
  return magic + payload
}

export function decodeOverview(code) {
  try {
    valid(typeof code === 'string' && code.length <= 1680 && /^SWO1\.[A-Za-z0-9_-]+$/.test(code))
    const raw = atob(code.slice(magic.length).replaceAll('-', '+').replaceAll('_', '/'))
    const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0))
    let cursor = 0
    const read = () => {
      valid(cursor < bytes.length)
      return bytes[cursor++]
    }
    const total = read(),
      active = read() - 1,
      n = read(),
      compact = read()
    valid(total <= tabLimit && active < total && n <= total + pinned.length && compact <= 1)
    const plans = []
    const dec = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
    for (let i = 0; i < total; i++) {
      const size = read()
      valid(size > 0 && size <= 40 && cursor + size <= bytes.length)
      const name = dec.decode(bytes.subarray(cursor, cursor + size))
      cursor += size
      const mask = read() | (read() << 8) | (read() << 16) | (read() << 24)
      const types = kinds.filter((_, j) => mask & (1 << j))
      const columns = [read(), read(), read(), read()].filter(Boolean).map((v) => fields[v - 1])
      const order=read()
      const sort = ['distance', 'name', ...columns][order & 63]
      if(order & 64)types.push('bomb')
      if(order & 128)types.push('defender')
      const a = read(),
        b = read(),
        range = read() | (read() << 8)
      if (b & 64) types.push('signalNode')
      if (b & 128) types.push('silo')
      types.sort((x, y) => allKinds.indexOf(x) - allKinds.indexOf(y))
      plans.push({
        name,
        types,
        fields: columns,
        sort,
        range,
        ascending: !!(a & 1),
        showDocked: !!(a & 2),
        keepLocks: !!(a & 4),
        relation: relations[(a >> 3) & 3],
        marks: marks[(a >> 5) & 3],
        interest: interest[b & 3],
        shading: shading[(b >> 2) & 3],
        destination: sites[(b >> 4) & 3],
      })
    }
    const library = { plans: unique(plans), active }
    const windows = []
    const keys = [...pinned, ...library.plans.map(planKey)]
    for (let i = 0; i < n; i++) {
      const count = read(),
        current = read(),
        flags = read(),
        rate = rates[read()],
        directory = read()
      valid(count <= keys.length && current < count && rate != null && directory < 4)
      const tabs = Array.from({ length: count }, () => keys[read()])
      windows.push({
        id: i + 1,
        tabs,
        active: tabs[current],
        compact: !!(flags & 1),
        ascending: !!(flags & 2),
        folded: { far: !!(flags & 4), port: !!(flags & 8) },
        rate,
        directory,
      })
    }
    valid(cursor === bytes.length)
    const layout = readDesk(JSON.stringify({ main: { compact: !!compact }, windows }), library)
    // Enforce canonical padding, masks, field IDs and ownership of each tab.
    valid(encodeOverview(library, layout) === code)
    return { library, layout }
  } catch {
    return null
  }
}

export function overviewFile(code) {
  const clean = decodeOverview(code)
  valid(clean)
  return JSON.stringify({ format, ...clean }, null, 2)
}
export function readOverviewFile(text) {
  if (typeof text !== 'string' || text.length > 65536) return null
  try {
    const pkg = JSON.parse(text)
    if (pkg.format === format) {
      const code = encodeOverview(pkg.library, pkg.layout)
      return decodeOverview(code) ? code : null
    }
    const single = decodePlan(text)
    return single ? encodeOverview({ plans: [single], active: 0 }) : null
  } catch {
    return null
  }
}
export const historyKey = 'swOverview.recent.v1'
export const backupKey = 'swOverview.previous.v1'
export function rememberOverview(entries, code, time) {
  if (!Number.isSafeInteger(time) || time < 0 || !decodeOverview(code)) return entries
  return [{ code, time }, ...entries.filter((x) => x.code !== code)].slice(0, 15)
}
export function readRecent(raw) {
  try {
    if (typeof raw !== 'string' || raw.length > 32768) return []
    const entries = JSON.parse(raw)
    if (!Array.isArray(entries)) return []
    return entries
      .slice(0, 15)
      .reverse()
      .reduce((all, x) => rememberOverview(all, x?.code, x?.time), [])
  } catch {
    return []
  }
}
