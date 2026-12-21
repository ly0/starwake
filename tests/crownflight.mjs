// Isolate perspective artefacts by keeping the four trees at the same
// apparent size. The root transform advances through every branch band,
// independent of the actual camera position, just as in the flight scene.
export async function crownFlight({ chart, antialias }) {
  const T = await import('three')
  const { wilderness } = await import('./arboretum.js')
  const { Crust } = await import('./crust.js')
  const { treeStride, apron } = await import('./stand.js')
  const { pitch, morphLo, morphHi } = await import('./heightfield.js')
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
  let roots = 0,
    steep = 0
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
    // Leave 16 m beyond the last cached branch layer. At 1200 m
    // the expanded stand now holds branches as well as crowns.
    const distant = 850 + apron
    place(distant)
    const before = read(distant, 0.12)
    const first = grove.root.children.filter((n) => n.isInstancedMesh && n.visible)
    if (first.length !== 4) throw Error('Missing initial crowns')
    for (const count of [48, 96]) {
      const many = new Float32Array(count * treeStride)
      for (let i = 0; i < count; i++) {
        many.set(items.subarray(0, treeStride), i * treeStride)
        many[i * treeStride] = i * 1.5 - 40
      }
      const surplus = packStand(chart.radius, origin, many, 0, -distant)
      grove.populate(origin, surplus, clip, 0, -distant)
      read(distant, 0.12)
      if (first[0].count !== count || first[0].instanceMatrix.count < count)
        throw Error('Stand changed identity')
      const empty = packStand(chart.radius, origin, new Float32Array(), 0, 0)
      grove.populate(origin, empty, clip, 0, 0)
      if (read(distant, 0.12).some((v, j) => j % 4 !== 3 && v)) throw Error('Residue from retired stand')
      place(distant)
      const after = read(distant, 0.12)
      if (before.some((v, j) => v !== after[j])) throw Error('Layer reorder after turn')
    }
    // Hold the camera still and walk the grid through all five changes of
    // resolution. Test the actual meshes, their shadow pass and the baked
    // far views. Tall and low offsets must keep the roots in the ground.
    function standAt(i, heights) {
      for (let j = 0; j < 4; j++) {
        const base = j * treeStride
        items[base] = (j - 1.5) * 35
        for (let k = 0; k < 6; k++) items[base + 7 + k] = k > i ? heights[j] : 0
      }
    }
    function compareRoots(d, stride, shadows) {
      place(d)
      if (shadows) {
        for (const layer of grove.root.children) {
          if (!layer.customDepthMaterial) layer.visible = false
          else scene.overrideMaterial = layer.customDepthMaterial
        }
      }
      clip.set(0, -(morphLo - 1) * stride)
      const a = read(d, 0)
      clip.set(0, -(morphHi + 1) * stride)
      const b = read(d, 0)
      scene.overrideMaterial = null
      let high = 0,
        drawn = 0
      for (let i = 0; i < a.length; i += 4) {
        if (a[i] + a[i + 1] + a[i + 2]) drawn++
        for (let j = 0; j < 3; j++) high = Math.max(high, Math.abs(a[i + j] - b[i + j]))
      }
      if (drawn < 200 || high > 1) throw Error('Moving treetops ' + [terrain, d, shadows, drawn, high])
      roots++
    }
    for (let i = 0; i < 5; i++) {
      const stride = pitch(i),
        d = (stride * (morphLo + morphHi)) / 2
      standAt(i, [-2.8, 1.28, -1.5, 1])
      compareRoots(d, stride, false)
      if (i < 3) compareRoots(d, stride, true)
    }
    // A fully fixed billboard would also pass the previous checks, but
    // would float above steep ground. Measure how far its tip moves when
    // a coarse triangle is far outside the available bare stem.
    function tips(d, sample) {
      clip.set(0, -d)
      standAt(-1, sample)
      place(d)
      const data = read(d, 0)
      const tops = [-1, -1, -1, -1]
      for (let j = 0; j < data.length; j += 4) {
        if (data[j + 1] < 12) continue
        const sector = Math.floor((((j / 4) % width) * 4) / width)
        tops[sector] = Math.floor(j / 4 / width)
      }
      if (tops.includes(-1)) throw Error('Missing tree')
      return tops
    }
    for (const d of [110, 480, 1650]) {
      const a = tips(d, [0, 0, 0, 0]),
        b = tips(d, [-6, 4, -6, 4])
      for (let j = 0; j < 4; j++) {
        const delta = ((b[j] - a[j]) * 37.734) / height
        if (Math.abs(delta - (j % 2 === 0 ? -2.16 : 1.632)) > 0.58)
          throw Error('Slope contact ' + [terrain, d, j, delta])
      }
      steep++
    }
    // Existing band probes deliberately override the root transform.
    // Step the real flight transform too, so the nearest branch batches
    // and the shadowed transmission shader have to reach the screen.
    clip.set(0, 0)
    standAt(-1, [0, 0, 0, 0])
    place(0)
    grove.update(origin, 0, 3, false)
    const parts = grove.root.children.filter((o) => o.name === 'Crown wood' && o.visible)
    if (
      parts.reduce((n, p) => n + p.count, 0) !== 4 ||
      parts.some((p) => !p.customDepthMaterial || !p.castShadow)
    )
      throw Error('Missing close branches')
    const full = read(0, 0.04)
    if (
      !gl.info.programs.some((p) =>
        ctx
          .getAttachedShaders(p.program)
          .some((id) => ctx.getShaderSource(id)?.includes('vec3 lightThrough')),
      )
    )
      throw Error('Missing backlighting in compiled leaf shader')
    for (const o of parts) o.visible = false
    const bare = read(0, 0.04)
    const pixels = full.reduce((n, v, j) => n + Number(j % 4 === 1 && Math.abs(v - bare[j]) >= 3), 0)
    if (pixels < 30) throw Error('Unpainted branches ' + pixels)
    place(0, 330)
    grove.update(origin, 0, 3, false)
    const after = read(0, 0.04)
    if (full.some((v, j) => v !== after[j])) throw Error('Close branch flicker on refresh')
    items.fill(0)
    scene.remove(grove.root)
    grove.dispose()
    if (gl.info.memory.geometries || gl.info.memory.textures) throw Error('Canopy resources retained')
  }
  gl.dispose()
  gl.forceContextLoss()
  return { draws, frames, margins, skyChecks, roots, steep }
}
