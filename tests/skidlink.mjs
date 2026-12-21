import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { skidLinkage } from '../web/skidlink.js'
const rig = JSON.parse(await readFile(new URL('../web/media/descent/sandpiper.json', import.meta.url)))
const vector = (v) => new T.Vector3().fromArray(v)
const build = () => {
  const joints = Object.fromEntries(
    Object.entries(rig.groups).map(([key, { pivot }]) => {
      const q = new T.Group()
      q.position.fromArray(pivot)
      return [key, q]
    }),
  )
  return { joints, drive: skidLinkage(rig.groups, joints) }
}
const { joints, drive } = build()
const staticRig = build()
staticRig.drive(1)
const place = (name, p) =>
  p
    .clone()
    .sub(vector(rig.groups[name].pivot))
    .applyQuaternion(joints[name].quaternion)
    .add(joints[name].position)
let closure = 0,
  clearance = Infinity,
  minimum = Infinity,
  maximum = 0,
  count = 0
for (let t = 0; t <= 512; ++t) {
  const f = t / 512
  drive(f)
  for (const prefix of ['nose', 'main'])
    for (const s of ['L', 'R']) {
      const leg = prefix + 'Leg' + s
      const other = prefix + 'Brace' + s
      const shoe = prefix + 'Shoe' + s
      const sleeve = prefix + 'Sleeve' + s
      const ram = prefix + 'Ram' + s
      for (const n of [leg, other, ram, shoe, sleeve]) assert.deepEqual(joints[n].scale.toArray(), [1, 1, 1])
      const spec = rig.groups[leg],
        control = rig.groups[sleeve]
      const arm = vector(spec.arm)
      const axis = arm.clone().applyQuaternion(joints[leg].quaternion).normalize()
      const separation = joints[leg].position.clone().sub(joints[other].position).cross(axis).length()
      // The two barrels of radius 0.103 in model units must still clear each other
      // when the arms are folded nearly parallel to the fuselage.
      clearance = Math.min(clearance, separation - 0.206)
      for (const n of [leg, other]) {
        const heel = vector(rig.groups[n].pivot).add(arm)
        closure = Math.max(closure, place(n, heel).distanceTo(place(shoe, heel)))
      }
      const rod = joints[ram].position.clone().sub(joints[sleeve].position)
      const initial = vector(control.tip).sub(vector(control.pivot))
      const along = initial.clone().normalize().applyQuaternion(joints[sleeve].quaternion)
      closure = Math.max(
        closure,
        along.cross(rod).length(),
        place(leg, vector(control.tip)).distanceTo(joints[ram].position),
      )
      assert.ok(joints[ram].quaternion.equals(joints[sleeve].quaternion))
      minimum = Math.min(minimum, rod.length())
      maximum = Math.max(maximum, rod.length())
      const datum = joints[shoe].position.y - 0.221
      if (!t) assert.ok(datum > -1.22)
      if (t === 512) assert.ok(Math.abs(datum + rig.foot) < 1e-6)
      assert.ok(Math.abs(staticRig.joints[shoe].position.y + 1.85) < 1e-6)
      count++
    }
}
console.log({ closure, clearance, minimum, maximum, count })
assert.ok(closure < 0.000001)
assert.ok(clearance > 0.022)
assert.ok(minimum > 0.607 && maximum < 0.607 + 0.513 - 0.04)
