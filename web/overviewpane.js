import { escapeHTML as esc, icon } from './icons.js'
import { reorderReadings } from './overviewfilters.js'
import { overviewSections } from './scopes.js'
import { changeOrder, fieldHeaders } from './watchcells.js'
import { planFor } from './watchlayout.js'
import { orbitOf } from './astrometry.js'
import { isolated } from './reach.js'

const tool = (action, name, glyph, menu = false) =>
  `<button type="button" class="square" data-pane-action="${action}" aria-label="${name}" title="${name}" ${menu ? 'aria-haspopup="menu" aria-expanded="false"' : ''}>${icon(glyph, 15)}</button>`

// A panel is a view of the same simulation state and target selection. It
// has no network session and owns only display, sort and gesture state.
export function createPane(s, settings, controls) {
  const { windows, directory, paintContacts, refresh, label, save, choose, menu, close, initial } = controls
  const { library } = s.watchlist
  const life = new AbortController()
  const panel = document.createElement('section')
  panel.className = 'aux-overview glass'
  panel.id = 'overview-' + settings.id
  panel.dataset.pane = settings.id
  panel.innerHTML = `<header class="heading">
    ${tool('menu', '窗口选项', 'watchWindows', true)}
    <span class="pane-title"></span><span class="pane-count"></span><span class="grow"></span>
    ${tool('lock', '锁定位置与大小', 'lock')}
    ${tool('collapse', '收起或展开窗口', 'minus')}
    ${tool('close', '关闭窗口，标签移回主总览', 'close')}
   </header>
   <div class="body">
     <div class="pane-tabs"><div class="aux-tabs" aria-label="本窗口标签"></div>${tool('add', '添加标签', 'plus', true)}</div>
     <div class="aux-directory"></div>
     <div class="columns">
       <span>类型</span><span>名称</span><button type="button" data-pane-action="sort">距离 ${icon('up', 12)}</button><span class="velocity-head"></span>
     </div>
     <div class="aux-fields watch-grid" hidden></div>
     <div class="rows aux-rows"></div>
   </div>`
  const find = (q) => panel.querySelector(q)
  const rows = find('.aux-rows'),
    badge = find('.pane-count'),
    head = find('.aux-fields')
  const tabs = find('.aux-tabs'),
    title = find('.pane-title')
  const button = (op) => find('[data-pane-action="' + op + '"]')
  const directoryTabs = find('.aux-directory')
  const plan = () => planFor(library, settings.active)
  const filter = () => (plan() ? 'personal' : settings.active)
  const model = directory.bindList(rows, directoryTabs, badge, life.signal)
  const sections = overviewSections(s, rows, refresh, {
    filter,
    badge,
    signal: life.signal,
    suffix: '-' + settings.id,
    heading: find('.velocity-head'),
    rate: settings.rate,
    folded: settings.folded,
    onRate: (value) => {
      settings.rate = value
      save()
    },
    onFold: save,
  })
  reorderReadings(
    head,
    plan,
    () => {
      s.watchlist.save()
      refresh()
    },
    controls.desktop,
  )
  let prior = '',
    strip = '',
    header = ''
  function update() {
    panel.classList.toggle('collapsed', settings.collapsed)
    panel.classList.toggle('position-locked', settings.locked)
    panel.classList.toggle('compact-list', settings.compact)
    button('lock').setAttribute('aria-pressed', String(settings.locked))
    button('lock').title = settings.locked ? '解锁位置与大小' : '锁定位置与大小'
    button('collapse').setAttribute('aria-expanded', String(!settings.collapsed))
    button('collapse').innerHTML = icon(settings.collapsed ? 'plus' : 'minus', 15)
    const next = JSON.stringify(settings.tabs)
    if (strip !== next) {
      strip = next
      tabs.innerHTML = settings.tabs
        .map(
          (key) =>
            `<button type="button" data-pane-key="${esc(key)}" draggable="true" title="${esc(label(key))} · 右键管理，拖动到其他窗口">${esc(label(key))}</button>`,
        )
        .join('')
    }
    if (prior !== settings.active) {
      controls.exceptions.clear(panel)
      prior = settings.active
      sections.clearOrder()
      rows.scrollTop = 0
    }
    title.textContent = settings.collapsed ? label(prior) : '总览 ' + String(settings.id).padStart(2, '0')
    panel.setAttribute('aria-label', '独立总览 ' + settings.id + ' · ' + label(prior))
    for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.paneKey === prior))
    const p = plan()
    panel.classList.toggle('custom-watch', !!p)
    panel.classList.toggle('is-system', prior === 'system')
    panel.dataset.filterTone = filter()
    if (!p) {
      panel.style.removeProperty('--watch-cols')
      delete panel.dataset.columns
    } else {
      panel.style.setProperty('--watch-cols', p.fields.length)
      panel.dataset.columns = p.fields.length
    }
    head.hidden = !p
    button('sort').querySelector('svg').style.transform = settings.ascending ? '' : 'rotate(180deg)'
    const selected = tabs.querySelector('[aria-pressed="true"]')
    if (!settings.collapsed && selected) {
      const rect = selected.getBoundingClientRect(),
        clip = tabs.getBoundingClientRect()
      if (rect.left < clip.left) tabs.scrollLeft += rect.left - clip.left
      if (rect.right > clip.right) tabs.scrollLeft += rect.right - clip.right
    }
  }
  const toggle = () => {
    settings.collapsed = !settings.collapsed
    update()
    save()
    refresh()
  }
  document.body.insertBefore(panel, document.querySelector('#context'))
  update()
  const frame = windows.install(panel.id, '.heading', '.aux-rows', toggle, () => initial(panel))
  function render(cards) {
    if (!s.scene || !s.self) return
    const p = plan(),
      mode = filter()
    const key = p ? JSON.stringify([p.sort, p.ascending, p.fields]) : ''
    if (key !== header) {
      header = key
      head.innerHTML = p ? fieldHeaders(p) : ''
    }
    const addresses = model.draw(mode, p, settings.directory, settings.ascending)
    if (mode === 'system' && isolated(orbitOf(s))) {
      sections.clearOrder()
      badge.textContent = '—'
      directoryTabs.replaceChildren()
      delete directoryTabs._labels
      if (!rows.querySelector('.empty')) rows.innerHTML = '<div class="empty">当前航区没有常规星系航点</div>'
      return
    }
    if (addresses === null) sections.clearOrder()
    else if (!settings.collapsed) paintContacts(rows, sections, mode, p, addresses, settings.ascending, cards)
    else badge.textContent = ''
  }
  panel.addEventListener('click', (ev) => {
    const b = ev.target.closest('button')
    if (!b || b.disabled) return
    const d = b.dataset
    if (d.scope) sections.toggle(d.scope)
    else if (d.paneKey) return choose(d.paneKey)
    else if (d.sheet != null) settings.directory = Number(d.sheet)
    else if (d.order && plan()) {
      changeOrder(plan(), d.order)
      s.watchlist.save()
    } else if (d.paneAction) {
      switch (d.paneAction) {
        case 'menu':
          return menu(b, settings, null, ev)
        case 'add':
          return menu(b, settings, '+', ev)
        case 'sort':
          settings.ascending = !settings.ascending
          break
        case 'lock':
          settings.locked = !settings.locked
          break
        case 'collapse':
          return toggle()
        case 'close':
          return close(settings)
      }
    } else return
    ev.stopPropagation()
    update()
    save()
    refresh()
  })
  panel.addEventListener('contextmenu', (ev) => {
    const key = ev.target.closest('[data-pane-key]')
    if (key || ev.target.closest('.heading, .pane-tabs')) {
      ev.preventDefault()
      menu(key || button('menu'), settings, key?.dataset.paneKey, ev)
    } else if (plan() && ev.target.closest('.aux-fields')) {
      ev.preventDefault()
      s.watchlist.open(library.plans.indexOf(plan()))
    }
  })
  function dispose(forget) {
    life.abort()
    frame.dispose(forget)
    panel.remove()
  }
  return { panel, frame, dispose, render, update, sections }
}
