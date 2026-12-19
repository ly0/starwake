// Hull class and physical dock capability. Access control, active session
// timers, local security and service availability are additional checks.
import { harborName, sizeName, launchOnly, sizeRestriction } from './berthspec.js'

export const ports = [
  { item: 0, size: 0 },
  { item: 5332, size: 2 },
  { item: 5333, size: 3 },
  { item: 5334, size: 4 },
  { item: 5341, size: 2 },
  { item: 5342, size: 3 },
  { item: 5343, size: 4 },
  { item: 5344, size: 2 },
  { item: 5345, size: 3 },
].map(x=>({ ...x, facility:x.item?harborName(x):'空间站', mark:x.size?sizeName(x.size):'NPC' }))

export const classes = [
  ['常规舰船',[]],
  ['货舰',['FT','HF','AR']],
  ['跳跃货舰',['JF']],
  ['工业旗舰',['CI']],
  ['无畏舰',['DN','ND','XD']],
  ['枪骑无畏舰',['LC']],
  ['航空母舰',['CV','CC']],
  ['辅助旗舰',['FA','FX']],
  ['超级航母',['SC','XC']],
  ['泰坦',['TT','XT']],
]
export const gradeOf = h=>Math.max(0,classes.findIndex(([,lines])=>lines.includes(h.line)))
export const admits = (x,h) => launchOnly(x,h) ? 2 : sizeRestriction(x.item?x:null,h) ? 0 : 1
export const ratingText=['拒绝停靠','可停靠','仅新造舰出港']
export function commission(x,h){
  if(h.capital===2) return x.item===5343 ? '主权零安 · 需启用超级旗舰建造升级及巨构船台' : '须在主权零安的 XL 工程坞建造'
  if(h.capital===1) return [5342,5343].includes(x.item) ? '低安或零安 · 需启用重载船台' : '须在低安或零安的 L / XL 工程坞建造'
  if(h.freighter||h.line==='FT'||h.line==='JF'||h.line==='HF'||h.line==='AR'||h.code==='IT-31') return !x.item ? '普通空间站可建造，使用整舰方案和船台部件' : '可在普通空间站建造，设施内需要制造服务'
  return ''
}
