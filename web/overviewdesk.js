import { localExceptions, markerFilter, reorderReadings } from './overviewfilters.js'
import { fleetGuide } from './fleetguide.js'
import { overviewShare } from './overviewshare.js'
import { createPane } from './overviewpane.js'
import { overviewMenu } from './overviewmenu.js'
import {
  deskKey,
  filters,
  ownerOf,
  moveTab,
  readDesk,
  planFor,
  planKey,
  reconcileDesk,
} from './watchlayout.js'
import { tabLimit, tabShortcut } from './watchplan.js'

export function overviewDesk(s, controls) {
  const { refresh, windows, toast } = controls
  const main = document.querySelector('#overview')
  const add = document.querySelector('#overview-add')
  const strip = document.querySelector('#watch-tabs')
  const quick = document.querySelector('#tabs')
  const desktop = matchMedia('(min-width: 900px)')
  const { library } = s.watchlist
  const popup = overviewMenu()
  const guide = fleetGuide(s)
  const panes = new Map()
  const names = new Map(
    [...quick.querySelectorAll('[data-filter]')].map((b) => [b.dataset.filter, b.textContent]),
  )
  const label = (key) => names.get(key) || planFor(library, key)?.name || '总览'
  const index = (key) => library.plans.indexOf(planFor(library, key))
  const current = () => (s.watchlist.current() ? planKey(s.watchlist.current()) : s.filter)
  const ready = () => s.scene && s.self && !document.querySelector('dialog[open]')
  const repaint = () => {
    if (s.self && s.scene) refresh()
  }
  const owner = (key) => ownerOf(layout, key)
  const detached = (key) => desktop.matches && !!owner(key)
  const allKeys = () => [...filters, ...library.plans.map(planKey)]
  let saved,
    warning = false
  try {
    saved = localStorage.getItem(deskKey)
  } catch {}
  const layout = readDesk(saved, library)
  const exceptions = localExceptions(s, refresh)
  const lens = markerFilter(s, layout, library, desktop)
  const share = overviewShare(s, { layout, label, send: controls.send, toast, install })
  function install(next, append) {
    popup.hide()
    if (!append) {
      exceptions.clear(main)
      for (const pane of panes.values()) pane.dispose(false)
      panes.clear()
      Object.assign(layout, next.layout)
      controls.directory.clear()
      s.filter = next.library.active < 0 ? 'all' : 'personal'
    }
    Object.assign(library, next.library)
    s.watchlist.updateStrip()
    leaveMain()
    sync()
    repaint()
  }
  function save() {
    try {
      localStorage.setItem(deskKey, JSON.stringify(layout))
    } catch {
      if (!warning) toast('当前浏览器无法保存窗口位置', false)
      warning = true
    }
  }
  const short = (w) => label(w.active) + (w.tabs.length > 1 ? ' 等 ' + w.tabs.length + ' 项' : '')
  function close(w) {
    layout.windows = w ? layout.windows.filter((item) => item !== w) : []
    commit()
  }
  function focus(key) {
    const w = owner(key)
    if (!w || !desktop.matches) return
    w.active = key
    w.collapsed = false
    panes.get(w.id)?.frame.raise()
    commit()
  }
  function leaveMain() {
    if (s.filter === 'personal' && detached(current())) {
      // The selected object is shared. Moving the filter must not select
      // a different ship or cancel a lock, approach or target command.
      s.watchlist.builtin()
      s.filter = 'all'
    }
  }
  function transfer(key, to, before, point) {
    if (!desktop.matches || !allKeys().includes(key)) return
    const dest = moveTab(layout, key, to, before)
    leaveMain()
    if (dest) {
      commit()
      const frame = panes.get(dest.id)?.frame
      if (point && to == null) frame?.place(point)
      frame?.raise()
    } else {
      sync()
      if (index(key) >= 0 && before) s.watchlist.reorder(index(key), index(before))
      save()
      repaint()
    }
  }
  function initial(panel) {
    const rect = main.getBoundingClientRect()
    const width = Math.min(368, Math.max(278, rect.width || innerWidth * 0.218))
    // Use the dial size even for an empty channel list. Only automatic
    // panes use this space. Explicitly dragged windows keep their origin.
    const top = Math.ceil(parseFloat(getComputedStyle(document.querySelector('#locks')).getPropertyValue('--sight-clearance')) || 188)
    const rack = document.querySelector('.vitals')?.getBoundingClientRect()
    const limit = Math.min(innerHeight-130, rack?.height ? rack.top-8 : innerHeight-186)
    const height = Math.min(347, Math.max(168, Math.floor((limit - top - 4) / 2)))
    const right = rect.width ? rect.left - 4 : innerWidth - width - 18
    const base = { w: width, h: height, x: right - width, y: top }
    const peers = [...panes.values()]
      .filter((p) => p.panel !== panel)
      .map((p) => p.panel.getBoundingClientRect())
    const free = (x, y) =>
      peers.every((p) => x + width <= p.left || x >= p.right || y + height <= p.top || y >= p.bottom)
    for (let x = base.x; x > 46; x -= width + 4) {
      for (let y = top; y + height <= limit; y += height + 4)
        if (free(x, y)) return { ...base, x, y }
    }
    const delta = (peers.length % 8) * 27
    return { ...base, x: base.x - delta, y: base.y + delta }
  }
  function sync() {
    const wide = desktop.matches
    main.classList.toggle('position-locked', wide && layout.main.locked)
    main.classList.toggle('compact-list', wide && layout.main.compact)
    for (const [id, pane] of panes) {
      const keep = layout.windows.some((w) => w.id === id)
      if (!wide || !keep) {
        pane.dispose(!keep)
        panes.delete(id)
      }
    }
    if (wide)
      for (const w of layout.windows) {
        let pane = panes.get(w.id)
        if (!pane) {
          pane = createPane(s, w, {
            ...controls,
            initial,
            label,
            save,
            choose: focus,
            close,
            menu,
            exceptions,
            desktop,
          })
          panes.set(w.id, pane)
        } else pane.update()
      }
    document.body.classList.toggle('many-overviews', panes.size > 3)
    s.watchlist.refreshStrip()
    for (const b of document.querySelectorAll('#tabs [data-filter], #watch-tabs [data-plan]')) {
      b.draggable = wide
      const key = keyOf(b)
      const auxiliary = key && owner(key)
      b.classList.toggle('marker-source', !!(wide && key && key === layout.marker))
      b.classList.toggle('also-open', !!auxiliary && wide)
      if (b.dataset.filter) {
        b.dataset.help ??= b.title
        b.title = [
          b.dataset.help,
          wide ? '右键管理窗口 · 拖到空处打开' : '',
          auxiliary && wide ? '也显示在窗口 ' + auxiliary.id : '',
        ]
          .filter(Boolean)
          .join(' · ')
      }
    }
    markHeaders()
  }
  function markHeaders() {
    const key = desktop.matches ? layout.marker : ''
    const nick = key === 'normal' ? '全部' : key === 'focus' ? '仅重点' : label(key)
    add.classList.toggle('has-marker-source', !!key)
    add.title =
      (key ? '空间标记 · ' + nick + '，点击恢复或切换。' : '') +
      '添加标签或打开独立总览 · 拖到聊天区可预览整套分享'
    for (const p of panes.values())
      for (const b of p.panel.querySelectorAll('[data-pane-key]'))
        b.classList.toggle('marker-source', !!(key && b.dataset.paneKey === key))
  }
  function commit() {
    sync()
    save()
    repaint()
  }
  function reconcile(before, edited) {
    reconcileDesk(layout, before, library.plans, edited)
    sync()
    save()
  }
  function render(cards) {
    if (desktop.matches) exceptions.reset(main, current())
    else exceptions.clear(main)
    for (const pane of panes.values()) pane.render(cards)
    guide.update()
  }
  function windowOptions(w) {
    const cfg = w || layout.main
    const frame = w ? panes.get(w.id).frame : windows.primary
    return [
      '窗口',
      [
        'compact',
        '紧凑行距',
        'watchCompact',
        () => {
          cfg.compact = !cfg.compact
          commit()
        },
        '',
        cfg.compact,
      ],
      [
        'lock',
        '锁定位置与大小',
        'lock',
        () => {
          cfg.locked = !cfg.locked
          commit()
        },
        '',
        cfg.locked,
      ],
      ['reset', '还原位置和大小', 'reset', cfg.locked ? null : frame.reset, 'Shift + 双击'],
      ...(w
        ? [['close', '全部移回主总览', 'returnTab', () => close(w)]]
        : layout.windows.length
          ? [['merge', '合并所有窗口', 'returnTab', () => close(null), String(layout.windows.length)]]
          : []),
    ]
  }
  function menu(button, w, key, event) {
    if (!ready() || !desktop.matches) return
    const point =
      event?.type === 'contextmenu' && (event.clientX || event.clientY)
        ? { x: event.clientX, y: event.clientY }
        : null
    const title = w ? '窗口 ' + w.id + ' · ' + label(w.active) : '空间总览'
    const config = [
      'edit',
      '总览方案设置',
      'tune',
      () => s.watchlist.open(index(w?.active || current())),
      'Alt+O',
    ]
    const create = [
      'create',
      '新建总览方案',
      'plus',
      library.plans.length < tabLimit ? () => s.watchlist.open(-1) : null,
      library.plans.length + ' / ' + tabLimit,
    ]
    const identify = ['identify', '舰型识别', 'p:carrier', guide.open, '图例与同尺对照']
    const archive = ['archive', '分享与备份', 'watchWindows', () => share.open(), '导入 / 导出']
    const panel = w ? panes.get(w.id).panel : main
    const selected = w ? w.active : current()
    const entries = []
    const mark = (name) => {
      layout.marker = name
      commit()
    }
    const resetMark = ['mark-auto', '标记跟随主总览', 'reset', () => mark(''), '', !layout.marker]
    const temporary = [
      'filters',
      '临时隐藏类别…',
      'tune',
      () => {
        const show = () =>
          popup.open(button, point, '本地筛选 · ' + label(selected), exceptions.menu(panel, selected, show))
        show()
      },
    ]
    if (key === '+') {
      if (!w) {
        entries.push(create, config, identify, archive)
        if (selected !== 'system') entries.push(temporary)
        entries.push(
          '空间标记',
          resetMark,
          ['mark-all', '全部标记', 'overview', () => mark('normal'), '', layout.marker === 'normal'],
          ['mark-focus', '仅保留重点标记', 'target', () => mark('focus'), '', layout.marker === 'focus'],
        )
      }
      const available = allKeys().filter((k) => !w || !w.tabs.includes(k))
      if (available.length) entries.push(w ? '添加到本窗口' : '打开独立窗口')
      for (const k of available) {
        const src = owner(k)
        const icon = src ? (w ? 'returnTab' : 'focus') : 'popTab'
        const note = src
          ? (w ? '移自 ' : '转到 ') + '窗口 ' + src.id
          : index(k) >= 0
            ? tabShortcut(index(k))
            : ''
        entries.push(['open-' + k, label(k), icon, () => (!w && src ? focus(k) : transfer(k, w?.id)), note])
      }
      if (!w) entries.push(...windowOptions(w))
    } else if (key) {
      const src = owner(key)
      if (index(key) >= 0)
        entries.push(
          ['edit', '编辑方案', 'tune', () => s.watchlist.open(index(key)), tabShortcut(index(key))],
          ['share', '分享此方案', 'send', () => share.open(index(key)), '选择频道'],
        )
      if (src && !w) entries.push(['focus', '转到窗口 ' + src.id, 'focus', () => focus(key), short(src)])
      if (!src || src.tabs.length > 1)
        entries.push([
          'detach',
          src || index(key) >= 0 ? '移到新窗口' : '在新窗口打开',
          'popTab',
          () => transfer(key),
        ])
      if (src)
        entries.push([
          'return',
          index(key) >= 0 ? '移回主总览' : '从独立窗口移除',
          'returnTab',
          () => transfer(key, 0),
        ])
      for (const target of layout.windows)
        if (src !== target)
          entries.push([
            'move-' + target.id,
            '移到窗口 ' + target.id,
            'watchWindows',
            () => transfer(key, target.id),
            short(target),
          ])
      if (key === selected && key !== 'system') entries.push(temporary)
      if (key !== 'system')
        entries.push([
          'mark-tab',
          '按此标签显示空间标记',
          'target',
          () => mark(layout.marker === key ? '' : key),
          '',
          layout.marker === key,
        ])
      if (layout.marker && layout.marker !== key) entries.push(resetMark)
      if (!w && index(key) < 0) entries.push(create, config, identify, archive)
      entries.push(...windowOptions(w))
    } else {
      if (w && index(w.active) >= 0) entries.push(config)
      if (w) entries.push(['add', '添加标签', 'plus', () => menu(button, w, '+')])
      if (!w) entries.push(create, config)
      if (selected !== 'system') entries.push(temporary)
      entries.push(identify, archive, ...windowOptions(w))
    }
    popup.open(button, point, key && key !== '+' ? '标签 · ' + label(key) : title, entries)
  }
  reorderReadings(
    main.querySelector('#watch-fields'),
    s.watchlist.current,
    () => {
      s.watchlist.save()
      repaint()
    },
    desktop,
  )
  add.draggable = true
  add.onclick = (ev) => menu(add, null, '+', ev)
  main.addEventListener(
    'contextmenu',
    (ev) => {
      if (!desktop.matches) return
      const b = ev.target.closest('#tabs [data-filter], #watch-tabs [data-plan], #overview-add')
      if (b || (ev.target.closest('#overview > .heading') && !ev.target.closest('button'))) {
        ev.preventDefault()
        menu(b || add, null, b === add ? '+' : keyOf(b), ev)
      }
    },
    true,
  )
  function keyOf(b) {
    if (!b) return
    if (b.dataset.plan != null) return planKey(library.plans[Number(b.dataset.plan)])
    return b.dataset.paneKey || b.dataset.filter
  }
  bindDrag({
    main,
    keyOf,
    index,
    ready,
    transfer,
    reorder: s.watchlist.reorder,
    desktop,
    popup,
    label,
    share,
    state: s,
  })
  document.body.addEventListener(
    'wheel',
    (ev) => {
      if (ev.defaultPrevented || ev.ctrlKey || ev.metaKey || Math.abs(ev.deltaY) < Math.abs(ev.deltaX)) return
      const bar = ev.target.closest('.aux-tabs,#watch-tabs')
      if (!bar || bar.scrollWidth <= bar.clientWidth) return
      ev.preventDefault()
      bar.scrollLeft += ev.deltaY * (ev.deltaMode === 1 ? 22 : 1)
    },
    { passive: false },
  )
  desktop.addEventListener('change', () => {
    popup.hide()
    leaveMain()
    commit()
  })
  s.watchlist.attach({ focus, detached, reconcile, wide: () => desktop.matches })
  leaveMain()
  sync()
  return { render, share, guide, mask: exceptions.mask, lens, independent: () => !!lens() }
}

function bindDrag({ main, keyOf, index, ready, transfer, reorder, desktop, popup, label, share, state }) {
  const target = '#tabs [data-filter], #watch-tabs [data-plan], [data-pane-key]'
  const indicator = document.createElement('div')
  indicator.id = 'watch-drop'
  indicator.hidden = true
  document.body.append(indicator)
  let drag, hot, insert
  function clear() {
    hot?.classList.remove('overview-drop')
    insert?.classList.remove('insert-tab')
    hot = insert = null
    indicator.hidden = true
  }
  function end() {
    clear()
    drag?.button.classList.remove('moving-tab')
    drag = null
  }
  document.addEventListener('dragstart', (ev) => {
    const button = ev.target.closest(target + ',#overview-add')
    if (!desktop.matches || !button || !ready()) return
    popup.hide()
    drag = {
      button,
      key: keyOf(button),
      archive: button.id === 'overview-add',
      from: button.closest('[data-pane]'),
    }
    ev.dataTransfer.effectAllowed = 'copyMove'
    ev.dataTransfer.setData('application/x-starwake-tab', '1')
    button.classList.add('moving-tab')
  })
  function destination(ev) {
    if (!drag || !desktop.matches || !ready()) return
    const radio = ev.target.closest('#radio')
    if (radio && (drag.archive || index(drag.key) >= 0)) {
      const channel = ev.target.closest('[data-channel]')?.dataset.channel || state.channel
      if (
        channel === 'chat' ||
        (channel === 'team' && state.fleet?.code) ||
        (channel === 'union' && state.social?.guild)
      )
        return { panel: radio, channel }
      return
    }
    if (drag.archive) return
    const panel = ev.target.closest('#overview,.aux-overview')
    const tab = ev.target.closest(target)
    if (panel) return { panel, tab, id: Number(panel.dataset.pane) || 0 }
    // Ships fly under the cursor while a tab is being dragged. Crossing a
    // moving contact is still a drop into space, never a targeting order.
    if (
      !ev.target.closest('#markers') &&
      ev.target.closest('dialog, input, textarea, select, button, nav, .glass, #rail')
    )
      return
    return { x: Math.round(ev.clientX - 78), y: Math.round(ev.clientY - 14) }
  }
  document.addEventListener('dragover', (ev) => {
    if (!drag) return
    clear()
    const dest = destination(ev)
    if (!dest) return
    ev.preventDefault()
    ev.dataTransfer.dropEffect = dest.channel ? 'copy' : 'move'
    hot = dest.panel
    insert = dest.tab
    hot?.classList.add('overview-drop')
    insert?.classList.add('insert-tab')
    indicator.textContent =
      label(drag.key) +
      '   ·   ' +
      (dest.channel ? '预览分享' : !hot ? '独立窗口' : hot === main ? '主总览' : '窗口 ' + dest.id)
    indicator.hidden = false
    indicator.style.left =
      Math.max(4, Math.min(innerWidth - indicator.offsetWidth - 4, ev.clientX + 8)) + 'px'
    indicator.style.top = Math.max(4, Math.min(innerHeight - 38, ev.clientY + 13)) + 'px'
  })
  document.addEventListener(
    'drop',
    (ev) => {
      if (!drag) return
      ev.preventDefault()
      ev.stopPropagation()
      const dest = destination(ev)
      const { key, from, archive } = drag
      end()
      if (!dest) return
      if (dest.channel) return share.open(archive ? undefined : index(key), dest.channel)
      const before = keyOf(dest.tab)
      if (dest.panel === main && !from) {
        if (index(key) >= 0) reorder(index(key), index(before))
        return
      }
      transfer(key, dest.id, before, dest.panel ? null : dest)
    },
    true,
  )
  document.addEventListener('dragend', end)
  window.addEventListener('blur', end)
  desktop.addEventListener('change', end)
}
