import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const mobile = process.argv.includes('--touch')
const flat = process.argv.includes('--chart')
const [width, height] = mobile ? [393, 844] : [1540, 935]
const which = mobile ? 'rescue-touch' : flat ? 'rescue-chart' : 'rescue-flight'
const way = mobile ? 18 : 0
const order = mobile ? [2] : flat ? [1] : [0, 1, 2]
const startCredits = 28500
await game(
  async (pilot) => {
    const { p, wait, snapshot } = await pilot(width, height, 0)
    const shot = (title) => snapshot(which + '-' + title)
    const click = (q) => (mobile ? p.locator(q).first().tap() : p.locator(q).first().click())
    const button = (action) => '#rescue [data-rx="' + action + '"]'
    const command = (name) => click(button(name))
    const seat = (i) => '#rescue [data-slot="' + i + '"]'
    const settle = () => p.waitForTimeout(350)
    const fits = async () => {
      const error = await p.evaluate(() => {
        const root = document.querySelector('#rescue')
        const box = root.getBoundingClientRect()
        if (
          !box.width ||
          box.left < 0 ||
          box.top < 0 ||
          box.right > innerWidth ||
          box.bottom > innerHeight ||
          root.scrollWidth > root.clientWidth + 1
        )
          return [box.toJSON(), root.scrollWidth, root.clientWidth]
        for (const btn of root.querySelectorAll('button')) {
          const b = btn.getBoundingClientRect()
          if (!b.width || btn.disabled) continue
          if (b.right > box.right + 1 || b.left < box.left - 1 || btn.scrollWidth > btn.clientWidth + 1)
            return [btn.outerHTML, b.toJSON(), box.toJSON()]
          if (b.bottom > box.bottom || b.top < box.top) continue
          if (!btn.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)))
            return btn.outerHTML
        }
      })
      assert.equal(error, undefined, JSON.stringify(error))
    }
    if (mobile) {
      await click('nav [data-page=tasks]')
      await click('.paneTabs [data-tab=rescue]')
    } else {
      await p.keyboard.press('Alt+k')
      await fits()
      await command('brief')
    }
    await wait(() => document.querySelector('.rescue-office .rx-contracts'))
    assert((await p.locator('.rx-contracts').innerText()).includes('110 m/s'))
    await settle()
    await shot('brief')
    await click('.rescue-office [data-action=rescueDesk]')
    await fits()
    await command('answer')
    await wait(() => messages.scene.rescue?.id && document.querySelector('#rescue').dataset.target)
    const id = await p.evaluate(() => messages.scene.rescue.id)
    assert.equal(await p.evaluate(() => messages.scene.sector.orbit || 0), way)
    assert.equal(
      await p.evaluate(() => messages.scene.entities.find((e) => e.id === messages.scene.rescue.id).variant),
      4,
    )
    await fits()
    assert(await p.locator(seat(0)).isDisabled())
    await command('follow')
    await wait(
      (id) => messages.self.action === 'hold' && messages.self.target === id && messages.self.orbitKm === 3,
      id,
    )
    await settle()
    await fits()
    await shot('closing')
    await command('fold')
    assert(!(await p.locator(seat(0)).isVisible()))
    await command('fold')
    if (!mobile && !flat) {
      await command('vectors')
      assert(await p.locator('#passing').isVisible())
      await p.keyboard.press('Escape')
      assert(!(await p.locator('#passing').isVisible()))
      assert(await p.locator('#rescue').isVisible())
    }
    let mask = 0,
      people = 0,
      pay = 0
    for (const i of order) {
      await wait((q) => !document.querySelector(q).disabled, seat(i), 46000)
      await fits()
      await click(seat(i))
      await wait((i) => messages.scene.rescue.pods[i].owner === messages.self.id, i)
      const b = catalog.rescue.pods[i]
      await wait((i) => messages.scene.rescue.pods[i].time >= 10 && messages.scene.rescue.pods[i].point, i)
      if (!flat)
        await wait((i) => Number(document.querySelector('[data-lifeboats]')?.dataset.lifeboats || 0) & (1 << i), i)
      await p.waitForTimeout(b.seconds * 470)
      await fits()
      if (flat) {
        const side = p.locator('.rx-podplot')
        assert(await side.isVisible())
        assert(
          await side.evaluate((c) =>
            c
              .getContext('2d')
              .getImageData(0, 0, c.width, c.height)
              .data.some((b) => b > 64),
          ),
        )
      }
      await shot('capsule-' + i)
      await wait((i) => messages.scene.rescue.pods[i].done, i, 16000)
      mask |= 1 << i
      people += b.people
      pay += b.pay
      await wait((mask) => messages.brief.career.rescue?.mask === mask, mask)
      assert.equal(await p.evaluate(() => messages.self.credits), startCredits)
    }
    await fits()
    await shot('boarded')
    await command('dock')
    await wait(() => messages.self.docked, null, 42000)
    await settle()
    await fits()
    assert(await p.locator(button('deliver')).isEnabled())
    if (!mobile) assert.equal(await p.locator('.dock-rescue').count(), 1)
    await shot('arrival')
    // The decision to deliver remains explicit after rejoining the game.
    if (!flat) {
      await p.reload()
      await wait((n) => messages.brief?.career?.rescue?.mask === n && messages.self?.docked, mask, 25000)
      if (mobile) await p.keyboard.press('Alt+k')
      else await click('.dock-rescue')
      await fits()
    }
    await command('deliver')
    await wait((n) => messages.brief.career.rescue.saved === n, people)
    await wait((m) => messages.self.credits === m, startCredits + pay)
    await settle()
    await shot('paid')
    const ledger = await p.evaluate(() => messages.brief.career.rescue)
    assert(!ledger.mask && !ledger.incident && ledger.ready > 0)
    assert(!(await p.locator(button('deliver')).isVisible()))
    await command('close')
    assert(!(await p.locator('#rescue').isVisible()))
    console.log('PASS', which, way, id, people, 'rescued, paid', pay, flat ? 'chart' : '3D + reload')
  },
  { gpu: !flat, touch: mobile, states: [{ Orbit: way, Docked: mobile }] },
)
