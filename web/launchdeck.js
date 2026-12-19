// The service well and cradle stay put. Behind them, a different
// pressure hull, exit shutters and dock machinery sit in the same scene.
import * as T from 'three'
import { workplace } from './pierwork.js'
const tau = Math.PI * 2
const ash = 0x33404c,
  steel = 0x586674,
  ivory = 0xc3c8bd,
  night = 0x0b101a,
  lead = 0x17222c
const profiles = [
  null,
  [16, 10.26, 9.12, 4],
  [8, 10, 7.2, 3],
  [10, 11.3, 8.3, 3],
  [12, 10.45, 8.73, 5],
  [24, 10.03, 9.95, 3],
  [32, 10.7, 9.7, 2],
]
// Coordinates in local dock units. Jointed ribs close the space between
// the rectilinear working decks and the faceted mouth. No jump portal.
function tunnel({ site, blocks, group, glow }) {
  const { role, strip, mark, steel: paint } = site
  const [n, rx, ry, bays] = profiles[role]
  const { add, strut } = blocks
  const step = 15.2 / bays
  const phase = role === 5 ? 0.024 : 0
  const rotation = role === 2 || role === 3 ? Math.PI / n : 0
  const v = (j, r, z) => {
    const a = (j * tau) / n + rotation + phase
    return [(rx + r) * Math.cos(a), 1 + (ry + r) * Math.sin(a), z]
  }
  for (let section = 0; section <= bays; section++) {
    const z = -15.9 - section * step
    const hold = section === 0 || section === bays
    const radius = -section * 0.16
    for (let j = 0; j < n; j++) {
      const bar = (color, r, t, d, k = 0, lit = false, lo = -0.011, hi = 1.011) => {
        const h = (j * tau) / n + rotation + phase
        const i = ((j + 1) * tau) / n + rotation + phase
        const x1 = (rx + radius + r) * Math.cos(h),
          y1 = 1 + (ry + radius + r) * Math.sin(h)
        const x2 = (rx + radius + r) * Math.cos(i),
          y2 = 1 + (ry + radius + r) * Math.sin(i)
        const dx = x2 - x1,
          dy = y2 - y1
        const x = x1 + (dx * (lo + hi)) / 2,
          y = y1 + (dy * (lo + hi)) / 2
        add(color, x, y, z + k, Math.hypot(dx, dy) * (hi - lo), t, d, lit, [
          0,
          0,
          Math.atan2(dy, dx),
        ])
      }
      const active = j % (n > 16 ? 4 : 2) === 0
      const warning = role === 2 ? 0xff9b36 : mark
      if (section < bays) {
        bar(j % 3 ? lead : ash, 0.17, 1.76, step + 0.27, -step * 0.5)
        bar(night, 1.64, 2.56, step + 0.18, -step * 0.5)
        bar(steel, -0.71, 0.23, step - 0.12, -step * 0.5, false, 0.13, 0.9)
        for (let k = 0; k < 4; k++)
          bar(
            j % 3 ? ash : lead,
            -0.86,
            0.16,
            step - 0.21,
            -step * 0.5,
            false,
            0.15 + k * 0.17,
            0.265 + k * 0.17,
          )
        if (active) bar(strip, -0.97, 0.058, step - 0.32, -step * 0.5, true, 0.24, 0.256)
      }
      if (hold) bar(ash, 1.42, 4.6, 1.14, -0.37)
      bar(hold ? steel : lead, -0.55, 1.27, 0.36)
      bar(active ? paint : steel, -0.75, 0.43, 0.24, 0.213)
      bar(night, -0.68, 0.71, 0.21, 0.345, false, 0.19, 0.81)
      bar(active ? warning : strip, -0.71, 0.12, 0.056, 0.49, true, 0.215, 0.785)
      bar(active ? paint : ash, -0.82, 0.94, 0.59, 0.385, false, -0.028, 0.12)
      if (hold) bar(strip, -0.89, 0.22, 0.093, 0.747, true, 0.026, 0.056)
      if (!section) {
        for (let g = 0; g < 6; g++)
          bar(g % 2 ? lead : steel, 0.51, 0.55, 0.43, 0.39, false, 0.23 + g * 0.09, 0.29 + g * 0.09)
        if (active) bar(ivory, -1.34, 0.08, 0.94, 0)
      }
    }
  }
  for (let s of [-1, 1]) {
    // Recessed freight locks along the lower sill mark out the opening.
    add(lead, s * 6.46, -5.08, -14.55, 4.45, 5.18, 2.45)
    add(steel, s * 6.46, -3.87, -13.28, 5.3, 1.26, 1.4)
    add(paint, s * 6.46, -3.09, -13.37, 5.24, 0.32, 1.87)
    for (let j = 0; j < 7; j++) {
      add(night, s * (4.34 + j * 0.7), -4.11, -12.44, 0.58, 1.03, 0.64)
      add(j === 3 ? mark : strip, s * (4.34 + j * 0.7), -3.82, -12.08, 0.49, 0.08, 0.09, true)
    }
    for (let j = 0; j < 4; j++) {
      strut(
        steel,
        [s * (4.65 + j * 0.8), -3, -13],
        [s * (6.07 + j * 0.86), -7.21, -11.94],
        0.29,
        0.34,
      )
    }
    glow(group, 5 * s, -2.97, -12, strip, 4.4, 0.39, 0.69)
    // Depth markers ahead of the pressure hull.
    for (let j = 0; j < 4; j++) {
      const p = v(s === 1 ? 0 : n / 2, -1.63, -18 - j * 4)
      glow(group, ...p, j % 2 ? mark : strip, 1.75, 0.67, 0.42)
    }
  }
}

export function launchDeck(scene, tools) {
  let group,
    motions = []
  function clear() {
    if (!group) return
    scene.remove(group)
    group.traverse((obj) => {
      if (obj.isInstancedMesh) obj.dispose()
      if (obj.userData.liveBoard) obj.material.map.dispose()
      if (obj.isSprite) obj.material.dispose()
      if ((obj.isMesh && !obj.isInstancedMesh) || obj.isPoints) {
        obj.geometry.dispose()
        obj.material.dispose()
      }
    })
    motions = []
  }
  function arrive(site) {
    clear()
    group = new T.Group()
    group.name = site.key + ' / ' + site.port
    scene.add(group)
    const blocks = tools.batch(group)
    const rig = { site, group, blocks, motions, ...tools }
    tunnel(rig)
    workplace(rig)
    blocks.compile()
  }
  function update(t, s) {
    for (const animate of motions) animate(t, s)
  }
  return { arrive, update, clear }
}
