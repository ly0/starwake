// The training route carries only public selections. Live parameters
// and completion come from the classroom's authenticated pilot channel.
export const courses = [
  { key: 'gas', label: '气云', feed: 7137, role: 'pressGas' },
  { key: 'ice', label: '冰体', feed: 2, role: 'pressIce' },
  { key: 'moon', label: '月矿', feed: 7195, role: 'pressLunar' },
  { key: 'rare', label: '虹析岩', feed: 7135, role: 'pressRare' },
]
export const practiceHref = (code, miner, feed) =>
  '/?practice=' + code + '&seat=' + (miner ? 'miner' : 'host') + '&feed=' + feed
export const academyHref = (code, miner, feed) =>
  './foundry.html#' + code + '/' + (miner ? 'miner' : 'host') + '/' + feed
export const volume = (litres) =>
  new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 3 }).format(litres / 1000) + ' m³'
export const metre = (m) =>
  new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 3 }).format(m / 1000) + ' km'

export function courseFit(chart, hull) {
  const supported = chart.articles.filter((a) => a.flight?.ships?.includes(hull))
  const module = (role) => supported.find((a) => a.role === role)
  const ore = module('pressRock')
  const core = module('core')
  const skill = chart.articles.find((a) => a.id === 8107)
  if (!ore || !core || !skill) throw Error('演练设备资料不完整')
  const feeds = courses.filter((x) => module(x.role))
  if (!feeds.length) throw Error('演练副原料缺失')
  return { ore, core, feeds, reach: (ore.stats.reachM * (100 + skill.stats.pressRange * 5)) / 100 }
}
