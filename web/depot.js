import {
  esc,
  num,
  form,
  item,
  pads,
  qty,
  quote,
  modify,
  note,
  pair,
  number,
  jump,
  remaining,
} from './chartkit.js'
import { plate } from './batchcard.js'

const legacy = 7017
const grades = [8414, 8415, 8416, 8417]
export function blockRows(a, x) {
  const spare = x.fuelMix || [0, 0, 0, 0]
  return [legacy, ...grades]
    .filter((id) => id === legacy || a.role !== 'tower' || id === a.stats.block)
    .map((id) => ({
      id,
      stock: id === legacy ? x.fuel - spare.reduce((p, k) => p + k, 0) : spare[id - grades[0]],
    }))
}

export function depot(s, v, b, y, d, guard, stock, shop, well = false) {
  const a = item(s, d.item),
    x = y.settings
  const rows = blockRows(a, x)
  const active = rows.find((q) => q.id === v.gradePick) || rows[0]
  const pick = item(s, active.id)
  const rate = well ? a.stats.autoFuel : y.rate
  const supply = stock(b, y, active.id)
  const key = well ? 'wellBlocks' : 'blocks',
    start = well ? a.stats.primeBlocks : 100,
    limit = 10000000
  const amount = number(v, key, start, 1, limit),
    req = { ticket: d.id, count: amount }
  const lines = rows
    .map(({ id, stock: stored }) => {
      const q = item(s, id),
        have = stock(b, y, id)
      const chip = modify(
        plate(q, '', false) +
          '<span>' +
          esc(q.name) +
          '</span><b>' +
          num(have) +
          '</b><b>' +
          num(stored) +
          '</b>',
        { gradePick: id },
        'depot-bin ' + (id === active.id ? 'selected' : ''),
      )
      return `<div data-grade="${id}">${chip}</div>`
    })
    .join('')
  const hours = rate ? Math.floor(x.fuel / rate) : 0
  const target = rate ? Math.max(0, 24 * rate - x.fuel) : 0
  const preview =
    rate && amount <= supply && amount <= limit - x.fuel
      ? pair(
          '注入后储备',
          num(Math.floor((x.fuel + amount) / rate)) +
            ' 小时 · 余 ' +
            num((x.fuel + amount) % rate) +
            ' 块',
        )
      : ''
  const storage = amount > limit - x.fuel ? '燃料舱容量不足' : amount > supply ? '可用库存不足' : ''
  return `<section class="depot-desk" data-selected="${active.id}">
  <div class="depot-legend"><span>燃料块 · 按消耗顺序</span><span>${b.docked && b.port >= 0 ? '本站' : '随舰'}</span><span>燃料舱</span></div>
  ${lines}
  ${note(a.role === 'tower' ? '此塔只接收这两种燃料，优先使用封装燃料块。' : '可混装。每次从上至下扣取，抽取仅限所选品种。')}
  ${pads(form(well ? '块数' : '燃料块', qty(v, key, start, limit, 1, well ? '燃料块数' : '数量')), quote('注入', 'yardFuel', req, pick.id, 'primary', guard || storage), quote('抽取', 'yardDrain', req, pick.id, '', guard || (amount > active.stock ? '所选品种余量不足' : '')), a.role === 'tower' && !d.warm ? quote('启动控制塔', 'yardIgnite', { ticket: d.id }, 0, '', guard) : '')}
  ${preview}
  ${rate ? pair('一天用量', num(rate * 24) + ' 块' + (target ? ' · 还缺 ' + num(target) : '')) : note('当前没有按小时消耗的服务。')}
  ${well && rate ? pair('燃料舱合计', num(x.fuel) + ' 块 · ' + remaining(hours * 3600)) : ''}
  ${pick.fabrication ? pads(jump('market', '查看燃料工艺', { product: pick.id, stall: 'tooling', fields: { shopRuns: Math.min(200, Math.ceil(amount / 40)), match: String(pick.id) } }, 'small')) : ''}
  ${shop(s, b, y, pick, Math.min(10000, amount))}
  </section>`
}
