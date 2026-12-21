// Called inside the same Chrome page as the landing-deck texture tests.
// Keep the time of day, weather, camera and platform geometry fixed while
// testing the radio indications. Read the actual rendered colours.
export async function fieldTest(chart) {
  const { exerciseSky } = await import('./fieldsky.js')
  const { portMesh } = await import('./rangeport.js')
  const { deckSignal } = await import('./approachlights.js')
  const { landscape } = await import('./landscape.js')
  const { dot3, unitPoint, flightSpan, padRadius, offsetPoint, skidHeight, deckRise } =
    await import('./crust.js')
  const before = JSON.stringify(chart)
  const plan = { chart }
  if (exerciseSky(plan, 'day') !== plan || exerciseSky(plan, 'invalid') !== plan)
    throw Error('Changed default')
  const dusk = exerciseSky(plan, 'dusk').chart
  const night = exerciseSky(plan, 'night').chart
  const height = (c) => (Math.asin(dot3(unitPoint(c.sun), unitPoint(c.sites[0].at))) * 180) / Math.PI
  if (
    JSON.stringify(chart) !== before ||
    JSON.stringify({ ...night, sun: chart.sun }) !== before ||
    JSON.stringify({ ...dusk, sun: chart.sun }) !== before
  )
    throw Error('Exercise altered the survey')
  const counts = (await portMesh()).filter((x) => x.light).map((x) => x.data.length / 8)
  const canvas = document.createElement('canvas'),
    w = 1024,
    h = 576
  const view = await landscape(canvas, night)
  try {
    const c = view.c,
      pad = chart.sites[0]
    const { at } = pad
    view.resize(w, h, 1)
    await new Promise((done) => view.startAtlas(() => done(), 1024))
    view.craft.node.visible = false
    const gl = view.gl.getContext()
    const standby = {
      at,
      phase: 'air',
      yaw: 0,
      speed: 0,
      groundSpeed: 0,
      thrust: 0,
      tilt: 1,
      lift: 0.6,
      height: pad.h + deckRise + skidHeight + 90,
      pitch: 0,
      bank: 0,
      gear: 0,
      skids: 90,
      surface: { site: 0 },
      risk: '请减速至 150 m/s 以内',
    }
    const ready = { ...standby, risk: undefined }
    const blocked = {
      ...standby,
      risk: '另一艘登陆舰占用着陆区',
      surface: { ...standby.surface, block: '另一艘登陆舰占用着陆区' },
    }
    const check = (s, p = at) => deckSignal(c, 0, s, p)
    const missed = offsetPoint(at, padRadius - flightSpan + 0.02, 0, c.R)
    const local = (phase, distance, lift = 0) =>
      check({
        ...standby,
        traffic: [
          { phase, at: offsetPoint(at, distance, 0, c.R), height: pad.h + deckRise + skidHeight + lift },
        ],
      })
    const modes = [
      check(standby),
      check(ready),
      check(blocked),
      check(ready, missed),
      check({ ...ready, skids: 181 }),
      check({ ...ready, phase: 'entry' }),
      check({ ...ready, phase: 'settle' }),
      check({ ...ready, phase: 'ground' }),
      check({ ...ready, surface: { site: 1 } }),
      local('ground', 10),
      local('settle', 40),
      local('ground', 43),
      local('lift', 0, 23),
      local('lift', 0, 25),
      local('air', 0),
    ]
    const draw = (s, force = false, camera = [0, 22, 38], target = [0, -95, 0]) => {
      view.render(s, 87, { force, cut: true, camera, target })
      const b = new Uint8Array(4 * w * h)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b)
      if (gl.getError() || gl.isContextLost()) throw Error('No deck image')
      return b
    }
    const idle = draw(standby, true)
    const go = draw(ready),
      stop = draw(blocked)
    const { Vector3 } = await import('three')
    const ray = new Vector3(),
      cam = view.cam
    let farthest = 0
    let green = 0,
      orange = 0,
      escaped = 0
    for (let i = 0; i < idle.length; i += 4) {
      const x = ((i / 4) % w) - w / 2,
        y = Math.floor(i / 4 / w) - h / 2
      const g = go[i + 1] - idle[i + 1],
        r = stop[i] - idle[i]
      if (g > 28 && go[i + 1] > go[i] + 40) green++
      if (r > 40 && stop[i] > stop[i + 2] + 40) orange++
      // Intersect the sample at the pixel centre with the painted deck.
      // Allow one pixel across the MSAA edge, about 0.23 m at this angle.
      if (Math.max(g, r) > 20) {
        ray
          .set((2 * (x + 0.5)) / w, (2 * (y + 0.5)) / h, 0)
          .unproject(cam)
          .sub(cam.position)
        const u = (-skidHeight - standby.skids - 0.001 - cam.position.y) / ray.y
        const distance = Math.hypot(cam.position.x + ray.x * u, cam.position.z + ray.z * u)
        farthest = Math.max(farthest, distance)
        if (distance > padRadius - flightSpan + 0.25) escaped++
      }
    }
    // Translating by a whole pixel must not uncover a new bank of
    // lamps. ReadPixels has bottom-up rows, setViewOffset top-down.
    let peak = 0,
      cells = 0,
      bright = 0
    for (const [x, z, alt] of [
      [0, 0, 99],
      [60, 0, 82],
      [0, -230, 136],
      [480, 0, 243],
      [0, -1200, 520],
    ]) {
      const s = { ...standby, at: offsetPoint(at, x, z, c.R), height: pad.h + alt }
      const shot = (u, v, force = false) => {
        view.cam.setViewOffset(w, h, u, v, w, h)
        return draw(s, force, [0, 9, 57], [-x, 12 - alt, z])
      }
      const base = shot(0, 0, true)
      for (const [du, dv] of [
        [1, 0],
        [0, 1],
        [1, 1],
      ]) {
        const moved = shot(du, dv)
        let count = 0
        const box = new Uint16Array((w * h) / 256)
        for (let v = dv; v < h; v++)
          for (let u = 0; u < w - du; u++) {
            const j = 4 * (v * w + u),
              i = j + 4 * (du - w * dv)
            const error = Math.max(
              Math.abs(base[i] - moved[j]),
              Math.abs(base[i + 1] - moved[j + 1]),
              Math.abs(base[i + 2] - moved[j + 2]),
            )
            if (error > 12) {
              count++
              cells = Math.max(cells, ++box[(v >> 4) * (w / 16) + (u >> 4)])
              if (error > 32) bright++
            }
          }
        peak = Math.max(peak, count)
      }
      view.cam.clearViewOffset()
    }
    return {
      sun: [height(chart), height(dusk), height(night)],
      counts,
      modes,
      green,
      orange,
      escaped,
      farthest,
      peak,
      cells,
      bright,
    }
  } finally {
    view.dispose()
  }
}
