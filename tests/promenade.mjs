import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
const stages = process.env.SW_WALK?.split(',') || [
  'quay',
  'mouth',
  'night',
  'rail',
  'archive',
  'cloud',
  'quarry',
  'abyss',
  'orb',
  'satellite',
  'shatter',
]
for (const stage of stages) {
  const world = await chartworld(stage)
  await game(async (pilot, errors) => {
    const a = await charter(pilot, 0)
    const { p, wait, hit, shortcut, stable, snapshot } = a
    const key = {
      quay: 'habitat',
      mouth: 'hole',
      night: 'hole',
      rail: 'rail',
      abyss: 'rail',
      electric: 'rail',
      mist: 'rail',
      dark: 'rail',
      gravity: 'rail',
      fire: 'rail',
      ghost: 'archive',
      alarm: 'archive',
      archive: 'archive',
      cloud: 'cloud',
      quarry: 'quarry',
    }[stage]
    await wait(() => messages.scene?.sector.orbit >= 2 ** 27 && !messages.self.docked)
    if (key) await wait((k) => messages.scene.entities.some((e) => e.kind === k), key)
    await p.waitForTimeout(840)
    await snapshot(stage + '-arrival')
    const visible = await p.evaluate(() => messages.scene.entities.map((e) => e.id))
    assert.equal(new Set(visible).size, visible.length, 'duplicate visible entity in ' + stage)
    const ids = await p.locator('#rows [data-select]').evaluateAll((a) => a.map((n) => n.dataset.select))
    assert.equal(new Set(ids).size, ids.length, 'duplicate overview row in ' + stage)
    assert.deepEqual(errors, [])
    if (stage === 'quay') {
      await shortcut('stead', 'o')
      await wait(() => messages.workshop.pages?.stead?.current?.here === true)
      await hit('pilot', '查看设施')
      await wait(() => document.querySelector('canvas[data-casting="5333"]'))
    } else {
      await shortcut('survey', 'x')
      await wait(() => messages.survey?.site === messages.scene.sector.orbit)
      await stable(stage + '-desk')
      if (key) {
        if (!(await a.cmd('pilot').count())) await a.set('现场')
        await hit('pilot', '跟随镜头')
      } else await a.close()
    }
    await p.waitForTimeout(2200)
    await snapshot(stage)
    const snap = await p.evaluate(() => ({
      where: messages.scene.sector,
      actor: messages.scene.entities.find((e) =>
        ['hole', 'habitat', 'archive', 'quarry', 'rail', 'cloud'].includes(e.kind),
      )?.name,
      site: messages.survey?.room?.kind,
      body: document.querySelector('canvas[data-casting]')?.dataset.casting,
    }))
    console.log('scene', stage, snap.where.id, snap.where.orbit, snap.actor, snap.site, snap.body)
    assert.deepEqual(errors, [])
  }, world)
}
