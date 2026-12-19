import { stars, gateDest } from './galaxy.js'
import { fieldAt, angle, heading, radians } from './parallax.js'
import { sightKey, aimAt } from './sightline.js'
import { separation, KM_AU, orbitOf, bearingName } from './astrometry.js'
import { icon } from './icons.js'

// The instrument never sets the ship's course. On jump the old bearing
// expires and we acquire a fresh line of sight at the receiving waypoint.
export function courseReadout(info) {
  if (!info) return ''
  const track = aimAt(info.a.id, info.from, info.to, null, info.inbound?.metres > 0 ? info.path : null)
  if (!track) return ''
  const pitch = (track.pitch > 0 ? '+' : '') + (track.pitch / radians).toFixed(2) + '°'
  return `<span class="course-bearing"><span>方位 ${heading(track.yaw)}</span><span>仰角 ${pitch}</span><b>${separation(Math.max(0, info.au - info.at))}</b></span>`
}
export function skywatch(s, view, panel, { redraw, toast, makeSpace }) {
  const root = document.querySelector('#skywatch')
  const toggle = document.querySelector('[data-act=skyScale]')
  const btn = (key, glyph, caption) =>
    `<button data-watch="${key}" title="${caption}" aria-label="${caption}">${icon(glyph, 16)}</button>`
  root.innerHTML = `<div class="watch-head"><button data-watch="origin" aria-label="切换本舰或航标视点"></button>${btn('center', 'target', '对准目标')}
    <button class="watch-subject" data-watch="glass" title="用观测镜查看"><span></span><small></small></button>
    ${btn('next', 'right', '下一个观测目标')}${btn('chart', 'planet', '在轨道图中查看')}${btn('exit', 'close', '恢复电影镜头 [反斜杠]')}</div>
    <div class="watch-mark" hidden><i></i><b></b></div>`
  const marker = root.querySelector('.watch-mark')
  const origin = root.querySelector('[data-watch=origin]')
  const button = root.querySelector('.watch-subject'),
    title = button.querySelector('span'),
    numbers = button.querySelector('small')
  const pin = marker.querySelector('b')
  let field,
    q,
    queue = false,
    restore = false,
    fix = false
  const state = () => {
    toggle.setAttribute('aria-pressed', String(!!s.trueSky))
  }
  function acquire() {
    const id = s.scene.sector.id,
      way = orbitOf(s)
    const next = s.skySensor.visual(id, way)
    const same = field?.id === id && field.way === way
    if (same && (!next || field === next)) return
    field = next || fieldAt(id, way)
    if (same && q) {
      q =
        field.byKey.get(q.key) ||
        (q.type === 'survey' && surveyPoint(q.way)) ||
        field.byKey.get(field.home)
      return
    }
    q = field.byKey.get(field.home)
    queue = false
    fix = false
  }
  function set(enabled, guide = true) {
    if (enabled && !view.available) {
      toast('星表视角需要 WebGL。按 / 可使用轮廓观测。')
      return
    }
    s.trueSky = enabled
    localStorage.swSkyScale = String(enabled)
    state()
    if (!enabled) {
      root.hidden = true
      field = q = null
      if (restore) {
        s.exterior = false
        redraw()
      }
      restore = false
      if (fix) view.reset()
      queue = fix = false
    } else if (guide) {
      look()
    }
  }
  function look(key) {
    if (!s.scene || !s.self) return
    if (!view.available) return toast('请按 / 查看天体轮廓')
    if (!s.trueSky) set(true, false)
    if (s.tactical) view.mode(false)
    makeSpace()
    s.finder?.close(false)
    acquire()
    if (key) q = field.byKey.get(key) || q
    if (s.self.docked && !s.exterior) {
      s.exterior = true
      restore = true
      redraw()
    }
    if (['jump', 'spool', 'cross', 'slip'].includes(s.self.action)) return
    queue = true
  }
  function surveyPoint(way) {
    const aim = aimAt(field.id, field.way, way, field.origin)
    if (!aim) return
    return {
      ...aim,
      name: bearingName(s, way, field.id),
      type: 'survey',
      distance: aim.km,
      key: 's' + way,
      tint: '#ffd388',
      way,
    }
  }
  function inspect(way, sheet) {
    acquire()
    const key = sightKey(field.id, field.way, way, sheet)
    if (key) return look(key)
    q = surveyPoint(way) || field.byKey.get(field.home)
    look()
  }
  function frame(camera, width, height) {
    if (
      !s.trueSky ||
      s.tactical ||
      camera.inside ||
      camera.pairFocus ||
      s.finder?.active() ||
      !s.self ||
      s.self.action === 'slip'
    ) {
      if (!root.hidden) root.hidden = true
      return
    }
    acquire()
    if (!s.self.docked) restore = false
    if (camera.course) {
      queue = fix = false
      root.hidden = true
      return
    }
    root.hidden = false
    if (queue) {
      queue = false
      view.sight({ yaw: q.yaw, latitude: q.pitch })
      fix = true
    }
    const location = s.anchorView ? 'beacon' : 'ship'
    if (root.dataset.origin !== location) {
      root.dataset.origin = location
      origin.textContent = s.anchorView ? '航标' : '本舰'
      origin.title = s.anchorView ? '按本地航标观测，点此切到本舰' : '按本舰坐标观测，点此切到航标'
      origin.setAttribute('aria-pressed', String(!s.anchorView))
    }
    const line = separation(q.distance / KM_AU)
    const pitch = (q.pitch > 0 ? '+' : '') + (q.pitch / radians).toFixed(2) + '°'
    const covered = q.shadow?.full
    const lower = heading(q.yaw) + '　' + pitch + '　' + line
    if (title.textContent !== q.name) title.textContent = q.name
    if (numbers.textContent !== lower) numbers.textContent = lower
    if (root.dataset.key !== q.key) root.dataset.key = q.key
    const mode = covered ? 'veiled' : 'visible'
    if (root.dataset.mode !== mode) root.dataset.mode = mode
    const [x, y, z] = q.n
    const p = camera.distant({ x, y, z })
    const visible = !p.back && p.x > 16 && p.x < width - 16 && p.y > 24 && p.y < height - 18
    if (marker.hidden === visible) marker.hidden = !visible
    if (visible) {
      const label = covered
        ? '遮挡'
        : q.radius
          ? angle(q.half * 2)
          : q.type === 'gate'
            ? '门址'
            : q.type === 'port'
              ? '站址'
              : '航标'
      if (pin.textContent !== label) pin.textContent = label
      marker.style.transform = 'translate3d(' + p.x.toFixed(2) + 'px,' + p.y.toFixed(2) + 'px,0)'
    }
  }
  function useAnchor(value) {
    s.anchorView = value
    localStorage.swAnchorView = String(value)
    if (s.trueSky && s.scene) acquire()
  }
  root.addEventListener('click', (ev) => {
    const op = ev.target.closest('[data-watch]')?.dataset.watch
    if (!op) return
    if (op === 'exit') return set(false)
    if (!field || !s.scene || !q || field.id !== s.scene.sector.id || field.way !== orbitOf(s))
      return
    if (op === 'origin') {
      return useAnchor(!s.anchorView)
    }
    if (op === 'center') return look()
    if (op === 'next') {
      const visible = field.all.filter((t) => t.type !== 'moon' || t.distance < 0.012 * KM_AU)
      return look(visible[(visible.indexOf(q) + 1) % visible.length].key)
    }
    if (op === 'glass')
      return s.scope.show(
        field.id,
        field.way,
        q.way,
        q.radius ? 'sights' : '',
        q.key,
        !s.anchorView,
      )
    if (op === 'chart')
      return panel.open('map', {
        tab: 'orbits',
        system: field.id,
        way: q.way,
        exit: gateDest(stars[field.id], q.way),
        sheet:
          q.type === 'gate'
            ? 'gates'
            : q.type === 'port'
              ? 'ports'
              : q.way < 5
                ? 'survey'
                : 'sights',
        anchor: q.way === field.way ? null : field.way,
      })
  })
  state()
  function glass() {
    if (
      s.trueSky &&
      field &&
      s.scene?.sector.id === field.id &&
      field.way === orbitOf(s) &&
      q &&
      field.byKey.has(q.key)
    )
      return s.scope.show(
        field.id,
        field.way,
        q.way,
        q.radius ? 'sights' : '',
        q.key,
        !s.anchorView,
      )
    s.scope.show()
  }
  return { frame, set, useAnchor, look, inspect, glass, toggle: () => set(!s.trueSky) }
}
