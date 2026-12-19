// Real-time order, study and flight with two private pilots. The producer
// and buyer both start docked in the starter ship, without materials or LP.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { writeFileSync } from 'node:fs'
const base = pathToFileURL(process.cwd() + '/')
const from = (file) => import(new URL(file, base))
const { game } = await from('tests/harness.mjs')
const { bench } = await from('tests/pressdesk.mjs')
const { prepare, record, encodeMemory, chapters } = await from('tests/capture.mjs')
const { starter, pack } = await from('web/fitdata.js')
const { default: catalog } = await import(new URL('internal/sim/catalog.json', base), {
  with: { type: 'json' },
})
const ship = starter({ catalog }),
  original = pack(ship)
const states = ['岚川', '北轮商社'].map(() => ({
  Docked: true,
  Credits: 28500,
  Career: { equipment: { ships: [original], order: 1 } },
}))
const film = process.env.SW_YARD_FILM
const folder = process.env.SW_TEST_ARTIFACTS
const notes = [],
  frames = []
await game(
  async (pilot, errors) => {
    const a = await pilot(1920, 1080, 0)
    const b = await pilot(1320, 820, 1)
    const { p, click, wait, close, snapshot, action } = a
    const { act, open, state, submit, enabled, select, finish } = bench(a)
    const key = (k) => p.keyboard.press(k)
    const ok = () => click('#checkAction [data-do=yes]')
    const back = () => click('#window [data-do=back]')
    const money = () => p.evaluate(() => messages.self.credits)
    const check = async (n) => {
      await wait((n) => messages.self.credits === n, n)
      return n
    }
    const shot = async (tag, ms = 2100) => {
      console.log('step', tag, 'balance', await money())
      await p.mouse.move(62, 986)
      notes.push([tag, Date.now() / 1000])
      await p.waitForTimeout(film ? ms : 660)
      if (folder && !film) await snapshot(tag)
      assert.deepEqual(errors, [])
    }
    const stage = async (mark) => {
      mark('岚港 · 先查现货')
      await shot('port', 1550)
      await key('b')
      await a.tab('parts')
      await wait(() => messages.parts?.item === 77 && document.querySelector('.pm-hero'))
      await shot('store')
      await click('[data-do=pmPress]')
      await state('buy', 77)
      await act('checkfit')
      await p.locator('.pb-fitcheck').waitFor()
      assert.match(await p.locator('.pb-fitcheck').innerText(), /喷注调校 I/)
      await shot('untrained')
      mark('喷注调校 I · 注入技能书')
      await click('.pb-required [data-go=skills]')
      await p.locator('[data-do=spApply]').first().waitFor()
      await shot('queue')
      await action('spApply')
      await shot('tuition')
      await ok()
      await wait(() => messages.brief.career.study?.[0]?.skill === 13)
      assert.deepEqual(
        await p.evaluate(() => messages.brief.career.study.map((j) => [j.skill, j.rank, j.end - j.start])),
        [[13, 1, 85]],
      )
      await check(27382)
      await back()
      await state('buy', 77)
      if (await p.locator('.pb-fitcheck').isVisible()) await act('checkfit')
      mark('导流 I · 为两件成品备料')
      await shot('original', 2400)
      await submit('buy', async (_, m) => {
        assert.equal(m.quote.cost, 3500)
        await shot('lease', 1350)
      })
      await state('make')
      await check(23882)
      await act('more')
      await act('buyMissing')
      const bill = await enabled('make')
      console.log('invoice', bill.quote.cost, bill.quote.fee, bill.quote.seconds)
      assert.deepEqual([bill.quote.cost, bill.quote.fee, bill.quote.seconds], [4720, 260, 26])
      await shot('batch', 3460)
      await submit('make', async () => {
        await shot('payment', 2590)
      })
      await check(19162)
      const work = await state('deliver')
      assert.deepEqual(work.ledger.jobs[0].inputs, bill.quote.lines)
      mark('装配台 · 跟踪一批生产')
      await shot('working', 3500)
      await act('inspect')
      await wait(() => document.querySelectorAll('[data-task=role]').length > 2)
      await shot('casting', 1900)
      await act('unfold')
      await shot('expanded', 1500)
      const r = await p.locator('.pb-bed').boundingBox()
      const x = r.x + r.width * 0.42,
        y = r.y + r.height * 0.48
      await p.mouse.move(x, y)
      await p.mouse.down()
      for (let k = 1; k <= 45; k++) {
        await p.mouse.move(x + 3.5 * k, y - 34 * Math.sin((k * Math.PI) / 45))
        if (film) await p.waitForTimeout(21)
      }
      await p.mouse.up()
      await shot('turn', 1250)
      await click('.pb-bearings button:nth-child(2)')
      await act('solo')
      await shot('cut', 1550)
      await act('reset')
      await p.waitForTimeout(700)
      await act('inspect')
      await shot('heads', 4120)
      await close()
      await key('u')
      await a.tab('jobs')
      await p.locator('.job').filter({ hasText: '导流' }).first().waitFor()
      await shot('jobs', 3480)
      await click('.job button')
      await state('deliver', 77)
      await shot('back', 2410)
      await enabled('deliver', 32000)
      await shot('arrived', 1110)
      assert.match(await finish(), /2 件/)
      await wait(() => messages.brief.parts?.[77] === 2)
      mark('成品入库 · 留一件，卖一件')
      await shot('collect', 2560)
      await act('resale')
      await wait(() => messages.parts?.item === 77 && messages.parts?.stock?.[77] === 2)
      await p.fill('#pm-count', '1')
      await p.fill('#pm-limit', '2490')
      await shot('sale')
      await click('[data-do=pmOrder][data-mode=ask]')
      await shot('offer', 1520)
      await ok()
      await wait(() => messages.parts.open?.[0]?.price === 2490 && messages.brief.parts?.[77] === 1)
      await shot('listed', 1770)
      await b.p.keyboard.press('b')
      await b.tab('parts')
      await b.wait(() => messages.parts?.counter?.total === 2490)
      if (!film) await b.snapshot('buyer')
      await b.click('.pm-match [data-mode=counter]:enabled')
      await b.click('#checkAction [data-do=yes]')
      await b.wait(() => messages.self.credits === 26010 && messages.brief.parts?.[77] === 1)
      if (!film) await b.snapshot('bought')
      await wait(() => messages.parts.clearing > 0)
      console.log('buyer paid, seller clearing', await p.evaluate(() => messages.parts.clearing))
      await shot('sold', 1940)
      const earned = await p.evaluate(() => messages.parts.clearing)
      await click('[data-do=pmSettle]:enabled')
      await check(19162 + earned)
      await shot('cleared', 1860)
      await close()
      mark('低槽二 · 重量和技能门槛')
      await open()
      await select(83)
      if (!(await p.locator('.pb-fitcheck').isVisible())) await act('checkfit')
      await act('seat', 17)
      await shot('plate', 2240)
      await act('variant', 86)
      await shot('tech', 2180)
      await act('variant', 87)
      await shot('faction', 2940)
      assert.match(await p.locator('.pb-fitcheck').innerText(), /1,515 t/)
      await select(77)
      await act('seat', 8)
      await act('variant', 80)
      await shot('rank4')
      await act('variant', 81)
      await shot('rank2', 2530)
      const pick = (k, opt) =>
        click('.mc-panel [data-key="' + k + '"]' + (opt ? '[data-option="' + opt + '"]' : ''))
      await click('.pb-conditions [data-go=market]')
      await pick('focus', 80)
      await pick('pin')
      await pick('focus', 81)
      await shot('compare', 2950)
      await pick('pair')
      await p.locator('.mc-ports[data-mounted] canvas').waitFor()
      await shot('pair', 2740)
      await pick('unfold')
      await shot('details', 2770)
      await pick('unfold')
      await pick('tab', 'supply')
      await shot('source', 3120)
      await pick('tab', 'skills')
      await shot('train', 3800)
      await close()
      await open()
      await select(77)
      if (!(await p.locator('.pb-fitcheck').isVisible())) await act('checkfit')
      await act('seat', 8)
      await wait(() => messages.brief.career.ranks[13] === 1, null, 95000)
      await wait(() => document.querySelector('.pb-fitcheck')?.innerText.includes('符合装舰'))
      mark('中槽一 · 训练完成，启用成品')
      await shot('qualified', 2500)
      await act('trial')
      await p.locator('.outfit.simulation').waitFor()
      ship.slots[8] = 77
      assert.equal(await p.locator('.outfit').getAttribute('data-code'), pack(ship))
      await shot('trial', 2400)
      await click('.ft-submit:enabled')
      await shot('invoice')
      await ok()
      await wait(
        (k) => messages.brief.career.equipment.ships[0] === k && !messages.brief.parts?.[77],
        pack(ship),
      )
      await check(19162 + earned)
      await shot('fitted', 2010)
      await close()
      await click('#services [data-act=undock]')
      await wait(() => !messages.self.docked)
      mark('离港 · 实飞加力环绕')
      await shot('depart', 2900)
      await wait(() => messages.self.action !== 'castoff')
      await click('#rows [data-select=port]')
      await key('Backquote')
      await key('w')
      await shot('orbit', 2100)
      await key('Enter')
      await wait(() => messages.self.action === 'orbit' && messages.self.orbitKm === 5)
      await key('Alt+F1')
      await wait(() => messages.self.boost > 0)
      await shot('flight', 3600)
      await wait(() => !messages.self.boost, null, 15000)
      await shot('coast', 3070)
      console.log(
        'PASS two pilots, one fresh book, two units made, one sold, paid out, one fitted and boosted',
        await money(),
      )
    }
    await p.bringToFront()
    await p.waitForTimeout(1360)
    try {
      if (film) {
        await record(p, film, stage, frames)
        writeFileSync(join(film, 'steps.json'), JSON.stringify(notes, null, 2))
      } else await stage(console.log)
      assert.deepEqual(errors, [])
    } catch (e) {
      await snapshot('diagnostic')
      console.log('errors', errors)
      throw e
    }
  },
  {
    states,
    gpu: true,
    prepare: film ? prepare : undefined,
    serverBinary: process.env.SW_TEST_SERVER,
    pilotNames: ['岚川', '北轮商社'],
  },
)
if (film) {
  const file = join(film, 'first.mp4')
  await encodeMemory(film, file, frames)
  chapters(film, file, join(film, 'first-order.mp4'), '星潮 · 岚港首单')
}
