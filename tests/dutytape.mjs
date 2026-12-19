import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { prepareCase, sampleCase, dutyRecorder, clockLabel } from '../web/dutytape.js'
const recordings = JSON.parse(await readFile('web/media/duty.json', 'utf8'))
const clips = Object.fromEntries(recordings.map((t) => [t.key, prepareCase(t)]))
assert.equal(clips.patrol.frames[25].length, 4)
assert.equal(clips.patrol.frames[25][0].permit, 'criminal')
assert.equal(clips.patrol.frames[25][1].permit, '')
assert.deepEqual(
  clips.patrol.frames[25].slice(2).map((c) => [c.model, c.peer]),
  [
    [20, 0],
    [20, 1],
  ],
)
assert.deepEqual(
  clips.crime.events.map((e) => [e.kind, e.at]),
  [
    ['entry', 0],
    ['lock', 4600],
    ['offence', 7000],
    ['respond', 12000],
    ['contact', 13000],
    ['leave', 15000],
  ],
)
assert.equal(sampleCase(clips.crime, 6999).rows[0].flag, '')
assert.equal(sampleCase(clips.crime, 7000).rows[0].flag, 'criminal')
assert.equal(sampleCase(clips.crime, 11999).rows.length, 2)
assert.equal(sampleCase(clips.crime, 12000).rows[2].model, 21)
const serving = sampleCase(clips.crime, 14999).rows.find((r) => r.flag === 'police')
const post = sampleCase(clips.crime, 15000).rows.find((r) => r.flag === 'police')
assert.equal(serving.key, post.key)
assert.equal(serving.peer, 0)
assert.equal(post.peer, -2)
assert(!sampleCase(clips.crime, 15000).rows.some((r) => r.key === 0))
const pod = sampleCase(clips.crime, 15000).rows.find((r) => r.model === 214)
assert.equal(pod.name, '归澜')
assert.equal(pod.flag, 'criminal')
assert.equal(pod.permit, '')
assert(!sampleCase(clips.crime, 14999).rows.some((r) => r.model === 214))
assert.deepEqual(
  sampleCase(clips.patrol, 18200).rows.map((r) => [r.name, r.model, r.permit]),
  [
    ['归澜', 214, 'criminal'],
    ['雪岫', 214, ''],
  ],
)
assert.equal(sampleCase(clips.sentry, 7000).rows[2].model, 19)
assert.equal(sampleCase(clips.expire, 7999).rows[0].permit, '')
assert.equal(sampleCase(clips.expire, 8000).rows[0].permit, 'criminal')
assert.equal(clockLabel(61200), '01:01.2')
let count = 0
for (const clip of Object.values(clips)) {
  assert.ok(clip.events.every((e) => Number.isFinite(e.at)))
  for (const [i, rows] of clip.frames.entries()) {
    const t = clip.time[i]
    const current = sampleCase(clip, t)
    assert.equal(current.index, i)
    for (const [j, a] of rows.entries()) {
      const q = current.rows[j]
      for (const k of ['name', 'x', 'y', 'z', 'flag', 'pressure', 'permit', 'shield', 'hp', 'model', 'peer'])
        assert.equal(a[k], q[k])
      if (q.peer >= 0) assert.ok(rows.some((r) => r.key === q.peer))
    }
    if (i > 0) {
      const before = sampleCase(clip, t - 1)
      assert.equal(before.index, i - 1)
      assert.equal(before.rows.length, clip.frames[i - 1].length)
      before.rows.forEach((q, k) => {
        for (const tag of ['pressure', 'permit', 'shield', 'hp', 'flag', 'peer'])
          assert.equal(q[tag], clip.frames[i - 1][k][tag])
        assert.ok(Number.isFinite(q.x + q.y + q.z + q.yaw + q.pitch))
      })
    }
    count++
  }
}
const recorder = dutyRecorder()
const me = { kind: 'player', id: 'private-owner', name: '司南', x: 0, y: 0 }
const ship = { kind: 'player', id: 'private-peer', name: '暮海', x: 5, y: 0, standing: -400 }
const a = { kind: 'guard', id: 'private-a', name: '联防', x: 4, y: 8, flag: 'marshal', target: ship.id }
const s = {
  me,
  id: me.id,
  features: { safety: true, justice: true },
  scene: { sampled: 1000, frame: 0, sector: { id: 0, security: 0.9, name: '曙光' } },
  self: { safety: 1, law: { standing: -32 } },
  entities: [me, ship],
}
recorder.observe(s)
assert.equal(recorder.local(), undefined)
s.entities.push(a)
for (let i = 1; i < 410; i++) {
  s.scene.frame = i
  recorder.observe(s)
  recorder.observe(s)
}
const history = recorder.local()
assert.equal(history.frames.length, 301)
assert.equal(history.times.at(-1), 60000)
assert.doesNotMatch(JSON.stringify(history), /private-|standing|safety|law":|until|intercept/)
const tape = prepareCase(history)
assert.equal(tape.frames.at(-1)[0].permit, 'criminal')
assert.equal(tape.frames.at(-1)[1].peer, 0)
s.scene.frame++
s.entities.pop()
ship.flag = 'suspect'
recorder.observe(s)
s.scene.frame++
ship.flag = ''
recorder.observe(s)
const next = prepareCase(recorder.local())
assert.equal(next.frames.at(-2)[0].permit, '')
assert.equal(next.frames.at(-1)[0].permit, 'criminal')
assert.equal(history.frames.at(-1).length, 2)
s.scene.frame++
s.scene.sector.id = 1
s.entities.push(a)
recorder.observe(s)
assert.equal(recorder.local().frames.length, 1)
recorder.clear()
assert.equal(recorder.local(), undefined)
// A bystander retains the actual end of a pursuit. Joining an already
// quiet grid must not fill their recording with a stand-alone idle unit.
s.scene.frame++
a.flag = 'police'
a.target = ship.id
recorder.observe(s)
s.scene.frame++
a.target = ''
s.scene.watch = { id: a.id, seconds: 2, untilMs: 121000 }
s.entities = [me, a]
for (let i = 0; i < 400; i++) {
  recorder.observe(s)
  s.scene.frame++
}
const handoff = prepareCase(recorder.local())
assert.equal(handoff.frames.length, 7)
assert.equal(handoff.frames[0][1].peer, 0)
assert.equal(handoff.frames.at(-1)[0].peer, -2)
assert.equal(handoff.events.at(-1).name, '值守')
assert.doesNotMatch(JSON.stringify(handoff), /private-|untilMs|standing/)
recorder.clear()
recorder.observe(s)
assert.equal(recorder.local(), undefined)
console.log(
  'PASS historical rights, custody, stale frame boundaries, 60s limit, delivered-only data, ' +
    count +
    ' real server frames',
)
