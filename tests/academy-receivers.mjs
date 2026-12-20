// Two independent local classrooms. No credentials or snapshots are read
// from the simulator used for ordinary play.
import assert from 'node:assert/strict'
import { stat } from 'node:fs/promises'
import { openLobby } from '../output/作战训练/lobby.mjs'
import { receivers } from '../tools/academy/receivers.mjs'
import { setTimeout as pause } from 'node:timers/promises'

for (const address of ['https://range.invalid:4400', 'http://127.0.0.1/', 'https://127.0.0.1:1/']) {
  await assert.rejects(receivers(address, null, { course: 'ripple' }, []), /本机/)
}
assert.equal(await receivers(null, null, { course: 'cast' }, []), null)

const lobby = await openLobby(0)
const origin = lobby.origin
async function call(key, path, body, expect = 200) {
  const r = await fetch(origin + path, {
    method: 'POST',
    headers: {
      origin,
      'Content-Type': 'application/json',
      'X-Starwake-Lobby': 'yard',
      'X-Drill-Session': key,
    },
    body: path === '/arrive' ? undefined : JSON.stringify(body ?? {}),
  })
  assert.equal(r.status, expect, path)
  return r.json()
}
async function seat(course) {
  const { ticket } = await call('', '/arrive')
  const plan = (await call(ticket, '/session')).catalog.find((c) => c.course === course).plan.id
  const { active } = await call(ticket, '/course', { plan, id: null })
  return { ticket, plan, active }
}
try {
  const [left, right] = await Promise.all([seat('ripple'), seat('undertow')])
  assert.ok(left.active.id !== right.active.id && left.active.origin !== right.active.origin)
  const status = async (seat) => (await fetch(seat.active.origin + '/health')).json()
  const a = await status(left),
    b = await status(right)
  assert.equal(a.online, 2)
  assert.equal(b.online, 1)
  assert.equal(b.commands, 0)
  await call(left.ticket, '/sync', { id: right.active.id, order: 'start' }, 409)
  await call(right.ticket, '/sync', { id: left.active.id, order: 'start' }, 409)
  const sample = await call(left.ticket, '/sync', {
    id: left.active.id,
    order: 'start',
    pilot: { x: 999, linked: true },
  })
  assert.deepEqual(
    sample.receivers.map((q) => q.offset[2]),
    [-7, 7],
  )
  assert.equal(sample.linked, false)
  assert.ok(
    !/token|exercise|pass|credential|pilotIds|controller|session|address/i.test(JSON.stringify(sample)),
  )
  const arm = await call(right.ticket, '/sync', {
    id: right.active.id,
    order: 'start',
    pilot: { x: 999 },
  })
  assert.deepEqual(arm, { patrol: 'waiting' })
  await pause(350)
  // A request before a student joins must not start a weapon.
  assert.equal((await status(right)).commands, 0)
  assert.equal((await status(left)).commands, 0)
  const old = lobby.rooms.get(left.ticket).live.path
  const swapped = await call(left.ticket, '/course', { id: left.active.id, plan: 13 })
  assert.ok(swapped.active.id !== left.active.id)
  await assert.rejects(stat(old), { code: 'ENOENT' })
  await call(left.ticket, '/sync', { id: left.active.id, order: 'start' }, 409)
  const rooms = [...lobby.rooms.values()]
  const paths = rooms.map((r) => r.live.path)
  await lobby.expire(Date.now() + 15 * 60000)
  assert.equal(lobby.rooms.size, 0)
  for (const path of paths) await assert.rejects(stat(path), { code: 'ENOENT' })
  console.log('PASS independent telemetry, empty-seat interlock, room handover and expiry')
} finally {
  await lobby.close()
}
