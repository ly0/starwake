import * as T from 'three'
import { portName, systemOf, stars } from './galaxy.js'
import { serverTick, departure, phase, tickText, otherEnd } from './timetable.js'

// Use the very same published timetable as the packet office. A booked
// cut-off precedes cast-off, so do not call a departing hull 'loading'.
export function departures(lines, slot, tick) {
  return lines
    .filter((l) => l.a === slot || l.b === slot)
    .map((l) => {
      const p = phase(l, tick)
      const loading = p.from === slot && p.stage === 0
      const due = loading ? tick + p.left : departure(l, slot, tick)
      const state = loading
        ? p.left < 5
          ? '封舱'
          : '装卸'
        : p.to === slot && p.stage === 6
          ? '进港'
          : p.from === slot && p.stage === 1
            ? '离港'
            : '在途'
      return { code: l.code, to: otherEnd(l, slot), due, state, left: due - tick }
    })
    .sort((a, b) => a.due - b.due || a.code.localeCompare(b.code))
}
// Out-of-system ports often share a regional franchise and its name.
// Inter-system packets use the receiving hub. Local services use the
// sole facility of their kind in this system.
export const arrivalLabel = (from, to) =>
  systemOf(from) === systemOf(to) ? portName(to).split(' · ').at(-1) : stars[systemOf(to)].name
export function trafficBoard({ group, site, blocks, motions }) {
  const add = (color, x, y, z, w, h, d, lit = false) =>
    blocks.add(color, x * 0.756, 5.43 + (y - 4.12) * 0.756, z + 4.36, w * 0.756, h * 0.756, d, lit)
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 432
  const c = canvas.getContext('2d')
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const panel = new T.Mesh(
    new T.PlaneGeometry(5.72 * 0.756, 2.41 * 0.756),
    new T.MeshBasicMaterial({ map, fog: false }),
  )
  panel.position.set(0, 5.43, 2.2)
  panel.name = 'Traffic · ' + site.slot
  panel.userData.liveBoard = true
  group.add(panel)
  add(0x0b101b, 0, 4.12, -2.29, 5.99, 2.68, 0.24)
  for (let side of [-1, 1]) {
    add(0x576273, 0, 4.12 + side * 1.28, -2.186, 6.05, 0.085, 0.11)
    add(site.mark, 2.941 * side, 4.12, -2.133, 0.072, 2.06, 0.06, true)
    for (let k = 0; k < 4; k++)
      add(0x6e7679, side * 2.77, 4.12 + side * (1.21 + k * 0.071), -2.22, 0.35, 0.027, 0.15)
  }
  let last = -1,
    previous = ''
  motions.push((_, s) => {
    const tick = serverTick(s)
    if (tick === last) return
    last = tick
    const board = departures(s.scene.lines || [], site.slot, tick).slice(0, 3)
    const stamp = board.map((e) => e.code + e.state + tickText(e.left)).join()
    if (stamp === previous && previous) return
    previous = stamp
    c.fillStyle = '#061321'
    c.fillRect(0, 0, 1024, 432)
    c.fillStyle = '#0e2e41'
    c.fillRect(0, 0, 1024, 92)
    c.fillStyle = '#f9d29e'
    c.font = '600 49px "PingFang SC", sans-serif'
    c.fillText('离港班次', 31, 64)
    c.fillStyle = '#7fb9d3'
    c.font = 'bold 38px Menlo, monospace'
    c.fillText('DEPARTURES   /   ' + site.port, 273, 62)
    c.fillStyle = '#83f4d1'
    c.beginPath()
    c.arc(965, 46, 8, 0, Math.PI * 2)
    c.fill()
    for (const [n, e] of board.entries()) {
      const y = 164 + n * 105
      c.fillStyle = '#20435c'
      c.fillRect(27, y + 31, 971, 2)
      c.font = 'bold 52px Menlo, monospace'
      c.fillStyle = '#e7f9ff'
      c.fillText(e.code, 30, y)
      c.font = '600 45px "PingFang SC", sans-serif'
      c.fillStyle = '#b0d4ef'
      c.fillText(arrivalLabel(site.slot, e.to), 238, y, 348)
      c.fillStyle = ['装卸', '进港'].includes(e.state) ? '#81fdcd' : '#afb9cf'
      c.fillText(e.state, 625, y)
      c.fillStyle = n ? '#afd1e7' : '#ffd493'
      c.font = 'bold 57px Menlo,monospace'
      c.textAlign = 'right'
      c.fillText(tickText(e.left), 991, y)
      c.textAlign = 'left'
    }
    if (!board.length) {
      c.fillStyle = '#8aaaca'
      c.font = '600 55px "PingFang SC", sans-serif'
      c.fillText('等待班次', 50, 227)
    }
    for (let y = 0; y < 432; y += 5) {
      c.fillStyle = '#00071933'
      c.fillRect(0, y, 1024, 1)
    }
    map.needsUpdate = true
  })
}
