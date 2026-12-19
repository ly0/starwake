// Only link to complete comparisons. Order follows the ship catalogue.
const lines = new Map()
function group(name, codes) {
  for (const line of codes.split(' ')) lines.set(line, name)
}
group('护卫与勤务', 'KF KR PF IN AF LF WF FB')
group('驱逐舰', 'DS TS CD ID')
group('巡洋舰', 'CL CA LL HX RE MX IC')
group('战列巡洋舰', 'BC BA CO BN')
group('战列舰', 'BS BL BH NV MR BO PX')
group('工业运输', 'HA DT FT JF')
group('矿业', 'MB EX')

export const flightGroup = (line) => lines.get(line)
export const flightUrl = (hull) =>
  flightGroup(hull?.line) ? 'flightline.html#' + encodeURIComponent(hull.line) : ''
