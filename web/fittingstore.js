import { esc, num, item, tab } from './chartkit.js'

// Never switch the selected shelf when another member takes the last
// item. Reactivation of an offline module requires no new material.
export function shelf(v, y, d, b, atStation) {
  if (!y.fitStores) return ''
  if (v.fitStores?.site === d.id) return v.fitStores.bin
  return b.docked && !atStation ? 'private' : ''
}
export function shelfRead(b, y, a, bin, localStock) {
  if (!bin || a.role === 'heart') return localStock(b, y, a.id)
  return (bin === 'private' ? y.private : y.locker)?.[a.id] || 0
}
const warehouses = (local) => [
  ['', local ? '空间站驳运' : '随舰库存'],
  ['private', '个人保管仓'],
  ['shared', '公共储罐'],
]

// Stay next to the installed modules. The installation panel can be
// several screens above their remove buttons in a large citadel.
export function recoveryBar(y, d, bin, local) {
  if (!y.fitStores) return ''
  return `<div class="ct-recovery" role="group" aria-label="装配与卸回仓库">
  <span>卸回</span>${warehouses(local)
    .map(([k, label]) =>
      tab('pickReturnStore', label, { site: d.id, bin: k }, bin === k ? 'selected' : ''),
    )
    .join('')}</div>`
}
export function shelfSwitch(y, b, d, bin, a, local, localStock) {
  if (!y.fitStores) return ''
  const qty = (k) => (a && a.role !== 'heart' ? shelfRead(b, y, a, k, localStock) : null)
  const choices = warehouses(local)
  const label = choices.find(([k]) => k === bin)[1]
  return `<section class="ct-fit-store" data-bin="${bin || 'local'}">
 <header><strong>装配与卸回</strong><span>${a?.role === 'heart' ? '核心需单独交割' : '选中设备库存'}</span></header>
 <div>${choices
   .map(([k, name]) => {
     const n = qty(k)
     return tab(
       'pickFitStore',
       `<span>${name}</span><b>${n === null ? '—' : num(n)}</b>`,
       { site: d.id, bin: k },
       bin === k ? 'selected' : '',
     )
   })
   .join('')}</div>
 <small>卸下的设备送回${label}。${bin === 'shared' ? '公共库存由管理员共用。' : !bin ? (local ? '按体积收取驳运费。' : '包括舰船货舱与外置货架。') : ''}改装件拆除即损毁。</small>
 </section>`
}
export function supplySheet(s, q) {
  const e = q.fitting
  if (!e) return ''
  const a = item(s, e.item)
  const rounds = e.rounds ? item(s, e.charge) : null
  return `<div class="ct-fitreply">
 ${
   e.name
     ? `<div><strong>${e.delta > 0 ? '卸回' : '取自'}${esc(e.name)}</strong><b>${num(e.before)} → ${num(e.after)} 件</b></div>
 <span>${esc(a.name)}　${e.delta > 0 ? '+' : ''}${e.delta}</span>`
     : ''
 }
 ${rounds ? `<div><strong>余弹退至公共储罐</strong><b>+${num(e.rounds)}</b></div><span>${esc(rounds.name)}</span>` : ''}
 </div>`
}
