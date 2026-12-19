import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const seed = await chartworld('sunforgeSmall')
const [owner] = seed.pilotIds
for (const state of seed.states) state.Law = { weapons: Math.floor(Date.now() / 1000) + 13 }
const sample = (p) =>
  p.evaluate(() => {
    const ship = messages.self,
      t = ship.tether
    const q = (selector) => document.querySelector(selector)
    const box = q('#damage-desk')
    return {
      link: t?.block ?? (t?.active ? 'active' : null),
      job: t?.work,
      live: q('#shore-link button')?.innerText,
      parts: q('#modules [data-flight="0"]')?.getAttribute('class'),
      control: q('#modules [data-flight="0"]')?.title,
      panel: box.innerText.slice(0, 335),
      ticks: [...box.querySelectorAll('.dc-reading em')].map((x) => x.innerText),
      drawing: q('#world')?.dataset.plating,
      points: q('#damage-desk canvas')?.dataset.points,
      scene: messages.scene?.tethers,
      damage: ship.breach,
      hull: ship.hull,
      class: ship.class,
      complete: ship.hull === ship.maxHull,
    }
  })
await game(async (pilot, errors) => {
  const [a, b] = await Promise.all([pilot(1600, 990, 0), pilot(1220, 790, 1)])
  const { p, wait, click, snapshot } = a
  try {
    await wait(() => document.querySelector('#world').dataset.plating)
    await click('#dc-open')
    await wait(() => document.querySelector('#damage-desk:not([hidden]) canvas[data-ship="0"]'))
    const blocked = await sample(p)
    assert.equal(blocked.link, 'weapons')
    assert.equal(blocked.job, undefined)
    assert.match(blocked.panel, /交战计时/)
    assert.equal(blocked.drawing.split('/')[4], '0')
    await snapshot('blocked')
    await wait(
      () =>
        messages.self?.tether?.work?.frame &&
        document.querySelector('#world').dataset.plating?.endsWith('/2'),
      null,
      20000,
    )
    const start = await sample(p)
    const w = start.job
    assert(w.frame > 0 && w.plate > w.frame && w.shield > 0 && w.gear > 0 && w.bay > 0)
    assert.equal(w.modules, 1)
    assert.equal(w.groups, 1)
    assert.match(start.panel, /装备 1 件[\s\S]*机舱 1 组/)
    assert.equal(start.ticks[1], '待 ' + (w.plate / 5).toFixed(1) + ' s')
    assert.equal(start.ticks[2], (w.frame / 5).toFixed(1) + ' s')
    assert(
      start.live.includes(
        '约 ' + Math.ceil(Math.max(w.plate, w.shield, w.gear, w.bay, w.cell || 0) / 5) + ' s',
      ),
    )
    await b.wait((id) => messages.scene.tethers?.[id]?.repair, owner)
    const other = await sample(b.p)
    assert.deepEqual(Object.keys(other.scene[owner]).sort(), ['repair', 'source'])
    assert.equal(other.job, undefined)
    assert.equal(other.drawing, undefined)
    await snapshot('all-services')
    await click('#shore-link button')
    const lock = '#commands [data-act=lock]'
    await click(lock)
    await wait(
      () =>
        messages.self.tether?.block === 'lock' &&
        document.querySelector('#world').dataset.plating?.endsWith('/0'),
    )
    const off = await sample(p)
    assert.equal(off.job, undefined)
    assert.deepEqual(off.ticks, ['', '', '', ''])
    assert.match(off.panel, /解除全部目标锁定/)
    await p.waitForTimeout(1370)
    assert.equal((await sample(p)).hull, off.hull)
    await snapshot('interrupted')
    await click(lock)
    await wait(
      () =>
        messages.self.tether?.work?.frame && document.querySelector('#world').dataset.plating?.endsWith('/2'),
    )
    const resumed = await sample(p)
    assert(resumed.job.plate > resumed.job.frame)
    assert(resumed.job.plate <= w.plate + 5)
    const at = performance.now()
    await wait(
      () =>
        messages.self.tether?.work?.plate &&
        !messages.self.tether.work.frame &&
        document.querySelector('#world').dataset.plating?.endsWith('/1'),
      null,
      17000,
    )
    const skin = await sample(p)
    assert(!skin.damage)
    assert.equal(skin.ticks[2], '')
    assert(!skin.ticks[1].includes('待'))
    assert.equal(skin.drawing.split('/')[1], '0')
    await snapshot('plating')
    await wait(
      () =>
        messages.self.tether?.active &&
        !messages.self.tether.repair &&
        !messages.self.tether.work &&
        !document.querySelector('#world').dataset.plating,
      null,
      35000,
    )
    const done = await sample(p)
    const actual = (performance.now() - at) / 1000
    assert.equal(done.complete, true)
    assert.equal(done.points, '0')
    assert.equal(done.damage, undefined)
    assert.deepEqual(done.ticks, ['', '', '', ''])
    assert.match(done.panel, /维修已结束/)
    assert.match(done.panel, /手动上线/)
    assert(!done.live.includes('约'))
    assert.equal(done.parts, blocked.parts)
    assert.match(done.parts, /offline/)
    assert.doesNotMatch(done.control, /热损伤/)
    await snapshot('restored')
    assert.deepEqual(errors, [])
    console.log(
      'PASS crew tried a lock, work halted and resumed, only the owner saw timings, burnt module stayed offline',
      JSON.stringify({ start: w, resume: resumed.job, actual, control: done.control?.slice(0, 90) }),
    )
  } catch (e) {
    console.log('client repair evidence', await sample(p), errors.slice(0, 3))
    await snapshot('failed')
    throw e
  }
}, seed)
