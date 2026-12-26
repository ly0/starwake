// A survey station is an ordinary geodetic waypoint. Its camera subject
// is a second point. Neither the pilot's position nor the flight plan is
// changed when the photographer centres the viewfinder.
import { offsetPoint, rangeBearing, strandHeading } from './geodesy.js'
import { resolveCoast } from './coastsight.js'
import { springStage, springCenter } from './overfall.js'

const sheets = new WeakMap()
const empty = Object.freeze([])
// Survey markers are authored in metres in the frame that shaped this
// coast. Resolve stations on the selected island, even across longitude
// zero, and keep each optical subject separate from its approach.
const islands = new WeakMap()
const surveyed = new WeakMap()

function coastalViews(chart, from) {
  if (chart.sites?.length !== 3 || !Number.isInteger(chart.seed)) return empty
  const R = chart.radius
  let index = 0,
    nearest = Infinity
  if (from) {
    for (let i = 0; i < chart.sites.length; i++) {
      const d = rangeBearing(from, chart.sites[i].at, R).range
      if (d < nearest) {
        nearest = d
        index = i
      }
    }
  }
  let pages = islands.get(chart)
  if (!pages) {
    pages = []
    islands.set(chart, pages)
  }
  if (pages[index]) return pages[index]
  const port = chart.sites[index]
  const angle = strandHeading(chart.seed, index)
  const u = Math.cos(angle),
    v = Math.sin(angle)
  const point = (side, along) => offsetPoint(port.at, side * u + along * v, along * u - side * v, R)
  function frame(key, title, subject, s, a, x, y) {
    const at = point(s, a),
      focus = { at: point(x, y) }
    const { range, az } = rangeBearing(at, focus.at, R)
    return {
      key: key + index,
      title,
      label: title,
      subject,
      at,
      focus,
      az,
      // Keep both the viewpoint and the subject inside the map.
      scale: Math.min(5.8, 3150 / range),
    }
  }
  // The three approach districts meet the shore at different parts
  // of a fold. Aim at the front face instead of a crest behind it.
  const ridge = [
    [174, -407],
    [214, -419],
    [273, -271],
  ][index]
  const face = [
    [2396, -912],
    [2570, -1099],
    [2462, -983],
  ][index]
  const views = [
    frame(
      'passview',
      index === 2 ? '双峰山口' : '回望山脊',
      index === 2 ? '山口' : '山脊',
      1470,
      -785,
      ...ridge,
    ),
    frame('capeview', '海岬远眺', '海岬', 1190, 380, ...face),
    frame('reefview', '俯看浅礁', '浅礁', 1404, -537, 1542, -696),
  ]
  pages[index] = views
  return views
}

export function overlooks(chart, from, ground) {
  if (chart.terrain === 0 && !chart.broken) {
    const stations = coastalViews(chart, from)
    if (stations === empty) return empty
    if (!surveyed.has(stations) && ground) {
      const selected = stations.map((v) => resolveCoast(ground, v)).filter(Boolean)
      surveyed.set(stations, selected)
    }
    return surveyed.get(stations) || stations
  }
  const s = chart.spring
  if (!s || chart.broken || !chart.sites[s.site]) return empty
  if (sheets.has(chart)) return sheets.get(chart)
  const center = chart.sites[s.site].at
  const point = (x, z) => offsetPoint(center, x, z, chart.radius)
  const reach = s.speed * Math.sqrt((2 * s.rise) / chart.gravity)
  // The first two sight lines meet the jet in flight. The third follows
  // the surveyed bend upstream. The chart uses the rim's tangent frame.
  function frame(key, title, label, subject, x, z, t, stage = 0, drift = 0) {
    const up = s.lip + stage - reach * t - drift
    const side = springCenter(stage)
    const [a, b] = s.axis
    const [east, north] = s.mouth
    const at = point(x, z)
    const sight = point(east + a * up + b * side, north + b * up - a * side)
    return {
      key,
      title,
      label,
      subject,
      at,
      focus: { at: sight, h: t ? s.rise * (1 - t * t) : springStage(s, stage) },
      az: rangeBearing(at, sight, chart.radius).az,
    }
  }
  const stations = [
    frame('lakeview', '湖上望瀑', '悬瀑远眺', '悬瀑', 1432, -544, 0.685),
    frame('lowview', '瀑下仰望', '瀑下仰望', '崖口', 1712, -713, 0.379),
    frame('rimview', '俯瞰石潭', '石潭上空', '石潭', 1915, -872, 0, 53),
    // The daylight route looks down at the impact from the sunward
    // side. It never changes the sun, sky, or spray to force a bow.
    frame('bowview', '水雾寻虹', '水雾寻虹', '水雾', 1682, -779, 0.96),
    // Centre the lens on foam already travelling away from the jet.
    frame('eddyview', '瀑下回流', '瀑下回流', '回流', 1711, -678, 1, 0, 18.5),
  ]
  sheets.set(chart, stations)
  return stations
}

export function overlookAt(chart, mark, ground) {
  if (!mark) return
  for (const v of overlooks(chart, mark, ground)) {
    // Match the coordinate returned by the server, including after
    // reconnect, without snapping manual marks around the station.
    if (rangeBearing(v.at, mark, chart.radius).range < 0.05) return v
  }
}
export function framedTarget(chart, state, ground) {
  const guide = state.target === 20 && !state.recall && overlookAt(chart, state.mark, ground)
  if (!guide || !Number.isFinite(guide.focus.h)) return state
  return { ...state, focus: guide.focus }
}
