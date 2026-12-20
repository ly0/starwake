import { enemies, signals } from './ui.js'
import { groups, protectedMark, watchMatch } from './watchplan.js'
import { warrant } from './mandate.js'
import { icon } from './icons.js'
import { planKey, planFor } from './watchlayout.js'

const facilities = new Set([
  'station',
  'gate',
  'landmark',
  'siphon',
  'ferry',
  'beacon',
  'signalNode',
  'silo',
  'relay',
  'depot',
  'fieldProbe',
  'habitat',
])
const ships = new Set(['bomb','defender','player', 'drone', 'guard', 'trader'])
export function contactFilter(s, filter, plan) {
  if (plan) return (e) => watchMatch(plan, s, e)
  return (e) =>
    e.id !== s.id &&
    e.action !== 'cross' &&
    !(e.docked && e.kind === 'player') &&
    (filter === 'all' ||
      filter === e.kind ||
      (filter === 'pirate' && (enemies.includes(e.kind) || warrant(s, e)?.hostile)) ||
      (filter === 'signal' && signals.includes(e.kind)) ||
      (filter === 'base' && facilities.has(e.kind)) ||
      (filter === 'other' && ships.has(e.kind)))
}

// An independent space filter never hides highlighted, firing or acquiring
// contacts. It can follow a tab across moves without changing the main list.
export function markerFilter(s, layout, library, desktop) {
  let last, lastPlan, match
  return () => {
    const key = desktop.matches && layout.marker
    const plan = key && planFor(library, key)
    if (last !== key || lastPlan !== plan) {
      last = key
      lastPlan = plan
      match = !key
        ? null
        : key === 'normal'
          ? () => true
          : key === 'focus'
            ? () => false
            : contactFilter(s, key, plan)
    }
    return match
  }
}

// These overrides apply to this visit to one tab. They are not written to a
// profile or included in shares. A hidden row never changes target selection.
export function localExceptions(s, refresh) {
  const records = new WeakMap()
  function clear(panel) {
    const entry = records.get(panel)
    if (!entry) return
    records.delete(panel)
    panel.classList.remove('has-exceptions')
    entry.badge.remove()
  }
  function change(panel, key, group) {
    let entry = records.get(panel)
    if (entry && entry.key !== key) {
      clear(panel)
      entry = null
    }
    if (!entry) {
      const badge = document.createElement('button')
      badge.type = 'button'
      badge.className = 'overview-mask'
      badge.innerHTML = icon('close', 13) + '<span></span>'
      badge.onclick = () => {
        clear(panel)
        refresh()
      }
      const holder = panel.querySelector(':scope > .body')
      holder.querySelector('.columns').before(badge)
      panel.classList.add('has-exceptions')
      entry = { badge, key, groups: new Set(), types: new Set() }
      records.set(panel, entry)
    }
    if (!entry.groups.delete(group)) entry.groups.add(group)
    if (!entry.groups.size) clear(panel)
    else {
      entry.types = new Set([...entry.groups].flatMap((i) => groups[i][1]))
      const title = '临时隐藏 · ' + [...entry.groups].map((i) => groups[i][0]).join('、')
      entry.badge.querySelector('span').textContent = title
      entry.badge.title = title + '。保留重点对象，点击取消隐藏'
    }
    refresh()
  }
  function menu(panel, key, open) {
    const current = records.get(panel)
    const entries = ['仅对本地列表生效 · 切换标签即还原']
    for (const [i, [name, types]] of groups.entries()) {
      entries.push([
        'hide-' + i,
        '隐藏' + name,
        types[0],
        () => {
          change(panel, key, i)
          open()
        },
        '',
        !!current?.groups.has(i),
      ])
    }
    entries.push([
      'clear-mask',
      '恢复全部',
      'reset',
      current
        ? () => {
            clear(panel)
            refresh()
          }
        : null,
    ])
    return entries
  }
  const reset = (panel, key) => {
    const entry = records.get(panel)
    if (entry && key !== entry.key) clear(panel)
  }
  function mask(rows, filter, plan) {
    const panel = rows.closest('#overview,.aux-overview')
    const key = plan ? planKey(plan) : filter
    reset(panel, key)
    const entry = records.get(panel)
    return entry ? (e) => !entry.types.has(e.kind) || protectedMark(s, e) : null
  }
  return { menu, mask, reset, clear }
}

// Personal field headers can be reordered in flight without editing
// the saved sort criterion. Dragging between unrelated tabs is ignored.
export function reorderReadings(head, current, commit, desktop) {
  let key, plan, hot
  function target(e) {
    return e.target.closest('.readings [data-order]')
  }
  function end() {
    head.classList.remove('arranging')
    hot?.classList.remove('insert-field')
    hot = key = plan = null
  }
  head.addEventListener('dragstart', (e) => {
    const b = target(e)
    if (!desktop.matches || !b || !current()) return e.preventDefault()
    plan = current()
    key = b.dataset.order
    e.dataTransfer.setData('application/x-starwake-column', key)
    e.dataTransfer.effectAllowed = 'move'
    head.classList.add('arranging')
  })
  head.addEventListener('dragover', (e) => {
    const b = target(e)
    if (!key || !b || current() !== plan) return
    e.preventDefault()
    if (b !== hot) hot?.classList.remove('insert-field')
    hot = b
    b.classList.add('insert-field')
  })
  head.addEventListener('drop', (e) => {
    const b = target(e)
    if (!key || !b || current() !== plan) return end()
    e.preventDefault()
    const from = plan.fields.indexOf(key),
      to = plan.fields.indexOf(b.dataset.order)
    if (from >= 0 && to >= 0 && from !== to) {
      const [field] = plan.fields.splice(from, 1)
      plan.fields.splice(to, 0, field)
      commit()
    }
    end()
  })
  head.addEventListener('dragend', end)
}
