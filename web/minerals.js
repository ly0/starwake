import { bodyCode, stars } from './galaxy.js'

const names = ['星砂矿带', '钛辉石带', '霜环矿带', '夜铱矿带']
export const mineralQuery = (value) =>
  value.match(
    /^([IVX]+(?:-\d+)?)?(矿带|矿区|霜环矿带|蓝冰|星砂矿带|星砂矿|星砂|夜铱矿带|夜铱|钛辉石带|钛辉石)$/,
  )
const tones = ['#f1bc77', '#b5c7f2', '#82e8ff', '#cf9dff']

export function fieldAt(a, way) {
  return a?.belts?.find(([i]) => i === way)?.[1]
}

export function fieldMark(a, i, material = fieldAt(a, i)) {
  if (material == null) return null
  return {
    name: names[material],
    addr: bodyCode(a.ways[i]) + ' · ' + names[material],
    material,
    tone: tones[material],
    bonus: i === 2 ? '全矿种基础产量约 +50%' : '主矿基础产量约 +50%',
  }
}

export function fieldPick(s) {
  const a = stars[s.scene.sector.id],
    way = s.scene.sector.orbit || 0
  const k = fieldAt(a, way)
  if (k == null) return
  let closest
  for (const e of s.entities) {
    if (e.kind !== 'asteroid' || (e.variant || 0) !== k || !e.hp) continue
    if (!closest || e.distance < closest.distance) closest = e
  }
  return closest
}

export function oreDetail(s, e) {
  if (e?.kind !== 'asteroid' && e?.kind !== 'trader') return ''
  const a = stars[s.scene.sector.id],
    way = s.scene.sector.orbit || 0
  const k = fieldAt(a, way)
  if (e.kind === 'asteroid') {
    if (k == null || ((e.variant || 0) !== k && way !== 2)) return ''
    return ' · 基础产量约 +50%'
  }
  if (k == null || e.id !== 'o' + way + '-t1') return ''
  const state =
    e.action === 'mine'
      ? '采掘'
      : e.action === 'approach'
        ? e.target?.endsWith('-port')
          ? '返航'
          : '接近矿脉'
        : '待命'
  return ' · ' + state + ' ' + (e.units || 0) + '/24'
}
