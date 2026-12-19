import { crossingCurve } from './foldspeed.js'

// Fitting preview and instruments only. All steering, acceleration and
// handoffs run on the server. Seconds, kg, m/s (local scene distances in km).
export const step = 0.2
export const stopFloor = 0.5
const padded = (sec) => sec.toFixed(1) + ' s'
const ticks = (t) => Math.max(0, Math.ceil(t / step - 1e-10))
const timed = (t) => ticks(t) / 5
const ranked = (values, sign) =>
  values
    .sort((a, b) => b - a)
    .reduce((base, x, i) => base * (1 + sign * x * Math.exp(-((i / 2.67) ** 2))), 1)

export function resolveDrive(hull, baseSpeed, slots, modules, ranks) {
  if (!hull?.mass) return
  const agility = [],
    velocity = []
  let mass = hull.mass,
    bonus = hull.bonus,
    cost = 30
  for (const id of slots) {
    const mod = modules[id]?.drive
    if (!mod) continue
    if (mod.plating) mass += Math.round(hull.mass * mod.plating)
    if (mod.agility) agility.push(mod.agility)
    if (mod.velocity) velocity.push(mod.velocity)
    if (mod.pulse) {
      bonus = 3.2
      cost = 60
    }
  }
  const inertia = hull.inertia * (1 - 0.05 * (ranks[12] || 0)) * ranked(agility, -1)
  bonus *= 1 + 0.05 * (ranks[13] || 0)
  const cruise = Math.round(baseSpeed * ranked(velocity, 1))
  const hotMass = mass + hull.addition
  const peak = Math.round(cruise * (1 + (bonus * hull.thrust) / hotMass))
  return { mass, hotMass, cruise, peak, inertia, thrust: hull.thrust, bonus, cost }
}

export const tau = (d, hot = false) => (hot ? d.hotMass : d.mass) * d.inertia * 1e-6
export const thresholdTime = (d) => (d ? timed(tau(d) * Math.log(4)) : 2.6)
export function topSpeed(s) {
  if (s.self?.waves?.speed>0) return s.self.waves.speed
  const d = s.brief?.stats?.drive
  const raw = d && s.self?.boost > 0 ? d.peak : s.self?.maxSpeed || d?.cruise || 0
  const idx=s.self?.optics?.device
  return idx ? Math.round(raw*(s.products?.articles?.[idx-5000]?.stats?.drift||1)) : raw
}
// Normalised visual and acoustic drive load. A stopped drive stays dark
// even while residual velocity carries the ship past its destination. In
// manual flight we know the order directly, including at zero airspeed.
export function driveLoad(s) {
  const m = s.self
  if (!m || m.docked || m.action === 'idle' || m.helm?.ballast) return 0
  if (['slip', 'cross', 'jump'].includes(m.action)) return 1
  if (m.helm?.percent || m.helm?.berth) {
    // The governor may ask for less than the selected ceiling to
    // remain at range. Commands are in mm/s, before frame smoothing.
    const effort = m.helm.command ? Math.hypot(...m.helm.command) : 0
    return Math.min(1, effort / (1000 * Math.max(1, topSpeed(s))))
  }
  if (m.action === 'cruise') return Math.min(1, Math.max(0, (Number(m.target) || 0) / 100))
  if (m.alignment && !m.alignment.runway) return 1
  // The automatic controller exposes speed, but not individual burns.
  return Math.min(1, Math.max(0, (m.speed || 0) / Math.max(1, topSpeed(s))))
}

export const pulseLeft = (m) => (m?.boostTicks ?? (m?.boost || 0) * 5) / 5

// Reuse the two-stage coast integral. A paid mass cycle overrides the
// temporary stage, never the fitted hull or the actual thruster state.
export function coastDrive(d, m) {
  const b = m?.helm?.ballast
  return b ? { ...d, hotMass: b.mass, inertia: b.inertia } : d
}
export const coastTicks = (m) => m?.helm?.ballast?.ticks ?? m?.boostTicks ?? (m?.boost || 0) * 5

// Exact displacement under zero thrust. Stop at the same threshold as
// the server, cutting the integral at pulse expiry when necessary.
export function glide(d, speed = d.cruise, pulse = 0) {
  let metres = 0,
    time = 0
  for (const hot of pulse > 0 ? [true, false] : [false]) {
    if (speed < stopFloor) break
    const k = tau(d, hot),
      t = Math.min(hot ? pulse : Infinity, (Math.floor((Math.log(speed / stopFloor) * k) / step) + 1) / 5)
    const change = -speed * Math.expm1(-t / k)
    metres += change * k
    speed -= change
    time += t
  }
  return { metres, time }
}

// Closing time under sustained thrust. A scheduled warp to a gate
// carries its actual exit velocity into the approach. Local departures
// default to rest. This excludes final braking and turn time.
export function interceptTime(d, metres, defaultSpeed, entering = 0) {
  if (metres <= 0) return 0
  if (!d) return metres / defaultSpeed
  const k = tau(d)
  let low = metres / d.cruise,
    high = low + k
  for (let i = 0; i < 32; i++) {
    const t = (low + high) / 2
    if (d.cruise * t + (d.cruise - entering) * k * Math.expm1(-t / k) < metres) low = t
    else high = t
  }
  return timed(high)
}

export function speedAt(d, t, pulse = 0) {
  const lit = Math.min(pulse, t)
  const v = lit ? -d.peak * Math.expm1(-lit / tau(d, true)) : 0
  return t > lit ? d.cruise + (v - d.cruise) * Math.exp(-(t - lit) / tau(d)) : v
}
export const rangeLabel = (metres) =>
  metres >= 1000 ? (metres / 1000).toFixed(2) + ' km' : Math.round(metres) + ' m'
export const tonnes = (mass) => (mass / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' t'
const delta = (v, ref, places = 1, sign = 1) => {
  const val = +(v - ref).toFixed(places)
  if (!val) return ''
  return `<em class="${val * sign > 0 ? 'gain' : 'loss'}">${val > 0 ? '+' : ''}${val.toFixed(places)}</em>`
}

// Two curves share a speed scale. Dotted ivory is the current hull, cyan
// is the proposed fit. Their 75% instants need not have the same speed.
export function drivePreview(d, b) {
  if (!d || !b) return ''
  const time = thresholdTime(d),
    before = thresholdTime(b),
    metres = glide(d).metres
  const span = Math.max(6, Math.ceil(Math.max(time, before) * 1.75))
  const max = Math.max(d.cruise, b.cruise)
  const x = (t) => 3 + (186 * t) / span,
    y = (v) => 64 - (57 * v) / max
  const curve = (drive) =>
    Array.from(
      { length: 65 },
      (_, i) =>
        `${i ? 'L' : 'M'}${x((i * span) / 64).toFixed(2)},${y(speedAt(drive, (i * span) / 64)).toFixed(2)}`,
    ).join('')
  const sample = curve(d)
  const cx = x(time),
    cy = y(speedAt(d, time))
  const changed = b.cruise !== d.cruise || Math.abs(tau(b) - tau(d)) > 1e-8
  const label = `从静止起步 · 达到 75% 巡航速度需要 ${padded(time)}${changed ? '，原配置 ' + padded(before) : ''}。实际折航还需速度方向偏差不超过 5°。`
  return `<section class="drive-profile" data-threshold="${time}">
  <div class="d-heading">起步至 75% <b>${delta(time, before, 1, -1)} ${padded(time)}</b></div>
  <svg role="img" viewBox="0 0 192 77" aria-label="${label}"><title>${label}</title>
    <path d="M3 7H189M3 21.25H189M3 35.5H189M3 49.75H189M3 64H189M49.5 7V64M96 7V64M142.5 7V64M189 7V64" class="d-grid"/>
    <path d="${sample}V64H3Z" class="d-fill"/>
    ${changed ? `<path d="${curve(b)}" class="d-old"/>` : ''}
    <path d="${sample}" class="d-proposal"/>
    <path d="M${cx} 64V${cy}H3" class="d-ref"/>
    <circle cx="${cx}" cy="${cy}" r="2.65"/>
    <text x="3" y="75">0</text><text x="${cx}" text-anchor="middle" y="75">${padded(time)}</text><text x="189" text-anchor="end" y="75">${span} s</text>
  </svg>
  <div class="d-key"><span>${changed ? '模拟' : '当前'} · ${d.cruise} m/s</span>${changed ? '<span>原装配</span>' : ''}</div>
  <dl>
    <dt>整舰质量</dt><dd>${tonnes(d.mass)}</dd>
    <dt>惯性系数</dt><dd>${delta(d.inertia, b.inertia, 3, -1)}${d.inertia.toFixed(3)}</dd>
    <dt title="由满速切断推进至静止，未启用增压">停车滑行</dt><dd>${rangeLabel(metres)}</dd>
    <dt title="增压器工作时增加的推进质量">增压质量</dt><dd>${tonnes(d.hotMass)}</dd>
    <dt title="增压后目标极速，6 秒内未必达到">增压上限</dt><dd>${d.peak} m/s</dd>
    <dt title="静止启动增压，全速飞行 6 秒时的瞬时速度">增压 6 秒</dt><dd>${delta(speedAt(d, 6, 6), speedAt(b, 6, 6), 0)}${Math.round(speedAt(d, 6, 6))} m/s</dd>
  </dl></section>`
}

// Scalar two-burn solution for a stationary start and an exact halt.
// x+tau*v advances by cruise*dt in the long accelerating phase, so
// no per-tick iteration is needed for distant personal coordinates.
export function rendezvousTime(d, metres) {
  if (metres <= 1e-5) return 0
  const k = tau(d),
    V = d.cruise
  const lead = ticks(metres / V - k - step),
    u = lead * step
  const v = -V * Math.expm1(-u / k),
    offset = metres - u * V
  const brake = Math.max(1, Math.round((k * Math.LN2) / step))
  for (let n = 2; n <= Math.ceil((5 * k) / step) + 6; n++) {
    const j = Math.min(Math.floor(n / 2), brake),
      a = (n - j) * step,
      b = j * step
    const ea = Math.exp(-a / k),
      eb = Math.exp(-b / k),
      x = eb * (1 - ea),
      y = 1 - eb
    const det = a * y - b * x,
      terminal = -ea * eb * v
    if (
      Math.max(Math.abs(y * offset - b * terminal), Math.abs(a * terminal - x * offset)) <=
      V * det * (1 + 5e-13)
    )
      return (lead + n) / 5
  }
  return interceptTime(d, metres, V) + thresholdTime(d)
}

// leg() includes a fixed 13-tick calibration for the unmodified starter.
// Keep that public timetable intact for transport and for older hosts.
export const calibration = (drive) => Math.round(thresholdTime(drive) * 5)
export function departureTicks(s, matching = false) {
  const a = s.self?.alignment
  if (matching && a && a.left >= 0) return Math.max(1, a.left)
  if (matching && !a && !s.features?.inertia) return 13 - Math.round((s.self?.phase || 0) * 11)
  return calibration(s.brief?.stats?.drive)
}
export function adjustedLeg(leg, drive) {
  if (!drive || !leg?.time) return leg
  let { rate, inbound } = leg
  if (inbound && !inbound.kind && drive.cruise) {
    rate = drive.warp ?? rate
    inbound = crossingCurve(leg.au, rate, drive.cruise)
  }
  const ticks = inbound?.ticks ?? Math.round(leg.time * 5) - 13
  return { ...leg, ...(inbound ? { rate, inbound } : {}), time: (ticks + calibration(drive)) / 5 }
}
export function fittedReport(report, drive) {
  if (!report || !drive || report.calibration != null) return report
  const ticks = calibration(drive)
  const legs = report.legs.map((l) => adjustedLeg(l, drive))
  const landing = adjustedLeg(report.landing, drive)
  const delay = legs.reduce((t, l) => t + Math.round(l.time * 5), Math.round((landing?.time || 0) * 5)) / 5
  return { ...report, legs, landing, delay, calibration: ticks }
}
