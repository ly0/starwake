// Model families and live installations have distinct identifiers. A catalogue
// entry is a physical comparison only. It never grants port access.
import { stationFit, bayClearance } from './stationfit.js'
import { yardAxes } from './yardaxes.js'
import { harborLabel, hangarName, hasDock } from './berthspec.js'
import { installedYaw, objectScale } from './proportions.js'
import { pilotHull } from './shipkeys.js'
import { vehicleSpec, capsuleModel, capsuleClass } from './capspec.js'
import { stars, systemOf, portAt, portRating, atShelter } from './galaxy.js'
import { admits } from './dockratings.js'

export function yardList(sector, citadels = []) {
  const choices = new Map()
  for (const row of citadels) {
    if (hasDock(row.variant) && row.id > 0 && systemOf(row.port) === sector) choices.set('c' + row.id, row)
  }
  for (const row of Object.values(yardAxes)) choices.set('y' + row.variant, row)
  return choices
}
export function yardPlate(code, sector, choices) {
  const row = choices.get(code)
  if (!row) throw Error('请重新选择本星系内的设施')
  const spec = yardAxes[row.variant]
  const real = code[0] === 'c'
  const e = { kind: 'habitat', variant: spec.variant, rimM: row.rimM || spec.rimM }
  const radius = objectScale(e)
  const yaw = installedYaw(e, sector, 0)
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    k = radius / 1e7
  const coords = new Float64Array(spec.points.length)
  for (let i = 0; i < coords.length; i += 3) {
    const x = spec.points[i],
      y = spec.points[i + 1],
      z = spec.points[i + 2]
    coords[i] = (x * c + z * s) * k
    coords[i + 1] = y * k
    coords[i + 2] = (z * c - x * s) * k
  }
  const label = harborLabel(spec)
  const site = {
    e,
    yard: true,
    item: spec.variant,
    size: spec.size,
    signatureM: spec.signatureM,
    yaw,
    live: real ? row : null,
    hostLabel: '外缘半径',
    note: radius.toLocaleString('en-US') + ' km　·　' + hangarName(spec.size, spec),
  }
  return {
    code,
    index: spec.variant,
    name: row.name,
    label,
    part: real ? spec.name : '标准模型',
    site,
    span: (spec.span * radius) / spec.rimM,
    coords,
  }
}
export function modelBerth(ship, site, game) {
  const id = ship.index === capsuleModel ? capsuleClass : pilotHull(ship.index)
  const hull = id < 0 ? null : vehicleSpec(game.catalog, id)
  if (!hull || site.gate) return null
  const berth = site.yard ? site : { item: 0 }
  const grade = admits(berth, hull)
  if (grade === 2)
    return ['out', '仅新造舰出港', hull.capital === 2 ? '离港后须停靠 XL 城塞' : '离港后须改停旗舰泊位']
  if (grade === 0) {
    const advice =
      hull.capital === 2
        ? '超级旗舰仅可停靠 XL 城塞'
        : site.item === 5345
          ? '此处的旗舰泊位仅限工业旗舰'
          : '此处没有适用的旗舰泊位'
    return ['no', '舰型不符', advice]
  }
  if (!site.yard && hull.capital) {
    const port = portAt(game.scene.sector.id, site.way)
    if (atShelter(port)) return ['no', '无法停靠', '此处没有旗舰泊位']
    if (portRating(port) >= 0.5) return ['no', '高安限行', '高安星系不接纳作战或工业旗舰']
  }
  const physical = !site.yard && stationFit(hull, id)
  if (physical && !physical.fits) return ['no', '净空不足', bayClearance(physical)]
  if (site.live) {
    const x = site.live
    if (x.restricted) return ['no', '准入受限', '此设施未向你开放']
    if (x.reason || (id === game.self.class && x.dockIssue))
      return ['no', '暂不可停靠', x.reason || x.dockIssue]
    if (hull.capital && stars[systemOf(x.port)]?.security >= 0.5)
      return ['no', '高安限行', '高安星系不接纳作战或工业旗舰']
    return ['yes', '泊位匹配', '进港时检查设施状态和许可']
  }
  return ['yes', '泊位匹配', site.yard ? '标准模型，进港须有设施许可' : bayClearance(physical)]
}
