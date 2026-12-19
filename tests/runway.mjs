// Exercise the lamps in the model used by the pilot, without a live
// connection. Read pixels from Chrome to catch a dead shader or a
// numbered gallery that is hidden behind the armour.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { extname, join, resolve, sep } from 'node:path'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { localDeck, flightSignals } from '../web/runway.js'
import { shipModel } from '../web/shipkeys.js'

const q = {
  system: 22,
  way: 2,
  ship: 189,
  at: 300,
  crew: [
    { tube: 1, vessel: 'out', platform: 'p', launchTicks: 3 },
    { tube: 4, vessel: 'return', platform: 'p', returnStage: 'approach' },
    { tube: 1, vessel: 'station', platform: 'other', returnStage: 'slip' },
    { tube: 3, platform: 'p' },
    { tube: 2, vessel: 'circle', platform: 'p' },
  ],
}
const s = { self: { class: 189 }, scene: { sector: { id: 22, orbit: 2 } }, wingStatus: q, now: () => 300 }
const lanes = new Float32Array(5)
flightSignals(lanes, localDeck(s), 'p')
assert.deepEqual([...lanes], [1, 0.25, 0, -1, 0])
for (const change of [
  { self: { class: 179 } },
  { self: { class: 189, docked: true } },
  { self: { class: 189, action: 'slip' } },
  { wingStatus: { ...q, system: 19 } },
  { wingStatus: { ...q, way: 0 } },
  { wingStatus: null },
  { now: () => 311 },
]) {
  flightSignals(lanes, localDeck({ ...s, ...change }), 'p')
  assert(lanes.every((n) => n === 0))
}

const read = async (p) => JSON.parse(await readFile(p))
const web = resolve('web')
const { hulls } = await read('internal/sim/catalog.json')
const alt = process.argv[2]
const manifest = await read(web + '/media/hulls/manifest.json')
const selected = []
for (const [k, h] of hulls.entries()) {
  if (!['CV', 'CC', 'SC', 'XC'].includes(h.line)) continue
  const id = shipModel(k)
  if (alt) {
    try {
      manifest[id] = await read(join(alt, id + '.json'))
    } catch (e) {
      if (e.code === 'ENOENT') continue
      throw e
    }
  }
  selected.push([id, h.code, h.tubes])
}
if (!alt) assert.equal(selected.length, 14)
const dest = process.env.SW_TEST_ARTIFACTS
if (dest) await mkdir(dest, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--enable-gpu',
    '--enable-unsafe-swiftshader',
    ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
  ],
})
const problems = []
let total = 0,
  minimum = Infinity,
  motion = Infinity,
  windows = 0
try {
  const p = await browser.newPage({ viewport: { width: 980, height: 640 }, reducedMotion: 'no-preference' })
  p.on('pageerror', (e) => problems.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text().slice(0, 260))
  })
  p.on('websocket', (ws) => problems.push(ws.url()))
  await p.route('**/*', async (r) => {
    const u = new URL(r.request().url())
    if (u.origin !== 'http://127.0.0.1:12831') return r.abort()
    const f = u.pathname
    if (f === '/')
      return r.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><meta charset=utf-8><link rel="icon" href="data:,"><script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script><body>',
      })
    if (f === '/media/hulls/manifest.json') return r.fulfill({ json: manifest })
    if (f === '/galaxy.json')
      return r.fulfill({ path: resolve('internal/sim/galaxy.json'), contentType: 'application/json' })
    const match = f.match(/^\/media\/hulls\/([0-9]+\.bin)$/)
    const path = match && alt ? resolve(alt, match[1]) : resolve(web, '.' + f)
    assert(path.startsWith(web + sep) || (match && alt))
    await r.fulfill({
      path,
      contentType: {
        '.js': 'text/javascript',
        '.bin': 'application/octet-stream',
        '.png': 'image/png',
        '.webp': 'image/webp',
      }[extname(path)],
    })
  })
  await p.goto('http://127.0.0.1:12831/')
  await p.evaluate(async () => {
    const T = await import('three')
    const { hull } = await import('/hulls.js')
    const { hullTour } = await import('/titancamera.js')
    const g = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    const w = 960,
      h = 600
    g.setSize(w, h)
    document.body.appendChild(g.domElement)
    const gl = g.getContext()
    g.setClearColor(0x07111d)
    g.toneMapping = T.ACESFilmicToneMapping
    const camera = new T.PerspectiveCamera(30, w / h, 0.01, 80)
    const scene = new T.Scene()
    const key = new T.DirectionalLight(0xffdcb2, 3.9),
      fill = new T.DirectionalLight(0xc2e6ff, 3.2)
    key.position.set(-1, 1, -0.4)
    fill.position.set(1, 0.26, 1)
    scene.add(key, fill, new T.HemisphereLight(0xe1f4ff, 0x505470, 1.01))
    const contrast = (a, b) => {
      let n = 0
      for (let k = 0; k < a.length; k += 4) {
        if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) > 60) n++
      }
      return n
    }
    globalThis.lightTrial = async ([id, code, count], record, quiet) => {
      const model = hull(id)
      const m = model.userData
      if (!(await m.detail) || !m.detailed() || m.flightLocks?.length !== count)
        throw Error(code + ' missing flight decks')
      const locks = hullTour(code).locks
      scene.add(model)
      let lamps
      model.traverse((o) => {
        if (o.geometry?.attributes.swDeck) lamps = o
      })
      const rows = lamps.geometry.attributes.swDeck
      const result = []
      const twin = hull(id)
      if (!(await twin.userData.detail)) throw Error(code + ' twin')
      const metal = model.getObjectByName('Flight doors')
      const lights = model.getObjectByName('Flight door lights')
      const peer = twin.getObjectByName('Flight doors')
      if (!metal || !lights || peer.geometry !== metal.geometry)
        throw Error(code + ' not sharing hatch geometry')
      const verify = (number) => {
        const active = metal.morphTargetInfluences
        if (active.some((x, i) => x !== (i + 1 === number ? 1 : 0) || lights.morphTargetInfluences[i] !== x))
          throw Error(code + ' wrong aperture ' + active)
        if (peer.morphTargetInfluences.some((x) => x !== 0)) throw Error(code + ' twin panel cross-talk')
      }
      for (const { tube, data } of locks) {
        const [yaw, pitch, roll, x, y, z, field] = data
        const euler = new T.Euler(pitch, yaw, roll, 'XYZ')
        const q = new T.Vector3(x, y, z).applyEuler(euler)
        camera.position.z = q.z + (0.5 * field) / Math.tan(Math.PI / 12)
        model.rotation.copy(euler)
        model.position.set(-q.x, -q.y, 0)
        const read = (mode, t = 0) => {
          const crew =
            mode === 0
              ? null
              : [
                  {
                    vessel: 'flight',
                    platform: 'p',
                    tube,
                    launchTicks: mode > 0 ? 5 : 0,
                    returnStage: mode < 0 ? 'approach' : '',
                  },
                ]
          m.animate(t, 0, 0, crew, 'p')
          const signals = lamps.material.userData.signals
          if (signals.some((n, i) => n !== (i === tube - 1 ? mode : 0)))
            throw Error('crossed channels ' + code + '/' + tube)
          g.render(scene, camera)
          const image = new Uint8Array(4 * w * h)
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, image)
          if (gl.getError() || gl.isContextLost()) throw Error('WebGL error')
          return image
        }
        const idle = read(0)
        verify(0)
        const squad = [{ tube, vessel: 'a', platform: 'p', launchTicks: 3 }]
        for (let step = 0; step <= 6; step++) m.animate(-0.6 + 0.1 * step, 0, 0, squad, 'p')
        verify(tube)
        const launch = read(1),
          out = record ? g.domElement.toDataURL('image/jpeg', 0.96) : null
        const shift = read(1, 0.45)
        const recall = read(-1)
        const inward = record ? g.domElement.toDataURL('image/jpeg', 0.96) : null
        // Exclude rotor movement from the motion estimate. The material
        // shares the same signal clock in the presence of bearings.
        verify(tube)
        for (let step = 0; step <= 10; step++) m.animate(-1 + 0.1 * step)
        verify(0)
        const steady = read(0, 0.45)
        let flagged = 0,
          sign = 0
        for (let i = 0; i < rows.count; i++)
          if (rows.getX(i) === tube) {
            flagged++
            if (rows.getY(i) < 0) sign++
          }
        result.push({
          tube,
          out,
          inward,
          flagged,
          sign,
          pixels: contrast(launch, recall),
          motion: contrast(launch, shift) - contrast(steady, idle),
        })
        if (quiet) break
      }
      twin.userData.release()
      scene.remove(model)
      m.release()
      return result
    }
  })
  const check = async (args, quiet = false) => {
    const [id, code, count] = args
    const records = await p.evaluate(
      ([args, record, quiet]) => lightTrial(args, record, quiet),
      [args, !!dest && !quiet, quiet],
    )
    assert.equal(records.length, quiet ? 1 : count)
    for (const { tube, pixels, motion: changed, flagged, sign, out, inward } of records) {
      const key = code + '-' + tube
      if (out) {
        for (const [tag, image] of [
          ['launch', out],
          ['return', inward],
        ]) {
          await writeFile(join(dest, key + '-' + tag + '.jpg'), Buffer.from(image.split(',')[1], 'base64'))
        }
      }
      console.log(key, pixels, changed, flagged, sign, quiet ? 'static' : '')
      assert(pixels > 450 && flagged >= 330 && sign >= 24, key + ' signal not visible')
      assert(quiet ? changed === 0 : changed > 250, key + ' motion ' + changed)
      if (!quiet) {
        total++
        minimum = Math.min(minimum, pixels)
        motion = Math.min(motion, changed)
        windows += flagged
      }
    }
  }
  for (const args of selected) await check(args)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await check(selected[0], true)
  assert.deepEqual(problems, [])
  if (!alt) assert.equal(total, 62)
  console.log('PASS runway lights and reduced motion', JSON.stringify({ total, minimum, motion, windows }))
} finally {
  await browser.close()
}
