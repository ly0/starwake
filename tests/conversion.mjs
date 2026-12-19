import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'

await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0, 1600, 1000)
    const { p, wait, peek, pick, input, hit, quote, sign, snapshot } = a
    await a.shortcut('stead', 'o')
    const open = async () => {
      await hit('postTab', '旧港档案')
      await wait(() => document.querySelectorAll('[data-roll]').length === 147)
    }
    const count = async (n) => wait((n) => document.querySelectorAll('[data-roll]').length === n, n)
    await open()
    const snap = async (name) => {
      await p.waitForTimeout(270)
      await snapshot(name)
      const vals = await p.evaluate(() => {
        const roll = document.querySelector('.port-roll')
        return {
          overflow: [
            document.querySelector('.ct-window'),
            roll,
            ...roll.querySelectorAll('article,.roll-filter,.roll-types,button'),
          ]
            .filter((x) => x.scrollWidth > x.clientWidth + 2)
            .map((x) => [
              x.tagName,
              x.className,
              x.clientWidth,
              x.scrollWidth,
              x.textContent.slice(0, 30),
            ])
            .slice(0, 4),
          broken: Array.from(roll.querySelectorAll('img')).filter((x) => !x.naturalWidth).length,
        }
      })
      assert.deepStrictEqual(vals, { overflow: [], broken: 0 }, name + ' ' + JSON.stringify(vals))
    }
    const ledger = (await peek()).pages.stead.archives
    assert.deepEqual(
      ledger.filter((x) => x.ours).map((x) => x.port),
      [316],
    )
    assert.equal(ledger[0].item, 5336)
    await snap('01-index')
    await p.locator('[data-legacy-type="5336"] button').click()
    await count(29)
    await pick('archiveState', 'ours')
    await count(1)
    await snap('02-seat')
    await pick('archiveState', 'all')
    await pick('archiveKind', 0)
    await input('archiveQuery', '泊川')
    await count(1)
    await input('archiveQuery', '')
    await count(147)
    for (const [width, height] of [
      [1024, 768],
      [390, 844],
      [320, 608],
      [844, 390],
      [1600, 1000],
    ]) {
      await p.setViewportSize({ width, height })
      await snap('check-' + width)
    }
    await p.locator('[data-here="316"] [data-cmd="usePermit"]').click()
    await wait(() => document.querySelector('[data-conversion="5336"]'))
    await input('naming', '双月台 · 沿星港')
    const check = (await peek()).pages.stead.survey.checks[0]
    assert(check.why && !check.refusal && check.rebuild)
    assert.equal(check.stock || 0, 0)
    const before = (await peek()).balance
    await snapshot('03-terms')
    const q = await quote('yardRebuild')
    assert.equal(q.charge, 85714200)
    assert.equal(q.wait, 87300)
    assert.match(q.warning, /解锚/)
    await snapshot('04-sign')
    await sign('yardRebuild')
    await wait(() => messages.workshop?.pages.stead?.current?.item === 5336)
    assert.equal((await peek()).balance, before - q.charge)
    const built = (await peek()).pages.stead.current
    assert.equal(built.title, '双月台 · 沿星港')
    assert(built.admin)
    await open()
    await pick('archiveState', 'sealed')
    await count(1)
    const receipt = (await peek()).pages.stead.archives[0].receipt
    assert.equal(receipt.yard, built.id)
    assert.equal(receipt.by, '泊川')
    await snap('05-receipt')
    await hit('jump', '查看成品')
    await wait(() => messages.workshop?.item === 5336 && !!document.querySelector('.ct-orders'))
    assert.equal((await peek()).vendor, 0)
    assert.equal(await a.qFor('dealer').count(), 0)
    await snapshot('06-trade')
    await hit('jump', '旧港档案')
    await count(29)
    assert.deepEqual(errors, [])
    console.log('PASS old port, live order, zero stock, register, reopen and market', receipt)
  },
  await chartworld('archives'),
)
