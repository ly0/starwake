// Only the pilot who submits a stock transfer can see its replay. Exercise
// two real accounts, mixed loads, the reversible controls and the exit paths.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const touch = process.argv.includes('--touch')
const still = process.argv.includes('--still')
const states = [
  {
    Docked: true,
    Cargo: 109,
    Career: { items: [0, 12, 122, ...Array(15).fill(0)], owned: 254, active: 2, chapter: 3 },
  },
  { Docked: true, Cargo: 17, Career: { chapter: 3 } },
]
await game(
  async (pilot, errors) => {
    const a = await pilot(touch ? 390 : 1650, touch ? 844 : 950, 0)
    const { p, wait, snapshot, open, close } = a
    if (still) await p.emulateMedia({ reducedMotion: 'reduce' })
    const q = (sel) => p.locator(sel)
    const click = async (sel) => (touch ? q(sel).tap() : q(sel).click())
    const input = q('#liftDesk input')
    const key = (k) => p.keyboard.press(k)
    const tool = (k) => click('[data-store=' + k + ']')
    const hoist = (k) => click('[data-hoist=' + k + ']')
    const visible = (sel) => q(sel).waitFor({ state: 'visible' })
    const absent = (sel) => q(sel).waitFor({ state: 'hidden' })
    const shot = async (label) => {
      await p.waitForTimeout(210)
      await snapshot((touch ? 'touch-' : still ? 'reduced-' : '') + label)
    }
    const stash = () =>
      p.evaluate(() => [
        messages.self.credits,
        messages.stores.rev,
        messages.stores.ship,
        messages.stores.vault,
        window.receipts,
      ])
    const seek = async (fraction) => {
      const box = await input.boundingBox()
      const x = box.x + box.width * fraction,
        y = box.y + box.height * 0.5
      if (touch) await p.touchscreen.tap(x, y)
      else await p.mouse.click(x, y)
      await visible('[data-hoist=play][aria-label=播放]')
    }
    const play = () => hoist('play')
    const other = await pilot(1220, 849, 1)
    await other.click('#services [data-act=bay-lift]')
    await other.p.locator('#liftDesk[data-phase=idle]').waitFor()
    await p.evaluate(() => {
      window.receipts = 0
      window.testOnSnapshot = (m) => {
        if (m.type === 'stores' && m.ref) window.receipts++
      }
    })
    await open('cargo')
    await wait(() => messages.stores?.used === 243)
    await tool('lift')
    await visible('#liftDesk[data-phase=idle]')
    if (touch) await hoist('store')
    await visible('#holdWindow[open] #moveQty')
    await tool('unload')
    await visible('#holdConfirm[open]')
    await click('#holdConfirm [type=submit]')
    await wait(
      () => messages.stores?.used === 0 && messages.stores.vault[2] === 122 && window.receipts === 1,
    )
    await visible('#liftDesk input')
    if (still) {
      await p.waitForTimeout(500)
      assert.equal(await input.inputValue(), '0')
      await play()
    }
    await wait(() => Number(document.querySelector('#liftDesk input').value) > 0.15)
    await play()
    const paused = await input.inputValue()
    await p.waitForTimeout(347)
    assert.equal(await input.inputValue(), paused)
    const inventory = await stash()
    await seek(0.091)
    assert.match(await q('.lift-line span').innerText(), /120 m³/)
    assert.match(await q('.lift-heading output').innerText(), /01.*03/)
    await shot('first-pallet')
    await seek(0.32)
    await visible('#liftDesk[data-phase=return]')
    await shot('empty-car')
    await hoist('wide')
    await seek(0.5)
    assert.match(await q('.lift-heading output').innerText(), /02.*03/)
    await shot('second-pallet')
    await hoist('wide')
    await seek(0.898)
    assert.match(await q('.lift-line span').innerText(), /3 m³/)
    await shot('last-pallet')
    if (touch) {
      await seek(0.962)
      await hoist('rate')
      await hoist('rate')
      await play()
    } else {
      await input.focus()
      await key('End')
    }
    await visible('#liftDesk[data-phase=done]')
    await visible('[data-hoist=play][aria-label=重播]')
    await play()
    await visible('#liftDesk[data-trip="0"]')
    await hoist('rate')
    await hoist('rate')
    await hoist('wide')
    await hoist('wide')
    assert.deepEqual(await stash(), inventory)
    assert.equal(await other.p.locator('#liftDesk').getAttribute('data-phase'), 'idle')
    assert.equal(await other.p.locator('#liftDesk input').isVisible(), false)
    await other.click('[data-hoist=close]')
    await other.open('cargo')
    await other.wait(() => messages.stores?.used === 17 && !messages.stores.vault.some(Boolean))
    await other.close()
    if (touch) await hoist('store')
    await click('[data-bin=vault] [data-item="2"]')
    await p.fill('#moveQty', '78')
    await tool('move')
    await wait(
      () => messages.stores.used === 78 && messages.stores.vault[2] === 44 && window.receipts === 2,
    )
    await seek(0.45)
    assert.match(await q('.lift-line strong').innerText(), /本港.*货舱/)
    assert.match(await q('.lift-line span').innerText(), /78 m³/)
    assert.match(await q('.lift-heading output').innerText(), /01.*01/)
    await shot('loading')
    await hoist('close')
    await absent('#liftDesk')
    if (await q('#holdWindow[open]').count()) await click('#holdWindow [data-frame=close]')
    await click('#services [data-act=bay-lift]')
    await visible('#liftDesk input')
    await hoist('close')
    await click('#services [data-act=undock]')
    await wait(() => !messages.self.docked)
    await absent('#liftDesk')
    assert.equal(await q('#liftDesk .lift-line span').textContent(), '')
    assert.equal(await p.evaluate(() => window.receipts), 2)
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      touch ? 'touch' : 'desktop',
      still ? 'reduced motion' : 'motion',
      '243 m³ in 3 pallets, 2 empty legs, pause, time seek, replay, 78 loaded, privacy, 2 receipts, undock clear',
    )
  },
  { states, touch },
)
