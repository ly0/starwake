// Fresh characters in a disposable world. No direct game state injection.
import { universe } from './host.mjs'
import { strict as assert } from 'node:assert'
await universe(async ({ connect, wait, pause, restart }) => {
  const a = await connect('引航雁'),
    observer = await connect('见证者', { compact: 's1' })
  let b = await connect('绿羽号', { compact: false })
  for (const p of [a, b, observer]) {
    p.send('dock')
    p.send('boost')
  }
  await wait(() => [a, b, observer].every((p) => p.self.docked))
  const start = a.self.credits
  a.send('convoy', { mode: 'call', item: 1, origin: 0 })
  await wait(() => a.scene.convoy && b.scene.convoy && observer.scene.convoy)
  const target = a.scene.convoy.id
  for (const p of [a, b, observer]) {
    assert.equal(p.scene.convoy.id, target)
    p.send('undock')
    p.send('convoy', { mode: 'join', target })
  }
  await wait(() => [a, b, observer].every((p) => p.self.action === 'escort'))
  const bundleStart = a.bundles
  const started = Date.now()
  let frame = 0,
    last = '',
    reconnected = false,
    interventions = 0
  for (;;) {
    await wait(() => a.scene.frame > frame, 3000)
    const c = a.scene.convoy
    assert.ok(c && Date.now() - started < 244000)
    frame = a.scene.frame
    const state = c.phase + '-' + c.leg
    if (last !== state) {
      console.log(
        Math.round((Date.now() - started) * 0.001) + 's',
        state,
        'wave',
        c.wave || 0,
        'pilots',
        c.pilots,
        'points',
        a.self.duty?.points || 0,
        b.self.duty?.points || 0,
      )
      last = state
    }
    if (['lost', 'safe'].includes(c.phase)) break
    const e = a.scene.entities.find((x) => x.id === target)
    assert(e && e.hp > 0)
    const hostile = a.scene.entities.find((x) => x.kind === 'pirate' && x.target === target)
    if (hostile && a.self.fire !== hostile.id) a.send('cycle', { target: hostile.id })
    const carrier = b.scene.entities.find((x) => x.id === target)
    if (carrier && (carrier.shield || 0) < c.capacity && !b.self.duty?.link && b.self.energy >= 20) {
      b.send('convoy', { mode: 'shield', target })
      interventions++
    }
    if (!reconnected && b.self.duty?.points >= 18 && c.leg >= 2 && c.phase === 'travel') {
      const score = b.self.duty.points,
        token = b.welcome.token
      b.close()
      await pause(405)
      b = await connect('', { token, compact: false })
      assert.equal(b.self.duty.points, score)
      b.send('convoy', { mode: 'join', target })
      reconnected = true
    }
  }
  await wait(() => b.scene.convoy.phase === 'safe' && observer.scene.convoy.phase === 'safe')
  assert(reconnected)
  assert(a.bundles - bundleStart > 400, 'active duty must stay in S3')
  assert.equal(observer.bundles, 0)
  console.log('S3 combined frames while escorting', a.bundles - bundleStart)
  assert.equal(observer.self.credits, start)
  assert.equal(observer.self.duty.points, 0)
  const after = [a, b].map((p) => p.self.credits)
  for (const p of [a, b]) {
    assert(p.self.duty.points >= 18)
    assert.equal(p.self.credits - start, p.self.duty.paid)
    assert.equal(
      p.self.duty.paid,
      6600 + Math.floor((6600 * p.self.duty.points) / (a.self.duty.points + b.self.duty.points)),
    )
  }
  console.log(
    'earned',
    after.map((x) => x - start),
    'idle bystander',
    observer.self.duty.paid || 0,
    'link attempts',
    interventions,
  )
  const tokens = [a, b].map((p) => p.welcome.token)
  await restart()
  for (const [i, token] of tokens.entries()) {
    const p = await connect('', { token })
    assert.equal(p.self.credits, after[i])
    assert.equal(p.self.duty, undefined)
    p.send('brief')
    await wait(() => p.brief)
    assert.equal(p.brief.career.history.convoys, 1)
    p.send('brief', { mode: 'exchange', item: 12 })
    await wait(() => p.exchange)
    assert.equal(p.scene.convoy, undefined)
  }
  console.log(
    'PASS multiplayer escort, JSON/S1/S3, reconnect, rewards, idle pilot exclusion, server restart',
  )
})
