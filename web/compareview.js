import { escapeHTML as esc, icon, num } from './icons.js'
import { roman, seconds, clock, timer } from './ui.js'
import { portName, herePort } from './galaxy.js'
import { cast, tile, specimen } from './fitmedia.js'
import { labelOf, slots } from './fitdata.js'
import { fmt } from './fitphysics.js'
import { training, rarity, company, label, relation, warehouse } from './partsdata.js'
import { qualificationPaths } from './fitcourses.js'
import { pips, queuedRanks } from './education.js'
import { openTrial } from './fitmotion.js'
import { speedAt } from './propulsion.js'
import { measurements, addBench, removeBench, newBench, sheets, attributes, seatOf } from './compareparts.js'

const button = (key, name, arg = '', style = '', hint = '', extra = '') =>
  `<button type="button" class="pm-btn ${style}" data-do="pmCompare" data-key="${key}" data-option="${arg}" ${hint ? 'aria-label="' + esc(hint) + '" title="' + esc(hint) + '"' : ''} ${extra}>${name}</button>`
const toggle = (key, name, on) => button(key, name, '', on ? 'active' : '', '', 'aria-pressed="' + !!on + '"')
const notes = {
  fit: '按当前技能计算每件设备的消耗和试装后的全船余量。红色负数表示超出。',
  skills: '补训只算追加时间。已排队的等级需等倒计时结束。购书按缺书远程直购估算。',
  hull: '试装使用当前角色与本舰其余槽位。未达到启用条件的方案只作模拟。',
  flight: '静止满推加力 6 秒，滑行从巡航极速收油。环绕为静止信标外 5 km 稳态值。',
  supply: '玩家卖价仅取本站有效卖单。兑换同时需要 LP 和星币，不同机构的 LP 不通用。',
}
function value(k, v) {
  if (v == null) return '—'
  if (k === 'rank' || k === 'trained') return roman[v]
  if (k === 'time') return v ? seconds(v) : '0 s'
  if (k === 'dealer' && v === 0) return '配发'
  if (k === 'align') return v.toFixed(1)
  if (typeof v === 'number') return fmt(v, 3)
  return esc(v)
}
function drawCurve(base, selected) {
  const a = base.fit.after?.drive,
    b = selected.fit.after?.drive
  if (!a || !b) return ''
  const cap = Math.max(a.peak, b.peak) * 1.02
  const line = (d) =>
    Array.from(
      { length: 81 },
      (_, n) =>
        (n ? 'L' : 'M') + (3 + n * 2.25) + ' ' + (54 - (48 * speedAt(d, n * 0.15, 6)) / cap).toFixed(2),
    ).join('')
  const marker = (d) => (54 - (48 * speedAt(d, 6, 6)) / cap).toFixed(2)
  return `<div class="mc-plot" aria-label="加速曲线。金色虚线为基准，蓝色为所选装备。第六秒结束加力，继续巡航。">
    <svg viewBox="0 0 186 56" aria-hidden="true"><path fill="none" stroke="#315163" opacity=".6" d="M3 6H183M3 18H183M3 30H183M3 42H183M3 54H183M3 6V54M48 6V54M138 6V54M183 6V54"/>
    <path stroke="#7899aa" stroke-dasharray="2 3" d="M93 1V54"/>
    <path stroke="#e6b879" stroke-width="1.65" fill="none" stroke-dasharray="4 3" d="${line(a)}"/>
    <path stroke="#80e8f6" stroke-width="1.8" fill="none" d="${line(b)}"/>
    <circle cx="93" cy="${marker(a)}" r="2.2" fill="#e6b879"/><circle cx="93" cy="${marker(b)}" r="2.3" fill="#9df9ff"/>
    </svg><div><span>起步</span><span>6 s 结束加力</span><span>12 s</span></div></div>`
}
function progress(s, row) {
  if (!row.queued?.end) return ''
  const paused = s.brief.career.books?.paused
  return paused ? '暂停 · ' + seconds(row.queued.end - paused) : timer(row.queued.end, '等待确认')
}
function twinned(s, b, page) {
  const { base, selected } = page
  const pair = [base, selected]
  const lenses = pair.map((r) => cast(r.id))
  const headings = pair
    .map(({ id, label: grade, g, ready, stats, problem }, i) => {
      const title = i ? '所选' : '基准'
      const cost = stats.ask ? '本港 ' + num(stats.ask) + ' CR' : label(s, g, id)
      return `<section class="mc-identity" data-unit="${id}">
      <div><span>${title}</span><b>${esc(g.name)}</b></div>
      <div><i class="pm-flag ${rarity(g)}">${esc(grade)}</i><small class="${ready ? 'plus' : 'minus'}">${esc(training(s, g))}</small><strong title="${esc(cost)}">${esc(cost)}</strong></div>
      <span class="mc-grade-hint ${problem ? 'minus' : 'plus'}" title="${esc(problem || '试装条件已满足')}">${esc(stats.fit)}</span>
    </section>`
    })
    .join('')
  const ids = lenses.map((v) => v.model).join(',')
  const image = ({ whole, open }) => `<img src="${b.explode ? open : whole}" alt="" draggable="false">`
  const action = (key, glyph, name, hint) => button(key, icon(glyph, 14) + name, '', 'plain', hint)
  return `<section class="mc-double" data-key="linked">
    <div class="mc-id-row">${headings}</div>
    <div class="mc-glass">
      <div class="mc-ports" data-key="pair-${ids}" data-pair="${ids}" data-persist data-model="-1" data-explode="${+!!b.explode}" data-reset="${b.reset || 0}" role="img" aria-label="${esc(base.g.name + ' 和 ' + selected.g.name + ' 模型，各自缩放')}"></div>
      <div class="mc-fallback">${lenses.map(image).join('')}</div>
      <div class="mc-finder" aria-hidden="true"><span></span><span></span></div>
      <div class="mc-link-hint">${lenses[0].model === lenses[1].model ? '共用外形 · ' : ''}各自缩放</div>
      <div class="mc-drag-hint">拖动同步旋转　滚轮缩放</div>
    </div>
    <div class="mc-link-tools">
      ${action('pin', 'repeat', '对调', '交换基准与所选型号')}
      ${action('unfold', 'tune', b.explode ? '组装' : '拆解', '同步切换整机与分解视图')}
      ${action('home', 'focus', '复位', '复位角度和缩放')}
      <div class="mc-spacer"></div>
      ${action('prev', 'left', '上件', '选择上一件可见型号') + action('next', 'right', '下件', '选择下一件可见型号')}
    </div>
  </section>`
}
function titleBar(s, b, page, box) {
  const { seat, selected: row, base } = page
  const { g, id, stats } = row
  const group = slots[b.group]
  const hull = s.catalog.hulls[seat.ship.hull]
  const old = seat.old && s.catalog.hardware[seat.old]
  const seatPicker = seat.ids.length
    ? seat.ids
        .map((n) =>
          button(
            'seat',
            labelOf(n),
            n,
            seat.slot === n ? 'active' : '',
            labelOf(n) + ' · ' + (s.catalog.hardware[seat.ship.slots[n] & 127]?.name || '空槽'),
          ),
        )
        .join('')
    : '<span>无适配槽</span>'
  const reason = row.problem || '当前技能和装配资源满足要求'
  const want =
    !row.ready && row.learn?.jobs.length && row.fit.after?.issues.length === 1
      ? '需补训 ' +
        seconds(row.learn.total) +
        (row.stats.books ? '　缺书 ' + num(row.stats.books) + ' CR' : '　无需再购书')
      : reason
  const dock = s.self.docked
  const selling = stats.ask
  const price = selling
    ? '本港玩家 ' + num(selling) + ' CR'
    : g.corp
      ? company(s, g).name
      : group + ' · ' + (g.category || '舰船装备')
  const chart = b.tab === 'flight' ? drawCurve(base, row) : ''
  const indicator =
    b.tab === 'skills'
      ? ['time', 'books']
      : b.tab === 'hull'
        ? ['hold', 'ehp']
        : b.tab === 'supply'
          ? ['ask', 'stock']
          : ['freeCPU', 'freePG']
  const secondary = indicator
    .map((k) => {
      const [name, unit] = attributes[k]
      if (k === 'time' && row.queued?.end) return `<div>队列剩余<b>${progress(s, row)}</b></div>`
      return `<div>${name}<b>${value(k, stats[k])} ${k !== 'time' && stats[k] != null ? unit : ''}</b></div>`
    })
    .join('')
  return `<div class="mc-toolbar">
    ${button('exit', icon('left', 14) + ' 返回', '', 'plain', '返回装备详情')}
    <h2>装备比较</h2>
    ${button('pair', b.paired ? '收起检视' : '双件检视', '', b.paired ? 'active' : '', page.shown.length < 2 ? '需要至少两件可见装备' : '并排查看两件装备', 'aria-pressed="' + !!b.paired + '"' + (page.shown.length < 2 ? ' disabled' : ''))}
    <span class="mc-ship">${esc(hull.name)}${b.pattern ? ' · 试装' : ''}</span>
    <div class="mc-seats" aria-label="比较槽位">${seatPicker}</div>
    </div>
    ${
      b.paired
        ? twinned(s, b, page)
        : `<section class="mc-hero" data-key="profile">
    <div class="mc-art" data-key="view-${id}">${specimen(id, b)}${button('unfold', b.explode ? '组装' : '拆解', '', 'plain')}</div>
    <div class="mc-caption">
      <div class="mc-grade"><span class="pm-flag ${rarity(g)}">${row.label}</span>${esc(price)}</div>
      <h3 title="${esc(g.name)}">${esc(g.name)}</h3>
      <div class="mc-price"><b>${label(s, g, id)}</b><span class="${row.ready ? 'plus' : 'minus'}">${esc(training(s, g))}</span></div>
      <div class="mc-note ${row.problem ? 'blocked' : ''}" title="${esc(reason)}">${row.queued?.end && row.fit.after?.issues.length === 1 ? '已排队　' + progress(s, row) + '　·　完成后可启用' : esc(want)}</div>
    </div>
    ${chart || '<div class="mc-gauges">' + secondary + '</div>'}
    </section>`
    }
    <div class="mc-actions">
      ${button('market', '市场详情') + (g.corp ? button('lp', '忠诚商店', '', 'gold') : '')}
      ${row.fit.plan ? button('fit', '装配模拟', '', 'blue') + button('trial', '动力试航') : ''}
      ${row.problem && row.fit.plan ? button('learn', '规划所需技能') : g.requires ? button('learn', '查看技能') : ''}
      <span class="mc-spacer"></span>
      ${button('family', '＋ 同系列', '', '', '加入所选装备的全部衍生型', relation(s, id).every((n) => b.ids.includes(n)) ? 'disabled' : '')}
      ${old && !b.ids.includes(seat.old) ? button('mounted', '＋ 已装', '', '', '加入此槽位现有的' + old.name) : ''}
    </div>
    <div class="mc-deck">
    <div class="mc-tabs" aria-label="属性分组">${Object.entries(sheets)
      .map(([key, [name]]) =>
        button('tab', name, key, b.tab === key ? 'active' : '', '', 'aria-pressed="' + (b.tab === key) + '"'),
      )
      .join('')}</div>
    <div class="mc-options">
      ${toggle('ready', '技能满足', b.ready)}${toggle('diff', '只看差异', b.different)}
      <span>${page.shown.length} / ${b.ids.length}</span>
    </div></div>
    <div class="mc-reference">
    ${icon('flag', 13)}<span title="${esc(base.g.name)}">基准　${esc(base.g.name)}</span>
    ${b.paired ? '' : button('pin', '以所选为基准', '', 'plain', '', b.base === b.focus ? 'disabled' : '')}
    <small>${b.tab === 'supply' ? (dock ? esc(portName(herePort(s))) + (box.data?.asks ? '　' + clock(box.data.time) : '　等待报价') : '停靠后查看玩家卖价') : old ? '原装　' + esc(old.name) : '原装位为空'}</small>
    </div>`
}
function matrix(s, b, page) {
  const { shown, selected, base, columns } = page
  const order = (key) => (b.by === key ? (b.reverse ? 'descending' : 'ascending') : 'none')
  const head = (key) => {
    const [caption, unit, , hint] = attributes[key] || ['型号', '', 0, '按名称排序']
    return `<th scope="col" data-col="${key}" aria-sort="${order(key)}">
      ${button(
        'sort',
        '<span>' +
          caption +
          (b.by === key ? (b.reverse ? ' ↓' : ' ↑') : '') +
          '</span><small>' +
          (unit || (key === 'name' ? '点表头排序' : '')) +
          '</small>',
        key,
        'plain',
        hint,
      )}</th>`
  }
  const cells = (r) =>
    columns
      .map((k) => {
        const x = r.stats[k],
          y = base.stats[k]
        const diff = typeof x === 'number' && typeof y === 'number' ? x - y : 0
        const direction = attributes[k][2]
        const bad =
          ((k === 'freeCPU' || k === 'freePG' || k === 'room') && x < 0) ||
          (k === 'fit' && r.problem) ||
          (k === 'rank' && !r.ready) ||
          (k === 'ownedLP' && r.g.corp && x < r.g.lp)
        const delta = !!direction && diff !== 0
        const tone = bad
          ? 'minus'
          : delta
            ? diff * direction > 0
              ? 'plus'
              : 'minus'
            : k === 'fit' || (k === 'rank' && r.ready && x)
              ? 'plus'
              : ''
        const caption = k === 'fit' ? r.problem : k === 'rank' ? training(s, r.g) : attributes[k][3]
        const changed = delta
          ? (diff < 0 ? '−' : '+') + (k === 'time' ? seconds(Math.abs(diff)) : fmt(Math.abs(diff), 3))
          : ''
        const sub = changed || (k === 'state' && progress(s, r))
        const levels = k === 'rank' && r.g.requires ? pips(s, ...r.g.requires) : ''
        return `<td data-col="${k}" class="${tone}" title="${esc(caption)}">${value(k, x)}${levels}${sub ? '<small>' + sub + '</small>' : ''}</td>`
      })
      .join('')
  const line = (r) => {
    const { id, g } = r
    const ref = id === base.id
    const mark = ref ? '基准' : r.label
    const flag = r.ready ? '' : ' · ' + training(s, g)
    const role = ref ? 'reference' : rarity(g)
    return `<tr data-key="sample-${id}" data-part="${id}" class="${selected === r ? 'chosen' : ''} ${role}">
      <th scope="row">${button(
        'focus',
        tile(id) + '<span><b>' + esc(g.name) + '</b><small>' + esc(mark + flag) + '</small></span>',
        id,
        'plain mc-name',
        g.name + '　' + training(s, g),
        'aria-pressed="' + (selected === r) + '"',
      )}
      ${button('remove', icon('close', 12), id, 'plain mc-remove', '从比较中移除' + g.name, b.ids.length < 2 ? 'disabled' : '')}</th>
      ${cells(r)}</tr>`
  }
  // Keep the casts and the first two data rows in the same order.
  // Column sorting still controls every other candidate and the arrow keys.
  const ordered = b.paired ? [base, selected, ...shown.filter((r) => r !== base && r !== selected)] : shown
  return `<div class="mc-scroll pm-scroll" data-key="table-${b.tab}" role="region" aria-label="装备比较表，横向滚动查看更多属性" tabindex="0">
    <table><thead><tr>${head('name')}${columns.map(head).join('')}</tr></thead>
    <tbody>${ordered.map(line).join('')}</tbody></table>
    ${!shown.length ? '<div class="mc-empty">没有已满足技能的型号。' + button('ready', '显示全部') + '</div>' : !columns.length ? '<div class="mc-empty">这些型号在本组属性上没有差异。' + button('diff', '显示全部属性') + '</div>' : ''}
    </div>`
}

export function compareBody(s, v, box) {
  const b = v.bench
  const page = measurements(s, b, box)
  const context = notes[b.tab]
  return `<main class="mc-panel${b.paired ? ' mc-linked' : ''}" aria-label="按相同槽位比较装备" data-key="comparison">
    ${titleBar(s, b, page, box)}${matrix(s, b, page)}
    <footer><i></i>${context}</footer>
    <div class="mc-drop">松开加入比较</div></main>`
}

export function compareAction(ctx, d, leave) {
  const { s, v, open, toast, refresh, need } = ctx
  if (!v.bench) {
    if (d.key !== 'open') return
    v.bench = newBench(s, v.item, v.preferred)
    v.mobile = 'details'
    v.reveal = true
    need()
    return refresh()
  }
  const b = v.bench
  const id = b.focus,
    g = s.catalog.hardware[id]
  switch (d.key) {
    case 'exit':
    case 'market':
    case 'lp':
      return leave(id, d.key === 'market' ? 'data' : d.key === 'lp' ? 'lp' : v.section, seatOf(s, b).slot)
    case 'fit':
    case 'trial':
    case 'learn': {
      const { selected: row } = measurements(s, b, warehouse(s, v))
      const { plan, code, idx, after } = row.fit
      if (d.key === 'fit' && plan)
        return open('ship', { tab: 'outfit', pattern: code, fromControls: true, focusSlot: idx })
      if (d.key === 'trial' && plan)
        return openTrial(s, plan, after, g.name, g.active === 'boost' ? 'surge' : 'start')
      if (d.key === 'learn') {
        const routes = row.problem && plan && qualificationPaths(s, plan)
        if (routes?.length) {
          const goals = routes[0],
            rank = queuedRanks(s)
          const item = (goals.find((k) => rank[k.skill] < k.rank) || goals[0]).skill
          return open('skills', {
            tab: 'plans',
            item,
            goals,
            routes,
            fromShip: code,
            planName: g.name + ' · 装配',
          })
        }
        if (g.requires) {
          const [item, rank] = g.requires
          if (!row.ready && queuedRanks(s)[item] < rank)
            return open('skills', {
              tab: 'plans',
              item,
              goals: [{ skill: item, rank }],
              planName: g.name + ' · 要求',
            })
          return open('skills', { tab: row.ready ? 'ranks' : 'queue', item })
        }
        return toast('调整槽位或设备后再规划技能', false)
      }
      return
    }
    case 'focus':
    case 'add':
      if (!addBench(s, b, +d.option)) return toast('请加入同类槽位的装备', false)
      if (b.ready && !measurements(s, b, warehouse(s, v)).selected.ready) b.ready = false
      v.mobile = 'details'
      break
    case 'family':
      addBench(s, b, id, true)
      break
    case 'mounted':
      addBench(s, b, seatOf(s, b).old)
      break
    case 'remove':
      removeBench(b, +d.option)
      break
    case 'pair':
      b.paired = !b.paired && b.ids.length >= 2
      if (b.paired && b.base === b.focus) {
        // Keep the shopping target intact. If possible compare against
        // the actual item being replaced. Never add an unrequested row.
        const old = seatOf(s, b).old
        if (old !== id && b.ids.includes(old)) b.base = old
      }
      break
    case 'home':
      b.reset = (b.reset || 0) + 1
      break
    case 'prev':
    case 'next': {
      const { shown } = measurements(s, b, warehouse(s, v))
      if (shown.length < 2) return
      const step = d.key === 'prev' ? -1 : 1
      const candidates = shown.length > 2 ? shown.filter((r) => r.id !== b.base) : shown
      const current = candidates.findIndex((r) => r.id === id)
      if (current < 0) return
      b.focus = candidates[(current + step + candidates.length) % candidates.length].id
      break
    }
    case 'pin':
      if (b.paired) {
        b.focus = b.base
        if (b.ready && !measurements(s, b, warehouse(s, v)).selected.ready) b.ready = false
      }
      b.base = id
      break
    case 'seat':
      if (seatOf(s, b).ids.includes(+d.option)) b.slot = +d.option
      break
    case 'tab':
      if (!Object.hasOwn(sheets, d.option)) return
      b.tab = d.option
      b.by = ''
      break
    case 'diff':
      b.different = !b.different
      break
    case 'ready':
      b.ready = !b.ready
      break
    case 'sort':
      if (b.by !== d.option) {
        b.by = d.option
        b.reverse = false
      } else if (!b.reverse) b.reverse = true
      else b.by = ''
      break
    case 'unfold':
      b.explode = !b.explode
      break
    default:
      return
  }
  if (b.paired || (b.ready && (d.key === 'ready' || d.key === 'remove'))) {
    const visible = b.ready ? measurements(s, b, warehouse(s, v)).shown.map((r) => r.id) : b.ids
    if (visible.length && !visible.includes(b.focus)) b.focus = visible[0]
    if (b.paired && visible.length < 2) {
      b.paired = false
      toast('可见型号不足两件，已收起双件检视', false)
    } else if (b.paired && (b.base === b.focus || !visible.includes(b.base))) {
      const filtered = !visible.includes(b.base)
      b.base = id !== b.focus && visible.includes(id) ? id : visible.find((k) => k !== b.focus)
      if (filtered) toast('原基准已筛除，当前基准为' + s.catalog.hardware[b.base].name)
    }
  }
  if (b.paired || d.key === 'pair') {
    v.reveal = true
    b.reveal = true
  }
  refresh()
}

// Keep dragging scoped to this rendering of the market. A text drop
// from elsewhere is never interpreted as an equipment ID.
export function wireCompare(root, ctx) {
  root.comparing = ctx
  if (ctx.v.bench.reveal) {
    const body = root.querySelector('.mc-scroll')
    const row = body?.querySelector('tr.chosen')
    if (row && body.clientHeight) {
      const head = body.querySelector('thead').offsetHeight
      const gap = row.offsetTop - body.scrollTop - head
      if (ctx.v.bench.paired) body.scrollTop = 0
      else if (gap < 0 || gap + row.offsetHeight > body.clientHeight - head) {
        body.scrollTop = row.offsetTop - (body.clientHeight + head - row.offsetHeight) / 2
      }
      ctx.v.bench.reveal = false
    }
  }
  if (root.didWire) return
  root.didWire = true
  let held = 0
  const reset = () => {
    held = 0
    root.classList.remove('moving-part')
  }
  const enter = (part) => {
    if (part && root.comparing.v.bench) compareAction(root.comparing, { key: 'focus', option: part })
  }
  root.addEventListener('dragstart', (ev) => {
    const button = ev.target.closest('.pm-part[draggable="true"]')
    if (!button || !ev.dataTransfer) return
    held = Number(button.dataset.id)
    ev.dataTransfer.effectAllowed = 'copy'
    ev.dataTransfer.setData('text/plain', root.comparing.s.catalog.hardware[held].name)
  })
  root.addEventListener('dragover', (ev) => {
    if (!held || !ev.target.closest('.mc-panel')) return
    ev.preventDefault()
    root.classList.add('moving-part')
    ev.dataTransfer.dropEffect = 'copy'
  })
  root.addEventListener('dragleave', (ev) => {
    if (!ev.relatedTarget?.closest?.('.mc-panel')) root.classList.remove('moving-part')
  })
  root.addEventListener('drop', (ev) => {
    if (!held || !ev.target.closest('.mc-panel')) return
    ev.preventDefault()
    const id = held
    reset()
    enter(id)
  })
  root.addEventListener('dragend', reset)
  root.addEventListener('click', (ev) => {
    const row = ev.target.closest('tr[data-part]')
    if (row && !ev.target.closest('button')) enter(+row.dataset.part)
  })
}
