// ST-series ore collectors. All dimensions below use ten units per hull.
// A slewing trunnion carries the induction collar and its coaxial aperture.
import * as T from 'three'
import { plates } from './collectorplates.js'
import { jaw } from './dredge.js'

const aperture = 0.293
const elevation = 0.204
const forward = new T.Vector3(1, 0, 0)

function hardware() {
  const plinth = [],
    head = [],
    light = []
  const piece = (list, shape, tint, x, y, z, roll = 0) => {
    shape.rotateX(roll)
    shape.translate(x, y, z)
    list.push({ shape, tint })
  }
  const steel = 0x929da6,
    basalt = 0x262932,
    copper = 0xd58442,
    ceramic = 0xe0e3de,
    glass = 0x8befff
  const box = (list, tint, a, b, c, x, y, z, roll) =>
    piece(list, new T.BoxGeometry(a, b, c), tint, x, y, z, roll)
  const drum = (list, tint, r0, r1, length, x, across = true) => {
    const g = new T.CylinderGeometry(r0, r1, length, 16, 1)
    if (across) g.rotateZ(-Math.PI / 2)
    piece(list, g, tint, across ? x : 0, across ? 0 : x, 0)
  }
  drum(plinth, basalt, 0.154, 0.171, 0.077, 0.012, false)
  drum(plinth, steel, 0.151, 0.154, 0.029, 0.058, false)
  drum(plinth, copper, 0.137, 0.137, 0.018, 0.08, false)
  drum(plinth, basalt, 0.091, 0.118, 0.097, 0.129, false)
  piece(plinth, new T.SphereGeometry(0.089, 16, 10), steel, 0, elevation, 0)
  for (const sign of [-1, 1]) {
    box(plinth, ceramic, 0.23, 0.052, 0.064, 0, 0.061, sign * 0.112)
    box(plinth, basalt, 0.121, 0.018, 0.055, 0.023, 0.09, sign * 0.112)
    box(head, basalt, 0.24, 0.134, 0.056, -0.057, 0, sign * 0.094)
    box(head, steel, 0.135, 0.082, 0.023, -0.038, 0, sign * 0.124)
    box(head, copper, 0.023, 0.084, 0.026, -0.061, 0, sign * 0.124)
    box(light, glass, 0.034, 0.024, 0.023, -0.01, 0, sign * 0.126)
  }
  drum(head, basalt, 0.101, 0.055, 0.146, -0.116)
  drum(head, steel, 0.104, 0.104, 0.102, -0.015)
  drum(head, basalt, 0.089, 0.095, 0.153, 0.098)
  drum(head, copper, 0.101, 0.101, 0.024, 0.059)
  drum(head, copper, 0.101, 0.101, 0.016, 0.103)
  drum(head, steel, 0.108, 0.099, 0.051, 0.154)
  drum(light, glass, 0.098, 0.098, 0.018, 0.187)
  drum(head, basalt, 0.108, 0.108, 0.044, 0.214)
  drum(head, ceramic, 0.125, 0.104, 0.033, 0.248)
  drum(head, copper, 0.12, 0.125, 0.01, 0.269)
  drum(head, basalt, 0.103, 0.107, 0.019, 0.282)
  drum(light, 0xbdfaff, 0.065, 0.07, 0.009, aperture - 0.004)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    box(
      head,
      i % 2 ? steel : ceramic,
      0.132,
      0.023,
      0.031,
      0.111,
      0.105 * Math.cos(a),
      0.105 * Math.sin(a),
      a,
    )
    box(light, glass, 0.03, 0.016, 0.02, 0.224, 0.108 * Math.cos(a), 0.108 * Math.sin(a), a)
  }
  const assemble = (parts) => {
    const position = [],
      normal = [],
      color = []
    const q = new T.Color()
    for (const { shape, tint } of parts) {
      const { attributes, index } = shape
      q.setHex(tint)
      for (let i = 0; i < index.count; i++) {
        const k = index.getX(i)
        const n = attributes.normal,
          p = attributes.position
        position.push(p.getX(k), p.getY(k), p.getZ(k))
        normal.push(n.getX(k), n.getY(k), n.getZ(k))
        color.push(q.r, q.g, q.b)
      }
      shape.dispose()
    }
    const g = new T.BufferGeometry()
    for (const [name, a] of Object.entries({ position, normal, color }))
      g.setAttribute(name, new T.Float32BufferAttribute(a, 3))
    return g
  }
  return [plinth, head, light].map(assemble)
}

let geometry
export function collectors(scene, slots) {
  const iron = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.48, roughness: 0.49 })
  const lens = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  if (!geometry) geometry = hardware()
  const meshes = geometry.map((g, i) => {
    const part = new T.InstancedMesh(g, i === 2 ? lens : iron, slots)
    part.frustumCulled = false
    part.instanceMatrix.setUsage(T.DynamicDrawUsage)
    part.visible = false
    scene.add(part)
    return part
  })
  const [base, body, lamp] = meshes
  const pos = new T.Vector3(),
    size = new T.Vector3(),
    axis = new T.Vector3()
  const matrix = new T.Matrix4(),
    tilt = new T.Quaternion(),
    inv = new T.Quaternion()
  let count = 0
  return {
    begin() {
      count = 0
    },
    // Return the emitter in world coordinates. The industrial tender has
    // its own integral bowls, which use a one-unit frame instead.
    mount(out, frame, model, local, sign, aim, detailed) {
      if (model === 16)
        return jaw(out, sign)
          .multiplyScalar(frame.scale.x)
          .applyQuaternion(frame.quaternion)
          .add(frame.position)
      const L = frame.scale.x * (local ? 1 : 0.1)
      const plate = plates[model][sign > 0 ? 0 : 1]
      pos.fromArray(plate).multiplyScalar(L).applyQuaternion(frame.quaternion).add(frame.position)
      size.setScalar(L)
      if (detailed) base.setMatrixAt(count, matrix.compose(pos, frame.quaternion, size))
      pos.add(axis.set(0, elevation * L, 0).applyQuaternion(frame.quaternion))
      axis.subVectors(aim, pos).normalize()
      tilt.setFromUnitVectors(forward, axis.applyQuaternion(inv.copy(frame.quaternion).invert()))
      tilt.premultiply(frame.quaternion)
      if (detailed) {
        matrix.compose(pos, tilt, size)
        body.setMatrixAt(count, matrix)
        lamp.setMatrixAt(count, matrix)
        count++
      }
      return out
        .copy(forward)
        .applyQuaternion(tilt)
        .multiplyScalar(aperture * L)
        .add(pos)
    },
    end() {
      for (const m of meshes) {
        m.visible = count > 0
        m.count = count
        if (count) m.instanceMatrix.needsUpdate = true
      }
    },
  }
}
