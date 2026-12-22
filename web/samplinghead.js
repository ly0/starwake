// Two pivots in the Sandpiper model frame. Crew operate the emitter
// below the pressure hull. The fore and aft skids stay clear of its arc.
import * as T from 'three'

const bronze = 0xd77a29,
  cream = 0xd2d5ce,
  steel = 0x606f7e,
  black = 0x182333
const seal = 0x09111c,
  brushed = 0x9babb8,
  white = 0xf8fcff
const tau = Math.PI * 2
const axis = [new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0), new T.Vector3(0, 0, -1)]
const turn = axis.map((q) => new T.Quaternion().setFromUnitVectors(axis[1], q))

// A batch shares a joint and one finish. Pack machined rings, thumb
// screws and flanges into that joint instead of allocating a mesh per bolt.
function assembly(name, parent, material, draw) {
  const xyz = [],
    normals = [],
    pigment = [],
    faces = []
  const tint = new T.Color(),
    pt = new T.Vector3()
  function add(g, color, x, y, z, q) {
    const offset = xyz.length / 3
    tint.setHex(color)
    const p = g.attributes.position,
      n = g.attributes.normal
    for (let i = 0; i < p.count; i++) {
      pt.fromBufferAttribute(p, i).applyQuaternion(q)
      xyz.push(pt.x + x, pt.y + y, pt.z + z)
      pt.fromBufferAttribute(n, i).applyQuaternion(q)
      normals.push(pt.x, pt.y, pt.z)
      pigment.push(tint.r, tint.g, tint.b)
    }
    for (const i of g.index.array) faces.push(i + offset)
    g.dispose()
  }
  // The profile runs from the hub's root to the lip, in the direction
  // of the axis. Hard changes in bevel retain separate vertex normals.
  function lathe(dir, x, y, z, profile, steps = 32) {
    let a = profile[0]
    for (let j = 1; j < profile.length; j++) {
      const b = profile[j],
        offset = xyz.length / 3
      tint.setHex(b[2])
      const dh = b[0] - a[0],
        dr = b[1] - a[1]
      for (let i = 0; i < steps; i++) {
        const t = (tau * i) / steps,
          u = Math.cos(t),
          v = Math.sin(t)
        for (const [h, r] of [a, b]) {
          pt.set(u * r, h, v * r).applyQuaternion(turn[dir])
          xyz.push(pt.x + x, pt.y + y, pt.z + z)
          pt.set(u * dh, -dr, v * dh)
            .normalize()
            .applyQuaternion(turn[dir])
          normals.push(pt.x, pt.y, pt.z)
          pigment.push(tint.r, tint.g, tint.b)
        }
        const k = offset + i * 2,
          l = offset + ((i + 1) % steps) * 2
        if (a[1] > 0) faces.push(k, k + 1, l)
        if (b[1] > 0) faces.push(l, k + 1, l + 1)
      }
      a = b
    }
  }
  function pin(dir, x, y, z, r, len, color, n = 10) {
    add(new T.CylinderGeometry(r, r * 1.026, len, n), color, x, y, z, turn[dir])
  }
  draw(lathe, pin)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(pigment, 3))
  g.setIndex(faces)
  const mesh = new T.Mesh(g, material)
  mesh.name = name
  mesh.castShadow = mesh.receiveShadow = !!material.isMeshStandardMaterial
  parent.add(mesh)
  return mesh
}

export function samplingHead(node) {
  const mount = new T.Group(),
    az = new T.Group(),
    pitch = new T.Group()
  const frame = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.61, roughness: 0.354 })
  const optic = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.74,
    roughness: 0.149,
    emissive: 0x021322,
  })
  const glow = new T.MeshBasicMaterial({ vertexColors: true, transparent: false })
  mount.name = 'Survey mount'
  mount.position.set(0, -1.375, -2.28)
  node.add(mount)
  mount.add(az)
  az.add(pitch)
  const parts = [
    assembly('Strain collar', mount, frame, (lathe, pin) => {
      lathe(
        1,
        0,
        0,
        0,
        [
          [0.29, 0],
          [0.29, 0.285, seal],
          [0.309, 0.333, steel],
          [0.339, 0.333, black],
          [0.345, 0.357, brushed],
          [0.365, 0.357, bronze],
          [0.374, 0.377, bronze],
          [0.435, 0.377, cream],
          [0.451, 0.42, steel],
          [0.487, 0.441, black],
          [0.59, 0.441, steel],
          [0.67, 0.363, black],
        ],
        48,
      )
      for (let i = 0; i < 18; i++) {
        const t = (tau * (i + 0.5)) / 18
        pin(1, 0.39 * Math.cos(t), 0.456, 0.39 * Math.sin(t), 0.013, 0.027, brushed, 6)
      }
    }),
    assembly('Azimuth fork', az, frame, (lathe, pin) => {
      lathe(
        1,
        0,
        0,
        0,
        [
          [0.212, 0],
          [0.212, 0.229, seal],
          [0.246, 0.309, steel],
          [0.263, 0.321, cream],
          [0.282, 0.321, black],
          [0.289, 0.312, brushed],
          [0.302, 0.311, black],
        ],
        40,
      )
      for (const side of [-1, 1]) {
        const x = side * 0.286
        for (const z of [-0.048, 0.048]) pin(1, x, 0.151, z, 0.059, 0.292, cream, 8)
        pin(0, x, 0, 0, 0.132, 0.133, black, 28)
        pin(0, side * 0.358, 0, 0, 0.118, 0.016, brushed, 28)
        pin(0, side * 0.37, 0, 0, 0.099, 0.022, bronze, 28)
        pin(0, side * 0.383, 0, 0, 0.077, 0.011, steel, 22)
        pin(0, side * 0.392, 0, 0, 0.045, 0.016, black, 8)
        for (let j = 0; j < 6; j++)
          pin(
            0,
            side * 0.389,
            0.067 * Math.sin((j * tau) / 6),
            0.067 * Math.cos((j * tau) / 6),
            0.008,
            0.013,
            white,
            6,
          )
      }
    }),
    assembly('Elevation bearing', pitch, frame, (lathe, pin) => {
      lathe(
        2,
        0,
        0,
        0,
        [
          [-0.228, 0],
          [-0.21, 0.102, black],
          [-0.157, 0.175, steel],
          [-0.093, 0.226, cream],
          [-0.06, 0.24, cream],
          [0.027, 0.24, cream],
          [0.044, 0.238, black],
          [0.052, 0.24, steel],
          [0.128, 0.225, cream],
          [0.171, 0.208, bronze],
          [0.182, 0.19, brushed],
          [0.191, 0.19, seal],
          [0.192, 0.134, black],
          [0.21, 0.127, seal],
          [0.235, 0.137, black],
          [0.25, 0.135, brushed],
          [0.254, 0.123, steel],
          [0.231, 0.114, black],
          [0.223, 0.108, seal],
        ],
        40,
      )
      pin(0, 0, 0, 0, 0.065, 0.57, steel, 24)
      for (let i = 0; i < 16; i++) {
        const t = (tau * i) / 16
        pin(2, 0.161 * Math.cos(t), 0.161 * Math.sin(t), -0.196, 0.012, 0.012, i % 4 ? steel : bronze, 6)
      }
      for (const s of [-1, 1]) {
        pin(2, s * 0.152, 0, -0.189, 0.032, 0.064, black, 20)
        pin(2, s * 0.152, 0, -0.222, 0.027, 0.011, brushed, 20)
        pin(2, s * 0.152, 0, -0.228, 0.022, 0.013, seal, 20)
      }
    }),
    assembly('Rangefinder glass', pitch, optic, (lathe) => {
      lathe(
        2,
        0,
        0,
        0,
        [
          [0.221, 0.113],
          [0.235, 0.095, 0x265766],
          [0.243, 0.072, 0x289cba],
          [0.249, 0.051, 0x236586],
          [0.252, 0.019, 0x104578],
          [0.253, 0, 0x0a1632],
        ],
        48,
      )
    }),
    assembly('Survey illuminators', pitch, glow, (lathe, pin) => {
      for (const s of [-1, 1]) pin(2, s * 0.152, 0, -0.235, 0.017, 0.005, 0x86efff, 20)
      lathe(
        2,
        0,
        0,
        0,
        [
          [0.253, 0.116],
          [0.254, 0.121, 0x9cf7ef],
        ],
        48,
      )
      for (const s of [-1, 1]) pin(2, s * 0.041, 0.06, -0.25, 0.004, 0.004, white, 8)
    }),
  ]
  const q = new T.Quaternion(),
    local = new T.Vector3(),
    inverse = new T.Quaternion()
  const origin = new T.Vector3(),
    direction = new T.Vector3(),
    left = new T.Vector3(),
    right = new T.Vector3()
  function aim(point, active, dt, snap) {
    origin.copy(mount.position).multiply(node.scale).applyQuaternion(node.quaternion).add(node.position)
    local.set(0, -0.54, -1)
    if (point) local.copy(point).sub(origin).applyQuaternion(inverse.copy(node.quaternion).invert())
    const angle = Math.atan2(-local.x, -local.z)
    const delta = Math.atan2(Math.sin(angle - az.rotation.y), Math.cos(angle - az.rotation.y))
    const amount = snap || active ? 1 : 1 - Math.exp(-Math.max(0, dt) * 7.5)
    az.rotation.y += delta * amount
    const slope = Math.atan2(local.y, Math.hypot(local.x, local.z))
    pitch.rotation.x += (Math.min(0.53, slope) - pitch.rotation.x) * amount
    q.copy(node.quaternion).multiply(az.quaternion).multiply(pitch.quaternion)
    direction.set(0, 0, -1).applyQuaternion(q)
    left.set(-0.152, 0, -0.239).multiply(node.scale).applyQuaternion(q).add(origin)
    right.set(0.152, 0, -0.239).multiply(node.scale).applyQuaternion(q).add(origin)
    glow.color.setScalar(active ? 2.35 : 0.63)
  }
  return {
    origin,
    direction,
    left,
    right,
    mount,
    az,
    pitch,
    aim,
    dispose() {
      mount.removeFromParent()
      for (const part of parts) part.geometry.dispose()
      for (const m of [frame, optic, glow]) m.dispose()
    },
  }
}
