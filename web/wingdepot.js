import {
  chooser,
  esc,
  loadOf,
  num,
  number,
  title,
  note,
  jump,
  pads,
  tab,
  qty,
  pair,
  meter,
  pct,
  item,
  cubic,
  form,
  stat,
  remaining,
} from './chartkit.js'
import { badge, plate } from './batchcard.js'

const types = { light: '轻型', support: '支援', heavy: '重型' }

export function wingDepot(s, v, b, y, d, work, access) {
  const bay = y.settings.hangar || {},
    reserve = bay.reserve,
    spec = item(s, d.item).stats
  const shared = v.wingBank === 'shared',
    tow = b.docked && b.port >= 0
  const from = shared ? y.locker : tow ? b.stock : b.cargo,
    source = tow ? '本地空间站' : '随舰货舱'
  const rack = Array.from({ length: spec.tubes }, (_, i) => bay.tubes?.[i] || {})
  const models = s.products.articles.filter((a) => a.branch === 'fighter' && a.stats.bay === 1)
  const assigned = (id) => rack.reduce((n, u) => n + (u.model === id ? u.count : 0), 0)
  const inStore = (id) => loadOf(reserve, id) + assigned(id)
  const sum = (id) => inStore(id) + loadOf(from, id)
  const size = models.reduce((total, a) => total + inStore(a.id) * a.volume, 0)
  const available = spec.airStore * 1000 - size
  const group = v.wingType || 'available',
    list = models.filter((a) =>
      group === 'available' ? sum(a.id) : group === 'all' || a.role === group,
    )
  const chosen =
    list.find((a) => a.id === v.product) ||
    list[0] ||
    models.find((a) => a.id === v.product) ||
    models[0]
  const id = chosen.id,
    stock = loadOf(reserve, id),
    n = number(v, 'transferCount', 1),
    values = { count: n, mode: shared ? 'shared' : '' }
  const ready = loadOf(from, id)
  const stored = shared ? '公共储罐' : source
  const reason = access || (!d.admin ? '需要管理权限' : '')
  const allowed =
    reason ||
    (ready < n ? stored + '中该机型不足' : n * chosen.volume > available ? '机库剩余容量不足' : '')
  const held = reason || (stock < n ? '备机不足，请先让值班员卸管' : '')
  const fits = spec[chosen.role] || 0
  const cap = spec.airStore * 1000
  const titleOf = (a) => esc(a.name)
  return `<div class="ct-dual" data-key="wingDepot">
    <div><div class="ct-card">
      ${title('机体调拨', shared ? '建筑内交接' : tow ? '本星系驳运' : '随舰交接')}
      ${chooser(shared ? 'shared' : 'mine', { mine: source, shared: '公共储罐' }, 'wingBank')}
      ${badge(s, chosen, true)}
      <div class="ct-stats">${stat(stored, num(ready))}${stat('可提备机', num(stock))}${stat('已编入中队', num(assigned(id)))}</div>
      ${pair('单管满编', chosen.stats.count + ' 架　·　' + cubic(chosen.volume * chosen.stats.count))}
      ${pair('本批体积', cubic(n * chosen.volume), n * chosen.volume > available ? 'ct-gold' : '')}
      ${!shared && tow ? pair('单程驳费', num(Math.max(15, Math.ceil((n * chosen.volume) / 4000))) + ' CR') : ''}
      ${pads(form('架数', qty(v, 'transferCount', 1, 999999, 1, '调拨架数')), work('调入机库', 'yardWingIn', d, values, id, 'primary', allowed), work('提取备机', 'yardWingOut', d, values, id, '', held))}
      ${note(reason || (!fits ? '本港无' + types[chosen.role] + '管位。可以存放备机，无法在此出击。' : '机体入库后归建筑管理。提取只动用备机，已装管的机体需先回收、整备和卸管。'), reason || !fits ? 'caution' : '')}
      ${pads(jump('market', '查看市场', { product: id }), tab('postTab', '仓库', { k: 'custody', product: id, bucket: shared ? 'shared' : 'mine' }))}
    </div>
    <div class="ct-card">
      ${title('城防机库', cubic(size) + ' / ' + cubic(cap))}
      ${meter(pct(size, cap))}
      ${pair('空余容积', cubic(available))}
      ${pair('已占管位', rack.filter((u) => u.model).length + ' / ' + spec.tubes)}
      ${pair(
        '分类上限',
        Object.entries(types)
          .map(([k, name]) => name + ' ' + (spec[k] || 0))
          .join('　'),
      )}
      ${rack.map((u, i) => pair('0' + (i + 1) + '　' + (u.model ? titleOf(item(s, u.model)) : '空管'), u.model ? '× ' + u.count + '　' + (bay.flying & (1 << i) ? '出动中' : u.rest > s.now() ? '整备 ' + remaining(u.rest - s.now()) : '待命') : '—')).join('')}
      ${note('出动中的机体仍占用空间。中队战损会扣减建筑库存。')}
      ${s.self?.defenseDeck?.post === d.id ? pads('<button class="primary" data-do="gunPost">进入驻港火控</button>') : note('停靠本港并取得驻港火控权限后可调度中队。')}
    </div></div>
    <div><div class="ct-card">
      ${title('城防机型', stored + ' / 备机')}
      ${chooser(group, { available: '有库存', ...types, all: '全部' }, 'wingType')}
      <div class="ct-ports ct-wares" data-key="wingTypes">
      ${list.map((a) => `<button data-do="ct" data-cmd="set" data-key="wingType${a.id}" data-meta='{"product":${a.id}}' aria-pressed="${a.id === id}">${plate(a)}<div><b>${titleOf(a)}</b><small>#${a.id}　·　${cubic(a.volume)}${assigned(a.id) ? '　·　管内 ' + assigned(a.id) : ''}</small></div><span>${num(loadOf(from, a.id))} / ${num(loadOf(reserve, a.id))}</span></button>`).join('') || note('两处均无城防机体。选择机型查看市场，或切换到另一处仓库。')}
      </div>
    </div></div></div>`
}
