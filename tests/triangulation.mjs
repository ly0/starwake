import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { surveyRange } from '../web/sightplan.js'
import { chartRim } from '../web/installation.js'
import { KM_AU, KM_LY } from '../web/astrometry.js'
import { fieldAt } from '../web/parallax.js'
import { portList, stars } from '../web/galaxy.js'
const seenRims = new Set()
for (const system of stars) {
  for (const way of system.gates) {
    const radius = chartRim(system, way)
    if (seenRims.has(radius)) continue
    seenRims.add(radius)
    const view = fieldAt(system.id, way)
    const r = 40 + radius
    assert(Math.abs(surveyRange(view, 0, -.6 * r, .8 * r) - 40) < 1e-9)
    assert(surveyRange(view, -r - .03, 0, 0) > 40.02)
    assert.equal(surveyRange(view, 0, 0, 0), 0)
  }
}
assert.deepEqual([...seenRims].sort(), [1.333, 2.085, 2.287])
assert.equal(surveyRange(fieldAt(0, 0), 12, 16, 0), 20)
import {
  gradeOf,
  measuredAngle,
  observeAt,
  surveyStars,
  reducePair,
  restorePair,
  surveyField,
  blocked,
  award,
  rewardPreview,
} from '../web/triangulation.js'

const at = (id, t, i) => observeAt(fieldAt(id, i), t)
const base = at(0, 16, 0),
  local = at(0, 16, 34),
  far = at(0, 16, 35)
const check = reducePair(base, local),
  long = reducePair(far, base)
assert.equal(check.milliarcs, 27660)
assert.equal(check.grade, 2)
assert.equal(long.milliarcs, 144811)
assert.equal(long.grade, 4)
assert.equal((check.span / KM_AU).toFixed(2), '11.55')
assert.equal((long.span / KM_AU).toFixed(2), '39.71')
assert.equal((long.distance / KM_LY).toFixed(6), '0.893900')
assert.equal(rewardPreview(0, check).pay, 1200)
assert.equal(rewardPreview(0, long, check).pay, 900)
assert.equal(rewardPreview(0, check, long).pay, 0)
assert.equal(award(stars.find((s) => s.security < 0.5).id, 5), 4200)
assert.equal(reducePair(base, base).clean, false)
assert.equal(reducePair(at(0, 26, 0), at(0, 26, 35)).mask, 1)
assert.equal(reducePair(at(0, 26, 0), at(0, 26, 35)).distance, null)
assert.equal(
  restorePair({ system: 0, star: 16, a: [1, 100, 100], b: [35, 130, -379] }).milliarcs,
  27660,
)
assert.equal(measuredAngle(at(549, 405, 11), at(549, 405, 20)), 1001)
assert.equal(restorePair({ system: 549, star: 405, a: [12, 0, 0], b: [21, 0, 0] }).milliarcs, 1000)
const historic = { system: 28, star: 204, a: [36, 0, 0, 800], b: [1, 100, 0] }
const before = restorePair(historic)
assert.equal(before.milliarcs, 114875)
assert.deepEqual([before.grade, before.clean, before.a.field.historical], [4, true, true])
assert.equal(restorePair({ ...historic, revised: true }).mask, 1)
assert.equal(gradeOf(1000), 1)
assert.equal(gradeOf(999), 0)
assert.equal(reducePair(at(971, 939, 0), at(971, 939, 27)).mask, 1)
assert.equal(reducePair(at(971, 859, 0), at(971, 859, 27)).grade, 2)
console.log('PASS two baselines, occultation, milliarcsecond rounding and upgrades')
if (process.argv.includes('--sweep')) {
  for (const survey of ['current', 'beforeFeeders', 'interim', 'founding']) {
    const historical = survey === 'founding'
    const interim = survey === 'interim'
    const before = survey === 'beforeFeeders'
    const epoch = (s, w) => {
      if (historical) return {}
      if (!before && !interim) return null
      return { revised: !s.feederSurvey?.includes(w), currentHub: before }
    }
    const log = execFileSync(
      'go',
      [
        'test',
        '-count=1',
        '-v',
        '-run',
        historical
          ? '^TestOriginalSurveyCatalog$'
          : interim
            ? '^TestInterimSurveyCatalog$'
            : before
              ? '^TestBeforeFeedersSurveyCatalog$'
              : '^TestAstrolabeCatalog$',
        './internal/sim',
      ],
      { encoding: 'utf8' },
    )
    const expected = log.match(/MERIDIAN-CHECK ([a-f0-9]{64})/)[1]
    const results = createHash('sha256')
    const raw = Buffer.alloc(13)
    let max = 0,
      count = 0,
      good = 0,
      home = 0
    const bins = [0, 0, 0, 0, 0, 0]
    for (const s of stars) {
      const id = s.id
      if (id % 1024 === 0) console.log('system', id, count, good, max)
      const ports = portList(id).filter((i) => !historical || i < s.gates[0]),
        gates = s.gates
      const bases = [...ports, ...gates].map((w) => [
        surveyField(id, [w + 1, 0, 0], epoch(s, w)),
        surveyField(id, s.ways[w][5] ? [w + 1, 1935, -2756] : [w + 1, -3132, 124], epoch(s, w)),
        surveyField(
          id,
          s.ways[w][5] ? [w + 1, 1935, -2756, 1765] : [w + 1, -3132, 124, -2241],
          epoch(s, w),
        ),
        surveyField(id, [w + 1, 0, 0, s.ways[w][5] ? -4000 : 4000], epoch(s, w)),
      ])
      let station = false
      for (const t of surveyStars(id).sort((a, b) => a - b)) {
        const obs = bases.map((pair) => pair.map((f) => observeAt(f, t)))
        for (let index = 0; index < ports.length; index++) {
          for (let j = 0; j < gates.length; j++)
            for (let shift = 0; shift < 4; shift++) {
              const i = ports[index],
                k = gates[j]
              const a = obs[index][shift],
                b = obs[ports.length + j][shift]
              const m = measuredAngle(a, b)
              const cover = blocked(a, b)
              const grade = gradeOf(m)
              raw.writeUInt16LE(id, 0)
              raw.writeUInt16LE(t, 2)
              raw[4] = i
              raw[5] = k
              raw[6] = shift
              raw[7] = cover
              raw.writeUInt32LE(m, 8)
              raw[12] = grade
              results.update(raw)
              count++
              if (!cover && grade) {
                good++
                bins[grade]++
                if (i === 0 && !shift) station = true
                const pair = reducePair(a, b)
                const error =
                  Math.max(
                    Math.abs(pair.distance - a.q.stellar),
                    Math.abs(pair.da - a.q.distance),
                    Math.abs(pair.db - b.q.distance),
                  ) / a.q.stellar
                if (!(error < 1e-9)) throw Error([id, t, i, k, shift, m, error])
                max = Math.max(max, error)
              }
            }
        }
      }
      if (station) home++
    }
    const digest = results.digest('hex')
    console.log({ survey, count, good, max, home, bins, digest, expected })
    assert.equal(digest, expected)
    assert.equal(count, historical ? 1464736 : 1518952)
    assert.equal(good, historical ? 1247479 : interim ? 1280325 : before ? 1265176 : 1261654)
    assert.equal(home, 4096)
    console.log(
      'PASS Go and JS visibility flags, angular separations and grades agree for every station and gate measurement at four offsets including opposite poles',
    )
  }
}
