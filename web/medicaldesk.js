import { own } from './ui.js'
import { vehicleSpec } from './capspec.js'
import {
  icon,
  esc,
  num,
  go,
  portName,
  credit,
  dots,
  stamp,
  remaining,
  when,
  grade,
  pair,
  title,
  stat,
  note,
  pads,
  empty,
  tab,
  jump,
  modify,
  chooser,
  quote,
  learn,
  item,
  names,
  caption,
  rowItems,
  loadOf,
  field,
  number,
  form,
  input,
  option,
  pct,
  meter,
} from './chartkit.js'
import { clinicWard } from './clinicward.js'
import { atShelter } from './galaxy.js'
import { plate, preflight, badge, dataSheet, entries, statNames } from './batchcard.js'
const labels = ['魅力', '智力', '记忆力', '感知力', '意志力']
const courses = (s) => s.products.courses
const focus = (v) => v.course ?? 25
const mark = (s, i, n) => (n ? Math.ceil(250 * courses(s)[i].factor * 2 ** (2.5 * (n - 1))) : 0)
const skill = (s, id) => esc(courses(s)[id].name)
const picks = (s, b) => b.pages.academic
const available = (b, id) => loadOf(b.docked ? b.stock : b.cargo, id)
const untrained = (s, b, course) => !course.bridge && !picks(s, b).file.injected[courses(s).indexOf(course)]
const queue = (s, b) => picks(s, b).file.queue || []
const attributes = (a) =>
  `<div class="ct-stats ct-attributes">${labels.map((l, i) => stat(l, a.attributes[i] + '', 'ct-ice')).join('')}</div>`
export function source(s, v, key) {
  const id = key === 'course' ? s.products?.courses[focus(v)]?.item : v.product
  return { item: id || 0, course: key === 'course' ? focus(v) : 0 }
}
function rowLevels(achieved, expected) {
  return `<span class="ct-pips" aria-label="当前 ${achieved} 级，计划 ${expected} 级">${[1, 2, 3, 4, 5].map((k) => `<i class="${k <= achieved ? 'active' : k <= expected ? 'queued' : ''}"></i>`).join('')}</span>`
}
function rankNow(s, b, id) {
  const rank = b.ranks[id],
    planned =
      queue(s, b)
        .filter((k) => k[0] === id)
        .at(-1)?.[1] || rank
  return { rank, planned }
}
function courseList(s, v, b) {
  const term = field(v, 'courseMatch', '').trim().toLowerCase(),
    family = field(v, 'subjectType', '')
  const types = s.products.groups.find((g) => g.key === 'study').branches
  const branches = [
    ['', '全部分类'],
    ['learned', '已注入'],
    ['unread', '尚未注入'],
    ['bridge', '基础课程'],
    ...Object.entries(types),
  ]
  const rows = courses(s)
    .map((c, id) => {
      const manual = item(s, c.item),
        fresh = untrained(s, b, c)
      if (
        family &&
        (family === 'learned'
          ? fresh
          : family === 'unread'
            ? !fresh
            : family === 'bridge'
              ? !c.bridge
              : manual?.branch !== family)
      )
        return ''
      const { rank, planned } = rankNow(s, b, id)
      const group = c.bridge ? '基础课程' : caption(s, manual)
      if (term && !(c.name + ' ' + group + ' ' + String(c.item || '')).toLowerCase().includes(term)) return ''
      const status = c.bridge
        ? '基础'
        : fresh
          ? available(b, c.item)
            ? '待注入'
            : '未注入'
          : planned > rank
            ? '队列中'
            : rank === 5
              ? '已完成'
              : '已注入'
      return `<button data-do="ct" data-cmd="lesson" data-course="${id}" data-key="course-${id}" data-meta='{"id":${id}}' aria-pressed="${id === focus(v)}" class="ct-lot ct-lesson">
   <span><b>${skill(s, id)}</b><small>${group}　·　×${c.factor}</small></span><div>${rowLevels(rank, planned)}<small class="${fresh ? '' : 'ct-ice'}">${status}</small></div></button>`
    })
    .filter(Boolean)
  return `<aside class="ct-bookaside"><div class="ct-picker">${input(v, 'courseMatch', '', '搜索专业技能', 'maxlength=40')}<div>${option(v, 'subjectType', branches, '', '课程分类')}<span>${rows.length} 门</span></div></div><div class="ct-lots" data-key="course-${esc(term)}-${esc(family)}">${rows.join('') || empty('没有匹配的课程', 'skills')}</div></aside>`
}
const goto = (s, id, label = '', cls = 'small') => tab('lesson', label || skill(s, id), { id }, cls)
function queueBlock(s, v, b) {
  const q = queue(s, b),
    a = picks(s, b),
    paused = a.file.paused
  const list = q
    .map(([id, n], j) => {
      const finish = a.ends[j]
      const course = courses(s)[id],
        before = j ? a.ends[j - 1] : b.time,
        dt = finish - before
      return `<tr><td>${j + 1}</td><td>${goto(s, id, skill(s, id) + ' ' + grade[n], 'small text')}</td><td>${remaining(dt)}</td><td>${paused ? '已暂停' : when(s, finish)}</td><td>${quote('移除', 'remove', { course: id, node: j, slot: n }, course.item, 'small')}</td></tr>`
    })
    .join('')
  return `<div class="ct-card ct-queue">${title('进阶训练队列', q.length + ' / 150')}
 ${
   list
     ? `<div class="ct-panelrow"><strong>${paused ? '已暂停' : '预计全部完成　' + stamp(a.ends.at(-1))}</strong>
 ${quote(paused ? '恢复队列' : '暂停队列', paused ? 'study' : 'pause', {}, 0, 'small')}</div>
 <div class="ct-scroll"><table class="ct-table"><thead><tr><th>#</th><th>技能</th><th>训练时长</th><th>距完成</th><th></th></tr></thead><tbody>${list}</tbody></table></div>`
     : note('进阶队列为空。注入技能书后，可依次加入多个等级和依赖课程。离线期间继续训练。')
 }
 </div>`
}
function relevant(s, id) {
  const selected = entries(s).filter(({ a }) => a.group !== 'study' && (a.need?.some((r) => r[0] === id) || a.fabrication?.skills.some(r=>r[0]===id)))
  const next = courses(s).flatMap((c, n) => (c.need.some((r) => r[0] === id) ? [n] : []))
  const packs = []
  for (const x of selected) {
    const branch = x.a.branch
    if (!packs.some((p) => p.a.branch === branch)) packs.push(x)
  }
  return `<div class="ct-card">${title('该技能解锁的项目', selected.length + ' 种物资　·　' + next.length + ' 门后续技能')}
 ${next.length ? pads(...next.map((i) => goto(s, i))) : ''}
 ${packs.map(({ a, cat }) => `<div class="ct-pair"><span>${esc(cat)}</span>${learn(a.id, names(s, a.id), 'text small')}</div>`).join('')}
 ${!next.length && !packs.length ? note('此项用于舰船操作或专业服务。') : ''}</div>`
}
import { researchEffects } from './provenance.js'
const industrialLessons = {
  116: '每级缩短 4% 反应工时。适用于复合、混合和生化三类反应炉，技能 V 共缩短 20%。',
  279: '每级提高 2% 废料和炉坯的基础回收率。在基础回收率 50% 的设施，训练到 V 可回收 55%。',
  294: '每级增加一条并行反应线。所有设施共用这些名额，离线暂停的反应仍计入。制造任务单独计算。',
  295: '每级再增加一条并行反应线。两门批量技能都达到 V 时，可以同时进行 11 张反应工单。',
  296: '每级增加 5 跳远程反应范围，最多 25 跳。只经常规星门计算，远程签单与交付仅使用目标环厂个人仓。',
  297: '在制造中心用浓缩液和矿物制备增效剂。合成、标准需要 I，精制需要 III，强效需要 V。服用另查生体代谢。',
  299: '作为领航员，I 至 V 级依次开放球阵、平阵、幕墙、箭阵和保持相对位置。按 F 进入编队折航预览。普通队员无需此技能。',
  300: '扩大编队折航的可选范围和间距。初始 10 km 和 1 km，I 至 V 级分别开放 20、30、40、50、100 km，间距为对应范围的十分之一。两项可单独选择。',
}
function lesson(s, v, b) {
  const i = focus(v),
    c = courses(s)[i]
  const a = picks(s, b),
    f = a.file
  const { rank, planned } = rankNow(s, b, i)
  if (c.bridge)
    return `<div class="ct-card">${title(skill(s, i), rowLevels(rank, planned))}${note('该基础技能已与舰长技能档案同步。')}${go('skills', '查看基础技能', { tab: 'ranks', item: c.bridge - 1 }, 'primary')}</div>`
  const book = item(s, c.item),
    count = available(b, c.item),
    owned = f.injected[i]
  const rate = a.attributes[c.primary] + a.attributes[c.secondary] * 0.5
  const projected = [...b.ranks]
  for (const [j, lvl] of queue(s, b)) projected[j] = lvl
  const learned = rank === 5,
    done = planned >= 5 || learned
  const req = (levels) =>
    c.need
      .filter(([key, n]) => levels[key] < n)
      .map(([id, n]) => skill(s, id) + ' ' + grade[n])
      .join('、')
  const points = f.points[i] / 120,
    before = mark(s, i, rank),
    ceiling = mark(s, i, Math.min(5, rank + 1))
  const cost = Math.ceil(ceiling - points),
    queued = planned > rank

  const progress = learned ? 100 : pct(points - before, ceiling - before)
  const next = mark(s, i, planned + 1) - Math.max(points, mark(s, i, planned))
  const bypass = learned
    ? '已满级'
    : queued
      ? '需先移除此技能的排队等级'
      : req(b.ranks)
        ? '缺少先修技能'
        : cost > f.bank
          ? '未分配技能点不足'
          : ''
  const action = owned
    ? pads(
        !done
          ? quote(
              '加入队列　' + grade[planned + 1],
              'train',
              { course: i, slot: planned + 1 },
              book.id,
              'primary',
              req(projected) ? '请先安排 ' + req(projected) : '',
            )
          : '',
        !learned
          ? quote('分配 ' + num(cost) + ' SP', 'award', { course: i, slot: rank + 1 }, book.id, '', bypass)
          : '',
        learn(book.id, '技能书市场'),
      )
    : pads(
        quote('注入技能书', 'inject', { course: i }, book.id, 'primary', count ? '' : '请先取得技能书'),
        !count && b.docked && b.item === book.id && b.vendor
          ? quote(
              '购买一本　' + credit(b.vendor),
              'dealer',
              { course: i, count: 1, price: b.vendor },
              book.id,
              'primary',
            )
          : '',
        learn(book.id, '查市场'),
        book.stats?.keys ? jump('consulate', '现场兑换', { certificate: book.id }) : '',
      )
  return `<div class="ct-card ct-course">
 <div class="ct-panelrow"><div class="ct-pack">${plate(book)}<div><small>${caption(s, book)}　·　训练倍率 ×${c.factor}</small>
 <strong>${skill(s, i)}　${rank ? grade[rank] : '未训练'}</strong></div></div>${rowLevels(rank, planned)}</div>
 <div class="ct-stats">${stat(labels[c.primary] + ' + ' + labels[c.secondary] + ' / 2', dots(rate) + ' SP/分')}${stat('学习进度', num(Math.floor(points)) + ' / ' + num(ceiling) + ' SP')}${stat('技能书', owned ? '已注入' : (b.docked ? '本站 ' : '随舰 ') + count + ' 本', owned ? 'ct-good' : '')}</div>
 ${meter(progress)}
 ${industrialLessons[i]?note(industrialLessons[i]):''}
 ${book.stats?.keys ? note(researchEffects[i - 124]) : ''}
 ${i === 80 || book.stats?.seats ? note('每级增加 ' + num(book.stats.seats || 20) + ' 个军团名额。' + (i === 80 ? 'I 级可登记军团。' : book.stats?.federation ? '团长达到 V 级可创立联盟。' : '') + '升级后由团长在组织管理中更新编制。') : ''}
 ${action}${!owned ? note('注入会消耗一本技能书。已注入的技能永久保留。') : done ? '' : note('以当前属性估算，下一个排队等级耗时 ' + remaining(Math.ceil((next * 60) / rate)) + '。实际完成时间依照增效到期时间计算。')}
 ${c.need.length ? `<div class="ct-pads"><small>先修要求</small>${preflight(s, b, c)}</div>` : ''}
 </div>`
}
function training(s, v, b) {
  const a = picks(s, b)
  return `<div class="ct-top"><div><strong>专业技能</strong><small>${a.file.injected.filter(Boolean).length} 门已注入　·　${courses(s).length} 门可查</small></div>${stat('未分配技能点', num(a.file.bank) + ' SP', 'ct-gold')}${go('skills', '基础队列', { tab: 'queue' }, 'small')}${jump('clinic', '克隆与植入', {}, 'small')}</div>
 <div class="ct-book ${v.narrow ? 'ct-show-list' : ''}"><div class="ct-toggle">${modify(v.narrow ? '返回课程' : '查找技能', { narrow: !v.narrow }, 'small')}</div>
  ${courseList(s, v, b)}
  <div class="ct-read" data-key="lesson-${focus(v)}"><div class="ct-pad">
   ${attributes(a)}${lesson(s, v, b)}${queueBlock(s, v, b)}${relevant(s, focus(v))}
  </div></div>
 </div>`
}

function sockets(s, v, b) {
  const f = picks(s, b).file
  return `<div class="ct-card ct-sockets">${title('当前躯体', f.implants.filter(Boolean).length + ' / 10')}
  ${f.implants
    .map((id, i) => {
      const a = item(s, id),
        n = i + 1
      return `<div class="ct-socket" data-key="socket-${n}"><em>${String(n).padStart(2, '0')}</em>
    ${a ? plate(a) : `<span class="ct-blank">${icon('skills', 17)}</span>`}
    <span>${a ? tab('bioItem', esc(a.name), { id }, 'text small') : '空插槽'}</span>
    ${a ? quote('拔除', 'extract', {}, id, 'small') : tab('bioSlot', '选择', { n }, 'small')}</div>`
    })
    .join('')}</div>`
}
const effect = (k, n) =>
  pair(
    statNames[k] || esc(k),
    (n > 0 ? '+' : '') + dots(n, 3) + (['decode', 'preserve'].includes(k) ? '' : '%'),
    n < 0 ? 'ct-bad' : 'ct-good',
  )
function metabolism(s, v, b) {
  const a = picks(s, b),
    f = a.file
  const live = (f.doses || [])
    .map((d) => {
      const x = item(s, d.item)
      return `<div class="ct-therapy"><div class="ct-pack">${plate(x)}<div><strong>${esc(x.name)}</strong><small>槽 ${x.slot}　·　剩余 ${when(s, d.until, '正在更新')}　·　${stamp(d.until)}</small></div></div>
   ${
     Object.entries(d.adverse || {})
       .map(([k, n]) => effect(k, -n))
       .join('') || note('当前没有副作用')
   }</div>`
    })
    .join('')
  const total = Object.entries(a.effects || {})
    .sort(([x], [y]) => x.localeCompare(y))
    .map(([k, n]) => effect(k, n))
    .join('')
  return `<div class="ct-card">${title('生效中的增效剂', '同槽不可叠加')}${live || note('尚未使用增效剂')}</div>
 <div class="ct-card">${title('合并修正', '包含套装和不良反应')}<div class="ct-facts">${total || note('无附加修正')}</div>${attributes(a)}</div>`
}
function bodies(s, v, b) {
  const a = picks(s, b),
    f = a.file,
    capacity = b.ranks[65] + b.ranks[103]
  const pilots = (f.clones || [])
    .map((c) => {
      if(c.mobile){
        const host=s.fleet?.members?.find(m=>m.id===c.mobile)?.name||c.mobile
        return `<div class="ct-card" data-key="clone-${c.id}">${title('移动克隆 #'+c.id,'母舰席位')}
          ${pair('母舰',esc(vehicleSpec(s.catalog,c.vessel)?.name||'未知舰船'))}${pair('驾驶员',esc(host))}
          ${note('母舰在线且开启克隆舱时，同舰队成员可在普通空间站安全离舰后转存。母舰损失或席位关闭后，可在这里注销登记。')}
          ${pads(jump('systems','维护与克隆',{sysTab:'bay'},'primary'),quote('注销','retire',{node:c.id},0,'small',!b.docked?'请先停靠':''))}
        </div>`
      }
      const same = c.port === b.port,
        choices = s.catalog.hulls.flatMap((h, i) =>
          i && !(i === 7 && atShelter(c.port)) && !own(s.brief.career, i)
            ? [[i, h.name + '　' + credit(h.price)]]
            : [],
        )
      const shelf = option(v, 'craft' + c.id, [[0, '仅使用驻站舰船'], ...choices], 0, '目的港购舰选项')
      const slot = number(v, 'craft' + c.id, 0, 0, 50),
        mode = !same && slot ? 'purchase' : ''
      const ready = !b.docked ? '请先停靠' : !same && f.cooldown > s.now() ? '转存冷却中' : ''
      return `<div class="ct-card" data-key="clone-${c.id}">${title('备用克隆 #' + c.id, same ? '本站' : '异地')}
    ${go('map', esc(portName(c.port)), { item: c.port, berth: true }, 'small text')}
    ${pads(...c.implants.map((id, i) => (id ? learn(id, String(i + 1) + ' · ' + names(s, id), 'small') : '')).filter(Boolean)) || ''}
    ${!c.implants.some(Boolean) ? note('空白克隆，无植入体') : ''}
    ${!same ? form('目的站无可用舰船时', shelf) : ''}
    ${pads(quote(same ? '切换躯体' : '远程转存', 'swap', { node: c.id, slot, mode }, 0, 'primary', ready), quote('注销', 'retire', { node: c.id }, 0, 'small', !b.docked ? '请先停靠' : ''))}
   </div>`
    })
    .join('')
  return `<div class="ct-dual"><div><div class="ct-card">${title('意识转存', (f.clones || []).length + ' / ' + capacity)}
 ${pair('所在站', b.docked ? esc(portName(b.port)) : '未停靠')}${pair('远程冷却', when(s, f.cooldown, '就绪'))}
 ${pair('跨站间隔', 24 - b.ranks[66] + ' 小时')}
 ${pads(quote('建立备用克隆　9,000 CR', 'clone', {}, 0, 'primary', b.docked ? '' : '请先停靠'), jump('course', '意识转存', { course: 65 }, 'small'), jump('course', '多重转存', { course: 103 }, 'small'), jump('course', '缩短冷却', { course: 66 }, 'small'))}
 ${note('转存会互换两个躯体及各自的植入体。临时增效结束，学习加速剂随意识保留。本站切换无冷却。')}
 ${note('跨站前需清空货舱、完成托运并结束交战计时。舰船保留在原站，抵达后使用目的港的自有舰。当地没有舰船时，可另付 CR 购舰。', 'caution')}</div>
 ${sockets(s, v, b)}</div><div>${pilots || empty('尚未建立备用克隆', 'player', '研习意识转存后在停靠站建立克隆。')}</div></div>`
}
function intake(s, v, b) {
  const stock = b.docked ? b.stock : b.cargo,
    owned = rowItems(stock).filter(([id]) => item(s, id)?.group === 'neural')
  const selected = field(v, 'choice', 0)
  const wanted = +selected || v.product || owned[0]?.[0] || 5599
  const a = item(s, wanted)
  if (!a || a.group !== 'neural') return empty('请选择植入体或增效剂')
  const install = a.branch === 'implant',
    slot = a.slot
  const f = picks(s, b).file,
    used = install ? f.implants[slot - 1] : f.doses?.find((d) => item(s, d.item).slot === slot)?.item
  const why = !available(b, wanted)
    ? '请先在' + (b.docked ? '本站' : '随舰货舱') + '备货'
    : used === wanted
      ? '该型号已生效'
      : !install && used
        ? '该槽位仍有增效剂生效'
        : ''
  const options = owned.map(([id, n]) => [id, item(s, id).name + '　× ' + num(n)])
  if (!options.some(([id]) => id === wanted)) options.unshift([wanted, a.name + '　· 无库存'])
  return `<div class="ct-card">${title('物资选择', b.docked ? '本站仓库' : '随舰货舱')}
 ${form('可用的植入体与增效剂', option(v, 'choice', options, wanted, '物资选择'))}
 <div class="ct-pads">${jump('market', '植入体', { fields: { category: 'neural', match: '植入体' }, product: 5599 }, 'small')}${jump('market', '增效剂', { fields: { category: 'neural', match: '增效剂' }, product: 6446 }, 'small')}${learn(6581, '学习加速剂', 'small')}</div>
 ${badge(s, a)}${pads(
   quote(
     install ? '植入 ' + slot + ' 号槽' : '使用增效剂',
     install ? 'implant' : 'dose',
     {},
     wanted,
     'primary',
     why,
   ),
   learn(wanted, '市场详情'),
   !available(b, wanted) && !a.field && b.docked
     ? quote('采购一件', 'dealer', { price: a.price, count: 1 }, wanted)
     : '',
 )}
 ${used ? note((install ? '更换将销毁已安装的植入体　' : '增效槽尚在使用　') + names(s, used), 'caution') : ''}
 ${a.risk ? note('每项不良反应由服务器独立判定，可同时触发多项。', 'caution') : ''}
 ${a.dossier?go('industry','制剂蓝图与合同',{tab:'press',filterPlan:'dose',part:a.id},'small'):''}
 ${preflight(s, b, a)}${dataSheet(s, a)}</div>`
}
export function render(s, v, b, key) {
  if (key === 'course') return training(s, v, b)
  const panel = v.clinicTab || 'slots'
  const top = `<div class="ct-top"><div><strong>克隆与植入</strong><small>${b.docked ? esc(portName(b.port)) : '随舰医疗仓'}</small></div>
 ${chooser(panel, { slots: '植入体', dose: '增效剂与属性', body: '备用克隆', ward: '医疗母港' }, 'clinicTab')}${jump('course', '专业技能', { course: 9 }, 'small')}</div>`
  if (panel === 'ward') return top + clinicWard(s, v, b)
  if (panel === 'body') return top + bodies(s, v, b)
  return (
    top +
    `<div class="ct-dual ct-health"><div>${panel === 'slots' ? sockets(s, v, b) : metabolism(s, v, b)}</div><div>${intake(s, v, b)}${panel === 'slots' ? attributes(picks(s, b)) : ''}</div></div>`
  )
}
export function change(k, node, c) {
  if (k === 'choice') {
    c.v.product = +node.value
    c.need()
  }
}
export function action(cmd, x, c) {
  if (cmd === 'lesson') {
    if (c.v.tab !== 'specialty') return c.open('skills', { tab: 'specialty', course: x.id }, true)
    Object.assign(c.v, { course: x.id, narrow: false })
  } else if (cmd === 'bioItem' || cmd === 'bioSlot') {
    const stock = c.v.board.docked ? c.v.board.stock : c.v.board.cargo
    const list = c.s.products.articles.filter((a) => a.branch === 'implant' && a.slot === x.n)
    const id = x.id || list.find((a) => stock?.[a.id])?.id || list[0]?.id
    if (!id) return
    Object.assign(c.v, { product: id, fields: { ...c.v.fields, choice: id } })
  } else return
  c.need()
  c.refresh()
}
export function signed(c, m) {
  if (m.done === 'dose') c.v.clinicTab = 'dose'
}
