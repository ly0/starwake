import { landingChecks, surveyTrack } from './downlook.js'
import { range, speed } from './flightcards.js'

const { min, max, abs, round } = Math
const terrain = ['岩块', '树冠', '冰柱', '岩塔', '岩簇', '设施', '地表']
const reason = (q) => terrain[q.kind] || '地形'

export const profilePanel =
  '<div class="da-profile" hidden><div><span data-read="ahead"></span><b data-read="margin"></b></div><canvas aria-hidden="true"></canvas><div class="da-checks" hidden></div></div>'
export const vectorPanel =
  '<div class="da-vector" hidden><span data-read="turn"></span><span data-read="closing"></span></div>'

// The left end is now. The dashed line is the projected skid height.
// Keep a common vertical scale, opening immediately for a new ridge and
// contracting slowly so a passing tree doesn't make the rest jump.
function diagram(frame) {
  let low, high, last
  return (track, t) => {
    const f = frame()
    if (!f) return
    const { w, h, ctx } = f,
      { samples, hit, closest } = track
    const end = samples.length - 1
    let a = Infinity,
      b = -Infinity
    for (const s of samples) {
      a = min(a, s.surface, s.flight)
      b = max(b, s.ceiling, s.flight)
    }
    const mid = (a + b) * 0.5,
      radius = max(24, (b - a) * 0.64)
    const blend = last == null || t - last > 0.45 ? 1 : 1 - Math.exp(-3.4 * (t - last))
    last = t
    const l = mid - radius,
      top = mid + radius
    low = blend === 1 ? l : min(l, low + (l - low) * blend)
    high = blend === 1 ? top : max(top, high + (top - high) * blend)
    const x = (i) => 5 + ((w - 8) * i) / end,
      y = (v) => 2 + ((h - 5) * (high - v)) / (high - low)
    ctx.fillStyle = '#04121c88'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#83e5ee25'
    for (let i = 1; i < track.duration; i++) ctx.fillRect(round(x((i * end) / track.duration)), 1, 1, h - 2)
    for (let i = 1; i < 4; i++) ctx.fillRect(0, round((i * h) / 4), w, 1)
    function contour(key, line, fill) {
      ctx.beginPath()
      for (let i = 0; i <= end; i++) ctx.lineTo(x(i), y(samples[i][key]))
      ctx.strokeStyle = line
      ctx.lineWidth = 1.1
      ctx.stroke()
      ctx.lineTo(x(end), h)
      ctx.lineTo(x(0), h)
      ctx.fillStyle = fill
      ctx.fill()
    }
    contour('ceiling', '#e3c483', '#bd9e5c70')
    const body = ctx.createLinearGradient(0, 0, 0, h)
    body.addColorStop(0, '#39838e')
    body.addColorStop(1, '#153b4b')
    contour('surface', '#71ccda', body)
    const mark = hit < 0 ? closest : hit,
      px = x(mark),
      q = samples[mark]
    const ink = hit < 0 ? '#92f4ea' : '#ff9771'
    if (hit >= 0) {
      const fade = ctx.createLinearGradient(px, 0, px + 44, 0)
      fade.addColorStop(0, '#ff68424a')
      fade.addColorStop(1, '#ff7e4700')
      ctx.fillStyle = fade
      ctx.fillRect(px, 0, w - px, h)
    }
    ctx.fillStyle = ink
    ctx.fillRect(
      round(px),
      hit < 0 ? y(q.flight) : 1,
      1,
      hit < 0 ? max(1, y(q.ceiling) - y(q.flight)) : h - 1,
    )
    ctx.beginPath()
    ctx.moveTo(x(0), y(samples[0].flight))
    ctx.lineTo(x(end), y(samples[end].flight))
    ctx.strokeStyle = '#f0fbff'
    ctx.lineWidth = 1.35
    ctx.setLineDash([5, 3])
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = '#f5fdff'
    const py = y(samples[0].flight)
    ctx.beginPath()
    ctx.moveTo(1, py - 3.7)
    ctx.lineTo(10, py)
    ctx.lineTo(1, py + 3.7)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(px, y(q.ceiling), 2.4, 0, 2 * Math.PI)
    ctx.fillStyle = ink
    ctx.fill()
  }
}

export function flightDirector(box, scaled, put) {
  const panel = box.querySelector('.da-profile'),
    canvas = panel.querySelector('canvas'),
    checks = panel.querySelector('.da-checks'),
    vector = box.querySelector('.da-vector')
  const paint = diagram(scaled(canvas))
  let sample = -Infinity,
    mode = '',
    radio
  function panelMode(key) {
    if (mode === key) return
    mode = key
    panel.hidden = !key
    canvas.hidden = key !== 'track'
    checks.hidden = key !== 'hold'
    panel.dataset.mode = key
    sample = -Infinity
  }
  function update(s) {
    // Use the newest radio message for safety lights, never a delayed
    // render pose. The server's detailed reason stays on the F control.
    if (s.phase !== 'air' || s.height > 6000) {
      panelMode('')
      return
    }
    if (s.groundSpeed >= (mode === 'track' ? 12 : 16)) {
      radio = s
      panelMode('track')
      return
    }
    panelMode('hold')
    put('ahead', '着陆检查')
    put('margin', s.risk ? '待调整' : '条件满足')
    panel.dataset.tone = s.risk ? 'wait' : 'normal'
    for (const [i, [key, pass]] of landingChecks(s).entries()) {
      let el = checks.children[i]
      if (!el) {
        el = document.createElement('span')
        checks.append(el)
      }
      if (el.dataset.pass !== String(pass)) {
        el.dataset.pass = String(pass)
        el.textContent = key
        el.setAttribute('aria-label', key + (pass ? '通过' : '待调整'))
      }
    }
  }
  function draw(s, view, t, target, resized = false) {
    const flight = target && !s.auto
    if (vector.hidden === !!flight) vector.hidden = !flight
    if (flight) {
      const { degrees, angle, closing } = target
      put('turn', degrees <= 2 ? '◇ 已对准' : (angle > 0 ? '右转 › ' : '‹ 左转 ') + degrees + '°')
      // A moving animal can be approached by bearing but the speed of
      // our ship alone is insufficient to calculate its closure rate.
      put(
        'closing',
        s.target >= 13 && s.target < 19
          ? '移动目标'
          : s.groundSpeed < 1
            ? '静止'
            : abs(closing) < 1
              ? '横向飞行'
              : (closing < 0 ? '远离 ' : '接近 ') + speed(abs(closing)),
      )
    }
    if (mode !== 'track' || (!resized && t < sample + 0.105)) return
    sample = t
    // The interpolated camera can still be in the hover envelope on
    // the first moving frame. Start with the radio fix in that case.
    const survey = view.soundings()
    const q = surveyTrack(view.c, s, survey) ?? surveyTrack(view.c, radio, survey)
    if (!q) {
      put('ahead', '航迹预判')
      put('margin', '读取中')
      panel.dataset.tone = 'wait'
      canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height)
      return
    }
    paint(q, t)
    const seconds = abs(q.duration - 6) < 0.001 ? '6' : q.duration.toFixed(1)
    put('ahead', (q.complete ? '航迹预判 ' : '仅地形 ') + seconds + ' s')
    if (q.hit >= 0) {
      const time = q.hit * q.dt
      put('margin', reason(q.samples[q.hit]) + ' · ' + (time < 0.1 ? '当前' : time.toFixed(1) + ' s'))
    } else put('margin', '最小余量 ' + (q.least < 1 ? '<1 m' : range(q.least)))
    const tone = q.hit >= 0 ? 'danger' : q.least < 25 || !q.complete ? 'wait' : 'normal'
    if (panel.dataset.tone !== tone) panel.dataset.tone = tone
  }
  return { update, draw }
}
