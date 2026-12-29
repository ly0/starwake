import * as T from 'three'

// Distances on deck are metres. A small ship keeps its pressure cabin.
// Galleries grow with the hull. Desks, treads and people stay life size.
export function commandTier(lengthKM) {
  return lengthKM >= 10
    ? 5
    : lengthKM >= 6.5
      ? 4
      : lengthKM >= 2.5
        ? 3
        : lengthKM >= 0.68
          ? 2
          : lengthKM >= 0.32
            ? 1
            : 0
}

export const deckDepths = Object.freeze([0, 11, 18, 24, 33, 45])
const sides = [-1, 1]
const seal = 0x10171e,
  basalt = 0x27313b,
  slate = 0x455666,
  zinc = 0x8696a2,
  shell = 0x657381
const trim = 0x9b805b,
  honey = 0xffb058,
  white = 0xd7f1ff,
  ice = 0x68ddff,
  warning = 0xfe6429
const xAxis = new T.Vector3(1, 0, 0),
  axis = new T.Vector3()
const a = new T.Vector3(),
  b = new T.Vector3()
const q = new T.Quaternion()
const identity = new T.Quaternion()
const scale = new T.Vector3()

export function watchPlan(tier) {
  const blocks = [],
    stations = [],
    glows = []
  const depth = deckDepths[tier]
  const command = tier > 1,
    battery = tier === 2,
    carrier = tier === 4,
    titan = tier === 5
  const top = depth * (titan ? 0.542 : 0.408)
  const sill = -(1.21 + depth * 0.136)
  const width = depth * 0.659
  const edge = (d) => 2.92 + 0.62 * d
  const roof = (d) => (titan ? 4.02 + 0.465 * d : Math.max(3.72, 1.75 + 0.363 * d))
  const type = (paint) => (paint === ice || paint === honey || paint === white || paint === warning ? 2 : 0)

  function shape(x, y, z, w, h, d, paint, rotation = identity, mode = type(paint)) {
    const placement = new T.Matrix4().compose(a.set(x, y, z), rotation, scale.set(w, h, d))
    blocks.push({ placement, paint, mode })
  }
  function line(from, to, h, d, paint, mode = type(paint)) {
    a.fromArray(from)
    b.fromArray(to)
    axis.subVectors(b, a)
    const length = axis.length()
    a.lerp(b, 0.5)
    shape(a.x, a.y, a.z, length, h, d, paint, q.setFromUnitVectors(xAxis, axis.normalize()), mode)
  }
  function lamp(x, y, z, w, h, paint, amount = 0.34) {
    shape(x, y, z, w, h, 0.044, paint)
    glows.push({ x, y, z: z + 0.042, w: Math.max(w, h * 4), h, paint, amount })
  }
  function post(kind, x, y, z, yaw, variation = 0) {
    stations.push({ kind, x, y, z, yaw, variation })
  }
  function desk(x, y, d, yaw, staffed = true) {
    post('seat', x, y, -d, yaw)
    post('console', x, y, -d, yaw)
    if (staffed) post('operator', x, y, -d, yaw, (x * 8 + d) * 0.43)
  }
  function rail(x1, y1, z1, x2, y2, z2, height = 1) {
    const length = Math.hypot(x2 - x1, z2 - z1)
    const count = Math.max(1, Math.ceil(length / 1.48))
    for (let i = 0; i <= count; i++) {
      const k = i / count
      shape(
        x1 + (x2 - x1) * k,
        y1 + (y2 - y1) * k + 0.5 * height,
        z1 + (z2 - z1) * k,
        0.054,
        height,
        0.054,
        slate,
      )
    }
    for (const h of [0.16, 0.52, 1]) {
      line(
        [x1, y1 + h * height, z1],
        [x2, y2 + h * height, z2],
        h === 0.16 ? 0.13 : 0.041,
        0.059,
        h === 1 ? zinc : slate,
      )
    }
  }

  // Forward viewport. The inner and outer flanges follow the pressure
  // window, leaving a service passage between them.
  function portal(at, x, y, base, r, outer) {
    const z = -at
    const chamfer = Math.min(0.3 * x, 0.48 * y)
    for (const sign of sides) {
      const ends = [
        [0, y, z],
        [sign * (x - chamfer), y, z],
        [sign * x, y - 0.73 * chamfer, z],
        [sign * x, base + 0.35 * chamfer, z],
        [sign * (x - 0.4 * chamfer), base, z],
        [0, base, z],
      ]
      for (let i = 1; i < ends.length; i++) {
        const p = ends[i - 1],
          v = ends[i]
        const shift = (p, d) => [p[0], p[1], p[2] + d]
        const ribs = (z, w, h, color) => line(shift(p, z), shift(v, z), w, h, color)
        ribs(-0.85 * r, r * 1.16, 0.41 * r, seal)
        ribs(-0.42 * r, r * 0.993, 0.65 * r, slate)
        ribs(0.21 * r, r * 1.41, 0.32 * r, basalt)
        ribs(0.42 * r, r * 1.23, 0.14 * r, shell)
        ribs(0.55 * r, r * 0.93, 0.2 * r, slate)
        ribs(0.64 * r, r * 0.52, 0.052 * r, seal)
        if (outer) ribs(0.672 * r, 0.061, 0.038, trim)
        const n = Math.max(1, Math.ceil(Math.hypot(v[0] - p[0], v[1] - p[1]) / 2.36))
        for (let j = 0; j < n; j++) {
          const k = (j + 0.5) / n
          const ox = p[0] + k * (v[0] - p[0]),
            oy = p[1] + k * (v[1] - p[1])
          shape(ox, oy, z + 0.7 * r, r * 0.81, r * 0.76, 0.21, basalt)
          for (const s of sides) shape(ox + s * 0.303 * r, oy, z + 0.805 * r, 0.039, r * 0.71, 0.033, zinc)
          if (i === 2 || i === 3 || (i === 1 && j % 2 === 0))
            lamp(ox, oy, z + 0.817 * r, r * 0.54, 0.04, i === 3 ? honey : white, 0.19)
          else shape(ox, oy, z + 0.817 * r, r * 0.35, 0.07, 0.061, trim)
        }
      }
    }
  }
  portal(depth, width, top, sill, command ? 0.64 : 0.42, true)
  if (command) portal(depth * 0.883, width * 1.055, top * 0.94, sill - 0.05, 0.53, false)
  // Central well, forward stations and wing galleries descend toward the bow.
  const well = command ? 3.78 : 2.805
  const frontY = titan ? -4.13 : command ? sill + 1.19 : sill + 0.35
  const deckY = -1.48
  const platform = command ? 5 : 3.28
  const far = depth * 0.795
  shape(0, frontY - 0.47, -(far + depth) * 0.5, width * 2.65, 0.94, depth - far + 0.22, basalt, identity, 1)
  shape(0, frontY - 1.29, -depth, 2.59 * width, 3, 0.66, slate)
  shape(
    0,
    -well - 0.27,
    -(far + platform) * 0.5,
    edge(far) * 2,
    0.54,
    far - platform + 0.2,
    slate,
    identity,
    1,
  )
  shape(0, -well - 0.66, 1.33, width * 2, 1.11, 2.716, seal)
  shape(0, roof(0) + 0.153, 0.414, 8.2, 0.451, 4.35, seal)
  const aft = 2.4
  shape(0, deckY - 0.285, 0.74, 2 * edge(aft), 0.57, 6.16, basalt, identity, 1)
  shape(0, -1.182, -1.052, 1.88, 0.622, 0.337, seal)
  for (const s of sides) {
    shape(s * 0.948, -0.834, -0.212, 0.143, 0.084, 1.541, slate)
    shape(s * 0.962, -0.787, -0.339, 0.03, 0.012, 1.31, trim)
    const steps = Math.ceil((well + deckY) / 0.172)
    for (let i = 0; i < steps; i++) {
      const p = i / steps,
        d = aft + p * (platform - aft)
      const y = deckY - p * (well + deckY)
      shape(s * 2.544, y - 0.13, -d, 1.85, 0.26, (platform - aft) / steps + 0.055, slate)
      shape(s * 2.544, y, -d, 1.74, 0.012, 0.027, zinc)
      if (i % 3 === 0) shape(s * 3.333, y + 0.021, -d, 0.112, 0.016, 0.05, honey)
    }
    shape(s * 0.94, deckY - 0.38, -3.22, 1.79, 0.75, 2.13, slate)
    rail(s * 1.304, deckY, -1.72, s * 1.304, -well, -platform)
    rail(s * 3.514, deckY, -2.05, s * 3.514, -well, -platform)
    const ns = titan ? 6 : carrier ? 5 : battery ? 3 : command ? 4 : 2
    for (let i = 0; i < ns; i++) {
      const x = s * (1.29 + i * 2.23)
      desk(x, frontY, depth - 2.77, i * 0.064 * s, i !== 3)
    }
    rail(s * 0.71, frontY, -depth + 1.13, s * width, frontY, -depth + 1.13)
    shape(s * width * 0.51, sill + 0.27, -depth + 1, width, 0.336, 1.2, basalt)
    lamp(s * width * 0.51, sill + 0.286, -depth + 1.644, width * 0.81, 0.041, honey, 0.14)
    if (command) {
      const height = -2.43
      shape(s * 4.36, height - 0.777, -6.977, 4.153, 1.556, 6.443, basalt, identity, 1)
      shape(s * 4.36, height - 0.079, -3.91, 4.193, 0.155, 0.289, zinc)
      rail(s * 2.253, height, -4.177, s * 2.253, height, -9.828)
      for (const d of [5.8, 8.59]) {
        desk(s * (d * 0.56 + 0.77), height, d, s * 0.768, true)
      }
      post('officer', s * 2.792, height, s < 0 ? -5.88 : -7.22, s * (s < 0 ? 0.403 : 0.768), 4 * s)
      const ranks = titan || carrier ? 3 : 2
      for (let i = 0; i < ranks; i++) {
        const d = 6.75 + 3.31 * i
        if (i) desk(s * (2.33 + 0.75 * i), -well, d + 0.611, s * 0.38, i !== ranks - 1 || s < 0)
        if (i) desk(s * (4.65 + 1.32 * i), -well, d + 0.297, s * 0.73, true)
        if (titan) desk(s * (6.91 + 1.74 * i), -well, d + 1.1, s * 0.86, s < 0)
      }
      if (s < 0) post('officer', s * 2.223, -well, -11.32, s * 0.56, 2 * s)
      post('officer', s * 6.86, -well, -12.6, s * 0.44, 3 + s)
      rail(s * 0.91, -well, -far, s * (edge(far) - 0.3), -well, -far)
      for (let i = 0; i < 5; i++) {
        const x = s * (1.24 + 1.94 * i)
        line([x, -well + 0.009, -platform], [x, -well + 0.009, -far], 0.014, 0.041, i === 1 ? honey : seal)
      }
    } else {
      desk(s * 2.52, -well, 5.61, s * 0.51)
      post('officer', s * 1.51, -well, -6.78, s * 0.48, s)
    }
    // Window ribs, pipes in the soffits, side access trunks.
    const bays = [0, 4, 5, 7, 9, 10][tier]
    const step = depth / bays
    for (let j = 0; j <= bays; j++) {
      const d = step * j,
        z = -d
      const x = edge(d) * s
      const high = roof(d)
      const y = j === bays ? frontY : -well
      const target = [x, high, z]
      const knee = [x - s * 1.53, high - 0.307, z]
      const low = [x, high - 1.92, z]
      for (const dz of [-0.29, 0.29]) {
        const side = [x, high - 0.157, z + dz]
        line([x, y, z + dz], side, 0.316, 0.271, slate)
        line([x - s * 2.24, high, z + dz], [x, high - 2.65, z + dz], 0.255, 0.305, shell)
        line([0, high, z + dz], side, 0.327, 0.36, basalt)
      }
      line([x, y, z], target, 0.29, 0.78, seal)
      line(knee, low, 0.49, 0.87, basalt)
      line([x - s * 0.103, y, z + 0.42], [x - s * 0.103, high - 1.985, z + 0.42], 0.076, 0.077, trim)
      shape(x, high - 1.8, z, 0.83, 0.42, 1.28, slate)
      const across = Math.abs(x) - 0.76
      const r = Math.min(high * 0.29, 1.066 + 0.101 * d)
      const head = [s * (across - 0.96), high - 0.34, z]
      const stepIn = [x, high - r, z]
      if (j > 2) {
        for (const dz of [-0.252, 0.261]) {
          line([head[0], head[1], z + dz], [stepIn[0], stepIn[1], z + dz], 0.128, 0.132, slate)
        }
        line(head, stepIn, 0.069, 0.393, basalt)
      }
      shape(x - s * 1.112, high - 0.41, z, 1.153, 0.261, 1.11, slate)
      lamp(x - s * 0.986, high - 0.574, z + 0.389, 0.775, 0.066, white)
      if (!j) continue
      const m = d - 0.5 * step,
        mid = edge(m) * s,
        dy = roof(m)
      const away = [s * edge(d - step), roof(d - step), z + step]
      for (const dh of [-0.288, 0.286, 1.36]) {
        line([x - s * 0.24, high + dh, z], [away[0] - s * 0.24, away[1] + dh, z + step], 0.213, 0.443, slate)
      }
      for (let i = 0; i < 5; i++) {
        line(
          [x - s * (1.52 + 0.16 * i), high - 0.56, z],
          [away[0] - s * (1.52 + 0.16 * i), away[1] - 0.56, z + step],
          0.11,
          0.121,
          i === 2 ? trim : slate,
        )
      }
      line([x, y + 1.087, z], [away[0], y + 1.087, z + step], 0.55, 0.87, basalt)
      line([x, y + 0.71, z], [away[0], y + 0.71, z + step], 2.064, 0.45, slate)
      if (j === 1 || j === 2) {
        line([x - s * 0.25, y + 3, z], [away[0] - s * 0.25, y + 3, z + step], 6.314, 0.37, basalt)
        for (let i = 0; i < 3; i++) {
          const dz = (i - 1) * 1.168
          const rack = mid - s * 0.83 - s * 0.636 * dz
          post('avionics', rack, deckY - 0.44, -m + dz, s * -0.97)
          shape(rack + s * 0.468, -0.127, -m + dz - 0.36, 0.219, 4.842, 1.491, seal)
        }
      }
      if (command && j > 1 && j < bays) {
        const ledge = 1.46 + 0.073 * d
        const floorX = mid - s * 0.313
        // A straight sight line down each maintenance gallery.
        shape(floorX, ledge - 0.16, -m, 4.27, 0.312, step + 0.09, slate, identity, 1)
        shape(floorX, ledge - 0.344, -m, 4.36, 0.089, step + 0.09, seal)
        shape(floorX, ledge - 0.409, -m, 4.04, 0.055, step + 0.13, basalt)
        const sx = mid - s * 1.061
        shape(sx, ledge - 1.06, -m - 0.63, 0.349, 1.53, 0.47, basalt)
        shape(sx - s * 0.19, ledge - 1.06, -m - 0.63, 0.04, 1.312, 0.255, shell)
        line([sx, ledge - 0.808, -m - 0.63], [sx + s * 1.944, ledge - 3.115, -m - 0.63], 0.326, 0.431, slate)
        for (const ds of [-1, 1]) {
          line(
            [sx, ledge - 0.808, -m - 0.63 + ds * 0.228],
            [sx + s * 1.944, ledge - 3.115, -m - 0.63 + ds * 0.228],
            0.126,
            0.041,
            trim,
          )
        }
        const base = ledge - 0.466
        line(
          [sx - s * 0.674, base, -m + 1.22],
          [sx - s * 0.674, ledge - 1.55, -m + 0.21],
          0.192,
          0.136,
          basalt,
        )
        line(
          [sx - s * 0.674, base, -m - 1.22],
          [sx - s * 0.674, ledge - 1.55, -m + 0.21],
          0.192,
          0.136,
          basalt,
        )
        for (const dx of [-1.96, -0.275, 1.94]) {
          const lx = floorX - s * dx
          shape(lx, ledge - 0.48, -m, 0.181, 0.257, step + 0.19, slate)
          shape(lx, ledge - 0.616, -m, 0.122, 0.019, step - 0.08, seal)
          if (dx > 1) shape(lx, ledge - 0.641, -m, 0.065, 0.017, step * 0.69, honey)
        }
        for (let i = 0; i < 5; i++) {
          const dz = -m + (step * (i - 2)) / 5
          shape(floorX, ledge - 0.493, dz, 3.91, 0.148, 0.134, basalt)
          shape(floorX + s * 1.095, ledge - 0.508, dz, 1.317, 0.096, 0.176, slate)
          if (i === 1 || i === 3) lamp(floorX - s * 1.229, ledge - 0.567, dz + 0.144, 1.12, 0.041, white)
        }
        rail(floorX - s * 2.09, ledge, z, floorX - s * 2.09, ledge, z + step)
        for (const dz of [0, step * 0.4, -step * 0.4]) {
          shape(floorX - s * 2.119, ledge - 0.098, -m + dz, 0.102, 0.165, 0.157, shell)
          shape(floorX - s * 2.214, ledge - 0.115, -m + dz, 0.059, 0.061, 0.119, honey)
        }
        post('avionics', mid + s * 0.15, ledge, -m + 0.4, -s * 1.35)
        const wx = floorX - s * 0.905
        if (j === 3 || j === 5) post('officer', wx - s * 0.742, ledge, -m, s * 1.343, j)
        else desk(wx, ledge, -z - 0.95, s * 1.32, s > 0)
        if (titan && j > 3) {
          const upper = ledge + 4.1
          shape(floorX, upper - 0.14, -m, 4.38, 0.28, step + 0.09, basalt)
          rail(floorX - s * 2.09, upper, z, floorX - s * 2.09, upper, z + step)
          post('avionics', mid + s * 0.1, upper, -m, -s * 1.29)
          post('officer', floorX - s * 0.88, upper, -m + 0.56, s * 1.343, j + 3)
        }
      }
      const crown = dy - 0.25
      // Segmented overhead armour and inset conduit runs.
      if (s > 0)
        shape(
          0,
          (high + away[1]) * 0.5 + 0.24,
          -m,
          Math.abs(x) * 2.25,
          0.36,
          Math.hypot(step, high - away[1]) + 0.06,
          seal,
          q.setFromAxisAngle(xAxis, Math.atan2(high - away[1], step)),
        )
      for (let i = 0; i < 4; i++) {
        const dist = 1.58 + i * 0.26
        line(
          [s * dist, high - 0.322, z],
          [s * dist, away[1] - 0.322, z + step],
          0.192,
          0.207,
          i === 0 ? zinc : basalt,
        )
      }
      const skip = 2.94
      shape(s * (skip + 0.36), crown - 0.12, -m, 1.37, 0.44, step - 0.31, basalt)
      shape(s * (skip + 0.365), crown - 0.366, -m, 1.19, 0.09, step - 0.53, seal)
      for (let i = 0; i < 7; i++)
        shape(s * (skip + 0.365), crown - 0.441, -m + (i - 3) * 0.333, 1.034, 0.048, 0.181, slate)
      line([s * 2.86, high - 0.69, z], [s * 2.86, away[1] - 0.69, z + step], 0.05, 0.063, white)
      const p = s * (1.82 + 0.23 * d)
      shape(p, high - 0.37, z, 2.94, 0.642, 0.492, basalt)
      shape(p, high - 0.47, z + 0.223, 2.62, 0.268, 0.139, slate)
      lamp(p, high - 0.484, z + 0.321, 2.145, 0.066, white, 0.331)
    }
    // Vertical inlet seals and hydraulics on the two wing trunks.
    for (let i = 0; i < 3; i++) {
      const x = s * (3.166 + i * 0.191),
        z = -0.21 - i * 0.186
      shape(x, 0.11, z, 0.149, 4.292, 0.263, i === 0 ? shell : basalt)
      for (let j = 0; j < 4; j++) shape(x, -1.159 + j * 0.926, z, 0.19, 0.11, 0.322, slate)
    }
    shape(s * 3.25, 0.95, 1.81, 6.48, 5.87, 0.415, slate)
    shape(s * 2.404, -1.291, 0.028, 3.17, 0.522, 3.61, basalt)
    // Cap the wall ends of the copper returns behind the first row.
    for (let j = 0; j < 2; j++) {
      const d = (j + 0.5) * step
      const at = s * (edge(d) - 0.192)
      line(
        [at + s * 0.31 * step, 2.091, -d - step * 0.51],
        [at - s * 0.31 * step, 2.091, -d + step * 0.51],
        0.417,
        0.791,
        basalt,
      )
      line(
        [at + s * 0.31 * step, 2.242, -d - step * 0.51],
        [at - s * 0.31 * step, 2.242, -d + step * 0.51],
        0.143,
        0.91,
        slate,
      )
    }
    // The cable tray ends aft of the first equipment door.
    const end = s * (tier === 1 ? 2.196 : 2.372)
    shape(end, 1.996, 0.78, 0.957, 0.373, 1.336, basalt)
    shape(end, 2.252, 0.78, 1.02, 0.143, 1.51, zinc)
    shape(s * 2.868, 0.117, 1.34, 0.881, 3.56, 0.28, basalt)
    shape(s * 2.611, 0.11, 1.135, 0.217, 3.37, 0.277, zinc)
    shape(s * 2.5, 0.11, 1.104, 0.037, 3.086, 0.23, seal)
    for (let j = 0; j < 9; j++) {
      const y = -1.023 + 0.26 * j
      shape(s * 2.472, y, 1.127, 0.033, 0.189, 0.155, slate)
      if (j % 2 === 0) shape(s * 2.45, y, 1.145, 0.021, 0.04, 0.13, honey)
    }
    post('avionics', s * 2.317, deckY - 0.44, 0.714, -s * 1.142)
  }
  if (battery) {
    // Leaning safety frames flank the broad gunnery windows.
    for (const s of sides) {
      const foot = [s * 6.528, sill + 0.282, -16.82],
        crown = [s * 9.228, top - 0.26, -16.82]
      const band = (dz, h, w, finish) =>
        line([foot[0], foot[1], foot[2] + dz], [crown[0], crown[1], crown[2] + dz], h, w, finish)
      band(0, 0.429, 0.44, basalt)
      band(0.281, 0.322, 0.168, shell)
      band(0.362, 0.248, 0.084, seal)
      band(0.412, 0.049, 0.035, trim)
      for (let i = 0; i < 6; i++) {
        const x = s * (6.528 + (i + 0.56) * 0.45)
        const y = foot[1] + ((i + 0.56) * (crown[1] - foot[1])) / 6
        shape(x, y, -16.483, 0.422, 0.277, 0.244, slate)
        lamp(x, y, -16.348, 0.196, 0.044, i < 2 ? honey : ice)
      }
      // Recessed armour shutters sit above the gunnery deck. A brass
      // track turns down each side into the reinforced window stanchions.
      const umber = 0x59442e
      const a = [s * 6.5, -2.57, -11.869],
        b = [s * 5.368, 2.306, -11.869]
      const c = [s * 3.405, 3.961, -11.869],
        d = [0, 3.961, -11.869]
      const move = (p, z) => [p[0], p[1], p[2] + z]
      for (const [u, v] of [
        [a, b],
        [b, c],
        [c, d],
      ]) {
        for (const z of [0, -0.81]) {
          line(move(u, z - 0.147), move(v, z - 0.147), 0.432, 0.545, seal)
          line(move(u, z + 0.112), move(v, z + 0.112), 0.371, 0.173, shell)
          line(move(u, z + 0.21), move(v, z + 0.21), 0.301, 0.104, basalt)
          line(move(u, z + 0.264), move(v, z + 0.264), 0.167, 0.048, umber)
          line(move(u, z + 0.308), move(v, z + 0.308), 0.036, 0.026, trim)
        }
      }
      for (const [x, y] of [
        [4.386, 3.1335],
        [5.368, 2.306],
        [3.405, 3.961],
        [5.913, -0.043],
        [6.222, -1.373],
      ]) {
        shape(s * x, y, -12.275, 0.578, 0.387, 1.628, slate)
        shape(s * x, y, -11.45, 0.442, 0.328, 0.071, basalt)
        lamp(s * x, y + 0.034, -11.393, 0.278, 0.081, honey, 0.231)
        for (const sign of sides) shape(s * x + sign * 0.113, y - 0.062, -11.397, 0.053, 0.043, 0.071, zinc)
      }
      for (let j = 0; j < 7; j++) {
        const x = s * (0.212 + 0.477 * j)
        shape(x, 4.142, -12.244, 0.412, 0.58, 1.325, slate)
        shape(x, 4.118, -11.5, 0.435, 0.429, 0.148, basalt)
        if (j !== 3) shape(x, 4.162, -11.404, 0.214, 0.097, 0.074, trim)
        else lamp(x, 4.128, -11.388, 0.379, 0.052, honey)
      }
      for (let k of [-1, 1]) {
        line(
          [s * 4.248, 3.287, -12.218 + k * 0.428],
          [s * 7.38, 3.901, -16.412 + k * 0.428],
          0.195,
          0.26,
          slate,
        )
        line(
          [s * 4.248, 3.196, -12.218 + k * 0.428],
          [s * 7.38, 3.811, -16.412 + k * 0.428],
          0.067,
          0.29,
          trim,
        )
        line(
          [s * 5.368, 2.306, -11.946 + k * 0.228],
          [s * 7.389, 2.031, -11.92 + k * 0.228],
          0.225,
          0.354,
          slate,
        )
      }
      rail(s * 1.902, -well, -8.85, s * 2.548, -well, -13.72, 0.902)
    }
  }

  if (carrier) {
    // The carrier has a flight-control balcony for each wing. Join each
    // one to the service passage without spanning the central viewport.
    const silver = 0x9faeaa
    const tide = 0x146772
    for (const s of sides) {
      for (let j = 0; j < 3; j++) {
        const d = 12.79 + 5.113 * j,
          z = -d,
          x = s * (6.664 + j * 0.891),
          y = 1.782 + 0.382 * j
        const front = z + 2.62,
          behind = z - 2.62
        shape(x + s * 3.228, y - 0.219, z, 6.589, 0.443, 5.262, basalt, identity, 1)
        shape(x, y - 0.297, z, 0.173, 0.32, 5.37, silver)
        shape(x - s * 0.11, y - 0.234, z, 0.066, 0.25, 5.3, tide)
        for (const side of [-1, 1]) {
          const a = z + side * 2.338
          shape(x + s * 3.14, y - 0.508, a, 6.689, 0.334, 0.291, slate)
          line([x - s * 0.127, y - 0.529, a], [x + s * 2.377, y - 2.85, a], 0.26, 0.398, basalt)
          line([x - s * 0.21, y - 0.615, a + 0.218], [x + s * 2.277, y - 2.85, a + 0.218], 0.061, 0.044, trim)
          shape(x + s * 2.478, y - 2.766, a, 0.41, 4.784, 0.527, basalt)
          shape(x + s * 2.441, y - 1.34, a + 0.296, 0.423, 2.72, 0.093, shell)
        }
        shape(x + s * 3.22, y - 0.257, front, 6.438, 0.56, 0.183, slate)
        shape(x + s * 3.16, y - 0.212, front + 0.142, 6.401, 0.31, 0.126, seal)
        for (let i = 0; i < 13; i++) {
          const k = x + s * (i * 0.484 + 0.232)
          shape(k, y - 0.214, front + 0.196, 0.423, 0.25, 0.152, i % 4 === 1 ? tide : basalt)
          if (i % 5 === 0) lamp(k, y - 0.211, front + 0.297, 0.268, 0.073, ice, 0.28)
          else shape(k, y - 0.188, front + 0.289, 0.267, 0.038, 0.037, zinc)
        }
        shape(x + s * 1.13, y - 0.482, front + 0.192, 2.27, 0.068, 0.057, white)
        shape(x - s * 0.157, y - 0.237, z, 0.047, 0.037, 4.36, ice)
        for (let i = 0; i < 6; i++) {
          const side = i * 0.627 - 1.55
          shape(x + s * 2.494, y - 0.511, z + side, 4.72, 0.18, 0.475, basalt)
          shape(x + s * 1.048, y - 0.605, z + side, 0.734, 0.021, 0.304, i === 2 ? honey : slate)
        }
        rail(x, y, front, x, y, behind)
        rail(x, y, front, x + s * (j ? 2.125 : 5.71), y, front)
        desk(x + s * 1.435, y, d + 1.693, s * 1.188, true)
        desk(x + s * 2.492, y, d - 1.164, s * 1.214, j !== 1)
        post('officer', x + s * 0.493, y, z - 0.187, s * 1.331, j + 2 * s)
        post('avionics', x + s * 4.633, y, z - 0.573, -s * 1.228)
        // Operators have a standing terminal and overhead task lights
        // beside the carrier landing status board, visible from below.
        const vx = x + s * 0.404
        shape(vx, y + 0.68, z + 0.709, 0.205, 1.36, 0.231, basalt)
        shape(vx, y + 1.093, z + 0.716, 0.724, 0.424, 0.098, seal)
        shape(vx, y + 1.148, z + 0.799, 0.595, 0.139, 0.071, tide)
        lamp(vx, y + 1.102, z + 0.865, 0.536, 0.057, ice, 0.187)
        line(
          [x + s * 0.52, y + 2.242, front - 0.136],
          [x + s * 0.52, y + 2.242, behind + 0.133],
          0.231,
          0.28,
          slate,
        )
        line(
          [x + s * 0.52, y + 2.126, front - 0.576],
          [x + s * 0.52, y + 2.126, behind + 0.577],
          0.067,
          0.159,
          white,
        )
        line(
          [x + s * 0.33, y + 2.39, front - 0.116],
          [x + s * 0.33, y + 2.39, behind + 0.137],
          0.057,
          0.085,
          trim,
        )
        for (const r of [-1, 1]) {
          const end = z + r * 2.38
          shape(x + s * 0.74, y + 2.33, end, 1.557, 0.238, 0.397, basalt)
          line([x, y, end], [x + s * 0.17, y + 2.338, end], 0.13, 0.174, shell)
          line([x + s * 1.422, y, end], [x + s * 1.268, y + 2.344, end], 0.17, 0.254, slate)
          lamp(x + s * 0.522, y + 2.34, end + 0.242, 0.883, 0.057, j === 1 ? honey : ice, 0.26)
        }
        for (let i = 0; i < 12; i++) {
          const z0 = z + 2.231 - i * 0.405
          shape(x - s * 0.128, y - 0.183, z0, 0.154, 0.263, 0.316, i % 3 === 2 ? tide : basalt)
          if (i % 3 !== 0) shape(x - s * 0.214, y - 0.188, z0, 0.05, 0.083, 0.269, i % 4 === 0 ? honey : ice)
        }
        const top = roof(d)
        const head = [x + s * 1.98, top - 0.414, z + 0.06]
        line([x, y, z], head, 0.242, 0.48, basalt)
        line([x - s * 0.08, y, z + 0.25], [head[0] - s * 0.09, head[1], z + 0.25], 0.048, 0.038, silver)
        line([x + s * 0.787, y + 2.215, z + 0.26], [head[0], head[1], z + 0.26], 0.061, 0.064, trim)
      }
      const y = -well + 0.174
      const floorX = s * 5.45
      shape(floorX, y - 0.177, -20.283, 7.526, 0.354, 5.109, basalt, identity, 1)
      for (let i = 0; i < 3; i++) {
        const x = s * (2.653 + i * 2.442)
        desk(x, y, 20.926, s * (i * 0.222), true)
        if (i !== 2) post('officer', x + s * 0.568, y, -18.336, s * 0.36, i + s)
        shape(x, y - 0.156, -17.736, 2.382, 0.321, 0.122, slate)
        lamp(x, y - 0.151, -17.63, 0.913, 0.067, i === 1 ? honey : ice)
      }
      rail(s * 1.769, y, -17.885, s * 1.769, y, -22.71)
    }
  }

  // Capital ships have an intermediate pressure arch and two ranks
  // of stations in the well. Keep an uninterrupted view along the bore.
  if (titan) {
    portal(32, 15.4, 17.05, -4.79, 0.603, true)
    // The flagship's high transverse watch connects the two upper
    // galleries. Its underside clears the centre of the sight line.
    const height = 6.59,
      span = 14.04,
      distance = 19.18
    const front = -distance + 1.295,
      rear = -distance - 1.295
    const rim = 0xbe9b63,
      alloy = 0x8b7455
    shape(0, height - 0.157, -distance, span * 2, 0.314, 2.606, basalt, identity, 1)
    shape(0, height - 0.302, front, span * 2, 0.269, 0.245, seal)
    shape(0, height - 0.38, rear, span * 2, 0.332, 0.174, slate)
    rail(-span, height, front, span, height, front, 1.02)
    rail(-span, height, rear, span, height, rear, 0.918)
    for (let i = -8; i <= 8; i++) {
      const x = i * 1.644
      shape(x, height - 0.186, front + 0.078, 1.578, 0.288, 0.202, i % 3 ? slate : alloy)
      shape(x, height - 0.282, front + 0.186, 1.542, 0.044, 0.049, rim)
      shape(x, height - 0.154, front + 0.195, 1.248, 0.095, 0.064, seal)
      shape(x, height - 0.412, -distance, 0.108, 0.203, 2.766, zinc)
      shape(x, height - 0.411, -distance - 0.429, 1.549, 0.082, 1.211, slate)
      shape(x, height - 0.396, -distance + 0.742, 1.516, 0.214, 0.539, basalt)
      if (i % 2 === 0) lamp(x, height - 0.157, front + 0.236, 0.861, 0.036, honey, 0.118)
      for (const s of sides) {
        shape(x + s * 0.706, height - 0.194, front + 0.232, 0.048, 0.114, 0.024, zinc)
        shape(x + s * 0.717, height - 0.513, -distance + 0.748, 0.072, 0.024, 0.576, trim)
      }
    }
    for (const s of sides) {
      for (let j = 0; j < 3; j++) {
        const x = s * (1.24 + j * 3.097)
        const y = roof(distance) - 0.544
        const z = -distance + 1.592
        shape(x, y, z, 2.31, 0.39, 0.442, slate)
        shape(x, y - 0.242, z, 2.089, 0.14, 0.502, seal)
        shape(x, y - 0.319, z, 1.71, 0.045, 0.336, white)
        for (const k of sides) shape(x + k * 0.772, y + 0.156, z, 0.132, 0.46, 0.471, trim)
        shape(x, height - 0.487, front - 0.24, 1.724, 0.089, 0.263, seal)
        shape(x, height - 0.538, front - 0.24, 1.519, 0.028, 0.071, white)
      }
      const x = s * 7.882
      const high = roof(distance)
      for (let j = 0; j < 3; j++) {
        const dx = x + s * j * 1.206
        const at = -distance + (j % 2 ? 0.936 : -0.822)
        line([dx, height - 0.14, at], [dx + s * 2.882, high - 0.16, at], 0.366, 0.53, slate)
        line([dx, height + 0.138, at + 0.256], [dx + s * 2.691, high - 0.166, at + 0.256], 0.105, 0.043, rim)
        line([dx, height + 0.142, at + 0.29], [dx + s * 2.54, high - 0.704, at + 0.29], 0.025, 0.025, honey)
        shape(dx, height - 0.145, at, 0.61, 0.77, 0.803, basalt)
        shape(dx, height - 0.051, at + 0.431, 0.42, 0.46, 0.071, trim)
      }
      // Tie the lower corbels into the window frame and run a pair of
      // conduits out toward the second tier of communications posts.
      const a0 = [s * 6.82, height - 0.43, front - 0.109]
      const a1 = [s * 11.72, 2.866, front - 0.109]
      line(a0, a1, 0.473, 0.66, basalt)
      line([a0[0], a0[1], front + 0.223], [a1[0], a1[1], front + 0.223], 0.082, 0.049, rim)
      for (let i = 0; i < 3; i++) {
        const y = height - 0.526 - i * 0.133
        line(
          [s * (6.11 + 0.221 * i), y, front - 0.272],
          [s * 11.508, y, front - 0.272],
          0.102,
          0.13,
          i === 2 ? trim : slate,
        )
      }
      for (const [i, k] of [1.75, 4.96, 6.557, 10.424].entries()) {
        if (i === 0 && s > 0) continue
        post(
          'officer',
          s * k,
          height,
          -distance + (i % 2 ? -0.197 : 0.582),
          s * (i % 2 ? 1.74 : 0.561),
          s * 3 + i,
        )
      }
      desk(s * 3.304, height, distance - 0.414, s * 0.361, s > 0)
    }
    post('officer', 0.396, height, -distance + 0.21, -0.68, 1.066)

    for (const s of sides) {
      for (const z of [-24.6, -32, -39.4]) {
        const x = s * (5.32 - 0.32 * z)
        const y = roof(-z)
        line([x, -4.96, z], [x, y, z], 0.88, 0.76, basalt)
        line([x - s * 0.49, -4.91, z + 0.36], [x - s * 0.49, y - 0.63, z + 0.36], 0.14, 0.19, trim)
        line([x - s * 3.28, y - 1.28, z], [x, y - 6.93, z], 0.67, 0.69, slate)
        for (let i = 0; i < 5; i++) {
          shape(x - s * 0.15, 0.29 + i * 1.44, z + 0.57, 0.89, 0.36, 0.291, shell)
          lamp(x - s * 0.15, 0.29 + i * 1.44, z + 0.76, 0.627, 0.064, i === 3 ? warning : ice, 0.26)
        }
      }
      // A shallow wing overhangs the lower stations.
      for (let bay = 0; bay < 4; bay++) {
        const d = 16.16 + bay * 5.19,
          x = s * (4.98 + d * 0.36)
        const y = 2.61 + 0.016 * d
        const za = -d + 2.63,
          zb = -d - 2.63
        shape(x + s * 2.57, y - 0.261, -d, 5.52, 0.522, 5.39, slate)
        shape(x, y - 0.116, -d, 0.42, 0.33, 5.36, zinc)
        shape(x - s * 0.219, y - 0.264, -d, 0.033, 0.044, 4.25, trim)
        rail(x, y, za, x, y, zb)
        desk(x + s * 1.22, y, d + 0.98, s * 1.51, bay !== 0)
        post('officer', x + s * 0.604, y, za - 1.258, s * 0.726, 2 * bay + s)
        for (const w of [-1, 1]) {
          shape(x + s * 0.72, y - 0.603, -d + w * 1.54, 1.253, 0.214, 0.827, seal)
          lamp(x + s * 0.21, y - 0.729, -d + w * 1.54, 0.529, 0.047, white, 0.21)
        }
        line([x - s * 0.074, y - 0.51, za - 0.32], [x + s * 3.35, -1.222, za - 0.32], 0.34, 0.61, slate)
        line([x - s * 0.087, y - 0.64, za + 0.013], [x + s * 3.34, -1.312, za + 0.013], 0.048, 0.033, trim)
      }
      for (let i = 0; i < 2; i++) {
        const d = 21.4 + i * 6.8
        const y = -well + 0.26 * i
        const span = i === 0 ? 7.45 : 11.5
        shape(s * (2.08 + span * 0.5), y - 0.22, -d, span, 0.43, 4.86, basalt, identity, 1)
        shape(s * (2.08 + span * 0.5), y - 0.036, -d + 2.44, span, 0.071, 0.128, slate)
        for (let j = 0; j < (i ? 5 : 3); j++) {
          const x = s * (3.4 + j * 2.13)
          desk(x, y, d + 0.42, s * (0.15 + 0.097 * j), j !== 1 || s < 0)
          if (j % 2 === 0) {
            const z = -d + 1.71
            shape(x, y + 0.575, z, 0.84, 1.15, 0.59, basalt)
            shape(x, y + 1.31, z, 0.957, 0.376, 0.68, slate)
            shape(x, y + 1.31, z + 0.343, 0.834, 0.247, 0.081, seal)
            for (let k = 0; k < 4; k++) {
              shape(x - 0.294 + k * 0.182, y + 1.337, z + 0.388, 0.14, 0.039, 0.028, k === 0 ? honey : ice)
              shape(x - 0.294 + k * 0.182, y + 1.26, z + 0.388, 0.14, 0.024, 0.028, zinc)
            }
          } else post('officer', x + s * 0.71, y, -d + 1.627, s * 0.003, j)
        }
        rail(s * 2.09, y, -d + 2.42, s * 2.09, y, -d - 2.36)
      }
      for (let i = 0; i < 8; i++) {
        const d = 9.52 + i * 3.55
        line(
          [s * 1.24, -well + 0.016, -d],
          [s * 1.24, -well + 0.016, -d - 3.18],
          0.017,
          0.037,
          i % 3 === 1 ? honey : slate,
        )
        shape(s * 1.89, -well + 0.026, -d, 0.16, 0.02, 0.062, white)
      }
    }
  }

  // A bridge well ahead of the remountable pilot's station.
  for (const s of sides) {
    const arm = s * 0.47
    shape(arm, -0.919, -1.008, 0.474, 0.107, 0.453, basalt)
    for (let j = 0; j < 8; j++) {
      shape(s * (0.287 + j * 0.058), -0.856, -1.038, 0.039, 0.054, 0.295, j === 3 ? slate : seal)
      shape(s * (0.287 + j * 0.058), -0.823, -1.084, 0.017, 0.013, 0.106, j === 3 ? trim : slate)
    }
    shape(s * 0.482, -0.798, -0.968, 0.512, 0.022, 0.034, shell)
    shape(s * 0.483, -0.777, -0.973, 0.284, 0.014, 0.027, s === 1 ? honey : ice)
    if (command) {
      for (let i = 0; i < 3; i++) {
        const x = s * (4.381 + i * 2.126)
        shape(x, frontY - 0.116, -far + 0.129, 2.088, 0.216, 0.214, slate)
        lamp(x, frontY - 0.074, -far + 0.241, 1.12, 0.027, ice, 0.139)
      }
    }
  }
  // Central equipment spine over the wing stations.
  for (let i = 0; i < depth / 2; i++) {
    const d = i * 2,
      y = roof(d)
    shape(0, y, -d, 3, 0.88, 2.08, basalt)
    shape(0, y - 0.475, -d, 2.67, 0.16, 1.58, slate)
    shape(0, y - 0.59, -d, 2.31, 0.108, 1.45, seal)
    for (const s of sides) {
      shape(s * 1.214, y - 0.619, -d, 0.052, 0.05, 1.28, i % 2 === 0 ? honey : zinc)
      for (let j = 0; j < 4; j++) shape(s * (0.251 + 0.239 * j), y - 0.662, -d, 0.142, 0.09, 1.254, slate)
    }
    if (i % 2 === 1) {
      shape(0, y - 0.819, -d, 2.477, 0.281, 1.019, basalt)
      lamp(0, y - 0.81, -d + 0.54, 1.89, 0.047, honey, 0.165)
    }
  }
  // A signal gallery on either side of the flagship's command well.
  if (titan)
    for (const s of sides) {
      for (let i = 0; i < 4; i++) {
        const x = s * (5.08 + 1.77 * i),
          z = -5.09 - 2.836 * i
        const h = 1.16 + i * 0.266
        const b = [x - s * 0.27, h + 0.11, z + 0.66],
          c = [x + s * 1.91, h + 0.376, z - 2.207]
        line(b, c, 0.412, 0.286, seal)
        line([b[0], b[1] - 0.164, b[2]], [c[0], c[1] - 0.164, c[2]], 0.036, 0.341, honey)
        for (let j = 0; j < 8; j++) {
          const xx = x + s * (j * 0.272 - 0.211),
            zz = z + 0.439 - j * 0.358
          shape(
            xx,
            h + 0.08 + j * 0.034,
            zz,
            0.128,
            0.091,
            0.167,
            j === 2 ? warning : j % 2 === 0 ? ice : slate,
          )
        }
        line([x + s * 0.18, h + 0.163, z], [x + s * 0.18, h + 1.61, z - 0.422], 0.19, 0.381, basalt)
        shape(x, h + 0.225, z, 0.79, 0.193, 1.12, zinc)
        lamp(x, h + 0.036, z + 0.604, 0.51, 0.029, white, 0.239)
      }
    }
  // Tactical table and its raised rim.
  const table = titan ? 13.1 : carrier ? 12.4 : battery ? 9.4 : command ? 11.58 : 6.88
  const radius = titan ? 2.47 : carrier ? 2.09 : battery ? 1.31 : command ? 1.75 : 0.83
  const floor = -well + (titan ? 1.32 : 1.102)
  for (let i = 0; i < 24; i++) {
    const t = (i * Math.PI) / 12
    const x = Math.sin(t) * radius,
      z = Math.cos(t) * radius - table
    q.setFromAxisAngle(axis.set(0, 1, 0), t)
    shape(x, floor - 0.27, z, 0.26 * radius, 0.66, 0.24, slate, q)
    shape(x, floor + 0.088, z, 0.255 * radius, 0.104, 0.34, seal, q)
    shape(x, floor + 0.146, z, 0.233 * radius, 0.015, 0.061, i % 6 === 0 ? honey : ice, q)
    shape(x, floor - 0.117, z, 0.186 * radius, 0.077, 0.26, seal, q)
    if (i % 3 === 0) shape(x, floor - 0.117, z, 0.137 * radius, 0.013, 0.27, honey, q)
  }
  shape(0, floor - 0.61, -table, radius * 1.43, 1.11, radius * 1.46, basalt)
  return { blocks, stations, glows, table, radius, floor, depth, top, width }
}
