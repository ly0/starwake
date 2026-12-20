import { tab, icon, esc, credit, num, names, quote, jump, stars, note } from './chartkit.js'
import { outerDigits } from './reach.js'
import { worlds } from './regions.js'
import { timer } from './ui.js'

const utc = (t) => new Date(t * 1000).toISOString().slice(5, 19).replace('T', ' ') + ' UTC'
const total = (list, k) => list.reduce((a, x) => a + (x[k] || 0), 0)
const serial = (n) => outerDigits[n] || String(n)
const unit = (s, x) =>
  x.power
    ? '电力 ' + num(x.power)
    : x.workers
      ? '人力 ' + num(x.workers)
      : x.material
        ? names(s, x.material) +
          '　' +
          num(x.units) +
          ' / ' +
          (x.interval === 3600 ? '小时' : num(x.interval / 60) + ' 分')
        : '海关'
function mark(s, x, d, selected, locked, choices, expired) {
  const e = stars[d.realm]
  const world = worlds[e?.ways[4 + x.planet]?.[4]]
  const face = world?.map
    ? `style="--ow-planet:url('media/${world.map}.webp');--ow-pos:${(d.realm * 19 + x.planet * 29) % 100}%"`
    : ''
  const state = x.reason || (expired ? '已截止' : selected ? '已选' : '待处理')
  const row = `<span class="ow-check">${selected ? icon('check', 14) : ''}</span>
   <span class="ow-globe" ${face} aria-hidden="true"></span>
   <span class="ow-planet"><b>${serial(x.planet)}　${esc(x.title || '轨道吊港')}</b><small>${esc(world?.name || '行星')}　[${esc(x.tag)}]　#${x.port}</small></span>
   <span class="ow-flow">${unit(s, x)}<small>${x.attached ? '连接边卫栖舱' : x.closed ? utc(x.closed) : x.ready ? utc(x.ready) : x.material ? '试剂产出' : '本星系供给'}</small></span>
   <span class="ow-state">${esc(state)}${x.cost ? `<small>${credit(x.cost)}</small>` : ''}</span>`
  const update = selected ? choices.filter((k) => k !== x.port) : [...choices, x.port]
  return `<div class="ow-line" data-port="${x.port}" data-state="${x.status || ''}">
 <button type="button" class="ow-pick" data-do="ct" data-cmd="set" data-meta="${esc(JSON.stringify({ writHub: d.id, writPorts: update }))}" aria-pressed="${selected}" ${x.reason || locked ? 'disabled' : ''}>${row}</button>
 ${jump('planet', '行星', { solar: d.realm, body: x.planet, globe: 'on' }, 'small text')}</div>`
}
function impact(list, removal) {
  const p = total(list, 'power'),
    workers = total(list, 'workers'),
    posts = list.filter((x) => x.attached).length
  const line = (label, value) => `<div><span>${label}</span><b>${value}</b></div>`
  return `<div class="ow-utility">
 ${line(removal ? '撤去电力' : '本地电力', (p && removal ? '−' : '') + num(p))}
 ${line(removal ? '撤去人力' : '本地人力', (workers && removal ? '−' : '') + num(workers))}
 ${line(removal ? '脱离的栖舱' : '连接的栖舱', posts + ' 座')}
 </div>`
}
export function orbitalRights(s, v, b, y, d) {
  const m = y.mandate,
    many = m.ports
  const expired = s.now() >= m.expire
  const locked = expired ? '24 小时处置期已结束' : m.reason || ''
  const open = many.filter((r) => !expired && !r.reason),
    closed = many.filter((r) => r.closed)
  const chosen = locked || m.hub !== v.writHub ? [] : open.filter((r) => v.writPorts?.includes(r.port))
  const keys = chosen.map((x) => x.port),
    count = keys.length,
    fee = count * m.estimate
  const why = locked || (!count ? '先勾选要处置的吊港' : '')
  const shortfall =
    !why && fee > (m.balance || 0) ? '军团账户还差 ' + credit(fee - (m.balance || 0)) : ''
  const all = open.length && open.length === count
  const choose = tab(
    'set',
    all ? '取消全选' : '全选可处理',
    { writHub: d.id, writPorts: all ? [] : open.map((x) => x.port) },
    'small',
    locked || (!open.length ? '暂无可用吊港' : ''),
  )
  const propose = (label, mode, cls, denied) =>
    quote(label, 'yardPorts', { ticket: m.hub, path: keys, mode }, 5129, cls, denied)
  const ratio = Math.min(100, Math.max(0, ((m.expire - s.now()) * 100) / (m.expire - m.start)))
  return `<section class="ow-desk" aria-label="接管后的轨道吊港" data-hub="${m.hub}">
 <header class="ow-time"><div>${icon('flag', 20)}<strong>${esc(d.name)}　·　吊港处置</strong></div>
 <span>截至 ${utc(m.expire)}</span><b>${expired ? '已截止' : timer(m.expire, '已截止')}</b><i style="width:${ratio}%"></i></header>
 <div class="ow-grid"><section class="ow-roster">
 <div class="ow-strip"><strong>轨道登记　${many.length}</strong><span>可处理 ${open.length}　·　已结案 ${closed.length}</span>${choose}</div>
 <div class="ow-scroll" data-key="orbital-${m.hub}">${many.length ? many.map((x) => mark(s, x, d, keys.includes(x.port), locked, keys, expired)).join('') : note('接管时没有登记到其他军团的吊港。')}</div>
 </section>
 <aside class="ow-order">
 <header>${icon('wallet', 16)}<span>执行军团</span><b>${esc(m.name || '暂无执行军团')}</b></header>
 ${locked ? note(esc(locked), 'caution') : `<div class="ow-bank"><span>军团余额</span><b>${credit(m.balance)}</b></div>`}
 <div class="ow-cost"><small>已选 ${count} 座　×　${credit(m.estimate)}</small>
 <strong>${credit(fee)}</strong>${shortfall ? note(shortfall, 'alert') : ''}</div>
 ${impact(chosen, false)}
 <p>接收后保留原寄存货物、试剂与栖舱。新权限只允许本军团通行，税率重置为 0%。</p>
 ${propose('核对接收费用', 'acquire', 'primary', why || shortfall)}
 <div class="ow-danger"><p>拆毁不收费。清空寄存和试剂，移除供给并断开栖舱。</p>
 ${propose('核对拆毁清单', 'scrap', 'red', why)}</div>
 </aside></div>
 <footer>${icon('info', 13)} 仅含 ${utc(m.start)} 取得主权时的外部吊港。更换所有者或在原址重建后，旧处置单失效。</footer>
 </section>`
}
export function orbitalSheet(s, q) {
  const m = q.office,
    destroy = m.mode === 'scrap'
  return `<section class="ow-sign ${destroy ? 'ow-final' : ''}">
 <header><strong>${esc(q.host)}</strong><span>${utc(m.expire)} 截止</span></header>
 ${m.sites
   .map(
     (x) => `<div class="ow-site">
 <b>${serial(x.planet)}</b>
 <span>${esc(x.title)}<small>#${x.port}　${unit(s, x)}${x.attached ? ' · 栖舱' : ''}</small></span>
 <span>[${esc(x.tag)}] → ${destroy ? '拆毁' : esc(m.name)}</span>
 </div>`,
   )
   .join('')}
 ${impact(m.sites, destroy)}
 ${destroy ? `<strong>永久拆毁 ${m.sites.length} 座　·　不可撤销</strong>` : `<div class="ow-bank"><span>${esc(m.name)} 支付</span><b>${credit(m.fee)}</b></div><div class="ow-bank"><span>交割后余额</span><b>${credit(m.funds - m.fee)}</b></div>`}
 </section>`
}
