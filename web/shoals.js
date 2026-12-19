// Broken landmarks in the shallow sea. One coordinate frame per grid in
// server kilometres, shared by all observers. These backs and fragments are
// scenery. The beacon, cargo, guardians and collected objects are separate.
import * as T from 'three'
import { tideCasting, ruinMetal } from './portcast.js'
import { reachMix } from './reach.js'
const style = [
  null,
  [2.051, -0.568, 0.091, -0.32, 0xffa96a],
  [2.56, -1.16, 0.19, 0.73, 0xffd07c],
  [2.712, -1.47, -0.18, -0.63, 0xffb76f],
  [2.391, -0.774, 0.05, 0.63, 0x84c2ff],
  [2.25, -1.13, 0.41, 0.16, 0x70ffcd],
  [2.77, -1.21, 0.06, 0.47, 0x69d7ff],
  [1.977, -0.91, 0.124, -0.53, 0x97d7ff],
  [1.887, -1.1, 0.108, -0.63, 0xffac6d],
  [1.962, -0.602, -0.354, 0.68, 0xe2a9ff],
]
function girder() {
  const profile = new T.Shape()
  profile.moveTo(-0.5, -0.44)
  for (const q of [
    [0.243, -0.44],
    [0.39, -0.159],
    [0.5, -0.36],
    [0.35, 0.37],
    [0.14, 0.43],
    [0.094, 0.19],
    [-0.27, 0.19],
    [-0.25, 0.43],
    [-0.5, 0.43],
    [-0.5, 0.24],
    [-0.444, 0.14],
  ])
    profile.lineTo(...q)
  profile.closePath()
  const raw = new T.ExtrudeGeometry(profile, { depth: 0.92, bevelEnabled: false })
  raw.translate(0, 0, -0.46)
  const p = raw.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i),
      z = p.getZ(i)
    p.setXYZ(i, p.getX(i) + z * 0.31, y * 0.73 + z * z * 0.36, z * (y + 0.83))
  }
  raw.computeVertexNormals()
  return raw
}
const rib = girder(),
  stone = new T.DodecahedronGeometry(0.66, 0)
const wreck = new T.MeshStandardMaterial({
  color: 0xffffff,
  emissive: 0x06101c,
  roughness: 0.56,
  metalness: 0.61,
  flatShading: true,
})
const oxide = [0x4d6073, 0x9e835d, 0x798a9a, 0x8b9ba0, 0x55514c, 0x2c3b47]
const spark = new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
function remains(model, k, seed, hue) {
  // Place contiguous trusses in discontinuous belts. Keep the centre clear.
  const compact = k === 7 || k === 8
  let cursor = 0
  const random = () => reachMix(++cursor, seed) / 4294967296
  const die = new T.Object3D()
  const pieces = [],
    lamps = [],
    rocks = []
  for (let j = 0; j < 42; j++) {
    const a = random() * Math.PI * 2,
      r = 1.54 + random() ** 2 * 5.98
    const x = r * Math.cos(a),
      y = r * Math.sin(a),
      z = (random() - 0.54) * (0.66 + r * 0.431)
    const size = 0.013 + 0.107 * random() ** 3
    const n = Math.floor(random() * 11) + 7
    for (let i = 0; i < n; i++) {
      const big = i === 0
      const h = big ? size : size * (0.022 + random() ** 3 * 0.41)
      const bias = (i / n - 0.33) * size
      die.position.set(
        x + (random() - 0.5) * size * 0.61 - 5 * bias * Math.sin(a),
        y + (random() - 0.5) * size * 0.87 + 5 * bias * Math.cos(a),
        z + (random() - 0.5) * size * 2,
      )
      die.rotation.set(random() * 5, random() * 4, a + random() * 1.2)
      die.scale.set(h * (big ? 2.1 : 0.68), h * (0.15 + random() * 0.37), h * (0.28 + random() * 0.93))
      die.updateMatrix()
      const here = compact || random() < 0.26 ? rocks : pieces
      here.push([die.matrix.clone(), new T.Color(oxide[Math.floor(random() * oxide.length)])])
      if (!big || here === rocks) continue
      die.position.y += h * 0.065
      die.scale.set(2.13 * h, 0.021 * h, 0.034 * h)
      die.updateMatrix()
      lamps.push([die.matrix.clone(), hue.clone().multiplyScalar(1.64)])
    }
  }
  const detail = new T.Group()
  for (const [casts, form, mat] of [
    [pieces, rib, wreck],
    [rocks, stone, wreck],
    [lamps, rib, spark],
  ]) {
    if (!casts.length) continue
    const f = new T.InstancedMesh(form, mat, casts.length)
    casts.forEach(([mx, c], i) => {
      f.setMatrixAt(i, mx)
      f.setColorAt(i, c)
    })
    f.computeBoundingSphere()
    detail.add(f)
  }
  model.add(detail)
  return detail
}
export function shoals(scene, canvas) {
  let link,
    root,
    model,
    detail,
    tint,
    slot = 0,
    grid = -1,
    star = -1,
    time,
    stable
  function clear() {
    if (!root) return
    link.dispose()
    for (const group of detail.children) group.dispose()
    scene.remove(root)
    delete canvas.dataset.enclave
    root = link = model = detail = tint = undefined
    stable = slot = 0
  }
  return (s, t, id, orbit, hide, still, low) => {
    const k = s.scene?.reef || 0
    if (root && (k !== slot || grid !== orbit || star !== id)) clear()
    if (!style[k]) return
    if (!root) {
      slot = k
      grid = orbit
      star = id
      time = t
      const [scale, x, y, z, color] = style[k]
      root = new T.Group()
      root.name = 'shoal-' + k
      root.scale.setScalar(scale)
      root.rotation.set(x, y, z, 'YXZ')
      model = new T.Group()
      root.add(model)
      tint = new T.Color(color)
      detail = remains(root, k, reachMix(id, orbit), tint)
      link = tideCasting(7605 + k, model, new T.Group(), tint, ruinMetal)
      scene.add(root)
    }
    root.visible = !hide
    detail.visible = !low
    if (!hide) {
      if (!still) time = t
      link.frame(time, tint)
      if (!stable && model.userData.archive) {
        stable = model.userData.archive
        canvas.dataset.enclave = stable
      }
    }
  }
}
