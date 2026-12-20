import { icon, escapeHTML as esc, num } from './icons.js'
import { button, go } from './controls.js'
import { stars, portName } from './galaxy.js'
export { icon, esc, num, go, portName, stars }
export const credit = (n) => num(n || 0) + ' CR'
export const dots = (n, d = 2) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: d })
export const cubic = (litres) => dots(litres / 1000, 3) + ' m³'
export const grade = ['—', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']
export const stamp = (t) =>
  !t
    ? '—'
    : new Date(1000 * t).toLocaleString('zh-CN', {
        hour12: false,
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
export function remaining(t) {
  t = Math.ceil(Math.max(0, t || 0))
  const s = String(t % 60).padStart(2, '0'),
    m = String(Math.floor(t / 60) % 60).padStart(2, '0'),
    h = Math.floor(t / 3600)
  return (
    (h >= 24 ? Math.floor(h / 24) + '天 ' : '') +
    (h ? String(h % 24).padStart(2, '0') + ':' : '') +
    m +
    ':' +
    s
  )
}
export const when = (s, t, label = '已完成') => (t > s.now() ? remaining(t - s.now()) : label)
export const limited = (n, min, max) => Math.min(max, Math.max(min, Number(n) || 0))
export const pct = (a, b) => limited((100 * a) / (b || 1), 0, 100)
export const meter = (percent, cls = '') =>
  `<span class="ct-meter ${cls}"><i style="width:${limited(percent, 0, 100)}%"></i></span>`
export const stat = (l, v, k = '') => `<div class="ct-stat ${k}"><small>${l}</small><b>${v}</b></div>`
export const pair = (a, b, k = '') => `<div class="ct-pair ${k}"><span>${a}</span><b>${b}</b></div>`
export const title = (name, sub = '') =>
  `<div class="ct-heading"><strong>${name}</strong><span>${sub}</span></div>`
export const note = (msg, cl = '') => (msg ? `<div class="ct-note ${cl}">${msg}</div>` : '')
export const pads = (...children) => `<div class="ct-pads">${children.join('')}</div>`
export const empty = (msg, glyph = 'info', caption = '') =>
  `<div class="ct-empty">${icon(glyph, 28)}<strong>${msg}</strong>${caption ? `<p>${caption}</p>` : ''}</div>`
export const tab = (key, label, o = {}, cls = '', why = '') =>
  button('ct', label, { cmd: key, meta: JSON.stringify(o) }, cls, why)
export const jump = (desk, label, opts = {}, cls = '') => tab('jump', label, { desk, ...opts }, cls)
export const modify = (label, opts, cls = '', why = '') => tab('set', label, opts, cls, why)
export const chooser = (curr, opts, field) =>
  `<div class="ct-segments">${Object.entries(opts)
    .map(([key, label]) => modify(label, { [field]: key }, key === String(curr) ? 'selected' : ''))
    .join('')}</div>`
export const quote = (label, action, r = {}, id = 0, cls = '', why = '', values = {}) =>
  tab('quote', label, { action, r, id, values }, cls, why)
export const act = (label, mode, args = {}, cls = '', why = '', confirm = '') =>
  tab('signal', label, { mode, args, confirm }, cls, why)
export const air = (label, mode, args = {}, cls = '', why = '', confirm = '') =>
  tab('wing', label, { mode, args, confirm }, cls, why)
export const learn = (id, label = '查市场', cls = '') => jump('market', label, { product: id }, cls)
export const pickItem = (s, branch, role) =>
  s.products.articles.find((a) => a.branch === branch && a.role === role)
export const item = (s, id) => s.products?.articles[id - 5000]
export const names = (s, id) => esc(item(s, id)?.name || '—')
export const caption = (s, a) =>
  a ? (s.products.groups.find((g) => g.key === a.group)?.branches[a.branch] ?? '') : ''
export const rowItems = (o) =>
  Object.entries(o || {})
    .filter(([, n]) => n)
    .map(([k, n]) => [+k, n])
export const loadOf = (pile, id) => pile?.[id] || 0
export const pileSize = (s, o) => rowItems(o).reduce((n, [id, k]) => n + (item(s, id)?.volume || 0) * k, 0)
export const reqs = (s, b, need) =>
  need?.length
    ? need
        .map(
          ([k, n]) =>
            `<span class="${(b.ranks?.[k] || 0) >= n ? 'ct-good' : 'ct-bad'}">${esc(s.products.courses[k]?.name)} ${grade[n]}</span>`,
        )
        .join('　')
    : '无技能限制'
export const field = (v, k, f = 0) => v.fields?.[k] ?? f
export const number = (v, k, f = 1, min = 1, max = 999999999) => Math.floor(limited(field(v, k, f), min, max))
export const form = (label, el) => `<label class="ct-ctrl"><span>${label}</span>${el}</label>`
export function input(v, k, def = '', label = '', more = '') {
  return `<input type="text" data-ct="${k}" data-key="${k}" value="${esc(field(v, k, def))}" placeholder="${esc(label)}" aria-label="${esc(label || k)}" autocomplete="off" ${more}>`
}
export const qty = (v, k, def = 1, max = 999999999, min = 1, label = '数量') =>
  `<input class="ct-qty" type="number" inputmode="numeric" data-ct="${k}" data-key="${k}" min="${min}" max="${max}" step="1" value="${esc(field(v, k, def))}" aria-label="${esc(label)}">`
export const option = (v, k, values, def, label) =>
  `<select data-ct="${k}" data-key="${k}" aria-label="${esc(label || k)}">${(Array.isArray(values) ? values : Object.entries(values)).map(([x, y]) => `<option value="${esc(x)}" ${String(x) === String(field(v, k, def)) ? 'selected' : ''}>${esc(y)}</option>`).join('')}</select>`
export const inSpace = (s) => ({ origin: s.scene.sector.id + 1, item: s.scene.sector.orbit || 0 })
export function useSignal(c, mode, args = {}, sure = '') {
  const { s, send, confirm, route } = c
  const order = { ...inSpace(s), mode, ...args }
  const run = () => {
    if (['warp','moonAim','moonCourse', 'dispatch', 'journal', 'step', 'exit', 'through', 'abyss', 'joinAbyss', 'yard', 'castPoint', 'bridge', 'planet', 'shelter','kiosk'].includes(mode))
      route.interrupt()
    send('explore', order)
  }
  if (sure) confirm(mode==='releasePost'?'断开侦察':mode==='abort'?'放弃解析':mode==='freeWreck'?'放弃货权':mode==='takeWreck'?'领取他人物资':'确认航行', sure, run, mode==='freeWreck'?'确认放弃':mode==='takeWreck'?'确认领取':'继续')
  else run()
}
export function useWing(c, mode, args = {}, sure = '') {
  const { s, send, confirm } = c
  const order = { ...inSpace(s), mode, value: s.self.class || 0, ...args }
  const run = () => send('air', order)
  if (sure) confirm('无人机指令', sure, run, '继续')
  else run()
}
export const groups = {
  base: 'habitat',
  module: 'equipment',
  rig: 'blueprint',
  neural: 'skills',
  drone: 'drone',
  planet: 'planet',
  study: 'skills',
  supply: 'cargo',
  capital:'battle',
  electronic:'battle',
  rift: 'scan',
}
export function category(g) {
  return groups[g] || 'cargo'
}
