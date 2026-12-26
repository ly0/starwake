// A survey station is an ordinary geodetic waypoint. Its camera subject
// is a second point. Neither the pilot's position nor the flight plan is
// changed when the photographer centres the viewfinder.
import { offsetPoint, rangeBearing } from './geodesy.js'
import { springStage, springCenter } from './overfall.js'

const sheets = new WeakMap()
const empty = Object.freeze([])
export function overlooks(chart) {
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

export function overlookAt(chart, mark) {
  if (!mark || !chart.spring) return
  for (const v of overlooks(chart)) {
    // Match the coordinate returned by the server, including after
    // reconnect, without snapping manual marks around the station.
    if (rangeBearing(v.at, mark, chart.radius).range < 0.05) return v
  }
}
export function framedTarget(chart, state) {
  const guide = state.target === 20 && !state.recall && overlookAt(chart, state.mark)
  return guide ? { ...state, focus: guide.focus } : state
}
