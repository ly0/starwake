import { warrant, watchDuty } from './mandate.js'
import { capsuleModel } from './capspec.js'
import { vesselID } from './vessels.js'

// The twelve fields shared with tools/duty_cases.go.in contain positions on
// a single grid. Deliberately omit account IDs, standings and private timers.
// The peer field holds a local ship index, -1 for no known contact,
// or -2 only for a public, unassigned watch reported by the server.
const onDuty = -2
export const isOnDuty = (c) => c?.flag === 'police' && c.peer === onDuty
const watch = new Set(['police', 'marshal', 'sentry'])
const flags = new Set(['criminal', 'outlaw', 'suspect'])
export const isOfficer = (contact) => watch.has(contact?.flag)
const caption = {
  marshal: '巡缉',
  police: '执法',
  sentry: '哨卫',
  criminal: '刑事',
  outlaw: '通缉',
  suspect: '嫌疑',
}
export const labelOf = (c) =>
  isOnDuty(c) ? '值守' : caption[c?.flag] || (c?.permit === 'own' ? '本舰' : '中立')
export const verdict = (c) =>
  ({
    own: '本舰',
    blocked: '不可交战',
    suspect: '受保护',
    criminal: '受保护',
    '': '可交战',
  })[c.permit] ?? '未知'
const primary = (rows) => rows.find(isOfficer) || rows.find((c) => flags.has(c.flag)) || rows[0]
const serial = (frame) =>
  frame.map((c) => c.key + '/' + c.flag + '/' + c.peer + '/' + c.permit + '/' + c.pressure).join(' ')
export const clockLabel = (ms) => {
  const ticks = Math.floor(ms / 100)
  return (
    Math.floor(ticks / 600)
      .toString()
      .padStart(2, '0') +
    ':' +
    (Math.floor(ticks / 10) % 60).toString().padStart(2, '0') +
    '.' +
    (ticks % 10)
  )
}
const interpolate = (a, b, t) => a + (b - a) * t
const turn = (a, b, t) => a + (((b - a + 54000) % 36000) - 18000) * t

export function prepareCase(record) {
  const frames = record.frames.map((rows) =>
    rows.map((row) => {
      const [key, x, y, z, yaw, pitch, shield, hp, flag, peer, permit, pressure] = row
      const ship = record.ships[key]
      const model = vesselID({ ...ship, flag })
      return { key, x, y, z, yaw, pitch, shield, hp, flag, peer, permit, pressure, model, name: ship.name }
    }),
  )
  const time = record.times || frames.map((_, i) => i * record.interval)
  const events = []
  const add = (i, kind, name, focus, description) => {
    const at = time[i]
    events.push({ at, kind, name, focus: focus?.key, description })
  }
  const first = frames[0]
  if (record.key === 'local') {
    let previous = ''
    frames.forEach((rows, i) => {
      const signature = serial(rows)
      if (i && (signature === previous || !rows.length)) return
      const contact =
        rows.find((c) => !frames[i - 1]?.some((q) => serial([q]) === serial([c]))) || primary(rows)
      if (!contact) return
      const subtitle =
        contact.pressure === 'active' ? '遭到交战' : contact.pressure === 'lock' ? '被锁定' : labelOf(contact)
      add(
        i,
        'report',
        subtitle,
        contact,
        isOnDuty(contact)
          ? '执法舰已停止追踪，留在现场值守。飞行员的刑事标记仍按原倒计时到期。'
          : contact.name + ' · ' + verdict(contact) + '。仅记录你在当时航区能看到的交战状态。',
      )
      previous = signature
    })
    if (events.length > 6) events.splice(1, events.length - 6)
  } else {
    const when = (cond) => frames.findIndex(cond)
    const entry = (tag) => when((rows) => rows.some((c) => c.flag === tag))
    const officer = (i) => frames[i].find(isOfficer)
    if (record.key === 'patrol') {
      add(
        0,
        'entry',
        '两舰入港',
        first[0],
        '两人都达到曙光的巡缉门槛。样本设定的个人安等分别为 −4.94、−4.95。',
      )
      const i = entry('marshal')
      add(
        i,
        'chase',
        '巡缉抵达',
        officer(i),
        '两艘巡缉舰同时到场。归澜仍受保护，雪岫已被通缉。选择姓名核对各自的交战许可。',
      )
      const j = when((rows) => rows.length && !rows.some((c) => c.key === 1))
      add(
        j,
        'leave',
        '雪岫脱离',
        frames[j].find((c) => c.key === 0),
        '雪岫的舰船被毁，太空舱仍带通缉标记。另一艘巡缉舰继续追踪归澜，归澜仍受保护。',
      )
      const end = when((rows) => rows.length === 2 && rows.every((c) => c.model === capsuleModel))
      add(
        end,
        'clear',
        '巡缉结束',
        frames[end][0],
        '两名驾驶员都进入了太空舱。巡缉舰离场，旁观者对两人的交战许可各自保持不变。',
      )
    } else if (record.key === 'expire') {
      add(
        0,
        'entry',
        '嫌疑有效',
        first[0],
        '归澜带着剩余 8 秒的嫌疑标记进入高安。任何人都可合法交战，单有嫌疑不会招来高安执法舰。',
      )
      const i = when((rows) => rows.some((c) => c.key === 0 && !c.flag))
      add(i, 'clear', '恢复保护', frames[i][0], '计时已结束。双方没有其他交战许可，归澜重新受到保护。')
    } else {
      const high = record.key === 'crime'
      add(0, 'entry', '接触', first[0], '从雪岫的角度观察。归澜仍受辖区保护，尚未对雪岫采取行动。')
      const locked = when((rows) => rows.some((c) => c.pressure === 'lock'))
      add(
        locked,
        'lock',
        '锁定完成',
        frames[locked][0],
        '归澜已锁定雪岫。单独锁定不触发处罚，也没有给雪岫交战许可。',
      )
      const i = entry(high ? 'criminal' : 'suspect')
      add(
        i,
        'offence',
        high ? '刑事标记' : '嫌疑与哨卫',
        frames[i][0],
        high
          ? '归澜主动攻击受保护的雪岫，获得刑事标记。雪岫现在可以还击，执法舰还在赶来。'
          : '低安港区发生违法交战，归澜获得嫌疑标记。星港哨卫在本航区响应。',
      )
      const arriving = entry(high ? 'police' : 'sentry')
      if (high)
        add(
          arriving,
          'respond',
          '执法抵达',
          officer(arriving),
          '长衡已到场，归澜仍在总览里。执法与公开标记分别计时。',
        )
      const impact = frames.findIndex(
        (rows, j) =>
          j >= arriving &&
          rows.some((c) => {
            const last = frames[j - 1]?.find((x) => x.key === c.key)
            return c.key === 0 && last && c.shield + c.hp < last.shield + last.hp
          }),
      )
      add(
        impact,
        'contact',
        '首次处置',
        officer(impact),
        high
          ? '从违法激活到首次处置相隔 ' +
              ((time[impact] - time[i]) / 1000).toFixed(1) +
              ' 秒。这个间隔由星系安等和执法舰所在位置决定。'
          : '哨卫开始处置。低安港口有哨卫，仍可能同时看见嫌疑人。',
      )
      if (high) {
        const end = when((rows) => !rows.some((c) => c.key === 0))
        const post = frames[end].find(isOnDuty)
        add(
          end,
          'leave',
          '太空舱脱离',
          post || frames[end][0],
          (post
            ? '涉事舰被击毁，归澜进入太空舱。长衡转为现场值守，停止追踪。'
            : '涉事舰被击毁，归澜进入太空舱。') + '刑事标记仍按原倒计时到期。',
        )
      }
    }
  }
  const firstEvent =
    events.find((q) => ['chase', 'respond', 'contact'].includes(q.kind)) ||
    (record.key === 'local' ? events.at(-1) : events[0])
  return { ...record, frames, time, events, firstEvent, duration: time.at(-1) }
}

// Interpolate only geometry. A flag, a target or a permission must never
// be shown before its first delivered frame. A discontinuity is a hard cut.
export function sampleCase(tape, ms) {
  let lo = 0,
    hi = tape.time.length
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1
    if (tape.time[mid] <= ms) lo = mid
    else hi = mid
  }
  const at = tape.time[lo]
  const dt = tape.time[lo + 1] - at
  const t = dt <= 600 && dt > 0 ? Math.max(0, Math.min(1, (ms - at) / dt)) : 0
  const rows = tape.frames[lo].map((c) => {
    const q = tape.frames[lo + 1]?.find((x) => x.key === c.key)
    if (!q || dt > 600 || Math.hypot(q.x - c.x, q.y - c.y, q.z - c.z) > 10) return c
    return {
      ...c,
      x: interpolate(c.x, q.x, t),
      y: interpolate(c.y, q.y, t),
      z: interpolate(c.z, q.z, t),
      yaw: turn(c.yaw, q.yaw, t),
      pitch: interpolate(c.pitch, q.pitch, t),
      movement: (Math.hypot(q.x - c.x, q.y - c.y, q.z - c.z) * 1000) / dt,
    }
  })
  return { rows, index: lo, event: tape.events.findLast((e) => e.at <= ms) || tape.events[0] }
}

// Keep one short, bounded report in this connection only. The current frame
// is captured after both its public contacts and its owner record are read.
// Opening a replay takes a frozen copy, and never sends a flight command.
export function dutyRecorder() {
  let tape, last, identifiers
  function clear() {
    tape = last = identifiers = undefined
  }
  function observe(s) {
    if (!s.features?.safety || !s.me || !s.self || !s.scene) return
    const { sector, frame } = s.scene
    const place = sector.id + '-' + (sector.orbit || 0)
    const peers = new Map()
    const put = (e) => {
      if (e && !e.docked && e.action !== 'cross' && peers.size < 8) peers.set(e.id, e)
    }
    if (!s.me.docked) {
      // Include the actual officer and subject as a pair. The viewer can
      // see incoming notifications and public flags, never a peer's clocks.
      for (const e of s.entities) {
        if (e.kind !== 'guard' || !watch.has(e.flag) || peers.size > 6) continue
        const target = s.entities.find((p) => p.kind === 'player' && p.id === e.target && !p.docked)
        if (target) {
          put(target)
          put(e)
        }
      }
      for (const e of s.entities)
        if (e.kind === 'player' && (flags.has(e.flag) || s.contactNotices?.has(e.id))) put(e)
    }
    // Retain the public contact briefly after the last flag expires.
    // Otherwise the final frame could incorrectly suggest ongoing rights.
    const trigger = peers.size > 0
    if (
      !trigger &&
      tape &&
      !s.me.docked &&
      last.place === place &&
      frame - last.seen <= 6 &&
      frame > last.frame
    ) {
      for (const e of s.entities) {
        if (e.kind === 'player' && identifiers.has(e.id + '@' + (e.class || 0))) put(e)
      }
    }
    // Include the same unit switching off pursuit without recording
    // two minutes of inactivity or discarding the event after 60 seconds.
    const post = watchDuty(s)?.ship
    if (
      post &&
      !s.me.docked &&
      tape &&
      last.place === place &&
      frame >= last.frame &&
      frame - last.seen <= 6 &&
      identifiers.has(post.id + '@' + (post.class || 0))
    )
      put(post)
    if (!peers.size) return
    if (
      !tape ||
      last.place !== place ||
      frame < last.frame ||
      frame - last.frame > 8 ||
      tape.ships.length >= 64
    ) {
      tape = { key: 'local', zone: sector.name, security: sector.security, ships: [], frames: [], times: [] }
      identifiers = new Map()
      last = { place, frame: frame - 1 }
    }
    if (frame === last.frame) return
    const index = (e) => {
      const key = e.id + '@' + (e.class || 0)
      if (!identifiers.has(key)) {
        identifiers.set(key, tape.ships.length)
        tape.ships.push({ name: e.name, kind: e.kind, class: e.class || 0 })
      }
      return identifiers.get(key)
    }
    const data = []
    for (const e of peers.values()) {
      const w = warrant(s, e)
      if (!w) continue
      const mate = e.kind === 'guard' ? peers.get(e.target) : null
      const permit = e.id === s.id ? 'own' : w.blocked ? 'blocked' : w.risk
      data.push([
        index(e),
        e.x,
        e.y,
        e.z || 0,
        e.face?.[0] || 0,
        e.face?.[1] || 0,
        e.shield || 0,
        e.hp || 0,
        e.flag || '',
        e === post ? onDuty : mate ? index(mate) : -1,
        permit,
        w.pressure || '',
      ])
    }
    if (!data.length) return
    last = { frame, place, seen: trigger ? frame : last.seen }
    tape.frames.push(data)
    tape.times.push(frame * 200)
    while (tape.frames.length > 301 || tape.times.at(-1) - tape.times[0] > 60000) {
      tape.times.shift()
      tape.frames.shift()
    }
  }
  function local() {
    if (!tape?.frames.length) return
    return {
      ...tape,
      ships: tape.ships.slice(),
      frames: tape.frames.slice(),
      times: tape.times.map((n) => n - tape.times[0]),
    }
  }
  return { clear, observe, local }
}
