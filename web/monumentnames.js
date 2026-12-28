import { padCode } from './landingnames.js'

export const districtOf = (m) => Math.floor((m.index - 1) / 3)
export const plotName = (m) => padCode(districtOf(m)) + ' / 0' + (((m.index - 1) % 3) + 1)
export const monumentState = (m) =>
  ['古老遗迹', m.ancient ? '修复中' : '施工中', '停机', m.ancient ? '已复工' : '运转中'][m.stage]

export function gateAt(chart, at) {
  return at && chart.monuments?.find((m) => m.entry.at[0] === at[0] && m.entry.at[1] === at[1])
}
