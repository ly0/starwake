import assert from 'node:assert/strict'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'
for (const kind of (process.env.SW_SUN || '2,1,3,4,5,6').split(',').map(Number)) {
  const world = await chartworld('light' + kind)
  await game(async (pilot, errors) => {
    const a = await charter(pilot)
    const { p, open, read, wait, stable, hit, snapshot } = a
    await wait(() => messages.scene?.sector?.family?.bodies?.length > 0)
    const fam = await read(() => messages.scene.sector.family)
    assert.equal(fam.effect, kind)
    assert.equal(fam.magnitude, 100)
    await open('map')
    await wait(
      () =>
        document.querySelector('#sea-display')?.width > 200 && document.querySelector('[data-cmd="seeSun"]'),
    )
    assert.equal(await read(() => messages.survey.magnitude), fam.magnitude)
    assert.equal(await read(() => messages.survey.effect), fam.effect)
    assert.equal(await p.locator('.ct-sky-note').count(), 1)
    await stable('star' + kind)
    await hit('seeSun')
    await wait(() => !document.querySelector('#dialog[open]'))
    await p.waitForTimeout(2400)
    await snapshot('look' + kind)
    if (errors.length) throw Error(errors.join('\n'))
    console.log('companion view', kind, fam.magnitude)
  }, world)
}
