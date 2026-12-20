import assert from 'node:assert/strict'
import { scenario, shot } from './watchbench.mjs'

const measure = async (a) => {
  const issues = await a.read(() =>
    Array.from(
      document.querySelectorAll(
        '.mill-convert,.mill-convert div, .mill-convert span,.mill-successors,.mill-need,.mill-need span,.mill-need b,.mill-bom,.mill-licence,.mk-bill,.mk-desk',
      ),
    )
      .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2)
      .map((e) => [e.className, e.clientWidth, e.scrollWidth]),
  )
  assert.deepEqual(issues, [])
}
const center = async (el) => el.evaluate((e) => e.scrollIntoView({ block: 'center' }))
const views = async (a, el, tag) => {
  for (const [width, height] of [
    [390, 840],
    [796, 724],
    [1600, 1000],
  ]) {
    await a.p.setViewportSize({ width, height })
    await a.p.waitForTimeout(230)
    await center(el)
    await measure(a)
    await shot(a, tag + width)
  }
}
const plan = async (a, id, n = 1) => {
  await a.wait(
    ([id, n]) => messages.workshop?.item === id && messages.workshop?.pages?.stead?.plan?.batches === n,
    [id, n],
  )
  const sheet = (await a.peek()).pages.stead.plan
  assert.equal(sheet.why || '', '')
  return sheet
}
await scenario('componentLab', async (a) => {
  const pick = async (id) => {
    await a.input('match', id)
    await a.click(`.ct-lot[data-id="${id}"]`)
    await a.wait((k) => messages.workshop?.item === k, id)
  }
  const bill = (id) => a.p.locator(`[data-plan="${id}"]`)
  const build = async (id, n = 1) => {
    if (n !== 1) await a.input('shopRuns', n)
    await a.hit('jump', '前往设施生产')
    return plan(a, id, n)
  }
  const sheet = async () => {
    await a.hit('jump', '生产工艺')
    await a.arrive('market')
  }
  await a.shortcut('market', 'r')
  await pick(8455)
  await a.set('拆检残骸')
  await a.input('scrapLots', 2)
  const next = a.p.locator('[data-next="5362"]')
  await center(next)
  await shot(a, 'recovered')
  const cut = await a.quote('salvageCut')
  assert.ok(cut.key, cut.blocked)
  assert.equal(cut.charge, 72)
  assert.deepEqual(cut.changes, { 8455: 16, 8456: 4, 8457: 4 })
  const sorted = await a.sign('salvageCut')
  assert.equal(sorted.cutting.inPort, 22)
  assert.equal(sorted.stock[8455], 16)
  await next.getByText('看工艺').click()
  await bill(5362).waitFor()
  const orig = a.p.locator('[data-predecessor="5361"]')
  await views(a, orig, 'special')
  await orig.getByText('购买原型').click()
  await a.wait(() => messages.workshop.item === 5361 && !document.querySelector('[data-plan]'))
  await a.set('生产工艺')
  await bill(5361).waitFor()
  await next.getByText('看工艺').click()
  await orig.getByText('原型工艺').click()
  await bill(5361).waitFor()
  await pick(5390)
  const lower = a.p.locator('[data-predecessor="5392"]')
  await lower.waitFor()
  await center(lower)
  await shot(a, 'guidance')
  await a.set('展开上游')
  await a.wait(() => document.querySelector('[data-line="7391"]'))
  await center(a.p.locator('[data-line="7429"],[data-line="7391"]').first())
  await shot(a, 'chain')
  await a.set('收起上游')
  await pick(8429)
  await bill(8429).waitFor()
  await views(a, a.p.locator('[data-next="5390"]'), 'chip')
  const chip = await build(8429)
  const desk = a.p.locator('.mk-desk')
  await desk.locator('[data-cmd="set"]').filter({ hasText: '设施个人仓' }).first().click()
  await center(desk)
  await shot(a, 'private')
  const start = await a.quote('yardBuild')
  assert.ok(start.key, start.blocked)
  assert.equal(start.factory.delivery, 'private')
  assert.equal(start.wait, chip.seconds)
  for (const [id, value] of Object.entries(chip.inputs)) assert.equal(start.changes[id], -value)
  const jobs = (await a.sign('yardBuild')).pages.stead.jobs
  assert.equal(jobs.at(-1).units, 1)
  const claim = a.qFor('yardDeliver').filter({ hasText: '交付个人仓' })
  await claim.waitFor()
  await center(claim)
  assert.ok(await claim.isDisabled())
  await shot(a, 'clock')
  await sheet()
  await pick(8431)
  await bill(8431).waitFor()
  await a.input('shopRuns', 20001)
  await a.wait(() => document.querySelector('.mill-bom').textContent.includes('请输入'))
  assert.ok(await a.cmd('downloadPlan').isDisabled())
  const panel = await build(8431, 20000)
  assert.equal(panel.units, 20000)
  assert.equal(panel.ceiling, 20000)
  assert.equal(await a.ct('runs').getAttribute('max'), '20000')
  await a.input('runs', 20001)
  await a.wait(() =>
    Array.from(document.querySelectorAll('button')).some(
      (e) => e.disabled && e.textContent.includes('开始生产'),
    ),
  )
  await a.input('runs', 20000)
  await plan(a, 8431, 20000)
  await center(a.qFor('yardBuild'))
  await shot(a, 'series')
  const large = await a.trade('yardBuild')
  assert.equal(large.pages.stead.jobs.at(-1).units, 20000)
  await sheet()
  await pick(5399)
  await bill(5399).waitFor()
  const arc = await build(5399, 2)
  assert.ok(arc.inputs[7138] > 150000000)
  await center(desk)
  await shot(a, 'bulk')
  const payment = await a.quote('yardBuild')
  assert.ok(payment.key, payment.blocked)
  assert.equal(payment.changes[7138], -arc.inputs[7138])
  await shot(a, 'bill')
  const result = await a.sign('yardBuild')
  assert.equal(result.pages.stead.jobs.at(-1).units, 2)
  await sheet()
  await pick(5390)
  await bill(5390).waitFor()
  const enhance = await build(5390)
  assert.equal(enhance.inputs[5392], 1)
  const q = await a.quote('yardBuild')
  assert.ok(q.key, q.blocked)
  assert.equal(q.changes[5392], -1)
  assert.equal(q.changes[8429], -enhance.inputs[8429])
  await shot(a, 'upgrade')
  const closed = await a.sign('yardBuild')
  assert.ok(!closed.stock?.[5392])
  assert.equal(closed.pages.stead.jobs.length, 4)
  console.log('Confirmed work orders', chip.seconds, panel.units, arc.inputs[7138], enhance.inputs[8429])
  if (process.argv.includes('--collect')) {
    await a.p.waitForFunction(
      () =>
        Array.from(document.querySelectorAll('button')).some(
          (e) => e.textContent.includes('交付个人仓') && !e.disabled,
        ),
      null,
      { timeout: (chip.seconds + 45) * 1000 },
    )
    await center(claim)
    await shot(a, 'complete')
    const delivery = await a.quote('yardDeliver', '交付个人仓')
    assert.ok(delivery.key, delivery.blocked)
    assert.equal(delivery.vault[8429], 1)
    const got = await a.sign('yardDeliver')
    assert.equal(got.pages.stead.jobs.length, 3)
    console.log('Delivered a machined processor')
  }
})
