import { warrant, contactPressure, patrolOn } from './mandate.js'
import { kinds, actions, dist } from './icons.js'
import { motionFields, rate } from './relative.js'
import { altitude } from './spatial.js'
import { straightPass } from './passcourse.js'
import { contactHull } from './fleetmarks.js'

export const holdKey = 'swOverview.v1'
// A tab can show up to four telemetry fields. The number of saved tabs is independent.
export const limit = 4
export const tabLimit = 20
export const tabShortcut = (i) => i >= 0 && i < 10 ? 'Alt+' + ((i + 1) % 10) : ''
export const allKinds = Object.keys(kinds)
export const groups = [
  ['舰船', ['player', 'vacant', 'drone', 'guard', 'trader']],
  ['敌对', ['pirate', 'raider', 'warden']],
  ['航路', ['station', 'gate', 'beacon', 'ferry']],
  ['设施', ['landmark', 'siphon', 'relay', 'habitat', 'depot', 'fieldProbe', 'signalNode', 'silo']],
  ['采集', ['asteroid', 'wreck','flotsam', 'echo', 'breach', 'cloud', 'quarry']],
  ['深空', ['hole', 'rail', 'archive', 'pylon', 'billow', 'coffer', 'remnant']],
  ['弹体',['bomb','defender']],
]
export const extraFields = [
  ...motionFields,
  ['passTime', '近点', '最近时刻', '双方保持当前速度向量，未来 60 秒内到达最近点的时间', 's'],
  ['passRange', '最近', '最近距离', '双方保持当前速度向量，到 60 秒内最近点的三维间距', 'km'],
  ['height', '高差', '相对高度', '高于本舰为正，低于本舰为负', 'km'],
  ['integrity', '舰体', '舰体完整度', '飞船剩余舰体占比', '%'],
  ['shield', '护盾', '护盾余量', '飞船当前护盾点数', 'HP'],
  ['stock', '储量', '矿脉储量', '矿脉剩余可开采量', '份'],
  ['action', '状态', '当前状态', '当前航行或作业状态', ''],
  ['kind', '类型', '目标类型', '目标的类别名称', ''],
  ['identity', '身份', '目标身份', '公开身份或本舰与目标的关系', ''],
  ['permit', '许可', '交战许可', '仅判断本舰能否合法交战，仍须满足距离和锁定条件', ''],
  ['attention', '动向', '对我动作', '仅显示本舰收到的锁定、追踪、在途信号与交战提示', ''],
  ['pursuit', '追缉', '执法关系', '区分追缉对象和执行者，追缉本身不会授予交战许可', ''],
  ['family','舰级','舰船类别','船体所属舰级。包括港务船、空船与太空舱',''],
  ['model','舰型','舰型名称','舰型档案中的名称。舰船改名后仍可识别',''],
  ['length','全长','舰体全长','按设计全长排序。舰级与全长不代表停靠许可','m'],
]
export const fieldInfo = Object.fromEntries(
  [
    ['distance', '距离', '距离', '本舰到目标的空间距离', 'km'],
    ['name', '名称', '名称', '按名称拼音与数字排序', ''],
    ...extraFields,
  ].map(([key, short, label, hint, unit]) => [
    key,
    { key, short, label, hint, unit, title: label + (unit ? ' (' + unit + ')' : '') + ' · ' + hint },
  ]),
)
const base = {
  range: 0,
  relation: 'all',
  showDocked: false,
  keepLocks: true,
  marks: 'match',
  destination: 'none',
  ascending: true,
  sort: 'distance',
}
export const patterns = [
  {
    ...base,
    name: '追踪',
    types: [...groups[0][1], ...groups[1][1]],
    fields: ['driveSpeed', 'speedChange', 'radial'],
  },
  {
    ...base,
    name: '采矿',
    types: ['asteroid', 'wreck','flotsam'],
    fields: ['stock', 'radial'],
    sort: 'stock',
    ascending: false,
    destination: 'belts',
  },
  {
    ...base,
    name: '护航',
    types: ['player', 'vacant', 'trader', 'guard', ...groups[1][1]],
    fields: ['shield', 'integrity', 'action'],
    relation: 'fleet',
    range: 50,
  },
  {
    ...base,
    name: '进港',
    types: [...groups[2][1], 'landmark', 'trader'],
    fields: ['radial', 'height'],
    destination: 'ports',
    marks: 'normal',
  },
]
// Extra templates never displace plans in the pilot's own library.
export const identityPattern = {
  ...base,
  name: '识别',
  types: [...groups[0][1], ...groups[1][1]].filter(k => k !== 'drone'),
  fields: ['family','model','length'],
  sort: 'length',
  ascending: false,
}
export const securityPattern = {
  ...base,
  name: '治安',
  types: ['player', 'drone', 'guard', ...groups[1][1]],
  fields: ['permit', 'pursuit', 'attention'],
  interest: 'police',
  shading: 'permit',
}
const combinations = (a, keys, max) =>
  Array.isArray(a) &&
  a.length > 0 &&
  a.length <= max &&
  a.every((x) => keys.includes(x)) &&
  new Set(a).size === a.length
const choices = extraFields.map((a) => a[0])
export function getPlan(p) {
  if (!p || typeof p.name !== 'string') return null
  const name = p.name.trim()
  if (!name || [...name].length > 10 || /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(name)) return null
  if (
    !combinations(p.types, allKinds, allKinds.length) ||
    !combinations(p.fields, choices, limit) ||
    !['distance', 'name', ...p.fields].includes(p.sort)
  )
    return null
  if (
    (p.interest !== undefined && !['all', 'police', 'lawful', 'incoming'].includes(p.interest)) ||
    (p.shading !== undefined && !['none', 'identity', 'permit', 'incoming'].includes(p.shading)) ||
    !['all', 'fleet', 'outside'].includes(p.relation) ||
    !['match', 'normal', 'focus'].includes(p.marks) ||
    !['none', 'belts', 'ports'].includes(p.destination)
  )
    return null
  if (
    ![p.ascending, p.showDocked, p.keepLocks].every((v) => typeof v === 'boolean') ||
    !Number.isInteger(p.range) ||
    p.range < 0 ||
    p.range > 500
  )
    return null
  // Only the shareable settings are exported, never local flight or account state.
  return {
    name,
    types: [...p.types],
    fields: [...p.fields],
    sort: p.sort,
    ascending: p.ascending,
    range: p.range,
    relation: p.relation,
    ...(p.interest && p.interest !== 'all' ? { interest: p.interest } : {}),
    ...(p.shading && p.shading !== 'none' ? { shading: p.shading } : {}),
    marks: p.marks,
    destination: p.destination,
    showDocked: p.showDocked,
    keepLocks: p.keepLocks,
  }
}
export const fileFormat = 'starwake-overview/1'
export function decodePlan(text) {
  if (typeof text !== 'string' || text.length > 8192) return null
  try {
    const { format, plan } = JSON.parse(text)
    return format === fileFormat ? getPlan(plan) : null
  } catch {
    return null
  }
}
export function encodePlan(plan) {
  const clean = getPlan(plan)
  if (!clean) throw Error('方案参数不完整')
  return JSON.stringify({ format: fileFormat, plan: clean }, null, 2)
}
export function readLibrary(raw) {
  const blank = { plans: [], active: -1 }
  try {
    if (typeof raw !== 'string' || raw.length > 32768) return blank
    const { plans, active } = JSON.parse(raw)
    if (!Array.isArray(plans) || plans.length > tabLimit) return blank
    const clean = plans.map(getPlan)
    if (clean.includes(null) || new Set(clean.map((p) => p.name)).size !== clean.length) return blank
    return {
      plans: clean,
      active: Number.isInteger(active) && active >= 0 && active < plans.length ? active : -1,
    }
  } catch {
    return blank
  }
}
export function watchMatch(plan, s, e) {
  if (!e || e.id === s.id || e.action === 'cross' || (e.docked && !plan.showDocked)) return false
  if (plan.keepLocks && (s.pinned?.(e.id) || s.acquiring?.(e.id))) return true
  if (!plan.types.includes(e.kind) || (plan.range && !(e.distance <= plan.range))) return false
  if (plan.interest === 'incoming' && !contactPressure(s, e)) return false
  if (plan.interest === 'lawful' || plan.interest === 'police') {
    const w = warrant(s, e)
    if (!w) return false
    if (plan.interest === 'lawful') {
      if (!w.open || w.blocked || e.kind === 'wreck' || e.kind==='flotsam') return false
    } else if (!(e.kind === 'guard' || w.hostile || w.right || w.pressure || patrolOn(s, e))) return false
  }
  if ((e.kind !== 'player' && e.kind !== 'drone') || plan.relation === 'all') return true
  const allied = !!s.fleet?.members?.some((m) => m.id === (e.principal || e.id))
  return (plan.relation === 'fleet') === allied
}
export function protectedMark(s, e) {
  return (
    e.id === s.selected ||
    e.id === s.self?.target ||
    e.id === s.self?.fire ||
    e.target === s.id ||
    e.fire === s.id ||
    e.id === s.route?.selected() ||
    !!s.pinned?.(e.id) ||
    !!s.acquiring?.(e.id) ||
    !!contactPressure(s,e)
  )
}
export function watchMark(plan, s, e, important) {
  if (!plan || plan.marks === 'normal' || important) return true
  return plan.marks === 'match' && watchMatch(plan, s, e)
}

const vessels = new Set([...groups[0][1], ...groups[1][1]])
export function measurement(key, s, e) {
  switch (key) {
    case 'identity':
      return warrant(s, e)?.short || undefined
    case 'permit': {
      const w = warrant(s, e)
      if (!w || !(vessels.has(e.kind) || e.kind === 'station' || e.kind === 'gate')) return
      if (w.blocked) return '受限'
      if (w.risk) return '保护'
      if (w.right && !w.hostile) return '双边'
      return '允许'
    }
    case 'attention':
      return { lock: '锁定', active: '攻击', inbound: '在途', chase: '追踪' }[contactPressure(s, e)]
    case 'pursuit': {
      if (!s.features?.justice) return
      if (e.kind === 'guard')
        return { patrol: '巡防', police: '执法', marshal: '巡缉', sentry: '哨卫' }[e.flag]
      const officer = patrolOn(s, e)
      if (officer)
        return officer.flag === 'marshal' ? '被巡缉' : officer.flag === 'police' ? '被执法' : '被警戒'
      return
    }
    case 'distance':
      return e.distance
    case 'name':
      return e.name
    case 'family':
    case 'model':
    case 'length': {
      const info = contactHull(s,e)
      return info?.hull[key === 'model' ? 'name' : key]
    }
    case 'kind':
      return Object.hasOwn(kinds, e.kind) ? kinds[e.kind] : undefined
    case 'action':
      return e.docked
        ? '已停靠'
        : Object.hasOwn(actions, e.action)
          ? actions[e.action]
          : e.fire
            ? '交战中'
            : undefined
    case 'driveSpeed':
    case 'speedChange':
      return e[key]
    case 'height':
      return s.me ? altitude(e, s.me) : undefined
    case 'integrity':
      return vessels.has(e.kind) && e.maxHp ? ((e.hp ?? 0) * 100) / e.maxHp : undefined
    case 'shield':
      return vessels.has(e.kind) && e.maxHp ? (e.shield ?? 0) : undefined
    case 'passTime':
      return straightPass(e.distance, e.vector)?.time
    case 'passRange':
      return straightPass(e.distance, e.vector)?.range
    case 'stock':
      return e.kind === 'asteroid' ? (e.hp ?? 0) : undefined
    default:
      return e.vector?.[key]
  }
}
const known = (n) => typeof n === 'string' || Number.isFinite(n)
export function formatMeasurement(key, v) {
  if (!known(v)) return '—'
  if (typeof v === 'string') return v
  switch (key) {
    case 'distance':
      return dist(v)
    case 'height': {
      const n = Math.round(100 * v) / 100
      return (n > 0 ? '+' : '') + n.toFixed(2)
    }
    case 'passRange':
      return v.toFixed(2)
    case 'passTime':
      return v.toFixed(1)
    case 'integrity':
      return Math.round(v) + '%'
    case 'length':
    case 'stock':
    case 'shield':
      return String(v)
    default:
      return rate({ [key]: v }, key)
  }
}
const collator = new Intl.Collator('zh-Hans', { numeric: true, sensitivity: 'base' })
export function byField(plan, s) {
  const key = plan.sort,
    sign = plan.ascending ? 1 : -1
  return (a, b) => {
    const l = measurement(key, s, a),
      r = measurement(key, s, b)
    // Keep missing samples at the bottom in both sort directions. The same
    // tie-breaker holds across ticks so equal values do not shuffle by range.
    const valid = Number(known(r)) - Number(known(l))
    if (valid) return valid
    const order = !known(l) ? 0 : typeof l === 'string' ? collator.compare(l, r) : l - r
    return order * sign || a.id.localeCompare(b.id)
  }
}
