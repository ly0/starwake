import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import { stars, regions, groups } from '../web/galaxy.js'

const fixture = await chartworld('orbital')
const screen = async (a, label, width = 1600, height = 1000) => {
  await a.p.setViewportSize({ width, height })
  await a.p.waitForTimeout(380)
  await a.snapshot(label)
  const errors = await a.read(() =>
    [
      ...document.querySelectorAll(
        '.ct-window,.ct-sheet,.ow-desk,.ow-strip,.ow-roster,.ow-line,.ow-pick,.ow-cost,.ow-order,.ow-find,.ow-jurisdiction,.ow-site,.ow-sign,.ow-utility,.ow-planet,.ow-flow,.ow-time,.ow-bank,.sov-rail,.sov-report',
      ),
    ]
      .filter((n) => n.clientWidth && n.clientWidth + 2 < n.scrollWidth)
      .map((n) => [n.className, n.clientWidth, n.scrollWidth]),
  )
  assert.deepEqual(errors, [], label)
}
const registry = async (a) => {
  await a.open('guild')
  await a.tab('alliance')
  await a.wait(() => messages.social?.origin === 3 && document.querySelector('.pact-board'))
  await a.click('.pact-board [data-kind="9"]')
  await a.wait(
    () =>
      messages.social?.treaty?.defense?.rows?.length === 1 && document.querySelector('.ow-jurisdiction'),
  )
  return a.read(() => messages.social.treaty.defense.rows[0])
}
const handle = async (a) => {
  const e = await a.read(() => messages.scene.entities.find((x) => x.variant === 5129))
  await a.p
    .locator('#rows :is([data-select="' + e.id + '"],[data-entity="' + e.id + '"])')
    .first()
    .click({ button: 'right' })
  await a.click('#context [data-context=commandHub]')
  await a.wait(() => document.querySelector('.wc-status'))
}
const query = async (a, query, n) => {
  const el = a.p.locator('.ow-find input')
  await el.fill(query)
  await a.click('.ow-find button:not([type])')
  await a.wait((n) => document.querySelectorAll('.sov-line').length === n, n)
}
const choose = (a, key) => a.click('.ow-line[data-port="' + key + '"] .ow-pick')
const page = async (a) => (await a.peek()).pages.stead
const order = (a, mode) => a.quote('yardPorts', mode)
await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0, 1600, 1000)
    let active = a
    try {
      const field = await registry(a)
      assert(field.pending > 5)
      await query(a, '无匹配辖区', 0)
      const star = stars[field.realm]
      for (const q of [
        regions[star.region].name,
        groups[star.group].name,
        star.name,
        field.owner.toLowerCase(),
      ]) {
        await query(a, q, 1)
        await query(a, '无匹配辖区', 0)
      }
      await query(a, star.name, 1)
      await screen(a, 'report')
      await screen(a, 'report-380', 380, 730)
      await a.p.setViewportSize({ width: 1600, height: 1000 })
      await a.click('.ow-jurisdiction [data-go=industry]')
      await a.wait(() => !!document.querySelector('.ow-desk'))
      const initial = (await page(a)).mandate
      assert.equal(initial.ports.length, field.pending)
      assert(initial.balance > 0 && !initial.reason)
      const own = (await a.peek()).balance
      await a.set('全选可处理')
      const count = () => a.p.locator('.ow-pick[aria-pressed=true]').count()
      assert.equal(await count(), field.pending)
      await a.set('取消全选')
      const hook = initial.ports.find((r) => r.attached)
      const source = initial.ports.find((r) => r.power)
      const reagent = initial.ports.find((r) => r.material)
      const target =
        initial.ports.find((r) => r.workers && !r.attached) || initial.ports.filter((r) => r.material)[1]
      for (const b of [target, reagent]) await choose(a, b.port)
      assert.equal(await count(), 2)
      await screen(a, 'selection')
      for (const [w, h] of [
        [1280, 800],
        [900, 690],
        [640, 840],
        [390, 800],
        [340, 650],
      ]) {
        await screen(a, 'select-' + w, w, h)
      }
      await a.p.setViewportSize({ width: 1600, height: 1000 })
      const q = await order(a, '接收')
      assert.equal(q.office.fee, initial.estimate * 2)
      assert.equal(q.charge, 0)
      await screen(a, 'invoice')
      await screen(a, 'invoice-narrow', 350, 690)
      await a.hit('abort')
      await a.p.setViewportSize({ width: 1600, height: 1000 })
      assert.equal(await count(), 2)
      await order(a, '接收')
      const out = await a.sign('yardPorts')
      assert.equal(own, out.balance)
      assert.equal((await page(a)).mandate.balance, initial.balance - q.office.fee)
      assert.equal(await count(), 0)
      await screen(a, 'after')
      const member = (active = await charter(pilot, 2, 1440, 900))
      await handle(member)
      await member.hit('postTab', '吊港处置')
      await member.wait(() => document.querySelector('.ow-desk'))
      const m = (await page(member)).mandate
      assert(m.reason && !m.balance)
      assert.equal(m.ports.filter((x) => x.status === 'acquire').length, 2)
      assert.equal(await member.p.locator('.ow-pick:enabled').count(), 0)
      await screen(member, 'member', 1440, 900)
      active = a
      for (const b of [hook, source]) await choose(a, b.port)
      const scrap = await order(a, '拆毁')
      assert.equal(scrap.office.fee, 0)
      assert(scrap.office.sites.some((b) => b.attached))
      await screen(a, 'scrap')
      await a.sign('yardPorts')
      await member.hit('refresh')
      await member.wait(
        () =>
          messages.workshop?.pages?.stead?.mandate?.ports?.filter((x) => x.status === 'scrap').length ===
          2,
      )
      const current = await page(a)
      assert(!current.list.some((x) => x.id === source.port || x.id === hook.port))
      assert.equal(current.list.filter((x) => x.item === 6833 && x.admin).length, 3)
      await screen(a, 'closed')
      await a.close()
      await handle(a)
      await screen(a, 'home')
      await a.click('.wc-status [data-cmd=postTab]')
      await a.wait(() => document.querySelector('.ow-desk'))
      await a.click('.ow-line[data-port="' + reagent.port + '"] [data-cmd=jump]')
      await a.wait(
        (n) => messages.workshop?.pages?.planet?.planet === n && document.querySelector('.ct-landbar'),
        reagent.planet,
      )
      assert.equal((await a.peek()).pages.planet.sector, field.realm)
      await screen(a, 'colony')
      await a.close()
      assert.equal((await registry(a)).pending, field.pending - 4)
      const old = (active = await charter(pilot, 1, 1280, 800))
      await handle(old)
      assert(!(await page(old)).mandate)
      assert.equal(await old.p.locator('.ct-posttabs .btn').filter({ hasText: '吊港处置' }).count(), 0)
      assert.equal(
        (await page(old)).list.filter((x) => x.item === 6833 && x.admin).length,
        field.pending - 4,
      )
      await old.close()
      assert.deepEqual(errors, [])
      console.log(
        'PASS orbital title, region search, authorized handover, denial, demolition, 3 pilots, 340–1600 CSS px',
      )
    } catch (e) {
      await active.snapshot('failure')
      console.log(
        await active.read(() => document.querySelector('#content')?.innerText?.slice(0, 570)),
        errors.slice(-3),
      )
      throw e
    }
  },
  { ...fixture, pilotNames: ['云帆', '临川', '北岛'], serverBinary: process.env.SW_SYSTEM_SERVER },
)
