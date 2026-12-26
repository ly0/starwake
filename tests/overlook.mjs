import assert from 'node:assert/strict'
import { checkStationLens } from './stationlens.mjs'
import { chartworld } from './chartworld.mjs'
import { orbitalAddress } from '../web/reach.js'
import { Crust, rangeBearing, offsetPoint } from '../web/crust.js'
import { framedTarget, overlookAt, overlooks } from '../web/overlook.js'
import { pointLens } from '../web/gimbal.js'
import { coastMark } from '../web/coastfix.js'

const [chart] = await chartworld('overfallProof')
const c = new Crust(chart)
const views = overlooks(chart)
assert.equal(views.length, 5)
assert.deepEqual(overlooks({ ...chart, spring: null }), [])
assert.deepEqual(overlooks({ ...chart, broken: true }), [])
const R = chart.radius
for (const v of views) {
  const state = { at: v.at, target: 20, mark: v.at, focus: { at: v.at, h: c.level(v.at) }, yaw: 0.3 }
  assert.equal(coastMark(chart, v.at), v)
  assert.equal(overlookAt(structuredClone(chart), v.at).key, v.key)
  const distance = rangeBearing(v.at, v.focus.at, R).range
  assert(distance > 70 && distance < 460)
  const course = framedTarget(chart, state)
  assert.equal(course.focus, v.focus)
  assert.equal(state.focus.at, v.at)
  const eye = state.focus.h + 86
  const aim = pointLens({ yaw: 0 }, course, eye, R)
  assert(aim && aim.range >= distance && aim.range < 540)
  for (const plain of [
    { ...state, target: 1 },
    { ...state, mark: offsetPoint(v.at, 0, 0.75, R) },
    { ...state, recall: true },
    { ...state, mark: null },
  ])
    assert.equal(framedTarget(chart, plain), plain)
}

if (!process.argv.includes('--data')) await checkStationLens(chart, views, 1, orbitalAddress(0, 10), null, 10)
