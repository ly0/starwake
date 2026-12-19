import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(1650, 940, 0)
    const ruler = () => p.locator('.orbit-ruler').innerText()
    const assertOrbit = async (way, h, c) => {
      await checkLock(way)
      const info = p.locator('.spin-info')
      assert.equal(await info.getAttribute('data-status'), 'visible')
      assert.match(await info.innerText(), new RegExp(h + ' km.*距球心 ' + c + ' km'))
      if (!process.env.SW_FLAT)
        await wait(() => Number(document.querySelector('.local-sky').dataset.discs) > 0)
    }
    const mode = (v) => click('[data-scale=' + v + ']')
    const key = (v) => click('.local-sky [data-lens=' + v + ']')
    const photo = async (name) => {
      await p.mouse.move(25, 23)
      await p.waitForTimeout(790)
      await snapshot('spin-' + name)
    }
    const choose = (i) => click('.orbital-row[data-way="' + i + '"]')
    const tab = (k) => click('.sky-filter [data-changes*="' + k + '"]')
    const checkAngle = (v) =>
      wait((v) => document.querySelector('.spin-deck')?.dataset.tilt === String(v), v)
    const checkLock = (way) =>
      wait((way) => {
        const card = document.querySelector('.spin-info')
        return !card.hidden && card.dataset.way === String(way)
      }, way)
    const spin = async (dx, dy, button = 'left') => {
      const { x, y, width, height } = await p.locator('.local-sky canvas').first().boundingBox()
      const u = x + width * 0.53,
        v = y + height * 0.55
      await p.mouse.move(u, v)
      await p.mouse.down({ button })
      await p.mouse.move(u + dx, v + dy, { steps: 12 })
      await p.mouse.up({ button })
    }
    await click('[data-act=bay-nearest]')
    await wait(() => document.querySelector('.orbit-ruler')?.innerText.includes('11.55 AU'))
    await mode('space')
    await photo('home')
    await checkAngle(58)
    await key('side')
    await checkAngle(90)
    await photo('level')
    assert.match(await ruler(), /11\.55 AU.*\n当前投影 11\.55 AU/)
    await spin(133, -179)
    await photo('turn')
    assert.match(await ruler(), /11\.55 AU.*\n当前投影 .*高度差 0\.657 AU/)
    let angle = await p.locator('.spin-deck').getAttribute('data-tilt')
    assert.ok(angle < 50 && angle > 20, angle)
    await key('peri')
    await checkLock(34)
    await photo('gate')
    await assertOrbit(34, '164,375', '201,128')
    console.log('gate', await p.locator('.spin-info').innerText())
    await spin(-123, -78)
    await checkLock(34)
    await photo('gate-turn')
    await key('peri')
    await photo('out')
    await tab('gates')
    await choose(35)
    await photo('deep')
    assert.ok(await p.locator('.spin-modes [data-lens=peri]').isHidden())
    await key('side')
    await photo('deep-side')
    await tab('ports')
    await choose(18)
    await key('peri')
    await checkLock(18)
    await photo('moon')
    await assertOrbit(18, '2,053', '3,869')
    console.log('moon', await p.locator('.spin-info').innerText())
    for (const [width, height] of [
      [1024, 675],
      [820, 780],
      [760, 600],
      [390, 854],
      [320, 680],
      [1650, 940],
    ]) {
      await p.setViewportSize({ width, height })
      await photo('moon-' + width)
      const dims = await p.evaluate(() => {
        const q = document.querySelector('.orbit-legend'),
          sky = document.querySelector('.local-sky').getBoundingClientRect()
        const info = document.querySelector('.spin-info').getBoundingClientRect()
        return [
          q.scrollWidth - q.clientWidth,
          Math.round(info.left - sky.left),
          Math.round(sky.right - info.right),
          Math.round(sky.bottom - info.bottom),
        ]
      })
      console.log(width, dims)
      assert.ok(dims[0] <= 2 && Math.min(...dims.slice(1)) >= 0, 'layout at ' + width)
    }
    await key('polar')
    await checkAngle(0)
    await photo('zenith')
    await choose(12)
    await checkLock(12)
    await p.waitForTimeout(900)
    await photo('yard')
    await assertOrbit(12, '3,062', '62,006')
    await p.locator('.local-sky canvas').focus()
    const initial = await p.locator('.spin-deck').getAttribute('data-angle')
    await p.keyboard.press('Shift+ArrowRight')
    await wait((a) => document.querySelector('.spin-deck').dataset.angle !== a, initial)
    await checkLock(12)
    await photo('yard-shift')
    await spin(174, 80)
    await wait(() => document.querySelector('.spin-info')?.dataset.status === 'behind')
    await photo('yard-behind')
    await choose(0)
    await checkLock(0)
    await p.waitForTimeout(870)
    await photo('dawn')
    await assertOrbit(0, '32,100', '37,765')
    await tab('gates')
    await choose(35)
    await wait(() => document.querySelector('.spin-info').hidden)
    await photo('outer')
    const parent = p.locator('[data-parent-orbit]')
    assert.match(await parent.innerText(), /最近行星 VIII.*21\.26 AU/s)
    await parent.click()
    await wait(() => document.querySelector('.spin-deck').hidden)
    await photo('parent')
    await mode('site')
    await wait(() => document.querySelector('.local-sky').dataset.plan === '35')
    await mode('space')
    await wait(() => document.querySelector('.spin-deck').offsetWidth > 0)
    await photo('back')
    await mode('near')
    await wait(() => document.querySelector('.local-sky').hasAttribute('data-near'))
    await mode('space')
    await checkLock(0)
    await p.waitForTimeout(1160)
    await photo('near-to-port')
    await key('peri')
    await mode('space')
    await wait(() => document.querySelector('.spin-deck').hidden)
    await spin(-73, 28, 'right')
    await photo('free')
    assert.ok(await p.locator('.spin-deck').isVisible())
    await p.close()
    const other = await pilot(1480, 935, 1)
    await other.p.keyboard.press('.')
    await other.click('.sky-filter [data-changes*="survey"]')
    await other.click('.orbital-row[data-way="1"]')
    await other.click('.sky-tools [data-lens=range]')
    await other.click('.sky-filter [data-changes*="sights"]')
    await other.click('.orbital-row[data-way="6"]')
    await other.click('[data-scale=space]')
    await other.click('.spin-modes [data-lens=side]')
    await other.wait(() => document.querySelector('.spin-deck')?.dataset.tilt === '90')
    await other.p.waitForTimeout(680)
    const steep = await other.p.locator('.orbit-ruler').innerText()
    assert.match(steep, /1,169 km.*\n当前投影 1,169 km.*高度差 1,120 km/)
    console.log('steep', steep)
    await other.snapshot('spin-steep')
    console.log('PASS rotating orbit chart, dual pivots, station altitude and deep gates')
  },
  { gpu: !process.env.SW_FLAT, states: [{ Docked: true }, { Sector: 2296, Orbit: 1 }] },
)
