import { icon, escapeHTML as esc } from './icons.js'
import { bar, capacity, items, portrait, shipImg, device, good } from './ui.js'

export const data = (obj) =>
  Object.entries(obj)
    .filter(([, x]) => x != null)
    .map(([key, x]) => ` data-${key}="${esc(x)}"`)
    .join('')
export const button = (op, label, details = {}, cls = '', why = '') =>
  `<button type="button" class="btn ${cls}" data-do="${op}" ${data(details)} ${why ? 'disabled title="' + esc(why) + '"' : ''}>${label}</button>`
export const go = (page, label, options = {}, cls = '') =>
  button('go', label, { go: page, options: JSON.stringify(options) }, cls)
export const pick = (label, changes = {}, cls = '', why = '') =>
  button('pick', label, { changes: JSON.stringify(changes) }, cls, why)
export const cmd = (label, packet, cls = '', why = '', other = {}) =>
  button(packet.op, label, { ...other, packet: JSON.stringify(packet) }, cls, why)
export const fly = (op, label, target, cls = '', why = '') =>
  button('fly', label, { action: op, target }, cls, why)
export const tab = (tab, label, cls = '') => button('tab', label, { tab }, cls)
export const KV = (label, value, cls = '') =>
  `<div class="kv ${cls}"><span>${label}</span><strong>${value}</strong></div>`
export const section = (label, right = '', cls = '') =>
  `<div class="section-head ${cls}"><h3>${label}</h3>${right}</div>`
export const title = (name, symbol, right = '', sub = '') =>
  `<div class="title-block">${symbol}<div><h3>${name}</h3>${sub ? '<p>' + sub + '</p>' : ''}</div><span class="grow"></span>${right}</div>`
export const inset = (s, cls = '') => `<div class="inset ${cls}">${s}</div>`
export const notice = (s, style = '', glyph = 'info') =>
  `<div class="advice ${style}">${icon(glyph, 16)}<span>${s}</span></div>`
export const empty = (heading, body = '', action = '', symbol = 'log') =>
  `<div class="void">${icon(symbol, 35)}<strong>${heading}</strong>${body ? '<p>' + body + '</p>' : ''}${action}</div>`
export const amount = (id, value, max = 1000000000, label = '数量', min = 1) =>
  `<input aria-label="${esc(label)}" autocomplete="off" type="number" id="${id}" inputmode="numeric" min="${min}" step="1" max="${Math.max(min, max)}" value="${value}"/>`
export const field = (name, input) => `<label class="field"><span>${name}</span>${input}</label>`
export const actions = (...options) => `<div class="actionline">${options.join('')}</div>`
export const split = (...options) => `<div class="split">${options.join('')}</div>`
export const cols = (side, main, cls = '') =>
  `<div class="workarea ${cls}"><aside class="shelf">${side}</aside><div class="reading">${main}</div></div>`
export const row = (img, name, sub = '', right = '') =>
  `<span class="lineitem">${img}<span class="identity"><b>${name}</b><small>${sub}</small></span>${right}</span>`
export const listItem = (img, name, sub, selected, changes, right = '') =>
  pick(row(img, name, sub, right), changes, 'shelf-item' + (selected ? ' chosen' : ''))
export const funding = (s, cost = 0, extra = '') =>
  !s.self.docked ? '请先停靠空间站' : extra || (s.self.credits < cost ? '余额不足' : '')
export const port = (s, detail = '此操作将在空间站开放') =>
  s.self.docked
    ? ''
    : `<div class="needport">${icon('dock', 16)}${detail}${fly('dock', '返回空间站', null, 'small')}</div>`
export const agent = (s, id) => {
  const a = s.catalog.agents[id]
  return row(portrait(a.portrait), a.name, a.network + ' · ' + a.role)
}
export const manifest = (s) =>
  `<div class="manifest">${icon('cargo', 17)} <span>货舱</span>${bar(items(s.self), s.self.capacity)}<b>${capacity(s.self)} m³</b></div>`
export function product(s, index) {
  const r = s.catalog.recipes[index],
    n = r.product
  const meta = { ship: s.catalog.hulls, module: s.catalog.modules, good: s.catalog.goods }[r.kind][n]
  const image = r.kind === 'ship' ? shipImg(n) : r.kind === 'module' ? device(n) : good(n)
  return { r, n, meta, image, kind: r.kind }
}
export const recipeFor = (s, kind, n) =>
  s.catalog.recipes.findIndex((r) => r.kind === kind && r.product === n)
export const busy = (s, kind, n) => s.brief.career.jobs?.find((j) => !j.physical && j.recipe === recipeFor(s, kind, n))

// Patch only the changed nodes so live server updates cannot clear form
// selection, pointer capture, the route canvas or scroll position.
export function updateDOM(root, html) {
  if (root._template === html) return
  const doc = document.createElement('template')
  doc.innerHTML = html
  function patch(parent, fresh) {
    let old = parent.firstChild
    for (const n of [...fresh.childNodes]) {
      if (!old) {
        parent.append(n)
        continue
      }
      const next = old.nextSibling
      if (n.nodeName !== old.nodeName || n.id !== old.id || n.dataset?.key !== old.dataset?.key) {
        old.replaceWith(n)
      } else if (n.nodeType === Node.TEXT_NODE) {
        if (n.nodeValue !== old.nodeValue) old.nodeValue = n.nodeValue
      } else if (n.nodeType === Node.ELEMENT_NODE) {
        for (const a of [...old.attributes])
          if (!n.hasAttribute(a.name) && a.name !== 'data-mounted' && !(n.nodeName === 'CANVAS' && (a.name === 'width' || a.name === 'height'))) old.removeAttribute(a.name)
        for (const a of n.attributes)
          if (old.getAttribute(a.name) !== a.value) old.setAttribute(a.name, a.value)
        const active = document.activeElement === old
        const fieldValue = n.hasAttribute('data-ct') && (n.nodeName === 'INPUT' || n.nodeName === 'SELECT') ? n.value : null
        if (!n.hasAttribute('data-persist') && !['INPUT', 'TEXTAREA'].includes(n.nodeName)) patch(old, n)
        if (fieldValue !== null && !active && old.value !== fieldValue) old.value = fieldValue
      }
      old = next
    }
    while (old) {
      const next = old.nextSibling
      old.remove()
      old = next
    }
  }
  patch(root, doc.content)
  root._template = html
}
