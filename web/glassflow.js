import { Vector3 } from 'three'

// Integral distances on the glass are in metres. The baked canopy has
// coincident vertices at the seals, and either triangle winding can
// occur. Join by position and face each normal away from the left seat.
export function panes(geometry, scale) {
  const eye = new Vector3(-0.435, 1.125, -2.57).multiplyScalar(scale)
  const { index, attributes } = geometry
  const { position } = attributes
  const layout = []
  const edges = new Map()
  let area = 0
  for (let i = 0; i < index.count; i += 3) {
    const v = [0, 1, 2].map((j) =>
      new Vector3().fromBufferAttribute(position, index.getX(i + j)).multiplyScalar(scale),
    )
    const [a, b, c] = v
    const ab = b.clone().sub(a)
    const ac = c.clone().sub(a)
    const normal = new Vector3().crossVectors(ab, ac)
    const twice = normal.length()
    if (twice < 1e-8) continue
    normal.divideScalar(twice)
    const du = new Vector3().crossVectors(ac, normal).divideScalar(twice)
    const dv = new Vector3().crossVectors(normal, ab).divideScalar(twice)
    if (normal.dot(a.clone().sub(eye)) < 0) normal.negate()
    area += twice * 0.5
    const face = { a, ab, ac, normal, du, dv, extent: area, next: [], slip: new Vector3() }
    layout.push(face)
    for (let j = 0; j < 3; j++) {
      const pair = [v[(j + 1) % 3], v[(j + 2) % 3]]
      const id = pair
        .map((p) => p.toArray().join(','))
        .sort()
        .join('/')
      const edge = edges.get(id)
      if (!edge) edges.set(id, { face, j })
      else {
        face.next[j] = edge.face
        edge.face.next[edge.j] = face
      }
    }
  }
  return { layout, area }
}

// Interleaved instance data. Only sliding drops are uploaded each frame.
// Pinned beads keep a constant position on the hull as the pilot turns.
export function glassFlow(geometry, scale) {
  const { layout, area } = panes(geometry, scale)
  const moving = Math.ceil(area * 19)
  const count = moving + Math.ceil(area * 149)
  const data = new Float32Array(count * 12)
  const runners = []
  const row = new Vector3()
  const speed = new Vector3()
  const slide = new Vector3()
  const pos = new Vector3()
  let seed = 479
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function choose() {
    const aim = random() * area
    let k = 0
    while (layout[k].extent < aim) k++
    return layout[k]
  }
  function point(face, p) {
    const a = Math.sqrt(random())
    const b = random() * a
    p.copy(face.a)
      .addScaledVector(face.ab, a - b)
      .addScaledVector(face.ac, b)
  }
  function populate(k, drop) {
    const i = k * 12
    const face = choose()
    point(face, pos)
    pos.toArray(data, i)
    face.normal.toArray(data, i + 4)
    const r = random()
    data[i + 3] = drop ? 0.0053 + 0.0106 * r : 0.0027 + 0.0094 * r * r
    data[i + 7] = random()
    if (drop) {
      drop.face = face
      drop.velocity.set(0, 0, 0).toArray(data, i + 8)
      drop.pos.copy(pos)
      drop.age = 0
      drop.mobile = 0.28 + r * r
      drop.duration = 1.8 + random() * 4
      data[i + 11] = 0
    } else data[i + 11] = -1
  }
  for (let k = 0; k < count; k++) {
    if (k < moving) {
      const run = { pos: new Vector3(), velocity: new Vector3() }
      populate(k, run)
      run.age = run.duration * random()
      runners.push(run)
    } else populate(k)
  }

  // Transport to the adjoining triangle across a shared edge, removing
  // the normal component at each crossing. An open edge drains the drop.
  function carry(drop) {
    for (let step = 0; step < 4; step++) {
      const { a, du, dv, normal, next } = drop.face
      row.subVectors(drop.pos, a)
      const u = row.dot(du)
      const v = row.dot(dv)
      const w = 1 - u - v
      drop.pos.addScaledVector(normal, -row.dot(normal))
      if (Math.min(w, u, v) > -0.000001) return true
      const neighbour = next[w < u && w < v ? 0 : u < v ? 1 : 2]
      if (!neighbour) return false
      // The next streak must lie on the new pane too. Otherwise the
      // old normal component lingers until the next few drag updates.
      const n = neighbour.normal
      drop.velocity.addScaledVector(n, -drop.velocity.dot(n))
      drop.face = neighbour
    }
    return false
  }
  function advance(dt, gravity, wind) {
    // Gravity draws the film down the rake at rest. As speed rises
    // the relative air stream sweeps larger drops back over the roof.
    speed.copy(gravity).multiplyScalar(0.058)
    slide.copy(wind).multiplyScalar(0.085).clampLength(0, 2.5)
    speed.add(slide)
    for (const { normal, slip } of layout) slip.copy(speed).addScaledVector(normal, -speed.dot(normal))
    const rate = 1 - Math.exp(-7 * dt)
    for (let k = 0; k < moving; k++) {
      const drop = runners[k]
      const { velocity, mobile, duration } = drop
      drop.age += dt
      velocity.lerp(slide.copy(drop.face.slip).multiplyScalar(mobile), rate)
      drop.pos.addScaledVector(velocity, dt)
      if (drop.age >= duration || !carry(drop)) {
        populate(k, drop)
        continue
      }
      const i = k * 12
      drop.pos.toArray(data, i)
      drop.face.normal.toArray(data, i + 4)
      velocity.toArray(data, i + 8)
      data[i + 11] = Math.min(1, drop.age * 3, (duration - drop.age) * 3)
    }
  }
  return { data, count, moving, advance }
}
