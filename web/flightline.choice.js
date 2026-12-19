import { flightGroup } from './flightgroups.js'

const get = (id) => document.getElementById(id)
const max = 4
const text = (v) => v.toLowerCase().replace(/\s|[-－]/g, '')
export function match(h, labels, term) {
  return [h.name, h.code, h.family, h.role, labels[h.yard - 1], flightGroup(h.line)].some((key) =>
    text(key).includes(text(term)),
  )
}

// Only known, distinct IDs can be rendered. A truncated link cannot silently
// compare a different set, and duplicate IDs would reuse a single Three object.
export function formation(ships, token) {
  if (!token.includes('+') || token.length > 64) return null
  const parts = token.split('+')
  if (parts.length > max || new Set(parts).size !== parts.length) return null
  const rows = parts.map((code) => ships.find((s) => s.code === code))
  return rows.every(Boolean) ? rows : null
}

export function picker({ ships, labels, list, portrait, apply }) {
  const dialog = get('picker')
  const builders = get('builders')
  const families = get('families')
  const needle = get('needle')
  const choices = get('choices')
  const basket = get('basket')
  let draft = []
  labels.forEach((label, i) => builders.add(new Option(label, i + 1)))
  let group
  for (const [first] of list) {
    const label = flightGroup(first.line)
    if (group?.label !== label) {
      group = document.createElement('optgroup')
      group.label = label
      families.append(group)
    }
    group.append(new Option(first.line + '　' + first.family, first.line))
  }
  const rows = new Map(
    ships.map((ship) => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.dataset.code = ship.code
      btn.dataset.yard = ship.yard
      btn.innerHTML = `<img loading="lazy" alt="" width="80" height="50"><span><strong>${ship.name}</strong><code>${ship.code}</code><small>${ship.family} · ${ship.length} m</small></span><i aria-hidden="true"></i>`
      btn.querySelector('img').src = portrait(ship)
      btn.setAttribute(
        'aria-label',
        `${labels[ship.yard - 1]} ${ship.name} ${ship.code} ${ship.family} ${ship.length} 米`,
      )
      btn.onclick = () => {
        if (draft.includes(ship)) draft.splice(draft.indexOf(ship), 1)
        else if (draft.length < max) draft.push(ship)
        else return
        status()
      }
      return [ship, btn]
    }),
  )
  function filter() {
    const shown = []
    for (const [s, button] of rows) {
      if (builders.value && s.yard !== Number(builders.value)) continue
      if (families.value && s.line !== families.value) continue
      if (!match(s, labels, needle.value)) continue
      shown.push(button)
    }
    if (!shown.length) {
      const empty = document.createElement('p')
      empty.textContent = '没有符合条件的舰船'
      const clear = document.createElement('button')
      clear.type = 'button'
      clear.textContent = '清除筛选'
      clear.onclick = () => {
        reset()
        needle.focus()
      }
      empty.append(clear)
      shown.push(empty)
    }
    choices.replaceChildren(...shown)
    choices.scrollTop = 0
  }
  function reset() {
    needle.value = builders.value = families.value = ''
    filter()
  }
  function status() {
    const full = draft.length === max
    get('pickedCount').textContent =
      '已选 ' + draft.length + ' / ' + max + (full ? '　移除后可换舰' : '')
    get('compare').disabled = draft.length < 2
    get('resetSelection').disabled = !draft.length
    const chips = draft.map((s, index) => {
      const chip = document.createElement('button')
      chip.type = 'button'
      chip.dataset.yard = s.yard
      chip.setAttribute('aria-label', '移除' + s.name)
      chip.innerHTML = `<b>${index + 1}</b>${s.name} <span>×</span>`
      chip.onclick = () => {
        draft.splice(index, 1)
        status()
        ;(basket.children[Math.min(index, draft.length - 1)] || needle).focus()
      }
      return chip
    })
    basket.replaceChildren(...chips)
    if (!chips.length) basket.textContent = '按点选顺序排列，可跨舰型和船厂'
    for (const [s, btn] of rows) {
      const n = draft.indexOf(s)
      btn.setAttribute('aria-pressed', String(n >= 0))
      btn.disabled = full && n < 0
      btn.lastElementChild.textContent = n >= 0 ? n + 1 : '+'
    }
  }
  needle.oninput = builders.onchange = families.onchange = filter
  needle.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing && choices.childElementCount === 1)
      choices.querySelector('button[data-code]')?.click()
  }
  get('resetSelection').onclick = () => {
    draft = []
    status()
    needle.focus()
  }
  get('dismiss').onclick = get('cancelSelection').onclick = () => dialog.close()
  get('compare').onclick = () => {
    if (draft.length < 2) return
    dialog.close()
    apply(draft.slice())
  }
  get('mix').disabled = false
  return (seed, anchor) => {
    draft = seed.slice()
    reset()
    status()
    dialog.showModal()
    if (matchMedia('(pointer:fine)').matches) needle.focus()
    rows.get(anchor)?.scrollIntoView({ block: 'center' })
  }
}
