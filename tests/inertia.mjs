// Real commands and server ticks on a disposable world. Never use the
// rendered curve to compute the expected physical motion.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const small = process.argv.includes('--small'),
  flat = process.argv.includes('--flat')
const tag = small ? 'touch-' : flat ? 'safe-' : ''
await game(
  async (pilot, errors) => {
    const { p, click, wait, open, close, action, snapshot } = await pilot(
      small ? 393 : 1728,
      small ? 852 : 1024,
      0,
    )
    const snap = (name) => snapshot('drive-' + tag + name)
    await wait(() => messages.brief.stats?.drive && !document.querySelector('#drive-tab')?.hidden)
    await p.waitForTimeout(1000)
    await snap('cockpit')
    if (small) await p.tap('#drive-tab')
    else await p.keyboard.press('Alt+a')
    await p.locator('#drive-console').waitFor()
    const order = async (n) => {
      await click('[data-thrust="' + n + '"]')
      await wait(
        (n) =>
          !n
            ? messages.self.action === 'idle'
            : messages.self.action === 'cruise' && Number(messages.self.target) === n,
        n,
      )
    }
    const stats = () =>
      p.evaluate(() => {
        const { self, scene } = messages
        const { x, y, z = 0 } = scene.entities.find((e) => e.id === self.id)
        return {
          v: self.speed,
          t: scene.frame,
          pos: [x, y, z],
          a: self.action,
          ui: +document.querySelector('#speed').innerText,
        }
      })
    const check = async () => {
      const issues = await p.evaluate(() =>
        Array.from(
          document.querySelectorAll('#drive-console,#drive-tab,#drive-console button,#drive-slider'),
        )
          .filter((el) => {
            const b = el.getBoundingClientRect()
            return (
              b.left < 0 ||
              b.right > innerWidth ||
              b.top < 0 ||
              b.bottom > innerHeight ||
              el.scrollWidth > el.clientWidth + 1
            )
          })
          .map((el) => [
            el.id || el.innerText,
            el.getBoundingClientRect().toJSON(),
            el.scrollWidth,
            el.clientWidth,
          ]),
      )
      assert.deepEqual(issues, [])
    }
    await check()
    await order(100)
    await wait(() => messages.self.speed >= 800)
    const first = await stats()
    assert(first.v > 0 && first.v < 1750)
    await wait(() => messages.self.speed > 1550)
    const final = await stats()
    assert.equal(final.ui, final.v)
    const dt = (final.t - first.t) / 5
    const expected = 1800 + (first.v - 1800) * Math.exp(-dt / 1.8)
    assert(Math.abs(final.v - expected) < 1.1, JSON.stringify({ first, final, expected }))
    const moved = (a, b) => Math.hypot(...a.pos.map((x, i) => x - b.pos[i])) * 1000
    const travel = 1800 * dt + (first.v - 1800) * 1.8 * (1 - Math.exp(-dt / 1.8))
    assert(Math.abs(moved(final, first) - travel) < 19, JSON.stringify({ travel, first, final }))
    await snap('acceleration')
    await order(50)
    await wait(() => messages.self.speed < 1220)
    const half = await stats()
    assert(half.v > 900)
    await check()
    if (small) {
      await order(0)
      await wait(() => messages.self.speed < 820 && messages.self.speed > 0)
      await snap('coast')
      assert.equal(await p.locator('#motion').innerText(), '滑行减速')
      return
    }
    await click('[data-aim="reverse"]')
    await wait(() => messages.self.speed < 420)
    const low = await stats()
    await wait(() => messages.self.speed > 800)
    const reversed = await stats()
    const dot = first.pos.reduce(
      (total, x, i) => total + (final.pos[i] - x) * (reversed.pos[i] - low.pos[i]),
      0,
    )
    assert(dot < 0, JSON.stringify({ low, reversed, dot }))
    await snap('reverse')
    await order(100)
    await click('#modules [data-act=boost]')
    await wait(() => messages.self.boostTicks > 0 && messages.self.speed > 2400)
    const hot = await stats()
    assert(hot.v < 3638 && hot.v > 1800)
    await snap('pulse')
    await wait(() => !messages.self.boost && messages.self.speed > 2400)
    await p.keyboard.press('Space')
    await wait(() => messages.self.action === 'idle' && messages.self.speed < 2350)
    const drift = await stats()
    assert(drift.v > 1100)
    assert.equal(await p.locator('#motion').innerText(), '滑行减速')
    await snap('coast')
    await wait(() => messages.self.speed < 350)
    const coast = await stats()
    const glide = drift.v * 1.8 * (1 - Math.exp(-(coast.t - drift.t) / 9))
    assert(Math.abs(moved(coast, drift) - glide) < 19)
    await p.keyboard.press('Escape')
    assert(await p.locator('#drive-console').isHidden())
    await open('ship')
    await p.locator('.paneTabs [data-tab=fitting]').click()
    await p.locator('.yard .shelf-item').nth(16).click()
    await wait(() => document.querySelector('.drive-profile')?.dataset.threshold === '2.2')
    await p.waitForTimeout(750)
    await snap('fin')
    await p.locator('.yard .shelf-item').nth(4).click()
    await wait(() => document.querySelector('.drive-profile')?.dataset.threshold === '3.4')
    await snap('plate')
    await close()
    console.log('PASS', tag, first, final, half, low, reversed, hot, drift, coast)
    assert.deepEqual(errors, [])
  },
  { states: [{}], gpu: !flat, touch: small },
)
