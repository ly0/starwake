// Build/test-only reconstruction. These hashes pin the original catalogue,
// so a misplaced migrated address cannot silently be treated as compatible.
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { originalPortWay } from '../web/midcourse.js'
export const feederTag = 'a63289dd1f9c5ada4ea468ae591026b2e29caccbf4395ecfb1d0e4de3c35e5b5'
export const interimTag = '89cf20a87e187e82dbc06c2257c6f045212b811335fc43b0cd8cf41fcea1be48'
export const foundingTag = 'b32a89dce5ed03cc67f7d1e8c58fc21c9303d6c7d267205a6dcd998333a71b9f'
const digest = (a) => createHash('sha256').update(JSON.stringify(a)).digest('hex')
// .143 only changes jurisdiction in two constellations per region.
// Recreate .142 before checking the older address migrations.
export function beforeFrontier(chart) {
  const previous = structuredClone(chart)
  // Only eight drives existed at this date. Check the entire expanded
  // release independently before reconstructing the older survey.
  if(previous.warpSpeed.length!==8){
    assert.equal(previous.warpSpeed.length,214)
    assert(previous.warpSpeed.every(v=>Number.isFinite(v)&&v>0))
    previous.warpSpeed=previous.warpSpeed.slice(0,8)
  }
  let changed = 0
  for(const s of previous.stars){
    if(s.security!==0)continue
    assert(s.id>255)
    s.security=((s.id*43+3)%9+1)/10
    assert(s.security<.5)
    changed++
  }
  assert(changed===0||changed===281)
  assert.equal(digest(previous),'89f09328b183ca0e30ff5013c4a73404f3ebdf90216b73584cf75f229b386dd6')
  return previous
}
export function beforeFeeders(chart) {
  const previous = beforeFrontier(chart)
  // The historical atlas predates physical skillbooks. Restore its exact
  // caption, retaining the original checksum on every historical address.
  const school = previous.offices[6]
  if (school.benefit === '在学宫购买实体技能书享受 15% 折扣，远程注入按标准价另计。')
    school.benefit = '在学宫报名，技能训练费减免 15%。'
  let moved = 0
  for (const s of previous.stars) {
    if (!s.feederSurvey) continue
    for (const i of s.feederSurvey) {
      assert(s.gates.includes(i) && s.originGates[i] && s.originGates[i][2] === 0)
      s.ways[i] = s.originGates[i]
      delete s.originGates[i]
      moved++
    }
    if (!Object.keys(s.originGates).length) delete s.originGates
    delete s.feederSurvey
  }
  assert.equal(moved, 623)
  assert.equal(digest(previous), '11d8319b0b0c708d024e7d6dec911c437335ade20591e34dfc3f08b807270d1c')
  return previous
}
export function beforeHubs(chart) {
  const previous = chart.stars.some((s) => s.feederSurvey)
    ? beforeFeeders(chart)
    : structuredClone(chart)
  let moved = 0
  for (const s of previous.stars) {
    if (!s.formerHub) continue
    assert.equal(s.formerHub.length, 3)
    assert.ok(s.formerHub.every(Number.isSafeInteger))
    s.ways[0] = originalPortWay(s)
    delete s.formerHub
    moved++
  }
  assert.equal(moved, 2154)
  assert.equal(digest(previous), '80bd3c0c2dd921d6c12a8394b8bb76603a291246dc5c31ce5f4882e51fbac324')
  return previous
}
export function beforeCompanions(previous) {
  const earlier = structuredClone(previous)
  for (const s of earlier.stars) {
    if (!s.companion) continue
    assert.equal(s.companion[1], s.ways.length - 1)
    s.ways.pop()
    delete s.companion
  }
  assert.equal(digest(earlier), 'e61e96c57b25d914bbe3e96eaefb451872167ec5adc04158903947a014423c45')
  return earlier
}
