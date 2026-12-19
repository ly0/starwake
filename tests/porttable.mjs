import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { leg } from '../web/astrometry.js'
import { stars, portList } from '../web/galaxy.js'
const touch = process.argv.includes('--touch')
await game(
  async (pilot) => {
    const { p, wait, click, open, tab, snapshot, close } = await pilot(
      ...(touch ? [390, 844] : [1640, 960]),
    )
    const text = (q) => p.locator(q).innerText()
    const active = () => p.locator('[data-pair][aria-pressed=true]').getAttribute('data-pair')
    const choose = async (slot, n) => p.locator(slot).nth(n).click()
    const select = async (key) => {
      await click(`[data-pair="${key}"]`)
      assert.equal(await active(), key)
    }
    const shot = async (name) => {
      await p.mouse.move(5, 5)
      await p.waitForTimeout(220)
      const issues = await p.evaluate(() => {
        const problems = [],
          q = (s) => document.querySelector(s)
        for (const el of document.querySelectorAll(
          '#content,.chart-crumb,.port-board,.pg-summary,.pg-menu,.pg-diff,.pg-ops,.pg-ops div,.pg-lines,.pg-base div,.pg-controls,.pg-actions button,th,[data-pair]',
        )) {
          if (el.scrollWidth > el.clientWidth + 2)
            problems.push([el.className || el.nodeName, el.scrollWidth - el.clientWidth])
        }
        if (!q('.port-board')) return problems
        const rect = (e) => e.getBoundingClientRect()
        const box = q('.pg-scroll'),
          frame = rect(box)
        const current = rect(q('[data-pair][aria-pressed=true]')),
          corner = rect(q('.pg-scroll th'))
        if (current.left < corner.right - 2 || current.right > frame.left + box.clientWidth + 2)
          problems.push([
            'offscreen',
            corner.right,
            current.left,
            current.right,
            frame.left + box.clientWidth,
          ])
        if (box.scrollWidth > 1500) problems.push(['unbounded', box.scrollWidth])
        const bars = [...document.querySelectorAll('.pg-track i')].map((e) => [
          rect(e).width,
          Number(e.dataset.au),
        ])
        if (Math.abs(bars[0][0] - (bars[1][0] * bars[0][1]) / bars[1][1]) > 1)
          problems.push(['scale', bars])
        if (
          rect(q('.pg-actions')).top < rect(q('.pg-peer')).bottom - 1 &&
          rect(q('.pg-actions')).left < rect(q('.pg-peer')).right
        ) {
          const r = document.createRange()
          r.selectNodeContents(q('.pg-peer'))
          if (r.getBoundingClientRect().right > rect(q('.pg-actions')).left + 1)
            problems.push(['overlapping peer and action'])
        }
        return problems
      })
      await snapshot('pg-' + (touch ? 'tap-' : '') + name)
      console.log(name, issues)
      assert.deepEqual(issues, [])
    }
    await open('map')
    await tab('orbits')
    await wait(() => document.querySelector('.pg-open'))
    await shot('entry')
    await click('.pg-open')
    await wait(() => document.querySelector('.pg-ops'))
    await shot('first')
    assert.equal(await active(), '0-34')
    assert.match(await text('.pg-first'), /1,727,292,779 km/)
    assert.match(await text('.pg-second'), /5,843,113,050 km/)
    assert.match(await text('.pg-diff'), /27\.51 AU/)
    assert.equal(await p.locator('[data-pair]').count(), 42)
    assert.equal(await p.locator('td .pg-near').count(), 6)
    await click('.pg-pin')
    await select('18-34')
    assert.match(await text('.pg-diff'), /短 27,360 km/)
    await shot('tied')
    await click('.pg-swap')
    assert.equal(await active(), '0-34')
    assert.match(await text('.pg-diff'), /长 27,360 km/)
    await click('.pg-unpin')
    await choose('.pg-direction', 1)
    assert.equal(await p.locator('td .pg-near').count(), 7)
    assert.match(await text('.pg-ops'), /免耗电容/)
    await choose('.pg-value', 2)
    assert.equal((await text('[data-pair="0-34"] span')).trim(), '0')
    await choose('.pg-direction', 0)
    assert.equal((await text('[data-pair="0-34"] span')).trim(), '28')
    await choose('.pg-value', 1)
    assert.equal((await text('[data-pair="0-34"] span')).trim(), leg(0, 0, 34).time.toFixed(1))
    // 13 ticks of alignment plus the asymmetric flight, both in 0.2 s steps.
    assert.equal(leg(0, 0, 34).time, 21.2)
    await choose('.pg-value', 0)
    await select('12-34')
    await shot('far')
    for (const [width, height] of touch
      ? [
          [360, 800],
          [320, 640],
          [850, 390],
          [390, 844],
        ]
      : [
          [1280, 800],
          [1024, 720],
          [819, 700],
          [690, 540],
          [480, 810],
          [390, 844],
          [320, 640],
          [850, 390],
        ]) {
      await p.setViewportSize({ width, height })
      await shot('n' + width)
    }
    await p.setViewportSize(touch ? { width: 390, height: 844 } : { width: 1220, height: 850 })
    const focus = async () => p.locator('[data-pair][aria-pressed=true]').focus()
    if (!touch) {
      await focus()
      for (const [k, expected] of [
        ['End', '12-38'],
        ['Home', '12-32'],
        ['ArrowDown', '18-32'],
        ['ArrowRight', '18-33'],
        ['ArrowUp', '12-33'],
        ['ArrowLeft', '12-32'],
      ]) {
        await p.keyboard.press(k)
        assert.equal(await active(), expected)
        assert.equal(await p.evaluate(() => document.activeElement.dataset.pair), expected)
      }
    } else {
      await p.locator('.pg-scroll').evaluate((el) => (el.scrollLeft = el.scrollWidth))
      await p.locator('[data-pair="20-38"]').tap()
      assert.equal(await active(), '20-38')
      await shot('edge')
    }
    await click('.pg-back')
    await wait(() => document.querySelector('.local-sky canvas'))
    await close()
    if (await p.locator('#overview.collapsed').count()) await click('[data-act=collapseList]')
    await click('#tabs [data-filter=system]')
    if (touch) {
      await p.locator('#rows [data-address="64"]').tap()
      await p.locator('#commands [data-flyto=other]').tap()
    } else {
      await p.locator('#rows [data-address="64"]').click({ button: 'right' })
      await click('#context [data-flyto=other]')
    }
    await wait(() => document.querySelector('.chart-crumb b')?.innerText === '烬海')
    await click('.pg-open')
    assert.equal(await p.locator('.port-board').getAttribute('data-grid'), '64')
    assert.equal(
      await p.locator('[data-pair]').count(),
      portList(64).length * stars[64].gates.length,
    )
    assert.match(await text('.pg-info'), /异地查阅/)
    assert.equal(
      await p.locator('.pg-actions [data-do=setOrbit],.pg-actions [data-do=mooring]').count(),
      0,
    )
    await shot('remote')
    await click('.pg-here')
    assert.equal(await p.locator('.port-board').getAttribute('data-grid'), '0')
    assert.equal(await active(), '0-34')
    await choose('.pg-direction', 1)
    await click('.pg-chart')
    await wait(() => document.querySelector('.orbit-ruler')?.textContent.includes('11.55 AU'))
    assert.deepEqual(
      await p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.self.action,
      ]),
      [0, 0, 'idle'],
    )
    console.log('PASS grid, ruler, pinned comparison, units, handoff, remote inspection', touch)
  },
  { touch },
)
