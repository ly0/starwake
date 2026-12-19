// Modelled service aisles in the right wing of each station. Scenery
// follows a fixed dock frame. The service hoists and conveyor carts do not
// add pilots or create independent targets in the exterior simulation.
import * as T from 'three'
import { stars, pigments, starTints } from './galaxy.js'
import { trafficBoard } from './yardboard.js'

const tau = Math.PI * 2
const ash = 0x384456,
  steel = 0x7f8791,
  lead = 0x182432,
  night = 0x070e19,
  chalk = 0xa9b6b3,
  copper = 0xb06b43,
  amber = 0xffb356,
  cyan = 0xa0eaff
function part(rig, build, parent = rig.group) {
  const obj = new T.Group(),
    b = rig.batch(obj)
  build(b, obj)
  b.compile()
  parent.add(obj)
  return obj
}
function structure({ blocks, site, glow, group }) {
  const { add, strut, tube } = blocks,
    { mark, strip, steel: paint } = site
  // Deck datum at the top of the service rail.
  add(lead, 0, -0.36, 0, 7.34, 0.59, 5.6)
  for (let k = -5; k <= 5; k++) {
    const x = k * 0.65
    add(k % 3 === 0 ? ash : lead, x, -0.044, 0, 0.62, 0.084, 5.36)
    for (let n = -4; n <= 4; n++) {
      add(n % 3 ? night : ash, x, -0.003, n * 0.53, 0.36, 0.009, 0.026)
      if (n % 3 === 0) add(mark, x, 0.008, n * 0.53, 0.16, 0.012, 0.022, true)
    }
  }
  for (let s of [-1, 1]) {
    const z = s * 2.77
    add(steel, 0, -0.18, z, 7.13, 0.27, 0.18)
    add(lead, 0, -0.14, z + s * 0.09, 6.95, 0.15, 0.14)
    for (let n = 0; n < 15; n++) {
      const x = -3.16 + n * 0.45
      add(n % 4 ? paint : strip, x, -0.13, z + s * 0.17, 0.39, 0.06, 0.02, n % 4 === 0)
      add(paint, x, 0.24, z, 0.029, 0.59, 0.029)
      if (!(n % 3)) add(steel, x, 0.107, z, 0.083, 0.25, 0.067)
    }
    for (let y of [0.26, 0.53]) tube(y < 0.3 ? steel : paint, [-3.21, y, z], [3.16, y, z], 0.023)
    add(lead, 3.41 * s, -0.39, 0, 0.38, 1.27, 5.6)
    strut(ash, [3.31 * s, -0.8, 2.48], [4 * s, -2.11, 2.48], 0.31, 0.37)
    strut(ash, [3.31 * s, -0.8, -2.48], [4 * s, -2.11, -2.48], 0.31, 0.37)
    add(ash, s * 3.22, 3.36, -2.24, 0.26, 7.92, 0.74)
    add(paint, s * 3.22, 3.76, -1.86, 0.19, 7.09, 0.12)
    add(strip, s * 3.22, 3.83, -1.76, 0.042, 6.08, 0.07, true)
    for (let k = 0; k < 12; k++) add(lead, s * 3.22, 0.84 + k * 0.54, -1.66, 0.31, 0.067, 0.3)
    strut(steel, [s * 3.22, 5.26, -2.24], [s * 1.67, 7.13, -2.24], 0.23, 0.49)
    glow(group, s * 3.17, 5.37, -1.7, strip, 1.48, 0.28, 0.78)
  }
  for (let i = -2; i <= 2; i++) {
    add(steel, 0, 6.75 + i * 0.15, -2.12, 6.44, 0.053, 0.31)
    add(i % 2 ? night : paint, 0, 0.7 + i * 0.171, -2.17, 6.44, 0.093, 0.35)
  }
}

function container(b, base, x, y, z, hue, side = 1) {
  const { add } = b
  add(hue, x, y, z, 1.38, 0.57, 0.65)
  add(lead, x, y + 0.294, z, 1.365, 0.041, 0.69)
  for (let sign of [-1, 1]) {
    add(ash, x + sign * 0.686, y, z, 0.05, 0.548, 0.639)
    add(lead, x, y + 0.233 * sign, z + 0.337, 1.4, 0.065, 0.043)
    for (let t = 0; t < 5; t++)
      add(ash, x + sign * 0.72, y - 0.178 + t * 0.094, z, 0.054, 0.035, 0.57)
  }
  for (let i = 0; i < 10; i++)
    add(i === 0 || i === 9 ? base : ash, x - 0.67 + i * 0.149, y, z + 0.34, 0.032, 0.503, 0.03)
  add(0xddd9ca, x + side * 0.36, y, z + 0.359, 0.42, 0.169, 0.025)
  add(night, x + side * 0.359, y, z + 0.377, 0.35, 0.041, 0.015)
  add(base, x - 0.29 * side, y, z + 0.359, 0.13, 0.133, 0.02, true)
}
function shipping(rig) {
  trafficBoard(rig)
  const { blocks: b, site, motions } = rig,
    { add, strut } = b
  const cases = [0x825043, 0x59737e, 0xb27949, 0xd74829, 0x4e728d, 0x757867]
  for (let i = 0; i < 3; i++) {
    const z = -1.6 + i * 1.328
    for (let h = 0; h < 2 + (i % 2); h++) {
      for (let j = 0; j < 4; j++) {
        if (i === 2 && h === 1 && j < 3) continue
        container(
          b,
          h === 0 ? cyan : site.mark,
          -2.32 + j * 1.548,
          0.334 + h * 0.65,
          z,
          cases[(i * 7 + h * 2 + j + site.id) % 6],
        )
      }
    }
  }
  for (let sign of [-1, 1]) {
    const u = sign * 3
    add(site.steel, u, 2.96, 1, 0.34, 5.96, 0.65)
    add(ash, u, 2.96, 0.71, 0.5, 5.89, 0.34)
    add(lead, u, 2.9, 1.29, 0.45, 5.72, 0.19)
    for (let k = 0; k < 14; k++) {
      add(
        k % 4 === 0 ? site.strip : steel,
        u,
        0.38 + k * 0.369,
        1.435,
        0.38,
        0.073,
        0.14,
        k % 4 === 0,
      )
    }
    strut(chalk, [u, 3.61, 1], [1.73 * sign, 5.51, 1], 0.18, 0.27)
    add(lead, 0, 5.49, 1 + sign * 0.54, 6.75, 0.481, 0.256)
    add(site.steel, 0, 5.24, 1 + sign * 0.54, 6.82, 0.12, 0.38)
    add(site.strip, 0, 5.56, 1 + sign * 0.678, 6.71, 0.046, 0.062, true)
    for (let i = -9; i <= 9; i++) {
      const x = i * 0.338
      add(steel, x, 5.52, 1 + sign * 0.68, 0.026, 0.246, 0.081)
      if (i % 3 === 0) add(ash, x, 5.64, 1, 0.061, 0.23, 1.034)
    }
  }
  const trolley = part(rig, ({ add, tube }) => {
    add(ash, 0, 5.1, 1, 1.87, 0.5, 1.52)
    add(site.steel, 0, 4.89, 1, 1.6, 0.31, 1.32)
    add(lead, 0, 5.07, 1.711, 1.32, 0.22, 0.18)
    for (let i = -4; i <= 4; i++)
      add(i % 2 ? site.mark : site.strip, i * 0.14, 5.08, 1.82, 0.106, 0.039, 0.036, true)
    for (let x of [-0.861, 0.861]) tube(steel, [x, 4.71, 0.3], [x, 4.71, 1.7], 0.145)
  })
  const cable = part(rig, ({ tube }) => {
    for (let s of [-1, 1])
      for (let z of [0.78, 1.35]) tube(steel, [0.58 * s, 0, z], [0.58 * s, 1, z], 0.022)
  })
  const hook = part(rig, (b) => {
    b.add(site.steel, 0, 0.451, 1.07, 1.64, 0.23, 1.02)
    for (let i = -4; i <= 4; i++)
      b.add(
        i % 2 ? night : site.mark,
        i * 0.16,
        0.454,
        1.589,
        0.09,
        0.16,
        0.036,
        true,
        [0, 0, -0.28],
      )
    for (let s of [-1, 1]) b.add(ash, 0.69 * s, 0.267, 1.01, 0.133, 0.299, 0.81)
    container(b, site.strip, 0, 0, 1.06, 0x9d432f)
  })
  motions.push((t, s) => {
    const call = s.scene.lines?.[0]
    const a = tau * (t * 0.062 + (call ? (call.epoch % 211) / 211 : 0))
    const x = 1.79 * Math.tanh(1.67 * Math.sin(a)),
      y = 1.72 + 1.71 * (1 - Math.sin(a) ** 6)
    trolley.position.x = x
    hook.position.set(x, y, 0)
    cable.position.set(x, y + 0.53, 0)
    cable.scale.y = 4.83 - y - 0.53
  })
}

export function workplace(bay) {
  const group = new T.Group()
  group.position.set(8.67, -1.63, -8.95)
  bay.group.add(group)
  const blocks = bay.batch(group)
  const rig = { ...bay, blocks, group }
  structure(rig)
  const spot = new T.PointLight(bay.site.strip, 35, 10, 2)
  spot.position.set(-1.45, 5.42, 3.72)
  group.add(spot)
  const fit = [null, shipping, hearth, shipyard, cryo, solar, academy]
  fit[bay.site.role]?.(rig)
  blocks.compile()
}

// Short-lived filings are ejected with a spread in speed. Their altitude
// evolves ballistically in dock units. The shader discards particles below
// the catwalk rather than letting them drift through the floor.
function spray(rig, start, color, height, velocity, parent = rig.group) {
  const count = 117
  const geo = new T.BufferGeometry()
  const seeds = new Float32Array(count * 3)
  for (let i = 0; i < seeds.length; i++) seeds[i] = ((i * 1759 + i * i * 3 + 11) % 4931) / 4931
  geo.setAttribute('position', new T.BufferAttribute(seeds, 3))
  const t = { value: 0 }
  const sparks = new T.Points(
    geo,
    new T.ShaderMaterial({
      uniforms: {
        time: t,
        tint: { value: new T.Color(color) },
        speed: { value: velocity },
        ground: { value: -height },
      },
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `uniform float speed,time,ground;
      varying float intensity;
      void main(){
        float age=fract(time*(1.2+position.z)+position.x);
        float phi=position.y*6.283;
        vec3 dir=vec3(sin(phi),position.x*.92,cos(phi));
        vec3 at=dir*(age*speed*(.43+position.z));
        at.y-=5.5*age*age;
        intensity=(1.-age)*smoothstep(ground,ground+.22,at.y)*(.44+.56*position.x);
        gl_PointSize=1.4+2.45*intensity;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(at,1.);
      }`,
      fragmentShader: `uniform vec3 tint;varying float intensity;
    void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(tint*1.82,intensity*(1.-smoothstep(.12,.5,r)));}`,
    }),
  )
  sparks.frustumCulled = false
  sparks.position.set(...start)
  parent.add(sparks)
  rig.motions.push((clock, s) => {
    sparks.visible = !s.saver
    t.value = clock
  })
}
function hearth(rig) {
  const { blocks, group, site, motions, glow } = rig
  const { add, tube, strut } = blocks
  const lava = 0xff6a26,
    white = 0xffdaa7
  for (let s of [-1, 1]) {
    const x = 1.96 * s,
      z = -0.59
    // Refractory shells with bands, cooling fins, inspection windows
    // and a hot metal runner underneath.
    tube(lead, [x, 0.12, z], [x, 5.08, z], 0.91)
    tube(steel, [x, 4.71, z], [x, 6.61, z], 0.51)
    for (let j = 0; j < 7; j++) {
      const y = 0.42 + j * 0.685
      tube(j === 4 ? site.steel : ash, [x, y, z], [x, y + 0.45, z], 1.039)
      tube(j % 2 === 0 ? lava : copper, [x, y + 0.45, z], [x, y + 0.55, z], 1.05)
      tube(steel, [x, y + 0.528, z], [x, y + 0.586, z], 1.091)
    }
    for (let i = 0; i < 22; i++) {
      const a = (i * tau) / 22
      const radial = (color, y, w, h, d, depth, lit = false) => {
        add(color, x + Math.sin(a) * depth, y, z + Math.cos(a) * depth, w, h, d, lit, [0, a, 0])
      }
      radial(i % 3 === 0 ? ash : lead, 3.06, 0.074, 4.28, 0.087, 1.11)
      radial(i % 2 ? steel : site.steel, 4.87, 0.22, 0.76, 0.18, 0.79)
      radial(i % 2 ? lava : white, 2.8, 0.11, 1.9, 0.073, 0.722)
      radial(i % 4 === 0 ? markTint(s) : lava, 3.86, 0.13, 0.09, 0.049, 1.04, true)
      radial(i % 3 ? ash : copper, 1.19, 0.135, 0.91, 0.144, 1.08)
      radial(i % 2 ? amber : lava, 0.825, 0.075, 0.32, 0.055, 1.17, true)
    }
    add(ash, x, 0.75, 0.646, 1.38, 1.12, 0.64)
    add(lead, x, 0.752, 1.006, 1.11, 0.89, 0.11)
    add(lava, x, 0.728, 1.077, 0.885, 0.665, 0.095, true)
    add(white, x, 0.688, 1.133, 0.711, 0.473, 0.035, true)
    add(lava, x, 0.403, 1.68, 0.57, 0.111, 1.55, true)
    add(white, x, 0.47, 1.68, 0.37, 0.035, 1.55, true)
    for (let a of [-1, 1]) {
      add(ash, x + a * 0.39, 0.35, 1.62, 0.18, 0.41, 1.7)
      strut(steel, [x + a * 0.4, 1.28, 0.8], [x + a * 0.4, 0.45, 1.51], 0.16, 0.15)
    }
    for (let n = 0; n < 3; n++) {
      const u = x + s * (n * 0.128 + 1.04)
      tube(n === 1 ? copper : steel, [u, 0.11, -0.3], [u, 5.66, -0.3], 0.064)
      tube(steel, [u, 5.66, -0.3], [x, 5.66, -0.59], 0.094)
    }
    glow(group, x, 1, 1.25, lava, 4.4, 2.75, 0.77)
    glow(group, x, 1, 1.27, white, 5.33, 0.31, 0.91)
    spray(rig, [x, 0.97, 1.34], amber, 0.5, 1.45)
  }
  // Vertical pour from the crucible to a moving casting bed.
  tube(ash, [0, 3.59, 1.03], [0, 6.6, 1.03], 0.664)
  for (let j = 0; j < 6; j++) {
    const y = 3.63 + j * 0.201
    tube(j % 2 === 0 ? copper : lead, [0, y, 1.03], [0, y + 0.135, 1.03], 0.835)
  }
  for (let k = 0; k < 10; k++) {
    const a = (k * tau) / 10
    strut(
      ash,
      [0.746 * Math.sin(a), 3.74, 1.03 + 0.746 * Math.cos(a)],
      [0.21 * Math.sin(a), 3.11, 1.03 + 0.21 * Math.cos(a)],
      0.39,
      0.21,
    )
  }
  const jet = part(rig, ({ add }) => {
    add(white, 0, 1.97, 1.03, 0.131, 2.55, 0.13, true)
    add(lava, 0, 1.97, 1.01, 0.182, 2.55, 0.139, true)
  })
  const shimmer = glow(group, 0, 1.68, 1.13, lava, 0.99, 5.77, 0.62)
  glow(group, 0, 3.06, 1.16, amber, 2.8, 0.88, 0.81)
  add(lead, 0, 0.42, 1.13, 1.43, 0.78, 1.42)
  add(lava, 0, 0.84, 1.13, 1.09, 0.05, 1.3, true)
  glow(group, 0, 0.92, 1.18, lava, 4.7, 3.8, 0.93)
  spray(rig, [0, 0.97, 1.04], lava, 0.94, 2.94)
  const heat = new T.PointLight(0xff6723, 40, 9, 2)
  heat.position.set(0, 1.22, 1.96)
  group.add(heat)
  motions.push((t) => {
    const flicker = 0.14 * Math.sin(t * 29.11) + 0.19 * Math.sin(t * 19.63)
    shimmer.material.opacity = 0.65 + flicker
    heat.intensity = 31 + 20 * flicker
    jet.scale.x = 1 + flicker
  })
}
const markTint = (s) => (s < 0 ? 0xffb25c : 0xff9157)

// A frigate-sized keel held clear of the deck. The sign of X is also the
// direction of launch on the assembly line. Half-fitted panels expose the
// polygon frames, conduits and warp spine under the armour.
function shipyard(rig) {
  const { blocks: b, site, group, glow, motions } = rig
  const { add, strut, tube } = b
  const p = site.steel,
    lit = 0x7cdfff
  const axis = 2.56
  for (let s of [-1, 1]) {
    add(lead, 0, 0.19, 1.94 * s, 6.4, 0.34, 0.456)
    add(0x557584, 0, 0.33, 1.94 * s, 6.45, 0.17, 0.33)
    add(amber, 0, 0.4, 1.71 * s, 6.44, 0.037, 0.047, true)
    for (let i = -9; i <= 9; i++)
      add(i % 4 === 0 ? p : ash, i * 0.34, 0.46, s * 1.94, 0.061, 0.109, 0.48)
    for (let x of [-1.92, 0.34, 2.13]) {
      add(ash, x, 0.376, s * 1.18, 0.84, 0.71, 0.489)
      strut(p, [x, 0.25, s * 1.41], [x, 2.02, s * 0.41], 0.298, 0.37)
      strut(steel, [x - 0.14, 0.39, s * 1.69], [x - 0.14, 1.87, s * 0.75], 0.092)
      tube(steel, [x + 0.142, 0.49, s * 1.69], [x + 0.142, 2.04, s * 0.59], 0.057)
      add(lead, x, 1.96, s * 0.494, 0.59, 0.24, 0.38, false, [s * 0.36, 0, 0])
      for (let i = -2; i <= 2; i++)
        add(
          i % 2 ? amber : lead,
          x + 0.087 * i,
          0.526,
          s * 1.436,
          0.066,
          0.193,
          0.03,
          true,
          [0, 0, 0.37],
        )
    }
    for (let x of [-2.78, 2.78]) {
      add(ash, x, 2.73, s * 1.85, 0.253, 5.09, 0.421)
      add(p, x, 2.14, s * 1.85, 0.299, 1.26, 0.445)
      add(cyan, x, 3.42, s * 1.85, 0.252, 0.11, 0.48, true)
      strut(steel, [x, 4.45, s * 1.85], [x, 5.24, s * 1.12], 0.124)
      add(steel, x, 5.23, 0, 0.24, 0.15, 4.08)
    }
    add(lead, 0, 5.42, 1.85 * s, 6.75, 0.37, 0.48)
    add(steel, 0, 5.2, 1.85 * s, 6.84, 0.21, 0.3)
    add(lit, 0, 5.04, 1.85 * s, 6.78, 0.061, 0.12, true)
    add(p, 0, 5.44, 2.1 * s, 6.26, 0.11, 0.05)
    glow(group, 0.31, 4.97, 1.8 * s, lit, 6.8, 0.32, 0.7)
  }
  add(lead, 0, axis, 0, 5.19, 0.52, 0.62)
  tube(ash, [-2.34, axis, 0], [2.43, axis, 0], 0.48)
  // Keel, aft fairings, a much thinner shield at the bow.
  const frames = [
    1.02, 0.92, 0.89, 0.85, 0.84, 0.87, 0.82, 0.78, 0.73, 0.71, 0.69, 0.58, 0.55, 0.49, 0.36, 0.25,
    0.17,
  ]
  const corner = (j, k, r = 1) => {
    const a = ((k + 0.5) * tau) / 10
    return [
      -2.36 + j * 0.334,
      axis + 0.867 * Math.sin(a) * r * frames[j],
      1.064 * Math.cos(a) * r * frames[j],
    ]
  }
  for (let i = 0; i < frames.length; i++) {
    for (let k = 0; k < 10; k++) {
      strut(i % 3 ? steel : p, corner(i, k), corner(i, k + 1), 0.081, 0.1)
      if (!i) continue
      const closed = i < 4 || i > 10 || k === 2 || k === 7
      strut(
        k === 9 || k === 4 ? chalk : lead,
        corner(i - 1, k, 0.873),
        corner(i, k, 0.873),
        0.05,
        0.065,
      )
      if (closed) {
        const a = ((k + 1) * tau) / 10,
          r = (frames[i] + frames[i - 1]) * 0.506
        add(
          (i === 3 || i === 12 || k === 4) && i !== 1 ? p : i % 3 ? chalk : steel,
          -2.527 + i * 0.334,
          axis + 0.822 * Math.sin(a) * r,
          1.026 * Math.cos(a) * r,
          0.329,
          0.565 * r,
          0.108,
          false,
          [-a, 0, 0],
        )
      } else if (k % 2 === 0)
        strut(ash, corner(i - 1, k, 0.984), corner(i, k + 1, 0.984), 0.051, 0.044)
    }
  }
  for (let s of [-1, 1]) {
    for (let j = -1; j <= 1; j++)
      tube(
        j === 0 ? copper : steel,
        [-2.41, axis + j * 0.118, s * 0.522],
        [1.345, axis + j * 0.118, s * 0.51],
        0.045,
      )
    add(lead, -1.65, axis - 0.015, s * 0.951, 1.475, 0.5, 0.49)
    add(p, -1.59, axis + 0.053, s * 1.182, 1.17, 0.22, 0.147)
    add(steel, -1.2, axis + 0.27, s * 0.954, 0.66, 0.108, 0.38)
    for (let j = 0; j < 10; j++)
      add(
        j === 2 || j === 7 ? cyan : lead,
        -2.11 + j * 0.104,
        axis + 0.05,
        s * 1.263,
        0.058,
        0.138,
        0.035,
        j === 2 || j === 7,
      )
    add(lead, 1.815, axis + 0.564, s * 0.25, 0.831, 0.243, 0.49, false, [0, 0, -0.084])
    for (let j = -2; j <= 2; j++)
      add(cyan, 1.74 + 0.139 * j, axis + 0.63 - 0.012 * j, s * 0.51, 0.094, 0.057, 0.041, true)
    for (let j of [0, 1]) {
      const y = axis - 0.263 + 0.528 * j,
        z = 0.414 * s
      tube(ash, [-2.83, y, z], [-2.03, y, z], 0.279)
      for (let i = 0; i < 4; i++)
        tube(i % 2 ? steel : lead, [-2.8 + i * 0.107, y, z], [-2.751 + i * 0.107, y, z], 0.307)
      add(cyan, -2.841, y, z, 0.037, 0.252, 0.247, true)
      glow(group, -2.88, y, z, lit, 1.03, 0.42, 0.47)
    }
  }
  const welder = part(rig, ({ add, strut, tube }, holder) => {
    add(lead, 0, 5.05, 0, 0.671, 0.235, 4.34)
    for (let s of [-1, 1]) {
      add(p, 0, 5.25, s * 1.82, 0.655, 0.55, 0.62)
      add(chalk, 0, 5.32, s * 2.14, 0.387, 0.142, 0.05)
      add(amber, 0, 5.34, s * 2.185, 0.263, 0.062, 0.047, true)
      strut(steel, [0, 4.88, s * 1.34], [0, 4.27, s * 1.77], 0.319, 0.244)
      tube(ash, [-0.22, 4.27, s * 1.77], [0.22, 4.27, s * 1.77], 0.23)
      strut(p, [0, 4.28, s * 1.77], [0, 3.57, s * 1.16], 0.197, 0.228)
      strut(lead, [0, 3.63, s * 1.27], [0, 3.09, s * 0.731], 0.103)
      tube(steel, [0, 3.6, s * 1.24], [0, 3.27, s * 0.902], 0.116)
      spray(rig, [0, 3.06, s * 0.783], 0xc3f4ff, 2.79, 2.64, holder)
      glow(holder, 0, 3.06, s * 0.807, lit, 1.87, 1.8, 0.91)
      glow(holder, 0, 3.06, s * 0.819, 0xf2ffff, 3.39, 0.136, 1)
    }
  })
  const arc = new T.PointLight(0x60c4ff, 19, 4, 2)
  arc.position.set(0, 3.28, 1.04)
  welder.add(arc)
  motions.push((t) => {
    welder.position.x = -0.215 + 1.061 * Math.sin(0.45 * t)
    arc.intensity = 13 + 4 * Math.sin(t * 19) + 6 * Math.sin(t * 34)
  })
}

// Long drops from paired chillers collect in a thin layer of cold vapour.
// Use camera-facing caps in the same depth buffer as the catwalks.
function condensate(rig) {
  const n = 190,
    fields = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    fields.set(
      [((i * 13 + 3) % 7) - 3, ((97 * i) % 197) / 197, (((i + 51) * 277) % 379) / 379],
      i * 3,
    )
  }
  const geo = new T.BufferGeometry(),
    t = { value: 0 }
  geo.setAttribute('position', new T.BufferAttribute(fields, 3))
  const fog = new T.Points(
    geo,
    new T.ShaderMaterial({
      uniforms: { time: t },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `varying float density;
    uniform float time;
    void main(){
      float a=fract(position.y+time*.14);
      float r=position.z*6.283;
      vec3 loc=vec3(position.x*.74+sin(r)*(.12+.48*a),.17+1.17*exp(-5.*a)+a*.48*position.y,1.31+cos(r)*(.21+a*.96)+.31*a);
      vec4 p=modelViewMatrix*vec4(loc,1.);
      density=sin(3.14159*a)*(.21-.18*a);
      gl_PointSize=clamp(1070.*(.46+a*.93)/max(1.,-p.z),2.,156.);
      gl_Position=projectionMatrix*p;
    }`,
      fragmentShader: `varying float density;
    void main(){
      vec2 p=gl_PointCoord-.5;
      float v=1.-smoothstep(.02,.5,length(p*vec2(1.,1.43)));
      gl_FragColor=vec4(.48,.89,.98,v*v*density);
    }`,
    }),
  )
  fog.frustumCulled = false
  rig.group.add(fog)
  rig.motions.push((clock, s) => {
    t.value = clock
    fog.visible = !s.saver
  })
}
function cryo(rig) {
  const { blocks: b, site, glow, group, motions } = rig
  const { add, tube, strut } = b
  const ice = 0xc2ffff,
    mist = 0x3bdded
  for (let i = -1; i <= 1; i++) {
    const x = i * 2.04,
      z = i ? -0.33 : 0.34,
      y = i ? 3.66 : 4.41
    tube(lead, [x, 0.153, z], [x, y + 0.17, z], 0.825)
    for (let j = 0; j < 28; j++) {
      const phi = (tau * j) / 28,
        s = Math.sin(phi),
        c = Math.cos(phi)
      const ring = (r, hue, at, w, h, d, lit = false) =>
        add(hue, x + s * r, at, z + c * r, w, h, d, lit, [0, phi, 0])
      ring(0.833, j % 3 ? 0x377b8b : 0x99cac7, (y + 1.06) / 2, 0.181, y - 1.22, 0.04)
      if (j % 2 === 0)
        ring(0.862, j % 4 === 0 ? mist : ice, y * 0.49 + 0.61, 0.051, y - 1.68, 0.056, true)
      if (j % 7 === 0) {
        ring(0.92, ash, y / 2 + 0.36, 0.199, y + 0.17, 0.206)
        ring(1.04, site.steel, y / 2 + 0.36, 0.128, y - 0.47, 0.089)
        ring(1.09, ice, 1.63, 0.091, 0.22, 0.05, true)
      }
      strut(
        chalk,
        [x + 0.847 * s, y + 0.09, z + 0.847 * c],
        [x + 0.454 * s, y + 0.43, z + 0.454 * c],
        0.191,
        0.146,
      )
      ring(0.938, j % 3 ? lead : site.steel, 0.54, 0.17, 0.55, 0.22)
      ring(0.986, j % 3 ? steel : mist, 0.95, 0.116, 0.138, 0.053, j % 3 === 0)
      ring(0.982, lead, y - 0.187, 0.134, 0.44, 0.199)
      ring(1.034, j % 3 ? site.steel : ice, y - 0.17, 0.167, 0.051, 0.051, true)
    }
    for (let h of [0.127, 0.738, 1.1, y - 0.38, y + 0.02]) {
      tube(lead, [x, h - 0.081, z], [x, h + 0.069, z], 0.958)
      tube(chalk, [x, h + 0.069, z], [x, h + 0.13, z], 0.985)
    }
    for (let h of [1.38, y - 0.63]) tube(site.steel, [x, h, z], [x, h + 0.135, z], 0.916)
    tube(steel, [x, y + 0.28, z], [x, y + 0.64, z], 0.489)
    for (let s of [-1, 1]) {
      const a = x + 0.214 * s
      tube(lead, [a, y + 0.55, z], [a, 5.63, z], 0.161)
      tube(steel, [a, 5.56, z], [a, 5.56, -2.13], 0.173)
      tube(site.steel, [a, 5.34, z], [a, 5.63, z], 0.213)
      const f = x + 0.448 * s
      tube(chalk, [f, 0.35, z + 0.97], [f, 1.29, z + 0.97], 0.047)
      tube(steel, [f, 1.29, z + 0.976], [f, 1.39, z + 0.54], 0.079)
    }
    add(lead, x, 1.31, z + 0.947, 0.548, 0.421, 0.28)
    add(mist, x, 1.39, z + 1.103, 0.383, 0.112, 0.031, true)
    const shimmer = glow(group, x, 1.51, z + 1.17, mist, 3.44, 1.32, 0.69)
    glow(group, x, y - 0.72, z + 1.05, mist, 3.44, 2.12, 0.43)
    motions.push((t) => {
      shimmer.material.opacity = 0.65 + 0.22 * Math.cos(2.4 * t + i * 3.1)
    })
  }
  for (let j = -3; j <= 3; j++) {
    const x = j * 0.735
    add(lead, x, 0.178, 1.922, 0.62, 0.33, 0.476)
    add(chalk, x, 0.279, 1.922, 0.58, 0.15, 0.466)
    for (let k = -2; k <= 2; k++)
      add(k === 0 ? mist : ash, x + 0.09 * k, 0.385, 1.922, 0.047, 0.07, 0.392, k === 0)
    add(ice, x, 0.161, 2.173, 0.33, 0.035, 0.033, true)
  }
  for (let s of [-1, 1]) {
    rig.lightshaft(group, [s * 1.9, 6.46, 1], [s * 0.91, 1, 0], 2.2, mist, 0.164)
    add(site.steel, s * 1.92, 6.49, 0.86, 1.18, 0.41, 1.26)
    add(ice, s * 1.92, 6.265, 0.86, 0.84, 0.064, 0.94, true)
  }
  condensate(rig)
}

// Horizontal turbines keep the silhouette distinct from navigable gates.
// One common shaft. Three induction drums share the rotation. The phase
// of the field, not the machinery, runs in the reverse direction.
function solar(rig) {
  const { blocks: b, group, site, motions, glow } = rig
  const { add, strut, tube } = b
  const gold = 0xfbc474,
    fire = 0xff812d,
    brass = 0xae7b41,
    ice = 0xc4f7ff
  const height = 2.628
  for (let s of [-1, 1]) {
    const x = s * 2.68
    add(copper, x, 0.287, 0, 1.21, 0.57, 3.62)
    add(lead, x, 0.657, 0, 1.22, 0.24, 3.73)
    for (let k = -3; k <= 3; k++) add(steel, x, 0.502, k * 0.425, 1.24, 0.302, 0.109)
    for (let z of [-1.32, 1.32]) {
      strut(ash, [x, 0.798, z], [s * 2.59, height, 0.07], 0.45, 0.657)
      strut(brass, [s * 2.84, 0.797, z * 1.11], [s * 2.8, height, z * 0.14], 0.128)
      strut(gold, [s * 2.568, 0.99, z * 1.19], [s * 2.52, height, z * 0.207], 0.058, 0.074, true)
    }
    tube(lead, [x - 0.442, height, 0], [x + 0.442, height, 0], 0.848)
    for (let j = -3; j <= 3; j++)
      tube(
        j % 2 ? steel : brass,
        [x + 0.094 * j, height, 0],
        [x + 0.094 * j + 0.035, height, 0],
        0.931,
      )
    for (let j = 0; j < 20; j++) {
      const a = (tau * j) / 20
      add(
        j % 2 ? brass : lead,
        x,
        height + 0.93 * Math.sin(a),
        0.93 * Math.cos(a),
        0.83,
        0.179,
        0.133,
        false,
        [-a, 0, 0],
      )
      add(
        j % 4 ? gold : ice,
        x + 0.474 * s,
        height + 0.681 * Math.sin(a),
        0.681 * Math.cos(a),
        0.062,
        0.113,
        0.12,
        true,
        [-a, 0, 0],
      )
    }
    for (let i = 0; i < 3; i++) {
      const u = x + s * (i - 1) * 0.196
      tube(i === 1 ? copper : steel, [u, height + 0.57, 0], [u, 5.78 - i * 0.152, 0], 0.092)
      tube(i === 1 ? copper : steel, [u, 5.78 - i * 0.152, 0], [u, 5.78 - i * 0.152, -2.17], 0.092)
      tube(brass, [u, 3.75, 0], [u, 4.03, 0], 0.136)
    }
    glow(group, x, height, 0.87, gold, 2, 0.63, 0.72)
  }
  const rotor = part(rig, ({ add, tube }) => {
    tube(lead, [-2.47, 0, 0], [2.47, 0, 0], 0.726)
    for (let i = 0; i < 28; i++) {
      const a = (tau * i) / 28,
        s = Math.sin(a),
        c = Math.cos(a)
      add(i % 7 === 0 ? gold : copper, 0, 0.791 * s, 0.791 * c, 4.81, 0.119, 0.092, i % 7 === 0, [
        -a,
        0,
        0,
      ])
      for (let j = -1; j <= 1; j++) {
        add(i % 4 ? brass : site.steel, j * 1.526, 0.941 * s, 0.941 * c, 1.15, 0.167, 0.31, false, [
          -a,
          0,
          0,
        ])
        add(i % 4 ? fire : ice, j * 1.526, 1.103 * s, 1.103 * c, 1.04, 0.079, 0.054, true, [
          -a,
          0,
          0,
        ])
        for (let u of [-1, 1])
          add(
            i % 3 ? steel : copper,
            j * 1.526 + 0.418 * u,
            1.18 * s,
            1.18 * c,
            0.133,
            0.162,
            0.326,
            false,
            [-a, 0, 0],
          )
      }
    }
  })
  rotor.position.y = height
  for (let j = -1; j <= 1; j++) {
    const x = 1.526 * j
    for (let i = 0; i < 36; i++) {
      const a = (tau * i) / 36,
        s = Math.sin(a),
        c = Math.cos(a)
      const polar = (color, r, at, w, h, d, lit = false) =>
        add(color, at, height + r * s, r * c, w, h, d, lit, [-a, 0, 0])
      for (let k of [-1, 1]) {
        polar(i % 6 === 0 ? chalk : brass, 1.49, x + 0.604 * k, 0.148, 0.281, 0.224)
        polar(gold, 1.585, x + 0.61 * k, 0.056, 0.27, 0.08, true)
      }
      if (i % 6 > 3) continue
      polar(i % 3 ? lead : ash, 1.56, x, 0.99, 0.212, 0.211)
      for (let h = -3; h <= 3; h++)
        polar(h % 3 === 0 ? site.steel : copper, 1.721, x + h * 0.141, 0.102, 0.261, 0.172)
      if (i % 6 === 2) polar(fire, 1.84, x, 0.48, 0.094, 0.074, true)
    }
    add(lead, x, 0.48, 0, 1.411, 0.91, 2.978)
    add(ash, x, 0.64, 0, 1.301, 0.51, 3.32)
    for (let k = -3; k <= 3; k++)
      add(k % 3 ? brass : gold, x + k * 0.147, 0.651, 1.694, 0.073, 0.271, 0.129, k % 3 === 0)
    add(lead, x, 4.611, 0, 1.271, 0.66, 1.128)
    add(brass, x, 4.721, 0.589, 1.184, 0.346, 0.063)
    for (let i = -3; i <= 3; i++)
      add(i % 3 ? gold : ice, x + i * 0.139, 4.731, 0.633, 0.091, 0.133, 0.058, true)
    for (let k of [-1, 1]) {
      const u = x + 0.315 * k
      tube(steel, [u, 4.828, 0], [u, 5.856, 0], 0.214)
      for (let n = 0; n < 6; n++)
        tube(n % 2 ? ash : copper, [u, 4.99 + n * 0.154, 0], [u, 5.121 + n * 0.154, 0], 0.294)
      tube(brass, [u, 5.792, 0], [u, 5.792, -2.32], 0.117)
    }
    glow(group, x, 4.72, 0.761, gold, 1.76, 0.37, 0.68)
    const arc = glow(group, x, height - 0.35, 1.29, fire, 2.97, 3.57, 0.83)
    motions.push((t) => {
      arc.material.opacity = 0.72 + 0.22 * Math.cos(t * 5.52 + j * 1.91)
    })
  }
  const key = new T.PointLight(0xff9536, 33, 7, 2)
  key.position.set(0.2, 2.72, 2.41)
  group.add(key)
  motions.push((t) => {
    rotor.rotation.x = 0.715 * t
    key.intensity = 31 + 8 * Math.cos(t * 3.38)
  })
}

// A teaching instrument on a gimbal, not a live ephemeris. A narrow
// turntable carries the *whole* chart. Bearings and inclinations within
// that frame stay fixed. Planet symbols are deliberately over-sized.
function academy(rig) {
  const { blocks: b, group, site, motions, glow } = rig
  const { add, tube, strut } = b
  const base = 0x676997,
    cream = 0xe1e1dd,
    pen = 0x9791ff,
    sky = 0x9ce8ff
  const star = stars[site.id]
  tube(lead, [0, 0.044, 0], [0, 0.31, 0], 2.16)
  tube(cream, [0, 0.294, 0], [0, 0.415, 0], 2.05)
  tube(site.steel, [0, 0.405, 0], [0, 0.57, 0], 1.96)
  tube(lead, [0, 0.57, 0], [0, 0.65, 0], 1.61)
  tube(ash, [0, 0.62, 0], [0, 0.83, 0], 0.94)
  for (let i = 0; i < 48; i++) {
    const r = (tau * i) / 48,
      c = Math.cos(r),
      s = Math.sin(r)
    add(i % 6 ? chalk : site.steel, 2.1 * s, 0.38, c * 2.1, 0.233, 0.211, 0.302, false, [0, r, 0])
    add(i % 6 ? sky : pen, 1.36 * s, 0.656, c * 1.36, 0.032, 0.025, 0.165, true, [0, r, 0])
    add(i % 3 ? pen : sky, 2.292 * s, 0.382, c * 2.292, 0.18, 0.046, 0.113, true, [0, r, 0])
    if (i % 3 === 0)
      strut(cream, [0.32 * s, 1.28, 0.32 * c], [0.78 * s, 0.767, 0.78 * c], 0.136, 0.091)
  }
  const level = 3.39
  add(night, 0, 3.92, -2.53, 6.35, 6.36, 0.33)
  for (let j = -9; j <= 9; j++) add(j % 3 ? lead : ash, j * 0.31, 3.97, -2.35, 0.029, 6.15, 0.055)
  for (let s of [-1, 1]) {
    const u = 2.79 * s
    add(base, u, 0.38, 0, 0.61, 0.73, 2.16)
    add(lead, u, 0.74, 0, 0.61, 0.217, 2.36)
    for (let z of [-1, 1]) {
      strut(chalk, [u, 0.8, z], [u, 3.37, 0], 0.174, 0.168)
      strut(pen, [u - 0.016, 0.97, z * 1.09], [u - 0.016, 3.31, z * 0.14], 0.061, 0.081, true)
    }
    tube(ash, [u - 0.293, level, 0], [u + 0.293, level, 0], 0.242)
    for (let n = 0; n < 3; n++) {
      const x = s * (0.77 + n * 0.837),
        z = 2.249 - (n + 0.3) ** 2 * 0.069
      add(lead, x, 0.544, z, 0.159, 0.95, 0.146)
      add(chalk, x, 1.03, z, 0.773, 0.114, 0.446, false, [0.261, 0, 0])
      add(ash, x, 1.125, z, 0.682, 0.076, 0.377, false, [0.261, 0, 0])
      for (let m = -2; m <= 2; m++)
        add(
          m % 2 ? pen : sky,
          x + m * 0.115,
          1.178,
          z,
          0.094,
          0.017,
          m === 1 ? 0.163 : 0.27,
          true,
          [0.261, 0, 0],
        )
    }
  }
  const rim = (angle, r) => [r * Math.cos(angle), level + r * Math.sin(angle), 0]
  for (let i = 0; i < 96; i++) {
    const a = (i * tau) / 96,
      n = ((i + 1) * tau) / 96
    strut(i % 6 ? base : cream, rim(a, 2.61), rim(n, 2.61), 0.138, 0.248)
    strut(pen, rim(a, 2.502), rim(n, 2.502), 0.031, 0.035, true)
    strut(i % 6 ? cream : amber, rim(a, 2.73), rim(a, i % 6 ? 2.794 : 2.945), 0.022, 0.05, true)
  }
  rig.lightshaft(group, [0, 1.196, 0], [0, level + 0.38, 0], 1.094, pen, 0.44)
  glow(group, 0, 1.19, 0, pen, 2.21, 0.51, 0.95)
  const axis = new T.Group()
  axis.position.y = level
  axis.rotation.set(0.437, -0.388, 0.067, 'YXZ')
  group.add(axis)
  const skyMap = part(
    rig,
    ({ add, strut }, g) => {
      const globe = (tint, rad, x, y, z, amount) => {
        const orb = new T.Mesh(
          new T.SphereGeometry(rad, 24, 16),
          new T.MeshStandardMaterial({
            color: tint,
            emissive: tint,
            emissiveIntensity: amount,
            roughness: 0.62,
          }),
        )
        orb.position.set(x, y, z)
        g.add(orb)
      }
      const lamp = star.star === 5 ? 0xffba56 : new T.Color(starTints[star.star]).getHex()
      globe(star.star === 5 ? 0x050711 : lamp, 0.221, 0, 0, 0, star.star === 5 ? 0 : 1.58)
      glow(g, 0, 0, 0, lamp, 2.28, 1.69, 0.89)
      glow(g, 0, 0, 0, lamp, 3.42, 0.13, 0.83)
      const pages = star.bodies.slice(0, star.planets)
      const measure = ([x, y, z]) => Math.hypot(x, y, z)
      const max = Math.max(
        ...pages.map(measure),
        ...star.gates.map((i) => {
          const v = star.ways[i]
          return Math.hypot(v[0], v[1], v[6])
        }),
      )
      const min = Math.min(...pages.map(measure))
      const dial = (r) => 0.476 + (1.879 * Math.log(Math.max(r, min) / min)) / Math.log(max / min)
      const plot = (x, y, z) => {
        const d = Math.hypot(x, y, z),
          k = dial(d) / d
        return [x * k, z * k, -y * k]
      }
      for (const [j, body] of pages.entries()) {
        const v = plot(...body),
          r = dial(measure(body)),
          rho = 0.089 + Math.min(0.089, body[3] / 704000)
        const tint = new T.Color(pigments[star.ways[j + 5][4]]).getHex()
        const a = Math.atan2(-v[2], v[0])
        const elev = Math.asin(v[1] / r)
        const circle = (p) => {
          const along = r * Math.cos(p) * Math.cos(elev),
            across = r * Math.sin(p)
          return [
            along * Math.cos(a) - across * Math.sin(a),
            r * Math.cos(p) * Math.sin(elev),
            -along * Math.sin(a) - across * Math.cos(a),
          ]
        }
        globe(tint, rho, ...v, 0.542)
        glow(g, ...v, tint, rho * 6.5, rho * 5.9, 0.71)
        for (let i = 0; i < 84; i++)
          strut(
            j + 5 === site.host ? amber : 0x7296cb,
            circle((i * tau) / 84),
            circle(((i + 1) * tau) / 84),
            0.011,
            0.012,
            true,
          )
        if (body[3] > 19000)
          for (let k = 0; k < 32; k++) {
            const disc = (i) => [
              v[0] + 1.64 * rho * Math.cos((tau * i) / 32),
              v[1] + 0.31 * rho * Math.sin((tau * i) / 32),
              v[2] - 1.64 * rho * Math.sin((tau * i) / 32),
            ]
            strut(tint, disc(k), disc(k + 1), 0.027, 0.025, true)
          }
      }
      for (const n of star.gates) {
        const v = star.ways[n],
          p = plot(v[0], v[1], v[6])
        const [x, y, z] = p
        strut(0x537ba3, p, [x, y + 0.24, z], 0.01, 0.01, true)
        add(sky, x, y + 0.275, z, 0.113, 0.115, 0.102, true, [0, 0.57, Math.PI / 4])
        glow(g, x, y + 0.275, z, sky, 0.495, 0.51, 0.53)
      }
    },
    axis,
  )
  const l = new T.PointLight(0x7a81ff, 19, 7, 2)
  l.position.set(0, level, 0)
  group.add(l)
  motions.push((t) => {
    skyMap.rotation.y = 0.071 * t
  })
}
