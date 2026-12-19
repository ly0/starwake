import { game } from './harness.mjs'
import { stars, portAt, stationName, offices } from '../web/galaxy.js'
import assert from 'node:assert/strict'
// Same solar system, different stations. No test commands bypass travel.
const stock = Array(18).fill(0)
stock[12] = 32
const target = stars[0].ways.findIndex((w) => w[5] === 2),
  port = portAt(0, target)
const states = [{ Docked: true, Career: { items: stock } }, { Docked: true }]
await game(
  async (pilot) => {
    const [owner, captain] = await Promise.all([pilot(1472, 894, 0), pilot(1472, 894, 1)])
    const choose = async (a, name) =>
      a.p.locator('.freightMenu').getByText(name, { exact: true }).click()
    const receipt = (a) => a.click('#checkAction [data-do=yes]')
    for (const a of [owner, captain]) {
      await a.open('tasks')
      await a.tab('freight')
    }
    await choose(owner, '委托运输')
    await owner.p.fill('#haulUnits', '20')
    await owner.p.fill('#haulPay', '3400')
    await owner.p.locator('.portPills button').filter({ hasText: offices[2].name }).click()
    await owner.action('offerShipment')
    await receipt(owner)
    await owner.wait((n) => messages.freight?.owned?.[0]?.dest === n, port)
    await captain.wait((n) => messages.freight?.local?.[0]?.dest === n, port)
    await captain.click('[data-mode=accept]')
    await receipt(captain)
    await captain.wait(
      (n) => messages.freight?.active?.dest === n && messages.self.sealed === 20,
      port,
    )
    await captain.click('.freightReceipt [data-go=map]')
    await captain.wait(
      (i) => document.querySelector('.orbital-row.chosen')?.dataset.way === String(i),
      target,
    )
    await captain.wait(
      () =>
        document.querySelector('.local-sky canvas')?.getContext('2d').getImageData(15, 15, 1, 1)
          .data[2] > 0,
    )
    await captain.snapshot('berth-travel')
    await captain.action('mooring')
    await captain.wait(() => messages.self.action === 'cross')
    await captain.wait(
      (i) => messages.scene.sector.orbit === i && messages.self.docked,
      target,
      28000,
    )
    await captain.snapshot('berth-arrival')
    await captain.p.reload()
    await captain.wait(
      (i) =>
        messages.scene?.sector?.orbit === i && messages.self?.docked && messages.freight?.active,
      target,
    )
    assert.ok((await captain.p.locator('#services').textContent()).includes(stationName(0, target)))
    await captain.click('#tracked button')
    await captain.click('[data-mode=deliver]')
    await captain.wait(() => !messages.self.manifest && messages.self.credits === 31900)
    await owner.wait(() => messages.freight?.owned?.[0]?.state === 'arrived')
    await owner.click('[data-mode=claim]')
    await owner.wait(() => !messages.freight?.owned?.length)
    await owner.close()
    await owner.open('cargo')
    await owner.tab('assets')
    await owner.wait(
      (n) => messages.exchange?.assets?.some((a) => a.id === n && a.items[12] === 20),
      port,
    )
    assert.equal(await owner.p.evaluate(() => messages.exchange.vault[12]), 0)
    await owner.snapshot('berth-inventory')
    console.log(
      'PASS local shipment, off-planet docking, reconnect and settlement only in the designated warehouse',
    )
  },
  { states },
)
