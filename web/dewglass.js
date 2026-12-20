import {
  act,
  cubic,
  dots,
  esc,
  item,
  jump,
  learn,
  names,
  note,
  num,
  pads,
  tab,
  title,
} from './chartkit.js'
import { regions } from './galaxy.js'
import { plate } from './batchcard.js'

const tone = [
  '#ff9b45',
  '#5fa8ff',
  '#83dfcd',
  '#ffd75f',
  '#d7f062',
  '#42d49c',
  '#ff786d',
  '#59e2ed',
  '#83c4ec',
  '#e59ce1',
  '#f9ae87',
  '#c7a4fe',
  '#81c797',
  '#ffaf73',
  '#69e0e2',
  '#b38bfd',
  '#fa7098',
]
const tint = (k) => tone[k >= 8481 ? k - 8473 : (k - 8465) % 8] || '#79cddf'
const metric = (gap) => (gap >= 1 ? dots(gap, 2) + ' km' : num(Math.ceil(gap * 1000)) + ' m')
const limit = (r, cloud) => {
  if (!cloud.object || !cloud.units) return '已采尽'
  if (!r.open) return '警戒中'
  if (cloud.gap > 1.5) return '距离超过 1.5 km'
  if (!cloud.locked) return '请先锁定这团气云'
  if (!r.collectors?.length) return '高槽需要云气采集器'
  return ''
}
const action = (r, d, slot, stop, cls, caption, why = '') =>
  act(caption, 'gas', { ref: r.id, target: d.object, slot, pulse: stop ? 2 : 1 }, cls, why)
function node(s, r, d, i, localActions) {
  const x = item(s, d.product)
  const count = d.initial ? Math.min(100, (100 * d.units) / d.initial) : 0
  const slots = r.collectors || []
  const active = slots.filter((a) => a.target === d.object && d.object)
  const engaged = active.length !== 0
  const reason = limit(r, d)
  const caution = d.flash
    ? note(
        '闪燃风险　每个采集周期都可能引燃。半径 ' +
          num(d.radius) +
          ' km 内的舰船将承受 ' +
          num(d.flash) +
          ' 点冲击。',
        'alert',
      )
    : ''
  const children = slots
    .map((c) => {
      const harvesting = !!c.target && c.target === d.object
      const busy = !!c.target && !harvesting
      const qty = Math.min(d.units, Math.floor((c.yield * 1000) / d.volume))
      const caption = busy ? '占用' : harvesting ? '停止' : '启动'
      const width = harvesting && c.cycle ? Math.max(0, 100 * (1 - c.seconds / c.cycle)) : 0
      return `<li data-harvester="${c.slot + 1}">
      <b>${(c.slot + 1).toString().padStart(2, '0')}</b>
      <span>${names(s, c.item)}<small>${num(qty)} 份 / ${c.cycle} 秒${c.residue ? '　损耗概率 ' + c.residue + '%' : ''}</small>
      ${harvesting ? `<i class="dg-progress"><i style="width:${width}%"></i></i>` : ''}</span>
      <span>${harvesting ? num(c.seconds) + ' 秒' : busy ? '另一区' : '待机'}</span>
      ${action(r, d, c.slot + 1, harvesting, 'small', caption, busy ? '该槽位正在抽取另一团气云' : harvesting ? '' : reason)}</li>`
    })
    .join('')
  const disabled = slots.some((a) => a.target && a.target !== d.object)
    ? '有采集器正对准另一团气云'
    : reason
  const tools = !d.object
    ? ''
    : `
   ${localActions(s, d.object, true, d.locked)}
   ${caution}
   ${children ? `<ol>${children}</ol>` : note('高槽安装云气采集器后才能抽取。')}
   <footer>${engaged ? `<strong>${active.length} 台采集中</strong>` : `<span>${esc(reason || '已锁定 · 可采集')}</span>`}
   ${action(r, d, 0, engaged, 'primary small', engaged ? '停止采集' : '开始采集', engaged ? '' : disabled)}</footer>`
  return `<section class="ct-card dg-node${s.selected === d.object ? ' dg-selected' : ''}" data-cloud="${d.product}" style="--dg-color:${tint(d.product)}">
    <header>${plate(x, '', false)}
     <div><small>${i ? '伴云' : '主云'}　 /　${cubic(d.volume)} 每份</small><strong>${names(s, d.product)}</strong></div>
     <div><strong>${d.units ? metric(d.gap) : '已采尽'}</strong><small>${d.object ? (d.locked ? '已锁定' : '未锁定') : '已消散'}</small></div>
    </header>
    <i class="dg-progress"><i style="width:${count}%"></i></i>
    <div class="dg-volume"><span>${num(d.units)} / ${num(d.initial)} 份</span><span>${cubic(d.volume * d.units)}</span></div>
    ${tools}
    ${pads(learn(d.product, '行情', 'small text'), learn(x.stats.twin, '压缩气', 'small text'), jump('systems', '舰载压缩', { sysTab: 'industry', product: d.product }, 'small text'))}
  </section>`
}

export function drawClouds(s, r, localActions) {
  if (!r.clouds?.length) return ''
  return `<div class="dg-lines">${r.clouds.map((d, i) => node(s, r, d, i, localActions)).join('')}</div>`
}

export function gasSummary(r) {
  const total = r.clouds.reduce((v, x) => v + x.volume * x.units, 0)
  const active = r.collectors?.filter((q) => q.seconds > 0).length || 0
  return (
    title('可采体积', cubic(total)) +
    note(
      active
        ? num(active) + ' 个高槽采集中，距离或锁定中断将取消本轮。'
        : !r.ore
          ? '本区气云已采尽。'
          : r.clouds.length > 1
            ? '接近气云并锁定后启动高槽。主云和伴云分别计量。'
            : '接近气云并锁定后启动高槽。每轮完成后物资入舱。',
    ) +
    pads(
      jump('cargo', '查看库存', {}, 'small'),
      jump('survey', '采集器装配', { signalPane: 'gear', product: 7070 }, 'small'),
    )
  )
}
export function gasMarket(s, a) {
  if (a?.branch !== 'cloudGas') return ''
  const { atmosphere: kind, spectrum: key, twin } = a.stats
  const packed = a.role === 'compactCloud'
  const locations =
    kind === 3
      ? key === 320 || key === 540
        ? '渊海 · 五级及六级'
        : key === 28 || key === 32
          ? '渊海 · 三级至六级'
          : '渊海 · 笼状云区'
      : [regions[key]?.name, regions[key + 8]?.name].filter(Boolean).map(esc).join('、') +
        (kind === 2 ? ' · 低安与零安' : ' · 高安与低安')
  const amount = 100
  const other = item(s, twin)
  return `<section class="dg-pair" data-gas="${a.id}" style="--dg-color:${tint(packed ? twin : a.id)}">
  ${title('原气分布', packed ? '停靠解压' : '舰载压缩')}
  ${note(locations)}
  <div class="dg-stack">${plate(a)}<div>${names(s, a.id)}<small>100 份 · ${cubic(a.volume * amount)}</small></div>
   <span>⇄</span>${plate(other)}<div>${names(s, twin)}<small>100 份 · ${cubic(other.volume * amount)}</small></div></div>
  ${note('同样份数的运输体积对照。解压回收率 80% 至 95%，按整份向下取整。')}
  ${pads(tab('pickLot', packed ? '查看原气' : '查看压缩气', { id: twin, fromSheet: true }, 'small'), jump('survey', '探针扫描', { signalPane: 'scan' }, 'small'), jump('systems', packed ? '前往解压' : '舰载压缩', { sysTab: 'industry', product: a.id }, 'small'))}
 </section>`
}
