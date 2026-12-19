import { bandOrbit, bandView, bandDistance } from './bandorbit.js'
import { occulted, sideView, waypoint } from './orbitalframe.js'
import { wayAt, bodyCode } from './galaxy.js'
import { KM_AU, separation } from './astrometry.js'

const degree = 180 / Math.PI
const wrap = (n) => ((n % 360) + 360) % 360
const km = (n) => Math.round(n).toLocaleString('en-US') + ' km'
const info = ['X', 'Y', 'Z']
const colors = ['#ffb474', '#69edda', '#a6b9ff']
// This panel is an instrument: the axes are projected by the very same
// observer as the map. No world coordinates are taken from DOM attributes.
export function attitude(panel, a) {
  const axes = info
    .map(
      (label, i) =>
        `<g stroke="${colors[i]}" fill="${colors[i]}"><line x1="33" y1="32" stroke-width="1.15"/><circle r="2.5"/><text text-anchor="middle" dominant-baseline="central" stroke="none">${label}</text></g>`,
    )
    .join('')
  panel.innerHTML = `<div class="spin-axis">
      <svg viewBox="0 0 66 64" aria-hidden="true"><circle cx="33" cy="32" r="20.5" fill="#132437" fill-opacity=".54" stroke="#70a6c5" stroke-opacity=".36" />
      ${axes}<circle fill="#e6ffff" cx="33" cy="32" r="2.5"/></svg>
      <span><small>参考轨道</small><b></b></span></div>
    <div class="spin-modes"><button data-lens="side" title="沿航段从侧面看，两点的投影间距等于直距">正侧</button>
      <button data-lens="polar" title="从轨道平面正上方看">正俯</button>
      <button data-lens="peri" title="查看选中设施相对母体的参考轨道">环轨</button></div>
    <div class="spin-help">拖动旋转 · Shift 平移</div>
    <button class="spin-info" data-lens="peri" title="在设施轨道和星系全景之间切换"><b></b><span><em></em><i></i></span></button>
    <div class="spin-bands" hidden>
      <button data-lens="bandFit" aria-label="放大环距" title="点击放大航标到环带的最短距离，再点返回"><b>环距</b><strong></strong></button>
      <div class="band-relation"></div>
      <div><button data-lens="bandCut" aria-label="星环侧视" title="侧看星环。标出航标至最近环缘或环面的直距">侧看星环</button>
      <button data-lens="bandPole" aria-label="星环俯视" title="沿行星的自转轴俯看，区分图上重合与实际相交">俯看</button></div>
    </div>`
  const triad = Array.from(panel.querySelectorAll('svg g')).map((g) => Array.from(g.children))
  const angles = panel.querySelector('.spin-axis b')
  const orbit = panel.querySelector('[data-lens=peri]')
  const side = panel.querySelector('[data-lens=side]')
  const card = panel.querySelector('.spin-info')
  const lamps = panel.querySelector('.spin-bands')
  const separationText = lamps.querySelector('strong')
  const front = lamps.querySelector('.band-relation')
  const fit = lamps.querySelector('[data-lens=bandFit]')
  const cut = lamps.querySelector('[data-lens=bandCut]')
  const pole = lamps.querySelector('[data-lens=bandPole]')
  const polar = panel.querySelector('[data-lens=polar]')
  const write = (el, text) => {
    if (el.textContent !== text) el.textContent = text
  }
  let previousFrame
  function draw(frame, focus, from, orbits, locked, close) {
    const yaw = wrap(Math.round(frame.yaw * degree))
    const inclination = Math.round(frame.tilt * degree)
    if (frame !== previousFrame) {
      previousFrame = frame
      write(angles, yaw + '° / ' + inclination + '°')
      panel.dataset.angle = yaw
      panel.dataset.tilt = inclination
      // A foreshortened axis fades toward the centre without changing
      // orientation. Each label follows the positive end of its axis.
      for (const [i, [bar, point, text]] of triad.entries()) {
        const u = frame.right[i],
          v = frame.down[i],
          d = frame.toward[i]
        const x = 33 + 18 * u,
          y = 32 + 18 * v
        point.setAttribute('cx', x)
        point.setAttribute('cy', y)
        bar.setAttribute('x2', x)
        bar.setAttribute('y2', y)
        text.setAttribute('x', 33 + 27 * u)
        text.setAttribute('y', 32 + 27 * v)
        text.style.opacity = Math.min(1, Math.hypot(u, v) * 3)
        bar.style.strokeDasharray = d < -0.01 ? '2 2' : ''
      }
    }
    const path = orbits.sites[focus]
    orbit.hidden = !path
    const isLocked = locked >= 0 && locked === focus
    card.hidden = !isLocked || !path
    orbit.setAttribute('aria-pressed', String(isLocked))
    side.disabled = from < 0 || focus < 0 || from === focus
    const sideYaw = side.disabled
      ? 0
      : sideView(waypoint(wayAt(a, from)), waypoint(wayAt(a, focus))).yaw
    side.setAttribute(
      'aria-pressed',
      String(
        !side.disabled &&
          Math.abs(inclination) === 90 &&
          Math.abs(Math.sin(frame.yaw - sideYaw)) < 0.0001,
      ),
    )
    polar.setAttribute('aria-pressed', String(Math.abs(frame.tilt) < 0.0001))
    const band = !card.hidden && bandOrbit(a, path)
    lamps.hidden = !band
    if (band) {
      const { mode, hidden, alignment, through } = bandView(frame, band)
      const near = bandDistance(band.gap)
      fit.setAttribute('aria-pressed', String(close))
      fit.setAttribute('aria-label', close ? '恢复星环全景' : '放大环距')
      write(separationText, near)
      lamps.dataset.gap = band.gap
      lamps.dataset.mode = mode
      lamps.dataset.side = hidden ? 'hidden' : alignment
      cut.setAttribute('aria-pressed', String(mode === 'cut'))
      pole.setAttribute('aria-pressed', String(mode === 'pole'))
      const percent =
        through < 0.0005
          ? '<0.05%'
          : through > 0.9995
            ? '>99.95%'
            : (through * 100).toFixed(1) + '%'
      const state = hidden
        ? '行星背后'
        : alignment === 'behind'
          ? '环后 · 透过 ' + percent
          : alignment === 'ahead'
            ? '环前 · 投影重叠'
            : mode === 'cut'
              ? '环面垂高 ' + bandDistance(Math.abs(band.height))
              : alignment === 'edge'
                ? '沿环面观察'
                : '投影分离'
      write(front, state)
      lamps.title =
        '航标到环带的最短距离 ' +
        near +
        '，垂直高度 ' +
        bandDistance(Math.abs(band.height)) +
        '。前后关系按图中视角判断。'
    }
    if (!card.hidden) {
      const key = bodyCode(a.ways[path.host + 5])
      const name = wayAt(a, focus)[5] ? '空间站' : a.gates.includes(focus) ? '星门' : '航点'
      const h = path.radius - a.bodies[path.host][3]
      const title = key + ' · ' + name + '高度'
      const hidden = occulted(frame, path, a.bodies[path.host][3])
      const subtitle = km(h) + '　/　距球心 ' + separation(path.radius / KM_AU)
      card.dataset.status = hidden ? 'behind' : 'visible'
      write(card.firstElementChild, title + (hidden ? ' · 遭遮挡' : ''))
      write(card.querySelector('em'), km(h))
      write(card.querySelector('i'), '　/　距球心 ' + separation(path.radius / KM_AU))
      card.title = subtitle + ' · 点击返回全景'
      card.dataset.host = path.host + 5
      card.dataset.way = focus
    }
  }
  return { draw }
}
