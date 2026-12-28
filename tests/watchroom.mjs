import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { readWatchroom } from '../web/watchroom.js'

const raw = await readFile(new URL('../web/media/descent/watchroom.bin', import.meta.url))
const data = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
const stock = readWatchroom(data)
const layout = { dispatch: 10, 'dispatch-lift': 6, tracon: 11, 'tracon-lift': 5 }
assert.throws(() => readWatchroom(data.slice(0, -16)))
const bad = data.slice(0)
new DataView(bad).setInt16(44, 32767, true)
new DataView(bad).setInt16(46, 0, true)
assert.throws(() => readWatchroom(bad))
let faces = 0
let minimum = 100
for (const [name, { index, pos, nrm, code }] of stock) {
  const upper = name.startsWith('tracon')
  const [start, stop, r, lip] = upper ? [33.3, 36.4, 11.31, 12.61] : [29.43, 32.1, 10.26, 10.59]
  faces += (index.length / 3) * layout[name]
  let light = 0,
    display = 0
  for (let j = 0; j < pos.length; j += 3) {
    const x = pos[j],
      y = pos[j + 1],
      z = pos[j + 2]
    const d = Math.hypot(x, z)
    assert.ok(d > 5.8 && d < lip)
    assert.ok(Math.abs(Math.atan2(x, z)) < 0.225)
    assert.ok(Math.hypot(nrm[j], nrm[j + 1], nrm[j + 2]) > 124)
    const kind = code[(2 * j) / 3]
    if (kind === 2) light++
    if (kind > 2) display++
    // Circumradius alone would miss leaking through a flat chord.
    if (y >= start && y <= stop) {
      const radius = r + ((y - start) * (lip - r)) / (stop - start)
      minimum = Math.min(minimum, radius * Math.cos(Math.PI / 56) - d)
    }
  }
  assert.ok(light > 30 && display >= 16)
}
assert.ok(minimum > 0.002, minimum)
assert.equal(faces, 169292)
const chart = (await chartworld('terrainProof')).find(([c]) => c.terrain === 7)[0]
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1200, 736, 0)
    const result = await p.evaluate(async (chart) => {
      const T = await import('three')
      const { surveyPort, portMesh } = await import('./rangeport.js')
      const { Crust } = await import('./crust.js')
      const { offsetPoint } = await import('./geodesy.js')
      const check = (v, why) => {
        if (!v) throw Error(why)
      }
      const c = new Crust(chart),
        site = chart.sites[0]
      const state = { at: site.at, phase: 'air', skids: 65, height: site.h + 75, surface: { site: 0 } }
      const sky = {
        storm: { value: new T.Vector4() },
        daylight: { value: new T.Vector3(0.65, 0.673, 0.277) },
        skyLevel: { value: 1 },
        mist: { value: new T.Vector3(0.61, 0.68, 0.76) },
        upper: { value: new T.Vector3(0.22, 0.46, 0.63) },
      }
      const gl = new T.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true })
      const width = 386,
        height = 240
      gl.setSize(width, height, false)
      gl.toneMapping = T.ACESFilmicToneMapping
      const ctx = gl.getContext()
      const scene = new T.Scene()
      scene.add(new T.HemisphereLight(0xd7edff, 0x836c5d, 1.2))
      const cam = new T.PerspectiveCamera(30, width / height, 0.042, 5000)
      const pieces = await portMesh()
      const strip = pieces.find((piece) => piece.name === 'lantern')
      check(strip?.geometry.index.count === 224 * 3, 'window triangles')
      const port = surveyPort(c, pieces, (tex) => gl.initTexture(tex), sky)
      scene.add(port.root)
      const facade = port.root.getObjectByName('Tower / facade')
      const old = facade.material
      await port.prime({ ...state, height: site.h + 3200 })
      check(!port.root.getObjectByName('Tower / approach control'), 'no distant cabin request')
      await port.prime(state)
      check(port.root.getObjectByName('Tower / approach control')?.visible === false, 'preloaded near cabin')
      check(!old.transparent && facade.castShadow, 'solid shell until loaded')
      await old.userData.ready
      function pose(h, t = 30, light = 1, zoom = 1, at = state.at) {
        port.update(at, site.h + h, t, state, true, light, zoom)
        port.root.matrix.identity()
        port.root.children[0].position.y = 0
        port.yardFrame.value.identity()
        port.root.updateMatrixWorld(true)
      }
      pose(1200)
      check(facade.material === old, 'far tower')
      pose(75)
      check(await port.control.start(), 'near tower')
      pose(75)
      const shell = facade.material
      check(shell.transparent && !facade.castShadow, 'clear glazing')
      const room = port.root.getObjectByName('Tower / approach control')
      const decks = room.children
      check(decks.length === 4 && room.visible, 'missing level')
      let release = 0
      for (const part of decks) {
        part.geometry.addEventListener('dispose', () => release++)
        part.material.addEventListener('dispose', () => release++)
      }
      shell.addEventListener('dispose', () => release++)
      const full = new T.OrthographicCamera(-600, 600, 600, -600, -2000, 2000)
      const draw = decks.map((o) => o.onBeforeRender)
      function frame(uncut) {
        for (let i = 0; i < decks.length; i++) {
          decks[i].onBeforeRender = uncut ? (r, s) => draw[i](r, s, full) : draw[i]
          decks[i].geometry.instanceCount = 0
        }
        gl.render(scene, cam)
        const pixels = new Uint8Array(width * height * 4)
        ctx.readPixels(0, 0, width, height, ctx.RGBA, ctx.UNSIGNED_BYTE, pixels)
        check(ctx.getError() === 0, 'WebGL')
        return pixels
      }
      function focus(x, y, z, tx, ty, tz, fov) {
        cam.position.set(x, y, z)
        cam.lookAt(tx, ty, tz)
        cam.fov = fov
        cam.updateProjectionMatrix()
      }
      const diff = (a, b) => {
        let n = 0
        for (let j = 0; j < a.length; j += 4)
          if (a[j] !== b[j] || a[j + 1] !== b[j + 1] || a[j + 2] !== b[j + 2]) n++
        return n
      }
      const count = () => decks.reduce((a, o) => a + o.geometry.instanceCount, 0)
      const submitted = () =>
        decks.reduce((a, o) => a + (o.geometry.index.count * o.geometry.instanceCount) / 3, 0)
      focus(-58.5, 34.8, -37, -76, 34.67, -39, 34)
      const detail = frame(false)
      pose(75, 32)
      const sweep = diff(frame(false), detail)
      pose(75)
      check(!diff(frame(false), detail), 'repeat at same time')
      room.visible = false
      const improved = diff(frame(false), detail)
      room.visible = true
      pose(75, 30, 0.024)
      const night = diff(frame(false), detail)
      pose(1050)
      check(!room.visible && facade.material === old && facade.castShadow, 'restore distant silhouette')
      pose(1050, 30, 1, 8)
      check(room.visible && facade.material === shell, 'bring detail back in the scope')
      pose(75)
      pose(75, 30, 1, 1, offsetPoint(state.at, 38, 41, c.R))
      const pilotChange = diff(frame(false), detail)
      pose(75)
      const summary = {
        frames: 0,
        recovered: 0,
        drawn: 0,
        min: 32,
        max: 0,
        sweep,
        night,
        improved,
        pilotChange,
      }
      const run = (label) => {
        const all = frame(true)
        check(count() === 32, 'full rings ' + count())
        const budget = submitted()
        const selected = frame(false)
        const lost = diff(selected, all)
        check(lost === 0, 'cut into visible room ' + label + ' / ' + lost + ' pixels')
        summary.frames++
        summary.recovered += budget - submitted()
        summary.drawn += submitted()
        summary.min = Math.min(summary.min, count())
        summary.max = Math.max(summary.max, count())
        return count()
      }
      focus(0, 5.8, 0, -66, 33, -33, 42)
      summary.apron = run('apron')
      focus(-67.8, 34.8, -14.6, -73, 34.85, -27.2, 14.4)
      summary.lift = run('lift')
      for (const [r, y, fov] of [
        [14.8, 34.75, 42],
        [22, 30.87, 24],
        [40, 14, 24],
        [66, 64, 17],
        [134, 5.8, 6.9],
        [254, 124, 6],
        [473, 47, 23],
        [16.5, 34.5, 12],
        [19, 30.8, 10],
        [24, 72, 14],
        [89, 89, 17],
        [17, -6, 13],
      ]) {
        for (let i = 0; i < 16; i++) {
          const a = (Math.PI * (i + 0.37)) / 8
          const x = Math.sin(a),
            z = Math.cos(a)
          const tx = -76 + x * 9.202,
            tz = -38 + z * 9.202
          const ty = y > 33 ? 34.65 : 30.86
          focus(-76 + x * r, y, -38 + z * r, tx, ty, tz, fov)
          run([r, y, i])
        }
      }
      for (let i = 0; i < 512; i++) {
        const a = 2.39996323 * i
        const x = Math.sin(a),
          z = Math.cos(a)
        const r = 14.61 + Math.pow((i * 0.61803399) % 1, 2.7) * 451
        const y = -32 + ((i * 0.1131139) % 1) * 163
        const x0 = -76 + x * r,
          z0 = -38 + z * r
        const center = ((i % 5) - 2) * 0.302
        const tx = -76 + Math.sin(a + center) * 9.202,
          tz = -38 + Math.cos(a + center) * 9.202
        const ty = 29.9 + ((i * 0.017469) % 1) * 6
        const fov = Math.max(2.75, Math.min(60, 1540 / Math.hypot(r, y - 34)))
        focus(x0, y, z0, tx, ty, tz, fov)
        run([i, r.toFixed(1), y.toFixed(1)])
      }
      port.dispose()
      check(!room.parent && facade.material === old && release === 9, 'tower teardown')
      // Decoder failure and a late upload must both leave the old glass
      // closed. A later view can load its own good copy.
      const native = window.fetch
      const retries = await import('./watchroom.js?retry')
      const spare = new T.Group()
      const mock = { material: old, castShadow: true }
      const backup = () => retries.watchroom(spare, mock, sky, { value: 0 }, port.yardFrame, {})
      let attempts = 0
      const bad = backup()
      try {
        window.fetch = (url, opt) => {
          if (!String(url).endsWith('/watchroom.bin')) return native(url, opt)
          attempts++
          return Promise.resolve(new Response(new Uint8Array(24)))
        }
        check(!(await bad.start()) && attempts === 3, 'truncated deck retry')
        check(mock.material === old && mock.castShadow && !spare.children.length, 'lost exterior')
        bad.dispose()
        const late = backup()
        window.fetch = native
        const promised = late.start()
        late.dispose()
        check(!(await promised) && !spare.children.length, 'late tower load')
        const next = backup()
        check((await next.start()) && spare.children.length === 1, 'next observation')
        next.dispose()
      } finally {
        window.fetch = native
      }
      gl.dispose()
      return summary
    }, chart)
    console.log({ faces, minimum, ...result })
    assert.equal(result.frames, 706)
    assert.ok(result.recovered > 36000000)
    assert.ok(result.min < 17 && result.apron < 28 && result.lift < 23)
    assert.ok(
      result.improved > 15000 && result.night > 7000 && result.sweep > 150 && result.pilotChange > 6,
    )
    assert.deepEqual(errors, [])
    console.log('PASS two flight decks, approach scope, closure, culling and pixel parity')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
