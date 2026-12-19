// Keep the flight request tied to the pictured hull when the same
// orbit appears in a different menu or the map is resized.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { approachBand } from '../web/fortlanding.js'

const flat = process.argv.includes('--flat')
const drive = { mass: 80e6, inertia: 0.7, cruise: 60 }
const band = approachBand(30, drive)
assert.deepEqual(band, { low: 27.5, high: 32.5, exit: 30, coast: 1.68, near: false })
assert.equal(approachBand(14, drive).near, true)
assert.equal(approachBand(15, drive).near, false)
assert.equal(approachBand(10, { ...drive, cruise: 2500 }).exit, 100)
assert.deepEqual(approachBand(100), { low: 97.5, high: 102.5, exit: 0, coast: 0, near: false })

const fixture = await chartworld('citadelmenu')
await game(async (pilot, errors) => {
  const u = await pilot(1440, 900, 0)
  const { p, click, wait, snapshot } = u
  const right = sel => p.locator(sel).first().click({ button: 'right', timeout: 9000 })
  const pane = '#approach-plan[open][data-kind=citadel]'
  await wait(() => messages.self.docked && messages.brief.citadels?.some(c => c.name === '鹭岛'))
  const sites = await p.evaluate(() => messages.brief.citadels)
  const site = sites.find(c => c.name === '鹭岛')
  const other = sites.find(c => c.name === '小港')
  assert(site.rimM === 150000 && site.variant > 0 && other.variant !== site.variant)
  const row = s => '#rows [data-hop="citadel-' + s.id + '"]'
  const on = async s => {
    await wait(([pane, id, solid]) => {
      const el = document.querySelector(pane), model = el?.querySelector('.mo-model')
      return +el?.dataset.site === id && model && (solid ? model.dataset.mode === 'solid' : model.querySelector('img')?.naturalWidth > 0)
    }, [pane, s.id, !flat])
    const el = p.locator(pane)
    assert.equal(await el.locator('.mo-model').getAttribute('data-mode'), flat ? 'plate' : 'solid')
    assert.equal(await el.locator('.mo-model img').getAttribute('src'), '/art/mill/' + s.variant + '.webp')
    assert((await el.innerText()).includes(s.name))
    assert((await el.innerText()).includes('半径 ' + s.rimM / 1000 + ' km'))
    assert.equal(await el.locator('input').inputValue(), '30')
    assert.equal(await el.locator('[data-envelope]').innerText(), '27.5 – 32.5 km')
    assert.equal(await el.locator('[data-begin]').innerText(), '仅折航 · 30 km')
    assert.equal(await p.evaluate(() => !!messages.self.inbound), false)
  }
  const dismiss = async () => {
    await p.keyboard.press('Escape')
    await p.locator(pane).waitFor({state:'detached', timeout: 5000})
    assert.equal(await p.locator('#approach-plan canvas').count(), 0)
    assert.equal(await p.evaluate(() => !!messages.self.inbound), false)
  }

  await p.keyboard.press('d')
  await wait(() => !messages.self.docked && document.querySelector('#rows [data-hop^=citadel-]'))
  await click(row(site))
  const hint = action => p.locator('#commands [data-flyto=' + action + ']').getAttribute('title')
  assert((await hint('depart')).includes('立即入港'))
  assert((await hint('warp')).includes('不申请停靠'))
  await click('#subject [data-flyto=citadelPlot]')
  await on(site)
  if (!flat) {
    const box = await p.locator(pane+' .mo-model canvas').boundingBox()
    const x = box.x + box.width / 2, y = box.y + box.height / 2
    await p.mouse.move(x, y)
    await p.mouse.down()
    await p.mouse.move(x + 91, y - 23, {steps: 8})
    await p.mouse.up()
    await on(site)
  }
  await click(pane+' [data-km="10"]')
  assert(await p.locator(pane+' [data-less]').isDisabled())
  assert((await p.locator(pane+' .fp-remaining').innerText()).includes('可能进入系留范围'))
  await p.locator(pane+' input').press('End')
  assert(await p.locator(pane+' [data-more]').isDisabled())
  assert((await p.locator(pane+' .fp-remaining').innerText()).includes('无系留保护'))
  await snapshot(flat ? 'landing-plate' : 'landing-solid')
  await dismiss()

  await right(row(other))
  await click('#context .stand-plot')
  await on(other)
  await dismiss()
  await u.open('guild')
  await u.tab('premises')
  await right('.premise[data-site="'+site.id+'"] strong')
  await click('.berth-menu .stand-plot')
  await on(site)
  assert(!(await p.locator('#dialog').isVisible()))
  await dismiss()

  await p.setViewportSize({ width: 390, height: 844 })
  await click('#sky-index')
  await click('[data-sk-tab=citadels]')
  await right('[data-sk-row="'+Math.floor(site.port / 4096)+'"]')
  await click('#sky-menu .stand-plot')
  await on(site)
  for (const [width, height] of [[390,844], [667,375], [320,620], [1280,720]]) {
    await p.setViewportSize({width,height})
    await p.waitForFunction(([w,h]) => innerWidth === w && innerHeight === h, [width,height])
    const dims = await p.locator(pane).evaluate(el => {
      const b = el.querySelector('[data-begin]').getBoundingClientRect()
      return [el.scrollWidth - el.clientWidth, b.right, b.bottom, b.top]
    })
    assert(dims[0] <= 1 && dims[1] <= width && dims[2] <= height && dims[3] >= 0, JSON.stringify([width,height,dims]))
  }
  await click(pane+' [data-more]')
  assert.equal(await p.locator(pane+' input').inputValue(), '31')
  await click(pane+' [data-begin]')
  await wait(() => messages.self.inbound?.stand === 31)
  const f = await p.evaluate(() => messages.self.inbound)
  assert.equal(f.port.id, 'yard-' + site.id.toString(16))
  assert(!f.order && !f.dock && Math.abs(f.gap - 31000) <= 2500)
  assert.deepEqual(errors, [])
  console.log('PASS', flat ? 'thumbnail' : 'mesh', 'switching ports, cancellation, 31 km, four sizes, no docking order')
}, { ...fixture, gpu: !flat })

