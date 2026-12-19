// Localised display keys deliberately live outside the binary geometry.
import { simulate } from './workshop.js'
import { step, glide, tau, speedAt, thresholdTime } from './propulsion.js'
export const hardware = {
  3: ['主机联座', '束环外壳', '叶轮', '磁通轴', '前端护圈'],
  5: ['底架', '承载层', '复合夹层', '缓冲层', '外盖板'],
  17: ['下轴座', '调节鳍', '俯仰环', '横滚环', '惯性转子'],
  18: ['六角桁架', '贯通轴', '尾端接头', '前端接头'],
  19: ['供能端座', '励磁线圈', '外箍与拉杆', '脉冲滑芯', '出口环'],
  20: ['承翼架', '整流辊', '左侧翼组', '右侧翼组'],
}
export const purpose = {
  3: '叶轮和磁通轴反向转动。提高速度上限后，达到同一速度百分比仍需相同时间。',
  5: '四层板材叠在独立底架上。舰体更结实，惯性也更大，进入泊位前要更早收油。',
  17: '横滚环随俯仰环改变转轴方向。配装后起步更快，断推时余速也更快衰减。',
  18: '贯通轴由镂空桁架承载。常规极速和机动性一起提高，代价是舰体强度降低。',
  19: '滑芯在同轴线圈内往复。增压只持续六秒，常规航行时两条曲线会重合。',
  20: '左右两组翼片同步调节迎角。常规速度上限提高，货舱更小，收油后会滑得更远。',
}
// If the inspected module is already fitted, compare it in its own socket.
// Never count a second copy or remove another item at the same time.
export function contrast(s, model, id) {
  const { hull, core, slots, slot } = model
  const at = slots.includes(id) ? slots.indexOf(id) : slot
  const empty = slots.slice()
  empty[at] = 0
  const withPart = empty.slice()
  withPart[at] = id
  const before = simulate(s, hull, empty, core)
  const after = simulate(s, hull, withPart, core)
  return { before, after, at, old: slots[at] || 0, id }
}

const phase = 6
// Full thrust from rest for 30 server ticks. Then zero desired velocity
// until the authoritative low-speed cutoff. No steering or automatic braking.
export function sweep(d, hot = false) {
  const k = tau(d, hot)
  const limit = hot ? d.peak : d.cruise
  const edge = speedAt(d, phase, hot ? phase : 0)
  const coast = glide(d, edge)
  const atCut = limit * phase - k * edge
  const ticks = Math.round((phase + coast.time) / step)
  const cold = tau(d)
  const samples = []
  for (let i = 0; i <= ticks; i++) {
    const t = i / 5
    if (t <= phase) {
      const v = speedAt(d, t, hot ? phase : 0)
      samples.push({ v, metres: limit * t - k * v })
    } else if (i === ticks) {
      samples.push({ v: 0, metres: atCut + coast.metres })
    } else {
      const v = edge * Math.exp(-(t - phase) / cold)
      samples.push({ v, metres: atCut + cold * (edge - v) })
    }
  }
  return { samples, ticks, coast, edge, atCut, limit, k, gain: thresholdTime(d) }
}
