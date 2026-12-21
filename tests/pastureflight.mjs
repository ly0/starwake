// Hold the actual eye and the sun fixed across a re-selection. Also
// compare the cropped field against the whole field on the same frame.
export async function pastureFlight({ antialias }) {
  const T = await import('three')
  const { vergeCache } = await import('./stand.js')
  const { meadowPlants } = await import('./sward.js')
  const c = { R: 5631000, seed: 238571, chart: { sites: [] }, height: () => 48 },
    origin = [0.335, -2.26]
  const cache = vergeCache(c, origin, 1)
  const tiles = new Map(cache.update(0, 0).cells.map((q) => [[q.x, q.z].join(), q]))
  const yard = meadowPlants(c, { value: 113.58 }, { value: new T.Vector4(0.42, 0.4, 0.21, 0.2) })
  const scene = new T.Scene()
  const width = 408,
    height = 213
  const gl = new T.WebGLRenderer({ antialias })
  gl.shadowMap.enabled = true
  gl.shadowMap.type = T.PCFShadowMap
  gl.setSize(width, height, false)
  const camera = new T.PerspectiveCamera(54, width / height, 0.04, 200)
  const key = new T.DirectionalLight(0xfff9ea, 2.36)
  key.castShadow = true
  key.shadow.mapSize.set(512, 512)
  Object.assign(key.shadow.camera, { left: -20, right: 20, bottom: -20, top: 20, near: 1, far: 88 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -0.00004
  key.shadow.normalBias = 0.025
  const floor = new T.Mesh(new T.PlaneGeometry(100, 100), new T.MeshLambertMaterial({ color: 0x48503d }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  const group = new T.Group()
  group.position.set(-1, -48, 0)
  group.add(yard.root)
  group.updateMatrixWorld()
  scene.add(group, key, key.target, floor, new T.AmbientLight(0xdcf3ff, 0.81))
  const ctx = gl.getContext()
  const paint = () => {
    gl.render(scene, camera)
    if (ctx.getError()) throw Error('Meadow render failed')
    const p = new Uint8Array(width * height * 4)
    ctx.readPixels(0, 0, width, height, ctx.RGBA, ctx.UNSIGNED_BYTE, p)
    return p
  }
  const count = () => yard.root.children.reduce((t, l) => t + l.count, 0)
  let frames = 0,
    peak = 0,
    cut = 0,
    saved = 0,
    full = 0
  const changed = (p, q) => {
    let error = 0
    for (let i = 0; i < p.length; i += 4)
      if (Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])) > 0)
        error++
    return error
  }
  for (const a of [-2.781, -0.06, 1.33, 2.84]) {
    camera.zoom = a > 0.3 ? 3.61 : 1
    camera.updateProjectionMatrix()
    camera.position.set(0, 1.57, 0)
    camera.lookAt(Math.sin(a), 1.312, -Math.cos(a))
    camera.updateMatrixWorld()
    const sun = new T.Vector3(0.69, 1, 0.832).normalize()
    key.position.copy(sun).multiplyScalar(36)
    const prepare = (u) => yard.update(origin, u, 0, 54, tiles)
    prepare(0.999)
    yard.trim(group.matrixWorld)
    const reference = paint()
    const n = count()
    if (n < 2000) throw Error('No close grass')
    full += n
    yard.trim(group.matrixWorld, camera, sun)
    if (count() >= n * 0.79 || count() === 0) throw Error('Meadow not culled')
    saved += n - count()
    const visible = paint()
    cut = Math.max(cut, changed(reference, visible))
    prepare(1.001)
    yard.trim(group.matrixWorld, camera, sun)
    const next = paint()
    peak = Math.max(peak, changed(next, visible))
    frames += 3
  }
  yard.dispose()
  key.shadow.dispose()
  floor.geometry.dispose()
  floor.material.dispose()
  if (gl.info.memory.geometries || gl.info.memory.textures) throw Error('Meadow buffers retained')
  gl.dispose()
  gl.forceContextLoss()
  return { frames, peak, cut, saved, full }
}
