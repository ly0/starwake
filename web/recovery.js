import {
  field,
  qty,
  icon,
  esc,
  num,
  tab,
  modify,
  jump,
  learn,
  act,
  empty,
  grade,
  item,
  names,
  rowItems,
  cubic,
  pileSize,
  title,
  pair,
  note,
  pads,
  dots,
  when,
  meter,
} from './chartkit.js'
import { prevents } from './mandate.js'
import { pilotingPod } from './capspec.js'
import { lossIcon } from './lossitems.js'

const mark = (x) => (x.packed ? 'flotsam' : 'wreck')
const serial = (x) => ((x.player||x.operation||x.reagent) ? '#' + x.site : String(x.serial).padStart(2, '0'))
const right = {
  own: '本人',
  company: '同军团',
  shared: '公开',
  other: '他人',
  fleet: '同舰队',
  legal: '合法交战',
}
const gap = (x) => (x.gap < 1 ? Math.round(x.gap * 1000) + ' m' : dots(x.gap, 3) + ' km')
const ref = (x) => ({ ref: x.site, target: x.target })
const heading = (x) => esc(x.name.replace('无声织群 · ', ''))
const compare = (a, b) => a.gap - b.gap || a.serial - b.serial
const order = (rows) => [...rows].sort(compare)

function contact(x, picked) {
  const status = x.packed ? '货柜' : x.full ? '有货' : '已空'
  const title = `<span class="ct-hulk-row ${x.access}"><span>${icon(mark(x), 18)} ${serial(x)}</span><b>${heading(x)}</b><span class="${x.inside ? 'ready' : ''}">${gap(x)}</span><span>${right[x.access]} · ${status}</span>${x.locked ? icon('lock', 15) : '<i></i>'}</span>`
  return tab('pickHulk', title, { id: x.target }, 'ct-hulk-choice' + (picked ? ' selected' : ''))
}

function manifest(s, v, x) {
  const pod = pilotingPod(s)
  const owner = x.access === 'shared' ? '已开放领取' : esc(x.owner || '未知舰长') + ' · ' + right[x.access]
  const open = x.full && x.inside
  const caution = x.access === 'other'
  const risky = caution && x.risk === 'suspect'
  const prevent = risky && prevents(s, x.risk)
  const reason = prevent ? '完全保护已拦截取货。若接受风险，可从交战保护切换为部分保护。' : ''
  const warning = risky
    ? '取走后将获得 15 分钟嫌疑标记，其他飞行员可合法攻击你。'
    : caution
      ? '货物归属其他舰长，本地无帝国执法。'
      : ''
  const hint = caution ? '货主为' + esc(x.owner || '其他舰长') + '。' + warning : ''
  const payload = { ...ref(x), value: caution ? 1 : 0, lane: risky ? 1 : 0 }
  const stacks = x.items || []
  const load = (x.player||x.operation||x.reagent) ? stacks.reduce((t, g) => t + g.litres * g.count, 0) : pileSize(s, x.cargo)
  const head = title(
    (x.packed ? '漂浮货柜' : '随舰货物') + ' · ' + serial(x),
    open
      ? ((x.player||x.operation||x.reagent) ? num(stacks.length) + ' 项　' : '') + cubic(load)
      : x.full
        ? '开启距离 2.5 km'
        : '货舱已空',
  )
  const release =
    x.full && x.access === 'own'
      ? act(
          '放弃货权',
          'freeWreck',
          ref(x),
          'small',
          '',
          '确认向所有人开放「' + heading(x) + '」的剩余货物？开放后不能收回。',
        )
      : ''
  const notice = !x.full
    ? '没有剩余货物，仍可打捞残骸。'
    : !open
      ? '靠近至 2.5 km 内查看货物清单。'
      : pod
        ? '太空舱没有货舱或打捞器。可在这里查看货物，换乘舰船后再来回收。'
        : x.blocked
          ? esc(x.blocked)
          : ''
  const all =
    open && !pod
      ? act(
          caution ? '确认取货' : '全部取走',
          'takeWreck',
          (x.player||x.operation||x.reagent) ? { ...payload, note: 'all', trade: x.rev } : payload,
          caution ? 'warm' : 'primary',
          reason || x.blocked || '',
          hint,
        )
      : ''
  const actions = pads(all, release, !pod ? jump('cargo', '查看货舱', {}, 'small') : '')
  const stacksView = stacks
    .map((g) => {
      const stamp = 'loot' + x.site + '_' + x.rev + '_' + g.item
      const chosen = v.lootStamp === stamp
      const max = Math.min(g.count, g.fits)
      const n = Number(field(v, stamp, max))
      const disabled = !max ? '货舱不足' : reason
      const validate =
        !Number.isSafeInteger(n) || n < 1 || n > max ? '请输入 1 到 ' + num(max) + ' 的整数' : ''
      const take = (label, count, why = '') =>
        act(
          label,
          'takeWreck',
          { ...payload, note: 'stack', trade: x.rev, slot: g.item, price: count },
          'small ' + (caution ? 'warm' : 'primary'),
          disabled || why,
          hint ? '取走 ' + esc(g.name) + ' × ' + num(count) + '。' + hint : '',
        )
      const option =
        g.count === 1
          ? take('取走', 1)
          : modify(
              chosen ? '收起' : '选数量',
              { lootStamp: chosen ? '' : stamp },
              'small' + (chosen ? ' selected' : ''),
              disabled,
            )
      return `<div class="ls-stack" data-kind="${g.item}">
     ${lossIcon(g.item, g)}
     <span><b title="${esc(g.name)}">${esc(g.name)}</b><small>${cubic(g.count * g.litres)}${!pod && max < g.count ? ' · 可装 ' + num(max) : ''}</small></span>
     <strong>× ${num(g.count)}</strong>
     ${pod ? '' : option}
     ${
       chosen && !pod && max > 0
         ? `<div class="ls-split"><label>取货数量 ${qty(v, stamp, max, max, 1, '取货数量')}</label>
        <span>${validate || cubic(n * g.litres)}</span>${take('取走', n, validate)}</div>`
         : ''
     }
    </div>`
    })
    .join('')
  const rows = x.player||x.operation||x.reagent
    ? stacksView
    : rowItems(x.cargo)
        .map(([id, n]) => pair(learn(id, names(s, id), 'small text'), '× ' + num(n)))
        .join('')
  return `<div class="ct-card ls-intake ${x.access}">
     ${head}${pair('归属', owner, caution ? 'ct-gold' : '')}
     ${note(notice)}${x.full && !pod ? note(warning, 'alert') + note(reason) : ''}
     ${x.full ? actions : ''}${rows}
   </div>`
}

function salvageHead(s, kit, x, records) {
  const active = !!kit.target
  const task = active ? records.find((k) => k.target === kit.target) : x
  if (!task) return ''
  const chance = Math.max(0, Math.min(100, kit.chance + task.penalty))
  const marked = task.target === x.target
  const why = active
    ? ''
    : x.packed
      ? '货柜无法打捞'
      : !chance
        ? '技能或设备不足'
        : !x.locked
          ? '需先锁定'
          : x.gap * 1000 > kit.reach
            ? '超出作业距离'
            : s.self.energy < kit.draw
              ? '电容不足'
              : ''
  const order = act(
    active ? '停止打捞' : why || '启动打捞',
    'stripWreck',
    { ...ref(task), slot: kit.slot, value: active ? 0 : 1 },
    active ? 'small warm' : 'small primary',
    why,
  )
  const count = active
    ? '目标 ' + serial(task) + '　·　第 ' + ((kit.attempts || 0) + 1) + ' 轮　·　' + (kit.seconds || 0) + ' s'
    : ''
  const msg = active ? `<div>${count}</div>${meter((10 - (kit.seconds || 0)) * 10)}` : ''
  const model = item(s, kit.item)
  return `<div class="ct-head-unit${active ? ' busy' : ''}">
  <img src="/art/mill/${model?.art || kit.item}.webp" alt="" width="55" height="55">
  <div><strong>高 ${kit.slot + 1}　${names(s, kit.item)}</strong>
   <small>${dots(kit.reach / 1000, 1)} km　${kit.draw} GJ　<b>${dots(chance, 2)}%</b>${!marked ? ' · ' + serial(task) : ''}</small>${msg}</div>
   ${order}</div>`
}

export function recoverySelection(v, meta, id) {
  const row = meta?.entries.find((x) => x.target === id)
  v.chosenWreck = id || ''
  v.recoverySerial = row?.serial
  v.recoverySite = row?.site
}
export function retainRecovery(s, v, q) {
  const r = q.recovery
  if (!r?.entries?.length) return
  const rows = r.entries
  if (rows.some((x) => x.target === v.chosenWreck)) {
    recoverySelection(v, r, v.chosenWreck)
    return
  }
  if (v.chosenWreck && v.recoverySite) {
    // A crate replacing the same frame keeps its serial. Never transfer a
    // destructive action to another wreck just because rows were reordered.
    const crate = rows.find((x) => x.site === v.recoverySite && x.serial === v.recoverySerial && x.packed)
    if (crate) recoverySelection(v, r, crate.target)
    return
  }
  const candidate = rows.find((x) => x.target === s.selected) || order(rows)[0]
  recoverySelection(v, r, candidate.target)
}
export function recoveryDesk(s, v, q) {
  const r = q.recovery
  const pod = pilotingPod(s)
  const back = pads(
    q.room ? modify('查看现场', { signalPane: 'local' }) : '',
    modify('扫描其他信号', { signalPane: 'scan' }),
  )
  if (!r?.entries.length) return empty('附近没有可回收的物体', 'wreck', '残骸或货柜已移除。') + back
  const rows = order(r.entries)
  const picked =
    rows.find((x) => x.target === (v.chosenWreck || s.selected)) || (!v.chosenWreck ? rows[0] : null)
  const list = rows.map((x) => contact(x, x === picked)).join('')
  const full = rows.filter((x) => x.full).length
  const total = rows.filter((x) => !x.packed).length
  const ledger = `<div class="ct-card ct-resting">
  ${title('残骸与货柜', total + ' 具残骸　·　' + full + ' 处有货')}
  <div class="ct-hulk-row ct-hulk-header"><span>编号</span><span>目标</span><span>距离 ↑</span><span>归属与货物</span><i></i></div>
  <div class="ct-hulk-list">${list}</div>
  ${note('装载货物与打捞零件可以分别进行。先打捞会把未取货物转入原位货柜，货权保持不变。')}
  ${pads(q.room ? act('记录航标', 'save', { note: (q.room?.title || '战场') + ' · 回收点' }, 'small') : '', !pod ? jump('wing', '无人机指令', {}, 'small') : '', q.room ? modify('返回现场', { signalPane: 'local' }, 'small') : '')}
 </div>`
  if (!picked)
    return `<div class="ct-dual ct-salvage">${ledger}${empty('所选目标已移除', 'wreck', '请从左侧重新选择。')}</div>`
  const x = picked
  const t = s.self.sensors?.tracks?.find((t) => t.id === x.target)
  const status = t?.left
    ? '锁定中 ' + (t.left / 5).toFixed(1) + ' s'
    : (t && !t.waiting) || x.locked
      ? '已锁定'
      : ''
  const use = (kind, title, why = '') => tab('siteAction', title, { id: x.target, kind }, 'small', why)
  const scene = `<div class="ct-card ct-salvage-aim">
  ${title(heading(x), gap(x) + '　·　' + when(s, x.expires, '已消散'))}
  ${pads(tab('pilot', '跟随镜头', { id: x.target, kind: 'focusTarget' }, 'small'), use('approach', '接近'), use('stop', '停船'), s.features?.playerWrecks ? use('markWreck', x.packed ? '保存货柜位置' : '保存残骸位置') : '', !pod && !x.packed ? use('lock', status || '锁定残骸', status) : '')}
 </div>`
  const kit = r.tools?.length
    ? r.tools.map((a) => salvageHead(s, a, x, rows)).join('')
    : note('未装配打捞器。靠港后在勘探装配中安装高槽设备，或派出打捞无人机。') +
      pads(
        modify('勘探装配', { signalPane: 'gear', product: 7336 }, 'small'),
        learn(7336, '查看打捞器', 'small'),
      )
  const controls =
    pod || (x.packed && !r.tools?.some((a) => a.target))
      ? ''
      : `<div class="ct-card ct-operators">
 ${title('高槽打捞器', '残骸打捞 ' + grade[r.rank] + '　·　10 s / 轮')}
 ${kit}
 ${r.tools?.length ? note('残骸修正 ' + x.penalty + '%　·　植入修正 +' + dots(r.bonus) + '%　·　未成功会消耗电容重试。') : ''}
 </div>`
  return `<div class="ct-dual ct-salvage">${ledger}<div>${scene}${manifest(s, v, x)}${controls}</div></div>`
}
