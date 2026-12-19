import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { phase, departure } from '../web/timetable.js'
import { gateWay, gridOf, systemOf, portAt } from '../web/galaxy.js'
const local = process.argv.includes('--local')
const intag = local ? 'consignment-local-' : 'consignment-'
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(local ? 390 : 1620, local ? 844 : 1004, 0)
    p.on('pageerror', (e) => console.log(e.stack))
    const note = () => p.evaluate(() => messages.brief.career.packets?.[0])
    const tick = () => p.evaluate(() => Math.floor(messages.scene.sampled / 200))
    await p.keyboard.press('Alt+l')
    await wait(() => document.querySelector('.packet-desk'))
    const lines = await p.evaluate(() => messages.scene.lines)
    const line = lines.find((l) => l.a === 0 && l.b === (local ? portAt(0, 18) : 16))
    const select = () => click('.packet-manifest [data-line="' + line.code + '"]')
    await select()
    const sampled = await tick()
    const remain = departure(line, 0, sampled) - sampled
    if (remain < 64) await p.waitForTimeout((remain + 2) * 200)
    await p.locator('#packet-units').fill('3')
    await click('[data-do=post]')
    await click('[data-do=yes]')
    await wait(() => messages.brief.career.packets?.length === 1)
    const receipt = await note()
    assert.equal(receipt.code, line.code)
    assert.equal(receipt.units, 3)
    console.log(
      'posted',
      line.code,
      receipt.id,
      receipt.port,
      receipt.depart - (await tick()),
      receipt.due - receipt.depart,
    )
    await p.locator('.packet-locate').scrollIntoViewIfNeeded()
    const testSize = async () =>
      p.evaluate(() => {
        const region = document.querySelector('.packet-desk')
        const box = region.getBoundingClientRect()
        return [...region.querySelectorAll('article,article button,article strong')]
          .filter((n) => {
            const { left, right } = n.getBoundingClientRect()
            return n.scrollWidth > n.clientWidth + 3 || left < box.left - 2 || right > box.right + 2
          })
          .map((n) => [n.className, n.innerText, n.clientWidth, n.scrollWidth])
      })
    assert.deepEqual(await testSize(), [])
    await snapshot(intag + 'ticket')
    await click('.packet-locate')
    const read = () =>
      p.locator('.route-sky').evaluate((n) => ({
        ...n.dataset,
        label: n.querySelector('.ship-readout strong')?.textContent,
        details: document.querySelector('.ship-detail .ship-main')?.innerText,
      }))
    const capture = async (tag) => {
      await p.mouse.move(9, 115)
      if (local) await p.locator('.route-sky canvas').scrollIntoViewIfNeeded()
      await p.waitForTimeout(170)
      const r = await read()
      assert.equal(+r.watchNote, receipt.id)
      assert.equal(r.watchKey, receipt.code)
      console.log(
        tag,
        r.watchStage,
        r.watchId,
        r.watchWay,
        r.watchRange,
        r.label,
        r.details.replaceAll('\n', ' ').slice(0, 143),
      )
      await snapshot(intag + tag)
      return r
    }
    const stage = (n, t = 22500) =>
      wait((v) => document.querySelector('.route-sky')?.dataset.watchStage === v, String(n), t)
    await stage('waiting')
    const start = await capture('waiting')
    assert.equal(start.watchWay, '0')
    assert.equal(start.watchId, '0')
    assert.equal(start.watchRange, '0')
    assert.match(start.details, /待发/)
    await stage(1, line.duration * 420 + 15000)
    const cast = await capture('departure')
    assert.equal(cast.watchSource, '本地回报')
    await stage(2)
    const out = await capture('away')
    assert.equal(out.watchWay, '-1')
    const flight = phase(line, +out.watchTick)
    assert.equal(flight.from, receipt.origin)
    assert.equal(flight.to, receipt.port)
    if (!local) {
      await stage(3, 32000)
      const arrival = await capture('first-gate')
      assert.equal(arrival.watchId, '0')
      assert.equal(+arrival.watchWay, gateWay(0, 16))
      await stage(4)
      const other = await capture('second-gate')
      assert.equal(other.watchId, '16')
      assert.equal(+other.watchWay, gateWay(16, 0))
      await stage(5)
      const inside = await capture('inbound')
      assert.equal(inside.watchWay, '-1')
    }
    await stage(6, 41000)
    await capture('approach')
    await stage('delivered')
    const end = await capture('landed')
    assert.equal(+end.watchId, systemOf(receipt.port))
    assert.equal(+end.watchWay, gridOf(receipt.port))
    assert.equal(end.watchRange, '0')
    assert.match(end.details, /可提货/)
    assert.ok(+end.watchTick >= receipt.due)
    await wait(
      (t) => +document.querySelector('.route-sky').dataset.watchTick > t,
      receipt.due + line.span[0] + line.span[1] + 1,
      20500,
    )
    const later = await capture('return')
    assert.equal(later.watchStage, 'delivered')
    assert.equal(later.watchRange, '0')
    assert.equal(+later.watchWay, gridOf(receipt.port))
    assert.equal(+later.watchId, systemOf(receipt.port))
    await click('[data-ship-action=orders]')
    await wait(() => document.querySelector('.packet-locate')?.textContent.includes('可提货'))
    assert.deepEqual(await note(), receipt)
    assert.deepEqual(await testSize(), [])
    assert.deepEqual(errors, [])
    console.log(
      'PASS bound to sailing, held on departure quay, follows correct voyage, held at destination on return',
    )
  },
  { states: [{ Docked: true, Cargo: 12 }], gpu: !local },
)
