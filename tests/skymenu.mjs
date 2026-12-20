import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { stars, gateKey, gateWay } from '../web/galaxy.js'
import { checkGateCoast, watchGateArrivals } from './shoreframes.mjs'
const flat = process.argv.includes('--flat')
const go = process.argv.includes('--fly')
const prefix = flat ? 'skylist-flat-' : 'skylist-'
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot, close } = await pilot(1630, 970, 0)
    p.on('pageerror', (e) => console.error(e.stack))
    const menu = p.locator('#sky-menu')
    const button = (k) => '#sky-menu [data-sky-op=' + k + ']'
    const op = (k) => click(button(k))
    const tab = (k) => click('#sky-menu [data-sk-tab=' + k + ']')
    const row = (i) => '#sky-menu [data-sk-row="' + i + '"]'
    const choose = (i) => click(row(i))
    const focus = () =>
      p.locator('#sky-menu [data-sk-row][aria-pressed=true]').getAttribute('data-sk-row')
    const key = (k) => p.keyboard.press(k)
    const on = () => menu.waitFor({ state: 'visible', timeout: 2400 })
    const off = () => menu.waitFor({ state: 'hidden', timeout: 2400 })
    const show = async () => {
      await click('#sky-index')
      await on()
    }
    const snap = async (k) => {
      await p.mouse.move(9, 6)
      await p.waitForTimeout(143)
      const bounds = await menu.evaluate((m) => {
        const b = m.getBoundingClientRect()
        const controls = [...m.querySelectorAll('button,.sk-detail,.sk-ruler,.sk-description')]
        return {
          w: b.width,
          h: b.height,
          x: b.left,
          y: b.top,
          clipped:
            b.left < 0 || b.right > innerWidth + 1 || b.top < 0 || b.bottom > innerHeight + 1,
          over: controls
            .filter(
              (n) =>
                n.clientWidth > 0 &&
                (n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1),
            )
            .map((n) => [n.className, n.textContent, n.scrollWidth, n.clientWidth]),
          ready: m.querySelector('.sk-list').clientHeight,
          selected: m.querySelector('.sk-readout')?.textContent,
        }
      })
      console.log(k, JSON.stringify(bounds))
      await snapshot(prefix + k)
      assert(!bounds.clipped && bounds.ready >= 42)
      assert.deepEqual(bounds.over, [])
    }
    const resize = (width, height) => p.setViewportSize({ width, height })
    const count = (n) =>
      p
        .locator('#sky-menu [data-sk-row]')
        .count()
        .then((x) => assert.equal(x, n))
    await p.waitForTimeout(670)
    if (!flat) {
      // The new exit orientation can put the station over the old bearing.
      await key('Shift+l')
      await click('#planet-desk [data-sphere="7"]')
      await click('#planet-desk [data-globe="focus"]')
      await wait(()=>document.querySelector('#skywatch').dataset.key==='b7')
      await p.waitForTimeout(1700)
      await p.mouse.move(803,276)
      await p.locator('#body-tip').filter({hasText:'曙光星系 III'}).waitFor({state:'visible'})
      await p.mouse.click(803, 276, { button: 'right' })
      await wait(() => !document.querySelector('#body-menu').hidden)
      assert(!(await menu.isVisible()))
      await key('Escape')
    }
    await p.mouse.click(484, 198, { button: 'right' })
    await on()
    await count(7)
    assert.equal(await focus(), '34')
    await snap('gates')
    assert.match(await p.locator(button('opposite')).innerText(), /9\.50 AU/)
    await op('opposite')
    assert.equal(await focus(), '20')
    await snap('opposite')
    assert.equal(await p.locator(button('warp')).count(), 0)
    await op('reset')
    await tab('gates')
    assert.match(await p.locator(row(35)).innerText(), /39.71 AU/)
    await tab('ports')
    await count(6)
    await snap('ports')
    await choose(0)
    await op('opposite')
    assert.equal(await focus(), '34')
    assert.equal(await p.locator(button('warp')).count(), 0)
    await snap('from-here')
    await op('reset')
    await tab('ports')
    assert.equal(await focus(), '18')
    await click('[data-sk-anchor="18"]')
    await tab('gates')
    await snap('compare')
    assert.equal(await p.locator(button('depart')).count(), 0)
    assert.match(await menu.innerText(), /月面精炼所/)
    await op('chart')
    await wait(() => document.querySelector('.local-sky canvas'))
    assert.match(await p.locator('.orbit-separation').innerText(), /11.55 AU/)
    await close()
    await key('Shift+F10')
    await on()
    await key('ArrowRight')
    await key('Enter')
    assert.equal(await p.evaluate(() => document.activeElement.dataset.skyOp), 'chart')
    await key('Tab')
    assert.equal(await p.evaluate(() => document.activeElement.dataset.skyOp), 'landing')
    await key('Escape')
    await off()
    await key('Shift+F10')
    await key('ArrowRight')
    await key('ArrowRight')
    await count(8)
    assert.deepEqual(
      await p
        .locator('.sk-site [data-sk-row]')
        .evaluateAll((nodes) => nodes.map((x) => +x.dataset.skRow)),
      [5, 6, 7, 8, 9, 10, 11, 12],
    )
    await snap('planets')
    await choose(7)
    await snap('planet')
    await choose(18)
    await snap('moon')
    assert.match(await menu.innerText(), /卫星与行星球心距 180,212 km/)
    assert.equal(await p.locator('#sky-menu [data-kind=port]').count(), 2)
    assert.equal(await p.locator('#sky-menu [data-kind=gate]').count(), 0)
    await key('Escape')
    await count(8)
    await choose(10)
    await choose(34)
    await snap('high')
    await tab('beacons')
    await count(4)
    await tab('stars')
    await count(9)
    await choose(112)
    await snap('group')
    await op('first')
    assert.equal(
      await p.locator('#sky-menu [data-sk-tab=gates]').getAttribute('aria-pressed'),
      'true',
    )
    await op('close')
    await off()
    assert.deepEqual(
      await p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.self.action,
      ]),
      [0, 0, 'idle'],
    )
    if (go) {
      await show()
      await op('warp')
      await wait(() => messages.self.action === 'cross')
      await off()
      await wait(
        () => messages.scene.sector.orbit === 34 && messages.self.action === 'idle',
        null,
        24000,
      )
      await show()
      await snap('from-gate')
      assert.equal(await focus(), '20')
      await tab('gates')
      await choose(34)
      // The survey drop has a constant radius, but the ship coasts while
      // the menu opens. Validate the drop from the wire and the readout
      // against the current frame, then require it to follow the ship.
      const first = await checkGateCoast(p, 0, gateKey(0, 16), 7.8)
      assert.equal(first.drop.exit, 100)
      const tracked = async before => {
        await wait(max => {
          const x = gateSamples.at(-1)
          if (!x || x.system !== 0 || x.distance >= max) return false
          return document.querySelector('.sk-readout em')?.textContent ===
            '本舰距门 ' + x.distance.toFixed(2) + ' km'
        }, before, 6000)
        const x = await p.evaluate(() => gateSamples.at(-1))
        assert.equal(x.gate, first.gate)
        assert(x.distance > 2.5 && x.distance < before)
        return x
      }
      const shown = await tracked(first.distance + .001)
      const later = await tracked(shown.distance - .02)
      assert(later.speed < shown.speed)
      console.log('gate coast, m', [first, shown, later].map(e => Math.round(e.distance * 1000)))
      await snap('door')
      await op('depart')
      await wait(() => messages.scene.sector.id === 16, null, 15000)
      await show()
      await snap('received')
      assert.match(await menu.innerText(), /30\.29 AU/)
      assert.equal(await p.evaluate(() => messages.scene.sector.orbit), gateWay(16, 0))
    } else
      for (const [w, h] of [
        [390, 844],
        [320, 560],
        [844, 390],
        [563, 320],
        [952, 635],
        [1536, 880],
      ]) {
        await resize(w, h)
        await p.waitForTimeout(116)
        await show()
        await snap(w)
        await tab('ports')
        await choose(18)
        await snap(w + '-moon')
        await click('#sky-menu [data-sk-anchor="18"]')
        await tab('gates')
        await snap(w + '-measuring')
        await op('reset')
        await tab('stars')
        await snap(w + '-stars')
        await key('Escape')
        await off()
      }
    assert.deepEqual(errors, [])
    console.log('PASS contextual sky index', flat, go)
  },
  { states: [{ Sector: 0 }], gpu: !flat, prepare: go ? watchGateArrivals : undefined },
)
