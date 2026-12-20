import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import { show, check, observe, selectUnit } from './systempilot.mjs'

const seed = await chartworld('mandate')
seed.pilotNames = ['云帆', '临川', '北岛']
await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0, 1600, 1000)
    a.p.on('console', (entry) => {
      if (/THREE.WebGLProgram|VALIDATE_STATUS|shader error/i.test(entry.text()))
        errors.push(entry.text())
    })
    const contact = () => a.read(() => messages.scene.entities.find((e) => e.variant === 5129))
    const device = () => a.read(() => messages.self.systems?.runs?.find((r) => r.id === 8112))
    const panel = '#claim-readout:not([hidden])'
    const signal = panel + ' .mt-signal'
    const launch = async () => {
      await a.wait(() => document.querySelector('.ss-control [data-cmd=fire]:enabled'))
      await a.hit('fire', '校准并连续接管')
      await a.wait(() => document.querySelector('#dialog [data-do=yes]'))
      await a.snapshot('cost')
      await a.click('#dialog [data-do=yes]')
      await a.wait(() => messages.self?.systems?.runs?.some((r) => r.id === 8112 && r.delay && !r.tuned))
    }
    try {
      await a.wait(() => messages.scene?.entities?.some((e) => e.variant === 5129 && e.chain))
      const e = await contact()
      console.log('Neutral hub', e.id, e.rimM, e.chain)
      assert.equal(e.rimM, 45000)
      await a.shortcut('stead', 'o')
      const post = (await a.peek()).pages.stead.list.find((d) => d.item === 5129)
      assert(post.chain && !post.admin && !post.allowed && !post.corp)
      await a.click('[data-cmd=choosePost][data-site="' + post.id + '"]')
      await a.wait(() => document.querySelector('.mt-neutral'))
      await a.stable('trust')
      await a.hit('jump', '操作舰载接管链')
      await a.wait(() => document.querySelector('.ss-top') && messages.systemReadings)
      await a.set('设备目录')
      await a.pick('sysKind', 'mandate')
      for (let id = 8111; id <= 8116; id++) {
        if (!(await a.cmd('device').count())) await a.set('设备目录')
        await selectUnit(a, id)
        await a.wait(
          (k) =>
            document.querySelector(
              '.ss-scope [data-equipment="' + (k + 10000) + '"][data-mounted] canvas',
            ),
          id,
        )
        await check(a, 'type-' + id)
      }
      await a.set('拆解')
      await a.p.waitForTimeout(930)
      await check(a, 'parts')
      await a.set('合拢')
      if (!(await a.cmd('device').count())) await a.set('设备目录')
      await selectUnit(a, 8112)
      await a.close()
      await a.open('guild')
      await a.tab('frontier')
      await a.wait(() => document.querySelector('#content [data-go=ship]'))
      assert(!(await a.p.locator('#content [data-do=deploy]').count()))
      await a.snapshot('zone')
      await a.close()
      await a.p.keyboard.press('Alt+f')
      await a.wait(
        () => messages.brief?.batteries?.link?.unit === 8112 && document.querySelector('.ft-cap'),
      )
      const cycle = await a.read(() => messages.brief.batteries.link)
      assert.deepEqual([cycle.slot, cycle.steps, cycle.draw], [0, 600, 500])
      const drawer = a.p.locator('.ft-stat[data-key="cap"] [data-do=ftDraw]')
      if (!(await drawer.isVisible())) await a.click('.ft-stat[data-key="cap"] [data-do=ftFold]')
      await drawer.click()
      const drain = a.p.locator('.ft-fact.ft-load').filter({ hasText: '接管链' })
      await drain.waitFor({ state: 'visible' })
      assert.match(await drain.innerText(), /500 GJ\s*\/ 120 s/)
      assert.doesNotMatch(await a.p.locator('.ft-subline').first().textContent(), /undefined|null|NaN/)
      const roles = await a.read(async () => Object.keys((await import('/fitphysics.js')).roleLabels))
      const catalog = (await import('../internal/sim/catalog.json', { with: { type: 'json' } })).default
      for (const frame of catalog.frames)
        if (frame.role) assert.ok(roles.includes(frame.role), frame.role)
      await a.snapshot('capacitor')
      await a.close()
      await show(a)
      await a.pick('aimSystem', e.id)
      await a.wait(() => document.querySelector('.ss-control .mt-signal'))
      await check(a, 'before')
      await a.hit('link', '锁定目标')
      await a.wait(
        () => messages.systemReadings?.locked && messages.systemReadings?.slots[0]?.link?.need,
      )
      await check(a, 'ready')
      await launch()
      await check(a, 'charging')
      await a.close()
      await observe(a, 'mandate', 'exterior', 1300)
      assert((await device()).repeat)
      assert.match(await a.p.locator(signal).innerText(), /本舰校准/)
      await a.wait(() => document.querySelector('#claim-readout [data-beacon="tune"]'))
      assert.match(await a.p.locator(signal+' [data-beacon]').getAttribute('aria-label'),/校准白灯/)
      await a.click(panel + ' button')
      await a.wait(() => document.querySelector('.ss-control .ss-onair'))
      await check(a, 'flight')
      await a.close()
      if (process.argv.includes('--sustain') || process.argv.includes('--duel')) {
        const peer = await charter(pilot, 1, 1344, 876)
        await show(peer)
        await peer.pick('aimSystem', e.id)
        await peer.wait(() => document.querySelector('.ss-control .mt-signal'))
        await peer.hit('link', '锁定目标')
        await peer.wait(() => document.querySelector('.ss-control [data-cmd=fire]:enabled'))
        await peer.hit('fire', '校准并连续接管')
        await peer.click('#dialog [data-do=yes]')
        await peer.wait(() =>
          messages.self?.systems?.runs?.some((r) => r.id === 8112 && r.delay && !r.tuned),
        )
        await peer.close()
        await a.wait(() => messages.scene.fields?.filter((x) => x.kind === 'mandate').length === 2)
        await a.snapshot('dual')
        console.log('Two pilots calibrating')
        await a.wait(() => messages.scene.entities.some((e) => e.chain?.done > 1), null, 170000)
        await a.snapshot('tuned')
        await a.wait(() => messages.scene.entities.some((e) => e.chain?.factions === 2), null, 75000)
        const partial = (await contact()).chain.done
        await a.wait(() => document.querySelector('#claim-readout [data-beacon="halt"]'))
        await peer.wait(() => document.querySelector('#claim-readout [data-beacon="halt"]'))
        await a.snapshot('standoff')
        await peer.snapshot('second')
        await peer.p.keyboard.press('v')
        await peer.wait(() => document.querySelector('#world').dataset.casting === '5129')
        await peer.p.waitForTimeout(1500)
        await peer.snapshot('stalemate')
        await a.p.waitForTimeout(1350)
        assert.equal((await contact()).chain.done, partial)
        console.log('Contest', partial)
        await peer.click('#locks [data-contact="' + e.id + '"] [data-unlock]')
        await a.wait(
          (n) => messages.scene.entities.some((e) => e.chain?.done > n && e.chain?.factions === 1),
          partial,
        )
        await a.wait(() => document.querySelector('#claim-readout [data-beacon="claim"]'))
        if (process.argv.includes('--duel')) {
          // Recovery runs at five steps per second. A fast second pilot
          // can freeze the link with almost all 115 steps still to go.
          await a.wait(
            () => messages.scene.entities.some((e) => e.chain?.done >= 115),
            null,
            15000 + 200 * Math.max(0, 115 - partial),
          )
          await a.snapshot('resuming')
          await a.click(panel + ' button')
          await a.wait(() => document.querySelector('.ss-control .ss-onair'))
          await check(a, 'tuned-linked')
          await a.close()
          await a.p.keyboard.press('v')
          await a.p.waitForTimeout(1700)
          await a.snapshot('watch-structure')
          console.log('PASS restored capture with one party still connected')
          return
        }
        for (const n of [400, 1380, 2560]) {
          await a.wait((n) => messages.scene.entities.some((e) => e.chain?.done >= n), n, 350000)
          if (n === 400) {
            await a.p.keyboard.press('v')
            await a.wait(() => document.querySelector('#world').dataset.casting === '5129')
            await a.p.waitForTimeout(1550)
          }
          await a.snapshot('take-' + n)
          console.log('Connected', n, (await contact()).chain)
        }
        await a.wait(() => !!messages.scene.zone?.nexus, null, 170000)
        await a.snapshot('captured')
        const f = await a.read(() => messages.scene.zone)
        assert.equal(f.name, 'DUNE')
        const claimed = (await contact()).chain
        assert.equal(claimed.war.site,f.nexus)
        assert.equal(claimed.done || 0,0)
        assert(['open','closed'].includes(claimed.war.phase))
        assert(!(await device()) || (await device()).cold)
        await peer.wait(() => messages.scene.zone?.name === 'DUNE')
        console.log('PASS real-time claim and second client', f.name)
      } else {
        for (const [width, height] of [
          [1024, 768],
          [820, 688],
          [390, 844],
        ]) {
          await a.p.setViewportSize({ width, height })
          await a.p.waitForTimeout(240)
          await a.snapshot('hud-' + width)
          if (width === 390) {
            const mobile = await a.read(() => {
              const mission = document.querySelector('#mission').getBoundingClientRect()
              const lock = document.querySelector('#locks [data-contact]').getBoundingClientRect()
              const glance = document.querySelector('#claim-glance')
              const b = glance.getBoundingClientRect()
              return {
                covered: lock.left < mission.right && lock.top < mission.bottom,
                accessible: document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) === glance,
              }
            })
            assert.deepEqual(mobile, { covered: false, accessible: true })
          }
          const overflow = await a.read(() =>
            [...document.querySelectorAll('#claim-readout,.mt-signal,.mt-caption,.mt-facts')]
              .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 3)
              .map((el) => [el.className, el.scrollWidth, el.clientWidth]),
          )
          assert.deepEqual(overflow, [])
          if (width === 390) await a.click('#claim-glance')
          else await a.p.keyboard.press('Shift+f')
          await a.wait(() => document.querySelector('.ss-control .mt-signal'))
          await check(a, 'console-' + width)
          await a.close()
        }
        await a.p.setViewportSize({ width: 1600, height: 1000 })
        await a.click('#locks [data-contact="' + e.id + '"] [data-unlock]')
        await a.wait(() => messages.self.systems?.runs?.some((r) => r.id === 8112 && r.cold))
        assert(!(await device()).repeat)
        assert(!(await contact()).chain.done)
        await a.snapshot('cut')
      }
      console.log('PASS six optical modules, permissions, helm and custody')
      assert.deepEqual(errors, [])
    } catch (err) {
      console.error(
        'link test',
        await a.read(() => ({
          load: messages.scene?.sector?.id,
          target: messages.systemReadings?.target,
          unit: messages.systemReadings?.slots?.[0],
          running: messages.self?.systems?.runs,
          alert: messages.notice,
          info: document.querySelector('#subject')?.innerText,
          dlg: document.querySelector('.ss-control')?.innerText?.slice(0, 340),
          status: document.querySelector('#claim-readout')?.innerText,
          space: messages.scene?.entities?.map((o) => [o.kind, o.variant]).slice(0, 6),
        })),
        errors.slice(-2),
      )
      await a.snapshot('failure')
      throw err
    }
  },
  { ...seed, serverBinary: process.env.SW_SYSTEM_SERVER },
)
