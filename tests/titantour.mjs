import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { hullTour, landmarks, sweepDuration } from '../web/titancamera.js'

export async function inspectTour({ p, go, climb, width, screenshot }) {
  const { hulls } = JSON.parse(await readFile(new URL('../internal/sim/catalog.json', import.meta.url)))
  const carriers = hulls.filter((h) => ['CV', 'CC', 'SC', 'XC'].includes(h.line))
  const assault = hulls.filter((h) => ['DN', 'ND', 'XD', 'LC'].includes(h.line))
  assert.equal(assault.length, 16)
  const medical = hulls.filter((h) => ['FA', 'FX'].includes(h.line))
  assert.equal(medical.length, 6)
  const industrial=hulls.filter(h=>['IT','CI'].includes(h.line))
  assert.equal(industrial.length,6)
  const codes = [...assault, ...medical, ...industrial, ...carriers, ...hulls.filter((h) => h.family === '泰坦')].map((h) => h.code)
  assert.equal(codes.length, 50)
  let tubes = 0
  for (const h of hulls) assert.equal(!!hullTour(h.code), codes.includes(h.code))
  for (const code of codes) {
    const path = hullTour(code)
    assert.deepEqual(
      path.points.map((x) => x.id),
      landmarks,
    )
    assert.equal(path.medical, medical.some((h) => h.code === code))
    assert.equal(path.industrial,industrial.some(h=>h.code===code))
    assert.equal(path.siege, path.medical || path.industrial || assault.some((h) => h.code === code))
    assert.equal(path.locks.length, carriers.find((h) => h.code === code)?.tubes || 0)
    for (const point of path.points) assert.deepEqual(path.sample(point.time).pose, point.data)
    let before = path.sample(0).pose
    for (let n = 1; n <= sweepDuration * 60; n++) {
      const pose = path.sample(n / 60).pose
      assert(pose.every(Number.isFinite) && pose[6] > 1 && pose[7] >= 0 && pose[7] <= 1)
      const arc = pose[0] - before[0]
      assert(Math.abs(Math.atan2(Math.sin(arc), Math.cos(arc))) < 0.01)
      for (let j = 1; j < pose.length; j++) assert(Math.abs(pose[j] - before[j]) < 0.04, code + ' ' + j)
      before = pose
    }
  }
  const playing = () => p.getAttribute('#tour', 'aria-pressed')
  const at = () => p.evaluate(() => Number(document.querySelector('#tourClock').value))
  const press = async (key) => {
    await p.focus('#model')
    await p.keyboard.press(key)
  }
  const pick = async (code) => {
    await p.fill('#search', code)
    await p.locator('[data-pick]').first().click()
    await climb(code)
  }
  const set = async (t) =>
    p.locator('#tourClock').evaluate((el, t) => {
      el.value = String(t)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }, t)
  const check = async () => {
    const metrics = await p.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect()
      const inside = (box) =>
        box.left >= -1 && box.top >= -1 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1
      const bars = ['#tourRail', '#tour', '#tourName', '#tourClock', '#tourTime']
      const gl = document.querySelector('#model').getContext('webgl2')
      const fit = bars.every((s) => {
        const box = r(s),
          item = document.querySelector(s)
        return inside(box) && item.scrollWidth <= item.clientWidth + 1
      })
      return {
        fit,
        clear: r('#tourRail').bottom <= r('.tools').top + 1,
        gpu: !gl.isContextLost() && !gl.getError(),
        ready: document.querySelector('#wait').hidden,
      }
    })
    assert.deepEqual(
      metrics,
      { fit: true, clear: true, gpu: true, ready: true },
      JSON.stringify(p.viewportSize()) + JSON.stringify(metrics),
    )
  }
  await width(1536, 954)
  await go('?preview=1#XT-74/5334/ship/0/0/tour')
  await climb('XT-74')
  await p.waitForFunction(() => +document.querySelector('#tourClock').value > 0)
  assert.equal(await playing(), 'true')
  await press('t')
  const paused = await at()
  await p.waitForTimeout(270)
  assert.equal(await at(), paused)
  await press('t')
  await p.waitForFunction((t) => Number(document.querySelector('#tourClock').value) > t, paused)
  await p.mouse.move(852, 398)
  await p.mouse.down()
  await p.mouse.move(813, 465, { steps: 4 })
  await p.mouse.up()
  assert.equal(await playing(), 'false')
  await press('t')
  await p.mouse.wheel(0, -136)
  await p.waitForFunction(() => document.querySelector('#tour').getAttribute('aria-pressed') === 'false')
  await set(64)
  assert.equal(await at(), 64)
  assert.equal(await p.textContent('#tourTime'), '1:04')
  await set(22)
  assert.equal(await p.textContent('#tourName'), '同轴双环')
  await check()
  await screenshot('orbit')
  await p.click('#compare')
  await p.waitForFunction(() => document.querySelector('.loft')?.dataset.ready === 's213 y5334')
  await p.keyboard.press('Escape')
  await p.waitForFunction(() => !document.querySelector('.loft'))
  assert.equal(await at(), 22)
  await p.click('#pickPort')
  await climb('5334')
  assert.equal(await p.isVisible('#tour'), false)
  assert.equal(await p.inputValue('#view'), 'home')
  await p.click('#pickShip')
  await climb('XT-74')
  await p.click('#tour')
  assert.equal(await playing(), 'true')
  for (const code of codes) {
    await pick(code)
    assert.equal(await p.inputValue('#view'), 'tour')
    await set(0)
    await check()
    await screenshot(code + '-whole')
    const path = hullTour(code)
    for (const key of path.points) {
      await p.selectOption('#view', key.id)
      assert.equal(await p.isVisible('#tourClock'), false)
      assert.equal(await p.locator('#view option:checked').textContent(), key.name)
      assert(p.url().endsWith('#' + code + '/5334/ship/0/0/' + key.id))
      await screenshot(code + '-' + key.id)
    }
    for (const lock of path.locks) {
      await p.selectOption('#view', lock.id)
      assert.equal(await p.isVisible('#tubeTest'), true)
      assert(p.url().endsWith('/' + lock.id))
      assert.equal(await p.locator('#view option:checked').textContent(), lock.name)
      await screenshot(code + '-' + lock.id)
      tubes++
    }
    await p.selectOption('#view', 'tour')
    assert.equal(await p.isVisible('#tubeTest'), false)
    await set(17)
    assert.equal(await playing(), 'false')
  }
  await p.fill('#search', '')
  await set(22)
  for (const [w, h] of [
    [1630, 910],
    [1092, 642],
    [1001, 680],
    [960, 591],
    [844, 390],
    [667, 375],
    [610, 356],
    [600, 800],
    [390, 844],
    [360, 690],
    [320, 568],
    [290, 560],
  ]) {
    await width(w, h)
    await check()
    await screenshot('tour-' + w)
  }
  await width(1536, 928)
  await press('f')
  await p.waitForFunction(() => document.body.classList.contains('panorama'))
  await p.waitForTimeout(2450)
  await screenshot('orbit-full')
  await p.keyboard.press('Escape')
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await pick('TT-53')
  assert.equal(await playing(), 'false')
  await set(22)
  await p.waitForTimeout(320)
  assert.equal(await at(), 22)
  await press('t')
  await p.waitForFunction(() => +document.querySelector('#tourClock').value > 22)
  await press('0')
  assert.equal(await p.isVisible('#tourClock'), false)
  await p.click('#tour')
  await p.waitForFunction(() => +document.querySelector('#tourClock').value > 0)
  assert.equal(await playing(), 'true')
  await p.selectOption('#view', 'core')
  await p.reload()
  await climb('TT-53')
  assert.equal(await p.inputValue('#view'), 'core')
  assert.equal(tubes, 62)
  await pick('SC-74')
  await p.selectOption('#view', 'tube5')
  await p.reload()
  await climb('SC-74')
  assert.equal(await p.inputValue('#view'), 'tube5')
  for (const state of [-1, 0, 1]) {
    await press('g')
    assert.equal(await p.getAttribute('#tubeTest', 'data-mode'), String(state))
  }
  await width(320, 568)
  await check()
  await p.click('#tubeTest')
  await screenshot('tower-port-narrow')
  await width(1536, 928)
  await pick('LC-11')
  assert.equal(await p.isVisible('#tubeTest'), false)
  assert.equal(await p.isVisible('#tour'), true)
  assert.equal(await p.isVisible('#siegeTest'), true)
  assert.equal(await p.inputValue('#view'), 'home')
  await pick('KF-11')
  assert.equal(await p.isVisible('#tubeTest'), false)
  assert.equal(await p.isVisible('#siegeTest'), false)
  assert.equal(await p.isVisible('#tour'), false)
  assert.equal(await p.inputValue('#view'), 'home')
  await p.emulateMedia({ reducedMotion: 'no-preference' })
  console.log(
    'PASS 50 flight paths, 200 close views, 62 tubes, 12 layouts, 192000 steps, manual takeover, reduced motion, scale and return',
  )
}
