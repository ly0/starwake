import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot, errors) => {
    const a = await charter(pilot)
    await a.wait(() => messages.self.crystal?.stage === 3)
    await a.wait(() => document.getElementById('deep-card').innerText.includes('虹析岩'))
    await a.snapshot('quarry')
    await a.click('#deep-card [data-act=fieldVisit]')
    await a.arrive('survey')
    await a.wait(() => document.querySelector('.ct-prism'))
    await a.stable('edge')
    await a.hit('signal', '接入供能')
    await a.wait(() => messages.self.crystal?.power === 100 && messages.self.crystal.charging > 0)
    await a.wait(() => document.querySelector('.ct-prism')?.innerText.includes('断开链路'))
    await a.stable('active')
    await a.hit('siteAction', '测矿仪')
    if (await a.p.locator('#dialog[open]').count()) await a.close()
    await a.wait(() => document.querySelector('#assay:not([hidden]) .assay-chance:not([hidden])'))
    await a.click('[data-amount=amount]')
    await a.click('#assay [data-ore=max]')
    const state = await a.read(() => messages.self.crystal)
    const goal = await a.p.locator('#ore-goal').inputValue()
    assert.equal(+goal, state.held + state.room)
    assert.equal(await a.p.locator('#assay [data-amount=recipe]').isVisible(), false)
    await a.snapshot('average')
    await a.p.keyboard.press('Shift+m')
    await a.click('#deep-card [data-act=fieldVisit]')
    await a.wait(() => document.querySelector('.ct-prism'))
    await a.hit('pilot', '跟随镜头')
    await a.wait(() => !document.querySelector('#dialog[open]'))
    await a.p.waitForTimeout(1800)
    await a.snapshot('focus')
    if (process.env.SW_WALK === 'scene') {
      assert.deepEqual(errors, [])
      return
    }
    const b = await charter(pilot, 1)
    await b.wait(
      () => messages.self.prismBeacon?.code && document.querySelector('#deep-card [data-act=listenSea]'),
    )
    const code = await b.read(() => messages.self.prismBeacon.code)
    await b.snapshot('public')
    await b.open('map')
    await b.tab('atlas')
    await b.p.getByText('虹析裂隙', { exact: true }).filter({ visible: true }).last().click()
    await b.wait((c) => document.querySelector('#content')?.innerText.includes(c), code)
    await b.snapshot('atlas')
    await b.p.locator('#content tr').filter({ hasText: code }).getByText('定位').click()
    await b.wait((c) => document.querySelector('.ct-hit.current')?.dataset.signal === c, code)
    await b.stable('ready')
    await b.close()
    await b.click('#deep-card [data-act=listenSea]')
    await b.wait((c) => document.querySelector('.ct-hit.current')?.dataset.signal === c, code)
    await b.hit('signal', '跃迁至信号')
    await b.wait(() => messages.self?.crystal?.stage === 3, null, 90000)
    await b.wait(() => document.querySelector('.ct-prism'))
    await b.stable('visitor')
    await b.close()
    await b.snapshot('arrival')
    await a.wait(() => messages.self.crystal.stable > 0, null, 85000)
    await b.wait(() => messages.self.crystal.stable > 0)
    const l = await a.read(() => messages.self.crystal)
    const m = await b.read(() => messages.self.crystal)
    assert.equal(l.stable, m.stable)
    assert.ok(l.linked && !m.linked)
    await b.snapshot('stable')
    await a.snapshot('feeding')
    await b.click('#deep-card [data-act=fieldVisit]')
    await b.wait(() => document.querySelector('.ct-prism')?.innerText.includes('相位稳定'))
    await b.stable('coherent')
    for (const [width, height] of [
      [390, 844],
      [320, 628],
      [800, 580],
    ]) {
      await b.p.setViewportSize({ width, height })
      await b.stable('phase' + width)
    }
    assert.deepEqual(errors, [])
    console.log('Anchor, atlas, survey, visitor and live charge PASS', l)
  },
  await chartworld('prism'),
)
