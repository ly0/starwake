// Small loose plates are below the clearance of the aircraft. The
// surveyed outcrops above them still use the authoritative height map.
// Each radial ring runs clockwise viewed from above (+Y).
import * as T from 'three'
import { jitter, tau } from './crust.js'

export function spalls(seed, ice = false, lava = false) {
  let k = seed + 913
  const noise = () => jitter(++k)
  const vertices = [],
    colors = [],
    normals = []
  const a = new T.Vector3(),
    b = new T.Vector3()
  function face(p, q, r, light) {
    a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2])
    b.set(r[0] - p[0], r[1] - p[1], r[2] - p[2])
    a.cross(b).normalize()
    const tint = light * (1 + 0.091 * noise())
    for (const v of [p, q, r]) {
      vertices.push(...v)
      const pigment = tint * Math.min(1.11, 0.4 + 0.71 * Math.max(0, v[1] / 0.114))
      colors.push(pigment, pigment * (1 + 0.119 * v[1]), pigment)
      normals.push(a.x, a.y, a.z)
    }
  }
  function fragment(sides, x, z, width, depth, h, tilt, shade) {
    const outer = [],
      rim = [],
      cap = []
    const ridge = noise() * 0.112
    for (let i = 0; i < sides; i++) {
      const u = ((i + 0.14 * noise()) * tau) / sides
      const d = 1 + 0.182 * noise()
      const dx = Math.cos(u) * width * d,
        dz = Math.sin(u) * depth * d
      const hh = h * (0.846 + 0.129 * noise() + (ridge * dx) / width)
      outer.push([x + dx * 0.84, -0.67 * h, z + dz * 0.84])
      rim.push([x + dx, hh * (0.264 + 0.084 * noise()), z + dz])
      const lip = ice ? 0.233 : lava ? 0.534 : 0.642
      cap.push([x + dx * lip + tilt * width, hh, z + dz * lip])
    }
    const center = [x + tilt * width, h, z]
    const bottom = [x, -0.679 * h, z]
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides
      face(bottom, outer[i], outer[j], shade * 0.72)
      for (const [low, high] of [
        [outer, rim],
        [rim, cap],
      ]) {
        face(low[i], high[i], high[j], shade)
        face(low[i], high[j], low[j], shade)
      }
      face(cap[i], center, cap[j], shade * 1.18)
    }
  }
  if (ice) {
    // Short fins left in groups along wind-packed snow. The fragments
    // are low enough to sit entirely below the aircraft's skid struts.
    fragment(6, 0, 0, 0.142, 0.239, 0.206, 0.56, 0.98)
    fragment(5, -0.112, -0.15, 0.114, 0.095, 0.145, 0.28, 0.85)
    fragment(5, 0.224, -0.043, 0.043, 0.116, 0.135, 0.31, 1.13)
    fragment(4, -0.17, 0.127, 0.076, 0.163, 0.108, 0.34, 1.05)
  } else if (lava) {
    fragment(5, -0.037, 0.007, 0.187, 0.092, 0.139, 0.338, 0.91)
    fragment(6, 0.02, 0.061, 0.122, 0.082, 0.176, -0.194, 1.21)
    fragment(5, -0.172, -0.117, 0.082, 0.066, 0.087, 0.103, 1.07)
    fragment(4, 0.191, 0.128, 0.077, 0.048, 0.096, 0.295, 0.74)
    fragment(4, 0.223, -0.14, 0.089, 0.033, 0.05, 0.132, 0.988)
  } else {
    fragment(8, 0, 0, 0.203, 0.146, 0.158, 0.121, 0.99)
    fragment(5, -0.231, 0.161, 0.084, 0.052, 0.053, 0.042, 1.15)
    fragment(4, 0.247, 0.085, 0.055, 0.042, 0.072, -0.146, 0.78)
    fragment(4, 0.084, -0.245, 0.032, 0.052, 0.047, 0.031, 1.43)
  }
  const g = new T.BufferGeometry()
  for (const [key, data] of [
    ['position', vertices],
    ['normal', normals],
    ['color', colors],
  ])
    g.setAttribute(key, new T.Float32BufferAttribute(data, 3))
  return g
}

export function screePaint(ice = false, lava = false) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: ice ? 0.417 : lava ? 0.613 : 0.818 })
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
  // Match the shadow pass to each chip's taper. Scaling in local
  // coordinates keeps a planted foot, even at a shallow grazing angle.
  m.onBeforeCompile = depth.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vec3 centre=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
      float extent=clamp(length(instanceMatrix[1].xyz),.15,1.05);
      float d=length(centre);
      transformed*=1.-smoothstep(18.+extent*24.,29.+extent*41.,d);
    `,
    )
  }
  return { m, depth }
}
