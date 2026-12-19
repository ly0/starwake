// A read-only six-second preview for the local, manual helm. Work in
// metres, m/s and simulation ticks. Never carry estimates into the next
// server fix or feed the preview back to a navigation command.
import { glide, pulseLeft, step, tau } from './propulsion.js'
import { indicatedAxis, helmAxis } from './vectorhelm.js'
import { localLimitKM } from './flightbounds.js'

const steps = Math.round(6 / step)

// Each private fix has three triples of millimetres plus optional
// micrometre remainders, in position, motion and command order.
export function helmVector(h, field) {
  const offset = field === 'position' ? 0 : field === 'motion' ? 3 : 6
  return h?.[field]?.map((v, i) => v * 0.001 + (h.fine?.[offset + i] ?? 0) * 1e-6)
}

// A hypothetical heading supersedes the ENTIRE previous order, including
// its fractional components. Keep the independent motion and position fix.
export function proposedCruise(m, axis) {
  const h = m.helm
  return {
    ...m,
    action: 'cruise',
    helm: { ...h, command: axis.map((v) => v * 1000), fine: h?.fine?.slice(0, 6) },
  }
}

export function speedForecast(d, m, me, setting, bound = localLimitKM, probe, includeDrift = false) {
  if (!d || !me || m?.docked || !['idle', 'cruise'].includes(m?.action) || !(setting >= 0 && setting <= 100))
    return null
  const h = m.helm
  if (m.speed && !h?.motion) return null
  const velocity = helmVector(h, 'motion') || [0, 0, 0]
  const pos = helmVector(h, 'position') || [me.x * 1000, me.y * 1000, (me.z || 0) * 1000]
  const axis =
    setting && (m.action === 'cruise' ? helmAxis(helmVector(h, 'command')) : indicatedAxis(me.face))
  if (setting && !axis) return null
  const direction = axis ? [axis.x, axis.y, axis.z] : [0, 0, 0]
  const remaining = Math.round(pulseLeft(m) / step)
  const speeds = [Math.hypot(...velocity)]
  const ceiling = (d.cruise * setting) / 100
  const hot = (d.peak * setting) / 100
  const interrupted = setting === 0 ? h?.strike?.until : 0
  const limit = bound * 1000
  const course = []
  // Report only the first *continuous* opportunity to coast clear.
  // A turn could open another window later. Do not infer monotonicity
  // or promise a second chance beyond a predicted contact.
  let cutUntil = h?.strike?.until ? -1 : undefined
  const sample = (p) => {
    course.push({ x: p[0] * 0.001, y: p[1] * 0.001, z: p[2] * 0.001 })
  }
  if (setting || includeDrift) sample(pos)
  // The final active tick has both the extra mass and the higher cap.
  // On expiry keep the complete velocity, including any overspeed.
  for (let i = 1; i <= steps; i++) {
    const boost = i <= remaining
    const requested = boost ? hot : ceiling
    const k = tau(d, boost)
    const fraction = -Math.expm1(-step / k)
    if (setting && probe) {
      const point = probe(
        pos,
        velocity,
        direction.map((x) => x * requested),
        k,
        step,
      )
      if (point) {
        sample(point)
        return {
          speeds,
          remaining,
          hot,
          ceiling,
          at: i,
          cut: '擦碰',
          course,
          cutUntil: probe.blocksGlide ? (cutUntil ?? i - 1) : undefined,
        }
      }
    }
    let crossing = false
    for (let j = 0; j < 3; j++) {
      const u = direction[j] * requested
      const change = (u - velocity[j]) * fraction
      pos[j] += u * step - change * k
      velocity[j] += change
      if (Math.abs(pos[j]) > limit || (Math.abs(pos[j]) === limit && u * pos[j] > 0)) crossing = true
    }
    // Client-side forecasts always end at first contact. The authoritative
    // coast strike, if present, applies only at zero throttle.
    if (i === interrupted || crossing) {
      if (setting || includeDrift) sample(pos.map((x) => Math.max(-limit, Math.min(limit, x))))
      return { speeds, remaining, hot, ceiling, at: i, cut: i === interrupted ? '擦碰' : '触边', course }
    }
    if (setting || includeDrift) sample(pos)
    const speed = Math.hypot(...velocity)
    if (setting && probe?.blocksGlide && cutUntil === undefined && speed >= 0.5 && i < steps) {
      const coast = glide(d, speed, Math.max(remaining - i, 0) * step)
      if (probe.blocksGlide(pos, velocity, coast.metres / speed)) cutUntil = i - 1
    }
    if (!setting && speed < 0.5) velocity.fill(0)
    speeds.push(!setting && speed < 0.5 ? 0 : speed)
  }
  return { speeds, remaining, hot, ceiling, at: steps, cut: '', course }
}

// The midpoint is "now" in split mode. A past sample never moves into
// the forecast half, including on a skipped frame or after reconnect.
export function plotSpeed(svg, trace, frame, speed, limit, reference, ahead) {
  const now = ahead ? 142 : 282
  const history = ahead ? trace.filter((r) => r.frame >= frame - 30) : trace
  const max = Math.max(1, limit, ...history.map((r) => r.speed), ...(ahead?.speeds || []))
  const x = (tick) => (now + (tick * 14) / 3).toFixed(1)
  const y = (v) => (49 - (47 * v) / max).toFixed(1)
  const $ = (q) => svg.querySelector(q)
  const path = (name, d) => $(name).setAttribute('d', d)
  const past = history.map(({ frame: f, speed: v }, i) => `${i ? 'L' : 'M'}${x(f - frame)},${y(v)}`).join('')
  path('.d-fill', past ? past + `V49H${x(history[0].frame - frame)}Z` : '')
  path('.d-proposal', past)
  // Preserve each received contact while it falls within the time scale.
  path(
    '.d-impact',
    history
      .filter((r) => r.touch)
      .map((r) => `M${x(r.frame - frame)} ${y(r.speed)}m0 -2.6l2.6 2.6-2.6 2.6-2.6-2.6Z`)
      .join(''),
  )
  const cursor = $('.d-current')
  cursor.setAttribute('cx', now)
  cursor.setAttribute('cy', y(speed))
  // Keep time labels clear of both ends of the graph. The last few
  // samples can sit on the cap for the entire width of the time label.
  const labelY = (values) => {
    if (!values.length) return 10
    const low = Math.min(...values),
      high = Math.max(...values)
    return low + high > max ? 45 : 10
  }
  const left = $('.d-past')
  left.textContent = ahead ? '−6 s' : '12 s'
  left.setAttribute('y', labelY(history.filter((r) => Number(x(r.frame - frame)) <= 28).map((r) => r.speed)))
  svg.classList.toggle('forecasting', !!ahead)
  if (!ahead) {
    path('.d-ref', `M0 ${y(reference)}H284`)
    svg.setAttribute('aria-label', '近 12 秒实际航速')
    return ''
  }
  const { speeds, remaining, hot, ceiling, cut, at } = ahead
  $('.d-future text').setAttribute('y', labelY(speeds.slice(24)))
  const end = x(at),
    change = x(Math.min(remaining, at))
  const start = remaining > 0 ? hot : ceiling
  const goal = `M142 ${y(start)}H${change}` + (remaining < at ? `V${y(ceiling)}H${end}` : '')
  path('.d-ref', goal)
  path('.d-forecast', speeds.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join(''))
  path('.d-expiry', remaining > 0 && remaining < at ? `M${change} 1V49` : '')
  path('.d-terminal', cut ? `M${end} 1V49` : '')
  const windowEnd = x(ahead.cutUntil ?? 0)
  path('.d-reaction', ahead.cutUntil > 0 ? `M142 47H${windowEnd}v-4` : '')
  const endpoint = $('.d-end')
  endpoint.style.display = cut ? 'none' : ''
  endpoint.setAttribute('cx', end)
  endpoint.setAttribute('cy', y(speeds.at(-1)))
  const value = cut ? `${(at * step).toFixed(1)} s ${cut}` : `+6 s ≈ ${Math.round(speeds.at(-1))} m/s`
  const margin = ahead.cutUntil > 0 ? `，预计收油余量 ${(ahead.cutUntil * step).toFixed(1)} 秒` : ''
  svg.setAttribute('aria-label', '左侧 6 秒实测，右侧 6 秒航速预报。' + value + margin)
  return value
}
