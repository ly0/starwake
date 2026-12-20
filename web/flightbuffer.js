import { headingDelta, interpolatePoint, mix } from './crust.js'

export function flightBlend(a, b, t) {
  if (!a || a.ref !== b.ref || t >= 1) return { ...b }
  const i = { ...b }
  for (const key of [
    'height',
    'speed',
    'side',
    'vs',
    'groundSpeed',
    'gear',
    'tilt',
    'pitch',
    'bank',
    'thrust',
    'lift',
    'throttle',
    'skids',
  ]) {
    if (Number.isFinite(a[key]) && Number.isFinite(b[key])) i[key] = mix(a[key], b[key], t)
  }
  i.at = interpolatePoint(a.at, b.at, t)
  i.yaw = a.yaw + headingDelta(b.yaw, a.yaw) * t
  if (b.life && a.life)
    i.life = b.life.map((q) =>
      flightBlend(
        a.life.find((v) => v.id === q.id),
        q,
        t,
      ),
    )
  if (b.traffic && a.traffic)
    i.traffic = b.traffic.map((q) =>
      flightBlend(
        a.traffic.find((v) => v.key === q.key),
        q,
        t,
      ),
    )
  return i
}

// The grid advances every 200 ms. Anchor playback to the simulation
// tick, then absorb small variations in the time each packet arrives.
// Every pose is bounded by two received samples. Commands and touchdown
// permission still go straight to the server, outside this visual clock.
const period = 200,
  reserve = 42
export function flightBuffer() {
  const frames = []
  let origin, lastPacket, shown, cursor
  function clear() {
    frames.length = 0
    cursor = shown = origin = lastPacket = undefined
  }
  function record(sample, time) {
    const tail = frames.at(-1)
    if (tail && tail.ref === sample.ref && tail.tick === sample.tick) {
      frames[frames.length - 1] = sample
      return
    }
    const elapsed = sample.tick - tail?.tick
    if (!tail || tail.ref !== sample.ref || elapsed < 1 || elapsed > 4 || time - lastPacket > 1200) clear()
    const zero = time - sample.tick * period
    if (origin == null) origin = zero
    else origin += Math.min(4, Math.max(-4, (zero - origin) * 0.09))
    lastPacket = time
    frames.push(sample)
    if (frames.length > 7) frames.shift()
  }
  function pose(now) {
    if (!frames.length) return
    const latest = frames.at(-1)
    const target = (now - origin - reserve) / period - 1
    const step = (now - shown) / period
    if (shown == null || step > 2.5 || step < 0) cursor = Math.min(latest.tick, target)
    else {
      // When a packet is late, wait at the last verified position. Ease
      // back to the regular delay without jumping through the next pose.
      const drift = target - cursor - step
      const rate = 1 + Math.max(-0.14, Math.min(0.22, drift * 0.56))
      cursor = Math.min(latest.tick, cursor + step * rate)
    }
    shown = now
    while (frames.length > 1 && cursor >= frames[1].tick) frames.shift()
    const [a, b] = frames
    if (!b || cursor <= a.tick) return a
    return flightBlend(a, b, (cursor - a.tick) / (b.tick - a.tick))
  }
  return { clear, record, pose }
}
