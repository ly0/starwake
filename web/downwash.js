import { hasLanding } from './geodesy.js'
// Project the four actual lift-fan axes. Scene x points east, z south.
// The hull and all projected patches are in metres about this flight fix.
// Do not attach spray to the camera or light up remote water through a bank.
import * as T from 'three'
import { service } from './yardroads.js'
import {
  offsetPoint,
  smooth,
  saturate,
  rangeBearing,
  skidHeight,
  padRadius,
  unitPoint,
  dot3,
  nearSquared,
} from './geodesy.js'
const { max, min, abs, hypot, exp } = Math

export const engines = ['leadL', 'leadR', 'tailL', 'tailR']
export function washField() {
  return {
    fans: { value: engines.map(() => new T.Vector4(0, 0, 1, 0)) },
    soil: { value: new T.Vector4(0, 0, 0, 0) },
    afloat: { value: new T.Vector4(0, 0, 0, 0) },
    floorY: { value: new T.Vector4(0, 0, 0, 0) },
    margins: { value: Array.from({ length: 8 }, () => new T.Vector4(0, 0, 0, 0)) },
    blast: { value: 0 },
  }
}

const rim = Array.from({ length: 8 }, (_, i) => [Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)])
const anchor = new T.Vector3(),
  axis = new T.Vector3()
function bed(c, s, x, z) {
  const at = offsetPoint(s.at, x, -z, c.R)
  const foot = c.surface(at)
  const h = c.level(at)
  // A platform may sit above the tide line, including at an estuary.
  const wet =
    foot.wet && c.terrain !== 2
      ? smooth((foot.water - foot.h) / 0.264) * (1 - smooth((h - foot.water - 0.012) / 0.095))
      : 0
  let loose = 0
  if (c.terrain === 5 && c.chart?.air > 0) {
    const p = unitPoint(at, c.R)
    loose = 1
    for (let i = 0; i < c.pads.length; i++) {
      if (!hasLanding(c.chart, i) || nearSquared(c.pads[i], ...p) > 113 * 113) continue
      const frame = c.stoneAxes[i]
      if (service(dot3(frame.e, p), -dot3(frame.n, p), c.chart.ports?.mills?.[i])) loose = 0
      break
    }
  }
  return [h - s.height, wet, loose]
}
export function fanFootprints(c, craft, s, out, away = false) {
  const { fans, afloat, floorY, blast, soil } = out
  soil.value.set(0, 0, 0, 0)
  blast.value = 0
  afloat.value.set(0, 0, 0, 0)
  for (const patch of fans.value) patch.w = 0
  if (
    away ||
    !c.solid ||
    !['air', 'lift', 'settle'].includes(s.phase) ||
    !(s.skids < 52) ||
    !(s.lift > 0.015)
  )
    return
  const weight = saturate(s.lift * 1.52) * (1 - smooth((s.groundSpeed - 24) / 68)) * (s.fade ?? 1)
  if (!(weight > 0.001)) return
  const { node, joints } = craft
  const [wx, wz] = s.wind || [0, 0]
  for (const [i, key] of engines.entries()) {
    const joint = joints[key]
    // The pivot lies on the axis. A tilted port and starboard pair
    // swivel independently during banking.
    axis.set(0, 0, 1).applyQuaternion(joint.quaternion).applyQuaternion(node.quaternion)
    if (axis.y > -0.3) continue
    anchor.copy(joint.position).multiply(node.scale).applyQuaternion(node.quaternion).add(node.position)
    const down = -axis.y
    let flight = max(0, (anchor.y + s.height - (s.surface?.level ?? c.level(s.at))) / down)
    let floor = 0,
      wet = 0,
      loose = 0,
      x = 0,
      z = 0
    for (let j = 0; j < 4; j++) {
      // Wind moves the suspended cone during the jet's time of flight.
      const carry = min(0.34, flight * 0.009)
      x = anchor.x + axis.x * flight + wx * carry
      z = anchor.z + axis.z * flight - wz * carry
      const result = bed(c, s, x, z)
      floor = result[0]
      wet = result[1]
      loose = result[2]
      const correction = (anchor.y - floor) / down
      if (abs(correction - flight) < 0.12) break
      flight = min(66, max(0, correction))
    }
    const gap = max(0, anchor.y - floor)
    const power = weight * smooth((down - 0.3) / 0.62) * (1 - smooth((gap - 5) / 39))
    if (!(power > 0.002) || hypot(x, z) > 62) continue
    const radius = (i < 2 ? 1.86 : 2.55) + flight * 0.137
    fans.value[i].set(x, z, radius, power)
    floorY.value.setComponent(i, floor)
    // Sample around each plume separately. A rotor crossing the
    // bank can blow dry grass and throw spray in the same frame.
    let sum = 2 * wet,
      dry = 2 * loose
    for (let j = 0; j < 8; j++) {
      const [a, b] = rim[j]
      const [y, amount, exposed] = bed(c, s, x + a * radius, z + b * radius)
      const fraction = amount * (1 - smooth((Math.abs(y - floor) - 0.44) / 1.66))
      out.margins.value[j].setComponent(i, fraction)
      sum += fraction
      dry += exposed * (1 - smooth((abs(y - floor) - 0.65) / 2.34))
    }
    afloat.value.setComponent(i, sum * 0.1)
    soil.value.setComponent(i, dry * 0.1)
    blast.value = max(blast.value, power)
  }
}

// Shared by near geometry and larger clumps. Bending must happen in
// world coordinates after the random yaw of each instance. Express that
// movement in its own two horizontal axes for the normal and depth pass.
export const washInputs = `
 uniform vec4 jets[12];
 uniform int jetCount;
`
export const bendStalk = `
 if(jetCount>0&&tip>0.){
  vec2 flow=vec2(0.);
  for(int i=0;i<jetCount;i++){
    vec4 f=jets[i];
    if(f.w<.001)continue;
    vec2 r=(anchor.xz-f.xy)/f.z;
    float q=dot(r,r);
    if(q<12.){
       float beat=.8+.17*sin(breeze*10.-q*2.43+float(i)*3.);
       flow+=r*(1.66*exp2(-.68*q)*beat*f.w);
    }
  }
  float speed=min(1.,length(flow));
  mat3 placement=mat3(modelMatrix)*mat3(instanceMatrix);
  vec2 local=vec2(dot(flow,normalize(placement[0].xz)),dot(flow,normalize(placement[2].xz)));
  float weight=tip*smoothstep(.01,.23,tip);
  transformed.xz+=weight*.887*local;
  transformed.y-=weight*.58*speed*speed;
 }
`

// Keep a pair of stable slots for nearby aircraft. Arrival order on the
// network may change from one frame to the next. A slot change must
// neither drag the old imprint across the water nor reset other waves.
export function washGroup() {
  const local = washField()
  const others = Array.from({ length: 2 }, () => ({ field: washField(), speed: 0 }))
  const fields = [local, ...others.map((o) => o.field)]
  const spread = {
    jets: { value: fields.flatMap((o) => o.fans.value) },
    jetSoil: { value: fields.map((o) => o.soil.value) },
    jetWater: { value: fields.map((o) => o.afloat.value) },
    jetCount: { value: 0 },
  }

  function update(c, state, t, links, pilots, away) {
    const queue = []
    if (!away && c.solid)
      for (const q of links || []) {
        const pilot = pilots.get(q.key)
        if (!pilot || !(q.lift > 0.015) || !['air', 'settle', 'lift'].includes(q.phase)) continue
        const d = pilot.node.position.length()
        if (d >= 61) continue
        const height = c.level(q.at)
        const gap = q.height - height - skidHeight
        if (gap > 52) continue
        const slot = others.find((o) => o.key === q.key)
        queue.push({ q, pilot, d, height, gap, slot, rank: d - (slot ? 4 : 0) })
      }
    queue.sort((a, b) => a.rank - b.rank || a.q.key - b.q.key)
    queue.length = min(others.length, queue.length)
    for (const slot of others) {
      if (!queue.some((r) => r.slot === slot)) {
        slot.key = null
        slot.state = null
        slot.speed = 0
        fanFootprints(c, null, state, slot.field, true)
      }
    }
    for (const r of queue) {
      const { q, pilot, d, height, gap } = r
      const slot = r.slot ?? others.find((o) => o.key == null)
      if (slot.key != null) {
        const dt = t - slot.time
        if (dt > 0 && dt < 0.25) {
          const speed = rangeBearing(slot.at, q.at, c.R).range / dt
          slot.speed += (min(180, speed) - slot.speed) * (1 - exp(-dt * 9.6))
        } else if (dt !== 0) slot.speed = 0
      }
      slot.key = q.key
      slot.time = t
      slot.at = q.at
      const site = c.chart.sites.findIndex((v, i) => hasLanding(c.chart, i) && rangeBearing(q.at, v.at, c.R).range <= padRadius)
      // The mesh is already offset from the local pilot's origin.
      slot.state = {
        at: state.at,
        height: state.height,
        wind: state.wind,
        groundSpeed: slot.speed,
        fade: 1 - smooth((d - 41) / 20),
        lift: q.lift,
        phase: q.phase,
        skids: gap,
        surface: { level: height, site },
      }
      fanFootprints(c, pilot, slot.state, slot.field)
    }
    let count = fields.length
    while (count && fields[count - 1].blast.value <= 0.001) count--
    spread.jetCount.value = count * 4
  }
  return { local, others, spread, update }
}
