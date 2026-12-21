// Isolate perspective artefacts by keeping the four trees at the same
// apparent size. The root transform advances through every branch band,
// independent of the actual camera position, just as in the flight scene.
export async function crownFlight({ chart, antialias }) {
  const T = await import('three')
  const { wilderness } = await import('./arboretum.js')
  const { Crust } = await import('./crust.js')
  const { treeStride } = await import('./stand.js')
  const width = 512,
    height = 138
  const gl = new T.WebGLRenderer({ antialias })
  gl.setSize(width, height, false)
  const scene = new T.Scene(),
    cam = new T.OrthographicCamera(-70, 70, 18.867, -18.867, 1, 400)
  const key = new T.DirectionalLight(0xfff7e3, 1.89)
  key.position.set(0.64, 1, 0.62)
  scene.add(key, new T.AmbientLight(0xc5d7ff, 1.29))
  const ctx = gl.getContext()
  const draws = [],
    items = new Float32Array(4 * treeStride)
  const aim = new T.Vector3()
  const dist = [
    80, 180, 220, 260, 300, 340, 380, 420, 460, 500, 540, 580, 620, 660, 700, 740, 780, 820, 850, 1200,
  ]
  const skyChecks = []
  let frames = 0,
    margins = 0
  function read(d, angle, dx = 0, dy = 0) {
    aim.set(0, 16, -d)
    const y = Math.sin(angle),
      z = Math.cos(angle)
    cam.position.set(0, 16 + 108 * y, 108 * z - d)
    cam.up.set(0, z, -y)
    cam.lookAt(aim)
    cam.setViewOffset(width, height, dx, dy, width, height)
    gl.render(scene, cam)
    const pixels = new Uint8Array(width * height * 4)
    ctx.readPixels(0, 0, width, height, ctx.RGBA, ctx.UNSIGNED_BYTE, pixels)
    if (ctx.getError() !== ctx.NO_ERROR) throw Error('Could not read canopy')
    frames++
    return pixels
  }
  const origin = chart.sites[0].at
  const clip = new T.Vector2()
  for (const terrain of [0, 7]) {
    const grove = wilderness(new Crust({ ...chart, terrain }), gl)
    scene.add(grove.root)
    function place(d, behind = 0) {
      grove.populate(origin, items, clip, 0, d + behind)
      grove.root.matrix.makeTranslation(0, 0, -d)
      grove.root.matrixWorldNeedsUpdate = true
    }
    for (const angle of [0, 0.4, 1.1, 1.55]) {
      for (let j = 0; j < 4; j++)
        items.set(
          [(j - 1.5) * 35, 0, 0, 1, 32, 11.2, (j + 0.5 + (angle === 0 ? 0 : 0.0672)) / 4],
          j * treeStride,
        )
      const sizes = [],
        light = []
      let residual = 0,
        sampled = 0
      for (const d of dist) {
        place(d)
        const pixels = read(d, angle)
        let size = 0,
          level = 0
        for (let j = 1; j < pixels.length; j += 4) {
          if (pixels[j] > 9) size++
          level += pixels[j]
        }
        if (!size) throw Error('No trees in frame')
        sizes.push(size)
        light.push(level)
        // Watch for screen-locked noise when the optical centre moves
        // half a pixel, including the interval with both sets of leaves.
        if (d === 80 || d === 340 || d === 580 || d === 850) {
          const middle = read(d, angle, 0.5),
            last = read(d, angle, 1)
          for (let j = 1; j < pixels.length; j += 4) {
            if (Math.max(pixels[j], middle[j], last[j]) < 6) continue
            residual += Math.abs(middle[j] - 0.5 * (pixels[j] + last[j]))
            sampled++
          }
        }
      }
      // Hold the eye and the four stems still. At 320 m the fine
      // boughs are fading, at 730 m the larger limbs are fading.
      // A delayed survey must show the same tree in both bands.
      for (const d of [320, 730]) {
        place(d)
        const fresh = read(d, angle)
        place(d, 350)
        const held = read(d, angle)
        for (let i = 0; i < fresh.length; i++) {
          if (Math.abs(fresh[i] - held[i]) > 8) throw Error('Incomplete branches ' + [terrain, d, angle, i])
        }
        margins++
      }
      // A dark background can hide large coverage changes where a
      // needle meets the sky. Shift this projection by whole pixels and
      // compare the same silhouette with both branch layers in retreat.
      gl.setClearColor(0xdff4ff)
      for (const d of [80, 220, 340, 460, 580, 740, 850]) {
        place(d)
        const base = read(d, angle)
        for (const [dx, dy] of [
          [1, 0],
          [0, 1],
          [1, 1],
        ]) {
          const moved = read(d, angle, dx, dy)
          let painted = 0,
            changed = 0
          for (let y = dy; y < height; y++)
            for (let x = 0; x < width - dx; x++) {
              const i = (y * width + x) * 4
              const j = i + (dx - dy * width) * 4
              let error = 0,
                contrast = 0
              for (let k = 0; k < 3; k++) {
                error = Math.max(error, Math.abs(base[j + k] - moved[i + k]))
                contrast = Math.max(
                  contrast,
                  Math.abs(base[j + k] - base[k]),
                  Math.abs(moved[i + k] - base[k]),
                )
              }
              if (contrast > 12) painted++
              if (error > 12) changed++
            }
          skyChecks.push({ terrain, angle, d, dx, dy, painted, changed })
        }
      }
      gl.setClearColor(0)
      const step = (series) => Math.max(...series.slice(1).map((n, i) => Math.abs(1 - n / series[i])))
      draws.push({
        terrain,
        angle,
        coverage: Math.min(...sizes) / Math.max(...sizes),
        step: step(sizes),
        light: step(light),
        residual: residual / sampled,
      })
    }
    // At the zenith the facing direction flips by 180 degrees. The
    // polar portrait should stay attached to the crown across that flip.
    place(980)
    for (const sign of [-1, 1]) {
      const above = read(980, (sign * Math.PI) / 2 - 0.00001)
      const below = read(980, (sign * Math.PI) / 2 + 0.00001)
      let filled = 0,
        changed = 0
      for (let i = 1; i < above.length; i += 4) {
        if (above[i] > 9) filled++
        if (Math.abs(above[i] - below[i]) > 12) changed++
      }
      if (filled < 3000 || changed > filled * 0.01)
        throw Error('Tree rotation at pole ' + [terrain, sign, filled, changed])
    }
    // Recreate a turn from sparse to dense woods and back. Enlarge
    // only one crown group so that replacing it would change the order
    // of the overlapping transparent layers even with the same camera.
    const { packStand } = await import('./standbuffer.js')
    for (let i = 0; i < 4; i++) items[i * treeStride] = (i - 1.5) * 2
    place(1200)
    const before = read(1200, 0.12)
    const first = grove.root.children.filter((n) => n.isInstancedMesh && n.visible)
    if (first.length !== 4) throw Error('Missing initial crowns')
    for (const count of [48, 96]) {
      const many = new Float32Array(count * treeStride)
      for (let i = 0; i < count; i++) {
        many.set(items.subarray(0, treeStride), i * treeStride)
        many[i * treeStride] = i * 1.5 - 40
      }
      const surplus = packStand(chart.radius, origin, many, 0, -1200)
      grove.populate(origin, surplus, clip, 0, -1200)
      read(1200, 0.12)
      if (first[0].count !== count || first[0].instanceMatrix.count < count)
        throw Error('Stand changed identity')
      const empty = packStand(chart.radius, origin, new Float32Array(), 0, 0)
      grove.populate(origin, empty, clip, 0, 0)
      if (read(1200, 0.12).some((v, j) => j % 4 !== 3 && v)) throw Error('Residue from retired stand')
      place(1200)
      const after = read(1200, 0.12)
      if (before.some((v, j) => v !== after[j])) throw Error('Layer reorder after turn')
    }
    scene.remove(grove.root)
    grove.dispose()
    if (gl.info.memory.geometries || gl.info.memory.textures) throw Error('Canopy resources retained')
  }
  gl.dispose()
  gl.forceContextLoss()
  return { draws, frames, margins, skyChecks }
}
