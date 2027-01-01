import * as T from 'three'
import { cabinHeat } from './cabinheat.js'
import { bridgeFinish } from './bridgefinish.js'
import { watchFloor } from './watchfloor.js'
import { bridgeFire } from './battlelight.js'
import { instrumentSheet } from './instrumentsheet.js'
import { dialGlass, refitBridge } from './bridgeinlay.js'
import { panelGuard } from './panelguard.js'
import { bridgeDials, radarContact } from './bridgedials.js'

// The grid uses kilometres. Build the interior in metres, sharing the
// pilot's exact projection and rotating around the same optical centre.
// Keep it out of world picks, contact shadows and the depth of field pass.
export function bridgeGlass(tier = 0, grain = null) {
  const scene = new T.Scene()
  scene.name = 'Flight bridge'
  const camera = new T.PerspectiveCamera(60, 1, 0.025, tier ? 90 : 6)
  const podium = tier ? new T.Vector3(0, -0.201, -0.141) : new T.Vector3()
  const casing = { data: [], rgb: [] }
  const lamps = { data: [], rgb: [] }
  const screens = { data: [], uv: [] }
  const alloy = 0x344454,
    enamel = 0x1a242e,
    rubber = 0x091017,
    trim = 0x647788,
    rim = 0x91a2ad,
    copper = 0xce6a2f
  const ice = 0x85ebfb,
    amber = 0xfba14f
  const unit = new T.BoxGeometry()
  const button = new T.CylinderGeometry(0.5, 0.5, 1, 10).rotateX(Math.PI / 2)
  const v = new T.Vector3(),
    tint = new T.Color(),
    p = new T.Vector3(),
    q = new T.Quaternion()
  const xAxis = new T.Vector3(1, 0, 0)
  const basis = new T.Matrix4()
  const point = (x, y, z) => new T.Vector3(x, y, z)
  function insert(part, at, orientation, batch, g, w, h, d, col) {
    tint.setHex(col)
    const attr = g.getAttribute('position')
    for (const i of g.index.array) {
      v.fromBufferAttribute(attr, i)
      v.set(v.x * w, v.y * h, v.z * d)
        .applyQuaternion(orientation)
        .add(at)
        .applyMatrix4(part)
      batch.data.push(v.x, v.y, v.z)
      batch.rgb.push(tint.r, tint.g, tint.b)
    }
  }
  const local = new T.Quaternion()
  function plate(x, y, z, w, h, d, c, light = false, r = 0) {
    local.setFromAxisAngle(new T.Vector3(0, 0, 1), r)
    insert(basis, p.set(x, y, z), local, light ? lamps : casing, unit, w, h, d, c)
  }
  function dial(x, y, z, r, h, c) {
    insert(basis, p.set(x, y, z), local.identity(), casing, button, r, r, h, c)
  }
  function bar(a, b, r, d, c, light = false) {
    const axis = b.clone().sub(a)
    const width = axis.length()
    q.setFromUnitVectors(xAxis, axis.normalize())
    insert(basis, p.copy(a).lerp(b, 0.5), q, light ? lamps : casing, unit, width, r, d, c)
  }
  function place(x, y, z, xRot, yRot) {
    basis.makeRotationFromEuler(new T.Euler(xRot, yRot, 0, 'YXZ'))
    basis.setPosition(x, y, z)
  }
  const panels = []
  function display(x, y, z, w, h, u, v0, du, dv) {
    // One pair of triangles per display. The small duplicate readouts
    // below each instrument bring up their parent display.
    const center = new T.Vector3(x, y, z + 0.002).applyMatrix4(basis).add(podium)
    panels.push(w < 0.06 ? panels.at(-1) : { center, width: w, height: h })
    if (w < 0.06) {
      plate(x, y, z - 0.008, w + 0.014, h + 0.014, 0.017, enamel)
      plate(x, y, z, w + 0.007, h + 0.007, 0.002, rubber)
    } else {
      plate(x, y, z - 0.037, w + 0.056, h + 0.051, 0.058, rubber)
      plate(x, y, z - 0.009, w + 0.028, h + 0.028, 0.015, trim)
      plate(x, y, z - 0.005, w + 0.015, h + 0.015, 0.009, enamel)
      plate(x, y + h * 0.5 + 0.021, z, w + 0.043, 0.012, 0.05, alloy)
      for (const side of [-1, 1]) {
        plate(x + side * (w * 0.5 + 0.018), y, z + 0.002, 0.006, h + 0.026, 0.013, alloy)
        for (const top of [-1, 1])
          dial(x + side * (w * 0.5 + 0.016), y + top * (h * 0.5 + 0.01), z + 0.008, 0.006, 0.006, rim)
      }
    }
    for (const [a, b] of [
      [0, 0],
      [0, 1],
      [1, 1],
      [0, 0],
      [1, 1],
      [1, 0],
    ]) {
      v.set(x + (a - 0.5) * w, y + (0.5 - b) * h, z + 0.002).applyMatrix4(basis)
      screens.data.push(v.x, v.y, v.z)
      screens.uv.push((u + a * du) / 1024, 1 - (v0 + b * dv) / 384)
    }
  }
  // A pair of continuous, chamfered window seals. The clear centre is
  // deliberately wider than the forward sight and its direction marker.
  for (const side of [-1, 1]) {
    basis.identity()
    if (!tier) {
      const crown = point(0.76 * side, 0.844, -1.58)
      const shoulder = point(1.354 * side, 0.48, -1.53)
      const base = point(1.21 * side, -0.4, -1.43)
      const pillar = point(0.82 * side, -0.574, -1.38)
      const front = [point(0, 0.887, -1.58), crown, shoulder, base, pillar, point(0, -0.613, -1.38)]
      for (let i = 1; i < front.length; i++) {
        const a = front[i - 1],
          b = front[i]
        const thick = i === 3 ? 0.076 : 0.064
        bar(a, b, thick + 0.046, 0.084, rubber)
        const c = a.clone(),
          d = b.clone()
        c.z += 0.035
        d.z += 0.035
        bar(c, d, thick + 0.017, 0.044, trim)
        c.z += 0.025
        d.z += 0.025
        bar(c, d, thick, 0.029, enamel)
        c.z += 0.016
        d.z += 0.016
        bar(c, d, 0.014, 0.005, alloy)
        for (let j = 0; j < 5; j++) {
          const start = 0.055 + j * 0.22
          bar(c.clone().lerp(d, start), c.clone().lerp(d, start + 0.036), thick * 0.82, 0.012, alloy)
          const bolt = c.clone().lerp(d, start + 0.018)
          dial(bolt.x, bolt.y, bolt.z + 0.008, 0.014, 0.009, rim)
          dial(bolt.x, bolt.y, bolt.z + 0.014, 0.008, 0.005, rubber)
        }
        bar(c.clone().lerp(d, 0.128), c.clone().lerp(d, 0.251), 0.009, 0.006, i === 2 ? amber : ice, true)
        if (i === 2 || i === 4)
          for (let j = 0; j < 4; j++) {
            bar(
              c.clone().lerp(d, 0.71 + j * 0.039),
              c.clone().lerp(d, 0.725 + j * 0.039),
              0.033,
              0.009,
              copper,
            )
          }
      }
      // Roof ribs, side ports and the rails of the side consoles.
      const rack = point(0.59 * side, 0.778, 0.52)
      const hoop = point(1.04 * side, 0.44, 0.52)
      const sill = point(0.93 * side, -0.3, 0.52)
      for (const [a, b] of [
        [crown, rack],
        [shoulder, hoop],
        [base, sill],
        [hoop, sill],
        [hoop, rack],
      ]) {
        bar(a, b, 0.059, 0.063, rubber)
        const step = point(-side * 0.016, -0.019, 0.015)
        bar(a.clone().add(step), b.clone().add(step), 0.031, 0.032, trim)
      }
      const r = base.clone().lerp(sill, 0.575)
      const top = shoulder.clone().lerp(hoop, 0.575)
      bar(r, top, 0.065, 0.077, enamel)
      bar(r.clone().lerp(top, 0.13), r.clone().lerp(top, 0.33), 0.025, 0.085, copper)
      const rib = point(0, 0.964, -0.54)
      bar(rib, crown.clone().lerp(rack, 0.5), 0.059, 0.042, alloy)
      bar(point(0, 0.895, -1.58), rib, 0.045, 0.035, alloy)
    }
    place(0.84 * side, -0.452, -0.414, -1.31, -side * 0.52)
    plate(0, 0, -0.073, 0.553, 1.13, 0.124, enamel)
    for (let j = 0; j < 4; j++) {
      const y = j * 0.244 - 0.371
      plate(0, y, 0, 0.498, 0.234, 0.024, rubber)
      plate(0, y, 0.012, 0.475, 0.212, 0.014, alloy)
      for (let k = 0; k < 7; k++) {
        const x = k * 0.058 - 0.178
        plate(x, y + 0.021, 0.022, 0.051, 0.125, 0.013, enamel)
        plate(x, y + 0.003, 0.035, 0.028, 0.031, 0.029, k === 0 ? copper : trim)
        plate(x, y - 0.066, 0.022, 0.029, 0.007, 0.005, k === j ? amber : ice, true)
      }
    }
  }

  basis.identity()
  // Keep the sill behind the screens and leave the bottom row of
  // annunciators clear of the near edge of the instrument bay.
  plate(0, -0.74, -1.246, 2.38, 0.46, 0.19, enamel)
  plate(0, -0.493, -1.241, 2.36, 0.036, 0.194, alloy)
  plate(0, -0.746, -0.92, 2.34, 0.387, 0.493, enamel)
  plate(0, -0.544, -0.897, 2.34, 0.027, 0.446, alloy)
  plate(0, -0.524, -0.877, 1.38, 0.015, 0.375, rubber)
  plate(0, -0.97, -0.2, 2.74, 0.136, 2.43, rubber)
  for (const side of [-1, 1]) {
    place(1.128 * side, -0.67, -0.42, -1.33, -0.11 * side)
    plate(0, 0, -0.105, 0.52, 2.11, 0.244, rubber)
    place(1.048 * side, -0.534, -0.436, 0, -0.11 * side)
    plate(0, 0, 0, 0.365, 0.098, 2.08, alloy)
    plate(0, 0.054, 0, 0.377, 0.025, 2.08, enamel)
  }
  place(0, -0.302, -1.052, -0.254, 0)
  display(0, 0, 0, 0.385, 0.141, 260, 0, 504, 252)
  plate(0, -0.147, -0.012, 0.463, 0.118, 0.081, rubber)
  plate(0, -0.143, 0.009, 0.452, 0.105, 0.035, enamel)
  for (let i = 0; i < 8; i++) {
    const x = (i - 3.5) * 0.052
    plate(x, -0.13, 0.027, 0.043, 0.072, 0.025, alloy)
    plate(x, -0.133, 0.045, 0.038, 0.044, 0.025, i === 4 ? copper : rubber)
    plate(x, -0.155, 0.06, 0.03, 0.006, 0.009, trim)
    plate(x, -0.12, 0.058, 0.023, 0.004, 0.004, i === 4 ? amber : ice, true)
  }
  for (const side of [-1, 1]) {
    place(0.386 * side, -0.32, -1.016, -0.254, -0.32 * side)
    display(0, 0, 0, 0.203, 0.164, side < 0 ? 2 : 780, 0, 242, 256)
    plate(0, -0.15, -0.015, 0.268, 0.098, 0.045, rubber)
    plate(0, -0.15, 0.008, 0.261, 0.092, 0.013, alloy)
    for (let i = 0; i < 4; i++) {
      const x = side * (i - 1.5) * 0.064
      display(x, -0.15, 0.024, 0.052, 0.049, 128 * (side < 0 ? 3 - i : 4 + i), 264, 128, 116)
    }
    place(0.692 * side, -0.365, -0.936, -0.36, -0.57 * side)
    plate(0, -0.03, -0.037, 0.346, 0.253, 0.091, rubber)
    for (const row of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * 0.078,
          y = row * 0.05 - 0.03
        plate(x, y, 0.014, 0.073, 0.083, 0.018, alloy)
        dial(x, y, 0.032, 0.051, 0.032, enamel)
        dial(x, y, 0.05, 0.039, 0.009, trim)
        plate(x, y + 0.009, 0.056, 0.006, 0.015, 0.004, i === 2 ? amber : ice, true, 0.53 * row)
      }
    plate(0, 0.089, 0.008, 0.33, 0.02, 0.024, trim)
    for (let i = 0; i < 5; i++)
      plate((i - 2) * 0.053, 0.089, 0.021, 0.026, 0.005, 0.004, i === 4 ? amber : ice, true)
  }
  // Stepped centre console, twin thrust levers and guarded switches.
  place(0, -0.631, -0.565, -1.025, 0)
  plate(0, -0.051, -0.064, 0.408, 0.814, 0.119, rubber)
  plate(0, 0.04, 0.001, 0.382, 0.58, 0.032, enamel)
  for (const side of [-1, 1]) {
    plate(0.185 * side, 0.045, 0.014, 0.008, 0.55, 0.034, trim)
    plate(0.11 * side, -0.006, 0.03, 0.088, 0.323, 0.031, alloy)
    plate(0.11 * side, -0.005, 0.045, 0.036, 0.279, 0.008, rubber)
    for (let i = 0; i < 9; i++) {
      plate(0.079 * side, 0.114 - i * 0.03, 0.046, 0.017, 0.002, 0.005, rim)
    }
    plate(0.11 * side, 0.042, 0.105, 0.021, 0.027, 0.115, trim)
    plate(0.112 * side, 0.042, 0.158, 0.095, 0.047, 0.036, enamel)
    plate(0.112 * side, 0.05, 0.177, 0.091, 0.01, 0.01, copper)
    for (let i = 0; i < 3; i++) {
      const x = (i + 0.5) * 0.053 * side
      plate(x, 0.231, 0.026, 0.041, 0.076, 0.037, rubber)
      plate(x, 0.231, 0.05, 0.037, 0.039, 0.02, alloy)
      plate(x, 0.217, 0.064, 0.026, 0.003, 0.008, i === 2 ? amber : ice, true)
    }
  }
  unit.dispose()
  button.dispose()

  const { ctx, atlas, refocus } = instrumentSheet(384)
  function assemble(batch, material) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(batch.data, 3))
    if (batch.rgb) g.setAttribute('color', new T.Float32BufferAttribute(batch.rgb, 3))
    if (batch.uv) g.setAttribute('uv', new T.Float32BufferAttribute(batch.uv, 2))
    if (batch === casing) g.computeVertexNormals()
    const mesh = new T.Mesh(g, material)
    scene.add(mesh)
    return mesh
  }
  const shell = assemble(
    casing,
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.56,
      metalness: 0.3,
      emissive: 0x05070b,
    }),
  )
  const bulbs = assemble(lamps, new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }))
  const faults = cabinHeat(scene, grain)
  const displayMesh = assemble(screens, dialGlass(atlas, faults.uniforms))
  for (const mesh of [shell, bulbs, displayMesh]) mesh.position.copy(podium)
  const guard = panelGuard(displayMesh)
  const ambient = new T.HemisphereLight(0xbed4ec, 0x6999b0, 1.27)
  const glow = new T.DirectionalLight(0xcbeeff, 1.2)
  glow.position.set(-0.7, 1.31, 0.92)
  scene.add(ambient, glow)
  let last = -Infinity
  const marks = []
  const ray = new T.Raycaster()
  const pointer = new T.Vector2()
  const depth = new T.Vector3()
  let pilot
  // Cast against all three batches. A bezel can hide the screen behind
  // it, and window posts must never act like open sky.
  function hit(seat, x, y, touch) {
    if (pilot !== seat) return
    ray.setFromCamera(pointer.set(x, y), camera)
    for (const strike of ray.intersectObjects(scene.children, false)) {
      const d = -depth.copy(strike.point).applyMatrix4(camera.matrixWorldInverse).z
      if (d < camera.near || d > camera.far) continue
      if (strike.object !== displayMesh) return {}
      const panel = panels[Math.floor(strike.faceIndex / 2)]
      const id = radarContact(marks, strike.uv.x * 1024, (1 - strike.uv.y) * 384, touch)
      return { panel, id }
    }
  }
  const fire = bridgeFire()
  const finish = bridgeFinish()
  const surfaces = { ...fire.uniforms, ...faults.uniforms, finishAtlas: finish.grain }
  const watch = tier && watchFloor(scene, tier, surfaces, grain)
  faults.install(watch?.plan, podium)
  let report
  let fixtures,
    loading,
    retired = false
  function prepare(renderer, saver = false) {
    if (retired || !renderer.isWebGLRenderer) return
    if (loading) return loading
    fixtures = refitBridge(shell, bulbs, surfaces, renderer, camera, !!tier)
    const small =
      watch &&
      (saver || renderer.capabilities.maxTextureSize < 6144 || matchMedia('(pointer: coarse)').matches)
    loading = Promise.all([
      fixtures.ready,
      watch?.tools,
      watch && watch.diffuse(small, renderer),
      finish.prepare(),
      faults.prepare(renderer),
    ])
      .then(async ([, , map]) => {
        if (retired) return
        if (map) renderer.initTexture(map)
        await renderer.compileAsync(scene, camera)
      })
      .catch(() => {}) // A first draw can still upload a cold material.
    return loading
  }
  function dispose() {
    if (retired) return
    retired = true
    if (watch) watch.dispose()
    finish.dispose()
    faults.dispose()
    const resources = new Set()
    scene.traverse((part) => {
      if (part.isInstancedMesh) resources.add(part)
      if (part.geometry) resources.add(part.geometry)
      if (part.material) resources.add(part.material)
    })
    scene.clear()
    for (const resource of resources) resource.dispose()
    atlas.dispose()
  }
  function draw(renderer, cam, seat, s, ship, actors, t, light) {
    if (!fixtures) prepare(renderer, s.saver)
    const shock = seat.shock
    const band = shock?.stage || 0
    faults.update(shock, t, s.saver, renderer.domElement?.height || 1)
    fixtures?.(cam, seat, s, light, t)
    if (watch) watch.update(renderer, cam, seat, s, ship, actors, t, light)
    const reset = refocus(renderer.domElement?.height || 0, cam.fov, cam.zoom, s.saver, t)
    if (reset || pilot !== seat || report !== band || t < last || t - last >= 1 / 20) {
      pilot = seat
      report = band
      bridgeDials(ctx, s, ship, actors, marks, band)
      atlas.needsUpdate = true
      last = t
    }
    camera.quaternion.copy(seat.head)
    camera.fov = cam.fov
    camera.zoom = cam.zoom
    camera.aspect = cam.aspect
    camera.view = cam.view
    camera.updateProjectionMatrix()
    const clear = renderer.autoClear
    try {
      renderer.autoClear = false
      renderer.clearDepth()
      renderer.render(scene, camera)
      // Both the bridge and the stars use the offset of the navigation
      // camera. Reserve CSS pixels on the actual tilted displays.
      guard(camera, cam.view.fullWidth, cam.view.fullHeight, seat.screens)
    } finally {
      renderer.autoClear = clear
    }
  }
  return { draw, hit, collect: fire.collect, prepare, dispose }
}
