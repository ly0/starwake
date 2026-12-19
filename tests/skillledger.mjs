import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { threshold, ledger, totalPoints } from '../web/skillpoints.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const touch = !!process.env.SW_TOUCH
const ranks = Array(catalog.skills.length).fill(0)
ranks[1] = 2
ranks[2] = 5
ranks[13] = 1
const base = ranks.reduce((a, r, i) => a + threshold(catalog.skills[i], r), 0)
assert.deepEqual(
  Array.from({ length: 6 }, (_, i) => threshold(catalog.skills[0], i)),
  [0, 250, 1414, 8000, 45255, 256000],
)
const c = { ranks, study: [{ skill: 0, rank: 1, start: 20, end: 60 }], books: { progress: [5] } }
const s = { catalog, brief: { career: c } }
assert.equal(ledger(s, 0, 20).score, 27)
assert.equal(ledger(s, 0, 35).score, 111)
assert.equal(totalPoints(s, 35), base + 111)
c.books.paused = 30
assert.equal(totalPoints(s, 300), base + 83)
c.study = []
assert.equal(totalPoints(s, 300), base + 27)
await game(
  async (pilot) => {
    const { p, wait, open, tab, close, snapshot } = await pilot(touch ? 390 : 1520, touch ? 844 : 932, 0)
    const hit = (q) => (touch ? p.locator(q).first().tap() : p.locator(q).first().click())
    const act = (k) => hit('#content [data-do=' + k + ']:visible')
    const zone = async (n) => {
      if (touch) await hit('.ed-mobile [data-name=' + n + ']')
    }
    const filter = (n) => hit('[data-do=edFilterLedger][data-name="' + n + '"]')
    const pts = (q) =>
      p
        .locator('[data-skill-sp="' + q + '"]')
        .first()
        .innerText()
        .then((a) => +a.replaceAll(',', ''))
    const total = () => pts('all')
    await open('skills')
    await tab('ranks')
    assert.equal(await total(), base)
    assert.equal(await p.locator('.sk-card').count(), catalog.skills.length)
    await snapshot('catalogue')
    const family = async (name) => {
      if (touch) return p.locator('#skCategory').selectOption(name)
      await hit('.sk-groups [data-name="' + name + '"]')
    }
    await family('工程')
    assert.equal(await p.locator('.sk-card').count(), catalog.skills.filter((g) => g.group === '工程').length)
    await snapshot('engineering')
    await family('')
    assert.equal(await p.locator('.sk-card').count(), catalog.skills.length)
    await filter('master')
    assert.equal(await p.locator('.sk-card').count(), 1)
    await filter('missing')
    assert.equal(
      await p.locator('.sk-card').count(),
      catalog.skills.filter((g, i) => !g.starter && !ranks[i]).length,
    )
    await p.locator('#edSearch').fill('护盾提升')
    assert.equal(await p.locator('.sk-card').count(), 1)
    await act('edMakePlan')
    assert.equal(await p.locator('.sp-goal').count(), 1)
    await hit('#dialog .panel-title [data-do=back]')
    assert.equal(await p.locator('#edSearch').inputValue(), '护盾提升')
    await hit('.sk-skill[data-i="16"]')
    await p.locator('[data-mode="direct"]').waitFor({ state: 'attached' })
    await tab('ranks')
    await hit('.sk-skill[data-i="0"]')
    await act('train')
    await wait(() => messages.brief.career.study?.length === 1)
    await tab('ranks')
    await filter('studying')
    await wait(() => Number(document.querySelector('[data-skill-sp="0"]').textContent) > 0)
    assert.equal(await p.locator('.sk-card').count(), 1)
    await snapshot('accruing')
    await zone('queue')
    await act('edPause')
    await wait(() => messages.brief.career.books?.paused)
    await zone('info')
    const saved = await total()
    assert.ok(saved > base)
    await zone('queue')
    await act('untrain')
    await hit('#checkAction [data-do=yes]')
    await wait(() => !messages.brief.career.study?.length)
    await zone('info')
    await filter('progress')
    assert.equal(await p.locator('.sk-card').count(), 1)
    assert.equal(await total(), saved)
    await close()
    await p.reload()
    await wait(
      () =>
        messages.self?.docked &&
        messages.scene &&
        document.querySelector('#dossier button') &&
        messages.brief?.career?.books?.progress?.[0] > 0,
    )
    await open('skills')
    await tab('ranks')
    assert.equal(await total(), saved)
    await snapshot('retained')
    // Check available widths including landscape and narrow handsets.
    for (const [width, height] of touch
      ? [
          [320, 640],
          [360, 720],
          [375, 812],
          [398, 830],
          [390, 844],
          [844, 390],
        ]
      : [
          [890, 690],
          [968, 670],
          [1070, 780],
          [1280, 760],
          [1680, 954],
        ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(135)
      const bad = await p
        .locator('.sk-body,.sk-summary,.sk-filters,.sk-deck,.sk-group,.sk-results,.sk-card,.sk-skill')
        .evaluateAll((els) =>
          els
            .filter((e) => e.offsetWidth > 0 && e.scrollWidth - e.clientWidth > 2)
            .map((e) => [e.className, e.scrollWidth, e.clientWidth]),
        )
      assert.deepEqual(
        bad,
        [],
        width + 'x' + height + ' horizontal overflow ' + JSON.stringify(bad.slice(0, 4)),
      )
      await snapshot('width-' + width)
    }
    console.log(
      'PASS skill points, category filters, training timer, queue removal, restart and narrow layout',
      touch,
    )
  },
  { gpu: false, touch, states: [{ Docked: true, Career: { ranks } }] },
)
