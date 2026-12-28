// The four views are rigid offsets from a mounted appliance. Follow
// the station itself, including its pitch and varying radius. The player,
// service boats, navigation and collision distances never move.
import * as T from 'three'
import { berthPlan } from './berthplan.js'

const signs = ['系泊臂', '捕获绞盘', '检修廊', '测绘艇泊位']

function armPose(unit, index) {
  const { rig, bounds } = unit
  const x = new T.Vector3().setFromMatrixColumn(rig, 0)
  const y = new T.Vector3().setFromMatrixColumn(rig, 1)
  const at = bounds.center.clone()
  if (index === 3) {
    // Aim at the small K-8 and the cargo rack rather than the centre
    // of the surrounding housing. Track length is in local metres.
    at.addScaledVector(x, 89).addScaledVector(y, 60)
    const eye = at.clone().addScaledVector(x, -29).addScaledVector(y, 11)
    eye.z += x.length() * 83
    return { at, eye, up: y.normalize() }
  }
  const half = bounds.radius
  const survey = index === 0
  const office = index === 2
  const shift = survey ? 0 : office ? -16 : -51
  at.addScaledVector(x, shift)
  if (office) at.addScaledVector(y, 19)
  x.normalize()
  y.normalize()
  const up = y
    .clone()
    .addScaledVector(x, survey ? 0.173 : office ? 0.037 : -0.116)
    .normalize()
  const eye = at.clone().addScaledVector(x, (survey ? -2.83 : office ? -0.59 : 0.537) * half)
  eye.addScaledVector(y, (survey ? 1.03 : office ? -0.23 : 0.267) * half)
  eye.z += (survey ? 5.77 : office ? 1.51 : 1.38) * half
  return { at, eye, up }
}

// Some mouths have a protective rail right in front of their largest
// bearing. Use the surveyed unobstructed hoist and watchroom for each
// yard. The 25 layouts are checked against the hull mesh in the test.
const hoists = [3, 3, 6, 3, 3, 2, 3, 6, 6, 24, 25, 3, 3, 3, 8, 19, 3, 3, 6, 8, 3, 3, 3, 6, 3]
const rooms = [0, 2, 26, 2, 11, 0, 2, 7, 7, 19, 28, 2, 2, 2, 9, 7, 2, 2, 27, 11, 23, 17, 2, 18, 8]

export function armLookout(station, design, index) {
  if (!signs[index]) return null
  const { units, scale } = berthPlan(station, design)
  const id = (index >= 2 ? rooms : hoists)[design]
  const unit = units[id]
  if (!unit || unit.name !== (index >= 2 ? 'office' : 'hoist')) return null
  const { at, eye, up } = armPose(unit, index)
  const q = station.children[0].getWorldQuaternion(new T.Quaternion())
  const offset = at
    .clone()
    .multiplyScalar(scale / 1000)
    .applyQuaternion(q)
  const axis = at
    .clone()
    .sub(eye)
    .multiplyScalar(scale / 1000)
    .applyQuaternion(q)
  return {
    mode: 'arm',
    title: '系泊区 · ' + signs[index],
    index,
    offset,
    deckUp: up.applyQuaternion(q),
    range: axis.length(),
    yaw: Math.atan2(axis.x, -axis.z),
    pitch: -Math.atan2(axis.y, Math.hypot(axis.x, axis.z)),
    cut: true,
  }
}
