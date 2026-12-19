// From this release's root, compare the reference to a disposable Chrome session.
// The tests/harness server uses a fresh profile directory and an ephemeral port.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { game } from '../tests/harness.mjs'

const single = process.argv.includes('--portable')
const verify = (name) =>
  execFileSync(process.execPath, ['docs/market-142-' + name + '.mjs', '--check'], { stdio: 'inherit' })
verify('build')
if (single) verify('export')
const pageURL = pathToFileURL(
  resolve(single ? 'output/Starwake-142-market.html' : 'docs/market-142.html'),
).href
const failures = []
const browser = await chromium.launch({ channel: 'chrome', headless: true })
let entries
try {
  const ctx = await browser.newContext({
    offline: true,
    reducedMotion: 'reduce',
    viewport: { width: 1440, height: 960 },
    locale: 'zh-CN',
  })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => failures.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') failures.push(m.text())
  })
  p.on('request', (r) => {
    if (!r.url().startsWith('blob:') && (single ? r.url() !== pageURL : !r.url().startsWith('file:')))
      failures.push(r.url())
  })
  await p.goto(pageURL)
  const { records, flow } = await p.locator('#market-copy').evaluate((node) => JSON.parse(node.textContent))
  entries = new Map(records.map((r) => [r.id, r]))
  assert.equal(entries.size, 245)
  assert.equal(await p.locator('#compareBody tr').count(), 19)
  const picked = []
  while (true) {
    const part = await p.evaluate(async () => {
      const page = []
      for (const btn of document.querySelectorAll('button[data-sku]')) {
        btn.click()
        const img = document.querySelector('#detail img')
        if (img) await img.decode()
        page.push([
          Number(btn.dataset.sku),
          document.querySelector('#detail h3').textContent,
          document.querySelector('#detail .path').textContent,
        ])
      }
      return page
    })
    picked.push(...part)
    if (await p.isDisabled('#next')) break
    assert.ok(part.length && picked.length < 245)
    await p.click('#next')
  }
  assert.deepEqual(
    picked,
    records.map((r) => [r.id, r.label, r.path]),
  )
  for (const [q, n] of [
    ['V-04', 1],
    ['势力', 16],
    ['BPO', 77],
    ['技能书', 21],
    ['none1234', 0],
  ]) {
    await p.fill('#search', q)
    assert.equal(await p.locator('#status').evaluate((e) => parseInt(e.textContent)), n, q)
  }
  await p.click('[data-clear]')
  for (const width of [320, 390, 645, 646, 768, 820, 821, 1024, 1280, 1920]) {
    await p.setViewportSize({ width, height: 840 })
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
  }
  let checked = 0
  for (const label of await p.locator('#category option').allTextContents()) {
    await p.selectOption('#category', { label })
    const length = await p.locator('#condition option').count()
    for (let index = 0; index < length; index++) {
      await p.selectOption('#condition', { index })
      assert.ok((await p.locator('#result a').count()) > 0)
      checked++
    }
  }
  assert.equal(checked, 23)
  for (const [i, step] of Object.values(flow).entries()) {
    await p.selectOption('#minute', { index: i })
    const state = await p.evaluate(async () => {
      const img = document.getElementById('frame')
      img.loading = 'eager'
      await img.decode()
      return [img.naturalWidth, img.naturalHeight, document.querySelector('#receipt .card b').textContent]
    })
    assert.deepEqual(state, [1480, 938, step.credits.toLocaleString('en-US') + ' CR'])
  }
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[download]')])
  assert.ok(readFileSync(await dl.path()).equals(readFileSync('docs/market-142.csv')))
  assert.deepEqual(failures, [])
  console.log('PASS Chrome offline, 245 items, 23 decisions, 15 illustrated steps and exact CSV')
} finally {
  await browser.close()
}

await game(
  async (pilot) => {
    const { p, wait } = await pilot(1440, 920, 0)
    await p.keyboard.press('b')
    await p.click('.paneTabs [data-tab=desk]')
    await p.click('.pq-quick button')
    await wait(() => document.querySelectorAll('.pi-results button.pi-row').length === 245)
    const rows = await p.locator('.pi-results button.pi-row').evaluateAll((nodes) =>
      nodes.map((n) => {
        const { tab, item, parcelKey } = JSON.parse(n.dataset.options)
        const id = tab === 'parcel' ? 2000 + parcelKey : tab === 'parts' ? 1000 + item : item
        return [id, n.querySelector('.pi-name b').textContent, n.querySelector('.pi-retail').textContent]
      }),
    )
    let prices = 0,
      exchange = 0
    for (const [id, label, rate] of rows) {
      const entry = entries.get(id)
      assert.equal(entry?.label, label, String(id))
      if (entry.origin === '势力兑换') {
        assert.equal(rate, '忠诚点兑换')
        assert.match(entry.more, / LP/)
        exchange++
      } else if (entry.cost) {
        assert.equal(rate, entry.cost.toLocaleString('en-US'), label)
        prices++
      }
      assert.ok(entries.delete(id))
    }
    assert.deepEqual([entries.size, prices, exchange], [0, 208, 16])
    console.log('PASS in-game catalogue, 245 matching IDs and names, 208 local prices and 16 loyalty offers')
  },
  { gpu: false, states: [{ Docked: true, Credits: 500000 }] },
)
