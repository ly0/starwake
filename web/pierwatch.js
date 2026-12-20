import { icon, num, esc } from './chartkit.js'
import { control, tracking } from './battery.js'
import { metres } from './dropdata.js'

const labels = { strike: '横切', repair: '远修', breach: '突击', lance: '伏击' }
const clock = (n) => [Math.floor(n / 60), n % 60].map((a) => String(a).padStart(2, '0')).join(':')
const idx = (n) => String(n).padStart(2, '0')
const length = (n, cap) => Math.min(100, Math.max(0, ((n || 0) * 100) / Math.max(1, cap)))
// Follow the server's exact range cut. Distances shown to the pilot are
// rounded and can be equal on opposite sides of the blast boundary.
export function bystanders(v, src) {
  const contacts = (v.contacts || []).filter((a) => a.inField && !a.reason)
  const order = (a) => ({ player: 0, trader: 1, drone: 2 })[src.get(a.id)?.kind] ?? 3
  return (
    contacts
      .sort((a, b) => order(a) - order(b) || a.range - b.range)
      .map((a) => {
        const e = src.get(a.id)
        return `<li data-key="${esc(a.id)}" class="${order(a) < 3 ? 'pier-notice' : ''}"><span>${esc(e?.name || a.id)}</span><small>${metres(a.range)}</small></li>`
      })
      .join('') || '<li>当前未发现会被击中的可见目标</li>'
  )
}
export function sailings(s, v) {
  const home = esc(s.self.dockName || '本港')
  const list = v.sail.slots
    .map((offer, i) => {
      const plan = s.catalog.convoys[i],
        supply = s.catalog.goods[plan.goods]
      const need = offer.need > 0 ? '还需 ' + offer.need + ' 次护航' : ''
      return control(
        'accept',
        `<i>${idx(i + 1)}</i><span><b>${esc(plan.call)}　${esc(plan.name)}</b>
 <small>${esc(supply.name)} × ${num(plan.amount)}　护盾 ${plan.shield} · 船体 ${plan.hp}</small></span>
 <span><strong>${num(offer.reward)} CR</strong><small>${need || '确认接应　›'}</small></span>`,
        need || v.sail.reason,
        'pier-contract',
        `data-level="${i + 1}"`,
      )
    })
    .join('')
  return `<h3 id="relief-title">接应入港</h3><p>${home}　/　商盟护航处</p>
 <section class="pier-lines">${list}</section>
 <p>接单后暂停本港作业船出发。运输舰在 12 秒后进入航道，途中会遭遇三波伏击。驻港火力会消耗建筑的弹药和电容。护航舰可在任务中心加入。</p>
 <p>有效伤害每点计 1 分，实际补盾每点计 2 分。抵达时至少 18 分，须值守本港或在运输舰 14 km 内显形护航。半额固定，另半按贡献分配。</p>
 <div>${control('cancel', '返回火控')}</div>`
}
function attacker(v, t, e, candidate, i, close) {
  const a = v.contacts?.find((a) => a.id === candidate.id)
  if (!e || !a) return ''
  const active = t?.id === a.id
  const job = labels[candidate.job]
  const guide = a.left < 0 ? '锁定' : a.left > 0 ? tracking(a.left) : '已锁'
  const life = length(e.hp, e.maxHp || e.hp)
  const hint = close ? ' · 在点防御范围内' : ''
  const desc = esc(e.name + ' · ' + job + ' · ' + metres(a.range) + hint)
  return control(
    'engage',
    `<i>${idx(i + 1)}</i>${job}<b>${guide}</b><span style="width:${life}%"></span>`,
    '',
    close ? 'pier-range' : '',
    `data-key="p${esc(a.id)}" data-mark="${esc(a.id)}" aria-pressed="${active}" title="${desc}" aria-label="${desc} ${guide}"`,
  )
}
export function escortStrip(s, v, t, src, camera) {
  const c = s.scene?.convoy
  if (!c?.arrival || c.arrival.host !== v.host) {
    if (!v.sail) return ''
    return control(
      'manifest',
      icon('trader', 16) + '接应入港',
      v.sail.reason || (!s.catalog?.convoys ? '正在同步航班' : ''),
      'pier-open',
      !v.sail.reason ? 'title="查看商盟航班与接应酬金"' : '',
    )
  }
  const m = c.arrival,
    plan = s.catalog.convoys[c.level - 1],
    ship = src.get(c.id),
    a = s.self.duty
  const done = c.phase === 'safe' || c.phase === 'lost',
    danger = c.phase === 'defend'
  const flak = v.racks?.findIndex((u) => u.radius) ?? -1
  const field = flak >= 0 ? v.racks[flak] : null
  const next = c.path[Math.min(c.leg + (danger ? 0 : 1), c.path.length - 1)]
  const at =
    c.phase === 'ready'
      ? '进场 ' + Math.ceil(c.ready / 5) + ' s'
      : danger
        ? '遇袭 ' + c.wave + ' / 3'
        : '飞往 ' + next.name
  const caption = c.phase === 'safe' ? '补给已送达' : '接应中断'
  const health = ship
    ? `<span class="pier-health" title="护盾 ${ship.shield || 0} / ${c.capacity} · 船体 ${ship.hp} / ${plan.hp}">
 <i style="width:${length(ship.shield, c.capacity)}%"></i>
 <i style="width:${length(ship.hp, plan.hp)}%"></i></span>`
    : ''
  const start = c.path[0]
  const advance = (p) => Math.hypot(p.x - start.x, p.y - start.y, (p.z || 0) - (start.z || 0))
  const distance = advance(c.path.at(-1))
  const dots = c.path
    .map(
      (p, i) =>
        `<i title="${esc(p.name)}" style="left:${length(advance(p), distance)}%" class="${i <= c.leg ? 'done' : ''}"></i>`,
    )
    .join('')
  const cells = (m.raiders || [])
    .map((r, i) => {
      const x = v.contacts?.find((a) => a.id === r.id)
      const covered = field && x?.inField
      return attacker(v, t, src.get(r.id), r, i, covered)
    })
    .join('')
  const tip =
    c.wave === 3 && field
      ? '核对友舰 · F' + (flak + 1) + ' 点防御'
      : c.wave === 2
        ? '锁定远修与突击舰'
        : '点击目标开始锁定'
  const sub = a?.paid
    ? '到账 +' + num(a.paid) + ' CR'
    : done
      ? c.phase === 'safe'
        ? '未达到结算条件'
        : '本次无酬金'
      : num(a?.points || 0) + ' 分'
  return `<section class="pier-status${danger ? ' engaged' : ''}" data-phase="${c.phase}">
 ${cells ? `<div class="pier-threats"><small>${tip}</small>${cells}</div>` : ''}
 <div class="pier-row">
 ${control('accompany', icon('focus', 16) + '<b>' + esc(plan.call) + '</b>', !ship ? '航班已结束' : '', '', `title="单独跟拍运输舰，保留当前火控目标" aria-pressed="${camera === c.id}"`)}
 ${health}
 <span class="pier-leg"><b>${done ? caption : esc(at)}</b><small>${idx(m.berth)} 号侧港</small></span>
 <span class="pier-score">${sub}</span><time title="${done ? '结果保留' : '剩余时限'}">${clock(Math.ceil(c.time / 5))}</time>
 </div>
 <div class="pier-progress"><b style="width:${c.progress / 10}%"></b>${dots}</div></section>`
}
