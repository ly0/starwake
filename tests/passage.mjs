import { game } from './harness.mjs'
import { gateKey } from '../web/galaxy.js'
import assert from 'node:assert/strict'

const label = process.env.SHOT_TAG || 'passage'
await game(async (pilot) => {
  const { p, click, open, wait, snapshot } = await pilot(1536, 900)
  await wait(() => messages.brief?.career)
  await open('map')
  const field = p.locator('.route-find input')
  await field.fill('长夜之冠')
  await field.press('Enter')
  await click('.route-summary .btn')
  const capture = async (name, cond, value) => {
    await wait(cond, value, 27000)
    const state = await p.evaluate(() => {
      const m = messages.self,
        z = messages.scene,
        me = z.entities.find((e) => e.id === m.id),
        e = z.entities.find((e) => e.id === m.target)
      return [
        z.sector.id,
        z.sector.orbit || 0,
        m.action,
        m.target,
        m.phase?.toFixed(2),
        e ? (Math.hypot(e.x - me.x, e.y - me.y, (e.z || 0) - (me.z || 0)) - (e.rimM || 0) / 1000).toFixed(2) : '—',
      ]
    })
    console.log(name, ...state)
    await snapshot(label + '-' + name)
  }
  await capture('start', () => messages.self.action === 'spool' && messages.self.phase > 0.45)
  const phase = (limit) => messages.self.action === 'cross' && messages.self.phase > limit
  await capture('wake', phase, 0.16)
  await capture('transit', phase, 0.46)
  assert.equal(await p.locator('#speed-unit').innerText(), '秒后退出')
  assert.ok(await p.locator('#passage canvas').isVisible())
  await capture('ahead', phase, 0.84)
  await capture('approach', () => messages.self.action === 'jump' && messages.self.speed)
  assert.equal(await p.evaluate(() => messages.self.target), gateKey(0, 224))
  assert.equal(await p.locator('#speed-unit').innerText(), 'm/s')
  assert.match(await p.locator('#banner').innerText(), /长夜之冠/)
  assert.equal(await p.locator('#passage canvas').isVisible(), false)
  const near = (limit) => {
    const m = messages.self,
      list = messages.scene.entities
    const me = list.find((e) => e.id === m.id),
      e = list.find((e) => e.id === m.target)
    return m.action === 'jump' && e && Math.hypot(e.x - me.x, e.y - me.y, (e.z || 0) - (me.z || 0)) - e.rimM / 1000 < limit
  }
  await capture('mid', near, 6.6)
  await capture('charge', near, 4.7)
  await capture('threshold', near, 3.18)
  await capture('entry', () => messages.scene.sector.id === 224)
  await p.waitForTimeout(1250)
  await snapshot(label + '-view')
  console.log('PASS outbound folding and gate crossing, arrival on the far side')
})
