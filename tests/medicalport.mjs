// Real Chrome pilot, no private commands, no player assets.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { structure } from '../web/dimensions.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const start = await chartworld('stationDread')
const model = structure(1, 0, catalog)
const narrow = process.argv.includes('--small')
const id = narrow ? 167 : 166
const hull = catalog.hulls[id]
console.log('station', model.title, model.span, hull.code, hull.length)
const mark = Math.round(model.span * 1000).toLocaleString('en-US')
await game(async (pilot, errors) => {
  const { p, wait, click, snapshot } = await pilot(...(narrow ? [1024, 786, 1] : [1728, 1020, 0]))
  const key = (k) => p.keyboard.press(k)
  const shot = async (name, ms = 760) => {
    await p.waitForTimeout(ms)
    await snapshot(name)
  }
  const tab = '#rows [data-select="port"]'
  await wait((i) => messages.self?.class === i && messages.self.docked, id)
  await shot('00-berth')
  await click('#services [data-act=stationSection]')
  await wait(() => document.querySelector('.loft')?.dataset.section === 'long')
  await shot('00-berth-section')
  await click('.loft [data-bench=close]')
  await wait(() => !document.querySelector('.loft'))
  assert(await p.evaluate(() => messages.self.docked))
  await key('d')
  await wait(() => !messages.self.docked && !!document.querySelector('#rows [data-select=port]'))
  await shot('01-face', 2500)
  await click(tab)
  const comparison =
    '站体跨度 ' + mark + ' m，约为舰长的 ' + ((1000 * model.span) / hull.length).toFixed(2) + ' 倍'
  const selection = await p.locator('#subject').getAttribute('title')
  assert(selection.includes(comparison) && selection.includes('回转范围外缘量至引航标'), selection)
  await shot('02-size')
  await p.locator(tab).click({ button: 'right' })
  await wait(() => !document.querySelector('#context').hidden)
  assert(!(await p.locator('#context [data-context=dock]').isDisabled()))
  const info = await p.locator('#context').innerText()
  assert(info.includes('距引航标') && info.includes('站体跨度') && info.includes(mark + ' m'), info)
  assert(info.includes('全长') && info.includes(hull.length.toLocaleString('en-US') + ' m'), info)
  const menu = p.locator('#context')
  assert.equal(await menu.locator('.st-reading').getAttribute('title'), comparison)
  const meterBars = await menu
    .locator('.st-measure > i > i')
    .evaluateAll((items) => items.map((item) => item.getBoundingClientRect().width))
  assert.equal(meterBars.length, 2)
  assert(meterBars[0] > 180)
  assert(Math.abs((meterBars[0] * hull.length) / (1000 * model.span) - meterBars[1]) < 0.04, meterBars)
  const card = await menu.evaluate((el) => {
    const end = el.querySelector('[data-context=portScale]').getBoundingClientRect()
    return {
      w: el.scrollWidth - el.clientWidth,
      end: end.bottom <= innerHeight && end.bottom <= el.getBoundingClientRect().bottom,
      first: el.querySelector('button').dataset.context,
    }
  })
  assert.deepEqual(card, { w: 0, end: true, first: 'dock' })
  await shot('03-menu')
  await click('#context [data-context=portScale]')
  await wait((id) => document.querySelector('.loft')?.dataset.ready === 's' + (id + 14) + ' p0', id)
  await wait(() => !document.querySelector('.loft').dataset.transition)
  const line = await p.locator('dialog.loft').innerText()
  assert(line.includes(mark + ' m') && line.includes(hull.length.toLocaleString('en-US') + ' m'))
  console.log('scale', line.split('\n').slice(0, 14).join(' '))
  await shot('04-compare')
  const glass = p.locator('.loft')
  const entry = glass.locator('[data-bench=section]')
  assert(await entry.isVisible())
  await entry.click()
  await wait(() => Number(document.querySelector('.loft').dataset.bayStep) > 15)
  const study = glass.locator('.lf-station-section')
  await study.locator('[data-section-op=play]').click()
  const drawn = study.locator('.lf-dimensions')
  const meter = await drawn.innerText()
  assert(meter.includes('6,400 m') && meter.includes('8,200 m'))
  assert(meter.includes('250 m'))
  if (id === 166) assert(meter.includes('1,158 m'))
  const thumb = study.locator('input')
  const set = async (n) => {
    await thumb.fill(String(n))
    await wait((n) => document.querySelector('.loft').dataset.bayStep === String(n), n)
    return +(await glass.getAttribute('data-bay-x'))
  }
  const first = await set(0)
  await shot('04a-section')
  const middle = await set(550)
  await shot('04b-transfer')
  const stop = await set(1000)
  assert(first < middle && middle < stop)
  assert.equal(stop, 4100)
  await shot('04c-berth')
  await study.locator('[data-section-op=axis]').click()
  await shot('04d-end')
  if (!narrow) {
    await p.setViewportSize({ width: 412, height: 892 })
    await shot('04e-portrait')
    await study.locator('[data-section-op=long]').click()
    await shot('04f-portrait')
    await p.setViewportSize({ width: 1728, height: 1020 })
  }
  await key('Escape')
  await wait(() => !document.querySelector('.loft').dataset.section)
  assert(await entry.isVisible())
  console.log('PASS section', first, middle, stop)
  await shot('04g-restored')
  await key('Escape')
  await wait(() => !document.querySelector('dialog.loft'))
  await click(tab)
  await key('v')
  await shot('05-observe', 2250)
  await click(tab)
  await key('d')
  await wait(() => messages.self.docked, null, 48000)
  await shot('06-return', 1600)
  assert.deepEqual(errors, [])
  console.log('PASS departure, station command, scale, port observation and redock')
}, start)
