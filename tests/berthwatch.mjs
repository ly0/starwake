// Two independent pilots, a visible launch, a real return, and natural expiry.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const seed = await chartworld('berthwatch')
const [a, b] = seed.pilotIds
const row = (id) => '#rows [data-select="' + id + '"]'
const seal = '#mooring-seal'
const more = '#mooring-detail:popover-open'
const lock = '#commands [data-act=lock]'
const menu = '#context:not([hidden]) [data-context=lock]'
const leg = '#services [data-act=castoff]'
const leave = '#services [data-act=undock]'

await game(
  async (pilot, errors) => {
    const [leader, observer] = await Promise.all([pilot(1600, 1000, 0), pilot(1280, 800, 1)])
    const { p, click, wait, snapshot } = leader
    for (const tab of [p, observer.p]) tab.setDefaultTimeout(12000)
    const detail = async () => {
      assert.equal(await p.locator(more).count(), 0)
      await click(seal)
      await p.locator(more).waitFor()
      const fit = await p.locator(more).evaluate((el) => {
        const rect = el.getBoundingClientRect()
        return (
          rect.x >= 0 &&
          rect.y >= 0 &&
          rect.right <= innerWidth &&
          rect.bottom <= innerHeight &&
          el.scrollWidth <= el.clientWidth + 1
        )
      })
      assert(fit)
    }
    const during = () =>
      wait(
        () =>
          messages.self?.portClock?.guard > 0 &&
          messages.self?.portClock?.hold > 0 &&
          !messages.self.docked,
      )
    const clock = () => p.evaluate(() => messages.self.portClock)
    try {
      await p.locator(leg).waitFor()
      await observer.wait(() => !!messages.self && !messages.self.docked)
      await click(leg)
      await during()
      await wait(() => messages.self.action === 'castoff' && messages.self.speed > 50)
      await detail()
      await snapshot('lane')
      await p.keyboard.press('Escape')
      await p.locator(more).waitFor({ state: 'hidden' })
      await p.keyboard.press('Control+Space')
      await wait(() => messages.self.action === 'idle' && messages.self.portClock?.guard)
      await observer.wait((id) => messages.scene.tethers?.[id]?.departure, a)
      assert.deepEqual(await observer.p.evaluate((id) => messages.scene.tethers[id], a), {
        departure: true,
      })
      await observer.p.locator(row(a)).first().click({ button: 'right' })
      assert(await observer.p.locator(lock).isDisabled())
      assert(await observer.p.locator(menu).isDisabled())
      assert.match(await observer.p.locator('#subject').innerText(), /离港保护/)
      await observer.snapshot('watch')
      await wait(() => !messages.self.portClock?.hold && messages.self.portClock?.guard > 0)
      await detail()
      await snapshot('clear')
      await p.keyboard.press('Escape')
      await p.keyboard.press('d')
      await wait(() => messages.self.docked && messages.self.portClock?.arrival, null, 42000)
      await detail()
      assert(await p.locator(leave).isDisabled())
      assert(await p.locator(leg).isDisabled())
      assert(await p.locator(more + ' [data-guard]').isHidden())
      await snapshot('handoff')
      await p.keyboard.press('Escape')
      await p.keyboard.press('Shift+E')
      await p.waitForTimeout(800)
      assert((await clock())?.arrival)
      await wait(
        () => !messages.self.portClock && document.querySelector('#services [data-act=undock]:enabled'),
      )
      await click(leave)
      await during()
      await click(row(b))
      assert.match(await p.locator(lock).getAttribute('title'), /开始锁定将解除离港保护/)
      await p.locator(lock).hover()
      await p.waitForTimeout(450)
      await snapshot('before')
      await click(lock)
      await wait(
        () =>
          !messages.self.portClock?.guard &&
          messages.self.portClock?.hold > 0 &&
          document.querySelector('#locks [data-contact]'),
      )
      await detail()
      await snapshot('open')
      await p.keyboard.press('Escape')
      await observer.wait((id) => !messages.scene.tethers?.[id], a)
      await observer.click(row(a))
      await observer.wait(() => document.querySelector('#commands [data-act=lock]:enabled'))
      await observer.click(lock)
      await observer.wait(() => !!document.querySelector('#locks [data-contact]'))
      await observer.snapshot('contact')
      await wait(() => !messages.self.portClock)
      await p.keyboard.press('d')
      await wait(() => messages.self.docked, null, 45000)
      await wait(
        () => !messages.self.portClock && document.querySelector('#services [data-act=undock]:enabled'),
      )
      await p.setViewportSize({ width: 1056, height: 720 })
      const start = Date.now()
      await click(leave)
      await during()
      await detail()
      await snapshot('compact')
      await wait(() => !messages.self.portClock?.hold && messages.self.portClock?.guard > 0)
      await wait(
        () =>
          !messages.self.portClock &&
          !document.querySelector('#mooring-seal') &&
          !document.querySelector('#mooring-detail:popover-open'),
        null,
        28000,
      )
      const elapsed = Date.now() - start
      assert(elapsed >= 28500 && elapsed <= 36000, elapsed + ' ms')
      console.log('two launches and returns, mutual locks, third launch elapsed ms', elapsed)
      assert.deepEqual(errors, [])
    } catch (err) {
      for (const [view, label] of [
        [leader, 'helm'],
        [observer, 'wing'],
      ]) {
        await view.snapshot(label)
        console.log(
          label,
          await view.p.evaluate(() => [
            messages.self?.action,
            messages.self?.portClock,
            document.querySelector('#jurisdiction')?.innerText,
            document.querySelector('#subject')?.innerText,
            document.querySelector('#mooring-detail')?.matches(':popover-open'),
          ]),
        )
      }
      throw err
    }
  },
  { ...seed, serverBinary: process.env.SW_SYSTEM_SERVER },
)
