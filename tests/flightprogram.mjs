import assert from 'node:assert/strict'
import { flightProgram, flightHold, acceptsControls } from '../web/flightprogram.js'
const track = (phase, extra = {}) => ({ phase, legs: 75, ...extra })
for (const phase of ['depart', 'board', 'coast', 'lift', 'entry', 'settle', 'climb']) {
  const s = track(phase)
  const p = flightProgram(s)
  assert.equal(p.seconds, '15.0')
  assert.equal(p.fraction, 0)
  assert.equal(flightProgram({ ...s, leg: 40 }).seconds, '7.0')
  assert.equal(flightProgram({ ...s, leg: 75 }).fraction, 1)
  assert.equal(flightProgram({ ...s, leg: 95 }).seconds, '0.0')
  for (let k = 0; k <= 12; k++) assert(!acceptsControls(s, k))
  assert(!flightHold(s, 'course').includes('undefined'))
  if (['board', 'depart'].includes(phase)) {
    assert.equal(p.abort, '')
    assert(!flightHold(s, 'brake').includes('X'))
    assert.match(flightHold(s, 'orbit'), /等待交接/)
  } else {
    assert(p.abort && p.effect)
    assert.equal(flightHold(s, 'brake'), '')
    assert.equal(flightHold(s, 'orbit'), '')
  }
}
for (const k of [0, 2, 3, 7, 8, 13, 19, 20]) {
  const s = track('coast', { target: k, auto: true })
  assert.equal(flightProgram(s).goal, k >= 3 && k < 8 ? '信号源' : '进近点')
  assert.equal(flightProgram({ ...s, recall: true }).goal, '母舰交接')
}
for (const phase of ['ground', 'air', 'orbit']) {
  const s = { phase }
  assert.equal(flightProgram(s), null)
  for (let k = 0; k <= 12; k++) assert.equal(acceptsControls(s, k), phase !== 'ground' || k === 0 || k === 6)
}
assert.match(flightProgram(track('entry', { auto: true })).name, /引导/)
assert.match(flightProgram(track('entry')).name, /星下点/)
assert.match(flightHold(track('entry'), 'gear'), /按 F/)
assert.match(flightProgram(track('climb', { recall: true })).abort, /中止返舰/)
for (const phase of ['entry', 'climb']) {
  for (const height of [8100, 8101])
    assert.match(flightProgram(track(phase, { height })).effect, /高于 8\.1 km 回轨，否则悬停/)
}
console.log('PASS flight guidance on 7 timed legs, route types, handoff and controls')
