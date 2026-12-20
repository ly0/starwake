import assert from 'node:assert/strict'
import { scenario } from './watchbench.mjs'

async function plot(a, selector, label) {
  const target = a.p.locator(selector).first()
  await target.waitFor()
  await target.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await a.p.mouse.move(8, 8)
  await a.p.waitForTimeout(280)
  await a.stable(label)
  assert.doesNotMatch(await target.innerText(), /NaN|undefined|Infinity/)
}

async function open(a, dock = false) {
  await a.shortcut('stead', 'o')
  await a.wait(
    () =>
      messages.workshop?.pages?.stead?.current &&
      messages.workshop.pages.stead.list.some((x) => x.item === 5344),
  )
  await a.hit('postTab', '加工')
  await a.wait(() => document.querySelector('.ct-mill'))
  const q = await a.peek(),
    ref = q.pages.stead.list.find((x) => x.item === 5344)
  if (q.pages.stead.current?.id !== ref.id) await a.pick('chooseYard', ref.id)
  await a.wait((key) => messages.workshop.factory?.facility === key, ref.id)
  const b = await a.peek()
  assert.equal(!!b.millBerth, dock)
  if (!dock) await a.pick('millLocation', 'facility')
  return ref
}

async function ore(a, key, rig, scope) {
  await a.pick('feed:select', key)
  await a.wait(
    ([id, rig, scope]) =>
      messages.workshop?.item === id &&
      (messages.workshop.factory?.factors?.rig ?? 0) === rig &&
      document.querySelector('.mf-factors')?.dataset?.processing === scope,
    [key, rig, scope],
  )
  const used = a.p.locator('.mf-rig.on')
  if (rig) assert.equal(await used.getAttribute('data-sorter'), String(rig))
  else assert.equal(await used.count(), 0)
  assert.equal(await a.p.locator('.mf-rig').count(), 3)
}

async function compare(a, lots, privateBin = false) {
  await a.input('millLots', lots)
  await a.wait(
    (n) =>
      document.querySelector('.mf-out .ct-heading strong')?.textContent?.replaceAll(',', '') ===
      n + ' 批合计',
    lots,
  )
  const b = await a.peek(),
    f = b.factory.factors
  const targets = {}
  for (const [id, n] of Object.entries(b.factory.portion)) {
    targets[id] = Number((BigInt(lots * n) * BigInt(f.rate.top)) / BigInt(f.rate.bottom))
    const text = await a.p.locator('[data-assay="' + id + '"]>b').innerText()
    assert.equal(Number(text.replaceAll(',', '')), targets[id])
  }
  const q = await a.quote('refineBatch')
  assert.ok(q.key, q.blocked)
  assert.deepEqual(q.grading, f)
  const deltas = privateBin ? q.vault : q.changes
  assert.equal(privateBin ? q.changes : q.vault, undefined)
  assert.equal(deltas[b.item], -lots * b.factory.batch)
  for (const [id, n] of Object.entries(targets)) assert.equal(deltas[id] || 0, n)
  await a.stable(privateBin ? 'vault-confirm' : 'sign-' + b.item)
  const stock = privateBin ? 'millStock' : 'stock'
  const result = await a.sign('refineBatch')
  for (const [id, delta] of Object.entries(deltas))
    assert.equal(result[stock][id] || 0, (b[stock][id] || 0) + delta)
  return result
}

await scenario('grading', async (a, b) => {
  const ref = await open(a)
  await ore(a, 7710, 5437, 'ice')
  await a.input('millLots', 1)
  const n = a.p.locator('[data-assay="7689"] b')
  assert.equal(await n.innerText(), '0')
  await a.input('millLots', 5)
  await a.wait(() => document.querySelector('[data-assay="7689"] b')?.textContent === '2')
  assert.equal(await a.p.locator('.mf-site').count(), 2)
  await plot(a, '.mf-intake', 'ice')
  await plot(a, '.mf-out', 'batch')
  await a.pick('millLocation', 'npc')
  assert.equal(await a.p.locator('.mf-rig').count(), 0)
  await a.pick('millLocation', 'facility')
  for (const [width, height] of [
    [390, 844],
    [320, 628],
    [800, 580],
    [1440, 900],
  ]) {
    await a.p.setViewportSize({ width, height })
    await plot(a, '.mf-factors', 'factors-' + width)
  }
  await compare(a, 5)
  await ore(a, 7255, 5438, 'moon')
  await plot(a, '.mf-factors', 'moon')
  await compare(a, 3)
  await ore(a, 8553, 0, 'scrap')
  await plot(a, '.mf-factors', 'scrap')
  await compare(a, 8)
  await ore(a, 7135, 5441, 'rock')
  await a.wait((id) => messages.workshop.pages.stead.current?.id === id, ref.id)
  await plot(a, '.mf-factors', 'rock')
  await a.p.locator('[data-sorter="5441"] button').first().click()
  await plot(a, '[data-sorter-card="5441"]', 'market')
  await b.shortcut('stead', 'o')
  await b.wait(() => messages.workshop?.pages?.stead?.current?.admin)
  await b.hit('postTab', '装配')
  await b.hit('postSlot', '改装件')
  await b.pick('part:select', 5442)
  await b.p.waitForSelector('[data-sorter-card="5442"]')
  assert.ok(await b.qFor('yardFit').first().isDisabled())
  await plot(b, '[data-sorter-card="5442"]', 'rack')
})
await scenario('gradeHold', async (a) => {
  const site = await open(a, true)
  const bin = () => a.peek().then((b) => b.millStock)
  await ore(a, 7710, 5437, 'ice')
  assert.equal((await bin())[7710], 13000)
  assert.equal(await a.ct('millLocation').count(), 0)
  await plot(a, '.mf-intake', 'vault')
  const ticket = await compare(a, 4, true)
  assert.equal(ticket.millBerth, site.id)
  await ore(a, 7135, 5441, 'rock')
  await a.input('compactUnits', 300)
  const old = (await bin())[7135]
  const packed = await a.trade('compactOre')
  assert.equal(packed.millStock[7136], 300)
  assert.equal(packed.millStock[7135], old - 300)
  await ore(a, 7136, 5441, 'rock')
  await a.input('millLots', 3)
  assert.equal((await a.trade('refineBatch')).millStock[7136], undefined)
  await a.pick('feed:select', 7074)
  await a.wait(() => messages.workshop?.item === 7074)
  await a.input('gasUnits', 12)
  assert.equal((await a.trade('splitAir')).millStock[7137], 300)
  await a.pick('feed:select', 7138)
  await a.wait(() => messages.workshop?.item === 7138)
  const stock = await bin()
  const smelt = await a.trade('sinter')
  assert.equal(smelt.millStock[7138], stock[7138] - 1000)
  await a.hit('postTab', '个人仓储')
  await a.wait(() => !document.querySelector('.ct-mill'))
  await a.stable('custody')
})
