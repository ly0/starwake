// Read the solver itself. Sampling the final colour would conflate
// surface pressure with reflection, clouds, bathymetry and particles.
export async function pressureCheck() {
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter) return null
  const device = await adapter.requestDevice()
  const errors = []
  device.onuncapturederror = (e) => {
    e.preventDefault()
    errors.push(e.error.message)
  }
  try {
    const { wakeWaves, side, pitch } = await import('./cushion.js')
    const { offsetPoint } = await import('./geodesy.js')
    const { washGroup } = await import('./downwash.js')
    const c = { R: 6799900, chart: { gravity: 9.73 }, liquid: true, terrain: 7 }
    const wave = await wakeWaves(device, c)
    const { local: pad, spread, others } = washGroup()
    spread.jetCount.value = 4
    const data = new Float32Array(4)
    pad.blast.value = 1
    pad.afloat.value.set(1, 1, 0, 1)
    const centres = [
      [-11, -8],
      [11, -8],
      [-11, 8],
      [11, 8],
    ]
    pad.fans.value.forEach((f, i) => f.set(...centres[i], 3, 1))
    const read = device.createBuffer({
      size: side * side * 8,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    })
    const p = [0.645, Math.PI - 1e-7]
    const steps = (frames, offset = 0, tick = 0) => {
      for (let i = 0; i < frames; i++) {
        const e = device.createCommandEncoder()
        wave.update(e, offsetPoint(p, offset, 0, c.R), (i + tick) / 48, spread, data)
        device.queue.submit([e.finish()])
      }
    }
    async function sample(offset = 0) {
      const e = device.createCommandEncoder()
      e.copyTextureToBuffer({ texture: wave.texture }, { buffer: read, bytesPerRow: side * 8 }, [side, side])
      device.queue.submit([e.finish()])
      await read.mapAsync(GPUMapMode.READ)
      const v = new DataView(read.getMappedRange())
      const values = centres.map(() => [0, 0, 0, 0])
      let lowest = 0,
        peak = 0,
        rim = 0,
        foam = 0,
        tail = 0
      for (let y = 0; y < side; y++)
        for (let x = 0; x < side; x++) {
          const j = 8 * (y * side + x)
          const h = v.getFloat16(j, true)
          const f = v.getFloat16(j + 4, true)
          const dx = (x + 0.5 - side * 0.5) * pitch - data[0] + offset,
            dz = (y + 0.5 - side * 0.5) * pitch - data[1]
          peak = Math.max(peak, h)
          lowest = Math.min(lowest, h)
          foam = Math.max(foam, f)
          if (Math.max(Math.abs(dx), Math.abs(dz)) > 39) rim = Math.max(rim, Math.abs(h), f)
          if (Math.hypot(dx + 11, dz + 8) > 6.9 && dx < -11 && dz < -8) tail = Math.max(tail, Math.abs(h))
          for (const [i, [u, w]] of centres.entries()) {
            const d = Math.hypot(u - dx, w - dz)
            if (d < 0.76) {
              values[i][0] += h
              values[i][1]++
            }
            if (d >= 2.1 && d <= 4.2) {
              values[i][2] += f
              values[i][3]++
            }
          }
        }
      read.unmap()
      return {
        peak,
        lowest,
        rim,
        foam,
        tail,
        h: values.map((x) => x[0] / x[1]),
        f: values.map((x) => x[2] / x[3]),
      }
    }
    steps(78)
    const steady = await sample()
    spread.jetCount.value = 0
    steps(1, 5, 78)
    const scrolled = await sample(5)
    steps(190, 5, 79)
    const late = await sample(5)
    steps(1, 5, 490)
    const idle = data[0]
    spread.jetCount.value = 4
    pad.afloat.value.set(0, 0, 1, 0)
    steps(1, -18, 591)
    const cleared = await sample(-18)
    spread.jetCount.value = 12
    for (const fan of pad.fans.value) fan.w = 0
    others[0].field.afloat.value.set(0, 1, 0, 0)
    others[0].field.fans.value[1].set(...centres[0], 3, 1)
    others[1].field.afloat.value.set(0, 0, 0, 1)
    others[1].field.fans.value[3].set(...centres[3], 3, 1)
    steps(78, 0, 898)
    const shared = await sample()
    spread.jetCount.value = 8
    steps(185, 0, 976)
    const oneLeft = await sample()
    const { marineTracks } = await import('./swimwake.js')
    const { Group } = await import('three')
    const school = marineTracks()
    Object.assign(spread, school.uniforms)
    spread.jetCount.value = 0
    for (let i = 0; i < 9; i++) {
      const node = new Group()
      const x = ((i % 3) - 1) * 18,
        z = (((i / 3) | 0) - 1) * 18
      node.position.set(x, -0.48, z)
      const fork = new Group()
      fork.position.set(0.96, 0, 4.3)
      node.add(fork)
      school.mark(
        { id: 1 + i, kind: 1, stroke: 1.42, yaw: 0, height: -0.48, speed: 9 },
        { node, bones: { fork } },
        0,
      )
    }
    steps(61, 0, 1600)
    const surfacing = await sample()
    school.clear()
    steps(206, 0, 1661)
    const calm = await sample()
    read.destroy()
    return { errors, steady, scrolled, late, idle, cleared, shared, oneLeft, surfacing, calm }
  } finally {
    device.destroy()
  }
}
