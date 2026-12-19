// Low-detail fallback mesh while the authoritative contact loads.
import * as T from 'three'

const pearl = 0xf6ebe0,
  fog = 0xb2c5cf,
  steel = 0x72808c,
  slate = 0x323e51
const carbon = 0x131d2b,
  ink = 0x09121e,
  orange = 0xe7782b,
  brass = 0xdda056
const red = 0xb32a27,
  indigo = 0x1a5091,
  mint = 0x8eeeff,
  amber = 0xffbc6c
const tau = 2 * Math.PI
const fleet = new Map()
const hullPaint = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.61, metalness: 0.26 })
hullPaint.onBeforeCompile = (s) => {
  // Object-space panel seams fade below one pixel to keep distant escorts
  // from glittering as their projected size changes along the orbit.
  s.vertexShader =
    'attribute float lamp; varying float vLamp; varying vec2 skinUv;\n' +
    s.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vLamp=lamp;
      vec3 axis=abs(normal);
      skinUv=axis.x>max(axis.y,axis.z)?position.zy:(axis.y>axis.z?position.xz:position.xy);
    `,
    )
  s.fragmentShader =
    'varying float vLamp; varying vec2 skinUv;\n' +
    s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
      vec2 grid=skinUv*vec2(15.3,26.8)+.125;
      vec2 widthPx=max(fwidth(grid),vec2(.006));
      vec2 id=floor(grid);
      vec2 edge=abs(fract(grid)-.5)/widthPx;
      float seam=1.-smoothstep(.04,.85,min(edge.x,edge.y));
      float tint=fract(43.71*fract(dot(id,vec2(.2677,.6781))));
      float detail=1.-smoothstep(.28,.95,max(widthPx.x,widthPx.y));
      totalEmissiveRadiance += vLamp*diffuseColor.rgb;
      diffuseColor.rgb*=1.+detail*(.32*(tint-.5)-.52*seam);
    `,
    )
}

// Cross-sections run from the drive at x=-.5 to the bow at x=+.5.
// All structural and luminous panels are compiled into one draw per hull.
function build(kind) {
  const xyz = [],
    rgb = [],
    lamps = [],
    tint = new T.Color()
  function face(a, b, c, d, col, light) {
    tint.setHex(col)
    for (const v of d ? [a, b, c, a, c, d] : [a, b, c]) {
      xyz.push(...v)
      rgb.push(tint.r, tint.g, tint.b)
      lamps.push(light)
    }
  }
  function skin(paint, sections, light = 0) {
    const n = sections[0].length
    for (let i = 1; i < sections.length; i++) {
      const a = sections[i - 1],
        b = sections[i]
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n
        face(a[j], a[k], b[k], b[j], Array.isArray(paint) ? paint[i - 1] : paint, light)
      }
    }
    for (let k = 1; k < n - 1; k++) {
      const aft = sections[0],
        fore = sections[sections.length - 1]
      face(aft[0], aft[k + 1], aft[k], null, Array.isArray(paint) ? paint[0] : paint, light)
      face(
        fore[0],
        fore[k],
        fore[k + 1],
        null,
        Array.isArray(paint) ? paint[paint.length - 1] : paint,
        light,
      )
    }
  }
  function shape(col, profile, light = 0) {
    skin(
      col,
      profile.map(([x, y, z, h, w]) => [
        [x, y + h, z - 0.66 * w],
        [x, y + h, z + 0.66 * w],
        [x, y + 0.56 * h, z + w],
        [x, y - 0.56 * h, z + w],
        [x, y - h, z + 0.66 * w],
        [x, y - h, z - 0.66 * w],
        [x, y - 0.56 * h, z - w],
        [x, y + 0.56 * h, z - w],
      ]),
      light,
    )
  }
  function panel(col, x, y, z, dx, dy, dz, light = 0) {
    skin(
      col,
      [x - dx * 0.5, x + dx * 0.5].map((a) => [
        [a, y + dy * 0.5, z - dz * 0.5],
        [a, y + dy * 0.5, z + dz * 0.5],
        [a, y - dy * 0.5, z + dz * 0.5],
        [a, y - dy * 0.5, z - dz * 0.5],
      ]),
      light,
    )
  }
  function barrel(col, y, z, profile, light = 0) {
    skin(
      col,
      profile.map(([x, r]) =>
        Array.from({ length: 10 }, (_, i) => {
          const a = ((i + 0.5) * tau) / 10
          return [x, y + r * Math.cos(a), z + r * Math.sin(a)]
        }),
      ),
      light,
    )
  }
  function engine(y, z, r, col) {
    barrel([steel, carbon, slate, steel], y, z, [
      [-0.495, r],
      [-0.47, r * 0.97],
      [-0.46, r * 1.14],
      [-0.395, r * 1.1],
      [-0.315, r * 0.8],
    ])
    barrel(
      col,
      y,
      z,
      [
        [-0.5, 0.72 * r],
        [-0.493, 0.74 * r],
      ],
      1.9,
    )
  }
  if (kind === 'trader') {
    // Orbital tanker with copper pressure vessels and a raised command deck.
    shape(
      [steel, carbon, slate],
      [
        [-0.442, 0, 0, 0.108, 0.16],
        [-0.344, 0, 0, 0.132, 0.195],
        [0.306, 0, 0, 0.072, 0.094],
        [0.443, 0, 0, 0.107, 0.119],
      ],
    )
    shape(
      [fog, pearl, slate, brass],
      [
        [0.23, 0.075, 0, 0.036, 0.075],
        [0.331, 0.099, 0, 0.077, 0.11],
        [0.422, 0.086, 0, 0.081, 0.13],
        [0.468, 0.064, 0, 0.06, 0.108],
        [0.496, 0.027, 0, 0.048, 0.082],
      ],
    )
    panel(slate, 0.349, 0.178, 0, 0.099, 0.052, 0.108)
    panel(pearl, 0.357, 0.202, 0, 0.093, 0.019, 0.136)
    panel(amber, 0.36, 0.189, 0, 0.076, 0.01, 0.116, 1.5)
    panel(carbon, 0.498, 0.026, 0, 0.003, 0.044, 0.104)
    for (let i = -2; i <= 2; i++) panel(mint, 0.499, 0.028, i * 0.018, 0.002, 0.018, 0.011, 1.5)
    panel(fog, 0.329, 0.234, 0.032, 0.006, 0.055, 0.004)
    panel(0xff4227, 0.329, 0.264, 0.032, 0.011, 0.009, 0.009, 1.7)
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const x = i * 0.203 - 0.23,
          z = s * 0.127
        barrel([steel, brass, i === 1 ? pearl : orange, brass, steel], 0.004, z, [
          [x - 0.097, 0.051],
          [x - 0.081, 0.086],
          [x - 0.072, 0.09],
          [x + 0.07, 0.09],
          [x + 0.08, 0.086],
          [x + 0.096, 0.052],
        ])
        for (const d of [-0.046, 0.046])
          barrel(slate, 0.004, z, [
            [x + d - 0.006, 0.092],
            [x + d + 0.006, 0.092],
          ])
        panel(pearl, x, 0.017, z + s * 0.086, 0.102, 0.019, 0.009)
        panel(amber, x, 0.039, z + s * 0.082, 0.061, 0.006, 0.007, 1.6)
      }
      panel(steel, 0.016, -0.097, s * 0.097, 0.658, 0.032, 0.056)
      panel(fog, -0.038, -0.075, s * 0.169, 0.574, 0.018, 0.018)
      for (let k = 0; k < 4; k++) {
        const x = -0.328 + k * 0.201
        panel(steel, x, 0.003, s * 0.161, 0.016, 0.185, 0.059)
        panel(brass, x, 0.085, s * 0.126, 0.025, 0.021, 0.16)
      }
      panel(steel, -0.36, 0.011, s * 0.154, 0.096, 0.277, 0.088)
      panel(pearl, -0.346, 0.144, s * 0.154, 0.103, 0.031, 0.099)
      panel(slate, -0.36, 0.018, s * 0.201, 0.065, 0.21, 0.009)
      for (let k = 0; k < 7; k++)
        panel(
          k === 2 ? mint : fog,
          -0.36,
          0.097 - k * 0.025,
          s * 0.207,
          0.054,
          0.009,
          0.009,
          k === 2 ? 2 : 0,
        )
      panel(fog, 0.389, -0.039, s * 0.117, 0.114, 0.112, 0.04)
      panel(slate, 0.389, -0.027, s * 0.138, 0.107, 0.046, 0.004)
      for (let k = 0; k < 4; k++)
        panel(k % 2 ? mint : amber, 0.345 + k * 0.026, -0.019, s * 0.141, 0.018, 0.013, 0.006, 1.4)
      for (const h of [-0.058, 0.058]) engine(h, s * 0.114, 0.047, mint)
      panel(amber, 0.37, 0.113, s * 0.129, 0.101, 0.011, 0.006, 1.8)
      panel(0xff5123, -0.38, 0.161, s * 0.163, 0.012, 0.012, 0.012, 2)
    }
    panel(slate, -0.013, 0.098, 0, 0.645, 0.034, 0.036)
    for (let i = 0; i < 7; i++)
      panel(i % 2 ? fog : brass, -0.269 + i * 0.088, 0.119, 0, 0.066, 0.018, 0.052)
  } else if (kind === 'pirate') {
    // Twin swept blades around an exposed dark central drive.
    shape(
      [slate, red, carbon, steel],
      [
        [-0.4, 0.01, 0, 0.069, 0.125],
        [-0.23, 0.013, 0, 0.096, 0.118],
        [0.09, 0, 0, 0.058, 0.089],
        [0.19, -0.02, 0, 0.042, 0.054],
        [0.35, -0.042, 0, 0.011, 0.019],
      ],
    )
    engine(0, 0, 0.078, 0xff5431)
    shape(
      [red, ink, red],
      [
        [-0.31, 0.07, 0, 0.016, 0.072],
        [-0.184, 0.099, 0, 0.067, 0.071],
        [-0.084, 0.089, 0, 0.043, 0.056],
        [0.09, 0.064, 0, 0.009, 0.028],
      ],
    )
    for (const s of [-1, 1]) {
      shape(
        [red, carbon, red, slate, steel],
        [
          [-0.45, 0.039, s * 0.31, 0.019, 0.025],
          [-0.18, 0.01, s * 0.218, 0.047, 0.072],
          [0.06, -0.023, s * 0.134, 0.057, 0.06],
          [0.23, -0.034, s * 0.121, 0.045, 0.048],
          [0.34, -0.055, s * 0.124, 0.025, 0.035],
          [0.5, -0.09, s * 0.111, 0.005, 0.009],
        ],
      )
      shape(steel, [
        [-0.39, 0.183, s * 0.133, 0.012, 0.006],
        [-0.2, 0.075, s * 0.112, 0.083, 0.012],
        [-0.081, 0.058, s * 0.102, 0.024, 0.01],
      ])
      panel(0xff4b21, 0.098, -0.009, s * 0.191, 0.089, 0.012, 0.019, 2)
      panel(0xff4b21, -0.446, 0.04, s * 0.311, 0.012, 0.016, 0.053, 1.8)
      panel(0xff6f3c, 0.011, 0.056, s * 0.06, 0.112, 0.017, 0.04, 2)
      for (let k = 0; k < 4; k++)
        panel(
          k === 0 ? orange : slate,
          -0.18 + 0.034 * k,
          0.064 - 0.004 * k,
          s * (0.204 - 0.013 * k),
          0.021,
          0.015,
          0.069,
        )
      panel(0xff4b22, -0.146, 0.126, s * 0.064, 0.066, 0.016, 0.013, 1.8)
    }
  } else {
    const police = kind === 'guard',
      trim = police ? indigo : orange
    shape(
      [carbon, steel, pearl, trim, fog],
      [
        [-0.423, 0, 0, 0.089, 0.099],
        [-0.29, 0, 0, 0.113, 0.134],
        [-0.085, 0.003, 0, 0.127, 0.134],
        [0.27, 0.003, 0, 0.067, 0.074],
        [0.34, 0.002, 0, 0.057, 0.064],
        [0.5, -0.006, 0, 0.022, 0.023],
      ],
    )
    shape(
      [slate, ink, mint],
      [
        [0.004, 0.102, 0, 0.02, 0.049],
        [0.065, 0.1, 0, 0.047, 0.061],
        [0.15, 0.084, 0, 0.031, 0.051],
        [0.25, 0.065, 0, 0.004, 0.023],
      ],
    )
    for (const s of [-1, 1]) {
      const w = police ? 0.285 : 0.206
      shape(
        [trim, fog, pearl],
        [
          [-0.443, 0.018, s * w, 0.023, 0.052],
          [-0.287, 0.017, s * (w - 0.056), 0.038, 0.104],
          [-0.181, 0.015, s * 0.134, 0.044, 0.109],
          [0.127, 0.021, s * 0.076, 0.032, 0.047],
        ],
      )
      shape(
        [steel, pearl, trim, fog],
        [
          [-0.413, 0.009, s * w, 0.043, 0.05],
          [-0.263, 0.015, s * w, 0.06, 0.053],
          [-0.04, 0.009, s * w, 0.047, 0.044],
          [0.028, 0.004, s * w, 0.045, 0.043],
          [police ? 0.192 : 0.104, -0.013, s * w, 0.007, 0.015],
        ],
      )
      shape(trim, [
        [-0.39, 0.14, s * w, 0.015, 0.009],
        [-0.263, 0.084, s * w, 0.043, 0.012],
        [-0.184, 0.065, s * w, 0.019, 0.011],
      ])
      engine(0.012, s * w, 0.039, mint)
      panel(mint, -0.108, 0.021, s * (w + 0.049), 0.098, 0.01, 0.012, 1.7)
      panel(amber, -0.016, 0.09, s * 0.092, 0.085, 0.009, 0.012, 1.5)
      panel(trim, -0.164, 0.088, s * 0.091, 0.158, 0.063, 0.053)
      for (let j = 0; j < 4; j++) panel(slate, -0.22 + j * 0.038, 0.122, s * 0.091, 0.022, 0.009, 0.046)
      panel(carbon, -0.014, 0.027, s * 0.128, 0.174, 0.052, 0.019)
      panel(mint, -0.031, 0.03, s * 0.139, 0.105, 0.009, 0.007, 1.6)
    }
    if (police) {
      shape(indigo, [
        [-0.3, 0.204, 0, 0.014, 0.013],
        [-0.213, 0.148, 0, 0.066, 0.019],
        [-0.068, 0.108, 0, 0.018, 0.017],
      ])
      panel(mint, -0.302, 0.213, 0, 0.012, 0.009, 0.03, 2)
    }
    engine(0, 0, 0.074, mint)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geo.setAttribute('lamp', new T.Float32BufferAttribute(lamps, 1))
  geo.computeVertexNormals()
  return geo
}

function model(kind) {
  if (!fleet.has(kind)) fleet.set(kind, build(kind))
  return fleet.get(kind)
}

export function createVessel(kind) {
  const group = new T.Group()
  group.add(new T.Mesh(model(kind), hullPaint))
  return group
}
