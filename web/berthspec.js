// Valid across the brief (variant), a corporate report (item) and the
// hangar cache. Keep the legacy XL default for pre-directory servers.
export const sizeName = n => ({ 2:'M', 3:'L', 4:'XL' })[n] || 'XL'
export const industrialDock = v => v >= 5341 && v <= 5345
export const hasDock = v => v >= 5332 && v <= 5345
// Ruins share the wreck filter, but never a docking ticket or a survey/ship hold.
export const ruinNumber = e =>
  e?.kind === 'wreck' && hasDock(e.variant) && /^ruin-[1-9a-f][0-9a-f]*$/.test(e.id)
    ? parseInt(e.id.slice(5), 16)
    : 0
export const ruinReach = 2.5
export const inRuinRange = e => e?.distance <= ruinReach
export function berthType(x) {
  const id = x?.variant ?? x?.item
  return id >= 5341 && id <= 5343 ? 'works' :
    id === 5344 || id === 5345 ? 'foundry' : 'haven'
}
export const harborName = x => ({ haven: '城塞', works: '工程坞', foundry: '精炼厂' })[berthType(x)]
export const harborLabel = x => sizeName(x?.size) + ' ' + harborName(x)
export const hangarName = (size, x) => {
  if (berthType(x) === 'works')
    return size === 4 ? '旗舰泊位 · 超级旗舰仅出港' : size === 3 ? '常规泊位 · 旗舰仅出港' : '常规舰船泊位'
  if (berthType(x) === 'foundry' && size === 3) return '常规舰船及工业旗舰泊位'
  return ({2:'常规舰船泊位', 3:'旗舰泊位', 4:'超级旗舰泊位'})[size] || '舰船泊位'
}
export function launchOnly(x, hull) {
  if (berthType(x) !== 'works' || !hull?.capital) return false
  return x.size === 3 && hull.capital === 1 || x.size === 4 && hull.capital === 2
}
// Used for comparisons, assembly, and disabled purchase buttons. Final
// clearance, including use rights, is always checked by the simulation.
export function sizeRestriction(x, h) {
  if (!h?.capital) return ''
  const type = berthType(x)
  const size = x?.size || 4
  if (launchOnly(x,h)) return size === 4
    ? 'XL 工程坞可交付超级旗舰，出港后只能停靠获准的 XL 城塞'
    : 'L 工程坞可交付旗舰，出港后不能返泊'
  if (h.capital === 2 && (!x || type !== 'haven' || size !== 4)) return '超级旗舰需在有交易服务的 XL 城塞采购'
  if (size === 2) return '中型' + harborName(x) + '没有旗舰泊位'
  if (type === 'foundry' && !h.code?.startsWith('CI-')) return 'L 精炼厂的旗舰泊位仅接纳工业旗舰'
  return ''
}

