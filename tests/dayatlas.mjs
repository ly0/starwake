// A static page exercises the real ES modules against current and
// compatible older HTTP response tags. Also test an unversioned proxy
// and a changed chart using the recompute path. No pilot is created.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { lightmarks, precomputed } from '../web/sunmap.js'
import { stars, galaxy } from '../web/galaxy.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { skyTags } from '../web/dayatlas.js'
assert.equal(precomputed, false)
const universe = readFileSync(new URL('../internal/sim/galaxy.json', import.meta.url))
const current = createHash('sha256').update(universe).digest('hex')
assert.equal(current, skyTags[0])
import { beforeFrontier,beforeFeeders, beforeHubs, beforeCompanions } from '../tools/origin-chart.mjs'
const previous = beforeFeeders(galaxy)
const interim = beforeHubs(galaxy)
const earlier = beforeCompanions(interim)
let measuredOld, measuredPrevious
const original = stars.flatMap((a) => lightmarks(a.id))
const summarize = (marks) =>
  marks.map((e) => [
    e.id,
    e.way,
    e.kind,
    e.type,
    e.site,
    Number(e.fraction.toPrecision(12)),
    e.factor != null ? Number(e.factor.toPrecision(12)) : null,
  ])
const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
)
try {
  for (const [kind, tag, model] of [
    ['new', current, universe],
    ['eight', skyTags[5], JSON.stringify({...galaxy, warpSpeed: galaxy.warpSpeed.slice(0,8)})],
    ['prefrontier',skyTags[4],JSON.stringify(beforeFrontier(galaxy))],
    ['preflight', null, JSON.stringify(previous)],
    ['prior', skyTags[1], JSON.stringify(previous)],
    ['historic', null, JSON.stringify(interim)],
    ['interim', skyTags[2], JSON.stringify(interim)],
    ['old', skyTags[3], JSON.stringify(earlier)],
    ['missing', null, universe],
    ['changed', '0'.repeat(64), null],
  ]) {
    const p = await browser.newPage()
    const changes = structuredClone(earlier)
    if (kind === 'changed') {
      const w = changes.stars[52].ways
      for (const k of [0, 1, 6]) w[19][k] = w[20][k]
    }
    await p.route('**/*', async (route) => {
      const url = new URL(route.request().url())
      const path = url.pathname
      assert.equal(url.host, 'sun.test')
      if (path === '/')
        return route.fulfill({
          contentType: 'text/html',
          body: '<script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script>',
        })
      if (path === '/galaxy.json')
        return route.fulfill({
          contentType: 'application/json',
          headers: tag ? { ETag: 'W/"' + tag + '"' } : {},
          body: model ?? JSON.stringify(changes),
        })
      if (!/^\/(?:[\w-]+|vendor\/three\.(?:core|module))\.js$/.test(path))
        return route.fulfill({ status: 404 })
      return route.fulfill({
        contentType: 'text/javascript',
        body: readFileSync(new URL('../web' + path, import.meta.url)),
      })
    })
    await p.goto('http://sun.test/')
    const got = await p.evaluate(
      async (catalog) => {
        const sky = await import('/sunmap.js')
        const { stars } = await import('/galaxy.js')
        const begin = performance.now()
        sky.indexDaylight()
        const cost = performance.now() - begin
        const { terminators, terminatorSearch } = await import('/terminatorindex.js')
        const start = performance.now()
        const index = terminatorSearch('影界', catalog, 500)
        const elapsed = performance.now() - start
        const exact = terminators(catalog)
        if (exact.length !== index.length) {
          throw Error(`Shadow index has ${index.length} sites, geometry has ${exact.length}`)
        }
        return {
          crossings: index.filter((site) => site.crosses).length,
          ridge: terminatorSearch('#1656 影界', catalog).map((site) => site.way),
          clear: terminatorSearch('#2253 影界', catalog).length,
          sameLabels:
            JSON.stringify(exact.map(({ range, contrast, ...r }) => r)) ===
            JSON.stringify(index.map(({ range, contrast, ...r }) => r)),
          discrepancy: Math.max(
            ...exact.flatMap((a, i) => [
              Math.abs(index[i].range[0] - a.range[0]),
              Math.abs(index[i].range[1] - a.range[1]),
              Math.abs(index[i].contrast - a.contrast),
            ]),
          ),
          count: index.length,
          shadows: elapsed,
          baked: sky.precomputed,
          cost,
          entries: stars.flatMap((a) =>
            sky
              .lightmarks(a.id)
              .map((e) => [
                e.id,
                e.way,
                e.kind,
                e.type,
                e.site,
                Number(e.fraction.toPrecision(12)),
                e.factor != null ? Number(e.factor.toPrecision(12)) : null,
              ]),
          ),
        }
      },
      { sectors: catalog.sectors },
    )
    console.log(kind, 'maximum difference', got.discrepancy)
    assert.ok(got.sameLabels)
    // JS engines can differ in the final bit of a trig function.
    assert.ok(got.discrepancy < 2e-10)
    // Each count is for a different generation of orbital sites. Old
    // charts must still get the same result as a direct envelope scan.
    if (['new', 'eight', 'prefrontier', 'missing'].includes(kind)) {
      assert.equal(got.count, 157)
      assert.equal(got.crossings, 46)
      assert.deepEqual(got.ridge, [12])
      assert.equal(got.clear, 0)
    } else if (kind === 'preflight' || kind === 'prior') {
      assert.equal(got.count, 156)
    } else {
      assert.equal(got.count, 144)
    }
    console.log('yard index', kind, got.count, got.shadows)
    console.log(kind, got.baked, got.entries.length, Math.round(got.cost), 'ms')
    assert.equal(got.baked, ['old', 'interim', 'prior', 'new','eight','prefrontier'].includes(kind))
    if (kind === 'preflight') measuredPrevious = got.entries
    if (kind === 'historic') {
      measuredOld = got.entries
      assert.equal(measuredOld.length, 5202)
    }
    if (kind === 'changed')
      assert.ok(!got.entries.some(([s, i, k]) => s === 52 && i === 19 && k === 'veil'))
    else {
      const expected =
        kind === 'old'
          ? measuredOld.filter((e) => earlier.stars[e[0]].ways[e[1]])
          : kind === 'interim' || kind === 'historic'
            ? measuredOld
            : kind === 'preflight' || kind === 'prior'
              ? measuredPrevious
              : summarize(original)
      assert.equal(got.entries.length, expected.length)
      for (const [i, row] of expected.entries()) {
        const v = got.entries[i]
        assert.deepEqual(v.slice(0, 5), row.slice(0, 5))
        assert.ok(Math.abs(v[5] - row[5]) < 2e-10 && Math.abs(v[6] - row[6]) < 2e-10, row.join(' '))
      }
    }
    await p.close()
  }
} finally {
  await browser.close()
}
console.log('PASS all stationary sky events for four chart releases and the uncached fallback')
