// During a docking approach, drag from a moving berth marker rather
// than assuming that the middle of the sky will always be empty.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(async (pilot, errors) => {
  const { p, wait, click } = await pilot(1560, 912, 0)
  await p.evaluate(() => {
    window.hits = []
    for (const event of ['pointerdown', 'click', 'dblclick', 'gotpointercapture']) {
      document.addEventListener(event, e => {
        const boat = e.target.closest('[data-port-ship]')
        if (boat || e.target.id === 'viewport') hits.push([event, boat?.dataset.entity || 'viewport'])
      }, true)
    }
  })
  await p.keyboard.press('F5')
  await wait(() => messages.self.action === 'dock' && messages.self.speed > 100)
  await click('.berth-bar [data-act=berthCamera]')
  await wait(() => document.querySelector('#world').dataset.berthCamera)
  await wait(() => {
    const previous=window.dockTargets || {}
    window.dockTargets={}
    for (const el of document.querySelectorAll('#markers [data-port-ship]')) {
      if (el.hidden) continue
      const { x, y } = el.getBoundingClientRect()
      if (x < 160 || x > innerWidth - 160 || y < 160 || y > innerHeight - 175) continue
      if (document.elementFromPoint(x,y)?.closest('[data-port-ship]') !== el) continue
      const prior=previous[el.dataset.entity]
      window.dockTargets[el.dataset.entity]=[x,y]
      // Wait through the moving camera handoff before pressing the
      // bracket. The ship keeps moving throughout the gesture.
      if(!prior || Math.hypot(prior[0]-x,prior[1]-y)>3) continue
      window.hitPoint = [x,y]
      return true
    }
  },null,5000)
  const [x,y] = await p.evaluate(() => hitPoint)
  await p.mouse.move(x,y)
  await p.mouse.down()
  await p.mouse.move(x+2,y+1)
  assert(await p.evaluate(() => !!document.querySelector('#world').dataset.berthCamera))
  await p.mouse.move(x+82,y+24,{steps:5})
  await wait(() => !document.querySelector('#world').dataset.berthCamera, null, 2000)
  await p.mouse.move(x,y,{steps:5})
  await p.mouse.up()
  const { action, target, hits } = await p.evaluate(() => ({
    action:messages.self.action, target:messages.self.target, hits:window.hits,
  }))
  assert.equal(action,'dock')
  assert.equal(target,'port')
  assert(hits.some(([event,id]) => event === 'pointerdown' && id !== 'viewport'),JSON.stringify(hits))
  assert(hits.some(([event,id]) => event === 'gotpointercapture' && id === 'viewport'),JSON.stringify(hits))
  assert(!hits.some(([event,id]) => event.endsWith('click') && id !== 'viewport'),JSON.stringify(hits))
  assert.deepEqual(errors,[])
  console.log('PASS bracket to viewport, jitter tolerance, drag back, no selection or command', hits)
}, { states:[{X:8.5,Y:-0.6,Z:-0.91}] })
