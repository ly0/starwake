import { icon, escapeHTML as esc, dist, num } from './icons.js'
import { stars } from './galaxy.js'
import { combatStrip } from './hitstrip.js'
import { batteryOptics } from './gunstock.js'
import { volleys } from './volley.js'
import { condition, layerNames, layerSummary, layerTitle, reserve } from './plating.js'
import {
  amount,
  ammunition,
  append,
  archiveSize,
  blank,
  channels,
  direction,
  encounters,
  flow,
  groups,
  loadSalvos,
  selectedRows,
  summarize,
  weapon,
} from './salvos.js'

const clock = new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})
const when = (r) => clock.format(r.at)
const place = (r) => stars[r.system]?.name || '未知星系'
const button = (key, label, glyph) =>
  `<button type="button" data-war="${key}" aria-label="${label}" title="${label}">${icon(glyph, 15)}</button>`
const chips = ['out', 'into', 'aid']
const label = { out: '造成伤害', into: '承受伤害', aid: '有效维修' }
const partial = (r, i) => (r.hp[i] ? num(r.hp[i]) : '·')
const peer = (r) => r.name || '未知信号'
const keyFor = (id) => 'sw.battle.1.' + id

function template() {
  return `<header class="war-top">
    <b>${icon('battle', 18)}战斗记录</b>
    <span class="war-live"></span>
    <div><button type="button" data-war="records" title="查看舰船与太空舱的战损报告">战损报告</button>${button('feed', '调整伤害提示位置', 'tune')}${button('freeze', '暂停滚动', 'pause')}${button('mini', '精简显示', 'minus')}${button('close', '关闭战斗记录 [Esc]', 'close')}</div>
  </header>
  <div class="war-select">
    <select aria-label="选择交战时间"></select>
    <label>${icon('search', 14)}<input type="search" placeholder="目标、武器或槽位" maxlength="48" aria-label="搜索目标、武器或槽位"></label>
  </div>
  <div class="war-figures"></div>
  <div class="war-curve"></div>
  <div class="war-filter" role="group" aria-label="按事件筛选"></div>
  <div class="war-grid war-head"><span>时间</span><span>事件</span><span>目标 / 来源</span><span>护盾</span><span>装甲</span><span>结构</span><span>合计</span></div>
  <div class="war-scroll" tabindex="0" aria-label="战斗明细"></div>
  <div class="war-confirm" hidden><span>清空这个标签页中当前角色的记录？</span><button data-war="cancel">取消</button><button data-war="erase">清空记录</button></div>
  <footer><span></span><button type="button" data-war="export" title="导出当前筛选结果为 JSON 文件">导出</button>
    <button type="button" data-war="clear">清空</button></footer>
  <button type="button" class="war-grip" aria-label="拖动或使用方向键调整记录窗口大小" title="调整大小"></button>`
}
function figures(summary) {
  return chips
    .map(
      (k) => `<div class="war-${k}" title="${layerSummary(summary.layers[k]) || label[k]}">
    <span>${label[k]}</span><strong>${num(summary.sums[k])}</strong>
    <small>末 10 秒　${(summary.ten[k] / 10).toFixed(1)} ${k === 'aid' ? 'HP/s' : 'DPS'}</small></div>`,
    )
    .join('')
}
function trace(summary) {
  const { bars, seconds, peak } = summary
  let svg = ''
  for (const [i, b] of bars.entries()) {
    const h = (k) => (b[k] ? Math.max(1, Math.round((b[k] / peak) * 23)) : 0)
    const out = h('out'),
      aid = h('aid'),
      into = h('into')
    const tip =
      clock.format(b.begin) +
      '–' +
      clock.format(b.end) +
      ' · 造成 ' +
      num(b.out) +
      ' · 承受 ' +
      num(b.into) +
      ' · 维修 ' +
      num(b.aid) +
      (b.denied ? ' · 未生效 ' + b.denied : '')
    svg += `<g transform="translate(${i * 10} 0)"><title>${tip}</title><rect class="war-focus" width="10" height="52"/>
      <rect x="1" y="${25 - out}" width="8" height="${out}" fill="var(--war-out)"/>
      <rect x="1" y="${25 - out - aid}" width="8" height="${aid}" fill="var(--war-aid)"/>
      <rect x="1" y="27" width="8" height="${into}" fill="var(--war-into)"/>
      ${b.denied ? '<path d="M5 23l3 3-3 3-3-3z" fill="#eef5ff"/>' : ''}</g>`
  }
  return `<svg viewBox="0 0 ${bars.length * 10} 52" preserveAspectRatio="none" role="img" aria-label="每格 ${seconds} 秒。上方为伤害输出和维修，下方为承受伤害">
    <path d="M0 26h400" stroke="#83a6bc55"/><path d="M0 10h400M0 42h400" stroke-dasharray="2 2" stroke="#86abc525"/>${svg}</svg>
    <div><span>${clock.format(bars[0].begin)}</span><span>${seconds} 秒 / 格</span><span>${clock.format(bars.at(-1).end)}</span></div>`
}
function disclosure(c, r) {
  const f = r.fire
  const facts = [
    place(r),
    dist(r.meters / 1000),
    r.device && '所属设备 ' + r.device,
    f && channels(f.group),
    ammunition(c,f),
    f?.hot && '过载 ' + f.hot + ' 件',
    f && (f.delay ? '飞行 ' + (f.delay / 1000).toFixed(1) + ' s' : '即时结算'),
    f?.base && '基础 ' + f.base,
    f?.base && '命中效率 ' + (f.efficiency || 0) + '%',
    layerSummary(r.hp),
    '帧 ' + r.frame,
  ]
  return `<div class="war-facts"><b>${esc(peer(r))}</b><span>${esc(facts.filter(Boolean).join('　·　'))}</span></div>`
}
function detail(c, r, expanded) {
  const type = flow(r),
    profile = weapon(c, r)
  const note = (channels(r.fire?.group) || '') + (r.fire?.hot ? ' 过载' : '')
  return `<button class="war-grid war-hit war-${type}" data-hit="${r.key}" aria-expanded="${expanded}" title="${esc([peer(r), profile, note, layerSummary(r.hp), '点击查看详情'].filter(Boolean).join(' · '))}">
    <time>${when(r)}</time><b>${direction(r)}</b>
    <span><bdi>${esc(peer(r))}</bdi><small>${esc(profile)} ${esc(note)}</small></span>
    ${layerNames.map((title, i) => `<span class="war-l${i}" aria-label="${title} ${r.hp[i]}">${partial(r, i)}</span>`).join('')}
    <strong>${type === 'aid' ? '+' : ''}${num(amount(r))}</strong>
  </button>${expanded ? disclosure(c, r) : ''}`
}
function unused(s) {
  const band = s.self ? condition(s) : null
  return `<div class="war-quiet">
    ${
      band
        ? `<div class="war-readout" title="${layerTitle(band)}">
      ${layerNames.map((l, i) => `<div class="war-l${i}"><span>${l}</span><i style="--left:${reserve(band.left[i], band.max[i])}%"></i><b>${num(band.left[i])} / ${num(band.max[i])}</b></div>`).join('')}
    </div>`
        : ''
    }
    <b>尚无交战记录</b><span>开火、受击或实际完成维修后，记录会出现在这里。</span></div>`
}

export function battleDesk(s) {
  const index = () => ({
    emitters:s.catalog?.emitters, lenses:s.catalog?.lenses, articles:s.products?.articles,
  })
  const open = document.getElementById('battle-open')
  const strip = s.combatStrip = combatStrip(s)
  const root = document.createElement('section')
  root.id = 'battle'
  root.setAttribute('aria-label', '战斗记录')
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-modal', 'false')
  root.hidden = true
  root.innerHTML = template()
  document.body.append(root)
  const get = (q) => root.querySelector(q)
  const part = (id) => get('.war-' + id)
  const ctl = (id) => get('[data-war="' + id + '"]')
  const list = part('scroll'),
    selector = get('select'),
    search = get('input')
  let data = blank(),
    pilot = '',
    cache = true,
    mode = 'all',
    episode = 'current',
    focus = 0,
    hold = null,
    pausedAt = 0
  let filtered = [],
    timer = 0,
    flushing = 0,
    drag = null,
    pageLimit = 60,
    priorFocus
  function bind(id) {
    if (id === pilot) return
    s.incoming?.clear()
    strip.bind(id)
    close()
    save()
    pilot = id
    data = blank()
    cache = true
    if (pilot)
      try {
        data = loadSalvos(sessionStorage.getItem(keyFor(id)))
      } catch {
        cache = false
      }
    reset()
    list.replaceChildren()
    filtered = []
    open.classList.remove('new-hit')
  }
  function save() {
    clearTimeout(flushing)
    flushing = 0
    if (pilot)
      try {
        if (data.rows.length) sessionStorage.setItem(keyFor(pilot), JSON.stringify(data))
        else sessionStorage.removeItem(keyFor(pilot))
        cache = true
      } catch {
        cache = false
      }
  }
  function reset() {
    search.value = ''
    mode = 'all'
    episode = 'current'
    focus = 0
    pageLimit = 60
    hold = null
    part('confirm').hidden = true
  }
  const isOpen = () => !root.hidden
  const paused = () => hold !== null
  function freeze(value) {
    if (value === paused()) return
    hold = value ? data.rows.slice() : null
    pausedAt = data.serial
    if (!value) {
      focus = 0
      pageLimit = 60
      list.scrollTop = 0
    }
    updateFlag()
  }
  function updateFlag() {
    const title = paused() ? '恢复滚动' : '暂停滚动'
    ctl('freeze').title = title
    ctl('freeze').setAttribute('aria-label', title)
    ctl('freeze').setAttribute('aria-pressed', String(paused()))
    ctl('freeze').innerHTML = icon(paused() ? 'play' : 'pause', 15)
    root.classList.toggle('is-still', paused())
    part('live').textContent = paused()
      ? '暂停' + (data.serial > pausedAt ? '  +' + num(data.serial - pausedAt) : '')
      : episode === 'current'
        ? '实时'
        : '回看'
  }
  function receive(batch) {
    const count = pilot && append(data, batch)
    if (!count) return
    // Split a grouped weapon flash over the firing sockets. A witness has
    // only the public colour and trajectory, never the private slot mask.
    const outgoing = []
    const fresh = data.rows.slice(-count)
    s.incoming?.receive(fresh)
    strip.receive(fresh)
    for (const r of fresh) {
      if (
        r.way !== 1 ||
        s.scene?.sector.id !== r.system ||
        (s.scene.sector.orbit || 0) !== r.orbit
      )
        continue
      // A public effect may already be detached from a lost hull.
      // Its journal entry stays valid, but the new pod is a different target.
      const fx = s.impacts?.findLast((b) => b.seq === r.n && b.victim === r.peer)
      if (fx?.detached) continue
      outgoing.push(r)
      if (fx?.source === s.id && r.fire?.group) {
        fx.bank = r.fire.group
        const optics = batteryOptics(s, fx, r)
        if (optics) fx.optics = optics
      }
    }
    for (const v of volleys(outgoing)) s.hitTrack?.(v.first.peer, v)
    if (!flushing) flushing = setTimeout(save, 600)
    if (root.hidden) {
      open.classList.add('new-hit')
      return
    }
    if (paused()) {
      updateFlag()
      return
    }
    // Respect a reader who has moved back in the results.
    if (list.scrollTop > 8 || focus) {
      freeze(true)
      return
    }
    if (!timer) timer = setTimeout(render, 120)
  }
  function render() {
    clearTimeout(timer)
    timer = 0
    if (root.hidden) return
    const items = hold || data.rows
    const spans = encounters(items)
    const current = spans[0]?.first?.episode
    if (episode !== 'current' && episode !== 'all' && !spans.some((e) => String(e.first.episode) === episode))
      episode = 'current'
    const stage =
      episode === 'all'
        ? items
        : items.filter((r) => r.episode === (episode === 'current' ? current : +episode))
    const catalogue = index()
    const rows = selectedRows(stage, catalogue, search.value)
    const all = summarize(rows)
    filtered = mode === 'all' ? rows : rows.filter((r) => flow(r) === mode)
    const summary = mode === 'all' ? all : summarize(filtered)
    const caption = ({ first, last, count }) =>
      esc(place(first)) + '　' + when(first) + ' – ' + when(last) + ' (' + count + ')'
    const options =
      `<option value="current">最近交战${spans.length ? '　' + caption(spans[0]) : ''}</option>
      <option value="all">全部交战　${items.length} 条</option>` +
      spans
        .slice(1)
        .map((g) => `<option value="${g.first.episode}">${caption(g)}</option>`)
        .join('')
    if (selector.dataset.view !== options) {
      selector.dataset.view = options
      selector.innerHTML = options
    }
    selector.value = episode
    selector.disabled = !items.length
    selector.title = selector.selectedOptions[0]?.textContent || ''
    updateFlag()
    const empty = !items.length
    root.classList.toggle('is-empty', empty)
    part('figures').innerHTML = figures(all)
    part('curve').innerHTML = trace(summary)
    const active = root.contains(document.activeElement) ? document.activeElement : null
    const preserve =
      active?.dataset.filter != null
        ? '[data-filter="' + active.dataset.filter + '"]'
        : active?.dataset.hit
          ? '[data-hit="' + active.dataset.hit + '"]'
          : ''
    part('filter').innerHTML = Object.entries(groups)
      .map(
        ([id, n]) =>
          `<button data-filter="${id}" class="war-${id}" aria-pressed="${mode === id}">${n}<span>${all.hits[id]}</span></button>`,
      )
      .join('')
    const scroll = list.scrollTop
    list.innerHTML = empty
      ? unused(s)
      : filtered.length
        ? filtered
            .slice(-pageLimit)
            .reverse()
            .map((r) => detail(catalogue, r, focus === r.key))
            .join('') +
          (filtered.length > pageLimit
            ? `<button class="war-more" data-war="more">更早的记录　${filtered.length - pageLimit} 条</button>`
            : '')
        : '<div class="war-quiet">没有符合条件的记录<button data-war="reset">重置筛选</button></div>'
    if (preserve) get(preserve)?.focus({ preventScroll: true })
    list.scrollTop = scroll
    const notes = [
      !cache && '无法保存到标签页',
      data.skipped && '漏记 ' + data.skipped + ' 条',
      data.pruned && '已替换 ' + data.pruned + ' 条',
    ]
    const status = get('footer span')
    status.textContent = [...notes, filtered.length + ' 条 · 标签页内保留 ' + archiveSize + ' 条']
      .filter(Boolean)
      .join('　')
    status.title = status.textContent + '。交战间隔超过 45 秒或离开当前区域后，另开一段。'
    ctl('export').disabled = !filtered.length
    ctl('clear').disabled = empty
  }
  function requery() {
    pageLimit = 60
    focus = 0
    list.scrollTop = 0
    render()
  }
  function download() {
    if (!filtered.length) return
    const report = {
      version: 1,
      pilot,
      skipped: data.skipped,
      pruned: data.pruned,
      events: filtered.map(({ key, ...r }) => ({
        ...r,
        location: place(r),
        weapon: weapon(index(), r),
        ...(r.fire?.unit ? { ammunition: ammunition(index(), r.fire) } : {}),
        channel: channels(r.fire?.group),
      })),
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: 'application/json;charset=utf-8' }),
    )
    a.download = 'Starwake-combat-' + filtered.at(-1).at + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  function close() {
    if (root.hidden) return
    const restore = root.contains(document.activeElement)
    root.hidden = true
    open.setAttribute('aria-expanded', 'false')
    if (restore && priorFocus?.isConnected) priorFocus.focus({ preventScroll: true })
    freeze(false)
    part('confirm').hidden = true
  }
  function toggle() {
    ctl('records').hidden = !s.features?.playerWrecks
    if (!root.hidden) return close()
    priorFocus = document.activeElement
    open.setAttribute('aria-expanded', 'true')
    open.classList.remove('new-hit')
    root.hidden = false
    list.scrollTop = 0
    render()
    reposition()
  }
  function mini() {
    const small = root.classList.toggle('war-mini')
    const label = small ? '展开显示' : '精简显示'
    ctl('mini').innerHTML = icon(small ? 'expand' : 'minus', 15)
    ctl('mini').title = label
    ctl('mini').setAttribute('aria-label', label)
    reposition()
  }
  function configureHits() {
    const resume = () => {
      root.style.visibility = ''
      if (!root.hidden) ctl('feed').focus({ preventScroll: true })
    }
    if (strip.start(resume)) root.style.visibility = 'hidden'
  }
  open.addEventListener('contextmenu', (ev) => {
    ev.preventDefault()
    ev.stopPropagation()
    configureHits()
  })
  open.addEventListener('click', toggle)
  selector.addEventListener('change', () => {
    episode = selector.value
    freeze(episode !== 'current')
    requery()
  })
  search.addEventListener('input', requery)
  list.addEventListener('scroll', () => {
    if (!root.hidden && list.scrollTop > 8 && !paused()) freeze(true)
  })
  root.addEventListener('click', (ev) => {
    ev.stopPropagation()
    const d = ev.target.closest('button')?.dataset
    if (!d) return
    if (d.hit) {
      const key = Number(d.hit)
      focus = focus === key ? 0 : key
      if (focus) freeze(true)
      render()
      const details = part('facts')
      if (details && details.getBoundingClientRect().bottom > list.getBoundingClientRect().bottom)
        list.scrollTop += details.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom
      return
    }
    if (d.filter) {
      mode = d.filter
      requery()
      return
    }
    switch (d.war) {
      case 'feed':
        return configureHits()
      case 'records':
        close()
        return s.reports?.open()
      case 'close':
        return close()
      case 'freeze':
        if (paused()) episode = 'current'
        freeze(!paused())
        return render()
      case 'mini':
        return mini()
      case 'export':
        return download()
      case 'more':
        pageLimit += 60
        freeze(true)
        return render()
      case 'clear':
        part('confirm').hidden = false
        return ctl('cancel').focus()
      case 'cancel':
        part('confirm').hidden = true
        return ctl('clear').focus()
      case 'erase':
        data = blank()
        strip.clear()
        save()
        reset()
        return render()
      case 'reset':
        reset()
        return render()
    }
  })
  function key(ev) {
    if (ev.isComposing || ev.defaultPrevented || document.querySelector('dialog[open],.ct-veil')) return false
    if (ev.key === 'Escape' && !root.hidden) {
      if (!part('confirm').hidden) part('confirm').hidden = true
      else if (ev.target === search && search.value) {
        search.value = ''
        requery()
      } else close()
    } else if (
      ev.shiftKey &&
      ev.code === 'KeyK' &&
      !ev.ctrlKey &&
      !ev.metaKey &&
      !ev.altKey &&
      !ev.target.closest?.('input,textarea,select,[contenteditable]') &&
      !document.body.classList.contains('cinema') &&
      s.self
    ) {
      if (!ev.repeat) toggle()
    } else return false
    ev.preventDefault()
    ev.stopPropagation()
    return true
  }
  root.addEventListener('keydown', (ev) => {
    if (key(ev)) return
    if (ev.target.matches('input,select') || ['Space', 'Enter'].includes(ev.code)) ev.stopPropagation()
  })
  for (const type of ['wheel', 'dblclick', 'contextmenu'])
    root.addEventListener(type, (ev) => ev.stopPropagation())
  function reposition(x, y) {
    if (root.hidden) return
    const box = root.getBoundingClientRect()
    const clamp = (v, max) => Math.max(4, Math.min(v, max - 4)) + 'px'
    root.style.left = clamp(x ?? box.left, innerWidth - box.width)
    root.style.top = clamp(y ?? box.top, innerHeight - box.height)
  }
  function size(w, h) {
    root.style.setProperty('--war-w', Math.round(Math.min(innerWidth - 8, Math.max(345, w))) + 'px')
    root.style.setProperty('--war-h', Math.round(Math.min(innerHeight - 8, Math.max(300, h))) + 'px')
    reposition()
  }
  part('grip').addEventListener('keydown', (ev) => {
    const delta = { ArrowUp: [0, -20], ArrowDown: [0, 20], ArrowRight: [20, 0], ArrowLeft: [-20, 0] }[ev.key]
    if (!delta) return
    ev.stopPropagation()
    ev.preventDefault()
    size(root.offsetWidth + delta[0], root.offsetHeight + delta[1])
  })
  root.addEventListener('pointerdown', (ev) => {
    ev.stopPropagation()
    const resize = ev.target === part('grip')
    if (ev.button !== 0 || (!resize && (!ev.target.closest('header') || ev.target.closest('button')))) return
    const box = root.getBoundingClientRect()
    drag = { resize, box, x: ev.clientX, y: ev.clientY, id: ev.pointerId }
    root.setPointerCapture(drag.id)
    ev.preventDefault()
  })
  root.addEventListener('pointermove', (ev) => {
    if (!drag || drag.id !== ev.pointerId) return
    const { resize, box } = drag,
      dx = ev.clientX - drag.x,
      dy = ev.clientY - drag.y
    if (resize) size(box.width + dx, box.height + dy)
    else reposition(box.x + dx, box.y + dy)
  })
  root.addEventListener('lostpointercapture', () => {
    drag = null
  })
  window.addEventListener('resize', () => reposition())
  window.addEventListener('pagehide', save)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) save()
  })
  return { bind, receive, toggle, key, isOpen, close }
}
