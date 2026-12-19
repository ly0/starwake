import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { exercise } from '../web/dreadcamera.js'
import { furnaceTour } from '../web/forgecamera.js'

export async function inspectSiege({ p, go, climb, width, screenshot }) {
  const { hulls } = JSON.parse(await readFile(new URL('../internal/sim/catalog.json', import.meta.url)))
  const aid = process.argv.includes('--triage')
  const industrial=process.argv.includes('--industry')
  const families = industrial?['IT','CI']:aid ? ['FA','FX'] : ['DN','ND','XD','LC']
  const fleet = hulls.filter((h) => families.includes(h.line))
  assert.equal(fleet.length, aid||industrial ? 6 : 16)
  const first = fleet[0].code
  const shot = (prefix) => screenshot(prefix)
  const seek = (t) =>
    p.locator('#tourClock').evaluate((el, t) => {
      el.value = String(t)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }, t)
  const stroke = (value) =>
    p.waitForFunction((v) => document.querySelector('#siegeTest').dataset.progress === String(v), value, {
      timeout: 8500,
    })
  const btn = p.locator('#siegeTest')
  const state = () => btn.getAttribute('aria-pressed')
  const play = () => p.getAttribute('#tour', 'aria-pressed')
  const key = async (k) => {
    await p.focus('#model')
    await p.keyboard.press(k)
  }
  const check = async () => {
    const v = await p.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect()
      const gl = document.querySelector('#model').getContext('webgl2')
      const bad = []
      for (const s of [
        '#tourRail',
        '#tour',
        '#tourAction',
        '#tourGauge',
        '#tourName',
        '#tourTime',
        '#tourClock',
        '#siegeTest',
        '#siegeAction',
      ]) {
        const b = r(s),
          el = document.querySelector(s)
        if (!b.width) continue
        if (
          b.left < -1 ||
          b.top < -1 ||
          b.bottom > innerHeight + 1 ||
          b.right > innerWidth + 1 ||
          (el.clientWidth && el.scrollWidth > el.clientWidth + 1)
        )
          bad.push([s, b.left, b.right, el.clientWidth, el.scrollWidth])
      }
      if (r('#tourRail').bottom > r('.tools').top + 1) bad.push('overlap')
      if (r('#tourGauge').width && r('#tourGauge').left + 1 < r('#siegeTest').right)
        bad.push('overlap with gauge')
      if (gl.isContextLost() || gl.getError()) bad.push('gpu')
      return bad
    })
    assert.deepEqual(v, [], JSON.stringify([p.viewportSize(), v]))
  }
  await width(1600, 980)
  await go('#' + first + '/5334/ship/0/0/home')
  await climb(first)
  await stroke(0)
  assert.ok(await btn.isVisible())
  assert.equal(await state(), 'false')
  assert.equal(await btn.getAttribute('aria-label'),industrial?'展开集能翼，演示工业核心':aid ? '展开阵列，演示分诊阵列' : '展开热翼，演示会战机构')
  await key('g')
  await p.waitForFunction(() => +document.querySelector('#siegeTest').dataset.progress > 18)
  assert.equal(await state(), 'true')
  assert.ok(p.url().endsWith('/home/open'), p.url())
  await btn.click()
  await stroke(0)
  assert.ok(p.url().endsWith('/home/folded'))
  await p.selectOption('#view', 'side')
  const start = Date.now()
  await btn.click()
  await stroke(100)
  const elapsed = Date.now() - start
  assert(elapsed > 4300 && elapsed < 7100, elapsed)
  assert.match(p.url(), /\/side\/open$/)
  await p.reload()
  await climb(first)
  await stroke(100)
  assert.equal(await state(), 'true')
  await key('t')
  await p.waitForFunction(() => document.querySelector('#tourClock').value > 0)
  assert.equal(await play(), 'true')
  for (const t of industrial?[0,10.2,12.6,15,22,42.2,44.6,47,64,15,12.6,18]:[0, 12, 14.4, 16.8, 22, 37.2, 39.6, 42, 64, 16.8, 13.2, 18]) {
    await seek(t)
    await stroke(Math.round((industrial?furnaceTour(t).open:exercise(t)) * 100))
    assert.equal(await play(), 'false')
  }
  await key('t')
  await p.waitForFunction(() => document.querySelector('#tourClock').value > 18.1)
  await key('g')
  await stroke(0)
  assert.equal(await play(), 'false')
  await key('t')
  await stroke(100)
  await seek(22)
  await stroke(100)
  for (const [w, h] of [
    [1600, 980],
    [1080, 802],
    [972, 658],
    [830, 668],
    [760, 680],
    [709, 620],
    [680, 382],
    [651, 520],
    [610, 832],
    [440, 768],
    [427, 880],
    [426, 730],
    [390, 844],
    [360, 652],
    [320, 568],
  ]) {
    await width(w, h)
    if ([1600, 680, 427, 390, 320].includes(w)) await shot('gallery-' + w)
    await check()
  }
  await width(1800, 1050)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  for (const { code } of fleet) {
    await p.fill('#search', code)
    await p.locator('[data-pick]').first().click()
    await climb(code)
    assert(await btn.isVisible())
    assert.equal(await play(), 'false')
    assert.equal(await p.inputValue('#view'), 'tour')
    await stroke(0)
    await seek(industrial?12.6:14.4)
    await stroke(50)
    await seek(22)
    await stroke(100)
    await check()
    await p.selectOption('#view', 'side')
    await stroke(100)
    await shot(code + '-open')
    if (aid||industrial) {
      await p.selectOption('#view','core')
      await stroke(100)
      await shot(code + (industrial?'-intake':'-lens'))
      await p.selectOption('#view','home')
      await stroke(0)
      await key('g')
      await stroke(100)
      await shot(code + '-focus')
      await p.selectOption('#view','side')
    }
    await key('g')
    await stroke(0)
    await shot(code + '-closed')
    await key('g')
    await stroke(100)
    await p.selectOption('#view', 'home')
    await stroke(0)
    await p.selectOption('#view', 'tour')
  }
  for (const code of ['TT-11', 'CV-11', 'KF-11']) {
    await p.fill('#search', code)
    await p.locator('[data-pick]').first().click()
    await climb(code)
    assert.equal(await btn.isVisible(), false)
    const url = p.url()
    await key('g')
    assert.equal(p.url(), url)
  }
  await p.emulateMedia({ reducedMotion: 'no-preference' })
  console.log('PASS', fleet.length, industrial?'industry':aid ? 'triage' : 'siege', 'assemblies, reversible live and reduced motion, extension', elapsed, 'ms')
}
