// The LP and initial ship are test fixtures. Everything else, including
// skill books, the training clock and installation, goes through the UI.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { pack, starter } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const long = process.argv.includes('--wait')
const gpu = process.argv.includes('--gpu')
const fit = starter({ catalog })
const original = pack(fit)
const initial = {
  Sector: 256,
  Orbit: 37,
  Docked: true,
  Credits: 65000,
  Career: { equipment: { order: 1, ships: [original], loyalty: [160, 0, 0, 0, 0, 0] } },
}
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot, close, open, action } = await pilot(1512, 956, 0)
    const yes = () => click('#checkAction [data-do=yes]')
    const back = () => click('#window [data-do=back]')
    const key = (k) => p.keyboard.press(k)
    const pick = (k, opt) => click(`.mc-panel [data-key="${k}"]` + (opt ? `[data-option="${opt}"]` : ''))
    const ledger = () =>
      p.evaluate(() => {
        const { equipment: e, ranks } = messages.brief.career
        return [
          messages.self.credits,
          e.loyalty?.[0] || 0,
          messages.brief.parts?.[81] || 0,
          e.ships[0],
          ranks[13],
        ]
      })
    const row = (id) => `.mc-panel [data-part="${id}"] `
    const clock = (id) => p.locator(row(id) + 'td[data-col=state] small')
    const levels = (id) =>
      p.locator(row(id) + '.ed-pips i').evaluateAll((icons) => icons.map((n) => n.className))
    const bring = async () => {
      await key('b')
      await click('.paneTabs [data-tab=parts]')
      await wait(() => document.querySelector('.pm-hero') && messages.parts?.item)
      await click('.pm-part[data-id="77"]')
      await click('.pm-tabs [data-key=compare]')
      await click('[data-do=pmCompare][data-key=open]')
      await pick('focus', 81)
      await pick('tab', 'skills')
    }
    await bring()
    assert.deepEqual(await levels(81), ['want', 'want', '', '', ''])
    assert.deepEqual(await levels(80), ['want', 'want', 'want', 'want', ''])
    await pick('lp')
    await wait(() => messages.parts?.item === 81 && document.querySelector('[data-mode=redeem]:enabled'))
    await click('[data-mode=redeem]')
    await yes()
    await wait(() => messages.brief.parts?.[81] === 1 && messages.self.credits !== 65000)
    const afterRedeem = 65000 - 15800
    assert.deepEqual(await ledger(), [afterRedeem, 0, 1, original, 0])
    await snapshot('redeemed')
    await close()
    await bring()
    await pick('learn')
    await action('spApply')
    await snapshot('tuition')
    await yes()
    await wait(
      (wallet) => messages.brief.career.study?.length === 2 && messages.self.credits !== wallet,
      afterRedeem,
    )
    const paid = afterRedeem - 1118
    assert.deepEqual(await ledger(), [paid, 0, 1, original, 0])
    const jobs = () =>
      p.evaluate(() => messages.brief.career.study.map((j) => [j.skill, j.rank, j.end - j.start, j.end]))
    const schedule = await jobs()
    assert.deepEqual(
      schedule.map((j) => j.slice(0, 3)),
      [
        [13, 1, 85],
        [13, 2, 340],
      ],
    )
    await back()
    await wait(() => document.querySelector('.mc-panel td[data-col=state] time')?.textContent)
    assert.deepEqual(await levels(81), ['now', 'later', '', '', ''])
    assert.equal(+(await p.locator('.mc-gauges time').getAttribute('data-end')), schedule[1][3])
    assert.match(await p.locator('.mc-note').innerText(), /已排队/)
    assert.deepEqual(await levels(80), ['now', 'later', 'want', 'want', ''])
    assert.equal(await clock(80).count(), 0)
    for (const [n, i] of [
      [77, 0],
      [81, 1],
    ]) {
      assert.equal(+(await clock(n).locator('time').getAttribute('data-end')), schedule[i][3])
      assert.equal(
        await p.locator(row(n) + 'td[data-col=time]').evaluate((el) => el.firstChild.textContent),
        '0 s',
      )
      assert.equal(await p.locator(row(n) + 'td[data-col=books]').innerText(), '0')
    }
    assert.equal(await p.locator(row(81) + 'td[data-col=fit]').innerText(), '缺技能')
    await snapshot('ranks')
    await pick('fit')
    assert.equal(await p.locator('.ft-submit').isDisabled(), true)
    await close()
    const pause = async () => {
      await open('skills')
      await action('edPause')
    }
    await pause()
    await wait(() => messages.brief.career.books?.paused)
    await close()
    await bring()
    const paused = await clock(81).innerText()
    assert.match(paused, /暂停/)
    await p.waitForTimeout(1200)
    assert.equal(await clock(81).innerText(), paused)
    await snapshot('pause')
    await close()
    await p.reload()
    await wait(() => messages.self?.docked && messages.brief?.career.books?.paused)
    assert.deepEqual(await ledger(), [paid, 0, 1, original, 0])
    await pause()
    await wait(() => !messages.brief.career.books.paused)
    await close()
    await bring()
    await wait(() => document.querySelector('.mc-panel td[data-col=state] time')?.textContent)
    assert.ok((await jobs())[0][3] > schedule[0][3])
    console.log(
      'PASS 160 LP + 15800 CR, one book 1118 CR, 85 s / 340 s, separate countdowns, no early access, pause/reload/resume',
    )
    if (long) {
      await wait(() => messages.brief.career.ranks[13] === 1, null, 120000)
      await wait(() => document.querySelector('.mc-panel [data-part="81"] .ed-pips i.done'))
      assert.equal(await clock(77).count(), 0)
      assert.deepEqual(await levels(81), ['done', 'now', '', '', ''])
      assert.deepEqual(await ledger(), [paid, 0, 1, original, 1])
      await snapshot('midway')
      console.log('First rank finished, waiting for rank II')
      await wait(() => messages.brief.career.ranks[13] === 2, null, 375000)
      await wait(
        () => document.querySelector('.mc-panel [data-part="81"] td[data-col=fit]')?.textContent === '满足',
      )
      assert.equal(await clock(81).count(), 0)
      assert.deepEqual(await levels(81), ['done', 'done', '', '', ''])
      assert.deepEqual(await levels(80), ['done', 'done', 'want', 'want', ''])
      assert.deepEqual(await ledger(), [paid, 0, 1, original, 2])
      await snapshot('qualified')
      await pick('fit')
      await click('.ft-submit:enabled')
      await snapshot('install')
      await yes()
      fit.slots[8] = 81
      const code = pack(fit)
      await wait((k) => messages.brief.career.equipment.ships[0] === k && !messages.brief.parts?.[81], code)
      await p.reload()
      await wait((k) => messages.self?.docked && messages.brief?.career.equipment?.ships?.[0] === k, code)
      assert.deepEqual(await ledger(), [paid, 0, 0, code, 2])
      await key('Alt+f')
      await p.locator('.outfit[data-live="1"]').waitFor()
      await snapshot('installed')
      console.log(
        'PASS 425 s real training and manual installation of faction drive from local stock, no further charge',
      )
    }
    assert.deepEqual(errors, [])
  },
  { gpu, states: [initial] },
)
