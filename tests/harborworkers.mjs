// Real pages and an isolated, freshly built simulation. Use two independent
// scene decoders and compare by server frame, never by wall clock or screenshot.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'

const prepare = async p => {
  await p.addInitScript(() => {
    window.fleetFrames = []
    window.testOnSnapshot = scene => {
      if (scene.type !== 'scene') return
      const boats = scene.entities.filter(e => e.kind === 'trader' && e.variant === 5)
        .map(({id, name, x, y, z, wake, face, action, target, hp, shield}) =>
          ({id, name, x, y, z, wake, face, action, target, hp, shield}))
      fleetFrames.push({ frame: scene.frame, boats })
      if (fleetFrames.length > 165) fleetFrames.shift()
    }
  })
}
await game(async (pilot, errors) => {
  const {p, wait, click, snapshot} = await pilot(1520, 926, 0)
  const b = await pilot(1344, 842, 1)
  const tab = '#rows [data-scope=port]'
  const light = id => '#markers [data-port-ship][data-entity="' + id + '"]'
  const row = id => '#rows [data-select="' + id + '"]'
  const keyboard = key => p.keyboard.press(key)
  const capture = async tag => {
    await p.waitForTimeout(600)
    await snapshot('workers-' + tag)
  }
  await wait(() => fleetFrames.at(-1)?.boats.length > 20)
  assert.equal(await p.locator(tab).getAttribute('aria-expanded'), 'false')
  assert.match(await p.locator(tab).innerText(), /港务船.*[0-9]/)
  await capture('traffic')
  // Pick an unobscured hull on the flight display itself. Labeled
  // stations and the HUD must continue to receive their usual clicks.
  await wait(() => {
    for (const n of document.querySelectorAll('#markers [data-port-ship]')) {
      if (n.hidden) continue
      const {x,y} = n.getBoundingClientRect()
      if (document.elementFromPoint(x,y)?.closest('[data-entity]') === n) {
        window.pickPort = [n.dataset.entity, x, y]
        return true
      }
    }
  })
  const [picked,x,y] = await p.evaluate(() => window.pickPort)
  await p.mouse.click(x,y)
  await wait(id => document.querySelector('#markers [data-entity="' + id + '"].selected'), picked)
  await wait(id => document.querySelector('#rows [data-select="' + id + '"]'), picked)
  assert.equal(await p.locator(tab).getAttribute('aria-expanded'), 'true')
  assert(await p.locator(light(picked)).count())
  await b.wait(() => fleetFrames.length >= 6)
  const frames = await Promise.all([p,b.p].map(page => page.evaluate(() => fleetFrames)))
  let equal = 0
  for (const a of frames[0]) {
    const other = frames[1].find(f => f.frame === a.frame)
    if (!other) continue
    assert.deepEqual(a.boats, other.boats)
    equal++
  }
  assert(equal >= 3, 'insufficient shared frames ' + equal)
  const here = frames[1].at(-1)
  assert(here.boats.length > 20)
  assert.equal(new Set(here.boats.map(v => v.id)).size,here.boats.length)
  assert(here.boats.every(v => v.target === 'port' && v.hp > 0))
  const moving = here.boats.filter(e => e.wake?.some(x=>x) && e.face &&
    frames[1][0].boats.some(v => v.id === e.id && Math.hypot(e.x-v.x,e.y-v.y,(e.z||0)-(v.z||0)) > .03))
  assert(moving.length > 10)
  console.log('two Chrome clients', {equal, frame:here.frame, active:here.boats.length, moving:moving.length, picked})
  // Use a long-lived freighter. Both safety and lock time apply, just
  // as for any other independently simulated civilian on this grid.
  const choose = () => {
    const list = messages.scene.entities.filter(e => e.kind === 'trader' && e.variant === 5 && e.class === 10 && e.action === 'move')
    const me = messages.scene.entities.find(e => e.id === messages.self.id)
    const range = e => Math.hypot(e.x-me.x,e.y-me.y,(e.z||0)-(me.z||0))
    list.sort((a,b)=>range(a)-range(b))
    const e = list.find(e => range(e) < 14 && e.shield > 0)
    if (e) window.workTarget = e
    return !!e
  }
  await wait(choose,null,48000)
  const boat = await p.evaluate(()=>workTarget)
  console.log('selected', boat)
  const id = boat.id
  await p.locator(row(id)).click({button:'right'})
  await wait(()=>!document.querySelector('#context').hidden)
  const menu = await p.locator('#context').innerText()
  assert.match(menu, /号泊位/)
  assert.match(menu, /岚港空间站/)
  await click('#context [data-context=lock]')
  await wait(id => document.querySelector('#markers [data-entity="' + id + '"].acquiring') ||
    document.querySelector('#commands .acquiring') || document.querySelector('#rows .acquiring[data-select="' + id + '"]'), id)
  await keyboard('v')
  await wait(id=>document.querySelector('#locks [data-locked="' + id + '"]'), id)
  await capture('follow')
  await keyboard('F1')
  const safety = p.locator('#safety-settings')
  await safety.waitFor({state:'visible'})
  assert.match(await safety.innerText(),/已拦截交战/)
  assert(await p.evaluate(() => !messages.self.law && !messages.self.fire))
  await safety.locator('label').nth(2).click()
  await click('#safety-settings [data-safety-apply]')
  await wait(() => messages.self.safety === 2)
  await keyboard('F1')
  await wait(() => document.querySelector('#consequences').open)
  const warning = await p.locator('#consequences').innerText()
  assert.doesNotMatch(warning, /不可损坏/)
  await click('button[data-verdict=yes]')
  await wait(() => messages.self.law?.criminal, null, 15000)
  const hit = ({id,shield}) => fleetFrames.some(f => f.boats.some(v => v.id === id && v.shield < shield && v.action === 'dock'))
  await wait(hit,boat)
  await b.wait(hit,boat)
  await capture('return')
  const owner = await p.evaluate(()=>messages.self.id)
  await b.wait(id => messages.scene.entities.some(e=>e.id===id&&e.flag==='criminal'),owner,26000)
  await b.wait(() => messages.scene.entities.some(e=>e.kind==='guard'&&e.flag==='police'),null,26000)
  assert.deepEqual(errors,[])
  console.log('PASS real port contacts, in-space pick, follow, timed lock, shared damage, return, police')
}, {states:[{Sector:0},{Sector:0}],prepare})
