import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { portAt } from '../web/galaxy.js'
import { tracing, departure, shipCode, tariff, phase } from '../web/timetable.js'

await game(
  async (pilot) => {
    const { p, click, wait, snapshot, close } = await pilot(1560, 950, 0)
    const snap = async (name) => {
      await p.mouse.move(18, 16)
      await p.waitForTimeout(390)
      await snapshot('packet-' + name)
    }
    const key = (k) => p.keyboard.press(k)
    const open = async () => {
      await key('Alt+l')
      await wait(() => document.querySelector('#dialog[open] .packet-desk'))
    }
    await wait(() => messages.self.docked && messages.scene.lines?.length)
    await open()
    await p.waitForTimeout(1250)
    const get = async () => p.evaluate(() => messages.scene)
    const first = await get(),
      items = first.lines
    assert.equal(items.length, 12)
    const trunk = items.find((l) => l.a === 0 && l.b === 16)
    const feeder = items.find((l) => l.a === 0 && l.b === portAt(0, 18))
    const choose = async (l) => click('.packet-manifest [data-line="' + l.code + '"]')
    await choose(trunk)
    await snap('trunk')
    const check = async () => {
      const scene = await get(),
        tick = Math.floor(scene.sampled / 200)
      for (const l of scene.lines) {
        const t = tracing(l, tick)
        const seen = scene.entities.find((e) => e.id === shipCode(l))
        assert.equal(!!seen, t.grid === portAt(scene.sector.id, scene.sector.orbit || 0), l.code)
      }
    }
    await check()
    const errors = []
    await choose(feeder)
    await snap('local')
    for (const width of [320, 360, 390, 540, 768, 820, 900, 1024, 1280, 1440]) {
      await p.setViewportSize({ width, height: width < 800 ? 842 : 796 })
      await p.waitForTimeout(130)
      const problems = await p.evaluate(() => {
        const d = document.querySelector('#content'),
          f = document.querySelector('.packet-desk')
        const b = f.getBoundingClientRect()
        const cuts = Array.from(
          f.querySelectorAll(
            'button, input, select, article, .packet-ticket,.packet-bar,.packet-control',
          ),
        )
          .filter((n) => {
            const r = n.getBoundingClientRect()
            return (
              r.width &&
              (r.left < b.left - 3 || r.right > b.right + 3 || n.scrollWidth > n.clientWidth + 3)
            )
          })
          .map((n) => [n.className, n.innerText?.trim().slice(0, 6), n.scrollWidth - n.clientWidth])
        if (d.scrollWidth > d.clientWidth + 2)
          cuts.push(['overflow', d.scrollWidth - d.clientWidth])
        return cuts
      })
      if (problems.length) errors.push([width, problems])
      if ([390, 820, 1024].includes(width)) await snap(width)
    }
    console.log('layout', JSON.stringify(errors))
    await p.setViewportSize({ width: 1560, height: 950 })
    const depart = async () => Number(await p.locator('[data-do=post]').getAttribute('data-depart'))
    const tick = async () => Math.floor((await get()).sampled / 200)
    if ((await depart()) - (await tick()) < 63) await p.waitForTimeout(13000)
    const n = p.locator('#packet-units')
    await n.fill('3')
    const price = tariff(feeder, 128, 3)
    await click('[data-do=post]')
    await click('[data-do=yes]')
    await wait(() => messages.brief.career.packets?.length === 1)
    let r = await p.evaluate(() => messages.brief.career.packets[0])
    assert.equal(r.paid, price)
    await wait(() => messages.self.cargo === 9)
    await snap('ticket')
    await click('[data-do=recallPacket]')
    await click('[data-do=yes]')
    await wait(() => !messages.brief.career.packets?.length && messages.self.cargo === 12)
    if ((await depart()) - (await tick()) < 40) await p.waitForTimeout(8600)
    await n.fill('4')
    await click('[data-do=post]')
    await click('[data-do=yes]')
    await wait(() => messages.brief.career.packets?.[0]?.units === 4)
    r = await p.evaluate(() => messages.brief.career.packets[0])
    assert.equal(r.port, portAt(0, 18))
    assert.equal(r.due, feeder.duration - feeder.span[0] + r.depart)
    assert.equal(departure(feeder, 0, r.depart - 7), r.depart)
    assert.equal(phase(feeder, r.due).from, r.port)
    console.log('booked', r.code, r.units, r.paid, (r.due - (await tick())) / 5)
    await close()
    await p.reload()
    await wait(
      () =>
        messages.brief?.career.packets?.[0]?.units === 4 &&
        messages.self?.docked &&
        messages.scene?.lines?.length === 12 &&
        document.querySelector('#services .packet-call'),
    )
    await key(';')
    await click('[data-directory="1"]')
    await click('[data-address="18"]')
    await click('#commands [data-flyto=depart]')
    await wait(() => messages.scene.sector.orbit === 18 && messages.self.docked, null, 35000)
    await open()
    await check()
    await snap('receiving')
    await wait(
      () =>
        !document.querySelector('[data-do=takePacket]')?.disabled &&
        document.querySelector('[data-do=takePacket]'),
      null,
      95000,
    )
    await snap('ready')
    await click('[data-do=takePacket]')
    await wait(() => messages.self.cargo === 12 && !messages.brief.career.packets?.length)
    await check()
    await snap('received')
    assert.deepEqual(errors, [])
    console.log(
      'PASS timetable, real home-port transit, live ships, departure, booking, refund, restore and collection',
    )
  },
  { states: [{ Docked: true, Cargo: 12 }] },
)
