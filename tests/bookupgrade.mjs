// Supply the previous executable for a genuine pre-book save and restart.
// Without one, exercise the same migration with a disposable v1 checkpoint.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
const previous = process.env.SW_BEFORE_BOOKS
const now = Math.floor(Date.now() / 1000)
const ranks = Array(14).fill(0)
ranks[5] = 2
const paid = [
  { skill: 9, rank: 1, start: now, end: now + 108, cost: 950 },
  { skill: 8, rank: 1, start: now + 108, end: now + 188, cost: 580 },
]
const state = {
  Docked: true,
  Credits: 50000 - (previous ? 0 : 1530),
  Career: { ranks, ...(previous ? {} : { study: paid }) },
}
await game(
  async (pilot, errors, _, upgrade) => {
    let invoices = paid
    if (previous) {
      const old = await pilot(1440, 904, 0)
      await old.open('skills')
      for (const [i, title] of ['设备集成', '谱线解码'].entries()) {
        await old.p.locator('.shelf-item').filter({ hasText: title }).click()
        await old.action('train')
        await old.wait((n) => messages.brief.career.study?.length === n, i + 1)
      }
      invoices = await old.p.evaluate(() => messages.brief.career.study)
      assert.deepEqual(
        invoices.map((j) => j.cost),
        [950, 580],
      )
      await old.p.close()
      const [s] = await upgrade()
      assert.equal(s.Credits, 48470)
      assert.deepEqual(s.Career.ranks, ranks)
      assert.deepEqual(s.Career.study, invoices)
    }
    const { p, wait, open, close, click, action, snapshot } = await pilot(1440, 904, 0)
    const check = async () =>
      p.evaluate(() => [messages.self.credits, messages.brief.career.ranks, messages.brief.career.study])
    const yes = () => click('#checkAction [data-do=yes]')
    assert.deepEqual(await check(), [48470, [...ranks, ...Array(7).fill(0)], invoices])
    assert.equal(await p.evaluate(() => !!messages.brief.career.equipment?.ships?.[0]), false)
    await open('skills')
    await action('edPause')
    await wait(() => messages.brief.career.books?.paused)
    await click('.ed-row[data-i="8"]')
    assert.equal(await p.locator('[data-mode="direct"]').count(), 0)
    await action('untrain')
    assert.match(await p.locator('#checkAction').innerText(), /已预付/)
    await yes()
    await wait(() => messages.brief.career.study.length === 1 && messages.self.credits === 49050)
    await wait(() => messages.brief.career.books.known & (1 << 8))
    await action('train')
    await wait(() => messages.brief.career.study.length === 2)
    const [cash, grades, jobs] = await check()
    assert.equal(cash, 49050)
    assert.deepEqual(
      jobs.map((j) => [j.skill, j.rank, j.cost]),
      [
        [9, 1, 950],
        [8, 1, 0],
      ],
    )
    await snapshot('preserved')
    await close()
    await p.keyboard.press('Alt+f')
    await p.locator('.ft-socket').first().waitFor()
    await action('ftApply')
    await yes()
    await wait(() => messages.brief.career.equipment?.ships?.[0]?.startsWith('SW2-'))
    const fitted = await p.evaluate(() => messages.brief.career.equipment.ships[0])
    assert.deepEqual(await check(), [cash, grades, jobs])
    await p.reload()
    await wait(
      (f) =>
        messages.self?.docked &&
        messages.brief?.career?.equipment?.ships?.[0] === f &&
        messages.brief?.career?.books?.paused,
      fitted,
    )
    assert.deepEqual(await check(), [cash, grades, jobs])
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      previous ? 'signed previous version' : 'v1 checkpoint',
      'paid jobs, refund, free re-enrolment, explicit fitting upgrade and durable grades',
    )
  },
  { states: [state], serverBinary: previous ? resolve(previous) : undefined, gpu: false },
)
