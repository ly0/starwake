import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'

const fixture = await chartworld('officers')
const { society } = fixture.universe
const [g] = Object.values(society.charters)
assert(!g.establishment)
fixture.pilotNames = ['林疏', '魏星禾']
g.name = '逐潮联运'
g.tag = 'TIDE'
g.records[0].label = '林疏 创立军团'
g.about = '白鹿径和曙光往返班次，周末增开深空航线。'
for (let i = 2; i < 68; i++) {
  const id = 'uc' + i.toString(16).padStart(15, '0')
  fixture.pilotIds.push(id)
  fixture.pilotNames.push(
    ['沈清', '贺川', '江北', '崔山', '林岬', '舒兰', '叶风', '汪明', '冬柯', '周浩', '韩墨'][i % 11] +
      ['岚', '尧', '熙', '沐', '昕', '乐', '宁'][Math.floor(i / 11)],
  )
  fixture.states.push(fixture.states[1])
  g.members[id] = i % 7 === 0 ? 2 : 1
  society.rosters[id] = g.id
}
await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0, 1600, 1000)
    const b = await charter(pilot, 1, 1280, 820)
    const yes = (u) => u.click('#checkAction [data-do=yes]')
    for (const x of [a, b]) {
      await x.open('guild')
      await x.tab('roles')
      await x.wait(() => messages.social?.origin === 1 && messages.social.roll?.total === 68)
    }
    assert.equal(await b.p.locator('[data-do=expandRanks]').count(), 0)
    assert.equal(await a.read(() => messages.social.roll.limit), 80)
    assert.equal(await a.p.locator('.recruit[data-key]').count(), 48)
    await a.snapshot('officers')
    await a.action('expandRanks')
    await a.snapshot('upgrade')
    await yes(a)
    await b.wait(() => messages.social.roll.limit === 12600)
    await a.wait(() => messages.social.roll.limit === 12600)
    await a.click('[data-do=rollPage][data-index="1"]')
    await a.wait(() => messages.social.roll.offset === 48)
    await a.p.waitForFunction(() => document.querySelectorAll('.recruit[data-key]').length === 20)
    assert.equal(await a.read(() => messages.social.guild.members[messages.self.id]), 3)
    assert.equal(await a.p.locator('.recruit [data-do=kick]').count(), 20)
    await a.snapshot('roll')
    await a.p.selectOption('.member-search [name=rank]', '2')
    await a.p.selectOption('.member-search [name=presence]', '1')
    await a.click('.member-search button.primary')
    await a.wait(() => messages.social.roll.offset === 0 && messages.social.roll.matched === 1)
    await a.p.locator('.recruit').filter({ hasText: '魏星禾' }).waitFor()
    await a.snapshot('match')
    for (const [width, height] of [
      [375, 812],
      [768, 798],
      [1024, 680],
      [1440, 900],
    ]) {
      await a.p.setViewportSize({ width, height })
      await a.p.waitForTimeout(280)
      const bad = await a.read(() =>
        [...document.querySelectorAll('.cert, .cert-grades,.member-search,.recruit,#content,#dialog')]
          .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 3)
          .map((e) => [e.id || e.className, e.scrollWidth, e.clientWidth]),
      )
      assert.deepEqual(bad, [], width + 'px overflow ' + JSON.stringify(bad))
      await a.snapshot('layout-' + width)
    }
    await a.click('.recruit [data-do=changeRank][data-value="3"]')
    await yes(a)
    await b.wait(() => messages.social.guild?.members[messages.self.id] === 3)
    await b.p.waitForSelector('[data-do=expandRanks]')
    assert(await b.p.locator('[data-do=expandRanks]').isDisabled())
    await a.p.reload()
    await a.wait(() => messages.social?.roll?.limit === 12600)
    await b.snapshot('inherited')
    await b.click('.cert-grades button >> nth=1')
    await b.wait(() => messages.workshop?.item === 8108)
    for (const [i, id] of [8108, 8109, 8110].entries()) {
      if (i) {
        await b.close()
        await b.open('guild')
        await b.tab('roles')
        await b.p
          .locator('.cert-grades button')
          .nth(i + 1)
          .click()
        await b.wait((id) => messages.workshop?.item === id, id)
      }
      const bought = await b.trade('dealer')
      assert.equal(bought.stock[id], 1)
      const injected = await b.trade('inject')
      assert.equal(injected.pages.academic.file.injected[276 + i], true)
      assert.equal(injected.stock?.[id] || 0, 0)
      await b.p.waitForSelector('.ct-course')
      assert(await b.qFor('train').first().isDisabled())
      await b.snapshot('book-' + id)
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS 68 legacy roster, role and presence filters, 4 widths, expansion, succession, 3 books, prerequisites and reload',
    )
  },
  { gpu: false, ...fixture },
)
