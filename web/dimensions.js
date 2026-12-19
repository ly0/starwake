// Bounds in kilometres, projected in the same frame as the orthographic renderer.
import { envelopes } from './envelopes.js'
import {
  stars,
  surveyChart,
  gateType,
  gateDest,
  portList,
  gateSite,
  passages,
  bodyCode,
  bodyName,
} from './galaxy.js'
import { linkAxis, chartPoint } from './gateaxis.js'
import { objectScale, installedYaw } from './proportions.js'
import { portDesign, silhouettes } from './dockplans.js'
import { installation, referencePlanet } from './installation.js'
import { location, placeName, formatLength } from './lightyear.js'
import { leg, orbitalAltitude } from './astrometry.js'

const spans = new Map()
export function structureType(id, way, catalog, epoch = false) {
  const a = surveyChart(id, epoch),
    w = a?.ways?.[way]
  if (!w || (!w[5] && gateDest(a, way) == null)) return null
  const e = installation(a, way, catalog)
  const dest = gateDest(a, way),
    gate = dest != null
  const style = gate ? gateType(a, stars[dest]) : portDesign(a, way, e.variant)
  const key = (gate ? 'gate' : 'port') + style
  const title = placeName(id, way)
  const design = gate ? passages[style] + '星门' : silhouettes[style][0]
  return { a, w, e, dest, gate, style, key, title, design }
}
export function structure(id, way, catalog, epoch = false) {
  const type = structureType(id, way, catalog, epoch)
  if (!type) return null
  const { a, w, e, dest, gate, style, key, title, design } = type
  const spot = location(id, way, undefined, epoch)
  const raw = envelopes[key]
  const km = objectScale(e, style) * 1e-9
  const axis = gate ? linkAxis(id, way, epoch) : null
  const yaw = gate ? -axis.yaw : installedYaw(e, id, way)
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const points = []
  for (let i = 0; i < raw.length; i += 3) {
    const x = raw[i] * km,
      y = raw[i + 1] * km,
      z = raw[i + 2] * km
    points.push(gate ? chartPoint(axis, x, y, z) : [x * c + z * s, z * c - x * s, y])
  }
  if (!spans.has(key)) {
    let best = 0
    for (let i = 0; i < points.length; i++)
      for (let j = 0; j < i; j++) {
        const [x, y, z] = points[i],
          v = points[j]
        best = Math.max(best, (v[0] - x) ** 2 + (v[1] - y) ** 2 + (v[2] - z) ** 2)
      }
    spans.set(key, Math.sqrt(best))
  }
  const text = gate
    ? [
        '双弧门架 · 两侧留出引导通道，连接同一星座内的星系。',
        '六翼门架 · 六座后掠翼沿环缘分布，接入相邻星座。',
        '双层门架 · 四座充能塔悬挂在两道环轨之间，连接不同星域。',
      ][style]
    : silhouettes[style][1]
  const range = w[2] ? orbitalAltitude(a, way) : referencePlanet(a, way)
  const host = w[2] ? bodyCode(w) + ' ' + (w[3] ? '卫星' : '行星') : bodyName(id, range.n)
  const note = w[2] ? formatLength(range.altitude) : formatLength(range.km)
  const hostLabel = w[2] ? '轨道高度' : '距最近行星球心'
  return {
    a,
    id,
    way,
    spot,
    epoch,
    e,
    gate,
    dest,
    title,
    yaw,
    axis,
    style,
    design,
    key,
    text,
    points,
    span: spans.get(key),
    host,
    note,
    hostLabel,
  }
}
export function dimensions(points, frame) {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  for (const p of points) {
    const [x, y] = frame.project(p)
    if (x < left) left = x
    if (x > right) right = x
    if (y < top) top = y
    if (y > bottom) bottom = y
  }
  return {
    left,
    right,
    top,
    bottom,
    width: right - left,
    height: bottom - top,
    cx: (left + right) / 2,
    cy: (top + bottom) / 2,
  }
}

export function neighbouringSites(info, hull) {
  const { a, id, way, gate, dest } = info
  const items = [...portList(id), ...a.gates]
    .filter((i) => i !== way)
    .map((i) => {
      const end = gateDest(a, i)
      const { au, time } = leg(id, way, i, hull)
      return {
        id,
        way: i,
        au,
        time,
        name: placeName(id, i),
        gate: end != null,
        note: end != null ? gateSite(a, i) : bodyCode(a.ways[i]) + ' 周边',
      }
    })
  items.sort((x, y) => x.au - y.au)
  if (gate) {
    const { back, ly } = info.axis
    items.unshift({
      id: dest,
      way: back,
      name: stars[dest].name + ' · 接收门',
      gate: true,
      ly,
      note: '两座门址间直距',
    })
  }
  return items
}
