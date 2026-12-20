import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { chromium } from 'playwright'
import { hasDock } from '../web/berthspec.js'
import { infrastructure } from '../web/fieldtypes.js'
import registry from '../internal/sim/territory.json' with { type: 'json' }

// Use an orthographic camera to hold the image size fixed as it crosses
// the game's LOD threshold. This tests both real materials and the switch.
const models = registry.articles.filter((a) => hasDock(a.id) || infrastructure(a.id)).map((a) => a.id)
const folder = process.env.SW_TEST_ARTIFACTS
if (folder) await mkdir(folder, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-swiftshader'],
})
try {
  const root = resolve('web'),
    url = 'http://orbit.invalid/'
  const p = await browser.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await p.route(url + '**', (r) => {
    const name = new URL(r.request().url()).pathname
    if (name === '/')
      return r.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script>',
      })
    if (name === '/territory.json') return r.fulfill({ path: resolve('internal/sim/territory.json') })
    const f = resolve(root, '.' + name)
    assert(f.startsWith(root + sep))
    return r.fulfill({ path: f })
  })
  await p.goto(url)
  await p.evaluate(async () => {
    const T = await import('three')
    const { postCasting } = await import('/portcast.js')
    const { plateStock } = await import('/casttextures.js')
    const r = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
    const wide = 288
    r.setSize(wide, wide)
    r.toneMapping = T.ACESFilmicToneMapping
    r.toneMappingExposure = 1.06
    const scene = new T.Scene()
    scene.add(new T.HemisphereLight(0xc1d9ff, 0x9b7f78, 1.08))
    for (const [color, power, x, y, z] of [
      [0xffedd7, 3.87, 3, 4, -1],
      [0x71a9f9, 1.39, -3, 1, 2],
      [0x7ad7ff, 1.31, 1, -1, 3],
    ]) {
      const l = new T.DirectionalLight(color, power)
      l.position.set(x, y, z)
      scene.add(l)
    }
    const camera = new T.OrthographicCamera(-1.02, 1.02, 1.02, -1.02, 0.1, 450)
    const pair = document.createElement('canvas')
    pair.width = wide * 2
    pair.height = wide
    const ctx = pair.getContext('2d', { willReadFrequently: true })
    await plateStock().ready
    function snap(dist, index, x, y, z) {
      camera.position.set(x, z, -y).setLength(dist)
      camera.lookAt(0, 0, 0)
      r.render(scene, camera)
      ctx.drawImage(r.domElement, index * wide, 0)
    }
    window.checkPlant = async (id, frame) => {
      const source = { kind: 'habitat', variant: id, machinery: frame ? 'frame' : 'active' }
      const obj = postCasting(source, 1)
      scene.add(obj)
      await obj.userData.loaded
      const { read, animate, cast, eye } = obj.userData
      if (cast !== id || !eye) throw Error('missing plant ' + id)
      const lod = obj.children.find((c) => c.isLOD)
      const far = lod.levels[1].object,
        body = lod.levels[0].object.children[0]
      if (!far.geometry.attributes.color) throw Error('generic fallback ' + id)
      read(null, true)
      read(source, false)
      animate(0, 0)
      ctx.clearRect(0, 0, wide * 2, wide)
      if (id === 5346 || id === 5347) {
        // Power must be per installation even though the browser shares
        // geometry. Exercise read() while assets are still being attached.
        const second = postCasting(source, 1)
        second.userData.read({ ...source, machinery: 'standby' }, true)
        await second.userData.loaded
        second.userData.animate(0, 0)
        const lamp = id === 5346 ? '扫频波导' : '引导灯核'
        const one = obj.getObjectByName(lamp)
        const two = second.getObjectByName(lamp)
        if (
          !one ||
          !two ||
          one.geometry !== two.geometry ||
          one.material === two.material ||
          two.material.uniforms.phase.value ||
          one.material.uniforms.phase.value !== 2
        )
          throw Error('crossed power')
        let serial = 0
        const pixels = (dist, state, still = true) => {
          read({ ...source, machinery: state }, still)
          animate(++serial, 0)
          ctx.clearRect(0, 0, wide * 2, wide)
          snap(dist, 0, ...eye)
          return ctx.getImageData(0, 0, wide, wide).data
        }
        const changed = (a, b) => {
          let n = 0
          for (let j = 0; j < a.length; j += 4) {
            if ([0, 1, 2].some((k) => Math.abs(a[j + k] - b[j + k]) > 28)) n++
          }
          return n
        }
        for (const distance of [100, 180]) {
          const idle = pixels(distance, 'standby')
          const on = pixels(distance, 'active')
          if (changed(idle, on) < 36) throw Error('invisible aperture ' + id + ' ' + distance)
          if (changed(on, pixels(distance, 'active'))) throw Error('reduced motion')
          if (id === 5346) {
            const warm = pixels(distance, 'preheat')
            if (changed(warm, on) < 36 || changed(warm, idle) < 36) throw Error('preheat')
            if (changed(warm, pixels(distance, 'preheat', false)) < 12) throw Error('sweep')
          }
          if (changed(idle, pixels(distance, 'standby'))) throw Error('did not power off')
        }
        if (two.material.uniforms.phase.value) throw Error('lit the spare installation')
        second.userData.release()
        read(source, false)
        animate(++serial, 0)
        ctx.clearRect(0, 0, wide * 2, wide)
      }
      snap(100, 0, ...eye)
      if (lod.getCurrentLevel() !== 0) throw Error('no near mesh')
      const pose = () =>
        JSON.stringify(body.children.map((m) => [...m.position.toArray(), ...m.quaternion.toArray()]))
      if (id === 6834) {
        const addOns = body.children.filter((m) => m.name.includes('海关改造'))
        const first = far.geometry
        if (addOns.length !== 3 || addOns.some((n) => n.visible === frame)) throw Error('conversion')
        read({ ...source, machinery: 'standby' }, false)
        animate(2, 0)
        const staticPose = pose()
        animate(10, 0)
        if (
          pose() !== staticPose ||
          addOns.some((n) => !n.visible) ||
          frame === (first === far.geometry)
        )
          throw Error('standby')
        read({ ...source, machinery: 'active' }, false)
        animate(11, 0)
        if (pose() === staticPose) throw Error('inactive')
        read(source, false)
        if (first !== far.geometry || addOns.some((n) => n.visible === frame)) throw Error('restore')
      }
      snap(180, 1, ...eye)
      if (lod.getCurrentLevel() !== 1) throw Error('no distant mesh')
      const data = ctx.getImageData(0, 0, wide * 2, wide).data
      let union = 0,
        intersection = 0
      const luminance = [0, 0],
        coverage = [0, 0]
      for (let y = 0; y < wide; y++)
        for (let x = 0; x < wide; x++) {
          const k = 4 * (y * wide * 2 + x)
          const a = data[k + 3],
            b = data[k + 4 * wide + 3]
          union += Math.max(a, b)
          intersection += Math.min(a, b)
          for (let i = 0; i < 2; i++) {
            const t = k + i * 4 * wide,
              m = data[t + 3]
            coverage[i] += m
            luminance[i] += m * (data[t] * 0.21 + data[t + 1] * 0.72 + data[t + 2] * 0.07)
          }
        }
      ctx.globalCompositeOperation = 'destination-over'
      ctx.fillStyle = '#090f17'
      ctx.fillRect(0, 0, 2 * wide, wide)
      ctx.globalCompositeOperation = 'source-over'
      scene.remove(obj)
      obj.userData.release()
      return {
        shot: pair.toDataURL().split(',')[1],
        iou: intersection / union,
        light: luminance.map((l, i) => l / coverage[i]),
      }
    }
  })
  for (const id of models) {
    for (const bare of id === 6834 ? [true, false] : [false]) {
      const key = id + (bare ? '-frame' : '')
      const { shot, iou, light } = await p.evaluate(([id, f]) => window.checkPlant(id, f), [id, bare])
      if (folder) await writeFile(resolve(folder, 'switch-' + key + '.png'), Buffer.from(shot, 'base64'))
      console.log(key, iou.toFixed(4), light.map((l) => l.toFixed(1)).join(' '))
      assert(iou > 0.85, key)
      assert(Math.abs(light[0] - light[1]) < Math.max(21, light[0] * 0.35), key)
      assert(
        light.every((l) => Number.isFinite(l) && l > 5),
        key,
      )
    }
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS Chrome near and distant',
    models.length,
    'buildings, bare frame, conversion and start/stop',
  )
} finally {
  await browser.close()
}
