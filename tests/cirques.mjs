// Cross-check both consumers of the same survey before exercising the
// actual compressed array upload and a resolution switch in Chrome.
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { orbitalAddress } from '../web/reach.js'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { reliefField } from '../web/cirques.js'

const dem = await readFile(new URL('../internal/sim/cirques.bin', import.meta.url))
assert.equal(reliefField.length, 768 ** 2)
assert.equal(dem.length, reliefField.length * 2)
for (let j = 0; j < reliefField.length; j++) assert.equal(reliefField[j], dem.readInt16LE(2 * j))
const maps = await readFile(new URL('../web/media/descent/bedrock.bin', import.meta.url))
assert.equal(
  createHash('sha256').update(maps).digest('hex'),
  '05b5c0f4d17f5a1e3a56637c0fe6df113582b66f77f4145df2c49b8cbf992d0c',
)
const sheeting = await readFile(new URL('../web/media/descent/sheeting.bin', import.meta.url))
const { chart, routes } = await chartworld('cameraProof')
assert.equal(chart.terrain, 7)
const samples = [routes[60][11], routes[43][17], routes[43][32]]
await game(
  async (pilot) => {
    const { p } = await pilot(1440, 900, 0)
    assert.deepEqual(
      await p.evaluate(() =>
        performance
          .getEntriesByType('resource')
          .map((r) => new URL(r.name).pathname)
          .filter(
            (s) => s.endsWith('/cirques.js') || s.endsWith('/bedrock.bin') || s.endsWith('/sheeting.bin'),
          ),
      ),
      [],
    )
    const info = await p.evaluate(
      async ({ chart, samples }) => {
        const { landscape } = await import('./landscape.js')
        const { materialLevels, bindBedrock } = await import('./bedrock.js')
        const { basis } = await import('./crust.js')
        const canvas = document.createElement('canvas')
        const uploads = []
        const ext = WebGL2RenderingContext.prototype
        const upload = ext.compressedTexSubImage3D
        ext.compressedTexSubImage3D = function (...args) {
          if (args[0] === this.TEXTURE_2D_ARRAY && args[7] === 5)
            uploads.push([args[1], args[5], args[6], args[8], args[9].byteLength])
          return upload.apply(this, args)
        }
        let view
        try {
          const bad = []
          for (const value of [new ArrayBuffer(7), new ArrayBuffer(11185032)]) {
            try {
              materialLevels(value)
              bad.push('unchecked input')
            } catch {}
          }
          if (bindBedrock({ extensions: { has: () => false } }, [])) bad.push('unsupported format')
          const heights = []
          view = await landscape(canvas, chart, undefined, 'auto')
          const gl = view.gl.getContext()
          view.resize(1440, 900, 2)
          const expected = view.minerals()
          await view.prepare(samples[0], 'max')
          if (!view.groundReady() || !view.terrainStatus().origin) bad.push('missing first field')
          for (let i = 0; i < 360 && view.lightStatus() === 'warming'; i++)
            await new Promise(requestAnimationFrame)
          for (const [i, quality] of ['auto', 'high', 'compat', 'high', 'auto'].entries()) {
            const state = samples[i % 3]
            view.reset()
            view.render(state, 190 + i * 2, { cut: true, quality, force: true })
            const level = view.c.level(state.at)
            if (!Number.isFinite(level) || !basis(state.at).u.every(Number.isFinite))
              bad.push('invalid level')
            const status = view.lightStatus()
            const plate = document.querySelector('.da-uplight:not([hidden])')
            if (plate && (plate.width !== canvas.width || plate.height !== canvas.height))
              bad.push('unaligned depth')
            if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) bad.push('lost context')
            heights.push([quality, view.minerals(), canvas.width, canvas.height, status])
            await new Promise(requestAnimationFrame)
          }
          return { uploads, heights, expected, bad }
        } finally {
          view?.dispose()
          ext.compressedTexSubImage3D = upload
        }
      },
      { chart, samples },
    )
    assert.deepEqual(info.bad, [])
    if (process.argv.includes('--require-device')) {
      assert.equal(info.expected, 'standard')
      assert.equal(info.heights[1][4], 'high')
    }
    if (info.expected !== 'basic') {
      assert.equal(new Set(info.uploads.map((r) => r[3])).size, 2)
      assert.equal(info.uploads.length, 22)
      assert.equal(
        info.uploads.reduce((sum, r) => sum + r[4], 0),
        maps.byteLength + sheeting.byteLength - 16,
      )
      for (const [level, x, y, , size] of info.uploads) {
        assert.equal(x, 1024 >> level)
        assert.equal(x, y)
        assert.equal(size, 80 * Math.ceil(x / 4) ** 2)
      }
    }
    for (const [q, texture, w, h] of info.heights) {
      const ratio = q === 'high' ? 2 : Math.sqrt((q === 'auto' ? 3840000 : 2700000) / (1440 * 900))
      assert.equal(w, Math.floor(1440 * ratio))
      assert.equal(h, Math.floor(900 * ratio))
      if (info.expected !== 'basic') assert.equal(texture, q === 'high' ? 'fine' : 'standard')
    }
    console.log('Relief and mineral maps', {
      posts: reliefField.length,
      uploads: info.uploads.length,
      heights: info.heights,
    })
  },
  {
    states: [{ Sector: 1, Orbit: orbitalAddress(0, 10), X: 1, Y: 0, Z: 0 }],
    serverBinary: process.env.SW_SYSTEM_SERVER,
  },
)
