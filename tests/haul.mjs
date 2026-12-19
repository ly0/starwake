import { game } from './harness.mjs'
import { portName } from '../web/galaxy.js'
import { strict as assert } from 'node:assert'
const stock = Array(18).fill(0)
stock[12] = 40
stock[2] = 20
const states = [{ Docked: true, Career: { items: stock } }, { Docked: true }]
await game(
  async (pilot) => {
    const [x, y] = await Promise.all([pilot(1460, 856, 0), pilot(1460, 856, 1)])
    const go = async (a) => {
      await a.open('tasks')
      await a.tab('freight')
    }
    const decide = (a) => a.click('#checkAction [data-do=yes]')
    const menu = (a, name) => a.p.locator('.freightMenu').getByText(name, { exact: true }).click()
    await go(x)
    await menu(x, '委托运输')
    await x.p.selectOption('#haulItem', '12')
    await x.p.fill('#haulUnits', '25')
    await x.p.fill('#haulPay', '3650')
    await x.p.fill('#haulDest', '64')
    await x.click('.portPills button')
    await x.snapshot('forwarder')
    await x.action('offerShipment')
    await decide(x)
    await x.wait(() => messages.freight?.owned?.[0]?.state === 'open' && messages.self?.credits === 24850)
    await x.wait(() => messages.brief?.career.items[12] === 15)
    await go(y)
    await y.wait(() => messages.freight?.local?.[0]?.units === 25)
    await y.snapshot('carriers')
    await y.click('[data-mode=accept]')
    await decide(y)
    await y.wait(() => messages.self?.sealed === 25 && messages.freight?.active?.dest === 64)
    assert.equal(await y.p.evaluate(() => messages.self?.credits), 28500 - 710)
    await x.wait(() => messages.freight?.owned?.[0]?.state === 'aboard')
    await y.snapshot('shipment')
    await y.close()
    await y.open('cargo')
    const bill = y.p.locator('#content [data-bin=ship] [data-store=freight]')
    await y.wait(() => !!document.querySelector('[data-store=freight] time')?.textContent)
    assert.match(await bill.innerText(), /保税货箱\s*25 m³/)
    assert((await bill.innerText()).includes(portName(64)))
    assert(await y.p.locator('#content [data-store=unload]').isDisabled())
    assert.equal(await y.p.locator('#content [data-bin=vault] [data-store=freight]').count(), 0)
    await y.snapshot('haul-sealed')
    await bill.click()
    await y.p.locator('.freightReceipt [data-go=map]').waitFor()
    await y.p.reload()
    await y.wait(() => messages.self?.sealed === 25 && messages.freight?.active?.dest === 64)
    await y.open('cargo')
    await bill.waitFor()
    assert((await bill.innerText()).includes(portName(64)))
    await y.close()
    await y.click('#tracked button')
    await y.click('.freightReceipt [data-go=map]')
    await y.click('.route-summary .btn')
    await y.wait(() => messages.self?.action === 'cross')
    const flight = await y.p.evaluate(() => messages.self.inbound.ticks * 200)
    await y.wait(() => messages.self?.action === 'jump', null, flight + 5000)
    await y.click('#modules [data-act=boost]')
    await y.wait(() => messages.scene.sector.id === 64, null, 30000)
    await y.dock()
    await y.click('#tracked button')
    await y.click('[data-mode=deliver]')
    await y.wait(() => !messages.self?.manifest && messages.self?.credits === 32150)
    await x.wait(() => messages.freight?.owned?.[0]?.state === 'arrived')
    await x.click('[data-mode=claim]')
    await x.wait(() => !messages.freight?.owned?.length)
    await x.close()
    await x.open('cargo')
    await x.tab('assets')
    await x.wait(() => messages.exchange?.assets?.length)
    const assets = await x.p.evaluate(() => messages.exchange.assets)
    assert.deepEqual(
      assets.map(({ id, items }) => [id, items[12]]),
      [[64, 25]],
    )
    await x.snapshot('destination')
    assert.equal(await x.p.evaluate(() => messages.self?.credits), 24850)
    assert.equal(await y.p.evaluate(() => messages.brief?.career.history.shipments), 1)
    console.log(
      'PASS two browsers: escrow, reload sealed cargo, autoroute, docking, delivery, settlement, destination warehouse',
      assets,
    )
  },
  { states, gpu: false },
)
