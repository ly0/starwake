import { referenceHost } from './referencehost.mjs'
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { gateDest, stars } from '../web/galaxy.js'
import { family, span, attach } from '../web/bodylinks.js'
import { leg, KM_AU } from '../web/astrometry.js'

let count = 0,
  exits = 0,
  ports = 0,
  moons = 0,
  systems = 0
for (const a of stars) {
  const all = new Set()
  for (let i = 5; i < a.planets + 5; i++) {
    const list = family(a.id, 0, i)
    assert(list.length)
    for (const r of list) {
      assert(!all.has(r.way))
      all.add(r.way)
      assert.equal(a.ways[r.way][2], i - 4)
      const expected = leg(a.id, 0, r.way)
      assert.equal(span(r.distance), span(expected.au * KM_AU))
      assert.equal(r.time, expected.time)
      if (r.kind === 'gate') {
        assert.equal(r.exit, gateDest(a, r.way))
        exits++
      } else if (r.kind === 'station') ports++
      if (a.ways[r.way][3]) {
        const host = referenceHost(a, a.ways[r.way])
        const linked = family(a.id, r.way, host)
        assert.equal(host, r.site)
        assert(linked[0].direct && linked[0].here)
        if (r.way === host) moons++
      }
      count++
    }
  }
  a.ways.forEach((w, i) => assert.equal(all.has(i), !!w[2]))
  systems++
}
assert.deepEqual([systems, ports, exits, moons], [4096, 15206, 8214, 55011])
for (const [w, h] of [
  [320, 580],
  [412, 767],
  [720, 378],
  [1920, 1080],
]) {
  const box = Math.min(345, w - 12),
    height = Math.min(420, h - 14)
  for (const [cx, cy] of [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
    [w / 2, h / 2],
  ]) {
    const [x, y] = attach(cx, cy, box, height, w, h, 18)
    assert(x >= 6 && y >= 6 && x + box <= w - 6 && y + height <= h - 6)
  }
}
console.log(
  'PASS planetary families',
  count,
  'sites,',
  ports,
  'stations',
  exits,
  'high-orbit gates',
  moons,
  'moons',
)
if (process.argv.includes('--unit')) process.exit(0)
await game(async (pilot, errors) => {
  const { p, wait, click, snapshot, close } = await pilot(1760, 990)
  p.on('pageerror', (e) => console.log(e.message))
  const menu = p.locator('#body-menu'),
    tip = p.locator('#body-tip')
  const site = (way) => menu.locator('[data-choice="' + way + '"]')
  const op = (key) => click('#body-menu [data-limb="' + key + '"]')
  const probe = async (tag) => {
    await p.waitForTimeout(270)
    await snapshot('globe-' + tag)
  }
  const key = (k) => p.keyboard.press(k)
  let targetX = 1210, targetY = 216
  const spot = (x = targetX, y = targetY) => p.mouse.click(x, y, { button: 'right' })
  const checkSize = async () => {
    const r = await menu.boundingBox()
    const { height, width } = p.viewportSize()
    assert(
      r && r.x > 0 && r.x + r.width < width && r.y > 0 && r.y + r.height < height,
      JSON.stringify(r),
    )
    assert(await menu.evaluate((m) => m.scrollWidth <= m.clientWidth + 1))
  }
  await p.waitForTimeout(1740)
  // Face the actual disk, then clear the outline of the port. The default
  // camera follows the dock exit and its old bearing can intersect a tower.
  await key('Shift+l')
  await click('#planet-desk [data-sphere="7"]')
  await click('#planet-desk [data-globe="focus"]')
  await wait(()=>document.querySelector('#skywatch').dataset.key==='b7')
  await p.waitForTimeout(1850)
  await probe('bearing')
  for (const [x,y] of [[860,270],[802,285],[945,322],[750,385],[870,430],[828,238]]){
    await p.mouse.move(x,y)
    try {
      await tip.filter({hasText:'曙光星系 III'}).waitFor({state:'visible', timeout:900})
      targetX=x;targetY=y
      break
    } catch(e){if(e.name!=='TimeoutError')throw e}
  }
  await tip.waitFor({ state: 'visible', timeout: 3200 })
  await probe('hint')
  await spot()
  await menu.waitFor({ state: 'visible', timeout: 3100 })
  await checkSize()
  assert.equal(await menu.getAttribute('data-body'), 'b7')
  assert.equal(await site(34).count(), 0)
  assert.equal(await site(35).count(), 0)
  assert.match(await menu.innerText(), /37,765 km/)
  assert.equal(await menu.getAttribute('data-origin'), 'ship')
  assert.match(await menu.locator('[data-line=ship]').innerText(), /37,772 km/)
  assert.match(await menu.locator('[data-line=beacon]').innerText(), /32,100 km/)
  assert.match(await menu.innerText(), /\+6.83 km/)
  assert.match(await menu.innerText(), /17.25°/)
  assert.match(await menu.innerText(), /179,311 km/)
  await site(0).click()
  await checkSize()
  await probe('altitude')
  await op('height')
  await wait(() => document.querySelector('#inclination[data-frame="radius"]:not([hidden])'))
  assert.equal(await menu.isVisible(), false)
  assert.equal(await p.evaluate(() => messages.self.action), 'idle')
  await click('#inclination [data-lift=close]')
  await spot()
  await site(18).click()
  assert.equal(await menu.locator('[data-limb=height]').count(), 0)
  await probe('family')
  console.log((await menu.innerText()).replaceAll('\n', ' '))
  await op('course')
  await wait(() => document.querySelector('.courser')?.dataset.source === 'preview')
  await key('Escape')
  await spot()
  await op('glass')
  await wait(() => document.querySelector('#observatory[open]')?.dataset.object === 'b7')
  assert.equal(await p.locator('#observatory').getAttribute('data-observer'), 'ship')
  await key('Escape')
  await spot()
  await site(18).click()
  await op('chart')
  await wait(() => document.querySelector('.orbit-ruler')?.innerText.includes('179,311'))
  await probe('chart')
  await close()
  await spot()
  await key('ArrowDown')
  assert.notEqual(await menu.getAttribute('data-way'), '0')
  await key('Escape')
  assert(await menu.isHidden())
  assert.equal(await p.evaluate(() => messages.self.action), 'idle')
  await spot()
  await site(1).click()
  await op('go')
  await wait(() => messages.self.action === 'spool')
  assert(await menu.isHidden())
  await wait(() => messages.scene.sector.orbit === 1 && messages.self.action === 'idle',null,35000)
  await p.waitForTimeout(2300)
  await probe('stern')
  // Aim at the ship's principal point. The former click at (794,673)
  // can fall below the hull as the craft banks after the handover.
  await spot(Math.round(1760 * 0.463), Math.round(990 * 0.626))
  assert(await menu.isHidden())
  // An occluded disk must not receive the click. Dismiss the sky menu
  // before checking the uncovered disk under it.
  if (await p.locator('#sky-menu').isVisible()) await key('Escape')
  await click('#skywatch [data-watch=center]')
  await p.waitForTimeout(1800)
  await p.mouse.move(1100, 225)
  await tip.waitFor({ state: 'visible', timeout: 2400 })
  assert.match(await tip.innerText(), /曙光星系 III/)
  await spot(1100, 225)
  await menu.waitFor({ state: 'visible', timeout: 2600 })
  assert.equal(await menu.getAttribute('data-body'), 'b7')
  assert.match(await menu.innerText(), /86.53°/)
  await probe('elevator')
  await op('center')
  await wait(() => document.querySelector('#skywatch').dataset.key === 'b7')
  // At 773,280 an edge of the elevator's panel occasionally intercepts
  // the click as the camera settles. Check for a true disk reading in
  // clear sky above the local objects before requesting orbital sites.
  await p.waitForTimeout(1850)
  await p.mouse.move(1100, 225)
  await tip.waitFor({ state: 'visible', timeout: 3200 })
  assert.match(await tip.innerText(), /曙光星系 III/)
  await spot(1100, 225)
  await menu.waitFor({ state: 'visible', timeout: 2600 })
  assert.equal(await menu.getAttribute('data-body'), 'b7')
  await site(18).click()
  await probe('aligned')
  await op('go')
  await wait(() => messages.scene.sector.orbit === 18 && messages.self.action === 'idle',
    null, Math.ceil(leg(0, 1, 18).time * 1000) + 6000)
  await p.waitForTimeout(2270)
  await click('#skywatch [data-watch=center]')
  await p.waitForTimeout(1890)
  // At approach range the expanded refinery can fill the entire lunar
  // disk. Pull the camera clear of its rim before inspecting the moon.
  await p.mouse.move(1090,400)
  await p.mouse.wheel(0,7300)
  await p.waitForTimeout(2160)
  await probe('moon-angle')
  // Use the hover readout to find an unoccluded lunar disk. The new
  // stations and real traffic move across different parts of the sky.
  let disk
  for (const [x,y] of [[1100,225],[714,340],[898,270],[1083,440],[1345,860],[1322,830],[1381,888],[1270,851],[1345,846]]) {
    await p.mouse.move(x,y)
    // The real hover delay is 390 ms. Reject a different body or a
    // moving ship, rather than issuing a blind right click on a marker.
    try {
      await tip.filter({hasText:'曙光星系 III-1'}).waitFor({state:'visible', timeout:1400})
    } catch (e) {
      if (e.name!=='TimeoutError') throw e
      continue
    }
    disk=[x,y]
    break
  }
  assert(disk,'no readable disk of 曙光星系 III-1')
  assert.match(await tip.innerText(), /曙光星系 III-1/)
  await spot(...disk)
  await menu.waitFor({ state: 'visible', timeout: 2800 })
  assert.equal(await menu.getAttribute('data-body'), 'b18')
  assert.match(await menu.locator('[data-line=beacon]').innerText(), /55\.99°/)
  await probe('refinery')
  await op('dock')
  await wait(() => messages.self.docked, null, 47000)
  assert(await menu.isHidden())
  assert.deepEqual(errors, [])
  console.log(
    'PASS in-flight ray selection, orbit sheet, telescope, passive previews, keyboard and flight from the sky to two sites and docking',
  )
})
