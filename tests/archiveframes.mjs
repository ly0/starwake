// After building the library, compare GPU renders of every model with its
// local counterpart. The two loaders read different assets on different
// origins, using identical viewports and the viewer's reduced motion mode.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve, sep } from 'node:path'
import { chromium } from 'playwright'
const sharp = createRequire(new URL('../site/package.json', import.meta.url))('sharp')
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-swiftshader'],
})
const errors = []
let exact = 0,
  count = 0,
  top = 0
const seen = [new Set(), new Set()]
async function reader(library) {
  const root = resolve(library ? '_site' : '.')
  const base = 'http://' + (library ? 'book.invalid/starwake' : 'stock.invalid')
  const p = await browser.newPage({
    reducedMotion: 'reduce',
    viewport: { width: 1424, height: 900 },
    serviceWorkers: 'block',
  })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('websocket', () => errors.push('unexpected game connection'))
  await p.route('**/*', async (r) => {
    const url = r.request().url()
    if (!url.startsWith(base + '/')) {
      errors.push('external request')
      return r.abort()
    }
    const key = decodeURIComponent(url.slice(base.length + 1).split('?')[0])
    const file = resolve(root, key)
    assert(file.startsWith(root + sep))
    if (/\.(?:swh|swd|bin)$/.test(key)) {
      assert(library ? !key.endsWith('.bin') : key.endsWith('.bin'))
      seen[+library].add(key)
    }
    await r.fulfill({ path: file })
  })
  return async (entry, tag, selector, check, expected) => {
    await p.goto(base + '/' + entry + '#' + tag)
    await p.waitForFunction(check, expected, { timeout: 45000 })
    await p.evaluate(async () => {
      await document.fonts.ready
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok())))
    })
    // The fleet canvas is transparent. Isolate it from the browser's
    // dithered CSS gradients and the separate labels underneath.
    return p
      .locator(selector)
      .screenshot({
        animations: 'disabled',
        timeout: 15000,
        style: selector === '#layer' ? '#layer {background-color:#081623!important}' : undefined,
      })
  }
}
try {
  const pages = await Promise.all([reader(false), reader(true)])
  async function compare(tag, ...args) {
    const [stock, archived] = await Promise.all(pages.map((go) => go(...args)))
    count++
    if (stock.equals(archived)) {
      exact++
      return
    }
    const [a, b] = await Promise.all(
      [stock, archived].map((buf) =>
        sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true }),
      ),
    )
    assert.deepEqual(a.info, b.info, tag)
    let diff = 0,
      large = 0
    for (let i = 0; i < a.data.length; i++) {
      const d = Math.abs(a.data[i] - b.data[i])
      diff += d
      if (d > 16) large++
    }
    const mean = diff / a.data.length,
      tail = large / a.data.length
    top = Math.max(mean, top)
    // Allow sparse rounding differences between independent GPU contexts.
    if (mean >= 0.02 || tail >= 0.0005) errors.push([tag, mean, tail])
  }
  for (let id = 5332; id <= 5345; id++) {
    await compare(
      String(id),
      'docs/berth-197.html',
      id + '/orbit',
      '#view',
      (id) => {
        const q = document.querySelector('#view')
        return q && !q.hidden && +q.dataset.model === id && !!q.dataset.parts
      },
      id,
    )
  }
  console.log('buildings', count, exact, top, errors)
  const { ships } = JSON.parse(await readFile('web/flightline.json'))
  for (const line of new Set(ships.map((s) => s.line))) {
    await compare(
      line,
      'web/flightline.html',
      line + '/side/1/0',
      '#layer',
      (line) => {
        const tiles = [...document.querySelectorAll('.spinfield')]
        return (
          document.body.dataset.ready === 'yes' &&
          document.querySelector('#prefix')?.textContent === line &&
          tiles.length > 0 &&
          tiles.every((e) => +e.dataset.metres > 0)
        )
      },
      line,
    )
  }
  console.log('with ships', count, exact, top, errors)
  const devices = JSON.parse(await readFile('web/fieldbook.json'))
  const family = (x) => x.family || x.role
  for (const f of new Set(devices.map(family))) {
    const peers = devices.filter((x) => family(x) === f)
    await compare(
      f,
      'web/fieldbook.html',
      peers[0].id + '/compare/side',
      '#canvas',
      (ids) => document.querySelector('#canvas')?.dataset.rendered === ids,
      peers.map((x) => x.id).join(','),
    )
  }
  console.log(
    'all scenes',
    count,
    exact,
    top,
    seen.map((set) => set.size),
    errors,
  )
  for (const packets of seen) assert.equal(packets.size, ships.length + devices.length + 14)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
