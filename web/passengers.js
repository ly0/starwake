// A trip is expressed in the shuttle's local frame. At a stop the
// origin agrees with the shelter. Seats and feet can therefore stay
// in the same coordinate system through a change of parent.
import * as T from 'three'
import { waysides } from './yardroads.js'
import { waitsAt } from './wayside.js'
import { marshal, soles, supportLeg, readout, soleHeight } from './marshal.js'

const stops = waysides.map(waitsAt)
const bend = new T.Quaternion()
const cubic = (x) => x * x * (3 - 2 * x)
const smooth = (x) => cubic(Math.max(0, Math.min(1, x)))
const mix = (a, b, t) => a + (b - a) * t

// The first half of an upward swing clears the riser before the toe
// reaches its edge. On the descent wait until the heel is clear.
function swingHeight(a, b, u) {
  const t = b > a ? smooth(u / 0.37) : smooth((u - 0.63) / 0.37)
  return mix(a, b, t) + (a === b ? 0.081 : 0.109) * Math.sin(Math.PI * u) ** 2
}

export function riderPose(rig, q) {
  const { mesh, pelvis, spine, head, sides } = rig
  const scale = mesh.scale.x
  mesh.position.set(q.x, q.y, 0)
  mesh.rotation.y = q.turn
  const phase = q.phase
  const breath = Math.sin(phase * 22 + q.id * 0.83)
  const turn = q.pivot?.[2] || 0
  const u = q.step?.u || 0
  const leg = q.step?.leg || 0
  const sit = q.sit || 0
  const reach = Math.sin(Math.PI * sit)
  const gait = Math.sin(Math.PI * u) * leg
  const sway = -0.024 * gait - 0.42 * turn
  const shift = (0.461 * sit + 0.025 * reach) / scale
  let height =
    mix(0.937 + 0.0024 * breath, 0.5105 / scale, sit) - 0.026 * gait * gait - 0.112 * Math.abs(turn)
  let span = 0
  for (const side of sides) {
    const { s } = side
    const yaw = (q.pivot?.[s === 1 ? 0 : 1] ?? q.turn) - q.turn
    const width = 0.128 * s
    let x = q.x,
      y = q.y,
      floor = y
    if (q.step) {
      const { plant, from, to } = q.step
      if (s === leg) {
        // Leave enough time to lift the toe before the boot advances
        // across the lip. Apply the reverse timing on the way out.
        const travel =
          to[1] > from[1] ? smooth((u - 0.152) / 0.848) : to[1] < from[1] ? smooth(u / 0.848) : cubic(u)
        x = mix(from[0], to[0], travel)
        y = swingHeight(from[1], to[1], u)
        floor = x > 1.55 ? 0.246 : x > 1.08 ? 0.417 : 0.587
      } else {
        x = plant[0]
        floor = y = plant[1]
      }
    }
    y += Math.max(0, s * turn) * scale
    side.floor = floor
    side.lift = y - floor
    side.turn = yaw
    side.lateral = width * Math.cos(yaw)
    side.lean = side.lateral - 0.098 * s - sway
    side.rise = (y - q.y) / scale
    side.flex = 0
    side.forward = ((q.x - x) * Math.sin(q.turn)) / scale + width * Math.sin(yaw)
    side.offset = side.forward + shift
    height = Math.min(
      height,
      soleHeight + side.rise + Math.sqrt(Math.max(0.08, 0.835 ** 2 - side.offset ** 2 - side.lean ** 2)),
    )
    span += s * side.forward
  }
  pelvis.position.set(sway, height, shift)
  const walk = span * 0.93
  const check = q.check || 0
  const glance = (1 - check) * (0.17 * Math.sin(phase * 16 + q.id * 1.8) + 0.268 * Math.cos(phase * 5))
  const crossing = smooth((4.192 - q.x) / 1.51) * smooth((q.x + 0.21) / 0.873)
  spine.position.y = 0.138 + 0.0027 * breath
  spine.rotation.set(
    -0.327 * reach - 0.104 * sit - 0.085 * check - 0.132 * crossing,
    0.194 * walk + 0.18 * check + 0.102 * glance,
    0.032 * gait + 0.035 * check,
    'YXZ',
  )
  head.rotation.set(
    -0.061 - 0.514 * check - 0.163 * crossing + 0.032 * breath + 0.19 * reach,
    glance + 0.237 * check - 0.21 * walk,
    0.026 * Math.sin(phase * 15),
    'YXZ',
  )
  for (const side of sides) {
    supportLeg(side, height)
    const { s, arm, fore, hand } = side
    const inspect = s < 0 ? check : 0
    arm.rotation.set(
      -0.211 - 0.534 * s * walk + 0.022 * breath + 0.945 * inspect + 0.234 * sit + 0.231 * reach,
      -0.078 * s + 0.177 * inspect,
      s * (0.162 + 0.016 * breath + 0.043 * Math.abs(gait) + 0.032 * inspect - 0.136 * sit),
      'ZXY',
    )
    fore.rotation.set(
      0.422 + 0.41 * Math.max(0, -s * walk) + 1.245 * inspect + 0.661 * sit + 0.361 * reach,
      -1.133 * inspect - 0.156 * s * sit,
      0.28 * inspect - 0.116 * s * sit,
      'YXZ',
    )
    if (inspect) {
      bend.copy(arm.quaternion).invert().multiply(readout)
      fore.quaternion.slerp(bend, inspect)
    }
    hand.rotation.set(-0.047 - 0.105 * inspect - 0.179 * sit, -s * (0.076 + 0.411 * sit), s * 0.024)
  }
  const uniform = mesh.material.userData
  uniform.wearer.value.set(scale, q.y)
}

export function passengers(geometry, sky, group) {
  const seats = [0.91, 0.924].map((scale, index) => {
    const base = new T.Group()
    base.matrixAutoUpdate = false
    const rig = marshal(geometry, index + 4, sky)
    rig.mesh.scale.setScalar(scale)
    rig.mesh.name = 'Shuttle commuter ' + (index + 1)
    base.add(rig.mesh)
    base.visible = false
    group.add(base)
    return { base, rig, scale }
  })
  const shadow = soles(group)
  const temp = new T.Vector3()
  return {
    head(id) {
      return seats.find((s) => s.base.visible && s.rider === id)?.rig.head
    },
    pose(site, state, d, night) {
      let n = 0
      const { map, stamp } = shadow
      const bus = state.service?.find((q) => q.id === site * 2 + 1)
      for (const [i, { base, rig, scale }] of seats.entries()) {
        const q =
          bus && d < (base.visible ? 417 : 343) && state.riders?.find((q) => q.id === site * 2 + i + 1)
        seats[i].rider = q?.id
        base.visible = !!q
        if (!q) continue
        if (q.bay < 0) base.matrix.makeRotationY(bus.turn).setPosition(bus.x, 0, bus.z)
        else base.matrix.copy(stops[q.bay])
        base.matrixWorldNeedsUpdate = true
        riderPose(rig, q)
        rig.mesh.material.userData.apron.value.set(q.x, 0, q.turn, night)
        if (d > 173) continue
        for (const side of rig.sides) {
          const sn = Math.sin(q.turn),
            cs = Math.cos(q.turn)
          const v = scale * (side.forward + 0.054 * Math.cos(side.turn))
          const lateral = scale * (side.lateral - 0.054 * Math.sin(side.turn))
          const x = q.x + cs * lateral - sn * v,
            z = -sn * lateral - cs * v
          stamp.makeRotationY(q.turn + side.turn)
          stamp.scale(
            temp.set(scale, Math.max(0.03, 1 - side.lift * 7.3), scale * (side.floor === 0.417 ? 0.78 : 1)),
          )
          stamp.setPosition(x, side.floor + 0.001, z)
          stamp.premultiply(base.matrix)
          map.setMatrixAt(n++, stamp)
        }
      }
      map.count = n
      map.visible = !!n
      if (n) map.instanceMatrix.needsUpdate = true
    },
    dispose() {
      for (const { rig } of seats) rig.dispose()
      shadow.dispose()
    },
  }
}
