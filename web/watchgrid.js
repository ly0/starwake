import { escapeHTML as esc, icon } from './icons.js'
import { holdKey, readLibrary, watchMatch, tabShortcut } from './watchplan.js'
import { fieldHeaders, changeOrder } from './watchcells.js'
import { planKey } from './watchlayout.js'
import { watchEditor } from './watcheditor.js'

export function watchlist(s, { refresh, use, toast }) {
  const panel = document.querySelector('#overview')
  const button = panel.querySelector('#open-watch')
  const strip = panel.querySelector('#watch-tabs')
  const head = panel.querySelector('#watch-fields')
  const sorter = panel.querySelector('[data-act="sort"]')
  const sortTitle = sorter.title
  const sortLabel = sorter.getAttribute('aria-label')
  let raw
  try {
    raw = localStorage.getItem(holdKey)
  } catch {}
  const library = readLibrary(raw)
  if (library.active >= 0) s.filter = 'personal'
  const current = () => (s.filter === 'personal' ? library.plans[library.active] : null)
  const save = () => {
    try {
      localStorage.setItem(holdKey, JSON.stringify(library))
    } catch {
      toast('本机存储不可用，方案仅在本次会话有效', false)
    }
  }
  let desktop
  const detached = (plan) => desktop?.detached(planKey(plan))
  function refreshStrip() {
    const buttons = [...strip.querySelectorAll('[data-plan]')]
    let count = 0
    for (const b of buttons) {
      const plan = library.plans[+b.dataset.plan]
      b.hidden = !!detached(plan)
      b.draggable = !!desktop?.wide()
      if (!b.hidden) count++
    }
    strip.hidden = !count
    strip.classList.toggle('scroll-tabs', count > 4)
    panel.classList.toggle('with-plans', !!count)
    delete strip.dataset.selected
  }
  function updateStrip() {
    strip.innerHTML =
      library.plans
        .map((p, i) => {
          const label = [p.name, tabShortcut(i), '右键管理窗口 · 拖到聊天区预览分享'].filter(Boolean).join(' · ')
          return `<button type="button" data-plan="${i}" aria-pressed="false" title="${esc(label)}">${esc(p.name)}</button>`
        })
        .join('') +
      `<button type="button" data-customize title="管理总览方案 [Alt+O]" aria-label="管理总览方案">${icon('tune', 15)}</button>`
    refreshStrip()
  }
  updateStrip()
  const activate = (index) => {
    if (!library.plans[index] && index !== -1) return
    if (index >= 0 && detached(library.plans[index])) return desktop.focus(planKey(library.plans[index]))
    library.active = index
    save()
    use(index < 0 ? 'all' : 'personal')
  }
  function builtin() {
    if (library.active === -1) return
    library.active = -1
    save()
  }
  const editor = watchEditor(s, {
    library,
    apply: (plans, index) => {
      const previous = library.plans
      const active = previous[library.active]
      library.plans = plans
      updateStrip()
      desktop?.reconcile(previous, index)
      const next = plans[index]
      if (next && detached(next)) {
        // Editing a detached tab should not change the main window's active plan.
        library.active = plans.indexOf(active)
        save()
        desktop.focus(planKey(next))
      } else if (plans.length < previous.length && active !== undefined && plans.includes(active)) {
        library.active = plans.indexOf(active)
        save()
        refresh()
      } else if (plans.length < previous.length && !active) {
        save()
        refresh()
      } else activate(index)
    },
  })
  function open(index) {
    if (document.querySelector('dialog[open]') || !s.self || !s.scene) return
    editor.open(index ?? library.active)
  }
  button.onclick = () => open()
  strip.onclick = (ev) => {
    const b = ev.target.closest('button')
    if (!b) return
    if (b.dataset.plan != null) activate(+b.dataset.plan)
    else open()
  }
  for (const el of [strip, head, button, panel.querySelector('.columns')])
    el.addEventListener('contextmenu', (ev) => {
      if (ev.defaultPrevented) return
      ev.preventDefault()
      const b = ev.target.closest('[data-plan]')
      open(b ? +b.dataset.plan : undefined)
    })
  let lastHeader = ''
  function render() {
    const plan = current()
    const signature = plan ? [plan.name, ...plan.fields, plan.sort, plan.ascending].join('|') : ''
    const printed = signature
    const index = plan ? library.active : -1
    if (lastHeader !== printed || strip.dataset.selected !== String(index)) {
      strip.dataset.selected = String(index)
      for (const b of strip.querySelectorAll('[data-plan]'))
        b.setAttribute('aria-pressed', String(+b.dataset.plan === index))
      const picked = strip.querySelector('[aria-pressed="true"]')
      if (picked && !picked.hidden && strip.classList.contains('scroll-tabs')) {
        const zone = strip.getBoundingClientRect()
        const rect = picked.getBoundingClientRect()
        if (rect.left < zone.left + 5) strip.scrollLeft += rect.left - zone.left - 5
        else if (rect.right > zone.right - 30) strip.scrollLeft += rect.right - zone.right + 30
      }
      lastHeader = printed
      panel.classList.toggle('custom-watch', !!plan)
      head.hidden = !plan
      head.innerHTML = plan ? fieldHeaders(plan) : ''
      if (plan) {
        panel.style.setProperty('--watch-cols', plan.fields.length)
        panel.dataset.columns = plan.fields.length
      } else {
        panel.style.removeProperty('--watch-cols')
        delete panel.dataset.columns
      }
      sorter.title = plan ? '按距离排序' : sortTitle
      sorter.setAttribute('aria-label', plan ? '按距离排序' : sortLabel)
    }
    editor.tick()
    return plan
  }
  function sort(key) {
    const plan = current()
    if (!plan) return false
    changeOrder(plan, key)
    save()
    refresh()
    return true
  }
  head.onclick = (ev) => {
    const b = ev.target.closest('[data-order]')
    if (b) sort(b.dataset.order)
  }
  function keyboard(ev) {
    if (!ev.shiftKey && !ev.metaKey && !ev.ctrlKey && ev.altKey) {
      if (ev.code === 'KeyO') {
        ev.preventDefault()
        open()
        return true
      }
      if (/^Digit[0-9]$/.test(ev.code)) {
        const i = (Number(ev.code.slice(-1)) + 9) % 10
        if (library.plans[i]) {
          ev.preventDefault()
          activate(i)
          return true
        }
      }
    }
    if (
      ev.target?.closest?.('#open-watch,#watch-tabs,#watch-fields') &&
      (ev.key === 'Enter' || ev.code === 'Space')
    )
      return true
    return false
  }
  function reorder(index, before) {
    if (!library.plans[index] || index === before) return
    const active = library.plans[library.active]
    const target = library.plans[before]
    const [plan] = library.plans.splice(index, 1)
    library.plans.splice(target ? library.plans.indexOf(target) : library.plans.length, 0, plan)
    library.active = library.plans.indexOf(active)
    save()
    updateStrip()
    refresh()
  }
  return {
    current, render, builtin, sort, keyboard, open, activate,
    library, save, reorder, refreshStrip, updateStrip, closeEditor: editor.close, attach: (desk) => { desktop = desk; refreshStrip() },
    match: (p, e) => watchMatch(p, s, e),
  }
}
