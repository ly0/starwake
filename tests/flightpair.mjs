import { flightBuffer, flightTickMs } from '../web/flightbuffer.js'

// Scale, azimuth offset and pitch offset. The first six cover the trail
// and side views. Include low, forward and close views in the second set.
export const views = [
  [1, 0, 0],
  [4.55, 0, 0],
  [4.55, 1.47, 0],
  [2.7, -1.2, -0.34],
  [1.7, 2.5, 0],
  [4.55, -1.47, 0],
  [0.54, 1.43, -0.64],
  [1, Math.PI, -0.5],
  [4.55, Math.PI, 0],
  [2.5, -2.31, -0.22],
  [4.55, 1.62, -0.46],
  [2.4, 0.47, -0.31],
]

// An uneven render clock on top of unchanged 200 ms radio fixes.
// Reuse the same timestamps for queue bounds and for Chrome pixels.
export function unevenTimes(route, hz, id, trial = 0, pauseMs = flightTickMs) {
  let state = (47271 + hz * 7 + (id + trial * 311) * 65535) >>> 0
  const random = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
  const times = [0]
  const pause = pauseMs / 1000
  const end = (route.length - 1) * flightTickMs
  while (times.at(-1) < end - 1e-8) {
    const step = Math.min(pause, (0.75 + 0.5 * random()) / hz)
    times.push(times.at(-1) + 1000 * (random() < 0.8 / hz ? pause : step))
  }
  return times
}

export function positions(route, hz, times) {
  const buffer = flightBuffer()
  const frames = []
  let tick = 0
  const count = times?.length ?? Math.floor(((route.length - 1) * flightTickMs * hz) / 1000) + 1
  for (let i = 0; i < count; i++) {
    const ms = times ? times[i] : (1000 * i) / hz
    while (tick < route.length && tick * flightTickMs <= ms + 1e-7) {
      buffer.record(route[tick], tick * flightTickMs)
      tick++
    }
    frames.push(buffer.pose(ms))
  }
  return frames
}

// Follow a throttle ramp from hover and engage the booster. The
// horizontal positions on either side of a 200 ms radio update form
// a chord. The dial speed varies continuously between the two reports.
export function boostTrack(hz, frames, leg, speed) {
  const dt = flightTickMs / 1000
  const route = [{ x: 0, y: 0, velocity: 0, yaw: leg, turn: 0 }]
  for (let k = 1; k <= Math.ceil((frames + 120) / (dt * hz)) + 1; k++) {
    const last = route.at(-1)
    const t = k * dt
    const top = t < 1.6 ? speed / 1.86 : speed
    const target = Math.min(1, t * 0.68) * top
    const velocity = last.velocity + (target - last.velocity) * (1 - Math.exp(-dt / 2.1))
    const rudder = t < 3.2 ? 0 : t < 5.2 ? -1 : 1
    const turn = last.turn + ((1.31 * rudder) / (1 + (0.73 * velocity) / top) - last.turn) * 0.33
    const yaw = last.yaw + turn * dt
    route.push({
      x: last.x + velocity * dt * Math.sin(yaw),
      y: last.y + velocity * dt * Math.cos(yaw),
      velocity,
      yaw,
      turn,
    })
  }
  return Array.from({ length: frames + 120 }, (_, j) => {
    const q = Math.max(0, j) / (dt * hz)
    const i = Math.floor(q)
    const a = route[i],
      b = route[i + 1]
    const mix = (key) => a[key] + (b[key] - a[key]) * (q - i)
    return { x: mix('x'), y: mix('y'), yaw: mix('yaw'), speed: mix('velocity') }
  })
}

// Share the exact same helmsman between the bounds tests and the
// WebGL replay. Each call returns the next interpolated ground chord.
export function alternatingHelm(hz, velocity, course, path, cadence) {
  const dt = 1 / hz,
    tick = flightTickMs / 1000
  let yaw = course,
    rate = 0,
    side = 0,
    updates = 0
  return (i) => {
    // Fixed forward speed, alternating A/D, Q/E, or both.
    // Use the 200 ms steering and jet response from pilotage().
    const top = Math.max(velocity, 290)
    const rudder = 1.31 / (1 + (0.73 * velocity) / top)
    while (i * dt > updates * tick + 1e-8) {
      const sign = Math.floor(updates / cadence) % 2 ? -1 : 1
      rate += ((path === 'slide' ? 0 : sign * rudder) - rate) * 0.33
      yaw += rate * tick
      side += ((path === 'rudder' ? 0 : sign * top * 0.328) - side) * 0.22
      updates++
    }
    return { bearing: yaw + Math.atan2(side, velocity), speed: Math.hypot(velocity, side), side }
  }
}

// Run two copies of the renderer on the same instrument track. The
// reference gets all worker replies before its next frame. The second
// gets the *same real computations* with deterministic delivery stalls.
// Do not compare adjacent images: a bank over a cliff moves most pixels.
export async function pairedFlight({
  chart,
  leg,
  length,
  speed,
  clearance,
  bursts = false,
  hardTurn = false,
  edge = false,
  weave,
  weaveHz = 60,
  lag = 1.25,
  replay,
  pause,
  stagger = false,
  departure,
}) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./crust.js')
  const { gridBasis, planePoint, fromPlane } = await import('./heightfield.js')
  const { flightTickMs } = await import('./flightbuffer.js')
  const fixed = !!(weave || replay)
  const times = replay?.times
  const hz = fixed ? weaveHz : edge ? 120 : 60,
    frames = replay
      ? replay.frames.length
      : weave
        ? weave.length - hz
        : departure
          ? departure.length - 120
          : Math.floor((length * hz) / speed),
    warm = fixed || edge || departure || hardTurn ? 2 * hz : 36
  const width = 1024,
    height = edge || fixed ? 608 : 576
  const interval = (hz * flightTickMs) / 1000
  if (pause && !Number.isInteger(interval)) throw Error('Pause needs an integral number of frames per fix')
  const requests = [0, 0]
  const outside = [0, 0]
  const { apron, vergeReach, vergeEdge, vergeCeiling } = await import('./stand.js')
  const views = []
  const NativeWorker = window.Worker
  const now = Object.getOwnPropertyDescriptor(performance, 'now')
  const queued = new Set()
  let tick = 0,
    delayed = false,
    holds = 0,
    delivered = 0
  function timed(callback) {
    // Only the synchronous frame and delivery callbacks use the test
    // clock. The rest of the game and the actual workers run normally.
    Object.defineProperty(performance, 'now', { configurable: true, value: () => (tick * 1000) / hz })
    try {
      return callback()
    } finally {
      if (now) Object.defineProperty(performance, 'now', now)
      else delete performance.now
    }
  }
  class Replies extends NativeWorker {
    constructor(url, opts) {
      super(url, opts)
      if (!String(url).endsWith('/landworker.js')) return
      const pending = new Map()
      this.addEventListener('message', (e) => {
        e.stopImmediatePropagation()
        const job = pending.get(e.data.ref)
        if (!job) return
        pending.delete(e.data.ref)
        job.resolve(e)
      })
      this.addEventListener('error', () => {
        for (const job of pending.values()) job.resolve(null)
      })
      let sent = 0
      const send = this.postMessage.bind(this)
      this.postMessage = (msg, ...args) => {
        if (!msg.trees) requests[delayed ? 0 : 1]++
        const stall = Math.floor(tick / 2) % 7 === 3 ? 1.8 : 0.93
        // A sudden stall after a period of fast replies, then recovery.
        let delay = hardTurn || fixed ? lag : 0.445 * stall
        if (bursts || departure || edge) {
          // In the departure pass the stall straddles the change of bank.
          const t = (tick - 100 - warm + (departure ? 1.75 * hz : 0)) % (5.25 * hz)
          if (t >= 1.5 * hz && t <= 2.2 * hz) delay = departure || edge ? 1.25 : 0.94
          else if (t >= 3.7 * hz && t <= (263 * hz) / 60 && msg.trees !== 2)
            delay = departure || edge ? 1.18 : 0.87
          else delay = stall > 1 ? 0.25 : 0.11
        }
        if (fixed && bursts) {
          // Offset the three streams independently, just like the clock
          // in airpath. Releasing a batch together can evict the last
          // displayed page if the history keeps only unshown forecasts.
          const k = Number(msg.trees)
          const t = ((tick - 100 - warm) / hz) % 5.25
          if (t >= 1.5 && t <= 2.2) delay = k === 2 ? lag : lag - 0.002 * k
          else if (t >= 3.7 && t <= 4.39 && k !== 2) delay = lag - 0.07
          else delay = sent++ % 7 === 3 ? 0.25 : 0.11
        }
        if (stagger) delay += [0, 0.003, 0.001][Number(msg.trees)]
        if (pause?.frozen && tick >= 100 + warm + pause.end) delay = pause.reply / 1000
        // An uneven run delivers on the first actual draw after the
        // deadline. The reference view always gets the next draw.
        const due = tick + (delayed ? delay * hz - 1e-8 : 0)
        const job = { worker: this, delayed, due }
        job.ready = new Promise((resolve) => {
          job.resolve = resolve
        })
        queued.add(job)
        pending.set(msg.ref, job)
        send(msg, ...args)
      }
    }
    terminate() {
      for (const job of queued) if (job.worker === this) queued.delete(job)
      super.terminate()
    }
  }
  // Turn through a quarter circle onto the boundary between two
  // 32 m sheets. Stay exactly on it through two worker stalls, with
  // the normal planet-to-grid round trip on both sides of the worker.
  function boundary(c) {
    const base = chart.sites[0].at
    const plane = gridBasis(base)
    const radius = 512
    const points = Array.from({ length: frames + hz }, (_, i) => {
      if (weave) {
        const { x, z, yaw, groundSpeed, side } = weave[i]
        const at = fromPlane(plane, c.R, x, z)
        return { at, ground: c.level(at), yaw, groundSpeed, side }
      }
      const distance = speed * (i / hz)
      const a = Math.min(Math.PI / 2, distance / radius)
      const remaining = distance - (radius * Math.PI) / 2
      const x = remaining < 0 ? radius * Math.sin(a) : radius
      const z = remaining < 0 ? radius * (1 - Math.cos(a)) : radius + remaining
      const at = i ? fromPlane(plane, c.R, x, z) : base
      return { at, ground: c.level(at), yaw: Math.PI / 2 + a }
    })
    return (i) => {
      const { at, ground, yaw } = points[i]
      let hill = ground
      const reach = weave ? hz : 86
      for (let j = -reach; j <= reach; j++)
        hill = Math.max(hill, points[Math.max(0, i + j)].ground - Math.abs(j) * (weave ? 135 / hz : 1.4))
      return {
        at,
        yaw,
        height: hill + clearance,
        phase: 'air',
        speed: weave || i ? speed : 0,
        groundSpeed: points[i].groundSpeed ?? (weave || i ? speed : 0),
        side: points[i].side,
        bank: 0,
        pitch: 0,
        thrust: 1,
        gear: 0,
        tilt: 0.16,
        lift: 0.42,
      }
    }
  }
  function track(c) {
    const start = (leg * Math.PI) / 6 + 0.134
    const yaw = (d) => {
      if (!hardTurn) return start + 0.42 * Math.sin((d - 200) * 0.0018)
      // A held pose followed by a bank at full speed. Measure each
      // chord at the middle of a server tick, not per render frame.
      const dt = flightTickMs / 1000
      const t = d > 0 ? (Math.ceil(d / speed / dt - 1e-7) - 0.5) * dt : 0
      return Math.PI - 2.19 - 0.87 * Math.sin(0.88 * t)
    }
    // Integrate a winding track at ~8 m intervals. Look ahead and back
    // along it to get a smooth altitude over both sides of the ridge.
    const points = Array.from({ length: frames + 240 }, (_, i) => {
      if (departure) {
        const p = departure[Math.max(0, i - 120)]
        const at = offsetPoint(chart.sites[0].at, p.x, p.y, c.R)
        return { at, base: c.level(at), ...p }
      }
      const d = ((i - 120) * speed) / hz
      const n = Math.round(Math.abs(d) / 8) + 1,
        step = d / n
      let x = 0,
        y = 0
      for (let k = 0; k < n; k++) {
        const a = yaw((k + 0.5) * step)
        x += step * Math.sin(a)
        y += step * Math.cos(a)
      }
      const at = offsetPoint(chart.sites[0].at, x, y, c.R)
      return { at, base: c.level(at) }
    })
    for (let i = 48; i < points.length - 48; i++) {
      let top = points[i].base
      for (let k = -48; k < 48; k++) top = Math.max(top, points[i + k].base - 2.84 * Math.abs(k))
      points[i].top = top
    }
    return (j) => {
      const d = (j * (speed || 0)) / hz,
        { at, base } = points[j + 120]
      let height = 0
      for (let k = -17; k <= 17; k++) height += points[j + 120 + k].top / 35
      height = Math.max(height + clearance, base + clearance - 29)
      return {
        at,
        height,
        phase: 'air',
        yaw: departure ? points[j + 120].yaw : yaw(d),
        pitch: -0.004,
        bank: 0.33 * Math.cos((d - 200) * 0.0018),
        speed: departure ? points[j + 120].speed : speed,
        groundSpeed: departure ? points[j + 120].speed : speed,
        thrust: 1,
        gear: 0,
        lift: 0.37,
        tilt: 0.16,
      }
    }
  }
  const rgba = () => new Uint8Array(width * height * 4)
  const images = [rgba(), rgba()],
    bins = new Uint16Array((width * height) / 1024)
  let peak = 0,
    total = 0,
    cluster = 0,
    contrast = 0,
    over100 = 0
  const offset = [0, 0],
    step = [0, 0],
    previous = []
  function compare() {
    const [a, b] = images
    let changed = 0,
      lo = 255,
      hi = 0
    bins.fill(0)
    for (let p = 0; p < a.length; p += 4) {
      hi = Math.max(hi, a[p + 1])
      lo = Math.min(lo, a[p + 1])
      if (Math.max(Math.abs(a[p] - b[p]), Math.abs(a[p + 1] - b[p + 1]), Math.abs(a[p + 2] - b[p + 2])) <= 12)
        continue
      changed++
      const q = p / 4
      const bin = ((q % width) >> 5) + ((q / width) >> 5) * (width / 32)
      cluster = Math.max(cluster, ++bins[bin])
    }
    if (hi - lo > 32) contrast++
    total += changed
    if (changed > 100) over100++
    peak = Math.max(peak, changed)
  }
  try {
    window.Worker = Replies
    for (let i = 0; i < 2; i++) {
      const view = await landscape(document.createElement('canvas'), chart)
      views.push(view)
      view.resize(width, height, 1)
      await new Promise((done) => view.startAtlas(() => done(), 1024))
      if (replay) {
        delayed = i === 0
        tick = 98
        await timed(() => view.prepare(replay.frames[0], replay.preload))
        const [scale, look, tilt] = replay.view
        view.drag(look, tilt)
        view.zoom(scale)
      }
      view.craft.node.visible = false
    }
    const planeTrack = edge || fixed
    const pose = replay ? (i) => replay.frames[i] : (planeTrack ? boundary : track)(views[0].c)
    // Start at the pad to keep the same chart origin when resuming
    // an already moving flight away from the middle of the grid.
    const first = fixed ? -warm - 1 : -warm
    for (let j = first; j < frames; j++) {
      const elapsed = times && j >= 0 ? times[j] / 1000 : j / hz
      tick = 100 + (times && j >= 0 ? elapsed * hz : j) + warm
      for (const job of queued) {
        if (job.due > tick) continue
        queued.delete(job)
        const event = await job.ready
        if (!event) throw Error('Land worker could not complete a strip')
        if (job.delayed) delivered++
        timed(() => job.worker.onmessage(event))
      }
      const state = pose(Math.max(0, j))
      const hidden = pause && j >= pause.start && j < pause.end
      if (pause) state.tick = Math.floor(j / interval)
      if (weave && j < -warm) state.at = chart.sites[0].at
      const a = state.yaw + (j / frames) * 4 * Math.PI,
        u = 0.54 - 0.44 * Math.sin((j / frames) * Math.PI * 2)
      const dist = 84 + 71 * Math.cos(((3 * j) / frames) * Math.PI) ** 2
      const options = replay
        ? { preload: replay.preload, cut: j === first }
        : {
            camera: planeTrack
              ? [-102 * Math.sin(state.yaw), 72, 102 * Math.cos(state.yaw)]
              : [-dist * Math.sin(a) * Math.cos(u), dist * Math.sin(u), dist * Math.cos(a) * Math.cos(u)],
            target: [0, 0, 0],
            force: !planeTrack && j === first,
            cut: j === first,
          }
      let waiting = false
      for (const [i, view] of views.entries()) {
        delayed = i === 0
        if (hidden && delayed) {
          // A frozen tab receives nothing. For a hidden tab, by the time a
          // position is drawn it is about one fix behind the live sample.
          if (!pause.frozen && j % interval === 0) {
            const fix = { ...pose(j + interval), tick: state.tick + 1 }
            timed(() => view.prefetch(fix))
          }
          continue
        }
        const rendered = timed(() => view.render(state, (planeTrack ? 90 : 900) + elapsed, options))
        if (rendered === false) {
          if (!pause?.frozen || !delayed || j !== pause.end + holds)
            throw Error('Postponed a continuous frame')
          waiting = true
          holds++
        }
        if (waiting || j < 0 || (pause && j < pause.end)) continue
        const gl = view.gl.getContext()
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, images[i])
        if (gl.getError() || gl.isContextLost()) throw Error('Missing flight frame')
        const { origin, center, trees, grass, reserve } = view.terrainStatus()
        const [x, z] = planePoint(gridBasis(origin), chart.radius, state.at)
        if (fixed) {
          const grassy =
            weave || ((chart.terrain === 0 || chart.terrain === 7) && state.height < vergeCeiling)
          const missedStand = !trees || Math.hypot(x - trees[0], z - trees[1]) > apron + reserve.trees
          const missedGrass =
            grassy &&
            (!grass ||
              Math.max(Math.abs(x - grass[0]), Math.abs(z - grass[1])) >
                vergeEdge + reserve.grass - vergeReach)
          if (missedStand || missedGrass) outside[i]++
        }
        if (previous[i])
          step[i] = Math.max(step[i], Math.hypot(center[0] - previous[i][0], center[1] - previous[i][1]))
        previous[i] = center.slice()
        offset[i] = Math.max(offset[i], Math.hypot(x - center[0], z - center[1]))
      }
      if (!waiting && j >= (pause?.end || 0)) compare()
    }
    return {
      holds,
      frames: frames - (pause?.end || 0) - holds,
      delivered,
      offset,
      step,
      peak,
      total,
      cluster,
      contrast,
      over100,
      requests,
      outside,
    }
  } finally {
    window.Worker = NativeWorker
    for (const view of views) view.dispose()
  }
}
