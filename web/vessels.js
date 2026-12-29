import { operationModel } from './sortietags.js'
import { portWorker } from './harborcraft.js'
import { capsuleModel, capsuleHull } from './capspec.js'
import { shipModel, pilotHull, npcHull } from './shipkeys.js'
// Central catalogue mapping is shared by the flight view and the field guide.
// NPC models never enter a pilot's owned/boardable hull bitset.
export const isLaunch = (e) => e?.kind === 'trader' && e.variant === 3
export function vesselID(e) {
  if (!e) return -1
  if (e.livery === 73 && (e.kind === 'guard' || e.kind === 'pirate')) return shipModel(e.class || 0)
  if (e.livery === 72 && ['trader', 'warden', 'raider'].includes(e.kind))
    return operationModel(e) ? -1 : shipModel(e.class || 0)
  switch (e.kind) {
    case 'vacant':
    case 'player':
      return shipModel(e.class || 0)
    case 'warden':
      return 8
    case 'guard':
      return e.flag === 'sentry' ? 19 : e.flag === 'marshal' ? 20 : e.flag === 'police' ? 21 : 9
    case 'trader':
      if (portWorker(e)) return e.class
      return e.variant === 4 ? 18 : isLaunch(e) ? 17 : e.variant === 2 ? 16 : 10
    case 'pirate':
      return /(?:^|-)p2$/.test(e.id) || e.variant === 2 ? 12 : 11
    case 'raider':
      return e.variant === 3 ? 15 : e.variant === 2 ? 14 : 13
    default:
      return -1
  }
}

export function shipLength(index, catalog) {
  return vesselInfo(index, catalog)?.length ?? (index === 8 ? 1460 : 164)
}
export function vesselInfo(index, catalog) {
  if (index === capsuleModel) return capsuleHull
  if (wovenForms.includes(index)) return loomEntry(index, catalog)
  return npcHull(index) ? catalog?.npcHulls?.[index - 8] : catalog?.hulls?.[pilotHull(index)]
}

// The base model continues to determine the flight envelope and tracking
// dimensions. A different entry in the catalogue can use the same envelope.
export const wovenForms = [7615, 7616, 7617, 7618]
const wovenInfo = [
  [
    '匿针',
    '巡游',
    '交错的三片长叶从中央转轴向前伸出。泵环持续反转，减速时蓝色脉冲逐渐变暗。',
    '轻型巡游体靠近后环绕飞行。浅海的同伴可以分头追踪不同舰长。',
    'dfceb4',
    '7ee3ff',
  ],
  [
    '砾甲',
    '护卫',
    '四瓣短而厚的深色护架罩住光学腔，沿外侧铺设一列列冷光灯。',
    '该型把防护集中在装甲上。遭到干扰时查看驾驶舱的剩余时间和速度修正。',
    '77b6bd',
    '78aeff',
  ],
  [
    '弦桥',
    '修复',
    '两道弧形框架之间绕行着细窄的白色磁环，环内可见裸露的回路。',
    '会恢复同群受损舰的装甲。若目标反复恢复，留意连接两舰的修复光束。',
    '71cfc3',
    '57fac0',
  ],
  [
    '重纺',
    '守望',
    '六条铜色浮叶包住双重回转舱。比对侧面的轮廓，可以看到两组转速相反的刻度环。',
    '装甲厚重，能自行修复。残骸的分离难度最高，低阶打捞器可能无法回收零件。',
    'edb577',
    'ffbf77',
  ],
]
export function wovenKey(e) {
  if (e?.kind === 'wreck' && e.livery & 4 && !(e.livery & 64)) {
    const role = (e.livery >> 3) & 7
    return role >= 1 && role <= 4 ? 7618 + role : 0
  }
  if ((e?.kind === 'warden' || e?.kind === 'raider') && e.livery === 64 && e.variant >= 1 && e.variant <= 4)
    return 7614 + e.variant
  return 0
}
export const recordID = (e) => (e?.kind === 'wreck' ? -1 : wovenKey(e) || vesselID(e))
export const vesselPortrait = (n) =>
  n >= 7615 && n <= 7622 ? '/art/soundings/' + n + '.webp' : 'media/hulls/' + n + '.webp'
function loomEntry(n, catalog) {
  const i = n - 7615
  const [name, role, memo, tactic, paint, drive] = wovenInfo[i]
  const length = vesselInfo([13, 14, 15, 8][i], catalog)?.length
  if (length)
    return {
      name,
      role,
      memo,
      tactic,
      paint,
      drive,
      length,
      maker: '无声织群',
      code: 'SW–0' + (i + 1),
      family: '深空守卫 · ' + role,
    }
}
