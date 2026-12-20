import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
const mode = process.argv[2] || 'manual'
const fixture = await chartworld('radio-' + mode)
fixture.pilotNames = ['清河', '远光', '嘉月']
await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0, 1600, 1000)
    const b = await charter(pilot, 1, 1600, 1000)
    const c = await charter(pilot, 2, 1600, 1000)
    const data = async (u) => (await u.peek()).pages.stead
    const optics = async (observer, id, machinery, tag) => {
      await observer.wait(
        ([k, state]) => messages.scene?.entities.some((e) => e.variant === k && e.machinery === state),
        [id, machinery],
        12000,
      )
      if (!process.argv.includes('--gl')) return
      const p = observer.p
      const target = await p.evaluate((k) => messages.scene.entities.find((e) => e.variant === k).id, id)
      await p
        .locator('#rows [data-select="' + target + '"]')
        .first()
        .click({ timeout: 9000 })
      // V returns to the ship when a camera is already tracking this
      // installation. Stay on the same mounting throughout the transition.
      if ((await p.locator('#world').getAttribute('data-casting')) !== String(id))
        await p.keyboard.press('v')
      await observer.wait(
        (k) => document.querySelector('#world').dataset.casting === String(k),
        id,
        16000,
      )
      await p.mouse.move(762, 463)
      await p.waitForTimeout(1420)
      await p.keyboard.press('Control+F9')
      await observer.wait(() => document.body.classList.contains('clean-view'))
      await p.waitForTimeout(450)
      assert.equal(await p.locator('#world').getAttribute('data-casting'), String(id))
      await observer.snapshot(tag)
      await p.keyboard.press('Control+F9')
      await observer.wait(() => !document.body.classList.contains('clean-view'))
    }
    const shot = async (u, k) => {
      await u.p.waitForTimeout(150)
      await u.snapshot(k)
      const bad = await u.read(() =>
        [
          ...document.querySelectorAll(
            '.ct-window,.ct-posttabs,.nt-board,.nt-stations,.nt-meter,.nt-line,.nt-select,.nt-unit,.nt-advice,.nt-strength,.nt-stations .ct-pads,.ct-top,.ct-arc',
          ),
        ]
          .filter(
            (el) =>
              el.clientWidth &&
              el.scrollWidth > el.clientWidth + 3 &&
              window.getComputedStyle(el).overflowX !== 'auto',
          )
          .map((el) => [el.className, el.clientWidth, el.scrollWidth]),
      )
      assert.deepEqual(bad, [], k)
    }
    const sizes = async (u, k) => {
      for (const [width, height] of [
        [1220, 794],
        [880, 680],
        [390, 844],
        [340, 740],
        [1600, 1000],
      ]) {
        await u.p.setViewportSize({ width, height })
        await shot(u, k + '-' + width)
      }
    }
    const phase = async (u, key, timeout = 15000) =>
      u.wait(
        (s) =>
          document.querySelector('#nav-channel')?.dataset.wave === s &&
          !document.querySelector('#nav-channel').hidden,
        key,
        timeout,
      )
    const select = async (id) => {
      if ((await data(a)).current?.id !== id) await a.pick('chooseYard', id)
      await a.wait((n) => +document.querySelector('[data-radio]')?.dataset.radio === n, id)
    }
    const on = async (id, unit = 5401) => {
      await select(id)
      const q = await a.quote('yardEnable')
      assert(!q.blocked && q.key, q.blocked)
      if (unit === 5401) assert.match(q.warning, /5 分钟/)
      await a.sign('yardEnable')
    }
    const off = async (id) => {
      await select(id)
      await a.trade('yardDisable')
    }
    const visible = async (expected) =>
      b.wait(
        (ok) => !!messages.workshop?.pages.stead?.beacons?.routes?.some((x) => x.model === 5347) === ok,
        expected,
      )
    try {
      await a.shortcut('stead', 'o')
      await a.hit('postTab', '航路管制')
      await a.wait(() => document.querySelectorAll('.nt-line').length === 4)
      const list = (await data(a)).list
      const j = list
        .filter((o) => o.item === 5346)
        .map((o) => o.id)
        .sort((a, b) => a - b)
      assert.equal(j.length, 3)
      const lamp = list.find((o) => o.item === 5347)
      assert(lamp)
      await select(j[0])
      if (mode === 'siege') {
        await phase(c, 'blocked')
        await sizes(a, 'repair')
        await shot(c, 'suppression')
        await optics(c, 5346, 'active', 'array-on')
        assert.deepEqual(errors, [])
        assert.match(await a.p.locator('.nt-select').innerText(), /自动修复/)
        assert((await data(a)).current.wounds[0] === 2000000)
        assert.equal(await a.qFor('yardRepair').count(), 0)
        return
      }
      await b.shortcut('stead', 'o')
      await b.hit('postTab', '引擎跳跃')
      await visible(true)
      await b.wait(() => document.querySelector('.ct-arc'))
      const start = Date.now()
      if (mode !== 'spool') {
        await phase(c, 'clear')
        await on(j[0])
      }
      await phase(c, 'spooling')
      const left = (await data(a)).navigation.pending
      assert(left > 0)
      await shot(a, 'spool')
      await shot(c, 'field')
      await optics(c, 5346, 'preheat', 'array-prepare')
      await c.click('#nav-channel')
      await c.arrive('stead')
      await c.wait(() => document.querySelector('.nt-select'))
      assert.equal((await data(c)).current.id, j[0])
      assert.equal(await c.qFor('yardDisable').count(), 0)
      assert.equal((await data(c)).settings.fuel || 0, 0)
      await shot(c, 'public')
      await c.close()
      if (mode === 'manual') {
        await select(j[2])
        assert(await a.qFor('yardEnable').isDisabled())
        await off(j[0])
        await phase(c, 'clear')
        await visible(true)
        await on(j[1])
        await phase(c, 'spooling')
        await sizes(a, 'spooling')
        await off(j[1])
        await select(lamp.id)
        await a.hit('postTab', '装配与燃料')
        await a.wait(() => document.querySelector('[data-radio]'))
        await sizes(a, 'light')
        await shot(b, 'jump')
        await b.trade('yardSignal')
        await b.wait(
          (i) =>
            messages.scene?.sector?.id === i &&
            messages.scene.entities.some((e) => e.id.startsWith('yard-') && e.variant === 5347),
          lamp.realm,
        )
        await phase(b, 'clear')
        await b.close()
        await shot(b, 'landing')
        await optics(b, 5347, 'active', 'beacon-on')
      } else {
        await phase(c, 'blocked', mode === 'real' ? 320000 : 48000)
        const elapsed = Date.now() - start
        console.log('observed suppression after', elapsed, 'ms')
        if (mode === 'real') assert(elapsed > 297000 && elapsed < 315000)
        await visible(false)
        await optics(c, 5346, 'active', 'array-on')
        await a.wait(() => document.querySelector('.nt-stations[data-wave=blocked]'))
        await shot(a, 'locked')
        await select(lamp.id)
        await shot(a, 'unavailable')
        assert.equal((await data(a)).current.warm, false)
        assert(await a.qFor('yardEnable').isDisabled())
        await off(j[0])
        await phase(c, 'clear')
        await optics(c, 5346, 'standby', 'array-off')
        assert(!((await data(b)).beacons.routes || []).some((x) => x.model === 5347))
        await on(lamp.id, 5402)
        await visible(true)
        await shot(a, 'restored')
      }
      assert.deepEqual(errors, [])
      console.log('PASS radio', mode, 'three pilots')
    } catch (e) {
      for (const [u, k] of [
        [a, 'owner'],
        [b, 'ship'],
        [c, 'visitor'],
      ]) {
        console.log(
          k,
          await u.read(() => [
            messages.scene?.navigation,
            messages.workshop?.request,
            document.querySelector('#nav-channel')?.outerHTML,
            document.querySelector('.ct-window')?.innerText.slice(0, 470),
          ]),
        )
        await u.snapshot('error-' + k)
      }
      console.log('errors', errors)
      throw e
    }
  },
  { ...fixture, gpu: process.argv.includes('--gl') },
)
