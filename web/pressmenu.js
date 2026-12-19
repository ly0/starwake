import { icon, num, escapeHTML as esc } from './icons.js'
import { bins, canProcess, material, preview, processName, raw } from './pressorders.js'
import { jump } from './chartkit.js'

// The menu opens a review, never a transaction. Only source, item and
// quantity are carried in from the inventory. Providers and authorization
// come from fresh ship and fleet readings in the review panel.
export function pressSource(mode, id, n) {
  return n > 0 && canProcess(mode, id) ? { mode, id, n } : null
}
export const pressData = (rows) => {
  const available = rows.filter(Boolean)
  return available.length ? `data-press="${esc(JSON.stringify(available))}"` : ''
}
export function pressLink(s, row) {
  if (!row) return ''
  const { id } = row
  return jump('systems', processName(id), prepare(s, row), 'small pr-jump')
}

function prepare(s, row, picked) {
  const { mode, id, n } = row
  const v = preview(s, mode, id, picked)
  if (!picked) v.fields['lots' + mode + id] = n
  return v
}
export const openPress = (s, go, row, picked) =>
  go('ship', { tab: 'shipSystems', ...prepare(s, row, picked) })
function removeMenu() {
  document.querySelectorAll('[data-press-menu]').forEach((el) => el.remove())
}
export function pressMenu(e, s, go, rows, picked) {
  if (!s.features?.workshop || !s.products || !s.self || !s.scene || (e.shiftKey && e.button === 2))
    return false
  const valid = rows.filter((x) => x && x.n > 0 && canProcess(x.mode, x.id))
  if (!valid.length) return false
  e.preventDefault()
  e.stopPropagation()
  removeMenu()
  const ref = e.target.closest('[data-press],.hold-stack') || e.target
  const el = document.createElement('div')
  el.className = 'pr-menu'
  el.dataset.pressMenu = ''
  el.popover = 'auto'
  el.setAttribute('role', 'menu')
  const id = valid[0].id,
    name = material(s, id).name
  el.setAttribute('aria-label', name + ' · 原料作业')
  el.innerHTML = `<div>${icon('quarry', 15)}<strong>${esc(name)}</strong></div>`
  const actions = []
  function add(label, detail, run) {
    const b = document.createElement('button')
    b.type = 'button'
    b.setAttribute('role', 'menuitem')
    b.innerHTML = `<span>${esc(label)}</span><small>${esc(detail)}</small>`
    b.addEventListener('click', (ev) => {
      ev.preventDefault()
      ev.stopPropagation()
      el.hidePopover()
      run()
    })
    el.append(b)
    actions.push(b)
  }
  for (const row of valid) {
    const { mode, n } = row
    add(processName(id) + '…', bins[mode] + ' · ' + num(n) + ' 份', () => openPress(s, go, row))
    if (raw(id) && mode !== 'vault') {
      const take = picked && Object.hasOwn(picked, id) ? picked : { [id]: n }
      const size = Object.keys(take).length
      add(size > 1 ? '压缩选中原料…' : '批量压缩…', bins[mode] + (size > 1 ? ' · ' + size + ' 种' : ''), () =>
        openPress(s, go, row, take),
      )
    }
  }
  if (id >= 5000) add('查看市场', '星港物资', () => go('market', { tab: 'supply', product: id }))
  else if (s.catalog.goods[id].tradable)
    add('查看市场', '本地行情', () => go('market', { tab: 'desk', item: id }))
  el.addEventListener('toggle', (e) => {
    if (e.newState === 'closed') el.remove()
  })
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault()
    e.stopPropagation()
  })
  el.addEventListener('pointerdown', (e) => e.stopPropagation())
  el.addEventListener('keydown', (e) => {
    e.stopPropagation()
    const n = actions.indexOf(document.activeElement)
    const i = { ArrowDown: n + 1, ArrowUp: n - 1, Home: 0, End: actions.length - 1 }[e.key]
    if (i != null) {
      e.preventDefault()
      actions[(i + actions.length) % actions.length].focus()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      el.hidePopover()
      ref.focus?.({ preventScroll: true })
    } else if (e.key === 'Tab') el.hidePopover()
  })
  const anchor = ref.getBoundingClientRect()
  const x = e.clientX || anchor.left + 12,
    y = e.clientY || anchor.bottom
  ;(ref.closest('dialog[open]') || document.body).append(el)
  el.showPopover()
  el.style.left = Math.max(5, Math.min(x, innerWidth - el.offsetWidth - 6)) + 'px'
  el.style.top = Math.max(5, Math.min(y, innerHeight - el.offsetHeight - 6)) + 'px'
  actions[0].focus({ preventScroll: true })
  return true
}

export function attachPressMenu(s, root, go) {
  root.addEventListener('contextmenu', (e) => {
    const block = e.target.closest('[data-press]')
    if (
      !block ||
      e.target.closest('input,select,textarea,[inert]') ||
      !document.querySelector('#checkAction').hidden
    )
      return
    pressMenu(e, s, go, JSON.parse(block.dataset.press))
  })
}
