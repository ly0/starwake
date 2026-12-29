import * as T from 'three'
import { generator } from './wreckparts.js'
import { salvagedPanels } from './hulls.js'

// Ordinary salvage lots have a position and a grade but no hull key.
// Keep a small shared set of split propulsion sections for those lots.
// A pilot's own wreck and named operation wrecks have separate models.
const cache = new Map()
const tau = 2 * Math.PI
const point = (x, r, a) => new T.Vector3(x, Math.cos(a) * r, Math.sin(a) * r)
const carbon = 0x19212b,
  cobalt = 0x3e5366,
  steel = 0x778997,
  ash = 0xb7c0c1,
  rust = 0x865039
const crust = 0x45251e,
  copper = 0xbe6b2b

// Colour a few hairline fractures in hull space so the burn marks stay
// attached to the rotating metal. The surviving engine has no drive glow.
function annealed(heat) {
  const m = salvagedPanels()
  const compile = m.onBeforeCompile
  const key = m.customProgramCacheKey()
  m.customProgramCacheKey = () => key + '-slag'
  m.side = T.DoubleSide
  m.roughness = 0.74
  m.metalness = 0.39
  m.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    shader.uniforms.swSalvageHeat = heat
    const slot = 'varying vec4 swShard;\n'
    shader.vertexShader =
      slot +
      'attribute float fracture;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n swShard=vec4(position,fracture);',
      )
    shader.fragmentShader =
      slot +
      `
      uniform float swSalvageHeat;
      float swAsh(vec3 p) {
        p=fract(p*.1031);
        p+=dot(p,p.zyx+33.33);
        return fract((p.x+p.y)*p.z);
      }
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec3 torn=swShard.xyz;
        float footprint=length(fwidth(torn));
        float pitting=mix(swAsh(floor(torn*vec3(19.,58.,27.))),.46,smoothstep(.012,.048,footprint));
        float flecks=mix(swAsh(floor(torn*126.)),.5,smoothstep(.002,.016,footprint));
        float vein=sin(8.*torn.x+sin(12.*torn.y)+cos(17.*torn.z));
        float burn=smoothstep(-2.4,1.45,torn.x+.58*vein+.4*pitting);
        float seam=swShard.a;
        float scale=clamp(.75*burn+.36*seam*(.62+.5*vein)+.18*flecks,0.,1.);
        outgoingLight*=mix(vec3(.72,.8,.85),vec3(.095,.071,.064),scale);
        float pool=clamp((.25+.29*vein+.44*pitting+.41*flecks)*seam,0.,1.);
        float thread=smoothstep(.63,.93,pool)*swSalvageHeat;
        outgoingLight+=vec3(1.15,.085,.008)*pool*pool*swSalvageHeat;
        outgoingLight+=vec3(4.,1.1,.065)*thread*thread;
        #include <opaque_fragment>
      `,
      )
  }
  return m
}

function casting() {
  const xyz = [],
    rgb = [],
    breaks = []
  const tint = new T.Color()
  function tri(a, b, c, colour, start = 0, middle = start, end = start) {
    xyz.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
    tint.setHex(colour)
    for (let i = 0; i < 3; i++) rgb.push(tint.r, tint.g, tint.b)
    breaks.push(start, middle, end)
  }
  function face(a, b, c, d, colour, left = 0, right = left) {
    tri(a, b, c, colour, left, left, right)
    tri(c, d, a, colour, right, right, left)
  }
  function geometry(height, width) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    g.setAttribute('fracture', new T.Float32BufferAttribute(breaks, 1))
    g.scale(1, height, width)
    g.computeVertexNormals()
    const n = xyz.length / 3
    const position = g.getAttribute('position').array
    const uv = new Float32Array(n * 2)
    const normal = g.getAttribute('normal')
    for (let i = 0; i < n; i++) {
      const x = Math.abs(normal.getX(i)),
        y = Math.abs(normal.getY(i)),
        z = Math.abs(normal.getZ(i))
      uv[2 * i] = position[i * 3 + (x > y && x > z ? 2 : 0)] / 2.48
      uv[2 * i + 1] = position[i * 3 + (y > x && y > z ? 2 : 1)] / 2.48
    }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2))
    g.computeBoundingSphere()
    return g
  }
  return { tri, face, geometry }
}

function castSection(key, drive) {
  const random = generator('salvage:' + key + ':' + drive)
  const span = (n) => n * (random() - 0.5)
  const pick = (...items) => items[Math.floor(random() * items.length)]
  const body = casting()
  const { face, tri } = body
  // Gradually open the shroud around a canted fracture. The two halves
  // meet opposite sides of the cut and tumble about their own pivots.
  const r = drive ? 2.05 + key * 0.19 : 1.4 + key * 0.18
  const cut = (angle) => 1.08 + 0.69 * Math.sin(angle + key) + 0.53 * Math.cos(3 * angle)
  const stamp = [0xc6b790, 0x7293af, 0xbf6336][key]
  const tube = (a, b, radius, tint, heat = 0) => {
    const axis = b.clone().sub(a).normalize()
    const u = new T.Vector3(0, 1, 0)
    if (Math.abs(axis.y) > 0.92) u.set(1, 0, 0)
    u.cross(axis).normalize().multiplyScalar(radius)
    const v = new T.Vector3().crossVectors(axis, u)
    const points = [u, v, u.clone().negate(), v.clone().negate()]
    for (let j = 0; j < 4; j++) {
      const x = points[j],
        y = points[(j + 1) % 4]
      face(x.clone().add(a), y.clone().add(a), y.clone().add(b), x.clone().add(b), tint, heat * 0.09, heat)
    }
  }
  const shell = (a, b, x, y, left, right, c, heat = 0, edge = heat) =>
    face(point(x, left, a), point(x, left, b), point(y, right, b), point(y, right, a), c, heat, edge)
  // Elliptical armour belts with open sectors, laminated edges,
  // inspection strips and teeth bent out of the fractured end.
  const n = 18 + 2 * key
  for (let i = 0; i < n; i++) {
    const a = (i * tau) / n,
      b = a + (tau / n) * 0.96
    const arc = (a + b) * 0.5
    const shoulder = r + span(0.15)
    const intact = Math.sin(arc * 2 + key) < 0.66 && random() < 0.9
    const start = drive ? -2.44 + span(0.53) : -1.8 + span(0.36)
    const width = drive ? 0.94 : 0.31
    const paint = pick(steel, ash, cobalt, stamp, steel)
    const lip = pick(steel, cobalt, rust)
    const torn = Math.cos(arc + 0.84 * key) > 0.62 || (!intact && i % 2 === 0)
    // Bend the outer armour away from the exposed collar. Several
    // sectors are missing right down to the staggered exhaust vanes.
    const shoulderX = torn ? -1.36 - random() * 0.32 : -0.7
    const lipR = shoulder * (torn ? 0.96 + span(0.26) : 1)
    shell(a, b, start, shoulderX, shoulder * width, lipR, paint, 0, torn ? 0.22 : 0)
    shell(a, b, shoulderX, start, lipR * 0.91, shoulder * (width - 0.07), carbon)
    shell(a, b, shoulderX, shoulderX, lipR, lipR * 0.91, lip, torn ? 0.45 : 0)
    if (torn) {
      const tab = point(shoulderX + 0.51 + random() * 0.82, lipR + span(0.57), b + span(0.18))
      tri(point(shoulderX, lipR, a), point(shoulderX, lipR, b), tab, paint, 0, 0.24, 0.62)
      const rib = point(shoulderX, lipR * 0.8, a)
      tube(rib, point(0.18, lipR * 0.71, arc), 0.073, rust, 0.53)
      tube(rib, point(-0.35, lipR * 0.79, b), 0.062, cobalt)
    } else if (i % 3 === 0) {
      const outer = shoulder * (0.75 + width * 0.26)
      shell(a, b, -1.15, -1.03, outer, outer + 0.029, stamp)
    }
    if (intact && !torn) {
      const tip = cut(arc) + span(1.24)
      const edge = shoulder + span(0.72)
      const l = point(-0.66, shoulder, a),
        h = point(-0.66, shoulder, b)
      // Individual layers shear apart along the torn edge. Use the
      // exposed back face of the liner wherever the top sheet is gone.
      const p = point(tip, edge, a),
        q = point(tip + span(1.28), edge, b)
      const ratio = 0.42 + span(0.38)
      const v = point(tip + span(1.5), edge + span(0.6), a + ratio * (b - a))
      const u = p.clone().lerp(v, 0.5),
        w = v.clone().lerp(q, 0.38)
      u.x -= 0.47 * random() + 0.12
      w.x += 0.57 * random() + 0.12
      const teeth = [p, u, v, w, q]
      const burnt = teeth.map((z, j) => {
        const start = l.clone().lerp(h, j / 4)
        return start.lerp(z, 0.6 + span(0.23))
      })
      for (let j = 0; j < 4; j++) {
        const s = l.clone().lerp(h, j / 4),
          t = l.clone().lerp(h, (j + 1) / 4)
        const f = burnt[j],
          g = burnt[j + 1],
          left = teeth[j],
          right = teeth[j + 1]
        face(s, t, g, f, paint)
        face(f, g, right, left, crust, 0, 0.78)
        tube(left, right, 0.029, j === 1 ? copper : rust, 0.45 + 0.83 * random())
      }
      if (i % 3 !== 0) shell(a, b, -0.98, -0.81, shoulder * 1.01, shoulder * 1.03, stamp)
    }
    // The ring stiffeners and conduits are visible through missing panels.
    for (const x of [-1.4, -0.3, 0.49]) {
      if (x > 0 && !intact && random() < 0.59) continue
      const depth = shoulder * (x < -1 && !drive ? 0.55 : 0.8)
      shell(a, b, x, x + 0.16, depth, depth, cobalt)
      shell(a, b, x + 0.16, x + 0.16, depth, depth - 0.14, steel)
    }
    const end = cut(arc) + span(2.14)
    // Loosened feed lines arc past the truss. Keep them clear of the
    // matching plate and leave the end exposed.
    if (i % 4 === key) {
      let anchor = point(-0.68, r * 0.73, a)
      const slack = 0.8 + random() * 0.62
      for (let j = 1; j <= 7; j++) {
        const t = j / 7
        const q = point(-0.68 + (end + 1.56) * t, r * 0.75 + slack * Math.sin(t * 4.3), a + 0.21 * t)
        tube(anchor, q, 0.019, j % 3 ? rust : steel, j === 7 ? 1.29 : 0)
        anchor = q
      }
    }
    const star = point(end, shoulder * 0.67 + span(0.79), arc)
    const foot = point(-0.8, r * 0.68, arc)
    tube(foot, star, 0.061, pick(steel, cobalt, rust))
    tube(foot, point(0.43, r * 0.75, a + tau / n), 0.039, steel)
    if (random() > 0.43) {
      const bent = point(end + 0.59 + random(), r * 0.8 + span(1.16), a + span(0.36))
      tube(star, bent, 0.036, lip, random() < 0.37 ? 0.94 : 0.3)
    }
  }
  // External ridges, radiator vanes and their broken support arms.
  // A keel may keep the whole assembly on one side and lose the rest.
  function vane(angle, reach, width, start, stop, sweep, slant) {
    const abeam = (x, y, z) => point(x, y, angle).add(point(0, z + (y - r) * slant, angle + Math.PI / 2))
    function strip(x, y, height, top, lo, hi, w, w2, tint) {
      const v = []
      for (const side of [-1, 1]) {
        v.push(
          abeam(x, height, side * w),
          abeam(y, height, side * w),
          abeam(hi, top, side * w2),
          abeam(lo, top, side * w2),
        )
      }
      face(v[3], v[2], v[1], v[0], tint)
      face(v[4], v[5], v[6], v[7], tint)
      face(v[4], v[7], v[3], v[0], cobalt)
      face(v[6], v[5], v[1], v[2], rust)
      face(v[7], v[6], v[2], v[3], ash)
    }
    const shoe = r * 0.69,
      end = r + reach
    const pitch = width * 0.8
    strip(start, stop, shoe, r + 0.22, start - 0.08, stop, width, pitch, cobalt)
    const count = 6 + key * 3
    const half = (stop - start) / count
    for (let j = 0; j < count; j++) {
      const x = start + j * half
      const deck =
        r +
        0.3 +
        Math.max(
          0.1,
          reach -
            0.3 -
            0.054 * Math.abs(j - count * 0.26) -
            random() * (j > count * 0.56 ? reach * 0.61 : 0.14),
        )
      const dx = sweep * (deck - r)
      const l = x + dx,
        h = l + half * 0.76
      const w = pitch * (j % 3 === 0 ? 0.97 : 0.67)
      strip(x, x + half * 0.95, r + 0.19, deck, l, h, w, w * 0.45, pick(steel, cobalt, stamp))
      if (j < count * 0.6) {
        strip(l, h, deck, deck + 0.07, l + 0.02, h - 0.02, w * 0.5, w * 0.46, stamp)
      } else {
        tube(abeam(l, deck, 0), abeam(h + span(0.7), deck + random() * 0.54, span(0.28)), 0.026, rust)
      }
      tube(abeam(x, r + 0.18, w), abeam(l, deck, w * 0.47), 0.033, steel)
    }
    for (const d of [-1, 1]) {
      const p = abeam(start, r + 0.29, d * pitch * 1.03)
      const q = abeam(stop + span(0.5), r + 0.29, d * pitch * 1.03)
      tube(p, q, 0.104, d < 0 ? rust : steel)
      const broken = abeam(q.x + 0.76, r + random(), d * pitch * 1.74)
      tube(q, broken, 0.047, rust, 0.91)
    }
  }
  if (key === 0) {
    vane(0, drive ? 1.57 : 1.14, 0.38, -2.02, 0.77, -0.72, 0.06)
    vane(2.18, 0.97, 0.27, -1.31, 0.86, 0.32, 0.57)
  } else if (key === 1) {
    vane(1.56, drive ? 2.35 : 1.48, 0.54, -2.5, 1.17, -0.88, -0.17)
    vane(4.68, drive ? 1.27 : 2.11, 0.39, -1.71, 0.58, -0.54, 0.12)
  } else {
    vane(-0.35, drive ? 2.2 : 1.3, 0.36, -1.83, 1.08, -0.75, 0.33)
    vane(2.85, 1.18, 0.51, -1.87, 1.55, 0.22, -0.26)
    vane(-1.64, 0.96, 0.24, -1.95, 0.86, 0.06, 0.11)
  }
  // A ruptured exhaust bell on the stern, or the remains of the nose
  // truss. The drive is cold. Only exposed windings still give off heat.
  const throat = drive ? -3.68 : -2.28
  const radius = drive ? r * 0.67 : r * 0.28
  for (let i = 0; i < 24; i++) {
    const a = (tau * i) / 24,
      b = a + 0.26
    if (i < 2 + key) continue
    const lip = throat + span(i < 5 ? 0.78 : 0.06)
    shell(a, b, -0.55, lip, 0.35, radius, carbon)
    shell(a, b, lip, lip, radius, radius * 1.13, steel)
    shell(a, b, lip, -1.02, radius * 1.13, r * 0.7, i % 3 ? cobalt : steel)
    shell(a, b, lip + 0.18, lip + 0.33, radius * 1.2, radius * 1.23, rust)
    // Overlapping dark petals, a gasket and a broken coolant collar
    // pick up glancing light along the otherwise unlit exhaust.
    if (drive) {
      const side = a + 0.227
      const offset = lip + (i % 4 === 0 ? 0.09 : 0.22)
      shell(a, side, offset, -1.44, radius * 0.96, 0.58, i % 3 ? cobalt : steel)
      shell(a, side, lip, offset, radius, radius * 0.96, steel)
      shell(a, b, lip - 0.028, lip + 0.078, radius * 1.087, radius * 1.11, cobalt)
      shell(a, b, lip + 0.61, lip + 0.67, radius * 1.19, radius * 1.2, steel)
      if (i > 5) {
        shell(a, b, -3.13, -2.85, r * 0.85, r * 0.87, i % 2 ? steel : carbon)
        shell(a, b, -2.85, -2.84, r * 0.87, r * 0.74, cobalt)
        tube(point(-3.15, r * 0.864, b), point(-1.65, r * 0.96, b), 0.035, steel)
      }
    }
    const x = 0.52 + span(0.3)
    shell(a, b, -0.47, x, r * 0.51, r * 0.44, crust)
    shell(a, b, x, x, r * 0.44, r * 0.18, pick(crust, rust, carbon))
    if (random() > 0.19) {
      shell(a, b, x + 0.02, x + 0.02, r * 0.38, r * 0.34, copper, 1.17)
      shell(a, b, x, x + 0.21, r * 0.16, r * 0.13, rust, 1.43)
      tube(point(x, r * 0.23, b), point(x + random(), r * 0.47, b), 0.04, pick(carbon, copper))
    }
    if (i % 4 === 0) tube(point(lip, radius * 1.15, a), point(-1.11, r * 0.75, a), 0.08, steel)
  }
  // Strips of peeled armour and splinters trail the larger sections.
  for (let i = 0; i < 62; i++) {
    const a = tau * random(),
      x = span(5.6) + 1.4
    const y = r + 0.22 + 1.85 * random()
    const p = point(x, y, a),
      q = point(x - random() * 0.59, y + span(0.6), a + span(0.14))
    const m = point(x + span(0.32), y, a + random() * 0.05)
    tri(p, q, m, pick(ash, rust, steel))
    if (i % 9 === 0) tube(p, m, 0.014, rust, 1.27)
  }
  return body.geometry([1, 0.56, 1.05][key], [0.84, 1, 0.68][key])
}

export function derelict(id = '') {
  const random = generator(id)
  const key = Math.floor(3 * random())
  if (!cache.has(key)) cache.set(key, [castSection(key, true), castSection(key, false)])
  const root = new T.Group()
  const heat = { value: 1 }
  const metal = annealed(heat)
  const sections = cache.get(key).map((skin, i) => {
    const part = new T.Mesh(skin, metal)
    part.scale.setScalar(i ? 0.086 : 0.1)
    part.position.set(i ? 0.39 : -0.29, i ? -0.08 : 0.03, i ? 0.06 : -0.02)
    part.rotation.set(random() * tau, (random() - 0.5) * 0.58, i ? Math.PI - 0.4 : -0.22)
    root.add(part)
    return part
  })
  root.rotation.set((random() - 0.5) * 0.67, random() * tau, (random() - 0.5) * 0.82, 'YXZ')
  let last,
    quiet,
    age = 0,
    reveal = 0
  root.userData.salvage = (frame, losses) => {
    // The public receipt identifies one core, even when two ships break
    // up in the same cell. Let their actual hull plates separate first.
    const loss = losses?.find((b) => b.wreck === id && b.type === 'ship')
    if (!loss) return
    frame.scale.setScalar(Math.min(frame.scale.x, Math.max(0.022, loss.size * 0.56)))
    reveal = loss.ignite + 0.18 * loss.duration
  }
  root.userData.read = (e, reduced) => {
    quiet = reduced
    // A salvage contact lasts 150 seconds. Late arrivals see the same
    // cooling metal rather than a second ignition.
    if (e.ttl > 0) age = Math.max(age, 150 - e.ttl)
  }
  root.userData.animate = (time) => {
    const dt = last === undefined ? 0 : Math.min(0.1, Math.max(0, time - last))
    root.visible = quiet || time >= reveal
    if (!quiet) {
      root.rotation.z += dt * 0.04
      sections[0].rotation.x += dt * 0.072
      sections[1].rotation.x -= dt * 0.12
      sections[1].rotation.y += dt * 0.051
    }
    age += dt
    heat.value = Math.exp(-age / 12) * (quiet ? 0.42 : 1)
    last = time
  }
  root.userData.release = () => metal.dispose()
  return root
}
