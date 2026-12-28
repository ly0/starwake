import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { surfaceKit } from './surfacekit.mjs'
import { fit } from './camfit.mjs'
import { millWindow, nextMillWindow } from '../web/factorymark.js'

// The player's cycle visits real facilities only. Power and production
// flags should not make an installed machine vanish mid-inspection.
for (let mask = 0; mask < 1024; mask++) {
  const route = [1, 2, 3, 4, 5].filter((n) => mask & (3 << (2 * n - 2)))
  let spot = 0
  for (const n of [...route, 0]) {
    assert.equal(nextMillWindow(mask, spot), n)
    assert.equal(millWindow(mask | 15360, n), n)
    spot = n
  }
}
await game(
  async (pilot, errors) => {
    // Keep the in-flight orbital client's references to scuff maps
    // separate from this last-consumer disposal check.
    const { p: live } = await pilot(1250, 784)
    const p = await surfaceKit(live, errors)
    p.on('console', (e) => {
      if (/invalid_operation|invalid_value|texture units|webgl.*error/i.test(e.text()))
        errors.push(e.text().slice(0, 143))
    })
    const stats = await p.evaluate(async () => {
      const T = await import('three')
      const { millYard } = await import('./millworks.js')
      const { driveLayout } = await import('./shiftline.js')
      const { yardPose } = await import('./factorymark.js')
      const wait = (ms) => new Promise((r) => setTimeout(r, ms))
      const gl = new T.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true })
      const width = 648,
        height = 391
      const target = new T.WebGLRenderTarget(width, height)
      gl.setRenderTarget(target)
      const world = new T.Scene(),
        cam = new T.PerspectiveCamera(48, width / height, 0.33, 2000)
      const sun = new T.DirectionalLight(0xffecde, 3.1)
      sun.position.set(26, 34, 21)
      world.add(new T.HemisphereLight(0xddebff, 0x676862, 1.58), sun)
      const sky = { daylight: { value: sun.position.clone().normalize() }, storm: { value: new T.Vector4() } }
      const mount = new T.Group()
      world.add(mount)
      const chart = { sites: [{ h: 0 }], ports: { mills: [1023] } }
      const frame = new T.Matrix4()
      const centre = new T.Vector3()
      function view(index) {
        cam.zoom = yardPose(chart, 0, frame, cam, centre, 0, 0, 1, index)
        cam.lookAt(centre)
        cam.updateProjectionMatrix()
      }
      function read() {
        gl.render(world, cam)
        const bytes = new Uint8Array(width * height * 4)
        gl.readRenderTargetPixels(target, 0, 0, width, height, bytes)
        if (gl.getContext().getError()) throw Error('yard draw failed')
        return bytes
      }
      function changed(a, b) {
        let n = 0
        for (let i = 0; i < a.length; i += 4)
          if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) >= 5) n++
        return n
      }
      const find = (n) => mount.getObjectByName(n)
      const drive = () => find('Mill / working parts')
      const simple = () => find('Mill drive')
      const plant = millYard(mount, sky)
      const set = (code, time, distance = 58) => plant.update(code, time, distance)
      const first = 341,
        full = 1023
      const gear = driveLayout([3, 3, 3, 3, 3])
      const get = (name) => {
        const m = new T.Matrix4()
        drive().getMatrixAt(
          gear.findIndex((s) => s.name === name),
          m,
        )
        return m
      }
      const fetchBody = window.fetch
      let loading = 0,
        broken = true
      const requests = []
      window.fetch = async (url, options) => {
        const key = String(url).split('/').pop()
        if (['ablation.webp', 'ore.webp', 'camshaft.bin'].includes(key)) requests.push(key)
        if (key === 'camshaft.bin') {
          loading++
          if (broken) return new Response(new Uint8Array(36))
        }
        return fetchBody.call(window, url, options)
      }
      const waitFor = async (test) => {
        for (let j = 0; j < 400; j++) {
          if (test()) return
          await wait(27)
        }
        throw Error('drive wait expired')
      }
      set(full, 1, 450)
      view(0)
      read()
      if (requests.length) throw Error('distant download')
      set(full, 1.1)
      await waitFor(() => loading === 3)
      await wait(80)
      set(full | 1024, 1.2)
      if (!simple().visible || drive()) throw Error('blocked fallback')
      const held = simple().instanceMatrix.version
      set(full | 1024, 1.31)
      if (held === simple().instanceMatrix.version) throw Error('fallback clock')
      broken = false
      set(first, 2)
      set(full, 2.1)
      await waitFor(() => drive())
      set(full, 2.2)
      if (find('West processing yard').children.filter((v) => v.isBatchedMesh).length !== 1)
        throw Error('late placement')
      if (!drive().visible || simple().visible) throw Error('double exposure')
      const glint = await drive().material.userData.ready
      for (const texture of ['ore.webp', 'ablation.webp']) {
        if (requests.filter((k) => k === texture).length !== 1)
          throw Error('tool sheet should load once ' + requests)
      }
      await find('Mill metal').material.userData.ready
      if (!glint.every(Boolean) || glint.length !== 2) throw Error('finish')
      const testView = []
      for (let i = 1; i <= 5; i++) {
        view(i)
        const detailed = read()
        drive().visible = false
        simple().visible = true
        testView.push(changed(detailed, read()))
        set(full, 2.2)
      }
      const probe = { uniforms: {}, vertexShader: '', fragmentShader: '' }
      drive().material.onBeforeCompile(probe)
      const u = probe.uniforms,
        ore = u.swOre.value
      const size = [ore.image.width, ore.image.height]
      view(2)
      const still = read()
      u.swLoad.value.x = 0
      const mineral = changed(still, read())
      u.swLoad.value.x = 1
      sky.storm.value.set(1, 1, 1, 1)
      const rain = changed(still, read())
      sky.storm.value.set(0, 0, 0, 0)
      set(full, 3.3)
      const idle = changed(still, read())
      let step = 4
      let poses = 0
      for (const [flag, key] of [
        [8192, 'impeller'],
        [2048, 'skip'],
        [1024, 'girder'],
      ]) {
        const names = ['impeller', 'skip', 'girder']
        const initial = names.map(get)
        set(full | flag, (step += 0.1))
        for (let i = 0; i < names.length; i++) {
          if (initial[i].equals(get(names[i])) === (names[i] === key)) throw Error('wrong drive ' + names[i])
          poses++
        }
      }
      view(3)
      const cold = read()
      set(full | 4096, (step += 0.1))
      const hot = read()
      set(full | 4096, (step += 0.1))
      const warm = read()
      const heat = changed(cold, hot),
        fire = changed(hot, warm)
      // Leave the emitter and every pose intact. Suppress only illumination
      // of the surrounding surfaces so the fire itself cannot pass the test.
      const light = u.shopKiln.value
      u.shopKiln.value = new T.Color(0)
      const reflected = changed(warm, read())
      u.shopKiln.value = light
      const hold = get('girder')
      set(full, (step += 0.1), 254)
      if (!drive().visible) throw Error('short hysteresis')
      set(full, (step += 0.1), 1600)
      if (drive().visible || !simple().visible) throw Error('missed work yard departure')
      set(full, (step += 0.1), 251)
      if (drive().visible || !simple().visible) throw Error('long hysteresis')
      set(full, (step += 0.1), 204)
      if (!hold.equals(get('girder')) || !drive().visible || simple().visible) throw Error('idle re-entry')
      const released = []
      let sheets = 0
      for (const obj of [drive().geometry, drive().material])
        obj.addEventListener('dispose', () => released.push(obj.type))
      for (const tex of [u.swScuff.value, ore]) tex.addEventListener('dispose', () => sheets++)
      set(1, (step += 0.1))
      await waitFor(() => drive())
      set(1, (step += 0.1))
      await drive().material.userData.ready
      const loose = ore.image.width
      set(0, (step += 0.1))
      plant.dispose()
      read()
      const stale = mount.children.length
      window.fetch = fetchBody
      gl.setRenderTarget(null)
      target.dispose()
      gl.dispose()
      return {
        loading,
        requests,
        testView,
        poses,
        heat,
        fire,
        reflected,
        mineral,
        rain,
        idle,
        size,
        released,
        sheets,
        loose,
        stale,
      }
    })
    await p.close()
    console.log(stats)
    assert.equal(stats.loading, 4)
    assert(stats.testView.every((n) => n > 1000))
    assert.equal(stats.poses, 9)
    assert(stats.heat > 8000 && stats.fire > 1300 && stats.reflected > 3000)
    assert(stats.mineral > 1000 && stats.rain > 7200 && stats.idle < 24)
    assert.deepEqual(stats.size, [1254, 1254])
    assert(stats.released.length === 2 && stats.sheets === 2 && !stats.loose && !stats.stale)
    assert.deepEqual(errors, [])
    console.log(
      'PASS installation, five sightlines, cold, fire, rain, drive isolation and disposal',
      fit.slots,
    )
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
