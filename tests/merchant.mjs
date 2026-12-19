import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
await game(async (pilot) => {
  const { p, open, tab, wait, dock, snapshot, action, click } = await pilot(1620, 946)
  await dock()
  await open('market')
  await tab('merchant')
  await wait(() => document.querySelector('[data-do=merchantBuy]'))
  const rows = p.locator('.merchant-scroll button.market-line')
  const text = () => p.locator('.merchant-sheet').innerText()
  console.log('OFFERS', await rows.count(), (await text()).replaceAll('\n', ' '))
  await wait(() => Array.from(document.querySelectorAll('.trade-cover img')).every((i) => i.complete))
  await snapshot('broker-ports')
  assert.equal(await rows.first().getAttribute('data-quote'), '3-79245')
  assert.match(await text(), /105.04 AU/)
  // Check the two gate approaches and the complete powered stop.
  // tests/bullion.mjs flies this route to the same berth with 36 units.
  const quote = await text()
  assert.match(quote, /97\.2 秒/)
  assert.equal(quote.match(/光年 · 6\.0 秒/g)?.length, 2)
  assert.match(quote, /进港 · 8\.2 秒/)
  assert.match(quote, /每分钟毛利 \+911 CR/)
  const field = (key, value) => p.selectOption('[data-stock=' + key + ']', String(value))
  const top = () => rows.first().getAttribute('data-quote')
  const bad = () =>
    p.evaluate(() =>
      [
        ...document.querySelectorAll(
          '#content,.merchant-desk,.merchant-body,.merchant-sheet,.merchant-board,.merchant-scroll,.market-line,.freight-helm,.freq-card,.trade-sums,.freight-sort,.trade-receipt',
        ),
      ]
        .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
        .map((el) => [el.className, el.scrollWidth - el.clientWidth]),
    )
  await field('batch', 10)
  assert.ok(
    await rows.evaluateAll((list) =>
      list.every((el) => Number(el.querySelector('small')?.textContent.replace(/\D/g, '')) <= 10),
    ),
  )
  await field('commodity', 3)
  assert.match(await text(), /× 10/)
  await field('batch', 0)
  await field('commodity', 0)
  await click('[data-rank=margin]')
  assert.notEqual(await top(), '3-79245')
  await click('[data-rank=rate]')
  await action('merchantLoss')
  const start = await top()
  await click('[data-do=merchantPage][data-index="1"]')
  assert.notEqual(await top(), start)
  assert.equal(await p.locator('button.market-line.chosen').getAttribute('data-quote'), await top())
  await field('hops', 0)
  await wait(() => document.querySelector('button.market-line')?.textContent.includes('同星系'))
  await snapshot('broker-local')
  await field('hops', -1)
  await action('merchantLoss')
  await action('merchantSafety')
  assert.ok((await p.locator('.market-line i').count()) > 0)
  await snapshot('broker-risk')
  await action('merchantSafety')
  await action('merchantSimilar')
  await snapshot('broker-rates')
  console.log('SAME', await rows.count())
  assert.equal(await rows.count(), 5)
  const offers = await rows.allInnerTexts()
  console.log('COMPARISON', JSON.stringify(offers))
  // Two 10 km automatic approaches, 6.0 seconds each including the transfer tick.
  const seconds = [97.2, 99, 101.4, 102.2, 104.4]
  for (const [i, entry] of offers.entries()) {
    const lines = entry.split('\n')
    const shown = seconds[i] < 100 ? seconds[i].toFixed(1) + ' 秒' : '01m ' + (Math.ceil(seconds[i]) - 60) + 's'
    assert.ok(lines.includes(shown))
    assert.ok(lines.includes('+1,476'))
    const rate = Math.round((819 - 778) * 36 * 60 / seconds[i])
    assert.equal(lines.at(-1), '+' + rate.toLocaleString('zh-CN'))
  }
  await action('merchantSegments')
  assert.equal(await p.locator('.freq-card').count(), 3)
  const rulers = () =>
    p.locator('[data-ruler]').evaluateAll((a) => a.map((path) => Math.round(path.getTotalLength())))
  assert.deepEqual(await rulers(), [97, 520, 267])
  await snapshot('broker-survey')
  await action('merchantScale')
  assert.deepEqual(await rulers(), [520, 520, 520])
  await snapshot('broker-enlarge')
  await action('merchantScale')
  await p.locator('.freq-card').nth(1).click()
  await wait(() => document.querySelector('#dialog[data-tab=orbits] #content')?.textContent.includes('61.77 AU'))
  await snapshot('broker-metric')
  await click('#dialog [data-do=back]')
  await wait(() => document.querySelector('.freq-card'))
  await action('merchantSheets')
  for (const width of [1096, 920, 714, 450, 390, 320]) {
    await p.setViewportSize({ width, height: width === 320 ? 590 : 802 })
    if (width < 500) {
      const rank = p.locator('select[data-orderby]')
      await rank.selectOption('time')
      assert.equal(await rank.inputValue(), 'time')
      await rank.selectOption('rate')
    }
    await snapshot('broker-' + width)
    assert.deepEqual(await bad(), [])
    if (width <= 920) {
      await rows.first().click()
      await snapshot('broker-' + width + '-detail')
      assert.deepEqual(await bad(), [])
      await action('merchantSegments')
      await snapshot('broker-' + width + '-chart')
      assert.deepEqual(await bad(), [])
      if (await p.locator('.freq-summary').isVisible()) await action('merchantDetail')
      if (await p.locator('[data-do=merchantBack]').first().isVisible()) await action('merchantBack')
    }
  }
  await p.setViewportSize({ width: 1620, height: 946 })
  await action('merchantBuy')
  await snapshot('broker-pay')
  await click('#checkAction [data-do=yes]')
  await wait(() => messages.exchange.lot?.state === 'open' && !!document.querySelector('[data-do=merchantSail]'))
  assert.match(await text(), /随舰 36 \/ 36 件/)
  await p.waitForTimeout(1900)
  await snapshot('broker-loaded')
  assert.equal(await p.evaluate(() => messages.exchange.lot.paid), 778)
  await p.reload()
  await wait(() => messages.self?.docked && messages.brief && document.querySelector('#services button'))
  await open('market')
  await tab('merchant')
  await wait(() => document.querySelector('[data-do=merchantVoid]'))
  await action('merchantVoid')
  await click('#checkAction [data-do=no]')
  assert.equal(await p.evaluate(() => messages.exchange.lot.state), 'open')
  await action('merchantVoid')
  await click('#checkAction [data-do=yes]')
  await wait(() => messages.exchange.lot?.state === 'void')
  assert.deepEqual(await p.evaluate(() => [messages.self.credits, messages.self.freight]), [492, 36])
  console.log('PASS market comparisons, scales, real system chart, ownership after reload and cancellation')
})
