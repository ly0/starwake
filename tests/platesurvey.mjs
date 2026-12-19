import { stationDesignCount as yardCount } from '../web/harbours.js'
// Inspect actual vertex buffer uploads. Each opaque vertex paints one
// pixel addressed by gl_VertexID. This catches missing, stale, normalised or
// swapped attributes even when the CPU data and manifest agree.
import { game } from './harness.mjs'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { readStamp } from '../web/castings.js'
const manifest = JSON.parse(readFileSync('web/media/yards/index.json'))
assert.equal(manifest.length, yardCount + 3)
for (const [index, row] of manifest.entries()) {
  const src = readFileSync('web/media/yards/' + row.name + '.bin')
  assert.equal(src.length, row.bytes)
  assert.throws(() => readStamp(src, row.vertices, index + 1, row.layout))
  assert.throws(() => readStamp(src, row.vertices - 4, index, row.layout))
  assert.throws(() => readStamp(src, row.vertices, index, row.layout ^ 1))
  const off = Buffer.concat([Buffer.alloc(3), src]).subarray(3)
  const data = readStamp(off, row.vertices, index, row.layout)
  assert.equal(data.length, row.vertices * 3)
  off[off.length - 4] ^= 1
  assert.throws(() => readStamp(off, row.vertices, index, row.layout))
}
await game(
  async (pilot, errors) => {
    const { p, click } = await pilot(1440, 810, 0)
    await click('#services [data-vista-id="0"]')
    await p.locator('#vista[open]').waitFor()
    await p.waitForFunction(() =>
      performance.getEntriesByType('resource').some((e) => e.name.endsWith('/yards/port0.bin')),
    )
    await p.mouse.move(4, 4)
    await p.waitForTimeout(850)
    const first = await p.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .filter((e) => e.name.includes('/media/yards/'))
        .map((e) => e.name.split('/').at(-1)),
    )
    console.log('First berth', first)
    assert.ok(first.includes('port0.bin'))
    assert.ok(first.filter((k) => k.endsWith('.bin')).length < 4)
    await p.keyboard.press('Escape')
    const fetched = []
    p.on('request', (req) => {
      const u = new URL(req.url()).pathname
      if (u.includes('/media/yards/')) fetched.push(u.split('/').at(-1))
    })
    // A stale stream can never be applied to a mismatched mesh; construction
    // remains usable and the next inspector can request the fresh stream.
    const stale = '**/media/yards/gate2.bin'
    assert(!first.includes('gate2.bin'))
    await p.route(stale, (route) =>
      route.fulfill({ contentType: 'application/octet-stream', body: Buffer.alloc(34) }),
    )
    const blank = await p.evaluate(async () => {
      const { createGate } = await import('/architecture.js')
      const a = createGate(2)
      const ready = await a.userData.detail
      const attr = a.children[0].children.find((o) => o.material?.isMeshStandardMaterial).geometry
        .attributes.swPress
      a.traverse((o) => {
        o.geometry?.dispose()
        o.material?.dispose()
      })
      return [ready, attr.array.some(Boolean), a.userData.stamped || '']
    })
    assert.deepEqual(blank, [false, false, ''])
    await p.unroute(stale)
    const results = await p.evaluate(async (list) => {
      const T = await import('three')
      const { createStation, createGate } = await import('/architecture.js')
      const { layoutCode } = await import('/castings.js')
      const gpu = new T.WebGLRenderer({ antialias: false })
      // One readback texel per vertex, independent of the coating UV scale.
      const size = Math.ceil(Math.sqrt(Math.max(...list.map(v=>v.vertices))))
      if(size>gpu.capabilities.maxTextureSize)throw Error('survey exceeds framebuffer')
      const rt = new T.WebGLRenderTarget(size, size)
      const pixels = new Uint8Array(size * size * 4)
      const test = new T.ShaderMaterial({
        vertexShader: `attribute vec3 swPress; varying vec4 label;
     void main(){
       ivec2 xy=ivec2(gl_VertexID%${size},gl_VertexID/${size});
       gl_Position=vec4((vec2(xy)+.5)*2./${size}.-1.,0.,1.);
       gl_PointSize=1.;
       label=vec4(floor(swPress.x/256.),mod(swPress.x,256.),floor(swPress.y/256.),mod(swPress.y,256.))/255.;
     }`,
        fragmentShader: `varying vec4 label;void main(){gl_FragColor=label;}`,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      })
      const camera = new T.Camera()
      gpu.setClearColor(0x0, 0)
      gpu.setRenderTarget(rt)
      function read(geometry) {
        const probe = new T.Points(geometry, test)
        probe.frustumCulled = false
        gpu.render(probe, camera)
        gpu.readRenderTargetPixels(rt, 0, 0, size, size, pixels)
      }
      const rows = []
      let reused = false
      for (const record of list) {
        const name = record.name,
          tier = Number(name.slice(4))
        const make = name.startsWith('port') ? createStation : createGate
        const yard = make(tier)
        const mesh = yard.children[0].children.find((o) => o.material?.isMeshStandardMaterial)
        const { geometry, material } = mesh
        const { swPress, position, uv } = geometry.attributes
        const identity = layoutCode(position.array)
        if (identity !== record.layout)
          throw Error(
            'position drift ' +
              name +
              ' ' +
              identity +
              ' vs ' +
              record.layout +
              ' vertices ' +
              position.count +
              ' vs ' +
              record.vertices,
          )
        if (position.count !== record.vertices || position.count > size * size)
          throw Error(
            name +
              ' size ' +
              position.count +
              ' vs ' +
              record.vertices +
              ' panels ' +
              geometry.userData.panels,
          )
        if (swPress.normalized || swPress.count !== record.vertices || swPress.itemSize !== 3)
          throw Error('attributes')
        // Force an upload while this particular material is still unlit.
        read(geometry)
        if (pixels.some(Boolean)) throw Error('surface available before commit')
        const ready = await yard.userData.detail
        if (!ready || yard.userData.stamped !== name) throw Error('surface ' + name)
        read(geometry)
        let diff = 0,
          worst = 0,
          windows = 0
        const a = new T.Vector3(),
          b = new T.Vector3()
        const distance = (i, j) =>
          a.fromBufferAttribute(position, i).distanceTo(b.fromBufferAttribute(position, j)) *
          record.scale
        for (let i = 0; i < swPress.count; i++) {
          const code = swPress.getX(i),
            bits = swPress.getY(i)
          if (
            code !== ((pixels[4 * i] << 8) | pixels[4 * i + 1]) ||
            bits !== ((pixels[4 * i + 2] << 8) | pixels[4 * i + 3])
          )
            diff++
          if (i % 4) continue
          const x = uv.getX(i),
            y = uv.getY(i)
          if (x >= 0) windows++
          if (x >= 0 !== uv.getX(i + 2) >= 0) throw Error('mixed material')
          const width = (distance(i, i + 1) + distance(i + 2, i + 3)) / 2
          const height = (distance(i, i + 3) + distance(i + 1, i + 2)) / 2
          worst = Math.max(
            worst,
            Math.abs((uv.getX(i + 2) - x) * 512 - width),
            Math.abs((uv.getY(i + 2) - y) * 512 - height),
          )
        }
        const maps = [material.normalMap, material.emissiveMap, material.roughnessMap]
        if (
          maps.some(
            (t) =>
              t.image.width !== 2048 ||
              t.image.height !== 2048 ||
              t.colorSpace !== T.NoColorSpace ||
              t.wrapS !== T.RepeatWrapping ||
              t.wrapT !== T.RepeatWrapping,
          )
        )
          throw Error('material maps')
        if (name === 'gate2') {
          const twin = make(tier)
          await twin.userData.detail
          const geo = twin.children[0].children.find(
            (o) => o.material?.isMeshStandardMaterial,
          ).geometry
          reused = swPress.array === geo.attributes.swPress.array && swPress !== geo.attributes.swPress
          twin.traverse((o) => {
            o.geometry?.dispose()
            o.material?.dispose()
          })
        }
        rows.push({
          name,
          diff,
          windows,
          worst,
          slots: geometry.userData.panels,
          points: position.count,
        })
        yard.traverse((o) => {
          o.geometry?.dispose()
          o.material?.dispose()
        })
      }
      const status = gpu.getContext().getError()
      test.dispose()
      rt.dispose()
      gpu.dispose()
      return { rows, reused, status }
    }, manifest)
    const { rows, reused, status } = results
    assert.equal(status, 0)
    assert.ok(reused)
    assert.equal(fetched.filter((n) => n === 'gate2.bin').length, 2)
    for (const row of rows) {
      assert.equal(row.diff, 0, row.name)
      assert.ok(row.worst < 0.0011, row.name + ' UV ' + row.worst)
      assert.equal(row.slots, 336)
      assert.ok(row.windows > 0)
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS', manifest.length, 'styles clear to loaded, GPU match',
      rows.reduce((s, r) => s + r.points, 0),
      'vertices,',
      rows.reduce((s, r) => s + r.windows, 0),
      'inhabited faces, maximum UV error',
      Math.max(...rows.map((r) => r.worst)) * 1000,
      'mm',
    )
  },
  {
    states: [{ Docked: true }],
    prepare: (p) => p.addInitScript(() => performance.setResourceTimingBufferSize(2048)),
  },
)
