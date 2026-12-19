import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'

const scene = await chartworld('yard')
await game(async (pilot, errors) => {
  const a = await charter(pilot, 0, 1600, 1000)
  const { p, wait, peek, pick, input, hit, quote, sign, snapshot } = a
  await a.shortcut('stead', 'o')
  await hit('postTab', '锚定许可')
  await wait(() => document.querySelectorAll('[data-permit-row]').length === 64)
  const check = () =>
    p.evaluate(() => {
      const w = document.querySelector('.ct-window')
      const rows = Array.from(w.querySelectorAll('[data-permit-row]'))
      return {
        count: rows.length,
        overflow: w.scrollWidth - w.clientWidth,
        tabs: document.querySelectorAll('.ct-posttabs button').length,
        chosen: w.querySelector('[data-permit-item]')?.dataset.permitItem,
        ready: rows.filter((q) => q.dataset.status === 'ready').length,
        missing: rows.filter((q) => {
          const img = q.querySelector('img')
          return img.complete && !img.naturalWidth
        }).length,
      }
    })
  const snap = async (name) => {
    await p.waitForTimeout(380)
    await snapshot(name)
    const d = await check()
    assert(d.overflow < 2 && d.missing === 0, JSON.stringify(d))
    return d
  }
  const saved = await peek()
  assert.equal(saved.pages.stead.survey.complete, true)
  assert(!saved.quote)
  const stat = await snap('01-register')
  console.log('starting', stat)
  assert(stat.ready > 0)
  await pick('permitCondition', 'dock')
  assert.equal((await check()).count, 14)
  await input('permitFilter', '5340')
  await wait(() => document.querySelector('[data-permit-item="5340"]'))
  assert.equal((await check()).count, 1)
  assert.match(await p.locator('.permit-issues').innerText(), /高安/)
  await snap('02-limit')
  await input('permitFilter', '')
  await pick('permitCondition', 'all')
  await pick('permitFamily', 'moon')
  assert.equal((await check()).count, 42)
  const options = await p.locator('[data-ct=placeBody] option').allTextContents()
  const planet =
    options.findIndex((v, i) => i > 0 && !v.includes('· 0 颗卫星') && !v.includes('破碎')) + 1
  assert(planet > 1)
  await pick('placeBody', planet)
  await wait(
    (q) =>
      messages.workshop.pages.stead.survey?.planet === q && !!document.querySelector('.permit-detail'),
    planet,
  )
  const moons = await p.locator('[data-ct=postMoon] option').count()
  assert(moons > 0)
  await pick('postMoon', moons)
  await wait(
    (q) =>
      messages.workshop.pages.stead.survey?.moon === q && !!document.querySelector('.permit-detail'),
    moons,
  )
  await p.locator('[data-permit-row] button').nth(3).click()
  await snap('03-moons')
  for (const [width, height] of [
    [1024, 768],
    [390, 844],
    [320, 608],
    [844, 390],
    [1600, 1000],
  ]) {
    await p.setViewportSize({ width, height })
    const z = await snap('04-size-' + width)
    assert.equal(z.count, 42)
  }
  await pick('permitFamily', 'all')
  await pick('permitCondition', 'ready')
  await wait(() => document.querySelector('[data-permit-row="5341"]'))
  await p.locator('[data-permit-row="5341"] button').click()
  await hit('usePermit')
  await wait(
    () => document.querySelector('[data-ct="base:select"]') && !!document.querySelector('.permit-strip'),
  )
  assert.equal(+(await a.ct('placeBody').inputValue()), planet)
  const term = (await peek()).pages.stead.survey
  assert(!term.complete && term.checks.length === 1)
  const info = term.checks[0]
  assert.equal(info.item, 5341)
  assert(!info.why)
  await snapshot('05-confirm')
  const q = await quote('yardDeploy')
  assert.equal(q.wait, info.seconds)
  assert.equal(q.charge, info.haul)
  await sign('yardDeploy')
  await wait(() => messages.workshop.pages.stead?.current?.item === 5341)
  assert.equal((await peek()).pages.stead.current.planet, planet)
  await hit('postTab', '锚定许可')
  await wait(() => document.querySelectorAll('[data-permit-row]').length === 64)
  assert.equal(
    (await peek()).pages.stead.survey.checks.find((x) => x.item === 5341).stock,
    info.stock - 1,
  )
  assert.deepEqual(errors, [])
  console.log(
    'PASS corporate survey, 64 permits, 42 towers, 14 berths, site, stock and signed deployment',
    { planet, moons, charge: q.charge, wait: q.wait },
  )
}, scene)
