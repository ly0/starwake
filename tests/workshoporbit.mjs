// Exercise the actual workshop, including the camera offset, home command,
// automatic turntable and a pitch change after a manual drag. The inspector
// returns a transparent frame, so read the hull, not the page background.
import { strict as assert } from 'node:assert'
import { resolve, sep } from 'node:path'
import { chromium } from 'playwright'
import { shipModel } from '../web/shipkeys.js'

const here = 'http://yard.invalid'
const web = resolve('web')
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-swiftshader'],
})
const errors = []
try {
  const p = await browser.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await p.route('**/*', (route) => {
    const u = new URL(route.request().url())
    if (u.origin !== here) return route.abort()
    if (u.pathname === '/')
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script><canvas></canvas>',
      })
    if (['/catalog.json', '/galaxy.json', '/territory.json'].includes(u.pathname))
      return route.fulfill({ path: resolve('internal/sim', '.' + u.pathname) })
    const file = resolve(web, '.' + u.pathname)
    assert(file.startsWith(web + sep))
    return route.fulfill({ path: file })
  })
  await p.goto(here + '/')
  const reports = await p.evaluate(
    async (ids) => {
      const { studio } = await import('/inspector.js')
      const canvas = document.querySelector('canvas')
      const view = studio(canvas, { still: true })
      const copy = document.createElement('canvas')
      const ctx = copy.getContext('2d', { willReadFrequently: true })
      const samples = []
      let current
      function bounds(a, clipping = false) {
        view.draw(0, a)
        const { width: w, height: h } = canvas
        ctx.clearRect(0, 0, w, h)
        ctx.drawImage(canvas, 0, 0)
        const pixels = ctx.getImageData(0, 0, w, h).data
        let left = w,
          right = -1,
          top = h,
          bottom = -1,
          count = 0
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            if (pixels[4 * (w * y + x) + 3] < 192) continue
            left = Math.min(left, x)
            right = Math.max(right, x)
            top = Math.min(top, y)
            bottom = Math.max(bottom, y)
            count++
          }
        const rect = [left, top, w - 1 - right, h - 1 - bottom]
        if (count < 100 || (!clipping && Math.min(...rect) < 2))
          throw Error('Clipped workshop ' + [current, w, h, a, count, ...rect])
        return { count, rect }
      }
      try {
        for (const id of ids) {
          current = id
          if (!(await view.select(id))) throw Error('Missing hull ' + id)
          for (const [w, h] of [
            [672, 334],
            [271, 364],
            [446, 210],
          ]) {
            view.resize(w, h)
            copy.width = w
            copy.height = h
            view.home()
            const first = bounds(0.045)
            let frames = 0
            for (const delta of [0, 0.79, -2.06]) {
              view.rotate(0, delta)
              for (let i = 0; i < 12; i++) {
                bounds((i * Math.PI) / 6)
                frames++
              }
            }
            view.home()
            view.dolly(0.697)
            const enlarged = bounds(0.045, true)
            view.home()
            const restored = bounds(0.045)
            samples.push({ id, w, h, frames, first, enlarged, restored })
          }
        }
      } finally {
        view.release()
      }
      return samples
    },
    [
      88,
      89,
      90,
      71,
      80,
      57,
      106,
      109,
      115,
      116,
      117,
      122,
      124,
      125,
      126,
      127,
      ...Array.from({ length: 22 }, (_, i) => 128 + i),
    ].map(shipModel),
  )
  for (const report of reports) {
    assert.deepEqual(report.first.rect, report.restored.rect, JSON.stringify(report))
    assert(report.enlarged.count > 1.1 * report.first.count, JSON.stringify(report))
  }
  assert.deepEqual(errors, [])
  console.log(
    'Workshop orbit PASS',
    reports.length,
    'framesets',
    reports.reduce((n, r) => n + r.frames, 0),
    'rotations plus zoom and reset',
  )
} finally {
  await browser.close()
}
