// A book is local freight. Buying at the school and leaving it there
// must not make that same physical copy available at the refinery.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { portAt } from '../web/galaxy.js'
const here = portAt(256, 37)
await game(
  async (pilot) => {
    const { p, wait, open, close, tab, action, click, snapshot } = await pilot(1460, 904, 0)
    const credits = () => p.evaluate(() => messages.self.credits)
    const confirm = async () => click('#checkAction [data-do=yes]')
    const select = async (i) => click('.ed-row[data-i="' + i + '"]')
    const book = (mode) => p.locator('[data-do=edBook][data-mode="' + mode + '"]')
    const buy = async (i) => {
      await select(i)
      await book('buy').click()
      assert.match(await p.locator('#checkAction').innerText(), /学宫折扣/)
      await confirm()
      await wait(([port, k]) => messages.brief.career.books?.depots?.[port]?.[k] === 1, [here, i])
    }
    await click('#services [data-act=bay-works]')
    const stations = p.locator('.bay-special[data-page=skills]')
    assert.match(await stations.innerText(), /学宫购书/)
    assert.match(await stations.getAttribute('title'), /实体技能书/)
    assert.match(await p.locator('.slipServices [data-page=ship]').innerText(), /槽位/)
    await stations.click()
    await select(16)
    assert.match(await book('buy').innerText(), /722 CR/)
    assert.match(await book('direct').innerText(), /1,105 CR/)
    await buy(16)
    await buy(8)
    await book('load').click()
    await wait(() => messages.self.freight === 1)
    assert.equal(await credits(), 28500 - 722 - 493)
    await snapshot('local')
    await close()
    // Leave one drive in the school and transport one with the book.
    const trade = async (mode, n) => {
      await p.fill('#pm-count', String(n))
      await click('.pm-terminal [data-mode="' + mode + '"]')
      await confirm()
    }
    await open('market')
    await tab('parts')
    await wait(() => messages.parts?.item === 77)
    await trade('buy', 2)
    await wait(() => messages.parts.stock[77] === 2)
    await trade('pack', 1)
    await wait(() => messages.self.freight === 6 && messages.parts.stock[77] === 1)
    await close()
    await click('.bay-adjacent[data-way="20"]')
    await click('.orbit-actions [data-do=mooring]')
    await wait(() => messages.self.action === 'cross', null, 30000)
    await wait(() => messages.self.docked && messages.scene.sector.orbit === 20, null, 50000)
    await open('cargo')
    await tab('parts')
    await wait(
      (k) =>
        messages.parts?.item === 77 &&
        messages.parts.stock[77] === 0 &&
        messages.parts.assets?.some((r) => r.port === k && r.item === 77 && r.units === 1),
      here,
    )
    assert.equal(await p.evaluate(() => messages.self.freight), 6)
    await trade('unpack', 1)
    await wait(() => messages.self.freight === 1 && messages.parts.stock[77] === 1)
    await snapshot('transfer')
    await close()
    await open('skills')
    await tab('books')
    await select(16)
    await p.locator('[data-do=edPort][data-i="' + here + '"]').waitFor()
    assert.equal(await book('depot').count(), 0)
    assert.match(await book('buy').innerText(), /850 CR/)
    await snapshot('other-station')
    await select(8)
    await book('trainHold').click()
    await confirm()
    await wait(() => messages.brief.career.study?.[0]?.skill === 8 && !messages.self.freight)
    assert.ok(await p.evaluate((n) => messages.brief.career.books.depots[n][16] === 1, here))
    assert.equal(await credits(), 28500 - 5300 - 722 - 493)
    await select(9)
    await action('edMakePlan')
    await action('spApply')
    assert.match(await p.locator('#checkAction').innerText(), /1,235 CR/)
    await confirm()
    await wait(() => messages.brief.career.study?.length === 2)
    assert.equal(await credits(), 28500 - 5300 - 722 - 493 - 1235)
    assert.deepEqual(await p.evaluate(() => messages.brief.career.study.map((j) => j.skill)), [8, 9])
    await tab('books')
    await select(16)
    await click('[data-do=edPort][data-i="' + here + '"]')
    await wait(() => document.querySelector('.orbital-row.chosen')?.dataset.way === '37')
    await snapshot('route-back')
    await click('.orbit-actions [data-do=mooring]')
    await wait(() => messages.self.action === 'cross', null, 30000)
    await wait(() => messages.self.docked && messages.scene.sector.orbit === 37, null, 50000)
    await open('cargo')
    await tab('parts')
    await wait(
      (k) =>
        messages.parts?.sector === k &&
        messages.parts.stock[77] === 1 &&
        messages.parts.assets?.some((r) => r.port !== k && r.item === 77 && r.units === 1),
      here,
    )
    await snapshot('two-ports')
    await close()
    await open('skills')
    await tab('books')
    await select(16)
    await action('edMakePlan')
    await action('spApply')
    assert.match(await p.locator('#checkAction').innerText(), /本地机库/)
    await confirm()
    await wait(() => messages.brief.career.study?.length === 4)
    assert.equal(await credits(), 28500 - 5300 - 722 - 493 - 1235)
    assert.deepEqual(await p.evaluate(() => messages.brief.career.study.map((j) => j.skill)), [8, 9, 2, 16])
    assert.ok(await p.evaluate((n) => !messages.brief.career.books?.depots?.[n], here))
    console.log(
      'PASS school discount, standard remote quote, co-orbital equipment delivery, private local hangar, book consumption, free training and non-primary-port plan',
    )
  },
  { states: [{ Sector: 256, Orbit: 37, Docked: true }], gpu: true },
)
