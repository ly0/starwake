import { harborName, harborLabel, hasDock } from './berthspec.js'
import { gridOf, systemOf, stars, wayAt } from './galaxy.js'
import { orbitOf, leg, separation, KM_AU } from './astrometry.js'
import { standbySeconds } from './standby.js'
import { isolated } from './reach.js'
import { attach } from './bodylinks.js'
import { escapeHTML as esc, icon, dist } from './icons.js'

export { sizeName, hangarName } from './berthspec.js'
export const citadel = (s, ref) => s.brief?.citadels?.find((x) => x.id === ref)
export const measurable = (s, site) => hasDock(site?.variant) &&
  systemOf(site.port) === s.scene?.sector?.id && !!s.self && !!s.brief?.career
export function dockLabel(s, site, target) {
  if (gridOf(site.port) !== orbitOf(s)) return '折航并停靠'
  const port = target || s.entities?.find((e) => e.id === 'yard-' + site.id.toString(16))
  return !s.self?.docked && port?.distance >= 150 ? '滑跃并停靠' : '停靠'
}
export function dockIssue(s, x) {
  if (!x) return '未找到可用的城塞泊位'
  if (s.self.citadel === x.id) return '已停靠'
  if (systemOf(x.port) !== s.scene.sector.id || isolated(orbitOf(s))) return '请先前往设施所在星系'
  if (x.reason || x.dockIssue) return x.reason || x.dockIssue
  if (x.restricted) return '未获停靠许可'
  if (s.self.docked) return '请先离港'
  return gridOf(x.port) === orbitOf(s) ? '' : warpIssue(s, x)
}

export function warpIssue(s, x) {
  if (!x || !s.scene || !s.self) return '设施已变化，请重新选择'
  if (s.self.docked) return '请先离港'
  if (systemOf(x.port) !== s.scene.sector.id || isolated(orbitOf(s))) return '请先前往设施所在星系'
  if (gridOf(x.port) === orbitOf(s)) return '已在设施航区，请使用接近或保持距离'
  if (s.self.waves?.held) return '跃迁核心受扰，暂时无法折航'
  if (['slip', 'jump', 'cross'].includes(s.self.action)) return '请先结束当前航程'
  return ''
}

export function berthHint(label) {
  if (label === '滑跃并停靠') return '同一航区内对齐、滑跃并申请停靠，消耗 35 能量。抵达时重新核对通行许可。'
  if (label === '折航并停靠') return '抵达后自动申请停靠。若距外缘不超过 1 km，可能立即入港。只想留在太空请选「仅折航」。'
  if (label === '仅折航') return '留在站外滑行，不申请停靠。可用「落点」选择距外缘 10 至 100 km。'
  return label
}

export const standDistances = [10, 20, 30, 50, 70, 100]
export const standKM = (op) => standDistances.find((n) => op === 'stand' + n)
export function standMenu(s, site, attr) {
  if (warpIssue(s, site)) return ''
  const sky = attr === 'sky-op'
  const label = harborName(site)
  const hint = '仅折航，按' + label + '外缘计。退出时最多偏离 2.5 km，之后仍会滑行。10 km 不保证系留。'
  const buttons = standDistances.map((n) =>
    `<button type="button" data-${attr}="stand${n}" data-site="${site.id}" ${attr === 'berth-op' ? 'role="menuitem"' : ''} aria-label="仅折航至距${label}外缘 ${n} km">${n}${sky ? '' : ' km'}</button>`,
  )
  const plan = `<button type="button" class="stand-plot" data-${attr}="citadelPlot" data-site="${site.id}" ${attr === 'berth-op' ? 'role="menuitem"' : ''} aria-label="预览城塞站外落点" title="查看城塞模型，按 1 km 调整落距">${icon('tune', 13)}${sky ? '落点 km' : '站外落点'}${sky ? '' : '<small>自定距离 ›</small>'}</button>`
  return `<section class="stand-off" aria-label="${label}站外落距" title="${hint}">${plan}${buttons.join('')}</section>`
}

// Identity comes from the pilot's private berth list. Orbit indices are
// positions only and can be reused after an old structure is unanchored.
export function localPorts(s) {
  if (!s.scene || !s.self || isolated(orbitOf(s))) return []
  return (s.brief?.citadels || []).filter((x) => {
    const way = gridOf(x.port)
    return (
      systemOf(x.port) === s.scene.sector.id &&
      (!x.restricted || way === orbitOf(s)) &&
      wayAt(stars[s.scene.sector.id], way)
    )
  })
}
export function berthAddress(s, site, from = orbitOf(s)) {
  const system = systemOf(site.port)
  const i = gridOf(site.port)
  const here = i === from
  const target = here && s.entities.find((e) => e.id === 'yard-' + site.id.toString(16))
  const { au, time } = leg(system, from, i, s.self.class, null, s.brief?.stats?.drive)
  const extra = harborLabel(site)
  const distance = target && Number.isFinite(target.distance) ? dist(target.distance) : separation(au)
  const tone = site.restricted ? '#d8a68c' : '#73dfce'
  return {
    site,
    system,
    here,
    target,
    i,
    n: -site.id,
    label: esc(site.name),
    rowLabel: esc(site.name),
    tag: esc(site.name),
    glyph: 'habitat',
    symbol: 'habitat',
    tone,
    extra,
    tooltip: [extra, site.banner, site.status, site.reason || site.dockIssue].filter(Boolean).join(' · '),
    distance,
    route: here ? extra : extra + ' · ' + standbySeconds(s, i, time).toFixed(1) + ' s',
    d: target ? target.distance / KM_AU : au,
    seconds: time,
    way: wayAt(stars[system], i),
  }
}

// Panel rows have no combat contact. A context command must stay bound to
// the clicked structure, even when a new snapshot changes the selection.
export function installBerthMenu(s, { act, panel, toast }) {
  const dialog = document.getElementById('dialog')
  const menu = document.createElement('div')
  menu.className = 'berth-menu panel'
  menu.setAttribute('role', 'menu')
  menu.setAttribute('aria-label', '城塞操作')
  menu.hidden = true
  document.body.append(menu)
  let ref, anchor, system, origin
  function close(restore = false) {
    if (menu.hidden) return
    menu.hidden = true
    if (restore && anchor?.isConnected) anchor.focus({ preventScroll: true })
    anchor = null
  }
  function show(e) {
    const el = e.target.closest?.(
      '.premise[data-site], .guild-ledger [data-site], .ct-posthead[data-site], .ct-ports [data-site], #services [data-site]',
    )
    if (!el || e.target.closest('input,select,textarea,[inert]') || dialog.querySelector('.ct-veil')) return
    const site = citadel(s, Number(el.dataset.site))
    if (!site || !s.self || !s.scene) return
    e.preventDefault()
    e.stopPropagation()
    ref = site.id
    system = s.scene.sector.id
    origin = orbitOf(s)
    anchor = el.matches('button') ? el : el.querySelector('button')
    const issue = dockIssue(s, site)
    const option = (op, glyph, label, disabled = false) =>
      `<button type="button" role="menuitem" data-berth-op="${op}" title="${esc(berthHint(label))}" ${disabled ? 'disabled' : ''}>${icon(glyph, 16)}${esc(label)}</button>`
    menu.innerHTML =
      `<div><b>${esc(site.name)}</b><small>${harborLabel(site)} · ${esc(site.status)}</small></div>` +
      option('citadelDock', 'dock', issue === '已停靠' ? issue : dockLabel(s, site), !!issue) +
      (issue && issue !== '已停靠' ? `<small>${esc(issue)}</small>` : '') +
      (!s.self.docked && systemOf(site.port) === system && gridOf(site.port) !== origin
        ? option('citadelWarp', 'send', '仅折航', !!warpIssue(s, site)) + standMenu(s, site, 'berth-op')
        : '') +
      option('citadelVisit', 'habitat', '查看设施') +
      (measurable(s, site) ? option('citadelScale', 'ruler', '本舰与设施同尺对照') : '') +
      (site.owner ? option('citadelRename', 'tune', harborName(site) + '改名') : '')
    menu.hidden = false
    const rect = el.getBoundingClientRect()
    const [x, y] = attach(
      e.clientX || rect.left,
      e.clientY || rect.bottom,
      menu.offsetWidth,
      menu.offsetHeight,
      innerWidth,
      innerHeight,
      5,
    )
    menu.style.left = x + 'px'
    menu.style.top = y + 'px'
    menu.querySelector('button:enabled')?.focus({ preventScroll: true })
  }
  menu.addEventListener('contextmenu', (e) => e.preventDefault())
  menu.addEventListener('click', (e) => {
    const button = e.target.closest('button:enabled')
    if (!button || menu.hidden) return
    e.stopPropagation()
    const op = button.dataset.berthOp
    close()
    const site = citadel(s, ref)
    if (!site || !s.scene || !s.self || system !== s.scene.sector.id || origin !== orbitOf(s))
      return toast('航区或设施已变化，请重新选择')
    const km = standKM(op)
    if (op === 'citadelWarp' || op === 'citadelPlot' || km) {
      const issue = warpIssue(s, site)
      if (issue) return toast(issue)
      panel.close()
      return act(op === 'citadelPlot' ? op : 'citadelWarp', ref, km)
    }
    if (op === 'citadelDock') {
      const issue = dockIssue(s, site)
      if (issue) return toast(issue)
      panel.close()
    }
    act(op, ref)
  })
  dialog.addEventListener('click', (event) => {
    const button = event.target.closest('.premise button[data-rename-berth]')
    if (!button || dialog.querySelector('.ct-veil')) return
    const id = Number(button.dataset.renameBerth)
    if (!id || !citadel(s, id)?.owner) return toast('需要设施管理权限')
    close()
    act('citadelRename', id)
  })
  dialog.addEventListener('contextmenu', show)
  dialog.addEventListener('close', () => close())
  document.querySelector('#services')?.addEventListener('contextmenu', show)
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!menu.contains(e.target)) close()
    },
    true,
  )
  window.addEventListener('blur', () => close())
  window.addEventListener('resize', () => close())
  window.addEventListener(
    'keydown',
    (e) => {
      if (menu.hidden) return
      if (e.key === 'Tab') return close(true)
      e.stopImmediatePropagation()
      if (e.key === 'Escape') {
        e.preventDefault()
        return close(true)
      }
      if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return
      e.preventDefault()
      const items = [...menu.querySelectorAll('button:enabled')]
      const i = items.indexOf(document.activeElement)
      const step = e.key === 'ArrowDown' ? 1 : -1
      const j =
        e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (i + step + items.length) % items.length
      items[j].focus({ preventScroll: true })
    },
    true,
  )
}
