import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot) => {
    const { p } = await pilot(1296, 809)
    const result = await p.evaluate(async () => {
      const T = await import('three')
      const { buildPlots } = await import('./fieldplant.js')
      const { millYard } = await import('./millworks.js')
      const gl = new T.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true })
      const w = 616,
        h = 432
      const target = new T.WebGLRenderTarget(w, h)
      gl.setRenderTarget(target)
      const world = new T.Scene(),
        cam = new T.PerspectiveCamera(47, w / h, 0.05, 2000)
      const sun = new T.DirectionalLight(0xffeedd, 3.88)
      sun.position.set(21, 25, 16)
      const sky = {
        daylight: { value: sun.position.clone().normalize() },
        storm: { value: new T.Vector4(0, 0, 0, 0) },
      }
      world.add(sun, new T.HemisphereLight(0xe4f6fe, 0x738599, 1.77))
      function frame() {
        gl.render(world, cam)
        const a = new Uint8Array(w * h * 4)
        gl.readRenderTargetPixels(target, 0, 0, w, h, a)
        if (gl.getContext().getError()) throw Error('workshop WebGL failure')
        return a
      }
      function changed(a, b) {
        let n = 0
        for (let i = 0; i < a.length; i += 4)
          if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) >= 5)
            n++
        return n
      }
      function sheet(mat) {
        const probe = { uniforms: {}, vertexShader: '', fragmentShader: '' }
        mat.onBeforeCompile(probe)
        return probe.uniforms
      }
      const original = window.fetch
      let fail = false
      const requests = []
      window.fetch = async (url, options) => {
        if (String(url).includes('/media/yards/')) {
          requests.push(new URL(url, location.href).pathname.split('/').pop())
          if (fail && requests.at(-1) === 'coating.webp') return new Response(new Blob(['bad image']))
        }
        return original.call(window, url, options)
      }
      const plot = { kind: 'basic', at: [0, 0], pin: 1, h: 0, skirt: 4, afloat: true }
      const chart = { buildings: [plot] }
      const create = () => {
        const plots = buildPlots({ chart, R: 5665000 }, (m) => m.identity(), sky)
        world.add(plots.root)
        return plots
      }
      const find = (object, name) => object.getObjectByName(name)
      const body = (object) => find(object, 'Surface box').material
      const mount = new T.Group()
      world.add(mount)
      const yard = millYard(mount, sky)
      yard.update(1023, 1, 820)
      const shops = create()
      const tune = (range) => shops.update([0, 0], range, 1, 1)
      tune(500)
      cam.position.set(-14, 12, 16)
      cam.lookAt(0, 5.9, 0)
      mount.visible = false
      frame()
      const count = () => find(shops.root, 'Surface box').count
      const grid = () => sheet(body(shops.root)).shopGrid.value
      if (grid() || find(shops.root, 'Equipment markings').visible) throw Error('high-altitude detail')
      // The first draw allocates the mip chain before the network
      // sheets arrive. Only the fallback volume and target outlive it.
      const bank = sheet(body(shops.root)).swFinishMap.value
      if (!bank.isDataArrayTexture || bank.image.depth !== 3 || !bank.generateMipmaps)
        throw Error('missing finish layers')
      if (sheet(find(mount, 'Mill metal').material).swFinishMap.value !== bank)
        throw Error('duplicate finish layers')
      let releases = 0
      bank.addEventListener('dispose', () => releases++)
      const base = gl.info.memory.textures - 1
      const far = count()
      tune(74)
      const near = count()
      const cells = grid()
      if (!cells?.isData3DTexture || !find(shops.root, 'Equipment markings').visible)
        throw Error('missing local light volume')
      tune(312)
      if (count() !== near) throw Error('detail hysteresis')
      tune(371)
      tune(316)
      if (count() !== far) throw Error('distant fittings')
      tune(50)
      if (cells !== grid()) throw Error('duplicate local light volume')
      const shared = body(shops.root).userData.ready
      if (shared !== find(mount, 'Mill metal').material.userData.ready) throw Error('duplicate stock')
      const ready = await shared
      const u = sheet(body(shops.root))
      const maps = [u.swPlate.value, u.swRock.value, u.swRecess.value]
      const sizes = maps.map((m) => [m.image.width, m.image.height])
      let unloaded = 0
      for (const map of maps) map.addEventListener('dispose', () => unloaded++)
      const dry = frame()
      const resident = gl.info.memory.textures
      sky.storm.value.set(1, 1, 1, 1)
      const wet = changed(dry, frame())
      sky.storm.value.set(0, 0, 0, 0)
      const repeat = changed(dry, frame())
      if (gl.info.memory.textures !== resident) throw Error('texture churn in rain')
      const before = requests.length
      mount.visible = true
      world.remove(shops.root)
      shops.dispose()
      if (unloaded || releases) throw Error('mill lost its stock')
      cam.position.set(-2, 8, 7)
      cam.lookAt(3.71, 3.67, 0)
      yard.update(1023, 2, 32)
      // The two close-range stocks are requested on first approach,
      // separately from the three sheets already on the distant line.
      const tools = requests.slice(before)
      if (!tools.includes('ore.webp') || tools.some(n => !['ore.webp','ablation.webp'].includes(n)))
        throw Error('unexpected near stock')
      const nearby = requests.length
      const line = find(mount, 'West processing yard')
      line.position.set(0, 0, 0)
      line.rotation.set(0, 0, 0)
      const cold = frame()
      yard.update(1023 | 4096 | 8192, 3, 32)
      const heat = changed(cold, frame())
      yard.update(341, 3.1, 32)
      const fresh = await find(mount, 'Mill metal').material.userData.ready
      if (unloaded || requests.length !== nearby) throw Error('sheets reloaded by upgrade')
      yard.dispose()
      world.remove(mount)
      if (releases !== 1 || gl.info.memory.textures !== base) throw Error('mill maps still resident')
      const released = maps.every((m) => m.image.width === 0)
      fail = true
      const missing = create()
      cam.position.set(-14, 12, 16)
      cam.lookAt(0, 5.9, 0)
      missing.update([0, 0], 43, 1, 1)
      const next = sheet(body(missing.root)).swFinishMap.value
      if (next === bank) throw Error('reusing a disposed texture')
      next.addEventListener('dispose', () => releases++)
      const stopped = await body(missing.root).userData.ready
      const backup = frame()
      let drawn = 0
      for (let i = 0; i < backup.length; i += 4) if (backup[i] + backup[i + 1] + backup[i + 2] > 20) drawn++
      const missingPlate = changed(dry, backup)
      missing.dispose()
      world.remove(missing.root)
      const retries = requests.filter((a) => a === 'coating.webp').length
      const after = gl.info.memory.textures
      window.fetch = original
      gl.setRenderTarget(null)
      target.dispose()
      gl.dispose()
      return {
        base,
        end: gl.info.memory.textures,
        far,
        near,
        ready,
        sizes,
        before,
        tools,
        wet,
        repeat,
        heat,
        fresh,
        unloaded,
        releases,
        released,
        stopped,
        drawn,
        missingPlate,
        retries,
        after,
      }
    })
    assert(result.far > 50 && result.near > 2 * result.far)
    assert.deepEqual(result.ready, [true, true, true])
    assert.deepEqual(result.fresh, result.ready)
    assert.equal(result.before, 3)
    assert.equal(new Set(result.tools).size, result.tools.length)
    assert.deepEqual(
      result.sizes,
      Array.from({ length: 3 }, () => [1254, 1254]),
    )
    assert(result.wet > 12000 && result.heat > 4300 && result.repeat < 20)
    assert.equal(result.unloaded, 3)
    assert.equal(result.releases, 2)
    assert.equal(result.released, true)
    assert.deepEqual(result.stopped, [false, true, true])
    assert(result.drawn > 27000 && result.missingPlate > 6700)
    assert.equal(result.retries, 4)
    assert.equal(result.end, 0)
    assert.equal(result.after, result.base)
    console.log('PASS coatings, wetting, hot steel, fallback, detail culling and disposal', result)
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
