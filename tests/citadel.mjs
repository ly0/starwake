import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
import { mooring } from '../web/pier.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

function checkPierCache(site) {
  const xl = { citadel: site.id, dockName: site.name }
  const npc = { citadel: 0 }
  const orbit = Math.floor(site.port / 4096)
  const read = (way, self, cache) =>
    mooring({ scene: { sector: { id: 1, orbit: way } }, self, catalog }, cache)
  const home = read(0, npc)
  const berth = read(orbit, xl)
  assert.equal(home.slot, 1)
  assert.equal(berth.slot, site.port)
  assert.equal(read(orbit, xl, berth), berth)
  assert.equal(read(0, {}, home), home)
  assert.equal(read(0, undefined, home), home)
  assert.deepEqual(read(0, null, berth), home)
  assert.equal(mooring({ catalog, self: xl }, berth), null)
  assert.equal(mooring({ scene: {}, catalog }, home), null)
  assert.equal(read(orbit, undefined, home), null)
  assert.equal(read(orbit, null, berth), null)
  for (const previous of [home, berth]) {
    assert.equal(read(0, xl, previous), null)
    assert.equal(read(orbit, npc, previous), null)
  }
  assert.deepEqual(read(0, npc, { ...berth, way: 0 }), home)
  assert.deepEqual(read(orbit, xl, { ...home, way: orbit }), berth)
  assert.equal(read(orbit, { ...xl, dockName: '新港' }, berth).station, '新港')
  assert.equal(read(orbit, { ...xl, citadel: xl.citadel + 1 }, berth).citadel, xl.citadel + 1)
}

const stage = process.env.SW_WALK || 'citadel'
await game(
  async (pilot, errors) => {
    const { p, click, wait, close, snapshot, tab, open } = await pilot(1440, 900, 0)
    p.on('pageerror', (e) => console.log('client', e.stack))
    try {
      await wait(() => messages.self.class === 199 && messages.brief.citadels?.length)
      const site = await p.evaluate(() => messages.brief.citadels.find((x) => x.name === '鹭岛'))
      console.log('charted', site)
      assert.ok(site.owner && site.supply && site.port % 4096 === 1)
      checkPierCache(site)
      if (stage === 'citadel') {
        await wait(() => messages.self.docked && !messages.self.citadel)
        await snapshot('first')
        await p.keyboard.press('d')
        await wait(() => !messages.self.docked)
        // The station may already be selected on launch. D addresses that
        // station, while 5 explicitly requests an available XL berth.
        await wait(() => document.querySelector('#commands [data-act=returnXL]') || messages.self.action === 'idle')
        await p.keyboard.press('5')
        await wait(() => ['spool', 'cross'].includes(messages.self.action))
        await snapshot('route')
        await wait(() => messages.self.action === 'cross', null, 180000)
        await snapshot('warp')
        const leg = await p.evaluate(() => messages.self.inbound)
        assert.ok(leg.dock && leg.fall > leg.rise && leg.ticks > 60 && leg.gap > 0 && leg.exit > 0)
        await wait(() => messages.self.action === 'cross' && messages.self.phase >= 0.83, null, 180000)
        await snapshot('braking')
        if (leg.gap > 1100) {
          await wait(() => messages.self.action === 'dock' && messages.self.helm?.berth, null, 180000)
          assert.ok(await p.evaluate(() => !messages.self.docked && !messages.self.inbound))
          await snapshot('final-approach')
        }
      }
      if (stage === 'citadelapron') {
        await wait(() => messages.scene.entities.some((x) => x.kind === 'habitat'))
        await p.keyboard.press('Shift+o')
        await p.locator('#content [data-cmd=citadelDock]').first().waitFor()
        await snapshot('post')
        await wait(() => !messages.self.portClock?.hold)
        await click('#content [data-cmd=citadelDock]')
      }
      await wait(() => messages.self.citadel && messages.self.docked, null, 540000)
      const docked = async () =>
        wait(
          () =>
            messages.self?.citadel &&
            messages.self.docked &&
            document.querySelector('#services .sliphead strong')?.textContent === '鹭岛' &&
            document.querySelector('#services .berth-address [data-act=citadelVisit]') &&
            document.querySelector('#services .berth-address')?.dataset.port ===
              String(messages.brief?.citadels?.find((x) => x.id === messages.self.citadel)?.port),
        )
      await docked()
      for (const [width, height] of [
        [1440, 900],
        [390, 844],
        [1280, 720],
      ]) {
        await p.setViewportSize({ width, height })
        await p.waitForTimeout(1300)
        const face = await p.evaluate(() => [
          messages.self.class,
          messages.self.citadel,
          document.querySelector('#services').innerText.slice(0, 180),
          document.body.scrollWidth,
        ])
        console.log('interior', width, face)
        assert.equal(face[0], 199)
        assert.equal(face[1], site.id)
        if (face[3] > width + 1)
          console.log(
            'overflow',
            await p.evaluate(() =>
              [...document.querySelectorAll('body *')]
                .filter(
                  (x) =>
                    x.getBoundingClientRect().right > innerWidth + 1 && x.getBoundingClientRect().width > 0,
                )
                .slice(0, 12)
                .map((x) => [
                  x.tagName,
                  x.id,
                  x.className?.baseVal || x.className,
                  x.getBoundingClientRect().right,
                ]),
            ),
          )
        assert.ok(
          await p.evaluate(
            () => document.querySelector('#services').getBoundingClientRect().right <= innerWidth + 1,
          ),
        )
        await snapshot('inside-' + width)
      }
      for (const view of ['porthole', 'works', 'ship']) {
        await click('#services [data-act=bay-' + view + ']')
        await p.waitForTimeout(1600)
        await snapshot('view-' + view)
      }
      await click('#services [data-act=citadelVisit]')
      await wait(() => messages.workshop?.pages?.stead?.current?.id === messages.self.citadel)
      await snapshot('manager')
      await close()
      await open('ship')
      await tab('fleet')
      await wait(() => document.querySelector('[data-berth="199"]'))
      await snapshot('hangar')
      await close()
      await wait(() => !messages.self.portClock?.hold)
      await p.keyboard.press('d')
      await wait(() => !messages.self.docked && messages.scene.entities.some((x) => x.kind === 'habitat'))
      await p.waitForTimeout(1800)
      await snapshot('apron')
      await wait(() => !messages.self.portClock?.hold)
      await p.keyboard.press('d')
      await docked()
      await p.reload()
      await docked()
      assert.equal(await p.evaluate(() => messages.scene.sector.orbit), Math.floor(site.port / 4096))
      await wait(() => !messages.self.portClock?.hold)
      await click('#services [data-tab=fleet][data-item]')
      await wait(() => document.querySelector('.fitcard [data-do=passage]'))
      const visible = await p.locator('.fitcard [data-do=passage]').evaluate((el) => {
        const rect = el.getBoundingClientRect()
        return [0.1, 0.5, 0.9].every((x) =>
          [0.1, 0.5, 0.9].every((y) =>
            el.contains(document.elementFromPoint(rect.x + rect.width * x, rect.y + rect.height * y)),
          ),
        )
      })
      assert.ok(visible, 'the transfer button should be clickable without auto-scrolling the fitting card')
      await snapshot('shuttle')
      const assets = () =>
        p.evaluate(() => {
          const c = messages.brief.career
          return [c.owned, c.fleet, messages.self.credits]
        })
      const before = await assets()
      const ride = {
        item: Number(await p.locator('.fitcard [data-do=passage]').getAttribute('data-hull')),
        value: 1,
      }
      await click('.fitcard [data-do=passage]')
      await wait(() => document.querySelector('#port-ticket[open]'))
      assert.match(await p.locator('#port-ticket').innerText(), /自有舰/)
      assert.match(await p.locator('#port-ticket').innerText(), /0 CR/)
      assert.equal(await p.evaluate(() => !!messages.self.shuttle), false)
      const planned = async () => Number(await p.getAttribute('#port-ticket .passage-time', 'data-ticks'))
      const duration = await planned()
      assert(duration > 13)
      assert.ok((await p.innerText('#port-ticket .passage-time')).includes((duration / 5).toFixed(1) + ' s'))
      const checkArrival = async (pod) => {
        await wait(() => !!document.querySelector('#services .passenger-receipt'))
        const receipt = await p.innerText('#services .passenger-receipt')
        assert(receipt.includes((duration / 5).toFixed(1) + ' s'))
        assert(receipt.includes(pod ? '仅到站 · 当前为太空舱' : '已登上自有舰'))
        assert.equal(await p.locator('#services .dock-memo').count(), 0)
        assert.equal(await p.locator('#services .passenger-inflight').count(), 0)
        assert.equal(await p.evaluate(() => !!messages.self.dockEntry), false)
        return receipt
      }
      for (const [width, height] of [
        [320, 568],
        [390, 844],
        [1440, 900],
      ]) {
        await p.setViewportSize({ width, height })
        await p.waitForTimeout(250)
        assert.ok(await p.locator('#port-ticket').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
        await snapshot('passage-' + width)
      }
      await p.keyboard.press('Escape')
      await wait(() => !document.querySelector('#port-ticket'))
      await click('.fitcard [data-do=passage]')
      await click('#port-ticket [data-arrive=pod]')
      await wait(() => messages.self.shuttle?.podOnly && messages.self.shuttle?.ticks > 0)
      assert.equal(await p.evaluate(() => messages.self.shuttle.total), duration)
      await close()
      await wait(() => !!document.querySelector('#services .passenger-inflight'))
      assert.match(await p.innerText('#services .passenger-inflight'), /站间客运.+仅到站/)
      await snapshot('passage-inflight')
      await wait(() => messages.self.docked && !messages.self.citadel && !messages.self.shuttle, null, 35000)
      await wait(() => messages.self.class === 214 && messages.brief.career.active === 214)
      assert.match(await checkArrival(true), /留在/)
      await snapshot('pod-arrival')
      assert.deepEqual(await assets(), before)
      assert.equal(await p.evaluate((i) => messages.brief.career.berths[i], ride.item), 2)
      await wait(() => document.querySelector('#services [data-act="undock"]:enabled'), null, 18000)
      await click('#services [data-tab=fleet][data-item="199"]')
      await click('.fitcard [data-do=passage]')
      assert.equal(await planned(), duration)
      await click('#port-ticket [data-arrive=board]')
      await close()
      await docked()
      assert.match(await checkArrival(false), /出发港/)
      await wait(
        () => messages.self.class === 199 && document.querySelector('#services [data-act="undock"]:enabled'),
        null,
        18000,
      )
      await wait(() => !messages.self.portClock?.hold)
      await click('#services [data-tab=fleet][data-item]')
      await click('.fitcard [data-do=passage]')
      await click('#port-ticket [data-arrive=board]')
      await wait(() => !messages.self.shuttle?.podOnly && messages.self.shuttle?.ticks > 0)
      await close()
      await wait(() => messages.self.docked && !messages.self.citadel && !messages.self.shuttle, null, 35000)
      assert.equal(await p.evaluate(() => messages.self.class ?? 0), ride.item)
      assert.match(await checkArrival(false), /留在/)
      await snapshot('passage-receipt')
      await wait(
        () =>
          messages.brief.career.quays?.[199] &&
          document.querySelector('#services [data-tab=fleet][data-item="199"]'),
      )
      assert.equal(await p.locator('#services .berth-address').getAttribute('data-port'), String(ride.value))
      assert.equal(await p.locator('#services [data-act=citadelVisit]').count(), 0)
      assert.equal(await p.locator('#services [data-act=bay-nearest]').count(), 1)
      await click('#services [data-tab=fleet][data-item="199"]')
      await wait(() => document.querySelector('.fitcard [data-do=passage]'))
      await click('.fitcard [data-do=passage]')
      await click('#port-ticket [data-arrive=board]')
      await close()
      await docked()
      assert.deepEqual(await assets(), before)
      assert.equal(await p.evaluate(() => messages.self.class), 199)
      console.log(
        'PASS XL berth, exit, local docking, access panel, reload, round trip with two stationary ships',
        stage,
      )
      assert.deepEqual(errors, [])
    } catch (e) {
      console.log(
        'failure',
        errors.slice(0, 4),
        await p.evaluate(() => ({
          body: document.body.innerText.slice(-480),
          m: messages.self?.action,
          id: messages.self?.citadel,
          site: messages.scene?.sector?.orbit,
        })),
      )
      await snapshot('failed')
      throw e
    }
  },
  await chartworld(stage),
)
