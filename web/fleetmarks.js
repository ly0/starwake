import { recordID, vesselInfo, wovenForms } from './vessels.js'
import { npcHull, shipModel } from './shipkeys.js'
import { capsuleModel } from './capspec.js'

// Index by the same model ID as the flight renderer. Variants use their
// own catalogue record. Never infer aggression or docking rights from art.
export const roles = [
  ['pod', '太空舱', '太空舱'],
  ['shuttle', '穿梭机', '穿梭机 折航领航艇'],
  ['corvette', '护卫艇', '护卫艇'],
  ['frigate', '护卫舰', '护卫舰 突击护卫舰'],
  ['interceptor', '截击舰', '截击舰 掠袭快舰'],
  ['scout', '勘探舰', '勘探舰 勘探护卫舰 潮汐观测船'],
  ['covert', '隐秘行动舰', '隐秘行动舰 潜袭舰'],
  ['repair', '后勤舰', '后勤护卫舰 后勤巡洋舰 相移修复体'],
  ['destroyer', '驱逐舰', '驱逐舰 战术驱逐舰 指挥驱逐舰 拦截驱逐舰 重型猎手'],
  ['cruiser', '巡洋舰', '巡洋舰 重型突击巡洋舰 侦察巡洋舰 战略巡洋舰 重型拦截巡洋舰'],
  ['combat', '战列巡洋舰', '战列巡洋舰 攻击战列巡洋舰 指挥舰 舰队战列巡洋舰'],
  ['battleship', '战列舰', '战列舰 舰队战列舰 重装战列舰 特勤战列舰 远征战列舰'],
  ['hauler', '运输舰', '运输舰 深空运输舰 突破封锁运输舰 远洋货轮 长途储运舰'],
  ['cargo', '货舰', '货舰 舰船运输货舰 武装货舰'],
  ['jump', '跳跃货舰', '跳跃货舰'],
  ['mine', '采掘舰', '采矿驳船 高级采掘舰 采掘驳船 沿环采掘驳'],
  ['industry', '工业指挥舰', '工业指挥舰'],
  ['factory', '工业旗舰', '工业旗舰'],
  ['dread', '无畏舰', '无畏舰 舰队无畏舰 远征无畏舰 长轴无畏舰'],
  ['carrier', '航空母舰', '航空母舰 指挥航母'],
  ['auxiliary', '旗舰辅助舰', '旗舰辅助舰'],
  ['super', '超级航母', '超级航母'],
  ['titan', '泰坦', '泰坦'],
  ['sentinel', '哨卫与巡防舰', '航道哨卫艇 巡防护航舰'],
  ['patrol', '巡缉与执法舰', '远程巡缉舰 联防执法舰'],
  ['raider', '游弋体与护卫', '空鸣游弋体 潜光护卫'],
  ['warden', '守望者', '寂海守望者'],
]
const families = new Map(roles.flatMap(([key, , names]) => names.split(' ').map((name) => [name, key])))
const loom = ['raider', 'raider', 'repair', 'warden']
const entries = new WeakMap()
export const formatLength = (length) =>
  length >= 1000 ? Number((length / 1000).toFixed(3)) + ' km' : length + ' m'
export function modelMark(catalog, model) {
  if (!catalog || model < 0 || !Number.isInteger(model)) return
  let index = entries.get(catalog)
  if (!index) entries.set(catalog, (index = new Map()))
  if (index.has(model)) return index.get(model)
  const hull = vesselInfo(model, catalog)
  if (!hull) return
  const role = loom[model - wovenForms[0]] || families.get(hull.family)
  if (!role) return
  const npc = npcHull(model) || wovenForms.includes(model)
  const glyph = (npc ? 'n:' : 'p:') + role
  const label = [hull.family, hull.name, formatLength(hull.length)].join(' · ')
  const data = { model, role, npc, glyph, hull, label }
  index.set(model, data)
  return data
}
export function contactHull(s, e) {
  if (!s?.catalog || !e || e.remote || e.group || e.lost) return
  return modelMark(s.catalog, recordID(e))
}
export function hullIndex(catalog) {
  return [
    ...catalog.hulls.map((_, i) => shipModel(i)),
    capsuleModel,
    ...catalog.npcHulls.map((_, i) => i + 8),
    ...wovenForms,
  ]
    .map((id) => modelMark(catalog, id))
    .filter(Boolean)
}
