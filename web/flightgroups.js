// Only link to complete comparisons. Order follows the ship catalogue.
const lines = new Map()
function group(name, codes) {
  for (const line of codes.split(' ')) lines.set(line, name)
}
group('护卫与勤务', 'KF KR PF IN AF LF WF FB')
group('驱逐舰', 'DS TS CD ID')

export const flightGroup = (line) => lines.get(line)
export const flightUrl = (hull) =>
  flightGroup(hull?.line) ? 'flightline.html#' + encodeURIComponent(hull.line) : ''
