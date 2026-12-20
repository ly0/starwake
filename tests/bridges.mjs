import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'

const mode = process.argv[2] || 'ready'
const fixture = await chartworld('relay-' + mode)
fixture.pilotNames = ['青岚', '泽河', '云川']
await game(
  async (pilot, errors) => {
    const a = await charter(pilot, mode === 'yard' ? 1 : 0, 1600, 1000)
    const y = async (u) => (await u.peek()).pages.stead
    const shot = async (u, k) => {
      await u.p.waitForTimeout(270)
      await u.snapshot(k)
      const issues = await u.read(() =>
        [
          ...document.querySelectorAll(
            '.ct-window,.rb-board,.rb-board header,.rb-layout,.rb-compact,.rb-detail,.rb-course,.rb-forecast,.rb-pass,.rb-zones,.rb-meter,.rb-leg',
          ),
        ]
          .filter((t) => t.clientWidth && t.scrollWidth > t.clientWidth + 3)
          .map((t) => [t.className, t.clientWidth, t.scrollWidth]),
      )
      assert.deepEqual(issues, [], k)
    }
    const enter = async (u) => {
      await u.shortcut('stead', 'o')
      await u.hit('postTab', '跃桥航线')
      await u.wait(() => document.querySelectorAll('[data-bridge]').length === 2)
    }
    const inspect = async (u, id) => {
      await u.click('[data-bridge="' + id + '"]')
      await u.wait(
        (n) =>
          messages.workshop.pages.stead.current?.id === n &&
          document.querySelector('.rb-detail')?.dataset.route === String(n),
        id,
      )
      await u.hit('relayInspect')
      await u.wait((n) => document.querySelector('[data-relay]')?.dataset.relay === String(n), id)
    }
    try {
      if (mode === 'anchor') {
        await a.shortcut('stead', 'o')
        await a.hit('postTab', '部署')
        await a.pick('base:select', 5349)
        await a.wait(() => messages.workshop.pages.stead.headings?.some((t) => t.star === 1346))
        assert(await a.qFor('yardDeploy').first().isDisabled())
        await a.pick('relayBearing', 1347)
        await a.wait(
          () =>
            messages.workshop?.request.node === 1347 &&
            !!document.querySelector('[data-cmd=quote][data-meta*=yardDeploy]:not(:disabled)'),
        )
        await a.p.locator('[data-ct=relayBearing]').scrollIntoViewIfNeeded()
        await shot(a, 'relay-anchor')
        const preview = await a.quote('yardDeploy')
        assert(
          preview.key && preview.wait === 2700 && preview.warning.includes('3.708'),
          JSON.stringify(preview),
        )
        await a.snapshot('relay-deploy')
        await a.sign('yardDeploy')
        await a.wait(
          () =>
            messages.workshop.pages?.stead?.current?.item === 5349 &&
            messages.workshop.pages.stead.settings?.drive?.bearing === 1347,
        )
        await shot(a, 'relay-building')
        console.log('PASS select heading, verify quote, deploy and observe anchoring service')
        assert.deepEqual(errors, [])
        return
      }
      await enter(a)
      const net = (await y(a)).routes
      const out = net.find((t) => t.outbound.from === 1090),
        back = net.find((t) => t.outbound.from === 1346)
      assert(out && back)
      if (mode === 'yard') {
        const b = await charter(pilot, 0, 1440, 900)
        await enter(b)
        assert.equal(out.paired, undefined)
        await inspect(a, back.outbound.id)
        await a.hit('postTab', '装配')
        await a.wait(() => document.querySelector('.ct-window')?.innerText.includes('内置桥接服务'))
        await shot(a, 'relay-idle')
        await a.trade('yardEnable')
        await a.wait(() => messages.workshop.pages.stead.transit?.paired)
        await shot(a, 'relay-online')
        await b.wait(() => messages.workshop.pages.stead.routes?.every((t) => !!t.paired))
        await shot(b, 'relay-paired')
        await a.trade('yardDisable')
        await b.wait(() =>
          messages.workshop.pages.stead.routes?.every((t) => t.problem?.includes('离线')),
        )
        await shot(b, 'relay-down')
        console.log(
          'PASS two independent corporations power up both sides, paired through real orders, observe closure',
        )
      } else {
        await a.click('[data-bridge="' + out.outbound.id + '"]')
        await a.wait(
          (n) => document.querySelector('.rb-detail')?.dataset.route === String(n),
          out.outbound.id,
        )
        const pass = a.p.locator('.rb-pass button').first()
        if (mode === 'loss') {
          assert(out.outbound.zone === 5 && out.outbound.cost === 60000 && out.outbound.wait)
          assert(await pass.isDisabled())
          await shot(a, 'relay-wait')
          await a.close()
          await a.open('guild')
          await a.tab('alliance')
          await a.wait(() => messages.social?.origin === 3 && document.querySelector('.pact-board'))
          await a.click('.pact-board [data-kind="9"]')
          await a.wait(
            () => messages.social?.treaty?.defense?.vacant && document.querySelector('.sov-report'),
          )
          await a.snapshot('relay-loss')
          console.log('PASS vacancy + cost at the farthest rate, charge ETA, blocked travel')
        } else {
          assert(out.outbound.cost === 8000 && back.outbound.cost === 0)
          await a.input('relayQty', 140)
          await a.wait(() => document.querySelector('.rb-forecast p')?.innerText.includes('1,120 TJ'))
          await shot(a, 'relay-board')
          await a.input('relayQty', 200)
          await a.wait(() => document.querySelector('.rb-forecast p')?.innerText.includes('分批'))
          await a.input('relayQty', 1)
          for (const [width, height] of [
            [1024, 768],
            [760, 740],
            [412, 880],
            [340, 700],
          ]) {
            await a.p.setViewportSize({ width, height })
            await shot(a, 'relay-' + width)
          }
          await a.p.setViewportSize({ width: 1600, height: 1000 })
          const b = await charter(pilot, 1, 1600, 1000)
          await enter(b)
          await b.click('.rb-board>header [data-go=map]')
          await b.wait(
            () =>
              document.querySelector('.route-controls select')?.value === 'bridges' &&
              messages.atlas?.bridges?.length === 2,
          )
          await b.p.waitForTimeout(1300)
          await b.wait(() => document.querySelector('[data-bridge-star] [data-nav=bridge]'))
          await b.snapshot('relay-map')
          await b.click('[data-bridge-star] [data-nav=bridge]')
          await b.wait(
            (n) => document.querySelector('.rb-detail')?.dataset.route === String(n),
            back.outbound.id,
          )
          await inspect(a, out.outbound.id)
          await shot(a, 'relay-port')
          await pass.click()
          await a.wait(() => document.querySelector('#checkAction [data-do=yes]'))
          const confirm = await a.p.locator('#checkAction').innerText()
          assert(
            confirm.includes('8 TJ') &&
              confirm.includes(mode === 'oneway' ? '返程受限' : '返程预计 0 TJ'),
            confirm,
          )
          await a.snapshot('relay-confirm')
          await a.click('#checkAction [data-do=yes]')
          await a.wait(() => messages.scene.sector.id === 1346)
          await a.close()
          await a.wait(() => messages.scene.reception?.[messages.self.id])
          await a.p.waitForTimeout(1250)
          await a.snapshot('relay-arrived')
          const here = await a.read(() =>
            messages.scene.entities.find((e) => e.variant === 5349 && !e.remote),
          )
          assert(here?.face?.length === 2, JSON.stringify(here))
          await a.click('#veil-open')
          await a.wait(() =>
            document.querySelector('#shade-panel[open]')?.innerText.includes('跃桥抵达保护'),
          )
          await a.snapshot('relay-shield')
          await a.click('#shade-panel [data-veil=ask]')
          await a.click('#shade-panel [data-veil=reveal]')
          await a.wait(() => !messages.scene.reception?.[messages.self.id])
          await b.wait(() =>
            messages.workshop.pages?.stead?.routes?.some((r) => r.passes === 1 && r.last === 8000),
          )
          console.log('PASS shield released, opposing operator saw the energy debit and transfer')
          console.log(
            'PASS ' +
              mode +
              ' committed directional rate, actual sector transfer, cloak, map, responsive bridge desk 340–1600',
          )
        }
      }
      assert.deepEqual(errors, [])
    } catch (e) {
      console.log(
        'failed state',
        await a.read(() => [
          messages.scene?.sector?.id,
          messages.workshop?.request,
          document.querySelector('.ct-window')?.innerText.slice(-728),
          messages.survey?.status,
        ]),
      )
      await a.snapshot('failure')
      console.log(errors)
      throw e
    }
  },
  { ...fixture, gpu: process.argv.includes('--gl') },
)
