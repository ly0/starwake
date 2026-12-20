import assert from 'node:assert/strict'
import { scenario } from './watchbench.mjs'
import { bench, ctl } from './pressdesk.mjs'
import { readFile } from 'node:fs/promises'

const db = JSON.parse(await readFile('internal/sim/territory.json', 'utf8'))
const articles = db.articles.filter((a) => a.dossier)
assert.equal(articles.length, 32)
assert.equal(new Set(articles.map((a) => a.dossier.feed)).size, 32)
assert.ok(articles.every((a) => a.field && a.branch === 'dose' && a.fabrication.inputs[a.dossier.feed]))
for (const a of articles) {
  const data = await readFile('web/art/formulary/' + a.dossier.feed + '.webp')
  assert.equal(data.toString('ascii', 8, 12), 'WEBP')
}

const suit = async (a, key, sizes = []) => {
  const before = a.p.viewportSize()
  for (const [w, h] of [...sizes, [before.width, before.height]]) {
    await a.p.setViewportSize({ width: w, height: h })
    await a.p.waitForTimeout(130)
    const bad = await a.read(() =>
      [
        ...document.querySelectorAll(
          '.rx-list,.rx-lightbox,.rx-tally,.rx-identity,.rx-note,.rx-debit,.rx-pick,.rx-feed,.rx-book,.pb-main,.pb-detail,.pb-work,.pb-filter,.rx-issuer,.ct-sheet,.ct-card',
        ),
      ]
        .filter((e) => e.clientWidth && e.scrollWidth - e.clientWidth > 2)
        .map((e) => [e.className, e.clientWidth, e.scrollWidth]),
    )
    assert.deepEqual(bad, [], key + ' ' + w)
    await a.p.mouse.move(3, 3)
    await a.stable(w === before.width ? key : key + '-' + w)
  }
}
const small = [
  [1024, 765],
  [780, 760],
  [390, 844],
  [320, 690],
]
const view = (a, item) =>
  a.wait(
    (id) => document.querySelector('.rx-lightbox[data-foil="' + id + '"] .rx-master')?.naturalWidth > 0,
    item,
  )
const selectDoses = async (a) => {
  const desk = bench(a)
  await desk.open()
  await desk.act('filter', 'dose')
  await a.wait(() => document.querySelectorAll('.pb-row').length === 32)
  return desk
}
await scenario('formulary', async (a, b) => {
  const clerk = await selectDoses(a)
  const pills = (await clerk.desk()).formulary
  assert.equal(pills.length, 32)
  for (const card of pills) {
    const node = a.p.locator(ctl('entry', card.item))
    assert.ok(await node.count())
    assert.equal(card.runs, articles.find((x) => x.id === card.item).dossier.runs)
  }
  await clerk.act('entry', 6538)
  await clerk.enabled('redeem')
  await view(a, 8569)
  await suit(a, 'issuance', small)
  await a.p.locator('.rx-book [data-go="wallet"]').click()
  const entry = a.p
    .locator('.rx-issuer .lp-visit')
    .filter({ hasText: articles.find((x) => x.id === 6538).name })
  await entry.scrollIntoViewIfNeeded()
  await suit(a, 'ledger')
  await entry.click()
  await clerk.state('redeem', 6538)
  const returned = await clerk.submit('redeem', (text) => {
    assert.match(text, /250 LP/)
    assert.match(text, /1,000 次|1000 次/)
  })
  const issued = returned.ledger.blueprints.find((b) => b.item === 6538)
  assert.equal(issued.runs, 1000)
  assert.equal(returned.loyalty[3], 750)
  await clerk.enabled('pack')
  await clerk.submit('pack')
  await clerk.enabled('store')
  await clerk.submit('store')
  await clerk.state('pack')
  await clerk.act('doctors', 6537)
  await view(a, 8570)
  assert.equal(await a.p.locator(ctl('sign')).count(), 0)
  await suit(a, 'spectrum')
  await clerk.act('doctors', 6540)
  await view(a, 8571)
  await clerk.state('pack', 6540)
  await clerk.act('activity', 'list')
  await clerk.state('list', 6540)
  await a.p.locator('[data-pb="ask"]').fill('738000')
  await clerk.enabled('list')
  await suit(a, 'listing')
  const listed = await clerk.submit('list', (value) => assert.match(value, /738,000 CR/))
  const sale = listed.offers.find((x) => x.item === 6540)
  assert.equal(sale.runs, 20)
  const buyer = await selectDoses(b)
  await buyer.act('shelf', 'offers')
  await buyer.act('entry', 6540)
  await buyer.enabled('acquire')
  await view(b, 8571)
  await suit(b, 'offer', [[390, 844]])
  const transfer = await buyer.submit('acquire', (value) => assert.match(value, /20/))
  const copy = transfer.ledger.blueprints.find((x) => x.id === sale.id)
  assert.equal(copy.runs, 20)
  await buyer.enabled('pack')
  await b.p.locator('.rx-links [data-go="industry"]').click()
  await b.arrive('stead')
  const installed = (o, serial, after) =>
    o.wait(
      ([n, x]) =>
        messages.workshop?.pages?.stead?.plan?.dossier?.ticket?.id === n &&
        messages.workshop.pages.stead.plan.dossier.ticket.after === x,
      [serial, after],
    )
  await installed(b, sale.id, 19)
  assert.equal((await b.peek()).request.blueprint, sale.id)
  await b.ct('dose6540').scrollIntoViewIfNeeded()
  await suit(b, 'finishing')
  await b.input('runs', 2)
  await installed(b, sale.id, 18)
  const q = await b.quote('yardBuild')
  assert.equal(q.debit.id, copy.id)
  assert.equal(q.debit.after, 18)
  assert.ok(q.key, q.blocked)
  await suit(b, 'contract', [[390, 844]])
  await b.sign('yardBuild')
  await b.wait(() => messages.workshop?.pages?.stead?.jobs?.some((x) => x.blueprint))
  await b.close()
  await buyer.open()
  await buyer.select(6540)
  await view(b, 8571)
  await b.p.locator('.rx-identity').filter({ hasText: '工单' }).waitFor()
  assert.equal(await b.p.locator(ctl('sign')).count(), 0)
  await suit(b, 'reserved')
  await a.close()
  await clerk.open()
  await clerk.select(6540)
  await clerk.enabled('store')
  await clerk.submit('store')
  await clerk.enabled('pack')
  await a.p.locator('.rx-links [data-go="market"]').click()
  await a.arrive('market')
  await a.p.locator('.rx-note').first().waitFor()
  await a.p.locator('.rx-note').first().scrollIntoViewIfNeeded()
  await suit(a, 'recipe')
  await a.p.locator('.rx-note [data-go="industry"]').first().click()
  await view(a, 8571)
  await clerk.enabled('pack')
  await a.p.locator('.rx-links [data-go="industry"]').click()
  await a.arrive('stead')
  const local = listed.ledger.blueprints.find((x) => x.item === 6540 && x.id !== sale.id)
  await installed(a, local.id, local.runs - 1)
  await a.input('runs', 7)
  await a.wait(() => messages.workshop?.pages?.stead?.plan?.dossier?.why?.includes('次数'))
  assert.ok(await a.qFor('yardBuild').first().isDisabled())
  await a.input('runs', 3)
  await installed(a, local.id, 3)
  await a.pick('dose6540', 0)
  await a.wait(() => !messages.workshop.request.blueprint)
  await installed(a, local.id, 3)
  await a.ct('dose6540').scrollIntoViewIfNeeded()
  await suit(a, 'selector', [
    [1024, 800],
    [390, 844],
    [320, 740],
  ])
  console.log(
    'PASS 32 foil portraits, issuer, quote, physical carry, two-user transfer, factory lock and run ceiling',
  )
})
