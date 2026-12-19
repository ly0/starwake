import { capsuleModel, capsuleHull } from './capspec.js'
import { shipModel } from './shipkeys.js'
// Orthographic shipyard. Kilometres here use the in-flight XYZ axes.
// Every lane is rendered with one common camera scale, including on resize.
import { hullAxes } from './hullaxes.js'
import { profiles } from './loomaxes.js'
import { wovenForms, vesselInfo } from './vessels.js'
import { stars, portList } from './galaxy.js'
import { leg } from './astrometry.js'
import { structure } from './dimensions.js'
import { yardList, yardPlate } from './yardmeasure.js'
import { placeName } from './lightyear.js'

export const poses = {
  side: [0, 0],
  bow: [-Math.PI / 2, 0],
  stern: [Math.PI / 2, 0],
  plan: [0, Math.PI / 2],
  angled: [0.583, 0.288],
}

export function manifest(catalog, sector, orbit = 0, citadels) {
  const star = stars[sector]
  const fleet = [
    ...catalog.hulls.map(({ name }, i) => ['s' + shipModel(i), name]),
    ['s' + capsuleModel, capsuleHull.name],
    ...catalog.npcHulls.map(({ name }, i) => ['s' + (i + 8), name]),
  ]
  for (const i of wovenForms) {
    const h = vesselInfo(i, catalog)
    if (h) fleet.push(['s' + i, h.name])
  }
  const row = (way) => ['p' + way, placeName(sector, way)]
  const byDistance = (from, list) =>
    [...list].sort((a, b) => leg(sector, from, a).au - leg(sector, from, b).au || a - b)
  const ports = byDistance(orbit, portList(sector))
  const gates = byDistance(orbit, star.gates)
  const sample = star.gates.includes(orbit) ? [ports[0], orbit] : [ports[0], byDistance(ports[0], gates)[0]]
  const groups = new Map()
  catalog.hulls.forEach(({ group }, i) => {
    const label = (group || '创始') + '系列'
    if (!groups.has(label)) groups.set(label, [])
    groups.get(label).push(fleet[i])
  })
  return {
    fleet,
    shipGroups: [...groups],
    traffic: fleet.slice(catalog.hulls.length),
    yards: yardList(sector, citadels),
    ports: ports.map(row),
    gates: gates.map(row),
    star: star.name,
    sample: sample.map((v) => 'p' + v),
  }
}
export function description(code, sector, catalog, yards) {
  if (code[0] === 'c' || code[0] === 'y') return yardPlate(code, sector, yards || yardList(sector))
  const index = +code.slice(1)
  if (code.startsWith('s')) {
    const ship = vesselInfo(index, catalog)
    const k = ship.length / 1e11
    const coords = Float64Array.from(profiles[index] || hullAxes[index], (n) => n * k)
    return {
      code,
      index,
      name: ship.name,
      label: ship.family,
      part: ship.code,
      span: ship.length / 1000,
      coords,
    }
  }
  const site = structure(sector, index, catalog)
  const coords = new Float64Array(site.points.length * 3)
  for (let i = 0; i < site.points.length; i++) {
    // The chart uses its second coordinate for south, not vertical.
    const [x, z, y] = site.points[i]
    coords.set([x, y, z], i * 3)
  }
  return {
    code,
    index,
    name: site.title,
    label: site.design,
    part: site.host,
    site,
    span: site.span,
    coords,
  }
}
export function face(coords, yaw, pitch) {
  const ca = Math.cos(yaw),
    sa = Math.sin(yaw),
    cb = Math.cos(pitch),
    sb = Math.sin(pitch)
  let l = Infinity,
    r = -Infinity,
    u = -Infinity,
    b = Infinity
  for (let i = 0; i < coords.length; i += 3) {
    const x = coords[i],
      y = coords[i + 1],
      z = coords[i + 2]
    const across = ca * x + sa * z
    const above = cb * y - sb * (ca * z - sa * x)
    l = Math.min(l, across)
    r = Math.max(r, across)
    b = Math.min(b, above)
    u = Math.max(u, above)
  }
  return { x: (l + r) * 0.5, y: (b + u) * 0.5, w: r - l, h: u - b }
}
export function ruler(k, max) {
  const steps = max / k
  const d = Math.pow(10, Math.floor(Math.log10(steps)))
  return (steps / d >= 5 ? 5 : steps / d >= 2 ? 2 : 1) * d
}
export function frame(width, height, panels, yaw, pitch, zoom = 1, pan = 0, offsets = [0, 0]) {
  const boxes = panels.map(({ coords }) => face(coords, yaw, pitch))
  const n = boxes.length
  const margin = Math.max(18, Math.min(128, width * 0.087))
  const tight = height / n < 170
  const top = tight ? 28 : height / n < 246 ? 36 : 48
  const bottom = tight ? 18 : height / n < 246 ? 25 : 34
  const available = Math.max(1, height - n * (top + bottom))
  const sum = boxes.reduce((v, a) => v + a.h, 0)
  const sharedYard = n === 2 && panels.some((p) => p.site?.yard) && panels.some((p) => !p.site)
  const min = available * (n === 1 ? 0 : sharedYard ? 0.235 : 0.115)
  const unit = available - n * min
  const k = Math.min((width - 2 * margin) / Math.max(...boxes.map((b) => b.w)), unit / sum)
  const spare = Math.max(0, unit - k * sum) / n
  const scale = k * zoom
  let y = 0
  const lanes = boxes.map(({ x, y: cy, w, h }, i) => {
    const room = min + spare + k * h
    const high = y + top
    const centerY = high + room * 0.5
    const shift = offsets[i] || 0
    const cx = width * 0.5 + pan,
      py = centerY + shift
    const lane = {
      x,
      y: cy,
      w,
      h,
      high,
      room,
      top: y,
      centerY,
      cx,
      cy: py,
      base: high + room,
      tx: pan / scale - x,
      ty: (height * 0.5 - py) / scale - cy,
    }
    y += top + bottom + room
    return lane
  })
  const tick = ruler(scale, width < 480 ? 58 : 120)
  return { k: scale, tick, lanes, tight, header: top, foot: bottom, margin }
}

// The boxed detail uses a second optical scale. Never change the two
// comparison rows to make small ships visible, even at sub-pixel sizes.
export function detailFrame(width, view, panels) {
  if (panels.length !== 2 || !panels.some((p) => p.site?.yard)) return null
  const i = panels.findIndex((p) => !p.site)
  if (i < 0) return null
  const lane = view.lanes[i]
  const w = lane.w * view.k,
    h = lane.h * view.k
  if (w > 80 || h > 52 || lane.cx !== width / 2 || lane.cy !== lane.centerY) return null
  const x = Math.round(Math.max(9, Math.min(64, width * 0.03)))
  const across = Math.min(372, Math.floor(width * 0.31), Math.floor(lane.cx - x - w / 2 - 36))
  const down = Math.min(155, Math.floor(lane.room - 8))
  if (across < 92 || down < 53) return null
  const y = Math.round(lane.cy - down / 2)
  const gain = Math.min((across - 16) / w, (down - 27) / h, 50000)
  if (gain < 2) return null
  const ratio = gain < 10 ? Math.floor(gain * 10) / 10 : Math.floor(gain)
  return { i, x, y, width: across, height: down, ratio, line: lane.cx - w / 2 - 14 }
}
