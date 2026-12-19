// npm's browser dependency launches a temporary Chrome profile. No live
// game URL is opened. All inspected pages must also work completely offline.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'
const base = new URL('../../', import.meta.url)
const read = (f) => readFileSync(new URL(f, base))
const book = JSON.parse(read('internal/sim/territory.json'))
const orig = JSON.parse(read('internal/sim/enrollment.json'))
const csv = read('docs/field-145.csv').toString()
const { articles, recipes } = book
const spec = new Map(recipes.map((v) => [v.item, v]))
const position = (id) => articles[id - 5000].stats.level
const sheet = (id, qty, store) => {
  // Independent topological walk by processing tier. Use integer batches,
  // including the direct P1 ingredients of advanced P4 recipes.
  const totals = { [id]: qty },
    plan = []
  for (let l = 4; l >= 0; l--) {
    for (const [k, target] of Object.entries(totals)) {
      const key = Number(k)
      if (position(key) !== l) continue
      const formula = spec.get(key)
      const available = key === id ? 0 : Math.min(target, store[k] || 0)
      const lack = target - available
      const steps = formula ? Math.trunc((lack + formula.units - 1) / formula.units) : 0
      const extra = formula ? steps * formula.units - lack : 0
      if (steps)
        for (const [child, units] of formula.need) {
          assert(position(child) < l)
          totals[child] = (totals[child] || 0) + units * steps
        }
      plan.push({
        id: key,
        target,
        available,
        lack,
        steps,
        level: l,
        seconds: steps * (formula?.seconds || 0),
        extra,
      })
    }
  }
  return plan.sort((a, b) => b.id - a.id)
}
const testCases = []
for (const r of recipes) {
  for (const qty of [1, r.units, r.units + 1, 99, 1000000]) {
    for (const high of [0, 1, 2]) {
      const store = Object.fromEntries(
        sheet(r.item, qty, {}).map((v) => [
          v.id,
          high === 2 ? v.target : high ? Math.trunc(v.target * 0.36) : 0,
        ]),
      )
      testCases.push({ id: r.item, qty, store, target: sheet(r.item, qty, store) })
    }
  }
}
const b = await chromium.launch({ channel: 'chrome', headless: true })
try {
  for (const [name, portable] of [
    ['docs/field-145.html', false],
    ['output/Starwake-145-field.html', true],
  ]) {
    const context = await b.newContext({
      offline: true,
      viewport: { width: 1440, height: 950 },
      acceptDownloads: true,
    })
    const p = await context.newPage()
    const faults = []
    p.on('pageerror', (e) => faults.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') faults.push(m.text().slice(0, 240))
    })
    p.on('request', (r) => {
      const u = r.url()
      if (/^https?:/.test(u) || (portable && u.startsWith('file:') && !u.includes('Starwake-145-field.html')))
        faults.push(u.slice(0, 180))
    })
    p.setDefaultTimeout(9000)
    await p.goto(new URL(name, base).href)
    assert.deepEqual(faults, [])
    const self = await p.evaluate(() => [
      data.tag,
      records.length,
      recipes.length,
      cultures.map((c) => c.ranks),
      !!csv,
      outer.total,
    ])
    assert.deepEqual(self, ['0.145.0', 2585, 68, orig.cultures.map((c) => c.ranks), portable, 2599])
    const entry = await p.evaluate(() => records.map((v) => [v.id, v.label, v.cost]))
    for (const a of articles) {
      const [key, label, price] = entry[245 + a.id - 5000]
      assert.deepEqual([key, label, price], [a.id, a.name, a.field && a.role !== 'blue' ? 0 : a.price])
    }
    assert.equal(csv.split('\r\n').length, entry.length + 2)
    const csvLines = csv.split('\r\n').slice(1, -1)
    for (const [i, [key, label]] of entry.entries())
      assert(csvLines[i].startsWith('"' + key + '","' + label.replaceAll('"', '""') + '",'))
    const broken = await p.evaluate(async () => {
      const issues = []
      const allPics = [
        ...new Set([
          ...Object.values(pictures),
          ...records.map((r) => r.asset).filter((x) => x.includes('/')),
          ...cultures.map((c) => c.image),
        ]),
      ]
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          while (allPics.length) {
            const path = allPics.pop()
            const el = new Image()
            try {
              el.src = url(path)
              await el.decode()
              if (!el.naturalWidth) issues.push(path)
            } catch {
              issues.push(path)
            }
          }
        }),
      )
      return issues
    })
    assert.deepEqual(broken, [])
    for (let i = 0; i < testCases.length; i += 100) {
      const group = testCases.slice(i, i + 100)
      const result = await p.evaluate(
        (args) => args.map(({ id, qty, store }) => plantPlan(book, id, qty, store)),
        group.map(({ id, qty, store }) => ({ id, qty, store })),
      )
      for (let k = 0; k < result.length; k++) assert.deepEqual(result[k], group[k].target)
    }
    console.log(name, 'Images, catalogue, origins and', testCases.length, 'independent recipe plans passed')

    // No image requests are caused by parsing an inert HTML template.
    const sweep = await p.evaluate(() => {
      const warnings = []
      const tmp = document.createElement('template')
      const visit = (key, str) => {
        tmp.innerHTML = str
        const body = tmp.content.textContent
        if (/undefined|\bNaN\b|\[object |未收录/.test(body)) warnings.push([key, body.slice(0, 90)])
        for (const tag of tmp.content.querySelectorAll('a[href^="#"]')) {
          const [type, sub] = tag.hash.slice(1).split('/')
          if (type === 'item' && (!at(sub) || at(sub).id !== Number(sub))) warnings.push([key, tag.hash])
          if (type === 'guide' && !chapter(sub)) warnings.push([key, tag.hash])
          if (type === 'planet' && sub && !turns.has(Number(sub))) warnings.push([key, tag.hash])
        }
        for (const el of tmp.content.querySelectorAll('[data-show]'))
          if (!data.flights[el.dataset.show]) warnings.push(key)
      }
      for (const r of records) {
        visit(r.id, itemView(String(r.id)))
        if (tmp.content.querySelector('h1')?.textContent !== r.label) warnings.push(r.id)
      }
      for (const r of routes) visit(r.key, guide(r.key))
      for (let i = 1; i <= 4; i++) visit('origin' + i, originPage(i))
      for (let i = 1; i <= 9; i++) visit('yard' + i, encyclopedia(['outer', 'yard', i]))
      for (const [c, i, m] of outer.sun) visit('sky' + i, encyclopedia(['outer', i, c, m]))
      visit('places', encyclopedia(['outer', 'views']))
      return warnings.slice(0, 30)
    })
    assert.deepEqual(sweep, [])
    const show = async (path) => {
      await p.evaluate((v) => {
        location.hash = v
      }, path)
      await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    }
    const arrived = async (path) => {
      await p.waitForFunction((v) => location.hash === '#' + v, path)
      await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    }
    const widths = portable ? [390, 960, 1440] : [320, 375, 425, 636, 721, 800, 940, 1024, 1196, 1440]
    const paths = [
      'home',
      'guide/holes',
      'guide/first',
      'outer',
      'outer/yard/6',
      'origins/4',
      'items',
      'item/7336',
      'item/6844',
      'planet/7016',
      'ref',
    ]
    const longID = entry.slice().sort((a, b) => b[1].length - a[1].length)[0][0]
    paths.push('item/' + longID)
    for (const width of widths) {
      await p.setViewportSize({ width, height: 870 })
      for (const path of paths) {
        await show(path)
        const overlaps = await p.evaluate(() => {
          const root = document.documentElement
          const clipped = all(
            'main h1,main h2,main button,main .price,.planLine span,.specs dd,.rankGrid b,.sectionHead',
          )
            .filter((t) => t.offsetWidth && t.scrollWidth > t.clientWidth + 2)
            .map((n) => n.innerText.slice(0, 65))
          if (root.scrollWidth > innerWidth) clipped.unshift('page ' + root.scrollWidth)
          return clipped.slice(0, 10)
        })
        assert.deepEqual(overlaps, [], width + ' ' + path + ' ' + overlaps.join('/'))
      }
    }
    console.log('Verified', widths.length * paths.length, 'layout views')
    await show('home')
    await p.getByRole('link', { name: '第一次进洞', exact: true }).click()
    await p.locator('.guideLead h1').waitFor()
    assert.equal(await p.locator('h1').innerText(), '第一次远航')
    await p.locator('.frame').first().click()
    await p.locator('#viewer[open] img').waitFor()
    await p.locator('#viewer [data-action=zoom]').click()
    assert.equal(await p.locator('.light.actual').count(), 1)
    await p.keyboard.press('Escape')
    await p.keyboard.press('/')
    await p.locator('#globalQ').fill('7336')
    await p.keyboard.press('Enter')
    await arrived('item/7336')
    assert.equal(await p.locator('h1').innerText(), articles[2336].name)
    await p.locator('a[href="#item/6873"]').first().click()
    await arrived('item/6873')
    await show('item/6844')
    await p.locator('#usageFilter').fill('不存在的商品')
    assert(await p.locator('#noCourse').isVisible())
    await p.locator('#usageFilter').fill('植入体')
    assert((await p.locator('.usage details[open] a:visible').count()) > 0)
    await show('items')
    await p.locator('[data-cat=深空勘探]').click()
    assert.equal(await p.locator('.listing span').first().innerText(), '115 种商品')
    await p.locator('[aria-label=最末页]').first().click()
    await p.locator('a.stock[href="#item/7339"]').click()
    await p.locator('h1').filter({ hasText: '深针打捞器' }).waitFor()
    await p.locator('.rowPath a').first().click()
    await p.locator('[aria-label=最末页]').first().waitFor()
    assert(await p.locator('[aria-label=最末页]').first().isDisabled())
    await p.locator('[data-action=reset]').click()
    await p.locator('#channel').selectOption('field')
    assert.equal(await p.locator('.listing span').first().innerText(), '303 种商品')
    await p.locator('#channel').selectOption('offer')
    assert.equal(await p.locator('a.stock').count(), 5)
    await p.locator('#productQuery').fill('7335')
    assert.equal(await p.locator('a.stock').count(), 1)
    const save = async (key) => {
      const action = p.waitForEvent('download')
      await p.locator('[data-action=' + key + ']').click()
      const dl = await action
      const text = readFileSync(await dl.path()).toString()
      await dl.delete()
      return text
    }
    assert.equal(await save('csv'), csv)
    await show('planet/7016')
    await p.locator('#quantity').fill('17')
    await p.locator('input[data-stock="6992"]').fill('102')
    assert.deepEqual(await p.evaluate(() => selectedPlan()), sheet(7016, 17, { 6992: 102 }))
    const exported = await save('bill')
    assert.equal(exported.split('\r\n').length, 2 + sheet(7016, 17, { 6992: 102 }).length)
    await p.locator('[data-action=empty]').click()
    await p.locator('#goal').selectOption('6949')
    await arrived('planet/6949')
    assert.deepEqual(await p.evaluate(() => selectedPlan()), sheet(6949, 17, {}))
    await show('outer/4')
    await p.locator('#skyPower').selectOption('outer/4/4/100')
    await arrived('outer/4/4/100')
    assert.match(await p.locator('.terrace .specs').innerText(), /\+100%/)
    assert.deepEqual(faults, [])
    console.log(
      'PASS',
      name,
      'all detail links, navigation, stock edits, search, CSV, and independent offline tests',
    )
    await context.close()
  }
} finally {
  await b.close()
}
