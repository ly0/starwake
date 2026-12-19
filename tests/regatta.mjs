import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { reference, label, scoreSummary, rating } from '../web/racepath.js'

await game(async (pilot) => {
  const { p, wait, click, tab, open, action, snapshot, close } = await pilot(1680, 965)
  p.on('pageerror', (e) => console.error(e.message))
  const shot = async (name) => {
    await p.mouse.move(17, 89)
    await p.waitForTimeout(330)
    await snapshot('trial-' + name)
  }
  const cup = async (i) => {
    await p.locator(`.race-menu [data-cup="${i}"]`).click()
  }
  const fit = async (width, height) => {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(280)
    const bad = await p.evaluate(() =>
      Array.from(
        document.querySelectorAll(
          '.regatta,.race-menu,.race-menu button,.race-venue,.race-hero,.race-body,.race-cta,.race-left,.race-prizes,.race-timeline,.race-timeline>div,.race-sequence button,.race-board,.race-pb,.ranking,#content',
        ),
      )
        .filter((n) => n.clientWidth > 0 && n.scrollWidth > n.clientWidth + 2)
        .map((n) => [n.className, n.scrollWidth, n.clientWidth]),
    )
    console.log(width, height, bad)
    await shot('entry-' + width)
    assert.deepEqual(bad, [])
  }
  await p.keyboard.press('Alt+y')
  await p.locator('.regatta').waitFor()
  await wait(() => messages.regatta?.courses?.length === 9)
  const data = await p.evaluate(() => messages.regatta)
  const drive = await p.evaluate(() => messages.brief.stats.drive)
  assert.equal(drive.cruise, 1800)
  assert.equal(data.ms, 200)
  assert.equal(data.radius, 12.5)
  for (const [i, c] of data.courses.entries()) {
    await cup(i)
    const brief = reference(c, 0, drive.cruise, drive)
    assert.ok(brief && brief.au > 0)
    assert.equal(rating(Math.round(brief.time * 5), c, data.ms), 3)
    assert.equal(await p.locator('.race-hero h2').innerText(), c.name)
    assert.equal(await p.locator('.race-sequence button').count(), c.path.length)
    assert.match(
      await p.locator('.race-timeline').innerText(),
      new RegExp(brief.time.toFixed(1) + ' s'),
    )
    console.log(c.name, c.path.map(label).join(' → '), brief.time.toFixed(1))
    if ([1, 2, 3, 6, 7, 8].includes(i)) await shot('line-' + i)
  }
  await cup(7)
  await action('regStart')
  await wait(() => document.querySelector('.landing-select select')?.value === 'o22')
  await close()
  await open('map')
  await tab('regatta')
  await cup(2)
  for (const [w, h] of [
    [1366, 768],
    [1100, 698],
    [998, 633],
    [890, 520],
    [600, 686],
    [393, 852],
    [320, 568],
    [1620, 946],
  ])
    await fit(w, h)
  await click('.race-sequence button[data-i="2"]')
  await wait(() => document.querySelector('.orbital-row.chosen')?.dataset.way === '34')
  await shot('where')
  await close()
  await p.keyboard.press('Alt+y')
  await cup(0)
  const start = await p.evaluate(() => messages.self.credits)
  await action('regJoin')
  await wait(() => messages.brief?.trial?.stage === 'waiting')
  await wait(() => document.querySelector('.landing-select select')?.value === 'o34')
  await p.locator('.terminal-km').selectOption('23')
  await shot('range')
  await click('.route-summary .btn')
  await wait(() => messages.brief?.trial?.stage === 'flying')
  await shot('timer')
  await wait(() => !document.getElementById('world').dataset.line)
  await wait(() => messages.scene.sector.orbit === 34 && messages.self.action === 'idle', null, 32000)
  await p.waitForTimeout(650)
  assert.equal(await p.evaluate(() => messages.brief.trial.stage), 'flying')
  await wait(() => document.getElementById('world').dataset.line?.startsWith('line'))
  await shot('too-far')
  await click('#raceReadout [data-act=viewLine]')
  await wait(() => document.getElementById('world').dataset.watchLane === 'race')
  await p.waitForTimeout(1310)
  await shot('overhead')
  await p.keyboard.press('t')
  await shot('tactical')
  await p.keyboard.press('t')
  await p.keyboard.press('h')
  await wait(() => !document.getElementById('world').dataset.line)
  await shot('clean')
  await p.keyboard.press('h')
  await wait(() => !!document.getElementById('world').dataset.line)
  await click('#raceReadout [data-act=runNext]')
  await wait(() => messages.brief?.trial?.stage === 'finished')
  await wait(() => document.getElementById('world').dataset.line?.startsWith('crossed'))
  await shot('finish')
  const r = await p.evaluate(() => messages.brief.trial)
  console.log(r, scoreSummary(r))
  assert.equal(r.folds, 1)
  assert.equal(r.jumps, 0)
  assert.ok(r.ticks > 15 * 5)
  assert.ok(r.improved)
  assert.ok(r.ticks > data.courses[0].gold * 5)
  assert.equal(r.earned, r.ticks <= data.courses[0].silver * 5 ? 1200 : 800)
  await click('#raceReadout [data-page=map]')
  await wait(() => document.querySelectorAll('.ranking.self').length === 1)
  await shot('medal')
  assert.match(await p.locator('.regatta').innerText(), /首次完赛/)
  await fit(390, 816)
  await p.locator('.ranking').scrollIntoViewIfNeeded()
  await shot('medal-390')
  await close()
  await p.reload()
  await wait(() => messages.self && messages.brief?.career?.times?.[0]?.ticks > 0)
  assert.equal(await p.evaluate(() => messages.self.credits), start + r.earned)
  assert.equal(await p.evaluate(() => !!messages.brief.trial), false)
  await p.keyboard.press('Alt+y')
  await p.locator('[data-regatta]').selectOption('0')
  await wait(() => document.querySelector('.ranking.self'))
  await shot('saved')
  console.log(
    'PASS nine regatta tracks, chart launch, time accounting outside control radius, regatta records and rejoin',
  )
})
