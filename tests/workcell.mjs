import assert from 'node:assert/strict'
import { scenario, shot } from './watchbench.mjs'

const inspect = async (a, k, job) => {
  const field = a.ct('make:select')
  if (!(await field.locator('option[value="' + k + '"]').count())) await a.input('makeFind', k)
  await a.pick('make:select', k)
  await a.wait(
    (k) => messages.workshop?.item === k && messages.workshop?.pages?.stead?.plan?.performance,
    k,
  )
  const card = a.p.locator('.ct-window [data-job="' + job + '"]')
  await card.waitFor()
  await card.scrollIntoViewIfNeeded()
  const m = (await a.peek()).pages.stead.plan
  assert.equal(m.performance.job, job)
  const body = await card.innerText()
  assert.doesNotMatch(body, /undefined|NaN|Infinity|outsideLaw|shopTime|category/)
  return { m, card, body }
}
const review = async (a, m, key) => {
  const q = await a.quote('yardBuild')
  assert.ok(q.key, q.blocked)
  assert.deepEqual(q.production, m.performance)
  assert.equal(q.wait, m.seconds)
  await a.p.waitForSelector('.ct-veil .wc-job')
  await shot(a, key)
  const receipt = await a.sign('yardBuild')
  const job = receipt.pages.stead.jobs.at(-1)
  assert.equal(job.until - job.since, m.seconds)
  assert.equal(job.units, m.units)
}
const check = async (a) => {
  const issues = await a.read(() =>
    Array.from(
      document.querySelectorAll(
        '.wc-info,.wc-info table,.wc-info td,.wc-info th,.ct-stead .ct-card,.ct-sheet',
      ),
    )
      .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2)
      .map((n) => [n.className, n.clientWidth, n.scrollWidth]),
  )
  assert.deepEqual(issues, [])
}
for (const [stage, reactor] of [
  ['workcell', false],
  ['reactionCell', true],
]) {
  await scenario(stage, async (a) => {
    await a.shortcut('stead', 'o')
    await a.wait(() => messages.workshop?.pages?.stead?.current?.admin)
    await a.hit('postTab', '装配')
    await a.hit('postSlot', '改装件')
    const id = reactor ? 5432 : 5585
    await a.pick('part:select', id)
    await a.p.waitForSelector('[data-die="' + id + '"]')
    const button = a.qFor('yardFit').filter({ hasText: '装配' }).first()
    assert.ok(await button.isDisabled())
    await a.p.locator('[data-die]').scrollIntoViewIfNeeded()
    await shot(a, 'stamped-' + stage)
    await a.hit('postTab', '工业')
    if (reactor) {
      const { m, body } = await inspect(a, 7146, 'composite')
      assert.match(body, /复合反应/)
      assert.match(body, /工序不匹配/)
      assert.equal(m.inputs[7154], 1)
      assert.equal(m.performance.cost, 1)
      await check(a)
      await shot(a, 'gas')
      await review(a, m, 'reaction')
    } else {
      for (const [k, kind, label] of [
        [7439, 'capitalPart', 'hull'],
        [7458, 'advancedCapitalPart', 'advanced'],
        [6751, 'flight', 'wing'],
        [8324, 'ammo', 'ammo'],
      ]) {
        const { m, body } = await inspect(a, k, kind)
        if (k === 7439 || k === 6751) assert.ok(m.performance.material < 0.99)
        else assert.equal(m.performance.material, 0.99)
        assert.match(body, /工序不匹配/)
        await check(a)
        await shot(a, label)
      }
      const { m, card, body } = await inspect(a, 6606, 'flight')
      assert.ok(m.performance.duration < 0.8)
      assert.match(body, /无人机与舰载机/)
      assert.equal(m.performance.sources.length, 4)
      for (const [width, height] of [
        [1590, 940],
        [1260, 760],
        [908, 710],
        [687, 661],
        [390, 844],
        [1600, 1000],
      ]) {
        await a.p.setViewportSize({ width, height })
        await a.p.waitForTimeout(170)
        await card.scrollIntoViewIfNeeded()
        await check(a)
        if (width === 390 || width === 1600) await shot(a, 'order' + width)
      }
      await review(a, m, 'terms')
      await a.stable('making')
    }
  })
}
