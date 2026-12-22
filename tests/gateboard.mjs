// Exercise real terrain addresses, the station material, and deck hand-offs in Chrome.
// Failure injection is scoped to an individual model on this disposable page.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const sites = new Map()
for (const [chart] of await chartworld('terrainProof')) sites.set(chart.terrain, chart)
assert.equal(sites.size, 6)
await game(
  async (pilot) => {
    const { p } = await pilot(1220, 800)
    const results = await p.evaluate(
      async (charts) => {
        const { Crust } = await import('./crust.js')
        const { hallMesh, halls } = await import('./atrium.js')
        const { surveyPort, portMesh } = await import('./rangeport.js')
        const { districts } = await import('./flightcards.js')
        const original = window.fetch
        const attempts = {}
        let current
        const api = CanvasRenderingContext2D.prototype
        const stamp = api.fillText
        let lines = []
        api.fillText = function (...args) {
          if (this.canvas.width === 816 && this.canvas.height === 342) lines.push(args[0])
          return stamp.apply(this, args)
        }
        window.fetch = async function (url, opts) {
          const k = String(url).split('/').at(-1)
          if (!k.endsWith('hall.bin')) return original.call(this, url, opts)
          if (k !== current) throw Error('different terminal requested ' + k)
          const count = (attempts[k] = (attempts[k] || 0) + 1)
          if (k === 'tidehall.bin' && count < 4) return new Response(new Uint8Array(4))
          const r = await original.call(this, url, opts)
          if (k === 'leafhall.bin' && count === 1) return new Response((await r.arrayBuffer()).slice(0, -4))
          return r
        }
        const rows = []
        const check = (yes, why) => {
          if (!yes) throw Error(current + ' ' + why)
        }
        try {
          const yard = await portMesh()
          for (const chart of charts) {
            const c = new Crust(chart)
            current = halls[chart.terrain] + '.bin'
            if (current === 'tidehall.bin') {
              const failed = await Promise.allSettled([hallMesh(c.terrain), hallMesh(c.terrain)])
              check(
                failed.every((v) => v.status === 'rejected') && attempts[current] === 3,
                'damaged pack was cached or requested twice',
              )
            }
            const [parts, other] = await Promise.all([hallMesh(c.terrain), hallMesh(c.terrain)])
            check(parts === other, 'duplicate model')
            const port = surveyPort(c, yard.concat(parts))
            const signal = port.root.getObjectByName('Terminal signal')
            const map = signal.material.map
            const canvas = map.image
            const ctx = canvas.getContext('2d')
            let released = 0
            for (const asset of [map, signal.material, signal.geometry])
              asset.addEventListener('dispose', () => released++)
            let paints = 0
            try {
              for (const [i, site] of chart.sites.entries()) {
                const at = site.at
                const airborne = { at, phase: 'air', skids: 67, height: site.h + 78, surface: { site: i } }
                const cases = [
                  [{ ...airborne, skids: 187 }, '进近引导', [146, 203, 234]],
                  [airborne, '净空确认', [135, 237, 212]],
                  [{ ...airborne, surface: { site: i, block: 'occupied' } }, '暂缓着陆', [255, 193, 119]],
                  [{ ...airborne, phase: 'ground' }, '已停靠', [152, 206, 248]],
                  [
                    { ...airborne, surface: {}, traffic: [{ phase: 'ground', at }] },
                    '暂缓着陆',
                    [255, 193, 119],
                  ],
                  [{ ...airborne, risk: true }, '进近引导', [146, 203, 234]],
                  [{ ...airborne, phase: 'settle' }, '净空确认', [135, 237, 212]],
                ]
                const first = cases[0][0]
                await port.prime(first)
                for (const [state, label, ink] of cases) {
                  lines = []
                  const before = map.version
                  const draw = () => port.update(at, state.height, 61, state, false)
                  draw()
                  check(port.root.visible && signal.parent.position.y === site.h, 'wrong platform')
                  draw()
                  const id = ['A-01', 'B-02', 'C-03'][i]
                  const expected = [id, districts[chart.terrain][i], label, Math.round(site.h) + ' m']
                  check(
                    JSON.stringify(lines) === JSON.stringify(expected),
                    'text ' + lines + ' wanted ' + expected,
                  )
                  check(map.version === before + 1, 'board redrawn without a transition')
                  const rgb = ctx.getImageData(5, 12, 1, 1).data
                  check(
                    ink.every((v, j) => v === rgb[j]),
                    'wrong signal colour',
                  )
                  paints++
                }
              }
            } finally {
              port.dispose()
            }
            check(canvas.width === 0 && canvas.height === 0 && released === 3, 'resources not released')
            rows.push([current, attempts[current], paints])
          }
          return rows
        } finally {
          api.fillText = stamp
          window.fetch = original
        }
      },
      [...sites.values()],
    )
    console.log(results)
    assert.equal(results.length, 6)
    for (const [key, attempts, paints] of results) {
      assert.equal(attempts, key === 'tidehall.bin' ? 4 : key === 'leafhall.bin' ? 2 : 1)
      assert.equal(paints, 21)
    }
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER },
)
