import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
const fixture = await chartworld('defense')
fixture.pilotNames = ['青岚', '泽河', '云川']
await game(
  async (pilot, errors) => {
    const open = async (i, w = 1600, h = 1000) => {
      const u = await charter(pilot, i, w, h)
      const show = async () => {
        await u.open('guild')
        await u.tab('alliance')
        await u.wait(() => messages.social?.origin === 3 && document.querySelector('.pact-board'))
        await u.click('.pact-board [data-kind="9"]')
        await u.wait(
          () =>
            messages.social?.treaty?.defense?.rows?.length === 3 &&
            !!document.querySelector('.sov-report'),
        )
      }
      await show()
      return Object.assign(u, {
        show,
        sheet: () => u.read(() => messages.social.treaty.defense),
        yes: () => u.click('#checkAction [data-do=yes]'),
        inspect: async (index) => {
          const rows = await u.sheet()
          const r = rows.rows[index]
          await u.click('.sov-line[data-id="' + r.realm + '"]')
          await u.wait((val) => +document.querySelector('.sov-report').dataset.realm === val, r.realm)
          return r
        },
        set: async (where, hour) => {
          const f = u.p.locator(where + ' [data-form="pactWatch"]')
          await f.locator('select').selectOption('' + hour)
          await f.locator('button').click()
          await u.yes()
        },
      })
    }
    const snap = async (u, name) => {
      await u.p.waitForFunction(() => !document.querySelector('#panelNotice > div'))
      await u.p.waitForTimeout(330)
      await u.snapshot(name)
      const issues = await u.read(() =>
        [
          ...document.querySelectorAll(
            '.sov-desk,.sov-command,.sov-report,.sov-line,.sov-meter,.sov-foot,.sov-shift,.sov-settings,.sov-name,.sov-rail,.pact-board,.pact-tabs',
          ),
        ]
          .filter((v) => v.clientWidth && v.scrollWidth > v.clientWidth + 3)
          .map((v) => [v.className, v.clientWidth, v.scrollWidth]),
      )
      assert.deepEqual(issues, [])
    }
    const a = await open(0)
    const b = await open(1, 1140, 810)
    const start = await a.sheet()
    assert.equal(start.seat, -1)
    assert.equal(start.prime, 12)
    assert.equal(await b.p.locator('.sov-desk [data-mode=capital],.sov-shift').count(), 0)
    const r = await a.inspect(start.rows.findIndex((r) => r.factor > 45))
    await snap(a, '01-board')
    await a.click('[data-mode="capital"]')
    await a.p.waitForSelector('#checkAction [data-do=yes]')
    await snap(a, '02-confirm')
    await a.yes()
    await a.wait((dest) => messages.social?.treaty?.defense?.destination === dest, r.realm)
    assert.equal((await a.sheet()).seat, -1)
    await a.set('.sov-command', 19)
    await a.wait(() => messages.social?.treaty?.defense?.prime === 19)
    await a.set('.sov-settings', 1)
    await a.wait(
      (id) => messages.social?.treaty?.defense?.rows?.some((x) => x.realm === id && x.override === 1),
      r.realm,
    )
    const plan = await a.sheet()
    assert.deepEqual(
      plan.rows.map((x) => x.clock),
      start.rows.map((x) => x.clock),
    )
    await snap(a, '03-timers')
    await b.close()
    await b.show()
    assert.equal((await b.sheet()).destination, r.realm)
    await snap(b, '04-member')
    await a.click('.sov-report [data-go=map]')
    await a.wait(
      () =>
        document.querySelector('.route-controls select')?.value === 'sovereignty' &&
        messages.atlas?.watches?.length === 3,
    )
    await a.wait(
      (id) => document.querySelector('[data-defense-star="' + id + '"]')?.innerText.includes('锁定'),
      r.realm,
    )
    const map = await a.read(() => messages.atlas.watches)
    assert.ok(map.every((x) => !('kills' in x) && !('litres' in x) && !('override' in x)))
    await a.p.waitForTimeout(830)
    await a.snapshot('05-atlas')
    await a.close()
    await a.show()
    await a.inspect(plan.rows.findIndex((x) => x.realm === r.realm))
    await a.set('.sov-settings', 0)
    await a.wait(() =>
      messages.social?.treaty?.defense?.rows?.some((r) => r.factor > 45 && r.override === 0),
    )
    await a.click('.sov-command [data-mode="rescind"]')
    await a.yes()
    await a.wait(() => messages.social?.treaty?.defense?.destination === -1)
    await a.p.locator('.sov-rules summary').click()
    await a.p.locator('.sov-rules').scrollIntoViewIfNeeded()
    await snap(a, '06-rules')
    for (const [w, h] of [
      [920, 760],
      [640, 800],
      [375, 790],
    ]) {
      await b.p.setViewportSize({ width: w, height: h })
      await b.p.locator('.sov-scale').scrollIntoViewIfNeeded()
      await snap(b, '07-narrow-' + w)
    }
    assert.deepEqual(errors, [])
    console.log(
      'Defense office verified: two corporations, member view, capital request/revoke, UTC shifts, inherited time, public atlas, 375–1600 px',
    )
  },
  { gpu: false, ...fixture },
)
