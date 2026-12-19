// Buy and consume actual books on an isolated server. The browser must not
// count a book, a paid invoice, or a planned level as completed training.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

const touch = process.env.SW_TOUCH === '1'
await game(
  async (pilot) => {
    const { p, wait, click, open, tab, close, action, snapshot } = await pilot(
      touch ? 390 : 1456,
      touch ? 844 : 890,
      0,
    )
    const zone = async (name) => {
      if (touch) await click('[data-name="' + name + '"]')
    }
    const pick = async (i) => {
      await zone('browse')
      await click('.ed-row[data-i="' + i + '"]')
    }
    const confirm = async (yes) => click('#checkAction [data-do=' + (yes ? 'yes' : 'no') + ']')
    const buy = async (mode, yes = true) => {
      await click('[data-do=edBook][data-mode=' + mode + ']')
      if (mode !== 'load' && mode !== 'store') await confirm(yes)
    }
    const credits = () => p.evaluate(() => messages.self.credits)
    const brief = () => p.evaluate(() => messages.brief.career)
    const known = async (i) => wait((i) => (messages.brief.career.books?.known || 0) & (1 << i), i)
    const price = await credits()
    await open('skills')
    await pick(19)
    assert.equal(await p.locator('[data-do=train]').count(), 0)
    await buy('buy', false)
    assert.equal(await credits(), price)
    await buy('buy')
    await wait(() => messages.brief.career.books?.depots?.[0]?.[19] === 1)
    assert.equal(await credits(), price - 1050)
    assert.equal((await brief()).ranks[19], 0)
    await snapshot('skillbook-received')
    await close()
    await open('cargo')
    await tab('vault')
    const stack = p.locator('.hold-book[data-skill="19"]')
    await stack.waitFor({ state: 'visible' })
    await snapshot('skillbook-hangar')
    if (!touch) {
      await stack.click({ button: 'right' })
      await confirm(false)
      assert.equal((await brief()).books.depots[0][19], 1)
    } else await stack.tap()
    await buy('load')
    await wait(() => messages.brief.career.books?.hold?.[19] === 1 && messages.self.freight === 1)
    await close()
    await open('cargo')
    await tab('hold')
    await stack.waitFor({ state: 'visible' })
    await stack.click()
    assert.equal(await p.locator('[data-mode=trainHold]').isDisabled(), true)
    await buy('hold')
    await known(19)
    let c = await brief()
    assert.equal(c.ranks[19], 0)
    assert.equal(c.books.hold?.[19] || 0, 0)
    assert.equal(c.study?.length || 0, 0)
    assert.equal(await credits(), price - 1050)
    await wait(() => !messages.self.freight)
    await close()
    await open('skills')
    await pick(19)
    assert.equal(await p.locator('[data-do=train]').isDisabled(), true)
    await click('.ed-require[data-i="18"]')
    await buy('direct')
    await known(18)
    await pick(4)
    await buy('direct')
    await known(4)
    const paid = price - 1050 - 1118 - 1144
    assert.equal(await credits(), paid)
    await pick(19)
    await action('train')
    await confirm(true)
    await wait(() => messages.brief.career.study?.length === 7)
    await zone('queue')
    await action('edPause')
    await wait(() => messages.brief.career.books?.paused)
    c = await brief()
    assert.deepEqual(
      c.study.map((j) => [j.skill, j.rank, j.cost]),
      [
        [4, 1, 0],
        [4, 2, 0],
        [18, 1, 0],
        [18, 2, 0],
        [18, 3, 0],
        [18, 4, 0],
        [19, 1, 0],
      ],
    )
    assert.equal(await credits(), paid)
    await snapshot('skill-queue')
    // A dependency cannot be dragged behind its dependent.
    await click('.ed-lesson[data-row="6"] [data-delta="-1"]')
    await wait(() => messages.notice?.text.includes('先后顺序'))
    assert.deepEqual((await brief()).study, c.study)
    await p.reload()
    await wait(() => messages.self?.docked && messages.brief?.career?.books?.paused)
    assert.deepEqual((await brief()).study, c.study)
    await open('skills')
    await zone('queue')
    await action('edPause')
    await wait(() => !messages.brief.career.books.paused)
    await action('untrain')
    await confirm(true)
    await wait(() => messages.brief.career.study?.length === 6)
    await known(19)
    assert.equal(await credits(), paid)
    // A remote purchase works from space. A hangar delivery is station-only.
    await close()
    await p.keyboard.press('5')
    await wait(() => !messages.self.docked)
    await open('skills')
    await pick(9)
    assert.equal(await p.locator('[data-mode=buy]').isDisabled(), true)
    await buy('direct')
    await known(9)
    assert.equal(await credits(), paid - 1235)
    assert.equal((await brief()).ranks[9], 0)
    await action('train')
    await wait(() => messages.brief.career.study?.length === 7)
    assert.equal(await credits(), paid - 1235)
    if (!touch) {
      const a = p.locator('.ed-lesson[data-row="6"]')
      await a.dragTo(p.locator('.ed-lesson[data-row="0"]'))
      await wait(() => messages.brief.career.study?.[0].skill === 9)
    }
    console.log(
      'PASS local and remote skillbooks, hold, injection, dependency chain, no tuition, pause, persistence and queue edits',
      { touch },
    )
  },
  { states: [{ Docked: true }], gpu: false, touch },
)
