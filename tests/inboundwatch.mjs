// Real-time corporation gunner and an independent pilot on the same grid.
import assert from 'node:assert/strict'
import { board, scenario, shot, fire, release, fit } from './watchbench.mjs'

async function check(a) {
  const overflow = await a.read(() =>
    [
      ...document.querySelectorAll(
        '#gun-relief[open],.pier-status,.pier-row,.pier-contract,.pier-lines,.pier-status .pier-score,.pier-leg',
      ),
    ]
      .filter((n) => n.offsetWidth > 0 && n.scrollWidth > n.clientWidth + 2)
      .map((n) => [n.className, n.scrollWidth, n.clientWidth]),
  )
  assert.deepEqual(overflow, [])
}
async function widths(a, label) {
  for (const [width, height] of [
    [1366, 768],
    [1000, 800],
    [795, 768],
    [390, 844],
    [684, 397],
    [1600, 1000],
  ]) {
    await a.p.setViewportSize({ width, height })
    await shot(a, label + width, 170)
    await check(a)
    await fit(a, label + width)
  }
}
await scenario('pierDuty', async (a, b) => {
  await board(a)
  await fire(a, 'manifest')
  await a.p.waitForSelector('#gun-relief[open] .pier-contract')
  await widths(a, 'terms')
  await a.click('[data-bp=accept][data-level="1"]')
  await a.wait(() => messages.scene?.convoy?.arrival)
  await b.wait(() => messages.scene?.convoy?.arrival)
  const route = await a.read(() => messages.scene.convoy)
  assert.equal(route.id, await b.read(() => messages.scene.convoy.id))
  assert.equal(await b.read(() => messages.self.defenseDeck?.sail), undefined)
  await b.p.keyboard.press('o')
  await b.wait(() => document.querySelector('.escort-live'))
  await shot(b, 'flight-map')
  await b.action('sign')
  await b.wait(() => messages.self.action === 'escort' && messages.self.duty?.joined)
  await fire(a, 'accompany')
  await a.wait(() => document.querySelector('#world').dataset.watchPost === messages.scene.convoy.id)
  await widths(a, 'flight')
  await a.wait(() => messages.scene.convoy?.pilots === 2)
  await shot(a, 'external', 2100)
  await shot(b, 'space', 1200)
  let prior = 0
  for (let wave = 1; wave <= 3; wave++) {
    await a.wait(
      (n) => messages.scene?.convoy?.phase === 'defend' && messages.scene.convoy.wave === n,
      wave,
      76000,
    )
    const list = a.p.locator('.pier-threats button')
    await list.first().waitFor()
    console.log('wave', wave, await list.allTextContents())
    if (wave < 3) {
      const ids = await list.evaluateAll((nodes) => nodes.map((n) => n.dataset.mark))
      for (const id of ids) {
        await list
          .filter({ has: a.p.locator('i') })
          .nth(ids.indexOf(id))
          .click()
        await a.wait(
          (id) => messages.self.defenseDeck.contacts.some((x) => x.id === id && x.left > 0),
          id,
        )
      }
      if (wave === 1) {
        await widths(a, 'battle')
        await shot(b, 'defend')
      } else {
        await shot(a, 'dual-lock')
      }
      await b.wait(
        () =>
          !document.querySelector('.convoy-hud [data-act=shieldConvoy]')?.disabled &&
          messages.self.action === 'escort',
        null,
        15000,
      )
      await b.click('.convoy-hud [data-act=shieldConvoy]:enabled')
      await b.wait((n) => messages.self.duty.points > n, prior)
      prior = await b.read(() => messages.self.duty.points)
      await shot(b, 'assist' + wave)
      for (const id of ids) {
        const contact = list.and(a.p.locator('[data-mark="' + id + '"]'))
        await contact.click()
        await a.wait(
          (id) => document.querySelector('.bp-fire [data-bp=repeat]:enabled')?.dataset.aim === id,
          id,
          55000,
        )
        await fire(a, 'repeat')
        await contact.waitFor({ state: 'detached', timeout: 53000 })
      }
    } else {
      await shot(a, 'inside')
      await a.p.keyboard.press('F2')
      await a.p.waitForSelector('[data-bp=authorize]')
      assert.equal(await a.p.innerText('#gun-relief [data-risk]'), '2')
      await fire(a, 'authorize')
    }
    await a.wait(() => messages.scene.convoy?.phase === 'travel')
  }
  await a.wait(() => messages.self.duty?.paid, null, 36000)
  await b.wait(() => messages.self.duty?.paid)
  const ledger = await Promise.all([a, b].map((client) => client.read(() => messages.self.duty)))
  for (const x of ledger) {
    assert(x.points >= 18)
    assert.equal(
      x.paid,
      Math.floor(
        route.arrival.reward / 2 +
          (route.arrival.reward * x.points) / (2 * (ledger[0].points + ledger[1].points)),
      ),
    )
  }
  await shot(a, 'watch-pay')
  await b.click('#incident button[data-act=convoy]')
  await b.wait(() => document.querySelector('#content').innerText.includes('本次护航到账'))
  await shot(b, 'wing-pay')
  console.log('settled', ledger)
  await release(a)
})

for (const name of ['wallGuard', 'wallStore']) {
  await scenario(name, async (a) => {
    await board(a)
    const entry = a.p.locator('[data-bp=manifest]')
    assert(await entry.isDisabled())
    assert.match(await entry.getAttribute('title'), name === 'wallGuard' ? /低安/ : /装弹/)
    await release(a)
  })
}

// A second pilot crosses the actual 3 km line while consent is pending.
await scenario('pierRisk', async (a, b, data) => {
  await board(a)
  const host = await a.read(() => messages.self.defenseDeck.host)
  await a.p.keyboard.press('F2')
  await a.p.waitForSelector('[data-watchlist]')
  const at = a.p.locator('[data-watchlist] [data-key="' + data.pilotIds[1] + '"]')
  assert.equal(await at.count(), 0)
  await b.p.bringToFront()
  await b.click('#rows :is([data-select="' + host + '"],[data-entity="' + host + '"])')
  await b.click('#commands [data-act=approach]')
  await b.wait(() => messages.self.speed > 1)
  await at.waitFor({ timeout: 32000 })
  await a.wait(
    () =>
      Number(document.querySelector('[data-risk]').textContent) ===
      document.querySelectorAll('[data-watchlist] [data-key]').length,
  )
  await shot(a, 'bystanders')
  await fire(a, 'cancel')
  assert.equal(await a.read(() => messages.self.defenseDeck.racks[1].clip.units), 1000)
  await release(a)
})
