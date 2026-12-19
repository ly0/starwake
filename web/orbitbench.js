// Preview a regular orbit about a fixed centre or a translating hull.
// Power comes from the helm that a new orbit order would inherit. A
// six-second pulse cannot sustain this orbit, so use cold mass and speed.
import { circleStats, selectedPower } from './governor.js'
import { wingPace, circleBudget, powerNeeded } from './wingpace.js'
import { rim } from './spatial.js'
import { tau } from './propulsion.js'
export function circleBench(s) {
  if (!s.features?.trim || !s.brief?.stats?.drive) return ''
  return `<section class="circle-bench" data-persist data-key="circle-${s.self.class || 0}">
 <header><b>环绕试算</b><span data-orbit-label></span></header>
 <div class="circle-values">
  <span><span data-cv="meaning">稳态航速</span><strong data-cv="speed"></strong> m/s</span>
  <span>角速度<strong data-cv="angular"></strong> rad/s</span>
  <span>一周用时<strong data-cv="period"></strong> s</span>
 </div>
 <div class="circle-meter">
  <svg viewBox="0 0 460 101" preserveAspectRatio="none" aria-hidden="true">
   <path d="M6 5H454 M6 40H454 M6 75H454M6 5V75M84 5V75M181 5V75M279 5V75M376 5V75M454 5V75" class="grid"></path>
   <path class="cv-area"></path>
   <path class="cv-line"></path>
   <path class="cv-base"></path>
   <path class="cv-pointer"></path>
   <circle class="cv-now" r="4"></circle>
  </svg>
  <input type="range" id="cv-rehearse" aria-label="试算环绕半径" min="1" max="24" step="1">
 </div>
 <div class="cv-marks">${[1, 5, 10, 15, 20, 24].map((km, i) => `<button data-try="${km}" type="button" style="left:${(100 * (km - 1)) / 23}%">${km}${i === 5 ? ' km' : ''}</button>`).join('')}</div>
 <footer><span data-cv="basis"></span><span data-cv="standard"></span></footer>
 <div class="cv-follow" hidden>
    <div><b data-cv="name"></b><span data-cv="pace"></span></div>
    <button type="button" class="btn" data-cv="switch" aria-pressed="true">切到静止参考</button>
 </div>
 <div class="cv-rule"><span data-cv="rule">静止目标 · 常规推进</span><button type="button" class="btn" data-cv="here"></button></div>
 </section>`
}

const eq = (el, value) => {
  if (el.textContent !== value) el.textContent = value
}
// Live distance updates patch the root attributes of data-persist nodes.
// Keep a comparison attached to this particular desk and ship until
// the pilot switches targets, closes the desk or chooses to follow.
const fixed = new WeakMap()
export function plotOrbit(s) {
  const box = document.querySelector('#content .circle-bench')
  if (!box) return
  const field = document.querySelector('#orbitRange')
  if (!field) return
  const id = s.self.class || 0
  const hull = s.catalog.hulls[id]
  const d = s.brief.stats.drive
  const cap = selectedPower(s.self, 100) || 100
  const q = (key) => box.querySelector('[data-cv=' + key + ']')
  const slider = box.querySelector('#cv-rehearse')
  const target = s.target()
  const here = target && !target.docked && target.distance > 0 ? Math.round(target.distance) : null
  const ref = wingPace(s, target)
  const follow = box.querySelector('.cv-follow')
  const toggle = q('switch')
  if (fixed.get(box) !== target?.id) fixed.delete(box)
  follow.hidden = !ref
  const track = ref && !fixed.has(box) ? ref : null
  const limit = circleBudget(track, (d.cruise * cap) / 100)
  const stock = circleBudget(track, (hull.speed * cap) / 100)
  const stalled = !!track && !limit
  const n = track && powerNeeded(track, d.cruise)
  box.classList.toggle('cv-stalled', stalled)
  if (ref) {
    eq(q('name'), target.name)
    eq(q('pace'), '航速 ' + Math.round(ref.speed) + ' m/s')
    eq(toggle, track ? '切到静止参考' : '按目标航速试算')
    toggle.setAttribute('aria-pressed', String(!!track))
  }
  eq(
    q('rule'),
    !track
      ? '静止目标 · 常规推进'
      : stalled
        ? n > 100
          ? '目标过快 · 无法维持环绕'
          : '推力至少 ' + n + '% 才能环绕'
        : '目标匀速 · 常规推进',
  )
  eq(q('meaning'), track ? '相对航速' : '稳态航速')
  const use = q('here')
  use.hidden = !(here >= 1 && here <= 24)
  eq(use, here ? '取当前距离 ' + here + ' km' : '')
  if (!box.dataset.mounted) {
    box.dataset.mounted = '1'
    const choose = (n) => {
      if (!Number.isInteger(n) || n < 1 || n > 24) return
      field.value = String(n)
      field.dispatchEvent(new Event('input', { bubbles: true }))
    }
    box.onclick = (e) => {
      const t = e.target.closest('button')
      if (t?.dataset.try) choose(Number(t.dataset.try))
      if (t === use) choose(Math.round(s.target()?.distance))
      if (t === toggle) {
        const id = s.target()?.id
        if (fixed.has(box) || !id) fixed.delete(box)
        else fixed.set(box, id)
        plotOrbit(s)
      }
    }
    slider.oninput = () => choose(Number(slider.value))
  }
  const radius = Number(field.value)
  const valid = field.validity.valid && radius >= 1
  box.classList.toggle('cv-invalid', !valid)
  if (!valid) {
    eq(box.querySelector('header span'), '请填 1 至 24 的整数')
    box.cacheKey = ''
    for (const k of ['speed', 'angular', 'period']) eq(q(k), '—')
    eq(q('standard'), '')
    return
  }
  const edge = rim(target)
  const key = [radius, edge, limit, stock, cap, d.inertia, d.mass, !!track].join('/')
  if (box.cacheKey === key) return
  box.cacheKey = key
  slider.value = radius
  slider.setAttribute('aria-valuetext', radius + ' km')
  const halted = { speed: 0, angular: 0, period: 0 }
  const estimate = (r) => (limit ? circleStats(d, limit, r + edge) : halted)
  const base = (r) => (stock ? circleStats(hull.drive, stock, r + edge) : halted)
  const targetSample = estimate(radius)
  const speed = Math.round(targetSample.speed)
  const baseline = Math.round(base(radius).speed)
  eq(box.querySelector('header span'), hull.name + '　' + cap + '% · ' + (edge ? '门缘 ' : '') + radius + ' km')
  eq(q('speed'), stalled ? '—' : String(speed))
  eq(q('angular'), stalled ? '—' : targetSample.angular.toFixed(3))
  eq(q('period'), stalled ? '—' : targetSample.period.toFixed(1))
  eq(q('basis'), '当前装配　τ ' + tau(d).toFixed(2) + ' s')
  eq(q('standard'), stock ? '基础舰体　' + baseline + ' m/s' : '基础舰体　—')
  const x = (r) => 6 + ((r - 1) / 23) * 448
  const y = (v) => 75 - (70 * v) / Math.max(limit, stock, 1)
  const line = (f) =>
    Array.from({ length: 93 }, (_, i) => {
      const r = 1 + i * 0.25
      return (i ? 'L' : 'M') + x(r).toFixed(2) + ' ' + y(f(r).speed).toFixed(2)
    }).join('')
  const curve = line(estimate)
  const part = (name, cmd) => box.querySelector('.cv-' + name).setAttribute('d', cmd)
  part('area', curve + 'L454 75H6Z')
  part('line', curve)
  part('base', line(base))
  part('pointer', 'M' + x(radius) + ' 4V76')
  const now = box.querySelector('.cv-now')
  now.setAttribute('cx', x(radius))
  now.setAttribute('cy', y(targetSample.speed))
}
