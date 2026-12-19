import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot, close } = await pilot(1660, 960, 0)
    p.on('pageerror', (e) => console.error(e.stack))
    const root = p.locator('#way-glass')
    const op = (key) => click('#way-glass [data-glass=' + key + ']')
    const key = (k) => p.keyboard.press(k)
    const point = async (name, i) => {
      await wait(
        ([i]) => document.querySelector('#way-glass:not([hidden])')?.dataset.way === String(i),
        [i],
      )
      await p.mouse.move(162, 640)
      await p.waitForTimeout(650)
      const data = await root.evaluate((r) => [
        r.dataset.origin,
        r.dataset.way,
        r.dataset.pin,
        r.dataset.covered,
        r.dataset.offaxis,
        r.querySelector('[data-glass=list]').innerText,
      ])
      console.log(name, data)
      await snapshot('glass-' + name)
      assert.deepEqual(
        await p.evaluate(() => [messages.scene.sector.id, messages.scene.sector.orbit || 0]),
        [0, 0],
      )
      return data
    }
    await click('#overview [data-act=wayGlass]')
    const data = await point('open', 34)
    assert.match(data[5], /11\.55 AU/)
    await op('center')
    await p.waitForTimeout(1500)
    const aligned = await point('aim', 34)
    assert.equal(aligned[2], 'sky')
    await op('ports')
    await point('port', 18)
    await key('ArrowDown')
    await p.waitForTimeout(1200)
    const moon = await point('moon', 18)
    assert.equal(moon[3], 'yes')
    assert.match(moon[5], /遮挡/)
    assert.match(moon[5], /179,316 km/)
    assert.match(await root.locator('.wg-delta').innerText(), /179,311 km/)
    assert.equal(await root.locator('.wg-active.wg-hidden i').isVisible(), true)
    await op('all')
    await point('many', 18)
    await op('gates')
    await point('gates', 34)
    await op('map')
    await wait(() => document.querySelector('.orbit-separation')?.innerText.includes('11.55 AU'))
    await snapshot('glass-chart')
    await close()
    await point('returned', 34)
    await op('list')
    await wait(() => !document.querySelector('#sky-menu').hidden)
    assert.equal(
      await p.locator('#sky-menu [data-sk-row="34"][aria-pressed=true]').isVisible(),
      true,
    )
    await snapshot('glass-list')
    await key('Escape')
    await point('reset', 34)
    await op('center')
    await p.waitForTimeout(1430)
    for (const width of [
      1920, 1440, 1280, 1024, 920, 900, 860, 768, 650, 640, 568, 552, 430, 390, 360, 320,
    ]) {
      const height =
        width > 899
          ? Math.max(610, Math.round(width * 0.5625))
          : width > 649
            ? 827
            : width >= 552
              ? Math.round(width * 0.65)
              : width === 320
                ? 640
                : 820
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(260)
      await op('center')
      await p.waitForTimeout(1030)
      const v = await root.evaluate((r) => {
        const b = r.querySelector('.wg-shelf').getBoundingClientRect()
        const clipped = [...r.querySelectorAll('.wg-shelf button:not([hidden])')]
          .filter((x) => x.clientWidth + 2 < x.scrollWidth)
          .map((x) => x.dataset.glass)
        const bad = [...r.querySelectorAll('.wg-shelf button:not([hidden])')]
          .filter((x) => {
            const a = x.getBoundingClientRect()
            return !x.contains(document.elementFromPoint(a.x + a.width * 0.5, a.y + a.height * 0.5))
          })
          .map((x) => x.dataset.glass)
        const stack = [...r.querySelectorAll('.wg-site:not([hidden])')].map((x) => x.dataset.wgWay)
        return {
          clipped,
          bad,
          stack,
          box: [b.x, b.y, b.width, b.height].map(Math.round),
          pin: r.dataset.pin,
        }
      })
      console.log(width, JSON.stringify(v))
      assert.deepEqual(v.clipped, [])
      assert.deepEqual(v.bad, [])
      assert.equal(v.pin, 'sky')
      await snapshot('glass-size-' + width)
    }
    await key('Escape')
    assert.equal(await root.isVisible(), false)
    assert.deepEqual(errors, [])
    console.log('PASS basic in-space addresses')
  },
  { states: [{ Sector: 0 }] },
)
