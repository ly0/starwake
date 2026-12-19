import { strict as assert } from 'node:assert'
import { belt } from './livebelt.mjs'
import { universe } from './host.mjs'
import { sceneDecoder } from '../web/stream.js'

assert.throws(() => sceneDecoder()(new ArrayBuffer(24)))
await universe(async ({ connect, wait, pause, restart }) => {
  const a = await connect('析光', { compact: false }),
    b = await connect('夏至')
  const d = await connect('雁阵', { compact: 's2' })
  const c = await connect('星尘', { compact: 's1' })
  const [,rock] = await Promise.all([a,b,c,d].map(p=>belt(p,14)))
  for (const p of [a,b,c,d]) p.history.clear()
  a.send('scan')
  b.send('mine', { target: rock.id })
  b.send('boost')
  await wait(() => a.scene.entities.some((e) => e.kind === 'echo') && b.self.cargo > 0, 46000)
  c.send('orbit', { target: b.welcome.id })
  c.send('rename', { name: '芜湖 2' })
  const grid = {origin:1,item:14}
  b.send('duel',{...grid,target:a.welcome.id,mode:'offer'})
  await wait(()=>a.self.invite?.from===b.welcome.id)
  a.send('duel',{...grid,target:b.welcome.id,mode:'accept',ref:a.self.invite.until})
  await wait(()=>b.self.law?.rights?.some(r=>r.peer===a.welcome.id))
  b.send('attack', { ...grid,target:a.welcome.id })
  a.send('approach', { target:b.welcome.id })
  await wait(() => a.scene.entities.some((e) => e.name === '芜湖 2'))
  await wait(() => a.scene.effects?.length, 30000)
  b.send('cease')
  assert.ok(b.self.law?.weapons && !b.self.law.criminal)
  c.close()
  await pause(1400)
  let pairs = 0,
    legacy = 0
  for (const [frame, m] of b.history) {
    if (a.history.has(frame)) {
      assert.deepEqual(m, a.history.get(frame))
      if (d.history.has(frame)) assert.deepEqual(m, d.history.get(frame))
      if (c.history.has(frame)) {
        assert.deepEqual(m, c.history.get(frame))
        legacy++
      }
      pairs++
    }
  }
  assert.ok(pairs >= 10 && legacy > 0)
  assert.equal(c.bundles, 0)
  assert.ok(d.bundles >= 10)
  assert.equal(d.self.id, d.welcome.id)
  assert.equal(b.self.id, b.welcome.id)
  assert.ok(b.bundles >= pairs)
  assert.equal(a.self.cargo, 0)
  assert.ok(b.self.cargo > 0)
  assert.ok(b.scopes >= 4 && a.scopes === 0 && b.packed > 0 && b.raw + b.packed < a.raw)
  const id = b.welcome.id,
    token = b.welcome.token
  await restart()
  const pilot = await connect('', { token })
  assert.equal(pilot.welcome.id, id)
  assert.ok(pilot.scopes >= 1 && pilot.packed > 0 && pilot.self.cargo > 0)
  console.log(
    'PASS JSON/S1/S2/S3 scene parity over',
    pairs,
    'frames,',
    b.scopes,
    'scope changes, reload, bytes incl. scope',
    b.raw + b.packed,
    'vs',
    a.raw,
  )
})
