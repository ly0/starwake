import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
const items = (goods) => Array.from({ length: 18 }, (_, n) => goods[n] || 0)
const states = [
  { Docked: true, Career: { chapter: 3, items: items({ 6: 5, 13: 6 }) } },
  {
    Docked: true,
    Cargo: 20,
    Career: {
      chapter: 14,
      items: items({ 11: 1, 9: 4 }),
      accord: { version: 16, path: [2, 1, 1, 2, 2, 1, 3, 3, 0] },
    },
  },
  { Docked: true },
]
async function widths(x, name) {
  const size = x.p.viewportSize()
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [800, 620],
    [1024, 768],
    [1280, 720],
    [1500, 884],
  ]) {
    await x.p.setViewportSize({ width, height })
    await x.p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const header = await x.p.evaluate(() => {
      const h = document.querySelector('.night-page header'),
        p = document.querySelector('.night-page')
      return h.getBoundingClientRect().width / p.clientWidth
    })
    assert.ok(header > 0.75 && header < 1.01, name + ' ' + width + ' title width ' + header)
    const bad = await x.p.evaluate(() =>
      [
        ...document.querySelectorAll(
          '.night,.night-page,.night-page button,.night-page h2,.night-page p,.night-council button',
        ),
      ]
        .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 2)
        .map((el) => [
          el.className,
          el.textContent.trim().slice(0, 12),
          el.scrollWidth - el.clientWidth,
        ]),
    )
    assert.deepEqual(bad, [], name + ' ' + width + ' ' + JSON.stringify(bad))
  }
  await x.p.setViewportSize(size)
}
const enter = async (x) => {
  await x.p.keyboard.press('[')
  await x.wait(() => document.querySelector('.night'))
}
const sign = async (x) => {
  await x.action('ratify')
  await x.click('#checkAction [data-do=yes]')
  await x.wait(() => document.querySelector('.night-answer'))
}
await game(
  async (pilot) => {
    const a = await pilot(1500, 884, 0)
    const b = await pilot(1440, 860, 1)
    await enter(a)
    await a.wait(() => document.querySelectorAll('.ballot').length === 2)
    await a.p.waitForTimeout(600)
    await a.snapshot('night-first')
    await widths(a, 'first')
    await a.click('.ballot[data-id="1"]')
    await a.wait(
      () => messages.brief.career.accord?.plan === 2 && document.querySelector('.night-active'),
    )
    await a.click('.night-active .actionline [data-do=pick]')
    await a.click('.ballot[data-id="0"]')
    await a.wait(
      () => messages.brief.career.accord?.plan === 1 && document.querySelector('[data-do=ratify]'),
    )
    await widths(a, 'active')
    await a.action('ratify')
    await a.click('#checkAction [data-do=no]')
    assert.equal(await a.p.evaluate(() => messages.brief.career.items[6]), 5)
    await sign(a)
    await a.p.waitForTimeout(3650)
    await a.snapshot('night-letter')
    assert.deepEqual(
      await a.p.evaluate(() => [
        messages.brief.career.items[6],
        messages.brief.mandate.index,
        messages.brief.mandate.leader,
      ]),
      [2, 1, 0],
    )
    await b.wait(() => messages.brief.facilities?.[0] > messages.brief.time)
    await b.open('tasks')
    await b.tab('offers')
    assert.match(await b.p.locator('#content').innerText(), /航标接力/)
    await b.close()
    await a.click('.next-vote')
    await a.click('.ballot[data-id="1"]')
    await a.wait(() => messages.brief.career.accord?.plan === 2)
    await sign(a)
    await a.click('.next-vote')
    await a.p.waitForTimeout(3650)
    await a.snapshot('night-third')
    await b.wait(() => messages.brief.facilities?.[1] > messages.brief.time)
    await b.open('ship')
    await b.tab('cover')
    assert.match(await b.p.locator('.paper').innerText(), /互助基金.*900/s)
    await b.action('insurance')
    await b.wait(() => messages.brief.career.insured)
    assert.equal(await b.p.evaluate(() => messages.self.credits), 27600)
    await b.close()
    await enter(b)
    await b.wait(() => document.querySelectorAll('.ballot').length === 3)
    await b.p.waitForTimeout(400)
    await b.snapshot('night-final-vote')
    await widths(b, 'last')
    await b.click('.ballot[data-id="2"]')
    await b.wait(() => document.querySelector('[data-do=ratify]'))
    await sign(b)
    await b.click('.next-vote')
    await b.wait(() => document.querySelector('.night-finish'))
    await b.p.waitForTimeout(3900)
    await b.snapshot('night-finale')
    await widths(b, 'finale')
    await b.click('.ending-prize [data-do=go]')
    await b.action('identity')
    await b.wait(() => messages.brief.career.title === 12)
    await b.close()
    await enter(b)
    await b.click('.works-link')
    await b.snapshot('night-public')
    await widths(b, 'projects')
    await b.click('.public-work [data-do=renew][data-id="2"]')
    await b.click('#checkAction [data-do=yes]')
    await b.wait(() => messages.brief.career.items[9] === 2)
    await a.wait(() => messages.brief.facilities?.[2] > messages.brief.time)
    const c = await pilot(1200, 812, 2)
    await enter(c)
    await c.wait(() => document.querySelector('.night-intro'))
    await c.click('.works-link')
    assert.equal(await c.p.locator('.public-work time').count(), 3)
    await c.close()
    await b.open('industry')
    assert.match(await b.p.locator('.batch').innerText(), /图谱.*09s/)
    await b.action('produce')
    await b.wait(() => messages.brief.career.jobs?.length === 1)
    assert.equal(
      await b.p.evaluate(() => {
        const j = messages.brief.career.jobs[0]
        return j.end - j.start
      }),
      9,
    )
    console.log(
      'PASS accord: 3 browser profiles from isolated fixtures, selection, revision, cancel, two signatures, shared express pay, 900 CR policy, archive, final vote, title, renewal, 9s production, 30 responsive checks',
    )
  },
  { states },
)
