export const districts = [
  ['珊瑚岬', '暮潮礁', '羽鲸湾'],
  [],
  ['暗火盆地', '炽川地堑', '覆灰原'],
  ['蓝脊冰架', '白夜谷', '星泉冰川'],
  ['西陨坑', '静海台地', '重环山'],
  ['赤盐盆地', '叠岩峡', '赭沙丘'],
  [],
  ['雾杉谷', '桦泉湖', '青羽岭'],
]
// Use the full address. The body's chart index is local to its system,
// and a moon is a different district from its parent planet.
const lyra = ['隔弦坑', '月弦谷', '七弦峰']
export function district(chart, i) {
  const list =
    chart.sector === 1073 && chart.body === 12 && chart.moon && chart.terrain === 4
      ? lyra
      : districts[chart.terrain]
  return list?.[i]
}
export const padCode = (k) => 'ABC'[k] + '-0' + (k + 1)
