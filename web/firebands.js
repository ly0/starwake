// Private live fire-control data. Only match a reply to the exact hull,
// refit revision, object and pocket that requested it. This instrument
// never reserves a channel or issues orders on the pilot's behalf.
import { spanText } from './rangeframe.js'

// Separate readers on the tactical plot and flight HUD can have a
// request outstanding at once. Give each a distinct serial range.
export function bandReader(send, firstSerial = 0) {
  let serial = firstSerial,
    pending = null,
    last = -Infinity,
    received = -Infinity,
    data,
    key = ''
  function clear() {
    key = ''
    pending = data = null
  }
  function read(s, target, now) {
    const sector = s.scene?.sector
    if (!sector || !s.id || !s.features?.fireBands || !s.self || s.self.docked) {
      clear()
      return null
    }
    const hull = s.self.class || 0,
      system = sector.id,
      orbit = sector.orbit || 0
    const revision = s.brief?.career?.equipment?.order || 0
    target ||= ''
    const next = [s.id, hull, system, orbit, revision, target].join('/')
    if (next !== key) {
      clear()
      key = next
    }
    if (now - received > 1900) data = null
    if (
      now - last >= 110 &&
      (!pending || now - last > 1600) &&
      (!data || now - last >= (target ? 400 : 980))
    ) {
      const packet = { origin: system + 1, item: orbit, value: hull, target, runId: ++serial }
      last = now
      pending = { pilot: s.id, hull, system, orbit, revision, target, serial }
      if (!send(packet)) pending = null
    }
    return data
  }
  function receive(msg, now) {
    if (!pending || msg.type !== 'fireBands' || msg.serial !== pending.serial) return false
    const request = pending
    pending = null
    if (
      now - last > 1600 ||
      (msg.target && msg.target !== request.target) ||
      ['system', 'orbit', 'hull', 'revision', 'pilot'].some((k) => msg[k] !== request[k])
    ) {
      data = null
      return false
    }
    received = now
    data = msg
    return true
  }
  return { read, receive, clear }
}

const activity = {
  asteroid: ['mine'],
  cloud: ['gas'],
  wreck: ['reclaimer', 'tow'],
  archive: ['data', 'relic', 'hybrid'],
  flotsam: ['tow'],
}
export function bandFor(bands, contact, pin, hover, runs, cycles) {
  if (!bands?.length) return null
  if (hover != null) return bands.find((b) => b.slot === hover) || null
  if (pin === 'off') return null
  if (pin !== 'auto') return bands.find((b) => String(b.slot) === pin) || null
  const online = bands.filter((b) => !b.offline)
  const target = contact?.target
  if (target && cycles?.length) {
    const live = online.find((b) =>
      cycles.some(
        (x) => x.target === target.id && x.id === b.unit && x.slot === b.slot && !x.cold && x.left,
      ),
    )
    if (live) return live
  }
  if (target && runs) {
    const active = online.find(
      (b) => b.kind === 'emitter' && runs[b.slot === 27 ? 8 : b.slot] === target.id,
    )
    if (active) return active
  }
  const work = activity[target?.kind]
  return (
    (work && online.find((b) => !b.invalid && work.includes(b.kind))) ||
    online.find((b) => b.kind === 'turret' || b.kind === 'missile') ||
    online.find((b) => b.primary) ||
    online[0] ||
    bands[0]
  )
}

const kinds = {
  mine: '采集',
  turret: '最佳',
  missile: '标称',
  emitter: '射程',
  relay: '传输',
  wave: '最佳',
  link: '支援',
  cast: '投射',
  axis: '轴长',
  direct: '投射',
  leap: '跳距',
  command: '脉冲',
  compress: '压缩',
  shelter: '庇护',
  weather: '扰动',
  bridge: '接入',
  gas: '进气',
  tow: '牵引',
}
const offensive = new Set(['emitter', 'turret', 'missile', 'direct'])
const passive = new Set(['command', 'shelter', 'weather', 'leap', 'axis', 'cast', 'compress', 'bridge'])
export const fireColors = ['#77e5ff', '#d2adff', '#ffce87', '#88f3c6']
const tone = (kind) =>
  kind === 'wave'
    ? 1
    : offensive.has(kind)
      ? 2
      : ['mine', 'link', 'relay', 'gas', 'tow', 'reclaimer', 'data', 'relic', 'hybrid'].includes(kind)
        ? 3
        : 0
export const bandName = (b) =>
  b.name + (b.group ? ' ×' + b.group.toString(2).replaceAll('0', '').length : '')
const riskText = { blocked: '受保护', criminal: '犯罪', suspect: '嫌疑' }
function percent(x) {
  if (x >= 1) return '100%'
  if (!(x > 0)) return '0%'
  return x < 0.001 ? '<0.1%' : x > 0.999 ? '>99.9%' : Number((x * 100).toFixed(1)) + '%'
}

// Metres in a fire-control report, kilometres in the local renderer.
// A range applied to clearance ends at a different centre distance for
// each hull. Area-of-effect instruments measure from the centre instead.
export function envelope(b, sample, report, owner) {
  if (!b) return null
  const c = sample.contact
  const seen = !!c && report?.target === c.target.id
  const kind = b.kind
  const edge = b.center ? 0 : (c?.rim ?? sample.ownRim ?? 0)
  const optimal = b.optimal * 0.001,
    falloff = (b.falloff || 0) * 0.001
  const active = !b.offline && optimal > 0
  const range = !c ? null : b.center ? c.centerRange : c.range
  const exact = !b.center && seen ? (report.gap || 0) * 0.001 : range
  const shot = seen && b.shot
  const limit = b.limit ? b.limit * 0.001 : 0
  const beyond = limit > 0 && exact > limit + 1e-8
  const arc = b.area ? b.area * 0.001 : 0
  const f = {
    b,
    optimal,
    falloff,
    edge,
    active,
    range,
    beyond,
    arc,
    shade: tone(kind),
    radius: active ? optimal + edge : 0,
    outer: active && falloff ? optimal + falloff + edge : 0,
    extent: active ? optimal + falloff + edge : 0,
    label: kinds[kind] || '范围',
    state: '',
    note: '',
    warn: false,
    risk: '',
  }
  const track = seen && owner?.sensors?.tracks?.find((t) => t.id === report.target)
  if (seen && (offensive.has(kind) || kind === 'wave')) f.risk = riskText[report.risk] || ''
  f.state = b.offline
    ? '已离线'
    : b.reload
      ? '装填中'
      : b.empty
        ? '未装弹'
        : !c
          ? '未选目标'
          : !seen
            ? '无测量'
            : passive.has(kind)
              ? '中心距'
              : report.locked
                ? '已锁定'
                : track?.waiting
                  ? '接近中'
                  : track?.left > 0
                    ? '锁定中'
                    : report.sensor === 0 || exact > report.sensor * 0.001
                      ? '锁距外'
                      : '未锁定'
  if (f.risk) f.warn = true
  if (!active || b.reload || b.empty) {
    f.note = b.offline ? '无可用范围' : b.reload ? '等待装填' : '需要弹药'
  } else if (range == null || !seen) {
    f.note = b.load || (b.center ? '按中心测量' : '按外缘测量')
  } else if (
    b.invalid ||
    (kind === 'mine' && c.target.kind !== 'asteroid') ||
    (kind === 'link' && c.target.kind !== 'player')
  ) {
    f.risk = ''
    f.note = '目标不适用'
    f.warn = true
  } else if (offensive.has(kind) && (report.immune || report.risk === 'blocked')) {
    f.note = report.immune ? '不可损坏' : '无法交战'
    f.warn = true
  } else if (kind === 'tow' && exact <= 2.5) {
    f.note = '可直接取货'
  } else if (kind === 'axis' || kind === 'cast' || kind === 'leap') {
    f.note = arc ? '半径 ' + spanText(arc) : '方向取决于舰艏'
  } else if (kind === 'missile' && shot) {
    f.note = shot.chance > 0 ? '预计追及 ' + Number((shot.time || 0).toFixed(1)) + ' s' : '预计无法追及'
    f.warn ||= !(shot.chance > 0)
  } else if (beyond) {
    f.note = (kind === 'mine' ? '还差 ' : '超出 ') + spanText(exact - limit)
    f.warn = true
  } else if (shot) {
    f.note = '预计命中 ' + percent(shot.chance)
  } else if (b.scale != null) {
    f.note = (kind === 'emitter' ? '耦合 ' : '效能 ') + percent(b.scale)
  } else {
    f.note = exact <= optimal ? '范围内' : '衰减区'
  }
  return f
}
