// Quantised bind geometry. Wings, patagia and highlights all follow
// the same skin weights, including when drawing the sun shadow.
import * as T from 'three'
import { modelRequest } from './modelrequest.js'

export function faunaMesh(buffer, name) {
  const data = new DataView(buffer)
  const miss = () => {
    throw Error('生态样本损坏 · ' + name)
  }
  if (buffer.byteLength < 28 || new TextDecoder().decode(new Uint8Array(buffer, 0, 8)) !== 'SWFAUN01') miss()
  const n = data.getUint32(8, true),
    faces = data.getUint32(12, true),
    count = data.getUint32(16, true)
  if (
    n < 100 ||
    n > 65535 ||
    faces < 32 ||
    faces > 2 * n ||
    count % 4 ||
    count > 180000 ||
    buffer.byteLength < 20 + count + 32 * n + 6 * faces
  )
    miss()
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, count)))
  const triple = (v) => v?.length === 3 && v.every(Number.isFinite)
  const { joints, lo, span } = meta
  if (
    meta.name !== name ||
    !triple(lo) ||
    !triple(span) ||
    span.some((v) => v <= 0 || v > 100) ||
    faces !== 2 * n - 4 * meta.shells ||
    !joints?.length ||
    joints.length > 255
  )
    miss()
  if (
    !Array.isArray(meta.facets) ||
    meta.facets.length !== 2 ||
    meta.facets.some((v) => !Number.isInteger(v) || v <= 0 || v > faces) ||
    buffer.byteLength !== 20 + count + 32 * n + 6 * (faces + meta.facets[0] + meta.facets[1])
  )
    miss()
  const names = new Set()
  for (const [i, [bone, parent, where]] of joints.entries()) {
    if (
      !triple(where) ||
      typeof bone !== 'string' ||
      names.has(bone) ||
      (i === 0 ? parent !== null : !Number.isInteger(parent) || parent < 0 || parent >= i)
    )
      miss()
    names.add(bone)
  }
  const geometry = new T.BufferGeometry()
  const pos = new Float32Array(3 * n)
  const normal = new Int16Array(3 * n)
  const weights = new Uint8Array(4 * n),
    index = new Uint8Array(4 * n)
  const colors = new Uint8Array(3 * n),
    traits = new Uint8Array(4 * n)
  const field = new Uint16Array(2 * n)
  for (let i = 0, k = 20 + count; i < n; i++, k += 32) {
    for (let a = 0; a < 3; a++) {
      pos[3 * i + a] = lo[a] + (span[a] * data.getUint16(k + 2 * a, true)) / 65535
      normal[3 * i + a] = data.getInt16(k + 6 + 2 * a, true)
      colors[3 * i + a] = data.getUint8(k + 20 + a)
    }
    let total = 0
    for (let a = 0; a < 4; a++) {
      const bone = data.getUint8(k + 12 + a)
      if (bone >= joints.length) miss()
      index[4 * i + a] = bone
      total += weights[4 * i + a] = data.getUint8(k + 16 + a)
      traits[4 * i + a] = data.getUint8(k + 23 + a)
    }
    if (total !== 255) miss()
    field[i * 2] = data.getUint16(k + 28, true)
    field[i * 2 + 1] = data.getUint16(k + 30, true)
  }
  const tri = new Uint16Array(buffer, 20 + count + 32 * n, faces * 3)
  if (tri.some((i) => i >= n)) miss()
  for (const [k, v, size, normalized] of [
    ['position', pos, 3, false],
    ['normal', normal, 3, true],
    ['skinIndex', index, 4, false],
    ['skinWeight', weights, 4, true],
    ['pigment', colors, 3, true],
    ['traits', traits, 4, true],
    ['mantle', field, 2, true],
  ])
    geometry.setAttribute(k, new T.BufferAttribute(v, size, normalized))
  geometry.setIndex(new T.BufferAttribute(tri, 1))
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  let at = 20 + count + 32 * n + 6 * faces
  const levels = meta.facets.map((f) => {
    const lod = new T.BufferGeometry()
    for (const [k, v] of Object.entries(geometry.attributes)) lod.setAttribute(k, v)
    const tri = new Uint16Array(buffer, at, 3 * f)
    if (tri.some((i) => i >= n)) miss()
    lod.setIndex(new T.BufferAttribute(tri, 1))
    lod.boundingSphere = geometry.boundingSphere
    lod.boundingBox = geometry.boundingBox
    at += 6 * f
    return lod
  })
  levels.unshift(geometry)
  return { geometry, levels, joints }
}

export function articulate({ geometry, joints }, material, small) {
  const rig = new T.SkinnedMesh(geometry, material)
  const bones = Object.create(null),
    chain = []
  for (const [key, parent, p] of joints) {
    const joint = new T.Bone()
    joint.name = key
    joint.position.fromArray(p)
    if (parent != null) {
      joint.position.sub(new T.Vector3().fromArray(joints[parent][2]))
      chain[parent].add(joint)
    } else rig.add(joint)
    bones[key] = joint
    chain.push(joint)
  }
  rig.bind(new T.Skeleton(chain))
  rig.frustumCulled = false
  rig.castShadow = rig.receiveShadow = true
  rig.scale.setScalar(small ? 0.59 : 1)
  const dispose = () => {
    rig.skeleton.dispose()
    material.dispose()
  }
  return { rig, bones, dispose }
}

export function specimenModel(name, url) {
  let asset
  return () =>
    (asset ??= modelRequest(url, async (r) => faunaMesh(await r.arrayBuffer(), name)).catch((e) => {
      asset = null
      throw e
    }))
}

export function detailSwitch({ rig }, model, small, near, out, far, end) {
  let level = 2
  return (range) => {
    const d = range / (small ? 0.59 : 1)
    level = d < (level === 0 ? out : near) ? 0 : d < (level <= 1 ? end : far) ? 1 : 2
    rig.geometry = model.levels[level]
    return level
  }
}
