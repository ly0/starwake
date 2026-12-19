// Compare real replies delivered to four different clients on the same tick.
import assert from 'node:assert/strict'
import { universe } from './host.mjs'
import { encounter } from '../web/relative.js'
import { wakeSpeed } from '../web/waketrack.js'
await universe(async ({ connect, wait }) => {
  const driver = await connect('低速领航', { privateFix: true })
  const listeners = []
  for (const [index, compact] of [false, 's1', 's2', true].entries())
    listeners.push(await connect('见证' + index, { compact, privateFix: true }))
  const id = driver.welcome.id
  const entity = (s) => s.entities.find((e) => e.id === id)
  assert(driver.welcome.features.wakes)
  const drive = (value, x, y, z) => driver.send('cruise', { mode: 'along', value, origin: 1, x, y, z })
  drive(1, 0.36, -0.48, 0.8)
  await wait(() => driver.self.target === '1')
  const begin = driver.scene.frame
  await wait(() => driver.scene.frame >= begin + 36)
  drive(93, -0.6, -0.8, 0)
  await wait(() => driver.self.target === '93' && driver.self.speed > 1120)
  driver.send('stop')
  await wait(() => driver.self.action === 'idle' && driver.self.speed > 0)
  const off = driver.scene.frame
  await wait(() => driver.self.action === 'idle' && driver.self.speed === 0, 23000)
  const end = driver.scene.frame
  await wait(() => listeners.every((p) => p.scene.frame > end + 3))
  let echoes = 0,
    crew = 0,
    still = 0,
    coast = 0,
    lo = Infinity,
    hi = 0,
    worst = 0
  for (let f = begin + 1; f <= end + 2; f++) {
    const own = entity(driver.history.get(f))
    for (const peer of listeners) {
      const scene = peer.history.get(f)
      const e = entity(scene)
      const last = entity(peer.history.get(f - 1))
      assert.deepEqual(e.wake, own.wake)
      assert(!('helm' in e) && !('target' in e) && !('drive' in e) && !('position' in e))
      for (const key of ['x', 'y', 'z']) {
        const x = e[key] || 0
        assert(Math.abs(Math.round(x * 100) - x * 100) < 1e-8)
        worst = Math.max(worst, Math.abs(x - (own[key] || 0)) * 1000)
      }
      crew += scene.entities.filter((q) => q.kind !== 'player' && q.wake && wakeSpeed(q.wake) > 1).length
      if (f >= begin + 26 && f <= begin + 35) {
        const me = scene.entities.find((q) => q.id === peer.welcome.id)
        const { speed } = encounter(e, me, last, me, 200, peer.self)
        lo = Math.min(speed, lo)
        hi = Math.max(speed, hi)
        assert(speed > 16.7 && speed < 18.15)
      }
      if (f >= off && f < end) {
        assert.equal(e.action, 'idle')
        assert(e.wake && wakeSpeed(e.wake) > 0 && e.wake[3] === 0)
        const prior = wakeSpeed(last.wake)
        assert(wakeSpeed(e.wake) <= prior + 0.1)
        coast++
      }
      if (f >= end) assert.equal(e.wake, undefined)
      if (f < begin + 36 && ['x', 'y', 'z'].every((k) => e[k] === last[k])) still++
      echoes++
    }
  }
  assert(crew > 50 && still > 12 && worst <= 5.001 && coast > 160)
  assert(listeners[0].raw > 0 && listeners[0].packed === 0 && listeners.slice(1).every((p) => p.packed > 0))
  console.log('PASS private motion and four observers, 3D cruise, reversal, stop', {
    echoes,
    crew,
    still,
    lo,
    hi,
    coast,
    worst,
  })
})
