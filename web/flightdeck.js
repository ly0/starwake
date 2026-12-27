import * as T from 'three'
import { installTrim } from './inlay.js'
import { panelGuard } from './panelguard.js'
import { instruments } from './deckmeters.js'

// Local dimensions are in the baked airframe coordinates, before scaling.
// The twin consoles share one batch of solid parts and one emissive atlas.
export function flightDeck(node, fitted = false) {
  const group = new T.Group()
  group.name = 'Sandpiper instruments'
  const metal = [],
    colors = [],
    screens = [],
    displays = [],
    uv = []
  const point = new T.Vector3()
  const color = new T.Color()
  const block = new T.BoxGeometry()
  const button = new T.CylinderGeometry(1, 1, 1, 12).rotateX(Math.PI / 2)
  const black = 0x101c28,
    grey = 0x435563,
    edge = 0x82919b,
    orange = 0xdb6e28
  function part(g, x, y, z, w, h, d, shade, tilt = 0, roll = 0) {
    const positions = g.getAttribute('position')
    const rotation = new T.Euler(tilt, 0, roll, 'XYZ')
    color.setHex(shade)
    for (const i of g.index.array) {
      point.fromBufferAttribute(positions, i)
      point.set(point.x * w, point.y * h, point.z * d).applyEuler(rotation)
      metal.push(x + point.x, y + point.y, z + point.z)
      colors.push(color.r, color.g, color.b)
    }
  }
  const box = (...args) => part(block, ...args)
  function plate(x, y, z, w, h, skin, tilt = 0) {
    const cs = Math.cos(tilt),
      sn = Math.sin(tilt)
    function bezel(dx, dy, dz, bw, bh, depth, shade) {
      box(x + dx, y + dy * cs - dz * sn, z + dy * sn + dz * cs, bw, bh, depth, shade, tilt)
    }
    bezel(0, 0, -0.021, w + 0.029, h + 0.031, 0.035, black)
    bezel(0, 0, -0.0065, w + 0.015, h + 0.016, 0.012, grey)
    bezel(0, 0, -0.004, w + 0.005, h + 0.006, 0.006, black)
    bezel(0, h * 0.5 + 0.014, 0, w + 0.028, 0.006, 0.03, grey)
    for (const i of [-1, 1]) {
      bezel(i * (w * 0.5 + 0.012), 0, -0.003, 0.004, h + 0.02, 0.008, edge)
      for (const j of [-1, 1]) {
        const dy = j * (h * 0.5 + 0.007)
        part(button, x + i * (w * 0.5 + 0.008), y + dy * cs, z + dy * sn, 0.0036, 0.0036, 0.004, edge, tilt)
      }
    }
    const [u, v, width, height] = skin
    // Both seats show the same atlas tiles. Pick either screen in place,
    // but read the pilot's copy so the centre pillar cannot mask a digit.
    const primary = displays.find((d) => d.u === u && d.v === v)
    displays.push(primary ?? { u, v, x, y, z, width: w, compass: u >= 776 })
    for (const [a, b] of [
      [0, 0],
      [0, 1],
      [1, 1],
      [0, 0],
      [1, 1],
      [1, 0],
    ]) {
      const dy = (0.5 - b) * h
      screens.push(x + (a - 0.5) * w, y + dy * cs, z + dy * sn)
      uv.push((u + a * width) / 1024, 1 - (v + b * height) / 512)
    }
  }
  for (const x of [-0.435, 0.435]) {
    box(x, 0.782, -3.088, 0.701, 0.144, 0.105, black)
    box(x, 0.727, -3.056, 0.679, 0.018, 0.043, grey)
    plate(x, 0.822, -2.989, 0.291, 0.165, [264, 0, 496, 300], -0.22)
    for (const i of [-1, 1]) {
      plate(x + i * 0.243, 0.818, -3.002, 0.13, 0.145, [i < 0 ? 2 : 784, 1, 238, 296], -0.22)
      // Recessed warning stripes on the panel cheeks.
      box(x + i * 0.334, 0.794, -3.017, 0.022, 0.125, 0.041, black)
      box(x + i * 0.334, 0.829, -2.996, 0.014, 0.035, 0.005, orange)
      box(x + i * 0.334, 0.775, -2.996, 0.014, 0.055, 0.005, grey)
      box(x + i * 0.334, 0.767, -2.992, 0.008, 0.03, 0.004, edge)
    }
    // The existing four square lamps backlight the lower annunciators.
    box(x, 0.622, -3.037, 0.648, 0.157, 0.062, black)
    for (let i = 0; i < 4; i++) {
      const u = x + Math.sign(i - 1.5) * (0.125 + (i === 0 || i === 3 ? 0.087 : 0))
      plate(u, 0.627, -2.981, 0.079, 0.075, [256 * i + 8, 314, 240, 194], -0.095)
      box(u, 0.563, -3.001, 0.071, 0.021, 0.029, grey)
      box(u, 0.568, -2.985, 0.049, 0.006, 0.006, edge)
    }
    for (const i of [-1, 1]) {
      const k = x + i * 0.273
      for (const j of [-1, 1]) {
        const h = 0.623 + j * 0.038
        part(button, k, h, -2.999, 0.034, 0.034, 0.023, grey)
        part(button, k, h, -2.984, 0.027, 0.027, 0.024, black)
        part(button, k, h, -2.971, 0.02, 0.02, 0.004, grey)
        box(k - 0.004 * i, h + 0.005, -2.968, 0.005, 0.018, 0.003, j < 0 ? edge : orange, 0, i * 0.48)
      }
    }
    // Guard the centre stick and bevel the switch housing.
    box(x, 0.682, -2.866, 0.096, 0.045, 0.056, black)
    box(x, 0.703, -2.862, 0.083, 0.012, 0.057, grey)
    for (const side of [-1, 1]) {
      box(x + side * 0.035, 0.686, -2.837, 0.021, 0.028, 0.014, grey)
      box(x + side * 0.035, 0.688, -2.828, 0.014, 0.012, 0.006, side < 0 ? orange : black)
    }
    box(x, 0.537, -3.02, 0.636, 0.023, 0.046, grey)
    for (const i of [-1, 1]) box(x + i * 0.301, 0.537, -2.995, 0.018, 0.012, 0.003, orange)
  }
  // The raised centre switch bank and the guard on the paired levers.
  box(0, 0.676, -2.914, 0.172, 0.094, 0.53, black)
  for (const i of [-1, 1]) {
    box(0.078 * i, 0.72, -2.919, 0.009, 0.029, 0.49, grey)
    for (let k = 0; k < 6; k++) {
      const z = -3.108 + k * 0.054
      box(i * 0.034, 0.727, z, 0.045, 0.012, 0.036, grey)
      box(i * 0.034, 0.742, z, 0.025, 0.023, 0.021, k === 1 ? orange : black, 0.32 * i)
      box(i * 0.034, 0.753, z, 0.019, 0.003, 0.006, edge)
    }
    box(0.034 * i, 0.757, -2.729, 0.019, 0.091, 0.025, grey, -0.22)
    box(0.034 * i, 0.804, -2.739, 0.057, 0.045, 0.072, orange, -0.22)
    box(0.034 * i, 0.824, -2.747, 0.044, 0.009, 0.058, black, -0.22)
  }
  // Inside the two forward bays, fasteners and a recessed strip follow
  // the actual rake and spacing of the pressure canopy.
  const zAxis = new T.Vector3(0, 0, 1)
  function rail(from, to, width) {
    const a = new T.Vector3(...from),
      b = new T.Vector3(...to)
    const axis = b.clone().sub(a)
    const length = axis.length()
    axis.normalize()
    const normal = new T.Vector3(0, -axis.z, axis.y).normalize()
    const q = new T.Quaternion().setFromUnitVectors(zAxis, axis)
    const n = new T.Quaternion().setFromUnitVectors(zAxis, normal)
    function piece(g, where, drop, w, h, d, tint, rotation) {
      const at = a.clone().lerp(b, where).addScaledVector(normal, drop)
      const vertices = g.getAttribute('position')
      color.setHex(tint)
      for (const i of g.index.array) {
        point.fromBufferAttribute(vertices, i)
        point
          .set(point.x * w, point.y * h, point.z * d)
          .applyQuaternion(rotation)
          .add(at)
        metal.push(point.x, point.y, point.z)
        colors.push(color.r, color.g, color.b)
      }
    }
    piece(block, 0.5, width * 0.548, width * 0.821, 0.009, length, grey, q)
    piece(block, 0.5, width * 0.64, width * 0.66, 0.006, length * 0.982, black, q)
    for (const k of [0.07, 0.37, 0.67, 0.95]) {
      piece(block, k, width * 0.7, width * 0.58, 0.005, 0.03, grey, q)
      piece(button, k, width * 0.7 + 0.003, width * 0.165, width * 0.165, 0.004, edge, n)
      piece(button, k, width * 0.7 + 0.006, width * 0.083, width * 0.083, 0.003, black, n)
    }
    for (const k of [0.14, 0.19]) piece(block, k, width * 0.69, width * 0.46, 0.004, 0.019, orange, q)
  }
  rail([0, 0.902, -3.569], [0, 1.297, -2.799], 0.054)
  for (const side of [-1, 1]) rail([side * 0.736, 0.861, -3.569], [side * 0.789, 1.231, -2.799], 0.037)
  block.dispose()
  button.dispose()
  function geometry(values) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(values, 3))
    return g
  }
  const frame = geometry(metal)
  frame.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  frame.computeVertexNormals()
  const shell = new T.Mesh(
    frame,
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.58,
      metalness: 0.38,
      emissive: 0x080f17,
    }),
  )
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d', { alpha: false })
  const atlas = new T.CanvasTexture(canvas)
  atlas.colorSpace = T.SRGBColorSpace
  const faces = geometry(screens)
  faces.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  const meters = new T.Mesh(faces, new T.MeshBasicMaterial({ map: atlas, toneMapped: false }))
  group.add(shell, meters)
  node.add(group)
  const trim = fitted ? installTrim(group) : null
  const probe = new T.Raycaster()
  const pointOnScreen = new T.Vector2()
  let last = -Infinity,
    tick
  return {
    visible(value) {
      group.visible = value
      last = -Infinity
      tick = undefined
    },
    guard: panelGuard(meters),
    panelAt(cam, x, y) {
      probe.setFromCamera(pointOnScreen.set(x, y), cam)
      const hit = probe.intersectObject(meters, false)[0]
      if (!hit) return
      const cover = probe.intersectObject(shell, false)[0]
      if ((cover && cover.distance < hit.distance) || trim?.blocks(probe, hit.distance)) return
      return displays[Math.floor(hit.faceIndex / 2)]
    },
    update(state, t, contact, watching) {
      if (t >= last && t - last < 1 / 24) return
      // While parked the readings can only change with a new fix.
      if (
        state.phase === 'ground' &&
        tick !== undefined &&
        tick === state.tick &&
        t >= last &&
        t - last < 0.25
      )
        return
      last = t
      tick = state.phase === 'ground' && Math.abs(state.vs) < 0.01 ? state.tick : undefined
      instruments(ctx, state, contact, watching)
      atlas.needsUpdate = true
    },
    dispose() {
      trim?.close()
      group.removeFromParent()
      for (const mesh of group.children) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
      atlas.dispose()
    },
  }
}
