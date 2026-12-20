import { reachKind } from './reach.js'
import { item } from './chartkit.js'
import { dropData, dropTip, hue, guard, metres } from './dropdata.js'
import { capacity } from './gunstock.js'
import { readUnit, phase, remaining } from './shipdevices.js'

export const dropZone = (sector) => sector.security <= 0 && reachKind(sector.orbit) !== 11
function set(el, txt) {
  if (el.textContent !== txt) el.textContent = txt
}
const span = (ms) => (ms / 1000).toFixed(1) + ' s'
const xyz = (a) => [a.x, a.y, a.z || 0]
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
export const firingAxis = (face) => {
  if (!face?.[0]) return null
  const theta = (face[0] * Math.PI) / 18000,
    h = (face[1] * Math.PI) / 18000
  return [Math.sin(theta) * Math.cos(h), Math.cos(theta) * Math.cos(h), Math.sin(h)]
}
export function aimPoint(s) {
  const f = firingAxis(s.me?.face || s.self?.face)
  const a = xyz(s.me || {})
  return f && s.me ? a.map((x, i) => x + 30 * f[i]) : null
}

export function inFlight(s) {
  const list = []
  if (!s.me || s.self?.docked || !s.scene?.hazards?.length) return list
  const here = xyz(s.me),
    rim = (s.me.rimM || 0) / 1000
  for (const h of s.scene.hazards) {
    if (h.shape !== 'bomb' || !h.to || !h.mark || !(h.fuseMS >= 0)) continue
    const e = s.entities.find((x) => x.id === h.mark && x.kind === 'bomb')
    if (!e) continue
    const at = h.to.map((v) => v / 1e6),
      d = dist(here, at),
      range = (h.radius || 0) / 1000
    list.push({
      h,
      e,
      at,
      inside: d <= range + rim,
      gap: Math.round(1000 * (d - range - rim)),
      own: h.sender === s.id,
    })
  }
  return list.sort(
    (a, b) => Number(b.inside) - Number(a.inside) || a.h.fuseMS - b.h.fuseMS || a.gap - b.gap,
  )
}

export function dropStrip(s, rack, alert) {
  const bay = dropData(s)
  const list = inFlight(s)
  const contact = list[0]
  alert.hidden = !contact
  if (contact) {
    const { h, e, gap, own, inside } = contact
    alert.dataset.shell = e.id
    alert.dataset.threat = inside ? 'in' : own ? 'out' : 'near'
    alert.style.setProperty('--accent', inside ? '#ff927c' : hue(h.weapon))
    const b = item(s, h.weapon)
    alert.style.setProperty(
      '--fuse',
      Math.max(0, Math.min(100, (100 * h.fuseMS) / (b?.stats.durationMS || 1))) + '%',
    )
    set(
      alert.querySelector('b'),
      (inside ? '爆区内' : own ? '已投放' : '在途') +
        ' · ' +
        e.name.split(' · ').at(-1) +
        (list.length > 1 ? '　+' + (list.length - 1) : ''),
    )
    set(alert.querySelector('span'), (inside ? '离开爆区还需 ' : '爆区外 ') + metres(Math.abs(gap)))
    set(alert.querySelector('output'), span(h.fuseMS))
    alert.title =
      '选择弹体 · 可锁定攻击\n' +
      list
        .map(
          (x) =>
            x.e.name +
            '　' +
            span(x.h.fuseMS) +
            '　' +
            (x.inside ? '场内' : '场外') +
            ' ' +
            metres(Math.abs(x.gap)),
        )
        .join('\n')
  }
  rack.hidden = !bay
  if (!bay) return
  const { slot, a, b, key, units, run } = bay
  const def = guard(a),
    u = readUnit(s, slot),
    locked = !def && !dropZone(s.scene.sector)
  const lens = rack.querySelector('[data-act=dropLens]')
  lens.disabled =
    !s.dropLens && (def ? !contact : !list.some((c) => c.own) && (locked || !b || !!run || !aimPoint(s)))
  lens.setAttribute('aria-pressed', String(!!s.dropLens))
  set(lens, s.dropLens ? '还原' : '弹道')
  const stalled = !def && !s.self.speed,
    cap = capacity(a, b)
  const face = rack.querySelector('[data-act=dropShot]')
  const image = face.querySelector('img')
  const url = '/art/mill/' + (b || a).art + '.webp'
  if (image.getAttribute('src') !== url) image.src = url
  rack.dataset.binding = key
  rack.dataset.role = a.role
  rack.dataset.phase = run ? 'busy' : !b ? 'empty' : locked ? 'barred' : stalled ? 'still' : 'ready'
  rack.style.setProperty('--accent', locked ? '#e09c78' : hue(b?.id))
  const shortcut = 'F' + (slot + 1)
  face.setAttribute('aria-keyshortcuts', shortcut)
  const name = !b ? '装入弹药' : b.name.split(' · ').at(-1)
  const action = def ? '搜索并拦截' : '投放炸弹'
  set(face.querySelector('b'), name)
  set(face.querySelector('kbd'), shortcut)
  set(face.querySelector('output'), run ? span(remaining(run) * 200) : b ? units + ' / ' + cap : '—')
  let detail = ''
  if (run) detail = phase(run) + (run.cool && !run.left ? ' · 可换弹' : '')
  else if (!b) detail = '选择弹种和补给'
  else if (locked)
    detail = reachKind(s.scene.sector.orbit) === 11 ? '禁用 · 深渊航区' : '禁用 · 帝国航区'
  else if (stalled) detail = '对准目标，航速 ≥ 1 m/s'
  else if (def) {
    const here = xyz(s.me || {}),
      reach = s.brief.batteries?.search || u?.reach || 0
    const n = list.filter((c) => dist(here, xyz(c.e)) * 1000 <= reach).length
    detail = (reach ? metres(reach) + ' · ' : '') + (n ? '发现 ' + n + ' 枚炸弹' : '未发现 · 空扫会冷却')
  } else {
    const at = aimPoint(s),
      target = s.entities.find((e) => e.id === s.selected && e.id !== s.id)
    const gap =
      at && target
        ? Math.round(1000 * dist(at, xyz(target)) - b.stats.radiusM - (target.rimM || 0))
        : null
    detail =
      gap == null
        ? '正前 30 km · ' + span(b.stats.durationMS)
        : gap <= 0
          ? '目标在爆区 · 余 ' + metres(-gap)
          : '距覆盖还差 ' + metres(gap)
  }
  set(face.querySelector('small'), detail)
  face.title =
    (b ? action : '装入弹药') +
    '　[' +
    shortcut +
    ']\n' +
    dropTip(b || a) +
    (def ? '' : '\n仅预估当前位置。起爆时重新判定全部舰船。')
  const dotsEl = face.querySelector('i')
  const row = cap ? units + '-' + cap : ''
  if (dotsEl.dataset.row !== row) {
    dotsEl.dataset.row = row
    dotsEl.replaceChildren(
      ...Array.from({ length: cap }, (_, i) => {
        const e = document.createElement('em')
        if (i < units) e.className = 'full'
        return e
      }),
    )
  }
}
