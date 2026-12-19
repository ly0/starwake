import { icon, escapeHTML as esc } from './icons.js'
import { good, shipImg } from './ui.js'
import { tile } from './fitmedia.js'

export function lossIcon(k, item) {
  let image
  if (k < 1000) image = good(k, item.name)
  else if (k < 2000) image = tile(k - 1000)
  else if (k >= 5000 && item.art) image = `<img loading="lazy" alt="" src="/art/mill/${item.art}.webp">`
  else if (item.type === 'hull') image = shipImg(item.art)
  else
    image = icon(
      { plate: 'industry', book: 'skills', pack: 'battery', implant: 'skills' }[item.type] || 'cargo',
      18,
    )
  return `<span title="${esc(item.name)}" class="ls-item">${image}</span>`
}
export function lossSource(g) {
  if (g.from === 'module') {
    if (g.slot === 28) return '机库'
    return ['高', '中', '低'][Math.floor((g.slot - 1) / 8)] + '槽 ' + (1 + ((g.slot - 1) % 8))
  }
  if (g.from === 'instrument') return '高槽 ' + g.slot
  if (g.from === 'rig') return '改装 ' + (g.slot - 24)
  if (g.from === 'implant') return '植入 ' + g.slot
  return { maintenance:'维护舱', mineBay:'矿物舱', plantBay:'基建舱', fleetBay:'舰队机库', truss: '建筑架', cargo: '货舱', fuel: '燃料舱', drone: '机库', dose: '增效剂' }[g.from] || '随舰'
}
