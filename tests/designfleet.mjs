// Two separate pilots in one system. Their only shared information is the
// portable blueprint. Each cockpit requests and pays for its own loadout.
import { game } from './harness.mjs'
import { tau, thresholdTime } from '../web/propulsion.js'
import assert from 'node:assert/strict'
const ranks = Array(14).fill(0)
ranks[0] = ranks[12] = ranks[13] = 4
const states = [{ Docked: true }, { Docked: true, Career: { ranks } }]
await game(
  async (pilot, errors) => {
    const a = await pilot(1510, 909, 0),
      b = await pilot(1380, 880, 1)
    async function launch(u, code) {
      const { p, open, tab, wait, click, action, snapshot } = u
      if (!code) {
        await open('ship')
        await tab('bluefit')
        await p.locator('.bf-library .bf-segs button').nth(1).click()
        await p.locator('.bf-record [data-do=bfUse]').first().click()
        await action('bfShare')
        code = await p.locator('#bfCode').inputValue()
        await p.locator('#bfName').fill('轻装试飞')
        await action('bfSave')
        await wait(() => messages.brief.career.designs?.length === 1)
      } else {
        const link = p.locator('#messages [data-drawing]')
        await link.first().waitFor()
        assert.equal(await link.count(), 1)
        assert.equal(await p.locator('#messages i').count(), 0)
        assert.equal(await link.first().getAttribute('data-drawing'), code)
        await snapshot('bluefit-inbox')
        await link.first().click()
        await wait(() => document.querySelector('#dialog')?.dataset.tab === 'bluefit')
        assert.equal((await p.locator('.bf-stamp').textContent()).trim(), code)
        assert.deepEqual(
          await p.evaluate(() => [
            messages.brief.career.designs?.length || 0,
            messages.self.credits,
            messages.brief.stats.draw,
          ]),
          [0, 28500, 0],
        )
      }
      const predicted = await p.evaluate(() => {
        const metric = (k) =>
          Number(document.querySelector('[data-stat="' + k + '"] strong').textContent.replaceAll(',', ''))
        return { cruise: metric('speed'), align: metric('time'), response: metric('tau'), coast: metric('brake') }
      })
      await action('bfApply')
      await click('#checkAction [data-do=yes]')
      await wait(() => messages.brief.stats.draw === 42 && messages.self.credits === 14900)
      const drive = await p.evaluate(() => messages.brief.stats.drive)
      assert.equal(predicted.cruise, drive.cruise)
      assert.equal(predicted.align, thresholdTime(drive))
      assert.ok(Math.abs(predicted.response - tau(drive)) <= 0.005)
      await u.close()
      return { code, predicted, drive }
    }
    const pilotA = await launch(a)
    // Local disposable server only. One broken number must remain ordinary text.
    await a.p.fill(
      '#say input',
      '<i>试飞</i> ' + pilotA.code.toLowerCase() + ' 误抄 ' + pilotA.code.slice(0, -1) + '9',
    )
    await a.p.press('#say input', 'Enter')
    await a.p.keyboard.press('Escape')
    const pilotB = await launch(b, pilotA.code)
    await a.p.keyboard.press('Control+k')
    await a.p.fill('#pan-query', '方案:轻装试飞')
    await a.wait(() => document.querySelector('.pan-result[aria-selected=true]')?.dataset.code === 'fit-1')
    await a.snapshot('bluefit-index')
    await a.p.keyboard.press('Enter')
    await a.wait(() => document.querySelector('#dialog[open][data-tab=bluefit] .bf-stamp'))
    assert.equal((await a.p.locator('.bf-stamp').textContent()).trim(), pilotA.code)
    await a.close()
    assert.equal(pilotA.code, pilotB.code)
    assert.equal(pilotA.predicted.cruise, 2564)
    assert.equal(pilotB.predicted.cruise, 2917)
    assert.equal(pilotA.predicted.align, 2)
    assert.equal(pilotB.predicted.align, 1.6)
    const seats = [a, b]
    const sample = async ({ p }) =>
      p.evaluate(() => {
        const { scene, self } = messages
        const { x, y, z = 0 } = scene.entities.find((e) => e.id === self.id)
        return { frame: scene.frame, v: self.speed, pos: [x, y, z], action: self.action }
      })
    const pair = (fn) => Promise.all(seats.map(fn))
    await pair(async ({ p, wait, click }) => {
      await p.keyboard.press('5')
      await wait(() => !messages.self.docked && messages.self.action === 'idle')
      await click('#drive-tab')
      await wait(() => document.querySelector('[data-thrust="100"]'))
    })
    const first = await pair(async (u, i) => {
      await u.click('[data-thrust="100"]')
      await u.wait(() => messages.self.speed > 300)
      const point = await sample(u)
      assert.ok(point.v < [pilotA, pilotB][i].drive.cruise)
      return point
    })
    await pair(async (u, i) => u.wait((v) => messages.self.speed > v, [pilotA, pilotB][i].drive.cruise * 0.98))
    const last = await pair(sample)
    await pair((u, i) => u.snapshot('bluefit-team-' + i))
    const coast = await pair(async (u, i) => {
      const start = await sample(u)
      await u.p.keyboard.press('Space')
      await u.wait((v) => messages.self.speed < v * 0.91 && messages.self.speed > 0, start.v)
      return sample(u)
    })
    await pair((u) => u.wait(() => messages.self.speed === 0, null, 24000))
    const end = await pair(sample)
    for (const [i, { predicted, drive }] of [pilotA, pilotB].entries()) {
      const k = tau(drive)
      const distance = (a, b) => 1000 * Math.hypot(...a.pos.map((v, j) => v - b.pos[j]))
      const dt = (last[i].frame - first[i].frame) / 5
      const expected = drive.cruise + (first[i].v - drive.cruise) * Math.exp(-dt / k)
      const travel = drive.cruise * dt + (first[i].v - drive.cruise) * k * -Math.expm1(-dt / k)
      const moved = distance(last[i], first[i]),
        glide = distance(end[i], coast[i])
      console.log(
        JSON.stringify({
          i,
          predicted,
          first: first[i],
          last: last[i],
          coast: coast[i],
          end: end[i],
          dt,
          expected,
          travel,
          moved,
          glide,
          expectedCoast: k * coast[i].v,
        }),
      )
      assert.ok(Math.abs(expected - last[i].v) < 1.05)
      assert.ok(Math.abs(travel - moved) < 20)
      assert.ok(Math.abs(k * coast[i].v - glide) < 20)
    }
    assert.deepEqual(errors, [])
    console.log('PASS two pilots, same code, separate skills, purchases, real acceleration and deceleration')
  },
  { states },
)
