// Lowland trees keep the radius and summit of the surveyed obstacle.
// Shared leaf cutouts are drawn once per coastal renderer. Vertex colours
// supply the local shade, leaf age and species at both mesh distances.
import * as T from 'three'
import { jitter, tau } from './crust.js'
const { sin, cos, sqrt, max, min } = Math

export function islandBark() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1536
  const p = canvas.getContext('2d')
  p.scale(1.5, 1.5)
  let seed = 581037
  const noise = () => jitter(++seed)
  p.lineCap = 'round'
  const line = (x, y, u, v, size, ink) => {
    p.lineWidth = size
    p.strokeStyle = ink
    p.beginPath()
    p.moveTo(x, y)
    p.lineTo(u, v)
    p.stroke()
  }
  // A callus under each shed leaf. Fragments of the sheath turn up at
  // the ends as the trunk expands. Keep a gutter on the UV island.
  p.fillStyle = '#b6ac94'
  p.fillRect(0, 512, 512, 512)
  p.save()
  p.beginPath()
  p.rect(0, 512, 512, 512)
  p.clip()
  for (let i = 0; i < 3400; i++) {
    const x = 256 + 256 * noise(),
      y = 770 + 256 * noise()
    line(
      x,
      y,
      x + 2 * noise(),
      y + 17 + 19 * noise(),
      1.22 + 0.96 * noise(),
      i % 3 ? '#fffbd32a' : '#402f2260',
    )
  }
  for (let j = 0; j < 14; j++) {
    const y = 518 + 39 * j
    for (let k = 0; k < 99; k++) {
      const x = k * 5.28
      const h = y + 4 * sin(x * 0.041 + j) + 1.2 * sin(x * 0.189) + noise() * 2
      line(x, h, x + 6, h - 1, 5 + 2 * noise(), '#67503d48')
      line(x, h + 1.2, x + 5, h + 0.55, 1.12, '#4c38284a')
      line(x, h + 4, x + 5, h + 3.5, 1.45 + noise(), '#f1eac956')
      if (noise() > 0.6) line(x, h, x + noise() * 5, h - 8 - 5 * noise(), 3.6, '#61453166')
    }
  }
  p.restore()
  // Long strap leaves have the silhouette in the mesh, including their
  // curl. A fan of longitudinal ribs tracks the narrowing tip.
  const rib = p.createLinearGradient(512, 0, 1024, 0)
  for (const [t, col] of [
    [0, '#fff3a9'],
    [0.16, '#ebefca'],
    [0.474, '#b2beb5'],
    [0.5, '#fffdeb'],
    [0.524, '#cbdbb3'],
    [0.94, '#efefd4'],
    [1, '#e1d372'],
  ])
    rib.addColorStop(t, col)
  p.fillStyle = rib
  p.fillRect(512, 512, 512, 512)
  for (let i = 0; i < 339; i++) {
    const x = 768 + 255 * noise()
    line(x, 1025, x + 9 * noise(), 512, 1 + noise() * 0.8, i % 3 ? '#f8f68d4d' : '#24421e4d')
  }
  // A feathered frond. The two sides use independent phyllotaxy so
  // staggered tears split the silhouette even when viewed from below.
  function leaflet(x, y, tx, ty, curl, wide, colour) {
    const scale = 1 / Math.hypot(tx - x, ty - y)
    const nx = (ty - y) * scale,
      ny = (x - tx) * scale
    const mx = x + (tx - x) * 0.54 + nx * curl,
      my = y + (ty - y) * 0.54 + ny * curl
    p.fillStyle = colour
    p.beginPath()
    p.moveTo(x, y)
    p.quadraticCurveTo(mx + nx * wide, my + ny * wide, tx, ty)
    p.quadraticCurveTo(mx - nx * wide * 0.72, my - ny * wide * 0.72, x, y)
    p.fill()
    p.lineWidth = wide * 0.145
    p.strokeStyle = '#fffeb676'
    p.beginPath()
    p.moveTo(x, y)
    p.quadraticCurveTo(mx, my, tx, ty)
    p.stroke()
  }
  function rachis(x, y, u, v, s) {
    const w = y * 0.02
    p.fillStyle = '#cebe7f'
    p.beginPath()
    p.moveTo(x - s, y)
    p.lineTo(u - 0.6, v)
    p.lineTo(u + 0.6, v)
    p.lineTo(x + s, y)
    p.fill()
    line(x + 1.2, y, u, v, max(1.3, w * 0.28), '#fff3be')
  }
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 79; j++) {
      const f = (j + 0.27 * noise()) / 80
      const len = (0.04 + 0.96 * Math.pow(sin(Math.PI * f), 0.59)) * (191 + 27 * noise())
      const y = 445 - 404 * f
      if (noise() > 0.913) continue
      const x = 256 + sign * len * (noise() > 0.91 ? 0.72 : 1)
      const a = 153 + Math.floor(84 * f + 15 * noise())
      leaflet(
        256,
        y,
        x,
        max(25, y - 16 - 69 * f + noise() * 13),
        sign * (21 + 19 * noise()),
        (7.25 + 2.13 * noise()) * (1 - 0.42 * f),
        `rgb(${a} ${a + 11} ${a - 9})`,
      )
    }
  }
  rachis(256, 509, 256, 26, 6.2)
  // A forked spray on the umbrella tree. Each rachilla carries pairs
  // of asymmetrical leaflets and casts the same perforated silhouette.
  for (let side of [-1, 1]) {
    for (let j = 0; j < 10; j++) {
      const f = (j + 0.24 * noise()) / 10
      const du = side * (78 + 126 * sin(f * 2.84 + 0.48) + 12 * noise()),
        dv = -78 - 31 * f + 19 * noise()
      const x = 768,
        y = 445 - f * 347
      for (let n = 10; n >= 1; n--) {
        const t = n / 10
        const ox = x + t * du,
          oy = y + t * dv
        const arc = (0.87 + 0.18 * sin(t * 3.41)) * (1.1 - f * 0.36)
        for (const d of [-1, 1]) {
          const u = ox + side * (23 + d * 21 + 8 * noise()) * arc
          const v = oy + (d * 29 - 11 + 7 * noise()) * arc
          const a = 199 + Math.floor(24 * f + 31 * noise())
          leaflet(ox, oy, u, v, noise() * 9, 18 * arc, `rgb(${a - 5} ${a + 4} ${a - 19})`)
        }
      }
      line(x, y, x + du, y + dv, 2.5, '#caba84')
    }
  }
  rachis(768, 509, 768, 29, 5.4)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

const point = (angle, radius, y) => new T.Vector3(sin(angle) * radius, y, cos(angle) * radius)
const shift = (origin, ...v) => point(...v).add(origin)
const turn = 2.399963229728653
const bark = new T.Color(0xdbcdad)
const vein = new T.Color(0xbca76a)
export function islandCrown(lod, kind, portrait) {
  // One pass per draw distance. All three walk the same skeleton. Read
  // random values before rejecting a tier so that every junction agrees.
  const root = kind === 6,
    feather = kind === 7
  const stretch = root ? 1.68 : feather ? 2.65 : 3.08
  let seed = kind * 6179
  const dice = () => jitter(++seed)
  const xyz = [],
    norm = [],
    col = [],
    uv = [],
    spine = [],
    rank = [],
    ix = [],
    stem = []
  function vertex(p, n, s, u, v, axis, tint, light = 1, roll = 0, along = 0, width = 0) {
    stem.push(roll, along, width, kind - 6)
    xyz.push(p.x, p.y, p.z)
    const len = Math.hypot(n.x, n.y * stretch, n.z)
    norm.push(n.x / len, (n.y * stretch) / len, n.z / len)
    col.push(tint.r * light, tint.g * light, tint.b * light)
    uv.push(u, v)
    spine.push(axis.x, axis.y, axis.z)
    rank.push(s)
  }
  function quad(i, step) {
    ix.push(i, i + 1, i + step, i + step, i + 1, i + step + 1)
  }
  function adjust(n) {
    n.y *= stretch
    return n.normalize()
  }
  // The fluted buttresses are one continuous shell at the foot of a
  // hardwood. Only the support-root species has daylight under its roots.
  function footRidge(a) {
    const phase = kind * 0.81
    const lobe = 0.5 + 0.5 * sin(a * 5 + phase + 0.77 * sin(3 * a + phase))
    return (0.84 + 0.38 * sin(a * 3 + phase)) * lobe * lobe + 0.13 * sin(a * 2 + phase)
  }
  // Transport the ring frame down the branch. Off-axis roots turn
  // towards the ground without the crown's aspect ratio flattening them.
  function tube(tier, route, radii, sides, tint = bark, s = -0.92, flare) {
    if (tier !== lod) return
    // The feet sit several metres away from the sampled trunk. Continue
    // the toes into the downhill side, vertically and inside the shadow
    // bound. The below-ground extension must stay out of the neighbouring
    // tile when the crown is projected into the atlas.
    if (root && !portrait && route.at(-1).y < -0.16) {
      route.push(route.at(-1).clone().setY(-0.589))
      radii.push(0.004)
    }
    let radial = point(0.66, 1, 0),
      along = 0
    const width = tint === vein || s === -0.25 ? 0 : tau * radii[Math.floor(radii.length * 0.42)]
    for (let i = 0; i < route.length; i++) {
      const p = route[i]
      if (i) {
        const q = route[i - 1]
        along += Math.hypot(p.x - q.x, p.z - q.z, (p.y - q.y) * stretch)
      }
      const tangent = adjust(
        new T.Vector3().subVectors(route[min(i + 1, route.length - 1)], route[max(0, i - 1)]),
      )
      radial.addScaledVector(tangent, -tangent.dot(radial)).normalize()
      const back = new T.Vector3().crossVectors(tangent, radial)
      const v = i / (route.length - 1)
      for (let n = 0; n <= sides; n++) {
        const a = (n * tau) / sides
        const normal = radial.clone().multiplyScalar(cos(a)).addScaledVector(back, sin(a))
        const err = flare ? flare[i] * footRidge(a) : 0
        const r = radii[i] * (1 + 0.053 * sin(a * 3 + i * 0.68) + err)
        const tip = p.clone().addScaledVector(normal, r)
        tip.y = p.y + (normal.y * r) / stretch
        if (flare) {
          const slope = ((footRidge(a + 0.03) - footRidge(a - 0.03)) * flare[i]) / (0.06 * (1 + err))
          normal
            .addScaledVector(radial, slope * sin(a))
            .addScaledVector(back, -slope * cos(a))
            .normalize()
        }
        if (i && n) quad(rank.length - sides - 2, sides + 1)
        vertex(
          tip,
          normal,
          s,
          0.025 + (0.437 * n) / sides,
          0.024 + 0.451 * v,
          p,
          tint,
          0.65 + 0.35 * v + 0.071 * sin(3 * a),
          n / sides,
          along,
          width,
        )
      }
    }
  }
  // Near the camera a cutout alone would flatten the palm fronds.
  // Drooping pinnae leave the middle rib at alternating offsets.
  function pinnae(p, a, reach, climb, lift, width, sweep, tint, phase, steps) {
    const ridge = []
    const along = point(a, 1, 0),
      side = point(a + tau / 4, 1, 0)
    for (let i = 0; i <= steps; i++) {
      const f = i / steps
      const q = p
        .clone()
        .addScaledVector(along, reach * (0.58 * f + 0.42 * f * f))
        .addScaledVector(side, sweep * f * f)
      q.y += climb * f + 4 * f * (1 - f) * lift
      ridge.push(q)
    }
    tube(
      3,
      ridge,
      ridge.map((_, i) => 0.0011 + 0.0061 * (1 - i / steps)),
      4,
      vein,
      phase,
    )
    let salt = Math.round(a * 41723)
    const random = () => jitter(++salt)
    for (let i = 0; i < 25; i++) {
      const f = (i + 0.16 * random()) * 0.03 + 0.163,
        slot = Math.floor(f * steps)
      const base = ridge[slot].clone().lerp(ridge[slot + 1], f * steps - slot)
      const sign = i % 2 ? 1 : -1
      const range = width * (0.91 + 0.23 * random()) * sqrt(sin(f * Math.PI))
      const twist = 0.26 + 0.24 * random()
      const dip = 0.492 + 0.29 * random()
      const wide = 0.0058 + 0.0021 * random()
      for (let j = 0; j <= 2; j++) {
        const t = j * 0.5
        const center = base
          .clone()
          .addScaledVector(side, t * sign * range)
          .addScaledVector(along, t * twist * range)
        center.y += (range * t * (0.074 - dip * t)) / stretch
        const n = side
          .clone()
          .multiplyScalar(sign * 2 * dip * t)
          .setY(1)
        const half = wide * (j === 0 ? 0.62 : j === 1 ? 1 : 0.032)
        const axis = base.clone().lerp(center, 0.5)
        if (j) quad(rank.length - 2, 2)
        for (const d of [-1, 1]) {
          const edge = center.clone().addScaledVector(along, half * d)
          vertex(edge, n, phase, 0.75 + d * 0.21, 0.018 + 0.457 * t, axis, tint, 0.49 + t * 0.695)
        }
      }
    }
  }
  // Curved rachis with a crease along its axis. Both laminae close on
  // this curve when the next branch tier takes over. Rotate the edges as
  // they trail so the drooping leaves also read from directly overhead.
  function spray(tier, p, a, reach, climb, lift, width, tint, panel, steps, twist = 0) {
    const s = dice() * 0.88
    const sweep = reach * dice() * 0.13
    if (panel === 1 && lod === 3 && tier !== 3) pinnae(p, a, reach, climb, lift, width, sweep, tint, s, steps)
    if (tier !== lod) return
    const left = [0.52, 0.004, 0.505][panel],
      right = [0.98, 0.496, 0.995][panel]
    const u = point(a, 1, 0),
      side = point(a + tau / 4, 1, 0)
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const at = p
        .clone()
        .addScaledVector(u, reach * (0.58 * t + 0.42 * t * t))
        .addScaledVector(side, sweep * t * t)
      at.y += t * climb + 4 * t * (1 - t) * lift
      const slope = climb + 4 * lift * (1 - 2 * t)
      const tangent = adjust(
        u
          .clone()
          .multiplyScalar(reach * (0.58 + 0.84 * t))
          .addScaledVector(side, 2 * sweep * t)
          .setY(slope),
      )
      const across = side.clone().applyAxisAngle(tangent, t * twist)
      const up = new T.Vector3().crossVectors(tangent, across).normalize()
      const fan = width * (panel ? 1 : (0.53 + 0.47 * sin(t * Math.PI)) * (1 - 0.965 * t * t))
      const light = (panel === 1 ? 0.49 : panel === 2 ? 0.59 : 0.46) + 0.8 * t
      for (const j of [-1, 0, 1]) {
        const edge = at.clone().addScaledVector(across, j * fan)
        edge.y = at.y + (edge.y - at.y) / stretch
        const fold = panel === 0 ? 0.32 : panel === 1 ? -0.33 : -0.28
        const rib = Math.abs(j) * fan * fold
        edge.x += up.x * rib
        edge.z += up.z * rib
        edge.y += (up.y * rib) / stretch
        const normal = up
          .clone()
          .addScaledVector(across, -j * fold)
          .normalize()
        if (i && j > -1) quad(rank.length - 4, 3)
        const v = panel ? 0.501 + t * 0.498 : 0.017 + t * 0.47
        vertex(
          edge,
          normal,
          s,
          left + (right - left) * (0.5 + 0.5 * j),
          v,
          at,
          tint,
          light * (j ? 0.99 : 1.18),
        )
      }
    }
  }

  // Fruit bunches sit under the leaf bases. A staggered waist separates
  // neighbouring husks. The collation point stays on the peduncle.
  function bunch(p, count, size, ochre) {
    if (lod !== 3) return
    const stalk = p.clone().add(new T.Vector3(0, (-size * 2) / stretch, 0))
    tube(3, [p, stalk], [size * 0.22, size * 0.12], 4, vein)
    for (let j = 0; j < count; j++) {
      const a = turn * j
      const center = point(a, size * (0.48 + 0.62 * sin((j / count) * Math.PI)), 0).add(stalk)
      center.y += ((j / count - 0.67) * size * 4) / stretch
      const spans = [-0.96, -0.4, 0.52, 0.89].map((h) => center.clone().setY(center.y + (h * size) / stretch))
      const yellow = ochre ? [0xffc138, 0xdb7629, 0xb54418] : [0xa48236, 0xb9b054, 0xb98133]
      tube(
        3,
        spans,
        [0.06, 0.72, 0.68, 0.06].map((r) => size * r),
        5,
        new T.Color(yellow[j % 3]),
        -0.25,
      )
    }
  }
  if (root) {
    // A crooked trunk splits above a skirt of load bearing prop roots.
    const base = point(0, 0, -0.176),
      fork = point(0.81, 0.058, 0.404),
      strut = point(2.19, 0.103, 0.264)
    const foot = point(2.8, 0.045, 0.041)
    tube(1, [base, foot, strut, fork], [0.052, 0.063, 0.071, 0.078], 10)
    for (let k = 0; k < 14; k++) {
      const a = k * turn
      const join = fork.clone().lerp(strut, (k % 5) * 0.234)
      const s = 0.249 + 0.117 * dice()
      const heel = point(a + 0.28 * dice(), s, 0.132 + 0.071 * dice())
      const toe = point(a + 0.211 * dice(), s * 1.35, -0.167)
      tube(
        k < 5 ? 1 : k < 10 ? 0 : 3,
        [
          join,
          join
            .clone()
            .lerp(heel, 0.388)
            .add(point(a, 0.057, 0.024)),
          heel,
          heel.clone().lerp(toe, 0.37),
          toe,
        ],
        [0.035, 0.026, 0.021, 0.017, 0.008],
        k < 5 ? 4 : 6,
      )
      tube(
        3,
        [heel, point(a + 0.27, s * 0.94, 0.064), point(a + 0.51, s * 1.22, -0.176)],
        [0.018, 0.014, 0.007],
        5,
      )
    }
    // Several of the fork tips split again, with whorls alternating
    // between low and high shoots. Old straw hangs under the live fan.
    function rosette(p, central, index) {
      for (let j = 0; j < 38; j++) {
        const a = j * turn + index * 1.306 + 0.228 * dice()
        const angle = j / 38
        const age = angle < 0.21
        const r = (0.18 + 0.178 * sin(angle * 3.7) + 0.046 * dice()) * (central ? 1.22 : 1)
        const dy = -0.219 + 0.338 * angle + 0.03 * dice()
        const lift = 0.027 + 0.055 * sin(angle * 2.85) + 0.014 * dice()
        const width = 0.027 + 0.006 * dice()
        const tint =
          age && j % 2
            ? new T.Color(0xb28b55)
            : new T.Color(0x385222).lerp(new T.Color(0xaac957), 0.23 + 0.57 * angle + 0.16 * dice())
        const tier = j % 5 === 0 ? 1 : j % 2 === 0 ? 0 : 3
        spray(tier, p, a, r, dy, lift, width, tint, 0, tier === 1 ? 3 : 5, dice() * 0.65)
      }
      if (central) spray(1, p, 0.18, 0.105, 0.99992 - p.y, 0, 0.024, new T.Color(0xc2df65), 0, 4)
      if (index === 1 || index === 3 || index === 6) bunch(p, 28, 0.044, true)
      for (let i = 0; i < 13; i++) {
        const q = point(turn * i, 0.018, -0.027).add(p)
        spray(
          3,
          q,
          i * turn + index,
          0.049 + 0.037 * dice(),
          -0.167 + 0.069 * dice(),
          0.039 + 0.019 * dice(),
          0.021,
          new T.Color(i % 3 === 0 ? 0x744722 : 0xa7833e),
          0,
          4,
          dice() * 1.51,
        )
      }
    }
    const tap = point(-1.3, 0.21, 0.632)
    const tip = point(-0.87, 0.121, 0.837)
    tube(
      1,
      [fork, point(-0.66, 0.133, 0.516), tap, point(-1.7, 0.16, 0.733), tip],
      [0.068, 0.061, 0.057, 0.044, 0.028],
      9,
    )
    rosette(tip, true, 9)
    const tiers = [
      [strut, 0.4, 0.421, 0.519, 0.677, 0.53],
      [fork, 2.13, 0.426, 0.395, 0.747, 2.76],
      [strut, -2.23, 0.343, 0.43, 0.566, -1.98],
      [tap, -1.45, 0.47, 0.665, 0.764, -1.26],
      [fork, 1.57, 0.298, 0.53, 0.607, 1.95],
    ]
    for (const [i, [origin, a, r, y, h, end]] of tiers.entries()) {
      const elbow = point(a, r * 0.84, y)
      const mid = elbow.clone().lerp(origin, 0.58)
      mid.y -= 0.019
      const shoot = point(end, r + 0.072, h)
      tube(
        1,
        [origin, mid, elbow, point(0.34 * a + 0.66 * end, r + 0.061, y + (h - y) * 0.47), shoot],
        [0.055, 0.049, 0.038, 0.034, 0.025],
        7,
      )
      rosette(shoot, false, i)
      if (i === 4 || i === 1 || i === 2) continue
      const fan = point(a - 0.74, 0.466, y + 0.167)
      tube(1, [elbow, point(a - 0.43, 0.422, y + 0.062), fan], [0.035, 0.028, 0.022], 6)
      rosette(fan, false, 6 + i)
    }
  } else if (feather) {
    // A slender, bent trunk under a spiral of feathered leaves. Lower
    // fronds have a shorter reach and arch down towards the old sheaths.
    const mast = [],
      widths = []
    for (let i = -2; i <= 11; i++) {
      const t = i / 11
      mast.push(point(0.82 + 0.22 * t, 0.18 * sin(t * 1.881) - 0.037 * t, 0.807 * t))
      widths.push(i <= 0 ? 0.056 : i > 9 ? 0.039 : 0.024 + 0.022 * (1 - t) ** 5)
    }
    tube(1, mast, widths, 9, new T.Color(0xcab599))
    const tip = mast.at(-1)
    for (let j = 0; j < 34; j++) {
      const a = j * turn + 0.142 * dice(),
        age = j / 34
      const stem = mast
        .at(-2)
        .clone()
        .lerp(tip, 0.54 + 0.44 * age)
      const r = 0.295 + 0.417 * sin(age * 3.07) + 0.066 * dice()
      const dy = -0.264 + 0.414 * age + 0.031 * dice(),
        lift = 0.035 + 0.126 * sin(age * 2.987) + 0.016 * dice()
      const width = (0.082 + 0.074 * sin(age * 3.09)) * (1 + 0.21 * dice())
      const tint =
        j < 6
          ? new T.Color(j % 2 ? 0xac8956 : 0x805333)
          : new T.Color(0x2c4920).lerp(new T.Color(0xa1bf53), 0.19 + 0.64 * age + 0.13 * dice())
      const tier = j % 3 === 0 ? 1 : j % 3 === 1 ? 0 : 3
      spray(tier, stem, a, r, dy, lift, width, tint, 1, tier === 1 ? 5 : 8, 0.48 * dice())
      const shoulder = shift(stem, a, r * 0.15, dy * 0.21 + 0.667 * lift)
      // Short scales around the crown shaft and spent leaves below.
      const q = point(a, 0.052, 0).add(mast.at(-3))
      tube(
        3,
        [mast.at(-2), q, shift(q, a, 0.027, 0.037)],
        [0.02, 0.016, 0.003],
        5,
        new T.Color(0x76542e),
        -0.59,
      )
      if (j % 5 === 0) bunch(shoulder, 6, 0.026, false)
    }
    spray(1, tip, -1.7, 0.096, 0.9995 - tip.y, 0, 0.059, new T.Color(0xcede83), 1, 5)
  } else {
    const open = kind === 8
    const bend = point(open ? 2.31 : 1.748, open ? 0.077 : 0.09, open ? 0.401 : 0.49)
    const hub = shift(bend, 4, 0.072, 0.14)
    const stem = point(1, 0.061, 0.222)
    tube(
      1,
      [
        point(0, 0, -0.176),
        point(0, 0, -0.027),
        point(0.35, 0.01, 0.002),
        point(0.51, 0.027, 0.031),
        point(0.88, 0.041, 0.088),
        stem,
        bend,
        hub,
      ],
      [0.056, 0.121, 0.108, 0.071, 0.056, 0.05, 0.054, 0.031],
      30,
      bark,
      -0.92,
      [0.04, 0.83, 1.15, 0.93, 0.24, 0.047, 0.02, 0],
    )
    for (let j = 0; j < 10; j++) {
      const a = j * turn
      const b = point(a, 0.126 + 0.038 * dice(), 0.002)
      const tail = shift(b, a - 0.31, 0.12, -0.039)
      tube(
        j % 3 === 2 ? 3 : 0,
        [point(0.51, 0.027, 0.031), b, tail, shift(tail, a + 0.35, 0.06, -0.052)],
        [0.036, 0.024, 0.013, 0.009],
        5,
      )
    }
    const bronze = open ? new T.Color(0xacbb59) : new T.Color(0x87b66c)
    const deep = open ? new T.Color(0x354927) : new T.Color(0x294438)
    function sprays(at, count, angle) {
      for (let k = 0; k < count; k++) {
        const a = angle + k * turn + 0.13 * dice(),
          alt = k / count
        const reach = (0.177 + 0.05 * dice()) * (1.3 - 0.45 * alt)
        const lift = 0.024 + 0.011 * dice()
        const dy = 0.094 * alt - 0.049 + 0.023 * dice()
        const width = (0.087 + 0.024 * dice()) * (1.17 - alt * 0.29)
        const tint = deep.clone().lerp(bronze, 0.22 + (at.y - 0.7) * 1.29 + alt * 0.112 + dice() * 0.2)
        const tier = k % 5 === 0 ? 1 : k % 3 === 0 ? 0 : 3
        spray(tier, at, a, reach, dy, lift, width, tint, 2, tier === 1 ? 2 : 3, 0.386 * dice())
      }
    }
    // A line of high forks and two layers of cantilevered limbs. Each
    // fork supports several sprays rather than a single spherical crown.
    const arms = open ? 8 : 6
    for (let i = 0; i < arms; i++) {
      const a = i * turn + 0.14 * dice()
      const primary = open ? (i % 3 === 0 ? bend : hub) : i % 2 === 0 ? bend : hub
      const joint = point(a, 0.278 + 0.074 * dice(), primary.y + 0.12 + 0.034 * dice())
      const outer = point(
        a + 0.168 * dice(),
        (open ? 0.503 : 0.447) + 0.076 * dice(),
        (open ? 0.71 : 0.736) + 0.072 * dice(),
      )
      tube(1, [primary, joint, outer], [0.038, 0.025, 0.015], 6)
      sprays(outer, 11, a)
      for (let j = 0; j < 3; j++) {
        const yaw = a + (j - 1) * 0.42 + 0.095 * dice()
        const tip = point(
          yaw,
          (j === 1 ? 0.645 : 0.47) + 0.049 * dice(),
          outer.y + (j === 1 ? 0.006 : 0.097) + 0.052 * dice(),
        )
        const stem = j === 1 ? outer : joint
        const middle = stem.clone().lerp(tip, 0.74)
        middle.y -= 0.052
        tube(j === 0 ? 1 : 0, [stem, middle, tip], [0.021, 0.013, 0.007], 4)
        sprays(tip, 11, yaw)
        const finger = shift(middle, yaw + 0.62, 0.119, 0.038)
        tube(3, [middle, finger], [0.012, 0.006], 5)
        sprays(finger, 6, yaw + 0.62)
      }
    }
    for (let k = 0; k < 5; k++) {
      const a = turn * k + 1.21
      const joint = point(a - 0.32, 0.188, 0.764)
      const apex = point(
        a,
        k === 4 ? 0.092 : 0.266 + 0.094 * dice(),
        k === 4 ? 0.942 : 0.875 + 0.039 * dice(),
      )
      tube(1, [hub, joint, apex], [0.032, 0.024, 0.015], 6)
      sprays(apex, 17, a)
      if (k === 4) spray(1, apex, a, 0.1, 1 - apex.y, 0, 0.049, bronze, 2, 3)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(norm, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('bough', new T.Float32BufferAttribute(rank, 1))
  g.setAttribute('spine', new T.Float32BufferAttribute(spine, 3))
  g.setAttribute('cylinder', new T.Float32BufferAttribute(stem, 4))
  g.setIndex(ix)
  g.name = ['Brace roots', 'Wind palm', 'Gold canopy', 'Green canopy'][kind - 6]
  return g
}

// Each tube carries one circumference for the entire branch, and arc
// length along the centreline. An integral repeat count joins the seam.
// A fresh tangent frame follows each fork, even on horizontal limbs.
export function stemShader(s, bank) {
  s.uniforms.rindColor = bank.uniforms.alpineTiles
  s.uniforms.rindShape = bank.uniforms.alpineSlope
  s.vertexShader =
    'attribute vec4 cylinder; varying vec4 barkAt;\n' +
    s.vertexShader.replace(
      '#include <begin_vertex>',
      `
    #include <begin_vertex>
    float species=cylinder.w;
    float repeatMetres=species<.5?1.86:species<1.5?1.30:species<2.5?1.:1.82;
    float rollScale=length(instanceMatrix[0].xyz)/repeatMetres;
    float girth=max(1.,floor(.5+cylinder.z*rollScale));
    float arc=cylinder.y*rollScale*(abs(species-1.)<.1?.5:1.);
    vec2 drift=fract(instanceMatrix[0].xz*vec2(1.98,2.74));
    barkAt=vec4(vec2(cylinder.x*girth,arc)+drift,species,step(.001,cylinder.z));
  `,
    )
  s.fragmentShader =
    'uniform highp sampler2DArray rindColor,rindShape; varying vec4 barkAt;\n' +
    s.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
    #include <color_fragment>
    vec2 coord=barkAt.xy;
    vec2 dx=dFdx(coord),dy=dFdy(coord);
    float mask=barkAt.w*(1.-smoothstep(110.,304.,length(vViewPosition)));
    vec2 bump=vec2(0.);
    float skin=.59;
    if(mask>.001){
      vec4 sampleBark=textureGrad(rindColor,barkAt.xyz,dx,dy);
      vec3 base=sRGBTransferEOTF(vec4(sampleBark.rgb,1.)).rgb;
      float tone=barkAt.z<.5?3.6:barkAt.z<1.5?.82:barkAt.z<2.5?.92:2.68;
      vec3 colour=clamp(base*tone,vec3(.022),vec3(1.12));
      diffuseColor.rgb=mix(diffuseColor.rgb,colour*vColor.rgb,mask);
      bump=(textureGrad(rindShape,barkAt.xyz,dx,dy).rg-.5)*1.71;
      skin=mix(skin,clamp(sampleBark.a,.52,.97),mask);
    }
  `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
    #include <roughnessmap_fragment>
    roughnessFactor=skin;
  `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
    #include <normal_fragment_maps>
    vec3 tx=-dFdx(vViewPosition),ty=-dFdy(vViewPosition);
    vec3 txP=cross(ty,normal),tyP=cross(normal,tx);
    vec3 tt=txP*dx.x+tyP*dy.x,bb=txP*dx.y+tyP*dy.y;
    float inv=inversesqrt(max(1.e-16,max(dot(tt,tt),dot(bb,bb))));
    normal=normalize(normal+(tt*bump.x+bb*bump.y)*inv*mask);
  `,
      )
}
