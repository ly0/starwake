// Exercise the production asset loader, skinning coordinates, timing and
// hardpoint survey on both resolutions. No renderer or network is needed.
import * as T from 'three'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { publicMode, privateMode } from '../web/capitalstate.js'
import { shipModel } from '../web/shipkeys.js'
import { surfaceOf } from '../web/hardpoints.js'
import { decode } from '../web/keel.js'
import { calibrate } from '../web/keelscale.js'
import { restIndices } from '../web/rotors.js'
import {
  fitVanes,
  separateVanes,
  radiatorCycle,
  siegeAppearance,
  strokeAt,
  strokeSeconds,
} from '../web/heatwings.js'

const { hulls } = JSON.parse(readFileSync('internal/sim/catalog.json'))
const manifest = JSON.parse(readFileSync('web/media/hulls/manifest.json'))
let panels = 0,
  drives = 0,
  near = 0,
  far = 0,
  vertices = 0,
  pads = 0
let bankGap = Infinity,
  tipRatio = 0
const sample = new T.Vector3(),
  expect = new T.Vector3(),
  moved = new T.Vector3()
const matrix = new T.Matrix4()
const off = new T.Vector3(),
  normal = new T.Vector3(),
  perpendicular = new T.Vector3()
// Each point sweeps a circle. The centre and the projected radius give
// |P(t)|² = A + B cos(t) + C sin(t). Check both endpoints and the
// interior maximum, including angles between discrete display frames.
function maxSquared(point, { axis, pivot, sweep = 2*Math.PI }) {
  off.subVectors(point, pivot)
  const axial = axis.dot(off)
  normal.copy(off).addScaledVector(axis, -axial)
  perpendicular.crossVectors(axis, normal)
  const b = 2 * pivot.dot(normal)
  const c = 2 * pivot.dot(perpendicular)
  const t = Math.atan2(c, b)
  const endpoint = b * Math.cos(sweep) + c * Math.sin(sweep)
  const peak = t > 0 && t < sweep ? Math.hypot(b, c) : Math.max(b, endpoint)
  return point.lengthSq() + peak - b
}
const steel = new T.MeshStandardMaterial()
const nearColor = new T.MeshStandardMaterial({ color: 0x176174 })
const close = (a, b) => assert(Math.abs(a - b) < 2e-6, [a, b])
const aid = process.argv.includes('--triage')
const industrial=process.argv.includes('--industry')
const frames = industrial ? 32 : aid ? 48 : 12
const closeKey = industrial ? 'kilns' : aid ? 'projectors' : 'vanes'
const farKey = industrial ? 'distantKilns' : aid ? 'distantProjectors' : 'distantVanes'
const wheels=industrial?2:0
for (let i = industrial?150:aid ? 180 : 156; i <= (industrial?155:aid ? 185 : 171); i++) {
  const id = shipModel(i),
    h = hulls[i],
    spec = manifest[id],
    tag = h.code
  assert(spec.triangles >= 180000 && spec.triangles <= 380000, tag)
  assert(spec.proxy > 3600 && spec.proxy <= (industrial?18500:aid ? 15000 : 13000), tag)
  near += spec.triangles
  far += spec.proxy
  drives += spec.drives.length
  assert.equal(spec.length, h.length)
  assert.notEqual(spec[closeKey], spec[farKey])
  const rig = radiatorCycle(industrial)
  let min = Infinity,
    max = 0
  const sockets = []
  for (const low of [false, true]) {
    const defs = low ? spec[farKey] : spec[closeKey]
    const file = 'web/media/hulls/' + id + (low ? '-far' : '') + '.bin'
    const bytes = readFileSync(file)
    const { layers } = decode(new Uint8Array(bytes).buffer, null)
    const idx = layers.map((g) => g.index.array)
    const bank = separateVanes(layers, defs,industrial)
    assert.equal(bank.industrial,industrial)
    assert.equal(bank.medical, aid)
    if (!low) panels += defs.length-wheels
    assert.equal(defs.length, spec[closeKey].length)
    assert.equal(bank.bearings.length, defs.length)
    for (let k = 0; k < defs.length; k++) {
      const d = defs[k],
        other = spec[closeKey][k]
      for (const key of ['name', 'pivot', 'axis', 'sweep', 'delay']) assert.deepEqual(d[key], other[key], tag)
      if(industrial){
        for(const field of ['period','tint','inlet','reactor'])assert.deepEqual(d[field],other[field],tag)
        if(k<wheels){
          assert.ok(Math.abs(d.period)===8 || Math.abs(d.period)===16)
          assert.ok(d.period*defs[k^1].period<0)
        } else {
          const half=(defs.length-wheels)/2
          const opposite=defs[wheels+(k-wheels+half)%(2*half)]
          close(d.delay,opposite.delay)
          close(d.axis[1],-opposite.axis[1])
          close(d.pivot[2],-opposite.pivot[2])
        }
        continue
      }
      if (aid) assert.deepEqual(d.lens, other.lens, tag)
      assert.equal(d.delay, defs[k ^ 1].delay)
      close(d.axis[1], -defs[k ^ 1].axis[1])
      close(d.pivot[2], -defs[k ^ 1].pivot[2])
    }
    const root = new T.Group(),
      group = new T.Group()
    root.add(group)
    for (let j = 0; j < 2; j++) {
      const part = j ? bank.light : bank.steel
      assert.equal(restIndices(layers[j]), idx[j])
      assert.equal(idx[j].length, layers[j].index.count + part.index.count)
      group.add(new T.Mesh(layers[j], j ? new T.MeshBasicMaterial() : steel))
    }
    const factor = calibrate(group)
    const build = fitVanes(group, bank, steel, factor)
    rig.link(group, build)
    const rotating = []
    group.traverse((o) => {
      if (o.userData?.moving) rotating.push(o)
    })
    assert.equal(rotating.length, 2)
    const glow = group.getObjectByName(industrial?'Induction filaments':aid ? 'Triage focal rings' : 'Return pipe radiance')
    assert(glow.isInstancedMesh)
    assert.equal(glow.count, defs.length-wheels)
    assert(bank.bearings.every((b) => !b.pipe.isEmpty() && b.box.containsBox(b.pipe)))
    assert.equal(rig.extents(group).length, defs.length * 24)
    const mount = surfaceOf(root)
    assert(mount)
    if (!low) {
      for (let slot = 0; slot < 8; slot++)
        for (const side of [-1, 1]) {
          const node = mount.mount(slot, side)
          assert(node && node.normal.y * side >= -1e-6, tag + ' no support ' + slot + '/' + side)
          const v = node.point.clone().multiplyScalar(10 / factor)
          for (const other of sockets) assert(other.distanceTo(v) * factor >= 0.309, tag + ' duplicate mount')
          sockets.push(v)
          pads++
        }
    }
    assert.equal(sockets.length, 16)
    // Test a non-identity world transform. The animated mesh and all solid
    // fittings share that transform, whatever the yard or flight camera.
    root.rotation.set(0.123, 0.594, -0.505)
    root.position.set(213492.239, 556498.772, -393146.44)
    root.scale.setScalar(0.366)
    rig.seek(0)
    rig.set(false, true)
    rig.animate(0)
    rig.set(true)
    for (let j = 0; j <= frames; j++) {
      rig.animate((strokeSeconds * j) / frames)
      close(rig.position(), j / frames)
      assert.equal(rig.moving(), industrial ? true : j < frames)
      const spin=industrial ? 0.5*strokeSeconds*(j/frames)**2:0
      close(rig.turn(),spin)
      root.updateMatrixWorld(true)
      assert.equal(glow.visible, industrial?j/frames>.66:aid ? j / frames > 0.63 : j > 0)
      if (glow.visible) {
        for (const [k, b] of bank.bearings.slice(wheels).entries()) {
          glow.getMatrixAt(k, matrix)
          sample.setFromMatrixPosition(matrix)
          sample
            .sub(b.pivot)
            .applyAxisAngle(b.axis, -b.sweep * strokeAt(j / frames, b.delay))
            .add(b.pivot)
          if(industrial){
            assert(sample.distanceTo(b.inlet)<1e-6,tag+' missing contact '+k)
            close(expect.setFromMatrixColumn(matrix,1).length(),b.radius)
          }else if (aid) {
            assert(sample.distanceTo(b.lens) < 1e-6, tag + ' focal offset ' + k)
            if (j === frames) {
              expect.setFromMatrixColumn(matrix, 0)
              assert(expect.distanceTo(sample.set(b.radius, 0, 0)) < 1e-6, tag + ' working focus ' + k)
            }
          } else assert(sample.distanceTo(b.pipe.getCenter(expect)) < 0.113, tag + ' thermal contact ' + k)
        }
      }
      for (const m of rotating) {
        assert(m.isSkinnedMesh)
        m.skeleton.update()
        const { position, skinIndex, skinWeight } = m.geometry.attributes
        const jointMatrices = defs.map((d, k) => {
          const b = bank.bearings[k]
          const axis = new T.Quaternion().setFromAxisAngle(b.axis, d.period ? spin * Math.PI * 2 / d.period : d.sweep * strokeAt(j / frames, d.delay))
          return new T.Matrix4()
            .makeTranslation(b.pivot)
            .multiply(new T.Matrix4().makeRotationFromQuaternion(axis))
            .multiply(new T.Matrix4().makeTranslation(-b.pivot.x, -b.pivot.y, -b.pivot.z))
        })
        for (let v = 0; v < position.count; v++) {
          const k = skinIndex.getX(v)
          sample.fromBufferAttribute(position, v)
          if (!j) {
            assert(k < defs.length)
            assert.equal(skinWeight.getX(v), 1)
            assert.equal(skinWeight.getY(v) + skinWeight.getZ(v) + skinWeight.getW(v), 0)
            max = Math.max(max, Math.sqrt(maxSquared(sample, bank.bearings[k])))
            vertices++
          }
          moved.copy(sample).applyMatrix4(jointMatrices[k])
          max = Math.max(max, moved.length())
          if (!low && m === rotating[0]) {
            for (const p of sockets) min = Math.min(min, p.distanceToSquared(moved))
          }
          if (v % 71 === 0 || v === position.count - 1) {
            expect.copy(sample)
            m.applyBoneTransform(v, expect)
            assert(moved.distanceTo(expect) < 1e-7, tag + ' drift')
            matrix.fromArray(m.skeleton.boneMatrices, k * 16)
            expect
              .copy(sample)
              .applyMatrix4(m.bindMatrix)
              .applyMatrix4(matrix)
              .applyMatrix4(m.bindMatrixInverse)
            assert(moved.distanceTo(expect) < 0.000002, tag + ' GPU transform at range')
          }
        }
      }
    }
    assert.equal(surfaceOf(root), mount)
    const ratio = (max * factor * h.length * 100) / h.radiusMM
    assert(ratio <= 1.00002, [tag, 'exceeds contact envelope', ratio])
    tipRatio = Math.max(tipRatio, ratio)
    rig.material(group, nearColor)
    assert.equal(rotating[0].material, nearColor)
    rig.set(false)
    rig.animate(1.5 * strokeSeconds)
    close(rig.position(), 0.5)
    rig.set(true)
    rig.animate(1.75 * strokeSeconds)
    close(rig.position(), 0.75)
    rig.animate(2 * strokeSeconds)
    close(rig.position(), 1)
    assert.equal(rig.moving(),industrial)
    rig.set(false, true)
    close(rig.position(), 0)
  }
  rig.dispose()
  bankGap = Math.min(bankGap, Math.sqrt(min))
  console.log(tag, 'pad to wing vertices', Math.sqrt(min).toFixed(4), 'radius', max.toFixed(3))
}
const cycle = radiatorCycle(),
  live = { userData: { setSiege: cycle.set } }
const field = [
  { kind: 'fortify', ship: 'a' },
  { kind: 'core', ship: 'b' },
]
siegeAppearance(live, field, 'a', false)
close(cycle.position(), 1)
siegeAppearance(live, field, 'b', false)
close(cycle.position(), 0)
cycle.animate(1)
siegeAppearance(live, [{ kind: 'fortify', ship: 'b' }], 'b', false)
cycle.animate(3.4)
close(cycle.position(), 0.5)
siegeAppearance(live, field, 'b', true)
close(cycle.position(), 0)
for (const [kind, title] of [
  ['fortify', '会战'],
  ['triage', '分诊'],
  ['core', '工业'],
  ['bridge', '跳桥'],
  ['industryBridge', '工桥'],
  ['cloneLine', '克隆'],
  ['shelter', '应急'],
]) {
  const peer = { id: 'a', kind: 'player' },
    run = { id: 5000, left: 1495 }
  const self = { class: 8, systems: { hull: 8, runs: [run] } }
  const state = { scene: { fields: [{ kind, ship: 'a' }] }, self, products: { articles: [{ role: kind }] } }
  assert.deepEqual(publicMode(state, peer)[0], title)
  assert.equal(publicMode(state, { id: 'b', kind: 'player' }), undefined)
  assert.equal(publicMode(state, { ...peer, docked: true }), undefined)
  assert.equal(publicMode(state, { ...peer, kind: 'trader' }), undefined)
  assert.equal(privateMode(state).label, title + ' 4:59')
  run.repeat = true
  run.left = 1
  assert.equal(privateMode(state).label, title + ' 0:01')
  assert.match(privateMode(state).title, /连续运行/)
  run.cold = true
  assert.equal(privateMode(state), undefined)
  run.cold = false
  self.systems.hull = 20
  assert.equal(privateMode(state), undefined)
  self.systems.hull = 8
  self.docked = true
  assert.equal(privateMode(state), undefined)
  assert.equal(publicMode(state, peer), undefined)
  self.docked = false
  state.scene.fields = []
  assert.equal(publicMode(state, peer), undefined)
}
if (aid) {
  assert.equal(panels,28)
  live.userData.medical = true
  siegeAppearance(live, field, 'a', true)
  close(cycle.position(), 0)
  siegeAppearance(live, [{ kind: 'triage', ship: 'a' }], 'a', false)
  cycle.animate(5)
  cycle.animate(7.4)
  close(cycle.position(), .5)
  siegeAppearance(live, [{ kind: 'triage', ship: 'a' }], 'a', true)
  close(cycle.position(), 1)
  siegeAppearance(live, [], 'b', false)
  close(cycle.position(), 0)
  const data = manifest[shipModel(180)].projectors
  for (const lens of [null, [0,0,0], [0,0,1,NaN], [0,0,1,0]]) {
    const bad = structuredClone(data)
    bad[1].lens = lens
    assert.throws(() => separateVanes([], bad), /aperture/)
  }
}
if (industrial) {
  assert.equal(panels,30)
  const clock=radiatorCycle(true)
  const model={userData:{industrial:true,setSiege:clock.set}}
  siegeAppearance(model,field,'b',false)
  close(clock.position(),1)
  clock.animate(10)
  clock.animate(15)
  close(clock.turn(),5)
  siegeAppearance(model,field,'b',true)
  clock.animate(73)
  assert.equal(clock.moving(),false)
  close(clock.turn(),5)
  siegeAppearance(model,[],'b',false)
  clock.animate(83)
  close(clock.turn(),7.4)
  close(clock.position(),0)
  siegeAppearance(model,field,'b',false)
  clock.animate(123)
  close(clock.turn(),13)
  close(clock.position(),1)
  clock.seek(.25,37,true)
  clock.animate(160)
  close(clock.position(),.25)
  close(clock.turn(),5)
  assert(!clock.moving())
  const data=manifest[shipModel(152)].kilns
  for(const [index,override,message] of [[1,{period:-8},/directions/],[1,{period:17},/journal/],[0,{reactor:1},/reactor/],[2,{inlet:[1,2,3,NaN]},/inlet/],[2,{inlet:null},/inlet/]]){
    const invalid=structuredClone(data)
    Object.assign(invalid[index],override)
    assert.throws(()=>separateVanes([],invalid,true),message)
  }
  const {furnaceTour}=await import('../web/forgecamera.js')
  let prior=furnaceTour(0)
  for(let tick=1;tick<=64*120;tick++){
    const next=furnaceTour(tick/120)
    assert(next.open>=-1e-7 && next.open<=1.0000001)
    close(next.rotation-prior.rotation,(prior.open+next.open)/240)
    prior=next
  }
  close(prior.rotation,32)
  close(prior.open,0)
}
const bad = structuredClone(manifest[shipModel(156)].vanes)
bad[0].axis = [0, 0, 0]
assert.throws(() => separateVanes([], bad), /journal coordinate/)
bad[0].axis = [0, 1, 0]
bad[0].steel[0] = -1
assert.throws(() => separateVanes([{}, {}], bad), /radiator triangles/)
console.log('PASS', { panels, drives, near, far, vertices, pads, bankGap, tipRatio })
