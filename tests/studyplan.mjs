// A real station purchase, a draft with two missing qualifications and a
// single, independently checked order. Do not advance the production clock.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const touch = process.env.SW_TOUCH === '1'
const ranks = Array(21).fill(0)
ranks[15] = 3
await game(
  async (pilot, errors) => {
    const { p, open, close, tab, wait, snapshot } = await pilot(touch ? 390 : 1480, touch ? 844 : 928, 0)
    const press = (key) => p.keyboard.press(key)
    const loc = (q) => p.locator(q)
    const hit = async (q) => (touch ? loc(q).first().tap() : loc(q).first().click())
    const act = (op) => hit('#content [data-do="' + op + '"]:visible')
    const confirm = (y) => hit('#checkAction [data-do=' + (y ? 'yes' : 'no') + ']')
    const zone = async (z) => {
      if (touch) await hit('.ed-mobile [data-name="' + z + '"]')
    }
    const deck = async (z) => {
      if (touch) await hit('.ft-mobile [data-name="' + z + '"]')
    }
    const check = async () =>
      p.evaluate(() => [
        messages.self.credits,
        messages.self.freight || 0,
        messages.brief.career.books?.known || 0,
        messages.brief.career.study?.length || 0,
        messages.brief.career.equipment?.order || 0,
      ])
    await open('market')
    await tab('books')
    await zone('browse')
    await hit('.ed-row[data-i="8"]')
    await hit('[data-do=edBook][data-mode=buy]')
    await confirm(true)
    await wait(() => messages.brief.career.books?.depots?.[0]?.[8] === 1)
    await hit('[data-do=edBook][data-mode=load]')
    await wait(() => messages.brief.career.books?.hold?.[8] === 1 && messages.self.freight === 1)
    await close()
    const initial = await check()
    assert.deepEqual(initial, [44420, 1, 0, 0, 0])
    await press('Alt+f')
    for (const id of [30, 42]) {
      await deck('browser')
      await hit('.ft-products [data-do=ftAdd][data-id="' + id + '"]')
    }
    await deck('report')
    await snapshot('needed')
    await act('ftMissing')
    await loc('#spName').waitFor()
    assert.equal(await loc('.sp-goal').count(), 2)
    assert.equal(await loc('.sp-job').count(), 3)
    assert.equal(await loc('.sp-purchase').count(), 2)
    await act('spSave')
    await wait(() => messages.brief.career.books?.plans?.length === 1)
    await snapshot('proposal')
    await zone('queue')
    await snapshot('quote')
    await act('spApply')
    const bill = await loc('#checkAction').innerText()
    for (const detail of ['谱线解码', '舰船货舱', '远程购买', '力场工程 I', '护盾提升研究 I', '1,105 CR'])
      assert.ok(bill.includes(detail), bill)
    await snapshot('consent')
    await confirm(false)
    assert.deepEqual(await check(), initial)
    await act('spApply')
    await confirm(true)
    await wait(
      () =>
        messages.brief.career.study?.length === 3 &&
        messages.self.credits === 43315 &&
        !messages.self.freight,
    )
    const state = await check()
    assert.deepEqual(state, [43315, 0, (1 << 8) | (1 << 16), 3, 0])
    assert.deepEqual(await p.evaluate(() => messages.brief.career.study.map((j) => [j.skill, j.rank])), [
      [8, 1],
      [2, 1],
      [16, 1],
    ])
    await snapshot('enrolled')
    await act('back')
    await deck('desk')
    assert.equal(await loc('.ft-socket.has').count(), 6)
    assert.equal(await loc('.ft-submit').isDisabled(), true)
    await deck('report')
    await loc('.ft-schedule time').waitFor()
    for (const mode of ['队列完成后', '全部 V', '我的技能']) {
      await act('ftRanks')
      assert.equal(await loc('[data-do=ftRanks]').innerText(), mode)
      assert.equal(await loc('.ft-submit').isDisabled(), true)
    }
    await snapshot('resumed')
    await close()
    await p.reload()
    await wait(
      () =>
        messages.self?.docked &&
        document.querySelector('#dossier button') &&
        messages.brief?.career?.books?.plans?.length === 1,
    )
    await open('skills')
    await tab('plans')
    await act('spLoad')
    assert.equal(await loc('.sp-goal').count(), 2)
    assert.equal(await loc('.sp-job').count(), 0)
    await act('spLibrary')
    const exported = await loc('#spExport').inputValue()
    assert.equal(exported, '谱线解码 I\n护盾提升研究 I')
    await loc('#spImport').fill('高级武器升级研究 I\n航行学 II\n航行学 III')
    await act('spRead')
    assert.equal(await loc('.sp-goal').count(), 2)
    assert.equal(await loc('.sp-job').count(), 10)
    assert.equal(await loc('.sp-purchase').count(), 3)
    await hit('[data-do=spUp][data-i="1"]')
    assert.match(await loc('.sp-goal').first().innerText(), /航行学/)
    await act('spDown')
    await zone('browse')
    if (!touch) await loc('.ed-row[data-i="10"]').dragTo(loc('.sp-goals'))
    else {
      await hit('.ed-row[data-i="10"]')
      await hit('[data-do=spSet][data-i="1"]')
    }
    assert.equal(await loc('.sp-goal').count(), 3)
    await act('spLibrary')
    await act('spLoad')
    assert.match(await loc('#checkAction').innerText(), /替换未保存的草稿/)
    await hit('#checkAction [data-do=no]')
    await act('spEdit')
    assert.equal(await loc('.sp-goal').count(), 3)
    await loc('#spName').fill('航行 <III>')
    await act('spSave')
    await wait(() => messages.brief.career.books.plans.length === 2)
    await act('spLibrary')
    await snapshot('archive')
    await act('spDelete')
    await confirm(false)
    assert.equal(await loc('.sp-record').count(), 2)
    await act('spDelete')
    await confirm(true)
    await wait(() => messages.brief.career.books.plans.length === 1)
    assert.deepEqual(await check(), state)
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      touch ? 'touch' : 'desktop',
      'fit to saved plan, local & remote consent, atomic queue, return to simulation, durable archive, import, reorder and deletion',
    )
  },
  { touch, states: [{ Docked: true, Credits: 45000, Career: { ranks } }], gpu: !!process.env.SW_GPU },
)
