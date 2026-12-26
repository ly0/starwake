// Three related but distinct growth habits. Unit horizontal radius,
// rooted foot below y=0 and living tips no higher than y=1. Lower
// resolutions keep the same stems and shelf outlines. Discard fine
// polyps before reducing a whole colony to its distant silhouette.
const { sin, cos, PI, max, min, sqrt } = Math
const turn = 2 * PI
export const growthForms = ['table', 'staghorn', 'fold', 'tier', 'antler', 'lobes', 'canopy']

// Branch topology is inherited within a patch but each colony has a
// different age. Never choose a variant from the current detail level.
export function profileOf({ kind, phase }) {
  return kind === 0 ? (phase < 0.36 ? 0 : phase < 0.73 ? 3 : 6) : kind + (phase < 0.51 ? 0 : 3)
}

export function corallum(kind, lod) {
  const xyz = [],
    pigment = [],
    faces = [],
    parts = []
  const fine = lod === 0,
    reduced = lod === 2
  function vertex(x, y, z, shade, rim = 0) {
    xyz.push(x, y, z)
    pigment.push(shade, shade * (0.79 + 0.21 * rim), shade * (0.59 + 0.41 * rim), rim)
    return xyz.length / 3 - 1
  }
  // Counter-clockwise contours viewed from above. Each tip is closed
  // with a single vertex so a grazing beam cannot enter a hollow branch.
  function skin(n, walls, top, limit = 2, origin) {
    parts.push({ first: xyz.length / 3, sides: n, rows: walls.length, limit, origin })
    let last
    for (const ring of walls) {
      const row = xyz.length / 3
      for (let i = 0; i < n; i++) ring((turn * i) / n)
      if (last !== undefined)
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n
          faces.push(last + i, last + j, row + i, last + j, row + j, row + i)
        }
      last = row
    }
    const crown = top()
    for (let i = 0; i < n; i++) faces.push(last + i, last + ((i + 1) % n), crown)
  }
  function buttress(w, h) {
    const profile = reduced
      ? [
          [-1.76, 1.27, 0.14],
          [0.06, 0.99, 0.43],
          [h, 0.76, 0.48],
        ]
      : [
          [-1.76, 1.24, 0.14],
          [0.023, 1.06, 0.32],
          [h * 0.38, 0.74, 0.47],
          [h, 0.85, 0.55],
        ]
    skin(
      reduced ? 5 : 10,
      profile.map(([y, r, s]) => (a) => {
        const b = w * r * (1 + 0.2 * sin(4 * a + 0.8 * y) + 0.088 * cos(3 * a))
        vertex(cos(a) * b, y, -sin(a) * b, s)
      }),
      () => vertex(0, h + 0.017, 0, 0.56),
    )
  }
  function horn(x, y, z, dx, dy, dz, r, base, n, limit = 2) {
    const trace =
      (t, f, l, w = 0) =>
      (a) => {
        const g = t * (1.29 - 0.29 * t)
        const b = r * f * (1 + 0.1 * sin(3 * a + 4 * y))
        vertex(x + dx * g + b * cos(a), y + t * dy, z + dz * g - b * sin(a), l, w)
      }
    const rings = [trace(0, 1, base)]
    if (fine) rings.push(trace(0.53, 0.836, 0.83))
    rings.push(trace(0.87, 0.575, 1.18, 0.48))
    if (fine) rings.push(trace(0.973, 0.37, 1.34, 0.78))
    skin(n, rings, () => vertex(x + dx, y + dy, z + dz, 1.45, 0.94), limit, limit < 2 ? [x, y, z] : undefined)
  }
  function table() {
    buttress(0.285, 0.48)
    function shelf(x, z, r, h, bias, az) {
      // The stalk widens into a fluted underside. Run the same
      // radial notches along the underside, lip and upper surface.
      function step(a, u, v) {
        const b = a + az
        const edge =
          kind === 0
            ? 1
            : 0.91 + 0.098 * sin(3 * b + 0.73) + 0.07 * cos(5 * b - 0.44) - 0.065 * sin(6 * b + 4)
        const d =
          edge *
          u *
          r *
          (0.94 + 0.058 * sin(3 * b) + 0.043 * sin(7 * a + 1.7) + 0.029 * cos(11 * b) + 0.019 * sin(17 * a))
        const y =
          h +
          r * (v + (kind === 6 ? 0.104 * u * u - 0.068 : 0)) +
          d * (0.032 * sin(4 * a) + 0.029 * sin(2 * b) + bias * cos(a))
        return [x + d * cos(a), y, z - d * sin(a)]
      }
      const tiers = reduced
        ? [
            [0.188, -0.404, 0.3],
            [1.017, 0.065, 1.32, 0.85],
            [0.79, 0.079, 0.88],
          ]
        : [
            [0.168, -0.43, 0.26],
            [0.51, -0.139, 0.47],
            [0.925, -0.024, 0.6],
            [1, 0.037, 1.24, 0.87],
            [0.973, 0.088, 1.49, 0.9],
            [0.86, 0.08, 1.09, 0.12],
            [0.53, 0.058, 0.84],
            [0.21, 0.041, 0.75],
          ]
      skin(
        reduced ? 15 : fine ? 45 : 21,
        tiers.map(([u, v, l, tip = 0]) => (a) => {
          const j = 0.5 + 0.5 * cos(13 * a + u)
          vertex(...step(a, u, v), l * (0.91 + 0.132 * j), tip * (kind === 3 ? 0.74 : 0.9))
        }),
        () => vertex(x, h + 0.025 * r, z, 0.67),
      )
      if (!fine) return
      for (let i = 0; i < r * r * 139; i++) {
        const a = 2.39996 * i + az,
          d = 0.21 + 0.713 * sqrt(i / (r * r * 139))
        const [ex, ey, ez] = step(a, d, 0.021)
        horn(
          ex,
          ey,
          ez,
          0.042 * r * d * cos(a),
          r * (0.143 + 0.033 * cos(14 * a)),
          -0.042 * r * d * sin(a),
          0.032 * r,
          0.86,
          4,
          0,
        )
      }
    }
    if (kind === 0) {
      shelf(-0.034, 0.011, 0.98, 0.711, 0.031, 0.13)
      horn(0.062, 0.014, 0.077, 0.31, 0.365, 0.317, 0.153, 0.39, reduced ? 3 : fine ? 9 : 6)
      shelf(0.37, 0.4, 0.421, 0.451, -0.058, 1.78)
    } else if (kind === 3) {
      // A windward shelf has lost the radial symmetry of the youngest
      // form. One side grows around the lightwell of the upper deck.
      shelf(-0.108, 0.04, 0.92, 0.634, -0.089, 0.86)
      horn(0.04, 0.12, 0.04, 0.382, 0.424, 0.244, 0.176, 0.42, reduced ? 3 : fine ? 9 : 6)
      shelf(0.438, 0.284, 0.52, 0.498, 0.139, 1.14)
      shelf(-0.263, -0.165, 0.517, 0.818, -0.031, 2.24)
    } else {
      // Fan of overlapping scrolls. Every lateral stalk touches the
      // main foot, including on the distant mesh.
      for (let i = 0; i < 4; i++) {
        const a = 2.4 * i - 0.4
        const dx = 0.411 * cos(a),
          dz = 0.426 * sin(a),
          y = 0.388 + i * 0.105
        const r = 0.641 - i * 0.039
        horn(0.031, 0.004, -0.024, dx - 0.031, y - 0.051, dz + 0.024, 0.162, 0.32, reduced ? 3 : fine ? 8 : 4)
        shelf(dx, dz, r, y, 0.14 * cos(a), a)
      }
      shelf(0.038, -0.047, 0.427, 0.847, 0.017, 2.718)
    }
  }
  // Keep the number, angle and reach of all parent branches on distant
  // meshes. Widen them to carry the combined silhouette of the tiny shoots.
  function grove() {
    if (kind === 4) {
      buttress(0.385, 0.284)
      // Slender antlers rise from low forks. All the secondary stems
      // start inside a parent cross section, never at its tip.
      for (let i = 0; i < 18; i++) {
        const a = 2.39996 * i + 0.34
        const d = 0.18 + 0.77 * sqrt(i / 18)
        const x = d * cos(a),
          z = d * sin(a),
          h = 0.966 - 0.283 * d + 0.064 * sin(7 * a)
        horn(
          x * 0.22,
          0.107,
          z * 0.22,
          x * 0.761,
          h - 0.107,
          z * 0.761,
          reduced ? 0.16 : fine ? 0.091 : 0.112,
          0.57,
          reduced ? 3 : fine ? 6 : 4,
        )
        if (reduced) continue
        for (let k = 0; k < 5; k++) {
          const t = 0.24 + 0.105 * k,
            u = 0.22 + 0.761 * t * (1.29 - 0.29 * t),
            y = 0.107 + (h - 0.107) * t
          const b = a + 2.39996 * k - 0.842
          const dx = cos(b) * 0.188,
            dz = sin(b) * 0.188,
            dy = min(0.963 - y, 0.329 + 0.037 * sin(7 * b))
          horn(x * u, y, z * u, dx, dy, dz, fine ? 0.056 : 0.073, 0.74, fine ? 5 : 3, 1)
          if (fine) {
            horn(
              x * u + dx * 0.57,
              y + 0.48 * dy,
              z * u + dz * 0.57,
              -dz * 0.37,
              min(0.203, 0.99 - y - 0.48 * dy),
              dx * 0.37,
              0.034,
              0.88,
              4,
              0,
            )
          }
        }
      }
      return
    }
    buttress(0.44, 0.34)
    for (let i = 0; i < 23; i++) {
      const a = 2.39996 * i
      const radius = 0.155 + 0.729 * sqrt(i / 23),
        cx = cos(a),
        cz = -sin(a)
      const high = 0.98 - 0.35 * radius * radius - 0.104 * (0.5 + 0.5 * sin(a * 3))
      const x = cx * radius,
        z = cz * radius
      const f = 0.34,
        h = 0.132 + 0.063 * sin(7 * a)
      horn(
        x * f,
        h,
        z * f,
        x * 0.65,
        high - h,
        z * 0.65,
        reduced ? 0.193 : fine ? 0.129 : 0.145,
        0.47,
        reduced ? 3 : fine ? 6 : 4,
      )
      if (reduced) continue
      // A side shoot leaves the parent just below a fork. Successive
      // branches turn a little more than one third of a revolution.
      for (let j = 0; j < 4; j++) {
        const m = a + 2.4 * j + 0.84
        const t = 0.26 + 0.107 * j,
          q = f + 0.65 * t * (1.29 - 0.29 * t)
        const y = h + (high - h) * t
        const u = 0.189 + 0.022 * sin(5 * m)
        const dx = u * cos(m),
          dz = -u * sin(m)
        const rise = min(0.975 - y, (high - h) * (0.62 - 0.089 * j))
        horn(x * q, y, z * q, dx, rise, dz, fine ? 0.081 : 0.093, 0.56, fine ? 5 : 3, 1)
        if (fine && j < 3)
          horn(
            x * q + dx * 0.59,
            y + rise * 0.49,
            z * q + dz * 0.59,
            0.113 * cos(m + 1.32),
            rise * 0.53,
            -0.113 * sin(m + 1.32),
            0.045,
            0.68,
            4,
            0,
          )
      }
    }
  }
  function fold() {
    buttress(0.57, 0.31)
    // Fleshy, meandering valleys over a massive dome. Each fold
    // returns on itself in the same place at every level of detail.
    function mound(x, z, width, y, h, b) {
      const rings = []
      const m = reduced ? 4 : fine ? 17 : 8
      for (let j = 0; j < m; j++) {
        const p = (j / m) * 1.86 - 0.33
        rings.push((a) => {
          const fold =
            0.5 + 0.5 * cos(15 * (cos(p) * sin(a + b) + 0.123 * sin(4 * a - 3 * p) + 0.136 * cos(7 * p)))
          const rock = 0.887 + 0.061 * sin(3 * a + b + 2 * p) + 0.052 * cos(5 * a - 3 * p) + 0.065 * fold
          const r = cos(p) * rock * width * (reduced ? 1.034 : 1)
          const crest = 0.026 * cos(p) * (fold - 0.46 + sin(6 * a + 7 * p))
          const bright = (0.63 + 0.38 * sin(p)) * (0.81 + 0.23 * fold)
          vertex(x + r * cos(a), y + h * (sin(p) + crest), z - r * sin(a), bright, 0.19 * fold)
        })
      }
      skin(reduced ? 13 : fine ? 42 : 22, rings, () => vertex(x, y + h, z, 1, 0.17))
    }
    if (kind === 2) {
      mound(0, 0, 1, 0.226, 0.722, 1.41)
    } else {
      mound(-0.15, 0.055, 0.769, 0.221, 0.723, 2.07)
      for (let i = 0; i < 4; i++) {
        const a = 2.4 * i - 0.29
        mound(0.499 * cos(a), 0.51 * sin(a), 0.504 - i * 0.031, 0.259, 0.438 - 0.042 * i, a)
      }
    }
  }
  ;[table, grove, fold][kind % 3]()
  return {
    parts,
    lod,
    positions: new Float32Array(xyz),
    colors: new Float32Array(pigment),
    indices: new Uint16Array(faces),
  }
}

// Each full ring folds onto one of the lower-resolution rings. Use the
// same angular mapping on every row, including across the seam. Retained
// triangles then have exactly the indices of the next mesh; the rest are
// degenerate. Extra shoots contract to their own attachment points.
export function reefParents(shape, lower) {
  const pins = new Int32Array(shape.positions.length / 3)
  let k = 0
  for (const { first, sides, rows, limit } of shape.parts) {
    if (limit < lower.lod) {
      pins.fill(-1, first, first + sides * rows + 1)
      continue
    }
    const target = lower.parts[k++]
    for (let i = 0; i < rows; i++) {
      const height = Math.round((i * (target.rows - 1)) / (rows - 1))
      const base = target.first + height * target.sides
      for (let j = 0; j < sides; j++)
        pins[first + i * sides + j] = base + (Math.round((j * target.sides) / sides) % target.sides)
    }
    pins[first + rows * sides] = target.first + target.rows * target.sides
  }
  return pins
}
