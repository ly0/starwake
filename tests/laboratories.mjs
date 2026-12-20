import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { scenario, shot } from './watchbench.mjs'
import { solveSurvey } from './deciphers.mjs'
import { labModel } from '../web/sortietags.js'
import { unpackCasting, template, linkage, positionParts, castingBounds } from '../web/partsweep.js'
import { reachPoint } from '../web/reach.js'
import { originOf } from '../web/provenance.js'
import { labHops } from '../web/labdesk.js'
import { stars } from '../web/galaxy.js'

const book = JSON.parse(await readFile('internal/sim/territory.json'))
for (let i = 9410; i <= 9415; i++) {
  const file = await readFile(`web/art/soundings/${i}.bin`)
  const { parts } = unpackCasting(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.length),
    10000 + i,
  )
  const links = linkage(parts)
  assert(links.size >= 3)
  assert.equal(links.size, parts.length)
  for (const t of [0, 7.5, 314]) {
    positionParts(links, t, 0)
    for (const { q, offset } of links.values()) {
      assert(Math.abs(q.length() - 1) < 1e-5)
      assert(Number.isFinite(offset.length()))
    }
  }
  const geos = parts.map(template)
  const { radius } = castingBounds(geos)
  assert(radius > 1.5 && radius < 3.2, `${i} ${radius}`)
  for (const g of geos) g.dispose()
  assert.equal(labModel({ kind: i < 9412 ? 'beacon' : 'archive', variant: i }), i)
  assert.equal(labModel({ kind: 'drone', variant: i }), 0)
}
for (let tag of [27, 28]) {
  const pos = { id: 0, security: 0.7 }
  assert.equal(reachPoint(pos, 2 ** 27 + 256 + tag * 8), undefined)
  pos.security = 0.2
  if (tag === 28) assert.equal(reachPoint(pos, 2 ** 27 + 256 + tag * 8), undefined)
}
for (let k = 8680; k <= 8711; k++) {
  const a = book.articles[k - 5000]
  const info = originOf(book, a)
  assert(a.field && info.kit.includes(7069) && info.next.includes(a.stats.reaction))
  assert(info.hint.includes(book.articles[a.stats.labGas - 5000].name))
}

const room = (a) => a.read(() => messages.survey?.room)
const site = async (a) => {
  await a.wait(
    () => messages.survey?.room?.lab && document.querySelector('#commands [data-act="fieldVisit"]'),
  )
  await a.click('#commands [data-act=fieldVisit]')
  await a.arrive('survey')
  const card = a.p.locator('.ct-laboratory')
  await card.waitFor()
  return card
}
const fit = async (a, card, name) => {
  for (const [w, h] of [
    [390, 844],
    [920, 730],
    [1600, 1000],
  ]) {
    await a.p.setViewportSize({ width: w, height: h })
    await a.p.waitForTimeout(190)
    await card.evaluate((n) => n.closest('.ct-scene').scrollIntoView({ block: 'start' }))
    await a.stable(name + w)
    assert.deepEqual(
      await a.read(() =>
        [...document.querySelectorAll('.ct-laboratory,.lab-key,.ct-laboratory .ct-heading,.ct-vault')]
          .filter((n) => n.offsetWidth && n.scrollWidth > n.clientWidth + 3)
          .map((n) => [n.className, n.scrollWidth, n.clientWidth]),
      ),
      [],
    )
  }
}
const sight = async (a, stage) => {
  await a.p.locator('.lab-main button').click()
  await a.wait(() => !document.querySelector('#dialog[open]'))
  await shot(a, 'exterior-' + stage, 1950)
}
for (const name of ['labWork', 'labMirror']) {
  await scenario(name, async (a, b) => {
    const [card] = await Promise.all([site(a), site(b)])
    const r = await room(a)
    assert.equal(r.lab.relay, name === 'labMirror')
    assert.equal(r.open, true)
    assert.equal(r.vaults.length, 4)
    assert.ok(r.vaults.every((x) => !x.contents && !x.open))
    assert.equal(await card.locator('.lab-sight button').count(), 5)
    assert.equal(await a.p.locator('.ct-vault').count(), 4)
    await card.getByText('03', { exact: true }).click()
    await a.wait(() => document.querySelector('[data-cache="2"].current'))
    await fit(a, card, name)
    await sight(b, name)
    await card.getByText('01', { exact: true }).click()
    const front = a.p.locator('.ct-vault[data-cache="0"]')
    const begin = front.getByText('解析 01', { exact: true })
    assert(await begin.isDisabled())
    await front.getByText('锁定目标', { exact: true }).click()
    await a.wait(() => messages.survey?.room?.vaults?.[0].locked)
    await begin.click()
    await a.wait(() => messages.survey.room.decode?.rev)
    await a.stable(name + 'lattice')
    await b.wait(() => messages.survey?.room?.vaults?.[0].busy)
    assert(!(await room(b)).decode)
    if (name === 'labMirror') {
      await site(b)
      const busy = b.p.locator('.ct-vault[data-cache="0"]')
      assert(await busy.getByText('解析 01', { exact: true }).isDisabled())
      await b.stable('otherReader')
    }
    await solveSurvey(a, name)
    await a.wait(() => messages.survey.room.vaults[0]?.open)
    await b.wait(() => messages.survey.room.vaults[0]?.open)
    const first = (await room(a)).vaults[0]
    const sheet = r.lab.line.find((id) => first.contents[id])
    assert(sheet && first.contents[sheet] === 1)
    assert.deepEqual(first.contents, (await room(b)).vaults[0].contents)
    assert(!(await a.peek()).cargo?.[sheet])
    await front.evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await a.stable(name + 'opened')
    await front.getByText('提取物资', { exact: true }).click()
    await a.wait((id) => messages.workshop?.cargo?.[id] === 1, sheet)
    for (const u of [a, b])
      await u.wait(() => messages.survey.room.lab.taken === 1 && messages.survey.room.vaults.length === 3)
    assert.equal(await card.locator('.lab-sight button').count(), 4)
    await a.stable(name + 'taken')
  })
}
await scenario('labProbe', async (a) => {
  await a.shortcut('survey', 'x')
  const row = a.p.locator('.ct-hit').filter({ hasText: '蒸馏厂' }).first()
  await row.click()
  assert((await row.innerText()).includes('78.3%'))
  await a.wait(() => document.querySelector('.ct-results')?.innerText.includes('武装实验场'))
  assert.equal(await a.p.locator('.ct-results button').filter({ hasText: '跃迁' }).count(), 0)
  await a.stable('probe')
})
await scenario('labWatch', async (a, b) => {
  await site(a)
  await a.wait(() => !messages.survey.room.open && messages.scene?.rift?.wave === 1)
  assert.equal((await room(a)).waves, 2)
  assert.equal(await a.p.locator('.ct-vault button:disabled').filter({ hasText: '解析' }).count(), 4)
  await shot(a, 'watch', 300)
  await shot(b, 'watchSpace', 490)
})

for (const home of [0, 1, 81, 344, 1074, 3201, 4095]) {
  const route = new Map([[home, 0]])
  for (const [id, d] of route) for (const to of stars[id].links) if (!route.has(to)) route.set(to, d + 1)
  for (let mist = 8465; mist < 8473; mist++) {
    const table = labHops(home, mist)
    assert.equal(table.length, 4)
    const seen = new Set()
    for (const { id, jumps } of table) {
      const s = stars[id]
      assert.equal(s.region % 8, mist - 8465)
      const candidates = stars.filter(
        (other) =>
          other.security < 0.5 && other.region === s.region && (other.security === 0) === (s.security === 0),
      )
      assert.equal(jumps, Math.min(...candidates.map((v) => route.get(v.id))))
      assert.equal(jumps, route.get(id))
      seen.add(s.region * 2 + Number(s.security === 0))
    }
    assert.equal(seen.size, 4)
  }
}
await scenario('yard', async (a) => {
  await a.shortcut('market', 'r')
  await a.input('match', 8682)
  await a.click('.ct-lot[data-id="8682"]')
  await a.wait(() => messages.workshop?.item === 8682)
  assert(!(await a.peek()).vendor)
  await a.set('获取详情')
  const table = a.p.locator('.lab-regions[data-lineage="8465"]')
  await table.waitFor()
  const check = async (label) => {
    await table.evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await a.stable(label)
    const bad = await table.evaluate((e) =>
      [e, ...e.querySelectorAll('.lab-run')]
        .filter((n) => n.scrollWidth > n.clientWidth + 2)
        .map((n) => [n.className, n.scrollWidth, n.clientWidth]),
    )
    assert.deepEqual(bad, [])
  }
  await check('sourcing')
  await a.p.setViewportSize({ width: 390, height: 840 })
  await check('sourcingPhone')
  await a.p.setViewportSize({ width: 1600, height: 1000 })
  await a.set('属性')
  await check('sourcingPlate')
  const row = table.locator('[data-run]').first()
  const dest = Number(await row.getAttribute('data-run'))
  await row.locator('button').click()
  await a.wait((id) => document.querySelector('#planner')?._routeState?.()?.destination === id, dest)
  await shot(a, 'gatechain', 1060)
})
