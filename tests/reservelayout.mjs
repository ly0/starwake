// The instrument stays available to keyboard users at desktop sizes.
// A partially visible tooltip must never change the stats hit area.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const heavy = process.argv.includes('--heavy')
const scene = await chartworld(heavy ? 'ship-system/battery' : 'sunforgeTitan')
const sizes = [
  [2560, 1440],
  [1920, 1080],
  [1680, 1050],
  [1440, 900],
  [1366, 768],
  [1280, 720],
  [1152, 720],
  [1024, 640],
  [965, 604],
  [900, 546],
  [899, 768],
  [768, 1024],
  [390, 844],
]
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1728, 1012, 0)
    const stats = p.locator('.vitals .stats')
    const tip = p.locator('#reserve-meter')
    try {
      await wait(
        () =>
          document.querySelector('#dc-open:not([hidden])') &&
          document.querySelector('#modules.independent'),
      )
      await p.keyboard.press('Tab')
      await stats.focus()
      await tip.waitFor({ timeout: 2400 })
      assert.equal(await stats.getAttribute('aria-describedby'), 'reserve-meter')
      await snapshot('keyboard')
      if (heavy) {
        const cap = await p.evaluate(() => messages.brief.batteries?.capacity)
        assert(cap > 100)
        const shown = await tip.locator('[data-layer=energy] span').textContent()
        assert(shown.endsWith(' / ' + cap.toLocaleString('en-US') + ' GJ'), shown)
        console.log('heavy GJ', shown)
      }
      await p.keyboard.press('Escape')
      assert(!(await tip.isVisible()))
      await p.keyboard.press('Tab')
      await p.mouse.move(480, 355)
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height })
        const item = p.locator('#hull')
        if (!(await item.isVisible())) {
          assert.equal(await tip.isVisible(), false)
          assert(width < 900)
          continue
        }
        await item.hover()
        if (width < 900) {
          await p.waitForTimeout(365)
          assert.equal(await tip.isVisible(), false)
          await p.mouse.move(120, 40)
          continue
        }
        await tip.waitFor({ timeout: 1700 })
        const report = await p.evaluate(() => {
          const box = document.getElementById('reserve-meter')
          const rect = box.getBoundingClientRect()
          const stats = document.querySelector('.vitals .stats').getBoundingClientRect()
          const issues = []
          if (
            rect.y < 0 ||
            rect.bottom > innerHeight ||
            rect.x < 0 ||
            rect.right > innerWidth ||
            rect.bottom > stats.y
          )
            issues.push('bounds')
          if (getComputedStyle(box).pointerEvents !== 'none') issues.push('interception')
          if (!box.querySelector('[data-layer=hull][data-focus]')) issues.push('missing focus')
          for (const n of box.querySelectorAll('.hp-row,header,strong,.hp-columns,footer,.hp-row>*')) {
            if (n.scrollWidth > n.clientWidth + 1)
              issues.push('overflow ' + n.tagName + ' ' + n.className + ' ' + n.innerText)
          }
          const max = messages.self.maxShield + messages.self.maxHull
          const hp = [...box.querySelectorAll('.hp-pool>div')].map((el) => Number(el.style.flexGrow))
          if (hp.length !== 3 || hp.reduce((a, b) => a + b, 0) !== max) issues.push('capacity')
          return { width: innerWidth, issues }
        })
        assert.deepEqual(report.issues, [], String(report.width))
        if ([1920, 1366, 900].includes(width)) await snapshot('reserves-' + width)
        await p.mouse.move(577, 180)
        await tip.waitFor({ state: 'hidden', timeout: 1100 })
      }
      await p.setViewportSize({ width: 1620, height: 920 })
      await stats.click({ button: 'right' })
      await click('#damage-desk [data-dc=watch]')
      const rule = p.locator('input[aria-label="电容告警阈值"]')
      await rule.focus()
      await p.keyboard.press('End')
      await wait(() => document.querySelector('#energy .reserve-limit').style.left === '99%')
      await click('#damage-desk [data-dc=defaults]')
      await wait(() => document.querySelector('#energy .reserve-limit').style.left === '25%')
      assert.equal(await p.locator('#reserve-status').textContent(), '')
      await click('#damage-desk [data-dc=close]')
      await stats.hover()
      await tip.waitFor({ timeout: 2600 })
      await stats.click()
      await p.locator('dialog[open][data-page=ship]').waitFor({ timeout: 2000 })
      assert(!(await tip.isVisible()))
      assert.deepEqual(errors, [])
      console.log(
        'PASS reserve limits, keyboard, focus, both mouse buttons, dense and compact',
        sizes.length,
      )
    } catch (e) {
      await snapshot('reservelayout-failed')
      console.error(await tip.innerText().catch(() => ''), errors)
      throw e
    }
  },
  { ...scene, gpu: false, pilotNames: ['临潮'], serverBinary: process.env.SW_SYSTEM_SERVER },
)
