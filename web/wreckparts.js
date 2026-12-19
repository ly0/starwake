import * as T from 'three'
import { restIndices } from './rotors.js'

// The source ship is calibrated to ten units along X. Two oblique ruptures
// cut straight through the actual shell, so a destroyer keeps its forks and
// a titan keeps its own superstructure. No pilot mesh is edited in place.
const V = (x, y, z) => new T.Vector3(x, y, z)
export function fractures(random) {
  const slope = () => (random() - 0.5) * 0.72
  const tilt = slope()
  return [
    [-1.04 - random() * 1.14, tilt + slope() * 0.74, slope()],
    [0.96 + random() * 1.06, tilt - slope() * 0.83, slope()],
  ]
}

export function generator(key) {
  let n = 50331653
  for (let i = 0; i < key.length; i++) n = Math.imul(n ^ key.charCodeAt(i), 16777619)
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
}

export function sheared(original, part, size, heat, time, planes) {
  const plane = ([x, y, z]) => ({ value: V(x, y, z) })
  // Keep the same fine surface detail, UVs and material lighting as a
  // flying example. Cold seams and hot copper are evaluated in hull space.
  const m = original.clone()
  m.side = T.DoubleSide
  m.metalness = 0.42
  m.roughness = 0.74
  m.customProgramCacheKey = () => original.customProgramCacheKey() + '-break-2'
  m.onBeforeCompile = (shader, renderer) => {
    original.onBeforeCompile(shader, renderer)
    Object.assign(shader.uniforms, {
      swBreakLeft: plane(planes[0]),
      swBreakRight: plane(planes[1]),
      swBreakPlate: { value: part },
      swBreakMetres: { value: size },
      swBreakHeat: heat,
      swBreakTime: time,
    })
    shader.vertexShader =
      'varying vec3 swBreakRest;uniform float swBreakMetres;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n swBreakRest=position*swBreakMetres;',
      )
    shader.fragmentShader =
      `
      varying vec3 swBreakRest;
      uniform float swBreakPlate,swBreakHeat,swBreakTime;uniform vec3 swBreakLeft,swBreakRight;
      float swBreakHash(vec3 p) {
        p=fract(p*.1031);
        p+=dot(p,p.zyx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      ` +
      shader.fragmentShader
        .replace(
          '#include <clipping_planes_fragment>',
          `
      #include <clipping_planes_fragment>
      float swBreakP=swBreakHash(floor(swBreakRest*vec3(9.,19.,9.)));
      float swBreakN=swBreakHash(floor(swBreakRest*39.));
      float swBreakWarp=sin(dot(swBreakRest,vec3(2.7,5.9,6.8)))+.54*sin(dot(swBreakRest,vec3(1.7,14.7,-3.32)));
      float swBreakTear=(swBreakP-.5)*.142+(swBreakN-.5)*.065+.039*sin(26.*swBreakRest.z+7.*swBreakRest.y)+.107*swBreakWarp;
      float swBreakL=dot(swBreakRest,vec3(1.,swBreakLeft.yz))-swBreakLeft.x+swBreakTear;
      float swBreakR=dot(swBreakRest,vec3(1.,swBreakRight.yz))-swBreakRight.x-swBreakTear;
      float swBreakEdge=swBreakPlate<-.5 ? -swBreakL : swBreakPlate>.5 ? swBreakR : min(swBreakL,-swBreakR);
      if(swBreakEdge<.036) discard;
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      float swBreakClean=smoothstep(.07,1.83,swBreakEdge+.21*swBreakP-.23*swBreakWarp);
      float swBreakScorch=1.-smoothstep(.024,.65,swBreakEdge);
      vec3 swBreakMetal=mix(vec3(.34,.39,.46)*dot(outgoingLight,vec3(.21,.7,.09)),outgoingLight,.54);
      float swBreakGlance=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
      outgoingLight=swBreakMetal*mix(.086,.69,swBreakClean)*(.84+.19*swBreakN);
      outgoingLight+=vec3(.06,.117,.145)*swBreakGlance;
      float swBreakCoal=swBreakScorch*(.41+.48*swBreakP+.39*swBreakN);
      float swBreakVein=exp(-abs(swBreakEdge-.042)*26.)+step(.90,swBreakP)*.43*swBreakScorch;
      float swBreakPulse=.77+.093*sin(4.6*swBreakTime+swBreakRest.x*21.)+.089*sin(11.*swBreakTime+swBreakRest.z*17.);
      outgoingLight+=swBreakHeat*swBreakPulse*swBreakCoal*clamp(.69+.54*swBreakWarp,.18,1.18)*(vec3(.64,.053,.005)+vec3(5.9,1.35,.18)*swBreakVein);
      #include <opaque_fragment>`,
        )
  }
  return m
}

// Intersect every triangle of the far mesh with the cut plane once. The
// outermost hit on each spoke bounds the torn bulkheads and interior ribs.
// Retain the original aspect ratio and bridge only small sampling gaps.
export function section(meshes, plane) {
  const hits = [],
    [x, sy, sz] = plane
  const a = V(),
    b = V(),
    c = V()
  const dist = (p) => p.x + sy * p.y + sz * p.z - x
  const cross = (a, da, b, db) => {
    if (da <= 0 === db <= 0) return
    hits.push(a.clone().lerp(b, da / (da - db)))
  }
  for (const o of meshes) {
    const g = o.geometry,
      v = g.attributes.position,
      index = restIndices(g)
    const n = index?.length ?? v.count
    const read = (p, i) => p.fromBufferAttribute(v, index ? index[i] : i).multiply(o.scale)
    for (let i = 0; i + 2 < n; i += 3) {
      read(a, i)
      read(b, i + 1)
      read(c, i + 2)
      const da = dist(a),
        db = dist(b),
        dc = dist(c)
      if (Math.min(da, db, dc) > 0 || Math.max(da, db, dc) < 0) continue
      cross(a, da, b, db)
      cross(b, db, c, dc)
      cross(c, dc, a, da)
    }
  }
  const center = V(x, 0, 0)
  const steps = 48
  if (hits.length) {
    const q = new T.Box3().setFromPoints(hits).getCenter(V())
    center.y = q.y
    center.z = q.z
    center.x = x - sy * q.y - sz * q.z
  }
  const envelope = new Float32Array(steps)
  const scale = steps / (Math.PI * 2)
  for (const q of hits) {
    const u = q.y - center.y,
      v = q.z - center.z,
      j = (Math.round(Math.atan2(v, u) * scale) + steps) % steps
    envelope[j] = Math.max(envelope[j], Math.hypot(u, v))
  }
  const width = Math.max(0.09, ...envelope)
  const samples = []
  for (let i = 0; i < steps; i++) {
    let r = envelope[i]
    if (!r)
      for (let k = 1; k < 6 && !r; k++)
        r = Math.max(envelope[(i + k) % steps], envelope[(i + steps - k) % steps]) * (1 - 0.092 * k)
    if (!r) r = 0.094 * width
    const y = Math.cos(i / scale) * r,
      z = Math.sin(i / scale) * r
    samples.push(V(-y * sy - z * sz, y, z).add(center))
  }
  return { center, samples, width, count: hits.length }
}

const soot = new T.Color(0x17232d),
  gunmetal = new T.Color(0x55616b)
const ember = new T.Color(0xff6819),
  flash = new T.Color(0xffd072)
export function ribs(profile, sign, random) {
  const { center, samples, width } = profile
  const n = samples.length
  const triangles = [],
    lights = [],
    plating = [],
    colors = []
  const dark = new T.Color()
  const R = (a = 0.5) => random() * a
  const pt = (index, ratio, depth = 0) => {
    const q = center.clone().lerp(samples[(index + n) % n], ratio)
    q.x += sign * depth
    return q
  }
  function tri(a, b, c, tint, lit = false) {
    const pos = lit ? lights : triangles,
      rgb = lit ? colors : plating
    for (const p of [a, b, c]) {
      pos.push(p.x, p.y, p.z)
      rgb.push(tint.r, tint.g, tint.b)
    }
  }
  // Triangular broken girders come out of the plating at different angles.
  function brace(a, b, w, lit = false) {
    const span = b.clone().sub(a).normalize()
    const e = V(0, 1, 0)
    if (Math.abs(span.y) > 0.84) e.set(0, 0, 1)
    e.cross(span).normalize().multiplyScalar(w)
    const f = e.clone().cross(span)
    const a0 = a.clone().add(e),
      a1 = a.clone().add(f),
      a2 = a.clone().sub(e)
    const b0 = b.clone().add(e),
      b1 = b.clone().add(f),
      b2 = b.clone().sub(e)
    const tint = lit ? ember.clone().lerp(flash, R(0.72)) : dark.copy(gunmetal).lerp(soot, R())
    tri(a0, b0, b1, tint, lit)
    tri(b1, a1, a0, tint, lit)
    tri(a1, b1, b2, tint, lit)
    tri(b2, a2, a1, tint, lit)
    tri(a0, a2, b2, tint, lit)
    tri(b2, b0, a0, tint, lit)
  }
  const hole = center.clone().add(V(-sign * 0.19, 0, 0))
  const step = Math.min(width, 0.85)
  for (let j = 0; j < n; j++) {
    const a = pt(j, 0.94, -0.017),
      b = pt(j + 1, 0.94, -0.017)
    const c = pt(j, 0.46 + R(0.21), -0.074 + R(0.245))
    const d = pt(j + 1, 0.53, -0.048 + R(0.166))
    tri(hole, a, b, dark.copy(soot).multiplyScalar(0.45 + R(1.1)))
    if (R(1) > 0.47) {
      const tint = dark.copy(gunmetal).lerp(soot, R(0.87))
      tri(a, c, b, tint)
      tri(c, d, b, tint)
    }
    if (j % 2 === 0) brace(pt(j, 0.27, -0.055), pt(j, 0.96, R(0.076)), step * (0.009 + R(0.022)))
    if (R(1) > 0.46) {
      const r = 0.5 + R(0.35)
      const joint = pt(j, r)
      const k = pt(j + 1, r + R(0.12), R(0.235))
      brace(joint, k, step * (0.009 + R(0.02)))
      if (R(1) > 0.27) brace(k, pt(j + 2, r * 0.85, R(0.19)), step * 0.008, true)
    }
    for (const r of [0.31, 0.76]) {
      if (R(1) < 0.76) brace(pt(j, r, 0.017), pt(j + 1, r, 0.017), step * 0.015)
      if (R(1) < 0.63)
        brace(pt(j, r - 0.035, 0.03), pt(j + 1, r - 0.035, 0.03), step * (0.006 + R(0.01)), true)
    }
    if (R(1) < 0.29) {
      const r = 0.37 + R(0.4),
        a = pt(j, r, -0.04),
        b = pt(j + Math.floor(R(11)) - 5, r * 0.53, 0.11 + R(0.26))
      const node = pt(j + 2, r * 0.94, 0.125 + R(0.23))
      const bent = new T.QuadraticBezierCurve3(a, node, b).getPoints(7)
      const lit = R(1) > 0.57
      for (let k = 1; k < bent.length; k++)
        brace(bent[k - 1], bent[k], step * (k === 1 ? 0.015 : 0.007), lit && k > 2)
    }
    if (R(1) < 0.48) {
      const pt1 = pt(j, 0.19 + R(0.17), R(0.09))
      const tip = pt(j + 1, 0.25 + R(0.16), R(0.17))
      tri(hole, pt1, tip, ember.clone().lerp(flash, R(1)), true)
    }
  }
  function surface(arr, rgb, lit) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(arr, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    if (!lit) g.computeVertexNormals()
    const args = { side: T.DoubleSide, vertexColors: true }
    const m = lit
      ? new T.MeshBasicMaterial(args)
      : new T.MeshStandardMaterial({ ...args, roughness: 0.73, metalness: 0.47 })
    return new T.Mesh(g, m)
  }
  return [surface(triangles, plating, false), surface(lights, colors, true)]
}

// Subdivide index lists once on an LOD change, never per frame. Fragments
// within the irregular seam still use the exact cut in sheared(). Its noise
// is bounded by (.142 + .065)/2 + .039 + 1.54*.107 < .308 hull units.
// Keep a small guard band so quantized and floating-point hulls agree.
export function splitShell(mesh, planes) {
  const g = mesh.geometry,
    p = g.attributes.position,
    idx = restIndices(g)
  const n = idx?.length ?? p.count
  const inside = new Uint8Array(p.count)
  const cuts = new Uint8Array(n / 3)
  const sizes = [0, 0, 0]
  const [a, b] = planes
  const size = mesh.scale.x
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * size,
      y = p.getY(i) * size,
      z = p.getZ(i) * size
    const l = x + a[1] * y + a[2] * z - a[0],
      r = x + b[1] * y + b[2] * z - b[0]
    inside[i] = (l <= 0.32 ? 1 : 0) | (r >= -0.32 ? 2 : 0) | (l >= -0.32 ? 4 : 0) | (r <= 0.32 ? 8 : 0)
  }
  for (let i = 0, j = 0; i < n; i += 3, j++) {
    // The middle section can intersect a triangle with no vertex in it.
    // Test both half-spaces independently over all three vertices.
    const mask = idx
      ? inside[idx[i]] | inside[idx[i + 1]] | inside[idx[i + 2]]
      : inside[i] | inside[i + 1] | inside[i + 2]
    cuts[j] = mask
    if (mask & 1) sizes[0] += 3
    if ((mask & 12) === 12) sizes[1] += 3
    if (mask & 2) sizes[2] += 3
  }
  const Type = p.count < 65536 ? Uint16Array : Uint32Array
  const indices = sizes.map((n) => new Type(n))
  for (let k = 0; k < 3; k++) {
    const buffer = indices[k],
      flag = [1, 12, 2][k]
    if (!buffer.length) continue
    for (let j = 0, t = 0; j < cuts.length; j++) {
      if ((cuts[j] & flag) !== flag) continue
      const i = 3 * j
      buffer[t++] = idx ? idx[i] : i
      buffer[t++] = idx ? idx[i + 1] : i + 1
      buffer[t++] = idx ? idx[i + 2] : i + 2
    }
  }
  if (!g.boundingSphere) g.computeBoundingSphere()
  return indices.map((ix) => {
    if (!ix.length) return null
    const view = new T.BufferGeometry()
    for (const [name, value] of Object.entries(g.attributes)) view.setAttribute(name, value)
    view.setIndex(new T.BufferAttribute(ix, 1))
    view.boundingSphere = g.boundingSphere.clone()
    return view
  })
}
export function freeShell(view) {
  // The source hull owns all the vertex buffers. Only the new index
  // and its VAO belong to the wreck and may be disposed by this lease.
  view.attributes = {}
  view.dispose()
}
