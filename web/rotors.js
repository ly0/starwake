// Moving machinery occupies the tail of each index buffer. All ships
// in a fleet share one set of compact buffers. A separate actor keeps
// only transforms, so following a remote ship cannot turn the local one.
import * as T from 'three'

const TAU = 2 * Math.PI
// Wreck cutting uses a full static index. Keep it out of userData, which
// Three serializes when a viewport clones or exports its working scene.
const uncut = new WeakMap()
export function restIndices(geometry) {
  return uncut.get(geometry) ?? geometry.index?.array
}
const quiet = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')

// Preserve a complete index for wrecks and survey tools even when
// a second independent mechanism is cut from the same hull.
export function cutTail(source, first) {
  if (!uncut.has(source)) uncut.set(source, source.index.array)
  source.setIndex(new T.BufferAttribute(source.index.array.subarray(0, first), 1))
}
export function submesh(source, start, count, pivot) {
  const indices = source.index.array.subarray(start, start + count)
  // Keep vertices in first-use order. The zero sentinel avoids a Map
  // entry and repeated iterator allocations per index on large rotors.
  const vertices = source.attributes.position.count
  const ids = new Uint32Array(vertices)
  const original = new Uint32Array(Math.min(vertices, indices.length))
  const remap = new Uint32Array(indices.length)
  let size = 0
  for (let k = 0; k < indices.length; k++) {
    const i = indices[k]
    if (i >= vertices) throw Error('Invalid part vertex')
    if (!ids[i]) {
      original[size] = i
      ids[i] = ++size
    }
    remap[k] = ids[i] - 1
  }
  const mesh = new T.BufferGeometry()
  for (const [name, attribute] of Object.entries(source.attributes)) {
    const { array, itemSize, normalized } = attribute
    const local = new array.constructor(size * itemSize)
    for (let j = 0; j < size; j++) {
      const i = original[j]
      for (let k = 0; k < itemSize; k++) local[j * itemSize + k] = array[i * itemSize + k]
    }
    mesh.setAttribute(name, new T.BufferAttribute(local, itemSize, normalized))
  }
  mesh.setIndex(new T.BufferAttribute(remap, 1))
  mesh.translate(-pivot.x, -pivot.y, -pivot.z)
  mesh.computeBoundingSphere()
  return mesh
}

export function separateRotors(layers, specs) {
  if (!specs?.length) return null
  const vector = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)
  const groups = specs.map((spec) => {
    if (!vector(spec.axis) || !vector(spec.pivot)) throw Error('Invalid rotor axis or pivot')
    const axis = new T.Vector3(...spec.axis)
    const pivot = new T.Vector3(...spec.pivot)
    if (
      !Number.isFinite(pivot.length()) ||
      !Number.isFinite(spec.period) ||
      Math.abs(spec.period) < 1 ||
      !(Math.abs(axis.length() - 1) < 0.001)
    )
      throw Error('Invalid rotor dimensions')
    return { name: spec.name, pivot, axis: axis.normalize(), period: spec.period }
  })
  // Verify both layers before changing either. A partial asset can be
  // rejected and reloaded without leaving a static body missing faces.
  const plan = ['steel', 'light'].map((key, i) => {
    const source = layers[i]
    if (specs.some((spec) => !Array.isArray(spec[key]) || spec[key].length !== 2))
      throw Error('Invalid rotor draw range')
    const ranges = specs
      .map((r, j) => ({ part: groups[j], range: r[key] }))
      .sort((a, b) => a.range[0] - b.range[0])
    const cut = ranges[0].range[0]
    let cursor = cut
    for (const {
      range: [start, count],
    } of ranges) {
      if (
        !Number.isInteger(start) ||
        !Number.isInteger(count) ||
        count < 3 ||
        cut < 3 ||
        cut % 3 ||
        count % 3 ||
        start !== cursor ||
        start + count > source.index.count
      )
        throw Error('Invalid rotor draw range')
      cursor += count
    }
    if (cursor !== source.index.count) throw Error('Missing rotor draw range')
    return { ranges, source, cut, key }
  })
  for (const { ranges, source, cut, key } of plan) {
    for (const {
      part,
      range: [start, count],
    } of ranges)
      part[key] = submesh(source, start, count, part.pivot)
    cutTail(source, cut)
  }
  return groups
}

export function attachRotors(root, groups, metal, glow, scale) {
  const drives = groups.map(({ name, pivot, axis, period, steel, light }) => {
    const frame = new T.Group()
    frame.name = name
    frame.position.copy(pivot).multiplyScalar(scale)
    frame.scale.setScalar(scale)
    const skin = new T.Mesh(steel, metal)
    skin.userData.moving = true
    frame.add(skin, new T.Mesh(light, glow))
    root.add(frame)
    return { frame, skin, axis, period }
  })
  return {
    setMetal(next) {
      for (const arm of drives) arm.skin.material = next
    },
    animate(seconds) {
      if (quiet?.matches || !Number.isFinite(seconds)) return
      for (const { frame, axis, period } of drives) {
        frame.quaternion.setFromAxisAngle(axis, (TAU * (seconds % period)) / period)
      }
    },
  }
}
