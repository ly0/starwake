// Run with node tests/routes.mjs. Add --browser to also exercise a narrow and
// full-sized dialog using the local Chrome installation and Playwright.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { route, searchSectors, sector } from '../web/routes.js'

import { groups, stars, gateType, gateKey, gateWay, regions } from '../web/galaxy.js'
import { diagram } from '../web/schematic.js'
import { via, lookup, courseReport } from '../web/graph.js'
assert.equal(sector(0).name, '曙光星系')
assert.equal(sector(0).security, 0.9)
assert.equal(sector(4095).name, '永夜尖塔')
assert.equal(sector(4095).security, 0.4)
assert.deepEqual(route(0, 0), [])
assert.equal(route(0, 1, true), null)
assert.deepEqual(route(1, 0, true), [0])
assert.deepEqual(route(0, 2), [1, 2])
assert.equal(route(0, 2, true).length, 6)
const plan = via(0, [16, 2], false, new Set([1]))
assert.ok(plan[0] === 16 && !plan.includes(1) && plan.at(-1) === 2)
assert.ok(courseReport(0, 0, plan).warps > 0)
assert.equal(via(0, [2], true, new Set(stars[0].links)), null)
assert.equal(lookup('风筝座')[0].kind, 'group')
assert.equal(lookup('曙光环区')[0].kind, 'region')
assert.equal(lookup('烬海')[0].id, 64)
assert.equal(regions.length, 16)
assert.equal(groups.length, 448)
for (const bad of [-1, 4096, NaN, null, '42', undefined, 0.5]) {
  assert.equal(route(bad, 0), null)
  assert.equal(route(0, bad), null)
}
for (const [term, id] of [
  ['曙光', 0],
  ['双影256', 4095],
  ['# 012', 12],
  ['＃５２０', 520],
  ['紫衍-001', 1],
]) {
  assert.equal(searchSectors(term)[0].id, id)
}
for (const value of ['', '-1', '#4096', '<script>', '1e2'])
  assert.deepEqual(searchSectors(value), [])
assert.equal(searchSectors('珊潮').length, 256)

// Cross-check rendered exits against the compiled star table. Every
// schematic must carry each internal and outbound link exactly once.
const atlas = JSON.parse(await readFile(new URL('../internal/sim/galaxy.json', import.meta.url)))
const exits = (id) => atlas.stars[id].links
let count = 0,
  pairs = 0
const token = (a, b) => [Math.min(a, b), Math.max(a, b)].join('-')
for (const group of groups) {
  const expected = new Set(),
    members = new Set(group.members)
  for (const id of group.members) {
    const neighbors = exits(id),
      keys = new Set()
    for (const dest of neighbors) {
      count++
      assert.ok(exits(dest).includes(id))
      assert.deepEqual(route(id, dest), [dest])
      assert.equal(stars[id].ways[gateWay(id, dest)][5], 0)
      assert.ok(gateWay(id, dest) >= 5 + stars[id].bodies.length)
      keys.add(gateKey(id, dest))
      expected.add(token(id, dest))
    }
    assert.equal(keys.size, neighbors.length)
  }
  const mapped = diagram(group)
  const positions = new Set(mapped.nodes.map((p) => p.x + ',' + p.y))
  assert.equal(positions.size, mapped.nodes.length)
  assert.equal(mapped.links.length, expected.size)
  for (const [a, b, t] of mapped.links) {
    assert.ok(expected.delete(token(a.id, b.id)))
    assert.ok(members.has(a.id) || members.has(b.id))
    assert.equal(t, gateType(stars[a.id], stars[b.id]))
    pairs++
  }
  assert.equal(expected.size, 0)
}
console.log(
  'Verified',
  count,
  'directed physical gates and',
  pairs,
  'displayed links across all',
  groups.length,
  'constellation diagrams.',
)
// Verify all destinations from home, both unrestricted and strict high-sec.
for (const safe of [false, true]) {
  const distances = [0],
    queue = [0]
  for (const id of queue) {
    for (const next of exits(id)) {
      if (distances[next] != null || (safe && sector(next).security < 0.5)) continue
      distances[next] = distances[id] + 1
      queue.push(next)
    }
  }
  for (let to = 0; to < 4096; to++) {
    const path = route(0, to, safe)
    if (distances[to] == null) {
      assert.equal(path, null)
      continue
    }
    assert.equal(path.length, distances[to])
    let prev = 0
    for (const id of path) {
      assert.ok(exits(prev).includes(id))
      if (safe) assert.ok(sector(id).security >= 0.5)
      prev = id
    }
    assert.equal(prev, to)
  }
}
console.log('Routes verified for 8,192 home-to-destination cases.')

if (process.argv.includes('--browser')) {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
  )
  try {
    for (const width of [1280, 360]) {
      const page = await browser.newPage({ viewport: { width, height: 800 } })
      const errors = []
      page.on('pageerror', (err) => errors.push(err.message))
      const html =
        '<!DOCTYPE html><meta charset="utf-8"><link rel="stylesheet" href="/cockpit.css"><link rel="stylesheet" href="/panels.css"><link rel="stylesheet" href="/routes.css"><link rel="stylesheet" href="/orbits.css"><link rel="stylesheet" href="/atlasboard.css">' +
        '<script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script>' +
        '<dialog id="dialog" data-page="map"><div id="content"><div id="planner"></div></div></dialog><script type="module">' +
        'import {mountPlanner} from "/routes.js";document.querySelector("dialog").showModal();' +
        'mountPlanner(document.querySelector("#planner"),0,ids=>window.testRoute=ids);</script>'
      await page.route('**/*', async (req) => {
        const path = new URL(req.request().url()).pathname
        if (path === '/') return req.fulfill({ contentType: 'text/html', body: html })
        if (path === '/galaxy.json')
          return req.fulfill({ contentType: 'application/json', body: JSON.stringify(atlas) })
        const mime = { css: 'text/css', js: 'text/javascript', webp: 'image/webp' }
        // Load the actual planner module graph, including the orbital
        // renderer it shares with the game. Only serve local web assets.
        const local = /^\/(?:[\w-]+\.(?:css|js)|vendor\/three\.(?:core|module)\.js|media\/(?:plan\/)?[\w-]+\.webp)$/
        if (new URL(req.request().url()).origin !== 'http://planner.test' || !local.test(path))
          return req.abort()
        return req.fulfill({
          contentType: mime[path.split('.').pop()],
          body: await readFile(new URL('../web' + path, import.meta.url)),
        })
      })
      await page.goto('http://planner.test/')
      const search = page.locator('.route-find input'),
        launch = page.locator('.route-summary .btn')
      await search.waitFor({ timeout: 5000 }).catch((err) => {
        assert.deepEqual(errors, [])
        throw err
      })
      assert.ok(await launch.isDisabled())
      await search.fill('#2')
      await search.press('Enter')
      assert.match(await page.locator('.route-info').innerText(), /2 跳.*1 处低安/)
      await page.check('.route-toolbar input[type=checkbox]')
      assert.match(await page.locator('.route-info').innerText(), /6 跳.*全程高安/)
      await launch.click()
      assert.deepEqual(await page.evaluate(() => window.testRoute), route(0, 2, true))
      await search.fill('双影256')
      await search.press('Enter')
      assert.ok(await launch.isDisabled())
      await page.uncheck('.route-toolbar input[type=checkbox]')
      await launch.click()
      assert.deepEqual(await page.evaluate(() => window.testRoute), route(0, 4095))
      await search.fill('珊潮')
      await search.press('ArrowDown') // regional match precedes legacy survey codes
      await search.press('ArrowDown')
      await search.press('Enter')
      assert.match(
        await page.locator('.route-summary strong').innerText(),
        new RegExp(sector(19).name),
      )
      await page.locator('[data-nav=here]').click()
      await search.fill('#0')
      await search.press('Enter')
      await page.locator('[data-nav=scope][data-id=diagram]').click()
      await page.waitForFunction(() =>
        document.querySelector('.galactic-scale').textContent.includes('示意图'),
      )
      const canvas = page.locator('.route-sky canvas'),
        rect = await canvas.boundingBox()
      const scale = Math.max(0.64, Math.min((rect.width - 32) / 972, (rect.height - 84) / 543))
      const point = diagram(groups[0]).nodes.find((p) => p.id === 16)
      await canvas.click({
        position: { x: rect.width / 2 + point.x * scale, y: rect.height / 2 + point.y * scale },
      })
      await launch.click()
      assert.deepEqual(await page.evaluate(() => window.testRoute), [16])
      assert.equal(await page.locator('ol li').count(), 1)
      await page.locator('[data-nav=via][data-id="16"]').click()
      await search.fill('#2')
      await search.press('Enter')
      await page.locator('[data-nav=avoid][data-id="1"]').first().click()
      await launch.click()
      const withStop = await page.evaluate(() => window.testRoute)
      assert.deepEqual(withStop, plan)
      await page.locator('[data-nav=orient]').click()
      await page.locator('[data-nav=all]').click()
      await page.locator('[data-nav=zoom]').first().click()
      await page.locator('.route-controls select').selectOption('activity')
      await search.fill('风筝座')
      await search.press('Enter')
      assert.equal(
        await page.locator('.route-scroll .route-node').count(),
        groups[0].members.length,
      )
      await search.fill('曙光环区')
      await search.press('Enter')
      assert.equal(
        await page.locator('.route-scroll .route-node').count(),
        regions[0].groups.length,
      )
      assert.ok(await page.locator('#content').evaluate((el) => el.scrollWidth <= el.clientWidth))
      assert.deepEqual(errors, [])
      await page.close()
      console.log('Planner interactions passed at ' + width + ' px.')
    }
  } finally {
    await browser.close()
  }
}
